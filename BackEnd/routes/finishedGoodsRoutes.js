const express = require('express');
const router = express.Router();
const FinishedGood = require('../models/FinishedGood');

// 1. සියලුම Finished Goods ලබා ගැනීම (GET - Populate නැතුව ආරක්ෂිතව)
router.get('/', async (req, res) => {
  try {
    const products = await FinishedGood.find().sort({ createdAt: -1 });
    res.json(products);
  } catch (err) {
    console.error("❌ Get Finished Goods Error:", err.message);
    res.status(500).json({ message: "Error fetching finished goods", error: err.message });
  }
});

// 2. අලුත් Finished Good එකක් Save කිරීම (POST)
router.post('/create', async (req, res) => {
  try {
    const { itemCode, itemName, uom, size, colors } = req.body;
    
    const newProduct = new FinishedGood({
      itemCode,
      itemName,
      uom,
      size: size || null,
      colors: colors || []
    });

    await newProduct.save();
    res.status(201).json(newProduct);
  } catch (err) {
    console.error("❌ Create Finished Good Error:", err.message);
    if (err.code === 11000) {
      return res.status(400).json({ message: "Item Code already exists!" });
    }
    res.status(500).json({ message: "Error creating finished good", error: err.message });
  }
});

module.exports = router;