const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Material = require('../models/Material');

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

// 1. GET ALL MATERIALS WITH FULL POPULATE
router.get('/', async (req, res) => {
  try {
    const materials = await Material.find()
      .populate('uom')
      .populate('colors')
      .populate('sizeId')
      .sort({ createdAt: -1 });
    res.json(materials || []);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 2. REGISTER NEW MATERIAL
router.post('/', async (req, res) => {
  const { itemCode, materialName, uom, colors, sizeId, status, isActive } = req.body;

  try {
    const formattedSizeId = sizeId && sizeId !== '' ? sizeId : null;
    const normalizedStatus =
      status === 'Inactive' || isActive === false ? 'Inactive' : 'Active';

    const newMaterial = new Material({
      itemCode: String(itemCode || '').trim().toUpperCase(),
      materialName: String(materialName || '').trim(),
      uom,
      colors: Array.isArray(colors) ? colors : [],
      sizeId: formattedSizeId,
      status: normalizedStatus,
      isActive: normalizedStatus === 'Active',
    });

    const savedMaterial = await newMaterial.save();
    const populated = await Material.findById(savedMaterial._id)
      .populate('uom')
      .populate('colors')
      .populate('sizeId');
    res.status(201).json(populated || savedMaterial);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Item Code already exists!' });
    }
    res.status(400).json({ message: err.message });
  }
});

// 3. UPDATE MATERIAL (Edit + Active/Inactive Toggle)
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: 'Invalid Material ID' });
    }

    const existing = await Material.findById(id);
    if (!existing) {
      return res.status(404).json({ message: 'Material not found' });
    }

    const { itemCode, materialName, uom, colors, sizeId, status, isActive } = req.body;

    if (itemCode !== undefined) {
      existing.itemCode = String(itemCode).trim().toUpperCase();
    }
    if (materialName !== undefined) {
      existing.materialName = String(materialName).trim();
    }
    if (uom !== undefined) {
      existing.uom = uom;
    }
    if (Array.isArray(colors)) {
      existing.colors = colors;
    }
    if (sizeId !== undefined) {
      existing.sizeId = sizeId && sizeId !== '' ? sizeId : null;
    }
    if (status !== undefined || isActive !== undefined) {
      const nextActive =
        status !== undefined ? status === 'Active' : Boolean(isActive);
      existing.status = nextActive ? 'Active' : 'Inactive';
      existing.isActive = nextActive;
    }

    await existing.save();
    const populated = await Material.findById(existing._id)
      .populate('uom')
      .populate('colors')
      .populate('sizeId');
    res.json(populated || existing);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Item Code already exists!' });
    }
    res.status(400).json({ message: err.message });
  }
});

// 4. DELETE MATERIAL
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: 'Invalid Material ID' });
    }

    const deleted = await Material.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Material not found' });
    }

    res.json({ message: 'Material deleted successfully', id });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;