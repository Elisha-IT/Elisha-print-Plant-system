const express = require("express");
const router = express.Router();
const GRN = require("../models/GRN");
const Material = require("../models/Material");
const FinishedGood = require("../models/FinishedGood"); // 🌟 Finished Goods මොඩලය සම්බන්ධ කළා
const Stock = require("../models/Stock");
const TransactionType = require("../models/TransactionType"); // 🌟 Transaction Type මොඩලය සම්බන්ධ කළා

// 🌟 ආරක්ෂිතව PurchaseOrder සහ MaterialIssuing ඉම්පෝර්ට් කිරීම (ෆයිල් නම වෙනස් වුවත් ක්‍රෑෂ් වීම වළක්වයි)
let PurchaseOrder, MaterialIssuing;
try {
  PurchaseOrder = require("../models/PurchaseOrder");
} catch (e) {
  try {
    PurchaseOrder = require("../models/PO"); // විකල්ප නමක් විය හැකිනම්
  } catch (innerE) {
    PurchaseOrder = null;
  }
}

try {
  MaterialIssuing = require("../models/MaterialIssuing");
} catch (e) {
  MaterialIssuing = null;
}

const mongoose = require("mongoose");

// 1. GET ALL GRN RECORDS (Dynamic Store Location, Color & Transaction Type Populator)
router.get("/", async (req, res) => {
  try {
    const grnList = await GRN.find()
      .populate("supplier", "supplierName")
      .populate("grnType", "typeName typeCode sourceType") // 🌟 Transaction Type එක Populating
      .populate("purchaseOrder") // 🌟 PO Ref එක Populate කිරීම
      .populate("materialIssuing") // 🌟 Issuing Ref එක Populate කිරීම
      .populate(
        "items.material",
        "materialName materialCode itemName itemCode colors uom",
      )
      .populate("items.color", "colorName colorCode name nameS code")
      .populate("items.storeLocation", "warehouseName warehouseCode")
      .sort({ createdAt: -1 });
    res.json(grnList || []);
  } catch (err) {
    console.error("❌ GRN GET Error Details:", err.message);
    try {
      const fallbackList = await GRN.find().sort({ createdAt: -1 });
      return res.json(fallbackList || []);
    } catch (innerErr) {
      res.status(500).json({ message: innerErr.message });
    }
  }
});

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

