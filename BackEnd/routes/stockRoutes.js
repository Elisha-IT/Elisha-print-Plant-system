const express = require('express');
const router = express.Router();
const Stock = require('../models/Stock');

// 1. GET LIVE STOCK MATRIX (With all master relationships populated)
router.get('/', async (req, res) => {
  try {
    const liveStock = await Stock.find()
      .populate('material', 'materialName materialCode category uom')
      .populate('color', 'colorName colorCode name nameS code')
      .populate('warehouse', 'warehouseName warehouseCode location')
      .sort({ updatedAt: -1 });
    
    res.json(liveStock || []);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;