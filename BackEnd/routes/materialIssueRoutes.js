const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const MaterialIssue = require("../models/MaterialIssue");
const Material = require("../models/Material");

const GI_PREFIX = "GI-";
const RET_PREFIX = "RET-";
const SEQ_PAD = 5;

const parseSeq = (val, prefix) => {
  const regex = new RegExp(`^${prefix}(\\d+)$`, "i");
  const match = String(val || "").match(regex);
  if (!match) return null;
  const n = parseInt(match[1], 10);
  return Number.isNaN(n) ? null : n;
};

const generateIssueNo = async (prefix = GI_PREFIX) => {
  const regex = new RegExp(`^${prefix}\\d+$`, "i");
  const docs = await MaterialIssue.find({ issueNo: { $regex: regex } })
    .select("issueNo")
    .lean();

  let maxSeq = 0;
  for (const d of docs) {
    const n = parseSeq(d.issueNo, prefix);
    if (n !== null && n > maxSeq) maxSeq = n;
  }

  return `${prefix}${String(maxSeq + 1).padStart(SEQ_PAD, "0")}`;
};

const POPULATE_CONFIG = [
  { path: "salesOrder", select: "orderRef buyerName" },
  { path: "productionOrder", select: "productionOrderNo" },
  { path: "material", select: "materialName materialCode colors sizeId" },
  { path: "color", select: "name colorName code" },
  { path: "warehouse", select: "warehouseName warehouseCode" },
  { path: "supplier", select: "supplierName" },
  { path: "grnReference", select: "grnNo invoiceNo" },
  {
    path: "items.material",
    select: "materialName materialCode uom colors sizeId",
  },
  { path: "items.color", select: "name colorName code" },
  { path: "items.warehouse", select: "warehouseName warehouseCode" },
];

// Validate Color / Size ONLY when assigned on the Material profile
const validateVariantsForIssueLines = async (lines) => {
  for (const line of lines) {
    const matId = line.material?._id || line.material;
    if (!matId || !mongoose.Types.ObjectId.isValid(String(matId))) continue;

    const matDoc = await Material.findById(matId)
      .select("materialName colors sizeId sizes sizeVariants")
      .lean()
      .catch(() => null);

    if (!matDoc) continue;

    const hasColors = Array.isArray(matDoc.colors) && matDoc.colors.length > 0;
    const hasSizes =
      Boolean(matDoc.sizeId) ||
      (Array.isArray(matDoc.sizes) && matDoc.sizes.length > 0) ||
      (Array.isArray(matDoc.sizeVariants) && matDoc.sizeVariants.length > 0);

    const colorId = line.color?._id || line.color || null;
    if (hasColors && !colorId) {
      const err = new Error(
        `Color shade is required for "${matDoc.materialName}" because it has color variants assigned.`,
      );
      err.statusCode = 400;
      throw err;
    }

    const sizeVal = String(line.size || "").trim();
    if (hasSizes && !sizeVal) {
      const err = new Error(
        `Size is required for "${matDoc.materialName}" because it has a size assigned.`,
      );
      err.statusCode = 400;
      throw err;
    }
  }
};

// Deduct stock for both PRODUCTION GI and SUPPLIER_RETURN (supports multi-item & legacy)
const deductStockForIssue = async (issueDoc) => {
  const Stock = mongoose.model("Stock");
  const lines =
    Array.isArray(issueDoc.items) && issueDoc.items.length > 0
      ? issueDoc.items
      : [issueDoc];

  await validateVariantsForIssueLines(lines);

  const applied = [];

  const rollback = async () => {
    for (const entry of applied.reverse()) {
      const doc = await Stock.findById(entry.stockId).catch(() => null);
      if (!doc) continue;
      const restored = Number((Number(doc.qty || 0) + entry.taken).toFixed(6));
      doc.qty = restored;
      if ("balanceQty" in doc) doc.balanceQty = restored;
      await doc.save().catch(() => {});
    }
  };

  try {
    for (const line of lines) {
      const materialId = line.material?._id || line.material;
      const warehouseId =
        line.warehouse?._id || line.warehouse || issueDoc.warehouse;
      const colorId = line.color?._id || line.color || null;
      const qtyToDeduct = Number(line.issuedQty ?? line.qty ?? 0);

      if (!materialId || qtyToDeduct <= 0) continue;

      let remaining = qtyToDeduct;

      const exactQuery = { material: materialId };
      if (warehouseId) exactQuery.warehouse = warehouseId;
      if (colorId) exactQuery.color = colorId;

      let stockDocs = await Stock.find(exactQuery).sort({ createdAt: 1 });

      if (stockDocs.length === 0 && !colorId) {
        const fallbackQuery = {
          material: materialId,
          $or: [{ color: null }, { color: { $exists: false } }],
        };
        if (warehouseId) fallbackQuery.warehouse = warehouseId;
        stockDocs = await Stock.find(fallbackQuery).sort({ createdAt: 1 });

        if (stockDocs.length === 0) {
          const anyColorQuery = { material: materialId };
          if (warehouseId) anyColorQuery.warehouse = warehouseId;
          stockDocs = await Stock.find(anyColorQuery).sort({ createdAt: 1 });
        }
      }

      for (const s of stockDocs) {
        if (remaining <= 0) break;
        const currentQty = Number(s.qty ?? s.balanceQty ?? 0);
        if (currentQty <= 0) continue;

        const take = Math.min(currentQty, remaining);
        const nextQty = Number((currentQty - take).toFixed(6));

        s.qty = nextQty;
        if ("balanceQty" in s) s.balanceQty = nextQty;
        await s.save();

        applied.push({ stockId: s._id, taken: take });
        remaining = Number((remaining - take).toFixed(6));
      }

      if (remaining > 0) {
        const err = new Error(
          `Insufficient stock for material ${materialId} (short by ${remaining})`,
        );
        err.statusCode = 400;
        throw err;
      }
    }
  } catch (err) {
    await rollback();
    throw err;
  }
};

