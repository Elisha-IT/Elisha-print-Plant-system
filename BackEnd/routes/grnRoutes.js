const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const GRN = require("../models/GRN");
const Material = require("../models/Material");
const FinishedGood = require("../models/FinishedGood");
const Stock = require("../models/Stock");
const TransactionType = require("../models/TransactionType");
const Approval = require("../models/Approval");

let PurchaseOrder, MaterialIssue, SalesInvoice;
try {
  PurchaseOrder = require("../models/PurchaseOrder");
} catch (e) {
  try {
    PurchaseOrder = require("../models/PO");
  } catch (innerE) {
    PurchaseOrder = null;
  }
}
try {
  MaterialIssue = require("../models/MaterialIssue");
} catch (e) {
  MaterialIssue = null;
}
try {
  SalesInvoice = require("../models/SalesInvoice");
} catch (e) {
  SalesInvoice = null;
}

const GRN_PREFIX = "GRN-";
const GRN_PAD = 5;

const parseGrnSeq = (val) => {
  const match = String(val || "").match(/^GRN-(\d+)$/i);
  if (!match) return null;
  const n = parseInt(match[1], 10);
  return Number.isNaN(n) ? null : n;
};

const generateGrnNo = async () => {
  const docs = await GRN.find({ grnNo: { $regex: /^GRN-\d+$/i } })
    .select("grnNo")
    .lean();

  let maxSeq = 0;
  for (const d of docs) {
    const n = parseGrnSeq(d.grnNo);
    if (n !== null && n > maxSeq) maxSeq = n;
  }

  return `${GRN_PREFIX}${String(maxSeq + 1).padStart(GRN_PAD, "0")}`;
};

const extractObjectId = (val) => {
  if (!val) return null;
  if (typeof val === "object") {
    val = val._id || val.materialId || val.id || null;
  }
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return mongoose.Types.ObjectId.isValid(trimmed) ? trimmed : null;
};

// 1. GET ALL GRN RECORDS (auto-backfill non-standard GRN numbers to GRN-00001)
router.get("/", async (req, res) => {
  try {
    const grnList = await GRN.find()
      .populate("supplier", "supplierName companyName name")
      .populate(
        "grnType",
        "typeName code typeCode sourceType requiresInvoice requiresIssuing requiresPO requiresGRN requiresPrintOutput",
      )
      .populate("purchaseOrder")
      .populate("materialIssuing")
      .populate("salesInvoice", "invoiceNo customerName invoiceDate")
      .populate(
        "items.material",
        "materialName materialCode itemName itemCode colors uom",
      )
      .populate("items.color", "colorName colorCode name nameS code")
      .populate("items.storeLocation", "warehouseName warehouseCode")
      .populate("workflowTemplate")
      .sort({ createdAt: -1 });

    // Keep chronological sequence when backfilling legacy GRN numbers
    const existing = await GRN.find({ grnNo: { $regex: /^GRN-\d{5}$/i } })
      .select("grnNo")
      .lean();

    let maxSeq = 0;
    for (const row of existing) {
      const n = parseGrnSeq(row.grnNo);
      if (n !== null && n > maxSeq) maxSeq = n;
    }

    const ascDocs = [...grnList].sort(
      (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0),
    );
    for (const g of ascDocs) {
      if (!g.grnNo || !/^GRN-\d{5}$/i.test(g.grnNo)) {
        maxSeq += 1;
        g.grnNo = `${GRN_PREFIX}${String(maxSeq).padStart(GRN_PAD, "0")}`;
        await GRN.updateOne({ _id: g._id }, { $set: { grnNo: g.grnNo } }).catch(
          () => {},
        );
      }
    }

    res.json(grnList || []);
  } catch (err) {
    console.error("GRN GET Error:", err.message);
    try {
      const fallbackList = await GRN.find().sort({ createdAt: -1 });
      return res.json(fallbackList || []);
    } catch (innerErr) {
      res.status(500).json({ message: innerErr.message });
    }
  }
});

