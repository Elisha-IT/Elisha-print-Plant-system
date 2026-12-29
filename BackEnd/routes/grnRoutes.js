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

// 1. GET ALL GRN RECORDS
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
      .populate("items.finishedGood", "itemName itemCode uom unitCost unitPrice")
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
    globalWarehouse,
    workflowTemplate,
  } = req.body;

  const workflowTemplateId = mongoose.Types.ObjectId.isValid(workflowTemplate)
    ? new mongoose.Types.ObjectId(workflowTemplate)
    : null;

  try {
    let grnDoc = null;
    const wasAlreadyCompleted = false;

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
    const salesInvoiceId = mongoose.Types.ObjectId.isValid(salesInvoice)
      ? new mongoose.Types.ObjectId(salesInvoice)
      : null;
    const supplierId = mongoose.Types.ObjectId.isValid(supplier)
      ? new mongoose.Types.ObjectId(supplier)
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
        if (!item.color || !item.storeLocation) {
          return res.status(400).json({
            message:
              "Color shade and Store location are required before submitting/completing GRN.",
          });
        }
      }
    }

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
            grandTotal: Number(grandTotal || 0),
            remarks,
            status: status || "Draft",
            workflowTemplate: workflowTemplateId,
          },
          { new: true, runValidators: true },
        );
      }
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
        salesInvoice: salesInvoiceId,
        sourcePlanIds: Array.isArray(sourcePlanIds) ? sourcePlanIds : [],
        supplier: supplierId,
        invoiceNo: invoiceNo || "N/A",
        vehicleNo,
        items: formattedItems,
        grandTotal: Number(grandTotal || 0),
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
        requestedBy: createdBy || "ADMIN",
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
      return res
        .status(400)
        .json({
          message: "Only Pending Approval GRNs can be approved or rejected.",
        });
    }

    if (action === "approve") {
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