// 1. GET ALL MATERIAL ISSUES (auto-backfill non-standard numbers to GI-00001 / RET-00001)
router.get("/", async (req, res) => {
  try {
    const issues = await MaterialIssue.find()
      .populate(POPULATE_CONFIG)
      .sort({ createdAt: -1 });

    let maxGi = 0;
    let maxRet = 0;

    for (const doc of issues) {
      if (doc.issueCategory === "SUPPLIER_RETURN") {
        const n = parseSeq(doc.issueNo, RET_PREFIX);
        if (n !== null && n > maxRet) maxRet = n;
      } else {
        const n = parseSeq(doc.issueNo, GI_PREFIX);
        if (n !== null && n > maxGi) maxGi = n;
      }
    }

    const ascDocs = [...issues].sort(
      (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0),
    );

    for (const doc of ascDocs) {
      const isRet = doc.issueCategory === "SUPPLIER_RETURN";
      const prefix = isRet ? RET_PREFIX : GI_PREFIX;
      const pattern = new RegExp(`^${prefix}\\d{${SEQ_PAD}}$`, "i");

      if (!doc.issueNo || !pattern.test(doc.issueNo)) {
        if (isRet) {
          maxRet += 1;
          doc.issueNo = `${RET_PREFIX}${String(maxRet).padStart(SEQ_PAD, "0")}`;
        } else {
          maxGi += 1;
          doc.issueNo = `${GI_PREFIX}${String(maxGi).padStart(SEQ_PAD, "0")}`;
        }
        await MaterialIssue.updateOne(
          { _id: doc._id },
          { $set: { issueNo: doc.issueNo } },
        ).catch(() => {});
      }
    }

    res.json(issues);
  } catch (err) {
    console.error("MaterialIssue Fetch Error:", err);
    res.status(500).json({ message: err.message });
  }
});

// 2. FINALIZE (Single GI / Return Note with all its items + Stock Deduction)
router.put("/:id/finalize", async (req, res) => {
  const { warehouse } = req.body;

  try {
    const issue = await MaterialIssue.findById(req.params.id);
    if (!issue) {
      return res.status(404).json({ message: "Issuing record not found" });
    }
    if (issue.status === "FULLY_ISSUED" || issue.stockDeducted) {
      return res
        .status(400)
        .json({ message: "Issuing record is already finalized and deducted." });
    }

    issue.status = "FULLY_ISSUED";
    issue.dateIssued = new Date();

    if (warehouse && mongoose.Types.ObjectId.isValid(warehouse)) {
      const whId = new mongoose.Types.ObjectId(warehouse);
      issue.warehouse = whId;
      if (Array.isArray(issue.items) && issue.items.length > 0) {
        issue.items.forEach((it) => {
          if (!it.warehouse) it.warehouse = whId;
        });
      }
    }

    await deductStockForIssue(issue);
    issue.stockDeducted = true;
    await issue.save();

    const updatedIssue = await MaterialIssue.findById(issue._id).populate(
      POPULATE_CONFIG,
    );
    res.json(updatedIssue);
  } catch (err) {
    console.error("Finalize Issuing Error:", err);
    res.status(err.statusCode || 500).json({ message: err.message });
  }
});