// 1.1 DELETE DRAFT GRN ONLY
router.delete("/:id", async (req, res) => {
  try {
    const grn = await GRN.findById(req.params.id);
    if (!grn) {
      return res.status(404).json({ message: "GRN record not found." });
    }
    if (grn.status === "Completed") {
      return res
        .status(400)
        .json({ message: "Completed GRN cannot be deleted." });
    }
    await GRN.findByIdAndDelete(req.params.id);
    res.json({ message: "Draft GRN deleted successfully." });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 1.2 GET APPROVED / OPEN PURCHASE ORDERS (BOM + Direct PO)
router.get("/approved-pos", async (req, res) => {
  try {
    if (!PurchaseOrder) return res.json([]);
    const pos = await PurchaseOrder.find({})
      .populate("supplier", "supplierName companyName name")
      .populate(
        "items.material",
        "materialName materialCode itemName itemCode uom unitCost unitPrice",
      )
      .sort({ createdAt: -1 })
      .lean();
    return res.json(Array.isArray(pos) ? pos : []);
  } catch (err) {
    console.error("GRN approved-pos populate error:", err.message);
    try {
      const rawPos = await PurchaseOrder.find({})
        .sort({ createdAt: -1 })
        .lean();
      return res.json(Array.isArray(rawPos) ? rawPos : []);
    } catch (innerErr) {
      return res.status(500).json({ message: innerErr.message });
    }
  }
});

// 1.3 GET FINALIZED MATERIAL ISSUING RECORDS (FOR GI RETURN)
router.get("/issuing-records", async (req, res) => {
  try {
    if (!MaterialIssue) return res.json([]);
    const issuings = await MaterialIssue.find({ status: "FULLY_ISSUED" })
      .populate("salesOrder", "orderRef buyerName")
      .populate("material", "materialName materialCode uom unitCost unitPrice")
      .populate("color", "colorName name code")
      .populate("warehouse", "warehouseName warehouseCode")
      .populate(
        "items.material",
        "materialName materialCode uom unitCost unitPrice",
      )
      .populate("items.color", "colorName name code")
      .populate("items.warehouse", "warehouseName warehouseCode")
      .sort({ createdAt: -1 })
      .lean();
    res.json(issuings || []);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 1.4 GET COMPLETED SALES INVOICES (FOR SI RETURN)
router.get("/completed-invoices", async (req, res) => {
  try {
    if (!SalesInvoice) return res.json([]);
    const invs = await SalesInvoice.find({ status: "Completed" })
      .populate("salesOrder", "orderRef buyerName")
      .populate("warehouse", "warehouseName warehouseCode")
      .populate(
        "items.finishedGood",
        "itemName itemCode uom unitCost unitPrice",
      )
      .populate("items.color", "colorName name code")
      .sort({ createdAt: -1 })
      .lean();
    res.json(invs || []);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Helper: Deduct or Add Stock when Completed
const applyStockForCompletedGrn = async (formattedItems) => {
  for (let item of formattedItems) {
    if (item.material && item.storeLocation) {
      await Material.findByIdAndUpdate(item.material, {
        $inc: { stockBalance: Number(item.receivedQty || 0) },
      }).catch(() => {});

      await FinishedGood.findByIdAndUpdate(item.material, {
        $inc: { stockBalance: Number(item.receivedQty || 0) },
      }).catch(() => {});

      await Stock.findOneAndUpdate(
        {
          material: item.material,
          color: item.color,
          warehouse: item.storeLocation,
          unitPrice: Number(item.unitPrice || 0),
        },
        { $inc: { qty: Number(item.receivedQty || 0) } },
        { upsert: true, new: true },
      );
    }
  }
};

// 2. SAVE / UPDATE / SUBMIT GRN
router.post("/save", async (req, res) => {
  const {
    grnId,
    grnDate,
    grnType,
    purchaseOrder,
    materialIssuing,
    salesInvoice,
    sourcePlanIds,
    supplier,
    invoiceNo,
    vehicleNo,
    items,
    grandTotal,
    remarks,
    createdBy,
    status,
    storeLocation,
    globalWarehouse,
    workflowTemplate,
  } = req.body;

  const workflowTemplateId = extractObjectId(workflowTemplate)
    ? new mongoose.Types.ObjectId(extractObjectId(workflowTemplate))
    : null;

  try {
    let grnDoc = null;
    const wasAlreadyCompleted = false;

    const fallbackStoreId =
      extractObjectId(storeLocation) || extractObjectId(globalWarehouse);

    const rawItems = Array.isArray(items) ? items : [];
    const formattedItems = rawItems
      .map((item) => {
        const matId = extractObjectId(item?.material || item?.materialId);
        const colId = extractObjectId(item?.color || item?.colorId);
        const storeId = extractObjectId(item?.storeLocation) || fallbackStoreId;

        const qty = Number(item?.receivedQty ?? item?.qty ?? 0);
        const price = Number(item?.unitPrice ?? 0);
        const total =
          item?.totalPrice !== undefined && item?.totalPrice !== null
            ? Number(item.totalPrice)
            : qty * price;

        return {
          material: matId ? new mongoose.Types.ObjectId(matId) : null,
          color: colId ? new mongoose.Types.ObjectId(colId) : null,
          uom: item?.uom || "Pcs",
          orderedQty: Number(item?.orderedQty || 0),
          receivedQty: qty,
          unitPrice: price,
          totalPrice: total,
          storeLocation: storeId ? new mongoose.Types.ObjectId(storeId) : null,
        };
      })
      .filter((item) => item.material !== null);

    if (rawItems.length > 0 && formattedItems.length === 0) {
      return res.status(400).json({
        message:
          "Invalid item material IDs received. Please re-select items before saving.",
      });
    }

    if (formattedItems.some((item) => !item.storeLocation)) {
      return res.status(400).json({
        message: "Warehouse (storeLocation) is required for every GRN item.",
      });
    }

    const grnTypeId = extractObjectId(grnType)
      ? new mongoose.Types.ObjectId(extractObjectId(grnType))
      : null;
    const poId = extractObjectId(purchaseOrder)
      ? new mongoose.Types.ObjectId(extractObjectId(purchaseOrder))
      : null;
    const issuingId = extractObjectId(materialIssuing)
      ? new mongoose.Types.ObjectId(extractObjectId(materialIssuing))
      : null;
    const salesInvoiceId = extractObjectId(salesInvoice)
      ? new mongoose.Types.ObjectId(extractObjectId(salesInvoice))
      : null;
    const supplierId = extractObjectId(supplier)
      ? new mongoose.Types.ObjectId(extractObjectId(supplier))
      : null;

    if (!grnTypeId) {
      return res
        .status(400)
        .json({ message: "Transaction Type is required for GRN." });
    }

    if (status === "Pending Approval" || status === "Completed") {
      if (formattedItems.length === 0) {
        return res
          .status(400)
          .json({ message: "At least one item is required." });
      }
      for (let item of formattedItems) {
        if (status === "Completed" && !item.storeLocation) {
          return res.status(400).json({
            message:
              "Store location (warehouse) is required before completing GRN.",
          });
        }

        const matDoc =
          (await Material.findById(item.material)
            .select("colors sizes sizeVariants")
            .lean()) ||
          (await FinishedGood.findById(item.material)
            .select("colors sizes sizeVariants")
            .lean());

        const hasColors =
          Array.isArray(matDoc?.colors) && matDoc.colors.length > 0;
        const hasSizes =
          (Array.isArray(matDoc?.sizes) && matDoc.sizes.length > 0) ||
          (Array.isArray(matDoc?.sizeVariants) &&
            matDoc.sizeVariants.length > 0);

        if (hasColors && !item.color) {
          return res.status(400).json({
            message:
              "Color shade is required for items that have color variants mapped.",
          });
        }

        if (hasSizes && !item.size && !item.uom) {
          return res.status(400).json({
            message:
              "Size is required for items that have size variants mapped.",
          });
        }
      }
    }

    const computedGrandTotal =
      formattedItems.length > 0
        ? formattedItems.reduce(
            (sum, it) => sum + Number(it.totalPrice || 0),
            0,
          )
        : Number(grandTotal || 0);

    let previousStatus = null;
    if (grnId && mongoose.Types.ObjectId.isValid(grnId)) {
      const existing = await GRN.findById(grnId);
      if (existing) {
        if (existing.status === "Completed") {
          return res.status(400).json({
            message: "Completed GRN is locked and cannot be modified.",
          });
        }
        previousStatus = existing.status;

        grnDoc = await GRN.findByIdAndUpdate(
          grnId,
          {
            $set: {
              grnDate,
              grnType: grnTypeId,
              purchaseOrder: poId,
              materialIssuing: issuingId,
              salesInvoice: salesInvoiceId,
              sourcePlanIds: Array.isArray(sourcePlanIds) ? sourcePlanIds : [],
              supplier: supplierId,
              invoiceNo,
              vehicleNo,
              items: formattedItems,
              grandTotal: Number(computedGrandTotal),
              remarks,
              status: status || "Draft",
              workflowTemplate: workflowTemplateId,
            },
          },
          { new: true, runValidators: true },
        ).populate(
          "items.material",
          "materialName materialCode itemName itemCode colors uom",
        );
      }
    }

    if (!grnDoc) {
      const generatedGrnNo = await generateGrnNo();

      grnDoc = new GRN({
        grnNo: generatedGrnNo,
        grnDate,
        grnType: grnTypeId,
        purchaseOrder: poId,
        materialIssuing: issuingId,
        salesInvoice: salesInvoiceId,
        sourcePlanIds: Array.isArray(sourcePlanIds) ? sourcePlanIds : [],
        supplier: supplierId,
        invoiceNo: invoiceNo || "N/A",
        vehicleNo,
        items: formattedItems,
        grandTotal: Number(computedGrandTotal),
        remarks,
        status: status || "Draft",
        createdBy: createdBy || "SYSTEM",
        workflowTemplate: workflowTemplateId,
      });
      await grnDoc.save();
    }

    if (
      status === "Pending Approval" &&
      previousStatus !== "Pending Approval"
    ) {
      let approverName = "ADMIN";
      if (workflowTemplateId) {
        const wf = await mongoose
          .model("Workflow")
          .findById(workflowTemplateId)
          .lean()
          .catch(() => null);
        approverName =
          wf?.steps?.[0]?.approver ||
          wf?.steps?.[0]?.username ||
          wf?.approver ||
          "ADMIN";
      }

      await Approval.create({
        documentType: "GRN",
        docId: grnDoc._id,
        docNo: grnDoc.grnNo,
        requestedBy: createdBy,
        approver: approverName,
        date: grnDoc.grnDate,
        summary: `GRN / Return (${grnDoc.invoiceNo || "N/A"}) - Total: LKR ${Number(grnDoc.grandTotal || 0).toLocaleString()}`,
        status: "PENDING",
      });
    }

    if (
      status === "Completed" &&
      previousStatus !== "Completed" &&
      !wasAlreadyCompleted
    ) {
      await applyStockForCompletedGrn(formattedItems);
    }

    return res.status(200).json(grnDoc);
  } catch (err) {
    console.error("GRN Save Error:", err);
    return res.status(400).json({ message: err.message });
  }
});

// 3. APPROVE OR REJECT PENDING GRN
router.put("/:id/approval", async (req, res) => {
  const { action, approvedBy } = req.body; // 'approve' | 'reject'
  try {
    const grn = await GRN.findById(req.params.id);
    if (!grn) {
      return res.status(404).json({ message: "GRN record not found." });
    }
    if (grn.status !== "Pending Approval") {
      return res.status(400).json({
        message: "Only Pending Approval GRNs can be approved or rejected.",
      });
    }

    if (action === "approve") {
      const missingStore = (grn.items || []).some((it) => !it.storeLocation);
      if (missingStore) {
        return res.status(400).json({
          message:
            "Store location (warehouse) is required on all items before completing GRN.",
        });
      }

      grn.status = "Completed";
      grn.approvedBy = approvedBy || "ADMIN";
      grn.approvedAt = new Date();
      await grn.save();

      await applyStockForCompletedGrn(grn.items || []);
      return res.json({
        message: "GRN approved and stock updated.",
        data: grn,
      });
    } else if (action === "reject") {
      grn.status = "Draft";
      await grn.save();
      return res.json({ message: "GRN returned to Draft.", data: grn });
    }

    return res.status(400).json({ message: "Invalid approval action." });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

module.exports = router;
