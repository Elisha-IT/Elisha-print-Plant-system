const express = require("express");
const router = express.Router();
const PurchaseOrder = require("../models/PurchaseOrder");
require("../models/ProductionOrder");

const PO_PREFIX = "PO-";
const PO_PAD = 5;

const parsePoSeq = (poNo) => {
  const match = String(poNo || "").match(/^PO-(\d+)$/i);
  if (!match) return null;
  const n = parseInt(match[1], 10);
  return Number.isNaN(n) ? null : n;
};

const generatePoNo = async () => {
  const docs = await PurchaseOrder.find({ poNo: { $regex: /^PO-\d+$/i } })
    .select("poNo")
    .lean();

  let maxSeq = 0;
  for (const d of docs) {
    const n = parsePoSeq(d.poNo);
    if (n !== null && n > maxSeq) maxSeq = n;
  }

  return `${PO_PREFIX}${String(maxSeq + 1).padStart(PO_PAD, "0")}`;
};

// 1. GET ALL PURCHASE ORDERS (auto-backfill missing poNo)
router.get("/", async (req, res) => {
  try {
    const orders = await PurchaseOrder.find()
      .populate({ path: "productionOrder", options: { strictPopulate: false } })
      .sort({ createdAt: -1 });

    const existing = await PurchaseOrder.find({ poNo: { $regex: /^PO-\d+$/i } })
      .select("poNo")
      .lean();

    let maxSeq = 0;
    for (const row of existing) {
      const n = parsePoSeq(row.poNo);
      if (n !== null && n > maxSeq) maxSeq = n;
    }

    for (const po of orders) {
      if (!po.poNo || !/^PO-\d+$/i.test(po.poNo)) {
        maxSeq += 1;
        po.poNo = `${PO_PREFIX}${String(maxSeq).padStart(PO_PAD, "0")}`;
        await po.save().catch(() => {});
      }
    }

    res.json(orders);
  } catch (err) {
    console.error("❌ Error fetching Purchase Orders:", err);
    res.status(500).json({ message: err.message });
  }
});

// 2. CREATE NEW PURCHASE ORDER (BOM Shortage or Direct Supplier PO)
router.post("/create", async (req, res) => {
  const {
    productionOrderId = null,
    supplier = null,
    supplierName,
    expectedDeliveryDate,
    items = [],
    remarks = "",
    status = "Pending",
  } = req.body;

  try {
    if (!Array.isArray(items) || items.length === 0) {
      return res
        .status(400)
        .json({ message: "At least one item is required." });
    }

    const totalAmount = items.reduce(
      (sum, item) =>
        sum + Number(item.orderedQty || 0) * Number(item.unitPrice || 0),
      0,
    );

    const poNo = await generatePoNo();
    const isBom = Boolean(productionOrderId);

    const newPO = new PurchaseOrder({
      poNo,
      poType: isBom ? "BOM_SHORTAGE" : "DIRECT",
      productionOrder: productionOrderId || null,
      supplier: supplier || null,
      supplierName: supplierName || "General Supplier",
      expectedDeliveryDate: expectedDeliveryDate || null,
      items,
      totalAmount,
      remarks,
      status,
    });

    const savedPO = await newPO.save();
    res.status(201).json(savedPO);
  } catch (err) {
    console.error("❌ PO Creation Error:", err);
    res.status(400).json({ message: err.message });
  }
});

// 3. UPDATE PO STATUS
router.put("/:id/status", async (req, res) => {
  const { status } = req.body;
  try {
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po)
      return res.status(404).json({ message: "Purchase Order not found" });

    po.status = status;
    await po.save();
    res.json(po);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 4. UPDATE PURCHASE ORDER
router.put("/:id/update", async (req, res) => {
  const {
    supplier,
    supplierName,
    expectedDeliveryDate,
    items = [],
    remarks,
    status,
  } = req.body;
  try {
    const totalAmount = items.reduce(
      (sum, item) =>
        sum + Number(item.orderedQty || 0) * Number(item.unitPrice || 0),
      0,
    );

    const updateFields = {
      supplier: supplier || null,
      supplierName,
      expectedDeliveryDate,
      items,
      totalAmount,
      remarks,
    };
    if (status) updateFields.status = status;

    const updatedPO = await PurchaseOrder.findByIdAndUpdate(
      req.params.id,
      updateFields,
      { new: true, runValidators: true },
    );

    if (!updatedPO)
      return res.status(404).json({ message: "Purchase Order not found" });
    res.json(updatedPO);
  } catch (err) {
    console.error("❌ PO Update Error:", err);
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
