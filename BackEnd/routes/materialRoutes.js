const express = require('express');
const router = express.Router();
const Material = require('../models/Material');

// 1. GET ALL MATERIALS WITH FULL POPULATE Matrix
router.get('/', async (req, res) => {
  try {
    // UOM, Colors වගේම අලුතින් එක් කළ sizeId එකේ විස්තරත් (sizeCode/sizeDescription) ඔටෝම ඇදලා ගන්නවා 🌟 ✅
    const materials = await Material.find()
      .populate('uom')
      .populate('colors')
      .populate('sizeId') // 🌟 ✅ FIXED: Size Master එකේ දත්තත් පූරණය කිරීමට එකතු කළා
      .sort({ createdAt: -1 });
    res.json(materials || []);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 2. REGISTER NEW MATERIAL (🌟 Optional Size Node Validation Linked)
router.post('/', async (req, res) => {
  // Frontend එකෙන් එවන අලුත් sizeId එකත් එක්කම Destructure කරගන්නවා 🌟 ✅
  const { itemCode, materialName, uom, colors, sizeId } = req.body;

  try {
    // 🌟 ✅ CRITICAL VALIDATION: සයිස් එකක් එවලා නැත්නම් හෝ හිස් string එකක් ආවොත්, 
    // ObjectId කැස්ටින් වැරදි මඟහැරීමට එය පිරිසිදුව null බවට පත් කරයි.
    const formattedSizeId = (sizeId && sizeId !== "") ? sizeId : null;

    const newMaterial = new Material({
      itemCode,      
      materialName,  
      uom,
      colors,
      sizeId: formattedSizeId // 🌟 ✅ FIXED: සයිස් අයිඩී එක මොඩල් එකට ඇතුළත් කළා
    });

    const savedMaterial = await newMaterial.save();
    res.status(201).json(savedMaterial);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;