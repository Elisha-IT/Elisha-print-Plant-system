const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const FinishedGood = require('../models/FinishedGood');

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

// 1. GET all Finished Goods
router.get('/', async (req, res) => {
  try {
    const products = await FinishedGood.find().sort({ createdAt: -1 });
    res.json(products);
  } catch (err) {
    console.error('Get Finished Goods Error:', err.message);
    res.status(500).json({ message: 'Error fetching finished goods', error: err.message });
  }
});

// 2. CREATE Finished Good
router.post('/create', async (req, res) => {
  try {
    const { itemCode, itemName, uom, size, colors, variants, status, isActive } = req.body;

    const normalizedStatus =
      status === 'Inactive' || isActive === false ? 'Inactive' : 'Active';

    const newProduct = new FinishedGood({
      itemCode: String(itemCode || '').trim(),
      itemName: String(itemName || '').trim(),
      uom,
      size: size || null,
      colors: Array.isArray(colors) ? colors : [],
      variants: Array.isArray(variants) ? variants : [],
      status: normalizedStatus,
      isActive: normalizedStatus === 'Active',
    });

    await newProduct.save();
    res.status(201).json(newProduct);
  } catch (err) {
    console.error('Create Finished Good Error:', err.message);
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Item Code already exists!' });
    }
    res.status(500).json({ message: 'Error creating finished good', error: err.message });
  }
});

// 3. UPDATE Finished Good (Edit + Variants + Active/Inactive)
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: 'Invalid Finished Good ID' });
    }

    const existing = await FinishedGood.findById(id);
    if (!existing) {
      return res.status(404).json({ message: 'Finished Good not found' });
    }

    const { itemCode, itemName, uom, size, colors, variants, status, isActive } = req.body;

    if (itemCode !== undefined) existing.itemCode = String(itemCode).trim();
    if (itemName !== undefined) existing.itemName = String(itemName).trim();
    if (uom !== undefined) existing.uom = uom;
    if (size !== undefined) existing.size = size || null;
    if (Array.isArray(colors)) existing.colors = colors;
    if (Array.isArray(variants)) existing.variants = variants;

    if (status !== undefined || isActive !== undefined) {
      const nextActive =
        status !== undefined ? status === 'Active' : Boolean(isActive);
      existing.status = nextActive ? 'Active' : 'Inactive';
      existing.isActive = nextActive;
    }

    await existing.save();
    res.json(existing);
  } catch (err) {
    console.error('Update Finished Good Error:', err.message);
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Item Code already exists!' });
    }
    res.status(500).json({ message: 'Error updating finished good', error: err.message });
  }
});

// 4. DELETE Finished Good
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: 'Invalid Finished Good ID' });
    }

    const deleted = await FinishedGood.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Finished Good not found' });
    }

    res.json({ message: 'Finished Good deleted successfully', id });
  } catch (err) {
    console.error('Delete Finished Good Error:', err.message);
    res.status(500).json({ message: 'Error deleting finished good', error: err.message });
  }
});

module.exports = router;