// 3. CREATE MANUAL PRODUCTION ISSUE — ONE GI DOCUMENT WITH ALL BOM ITEMS
router.post("/manual-issue", async (req, res) => {
  const { salesOrderId, productionOrderId, items, finalizeNow } = req.body;

  try {
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "No BOM items provided." });
    }

    let finalSalesOrderId = salesOrderId;
    if (!finalSalesOrderId && productionOrderId) {
      const po = await mongoose
        .model("ProductionOrder")
        .findById(productionOrderId);
      if (po) finalSalesOrderId = po.salesOrder;
    }

    const defaultWarehouse = await mongoose.model("Warehouse").findOne();
    const fallbackWarehouseId = defaultWarehouse ? defaultWarehouse._id : null;

    const formattedItems = items.map((item) => {
      const qty = Number(item.requiredQty ?? item.qty ?? 0);
      return {
        material: item.material?._id || item.material,
        color: item.color?._id || item.color || null,
        warehouse:
          item.warehouse?._id ||
          item.warehouse ||
          item.storeLocation?._id ||
          item.storeLocation ||
          fallbackWarehouseId,
        size: item.size || "",
        uom: item.uom || "Pcs",
        issuedQty: qty,
        qty,
      };
    });

    const totalQty = formattedItems.reduce((sum, it) => sum + it.issuedQty, 0);
    const issueNo = await generateIssueNo(GI_PREFIX);
    const isFinal = Boolean(finalizeNow);

    const issueDoc = new MaterialIssue({
      issueNo,
      salesOrder: finalSalesOrderId || null,
      productionOrder: productionOrderId || null,
      warehouse: formattedItems[0]?.warehouse || fallbackWarehouseId,
      issueType: "Manual",
      issueCategory: "PRODUCTION",
      items: formattedItems,
      issuedQty: totalQty,
      status: isFinal ? "FULLY_ISSUED" : "PENDING_ISSUE",
      dateIssued: isFinal ? new Date() : null,
      stockDeducted: false,
    });

    const savedIssue = await issueDoc.save();

    if (isFinal) {
      try {
        await deductStockForIssue(savedIssue);
        savedIssue.stockDeducted = true;
        await savedIssue.save();
      } catch (stockErr) {
        await MaterialIssue.findByIdAndDelete(savedIssue._id).catch(() => {});
        throw stockErr;
      }
    }

    res.status(201).json(savedIssue);
  } catch (err) {
    console.error("Error creating manual issue:", err);
    res.status(err.statusCode || 500).json({ message: err.message });
  }
});

// 4. CREATE SUPPLIER RETURN — ONE RETURN DOCUMENT WITH ALL RETURNED ITEMS
router.post("/supplier-return", async (req, res) => {
  const { grnId, supplierId, warehouseId, reason, items, finalizeNow } =
    req.body;

  try {
    if (!Array.isArray(items) || items.length === 0) {
      return res
        .status(400)
        .json({ message: "Please provide at least one item to return." });
    }

    const defaultWarehouse = warehouseId
      ? null
      : await mongoose.model("Warehouse").findOne();
    const finalWarehouseId = warehouseId || defaultWarehouse?._id || null;

    if (!finalWarehouseId) {
      return res.status(400).json({ message: "Warehouse is required." });
    }

    const formattedItems = items
      .filter(
        (it) => (it.material?._id || it.material) && Number(it.returnQty) > 0,
      )
      .map((it) => {
        const qty = Number(it.returnQty || 0);
        return {
          material: it.material?._id || it.material,
          color: it.color?._id || it.color || null,
          warehouse:
            it.storeLocation?._id || it.storeLocation || finalWarehouseId,
          size: it.size || "",
          uom: it.uom || "Pcs",
          issuedQty: qty,
          qty,
        };
      });

    if (formattedItems.length === 0) {
      return res
        .status(400)
        .json({ message: "Return quantity must be greater than 0." });
    }

    const totalQty = formattedItems.reduce((sum, it) => sum + it.issuedQty, 0);
    const issueNo = await generateIssueNo(RET_PREFIX);
    const isFinal = finalizeNow !== false;

    const returnDoc = new MaterialIssue({
      issueNo,
      salesOrder: null,
      productionOrder: null,
      warehouse: finalWarehouseId,
      issueType: "Manual",
      issueCategory: "SUPPLIER_RETURN",
      supplier:
        supplierId && mongoose.Types.ObjectId.isValid(supplierId)
          ? supplierId
          : null,
      grnReference:
        grnId && mongoose.Types.ObjectId.isValid(grnId) ? grnId : null,
      reason: reason || "Damaged / Rejected Return to Supplier",
      items: formattedItems,
      issuedQty: totalQty,
      status: isFinal ? "FULLY_ISSUED" : "PENDING_ISSUE",
      dateIssued: isFinal ? new Date() : null,
      stockDeducted: false,
    });

    const savedReturn = await returnDoc.save();

    if (isFinal) {
      try {
        await deductStockForIssue(savedReturn);
        savedReturn.stockDeducted = true;
        await savedReturn.save();
      } catch (stockErr) {
        await MaterialIssue.findByIdAndDelete(savedReturn._id).catch(() => {});
        throw stockErr;
      }
    }

    res.status(201).json(savedReturn);
  } catch (err) {
    console.error("Supplier Return Create Error:", err);
    res.status(err.statusCode || 500).json({ message: err.message });
  }
});

// 5. FETCH PRODUCTION ORDER BOM
router.get("/production-order-bom/:id", async (req, res) => {
  try {
    const po = await mongoose
      .model("ProductionOrder")
      .findById(req.params.id)
      .populate("bomItems.material");
    if (!po) return res.status(404).json({ message: "PO not found" });
    res.json(po.bomItems);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
