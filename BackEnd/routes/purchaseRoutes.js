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

// 2. CREATE NEW PURCHASE ORDER (Shortage අයිතම වලින් PO එකක් සෑදීමට)
router.post('/create', async (req, res) => {
  const { productionOrderId, supplierName, expectedDeliveryDate, items, remarks } = req.body;
  try {
    const totalAmount = items.reduce((sum, item) => sum + (Number(item.orderedQty || 0) * Number(item.unitPrice || 0)), 0);

    const newPO = new PurchaseOrder({
      productionOrder: productionOrderId,
      supplierName: supplierName || 'General Supplier',
      expectedDeliveryDate,
      items,
      totalAmount,
      remarks,
      status: 'Pending'
    });

    const savedPO = await newPO.save();
    res.status(201).json(savedPO);
  } catch (err) {
    console.error("❌ PO Creation Error:", err);
    res.status(400).json({ message: err.message });
  }
});

// 3. UPDATE PO STATUS (Pending / Approved / Received / Cancelled)
router.put('/:id/status', async (req, res) => {
  const { status } = req.body;
  try {
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) return res.status(404).json({ message: 'Purchase Order not found' });

    po.status = status;
    await po.save();
    res.json(po);
  } catch (err) {
    res.status(500).json({ message: err.message });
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