// 🌟 1.1 GET ALL ITEMS (Raw Materials + Finished Goods for GRN Search Dropdown)
router.get("/all-items-search", async (req, res) => {
  try {
    const rawMaterials = await Material.find().populate("uom colors");
    const finishedGoods = await FinishedGood.find().populate("uom colors");

    const combinedItems = [
      ...rawMaterials.map((m) => ({
        _id: m._id,
        itemCode: m.materialCode || m.itemCode || "MAT",
        itemName: m.materialName || m.itemName || "Material",
        uom: m.uom,
        colors: m.colors || [],
        itemType: "Raw Material",
      })),
      ...finishedGoods.map((f) => ({
        _id: f._id,
        itemCode: f.itemCode || f.code || "FG",
        itemName: f.itemName || f.name || "Finished Good",
        uom: f.uom,
        colors: f.colors || [],
        itemType: "Finished Good",
      })),
    ];

    res.json(combinedItems);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 🌟 1.2 GET APPROVED PURCHASE ORDERS FOR GRN LINKING (Fixed & Fallback Enabled)
router.get("/approved-pos", async (req, res) => {
  try {
    let POModel = PurchaseOrder;
    if (!POModel) {
      try {
        POModel = require("../models/PurchaseOrder");
      } catch (e) {
        POModel = null;
      }
    }

    if (!POModel) {
      console.warn(
        "⚠️ PurchaseOrder model could not be resolved. Returning empty array.",
      );
      return res.json([]);
    }

    // සියලුම POs ලබා දීම (ඩ්‍රොප්ඩවුන් එකට නිවැරදිව ලෝඩ් වීමට සලස්වා ඇත)
    const pos = await POModel.find({}).sort({ createdAt: -1 });
    res.json(pos || []);
  } catch (err) {
    console.error("❌ PO Fetch Error:", err.message);
    res.status(500).json({ message: err.message });
  }
});

// 🌟 1.3 GET MATERIAL ISSUING RECORDS FOR RETURN GRN
router.get("/issuing-records", async (req, res) => {
  try {
    if (!MaterialIssuing) return res.json([]);
    const issuings = await MaterialIssuing.find().populate("warehouse");
    res.json(issuings || []);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 2. SAVE OR UPDATE GRN (ជាមួយ Draft සහ Completed තත්ත්වයන් ආරක්ෂා කරන ලද ලොජික් එක)
router.post("/save", async (req, res) => {
  const {
    grnId,
    grnDate,
    grnType,
    purchaseOrder,
    materialIssuing,
    supplier,
    invoiceNo,
    vehicleNo,
    items,
    grandTotal,
    remarks,
    createdBy,
    status,
    globalWarehouse,
  } = req.body;

  try {
    let grnDoc = null;

    // 🌟 ඩ්‍රාෆ්ට් වලදී බ්‍රේක් නොවී සේව් වීමට සහ අයිටම් එක නිවැරදිව මැප් කිරීමට
    const formattedItems = items
      ? items
          .map((item) => ({
            material: mongoose.Types.ObjectId.isValid(
              item.material?._id || item.material,
            )
              ? new mongoose.Types.ObjectId(item.material?._id || item.material)
              : null,
            color: mongoose.Types.ObjectId.isValid(
              item.color?._id || item.color,
            )
              ? new mongoose.Types.ObjectId(item.color?._id || item.color)
              : null,
            uom: item.uom || "Pcs",
            receivedQty: Number(item.receivedQty || 0),
            unitPrice: Number(item.unitPrice || 0),
            totalPrice: Number(item.totalPrice || 0),
            storeLocation: mongoose.Types.ObjectId.isValid(
              item.storeLocation?._id || item.storeLocation,
            )
              ? new mongoose.Types.ObjectId(
                  item.storeLocation?._id || item.storeLocation,
                )
              : mongoose.Types.ObjectId.isValid(globalWarehouse)
                ? new mongoose.Types.ObjectId(globalWarehouse)
                : null,
          }))
          .filter((item) => item.material !== null)
      : [];

    const grnTypeId = mongoose.Types.ObjectId.isValid(grnType)
      ? new mongoose.Types.ObjectId(grnType)
      : null;
    const poId = mongoose.Types.ObjectId.isValid(purchaseOrder)
      ? new mongoose.Types.ObjectId(purchaseOrder)
      : null;
    const issuingId = mongoose.Types.ObjectId.isValid(materialIssuing)
      ? new mongoose.Types.ObjectId(materialIssuing)
      : null;
    const supplierId = mongoose.Types.ObjectId.isValid(supplier)
      ? new mongoose.Types.ObjectId(supplier)
      : null;

    if (!grnTypeId) {
      return res
        .status(400)
        .json({ message: "Transaction Type is required for GRN." });
    }

    // 🌟 Completed කරනවා නම් පමණක් Color සහ Store Location අත්‍යවශ්‍ය වන බව තහවුරු කිරීම
    if (status === "Completed") {
      for (let item of formattedItems) {
        if (!item.color || !item.storeLocation) {
          return res
            .status(400)
            .json({
              message:
                "Color shade and Store location are required before completing GRN.",
            });
        }
      }
    }

    if (grnId && mongoose.Types.ObjectId.isValid(grnId)) {
      grnDoc = await GRN.findByIdAndUpdate(
        grnId,
        {
          grnDate,
          grnType: grnTypeId,
          purchaseOrder: poId,
          materialIssuing: issuingId,
          supplier: supplierId,
          invoiceNo,
          vehicleNo,
          items: formattedItems,
          grandTotal: Number(grandTotal || 0),
          remarks,
          status: status,
        },
        { new: true, runValidators: true },
      );
    }

    if (!grnDoc) {
      const count = await GRN.countDocuments();
      const dateStr = new Date()
        .toISOString()
        .split("T")[0]
        .replace(/-/g, "")
        .slice(2);
      const generatedGrnNo = `GRN-${dateStr}-${(count + 1).toString().padStart(4, "0")}`;

      grnDoc = new GRN({
        grnNo: generatedGrnNo,
        grnDate,
        grnType: grnTypeId,
        purchaseOrder: poId,
        materialIssuing: issuingId,
        supplier: supplierId,
        invoiceNo: invoiceNo || "N/A",
        vehicleNo,
        items: formattedItems,
        grandTotal: Number(grandTotal || 0),
        remarks,
        status: status || "Draft",
        createdBy: createdBy || "SYSTEM",
      });
      await grnDoc.save();
    }

    // 🌟 Completed නම් පමණක් Stock සහ Inventory Update වීම
    if (status === "Completed" && formattedItems.length > 0) {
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
            {
              $inc: { qty: Number(item.receivedQty || 0) },
            },
            { upsert: true, new: true },
          );
        }
      }
    }

    return res.status(200).json(grnDoc);
  } catch (err) {
    console.error("❌ Detailed GRN Save Error:", err);
    return res.status(400).json({ message: err.message });
  }
});

module.exports = router;
