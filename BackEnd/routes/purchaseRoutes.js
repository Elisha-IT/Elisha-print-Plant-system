const express = require('express');
const router = express.Router();
const PurchaseOrder = require('../models/PurchaseOrder');

// 1. GET ALL PURCHASE ORDERS
router.get('/', async (req, res) => {
  try {
    const orders = await PurchaseOrder.find().populate('productionOrder').sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Sequential PO Number Generator (PO-YYMMDD-0001)
const generatePoNo = async () => {
  const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '').slice(2);
  const prefix = `PO-${dateStr}-`;
  const last = await PurchaseOrder.findOne({ poNo: { $regex: `^${prefix}` } })
    .sort({ poNo: -1 })
    .lean();
  let seq = 1;
  if (last?.poNo) {
    const n = parseInt(last.poNo.split('-')[2], 10);
    if (!Number.isNaN(n)) seq = n + 1;
  }
  return `${prefix}${String(seq).padStart(4, '0')}`;
};

// 2. CREATE NEW PURCHASE ORDER (Shortage අයිතම වලින් PO එකක් සෑදීමට)
router.post('/create', async (req, res) => {
  const {
    productionOrderId = null,
    supplier = null,
    supplierName,
    expectedDeliveryDate,
    items = [],
    remarks = '',
    status = 'Pending'
  } = req.body;

  try {
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'At least one item is required.' });
    }

    const totalAmount = items.reduce(
      (sum, item) => sum + Number(item.orderedQty || 0) * Number(item.unitPrice || 0),
      0
    );

    const poNo = await generatePoNo();
    const isBom = Boolean(productionOrderId);

    const newPO = new PurchaseOrder({
      poNo,
      poType: isBom ? 'BOM_SHORTAGE' : 'DIRECT',
      productionOrder: productionOrderId || null,
      supplier: supplier || null,
      supplierName: supplierName || 'General Supplier',
      expectedDeliveryDate: expectedDeliveryDate || null,
      items,
      totalAmount,
      remarks,
      status
    });

    const savedPO = await newPO.save();
    res.status(201).json(savedPO);
  } catch (err) {
    console.error('❌ PO Creation Error:', err);
    res.status(400).json({ message: err.message });
  }
});

// 4. UPDATE PURCHASE ORDER (Edit Items, Prices, Quantities & Supplier)
router.put('/:id/update', async (req, res) => {
  const { supplierName, expectedDeliveryDate, items, remarks } = req.body;
  try {
    const totalAmount = items.reduce((sum, item) => sum + (Number(item.orderedQty || 0) * Number(item.unitPrice || 0)), 0);

    const updatedPO = await PurchaseOrder.findByIdAndUpdate(
      req.params.id,
      {
        supplierName,
        expectedDeliveryDate,
        items,
        totalAmount,
        remarks
      },
      { new: true }
    );

    if (!updatedPO) return res.status(404).json({ message: 'Purchase Order not found' });
    res.json(updatedPO);
  } catch (err) {
    console.error("❌ PO Update Error:", err);
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;