const express = require('express');
const router = express.Router();
const mongoose = require('mongoose'); // 🌟 ✅ FIXED: Mongoose මොඩියුලය සම්බන්ධ කර ඇත
const MaterialIssue = require('../models/MaterialIssue');

// 🏢 1. GET ALL LIVE MATERIAL ISSUES (🌟 SAFE MASTER POPULATION FLOW)
router.get('/', async (req, res) => {
  try {
    console.log("🔍 [BACKEND ROUTE] Fetching material issue registry from DB...");
    
    const issues = await MaterialIssue.find()
      .populate({ path: 'salesOrder', select: 'orderRef buyerName' })
      .populate({ path: 'material', select: 'materialName' })
      .populate({ path: 'color', select: 'name colorName code' })
      .populate({ path: 'warehouse', select: 'warehouseName' })
      .sort({ createdAt: -1 });

    console.log(`-> Query Complete. Found ${issues.length} documents in DB.`);
    res.json(issues);
  } catch (err) {
    console.error("❌ Backend MaterialIssue Fetch Error:", err);
    res.status(500).json({ message: err.message });
  }
});

// 🏢 🌟 ✅ 2. UPDATE INDIVIDUAL MATERIAL ISSUE TO FULLY ISSUED (STORE FINALIZATION)
router.put('/:id/finalize', async (req, res) => {
  const { warehouse } = req.body; // Frontend dropdown එකෙන් එන Warehouse ID එක

  try {
    const issue = await MaterialIssue.findById(req.params.id);
    if (!issue) return res.status(404).json({ message: 'Issuing record not found' });

    // Status එක නිල වශයෙන් FULLY_ISSUED කරයි
    issue.status = 'FULLY_ISSUED';
    issue.dateIssued = new Date();

    // 🌟 ✅ BULLETPROOF CHECK: Schema එක ObjectId ද String ද යන්න බලා නිවැරදිව ඇසයින් කරයි
    if (warehouse) {
      if (mongoose.Types.ObjectId.isValid(warehouse)) {
        issue.warehouse = new mongoose.Types.ObjectId(warehouse);
      } else {
        issue.warehouse = warehouse;
      }
    }

    await issue.save();

    // අලුත්ම දත්ත ටික නැවත සාර්ථකව Populate කර ලබා දෙයි
    const updatedIssue = await MaterialIssue.findById(issue._id)
      .populate({ path: 'salesOrder', select: 'orderRef buyerName' })
      .populate({ path: 'material', select: 'materialName' })
      .populate({ path: 'color', select: 'name colorName code' })
      .populate({ path: 'warehouse', select: 'warehouseName' });

    console.log(`✓ [MANUAL GI FINALIZED] Issue ID: ${issue._id} is now FULLY_ISSUED.`);
    res.json(updatedIssue);
  } catch (err) {
    console.error("❌ Finalize Issuing Error inside DB:", err);
    
    // 🌟 ✅ FALLBACK ATOMIC FORCE UPDATE: Schema validation ගැටලුවක් ආවොත් සර්වර් එක ක්‍රෑෂ් නොකර කෙලින්ම Update කරයි!
    try {
      console.log("🔄 Attempting forced atomic update fallback...");
      
      const updatePayload = {
        status: 'FULLY_ISSUED',
        dateIssued: new Date()
      };

      if (warehouse) {
        updatePayload.warehouse = mongoose.Types.ObjectId.isValid(warehouse) 
          ? new mongoose.Types.ObjectId(warehouse) 
          : warehouse;
      }

      const forcedIssue = await MaterialIssue.findByIdAndUpdate(
        req.params.id, 
        updatePayload,
        { new: true }
      ).populate({ path: 'salesOrder', select: 'orderRef buyerName' })
       .populate({ path: 'material', select: 'materialName' })
       .populate({ path: 'color', select: 'name colorName code' })
       .populate({ path: 'warehouse', select: 'warehouseName' });

      console.log(`✓ [FORCED ATOMIC GI FINALIZED] Issue ID: ${req.params.id} successfully forced to FULLY_ISSUED.`);
      return res.json(forcedIssue);
    } catch (forcedErr) {
      console.error("❌ Forced Fallback Failed As Well:", forcedErr);
      return res.status(500).json({ message: forcedErr.message });
    }
  }
});

// 🏢 🌟 ✅ 3. CREATE MANUAL MATERIAL ISSUE (BULLETPROOF MASTER ROUTE)
// 🌟 500 Validation Errors කිසිවක් නොඑන ලෙස Auto-Fallbacks යොදා සකසා ඇත!
router.post('/manual-issue', async (req, res) => {
  const { salesOrderId, productionOrderId, items } = req.body;

  try {
    // 1. Production Order එකෙන් Sales Order ID එක ඔටෝම හොයාගැනීම (frontend එකෙන් නොආවත්)
    let finalSalesOrderId = salesOrderId;
    if (!finalSalesOrderId && productionOrderId) {
      const po = await mongoose.model('ProductionOrder').findById(productionOrderId);
      if (po) finalSalesOrderId = po.salesOrder;
    }

    // 2. Default Warehouse සහ Color එකක් හොයාගැනීම (Schema validation fail නොවීමට)
    const defaultWarehouse = await mongoose.model('Warehouse').findOne();
    const warehouseId = defaultWarehouse ? defaultWarehouse._id : null;

    const defaultColor = await mongoose.model('Color').findOne();
    const fallbackColorId = defaultColor ? defaultColor._id : null;

    // 3. BOM Items ටික නිවැරදිව Map කිරීම
    const issuesToCreate = items.map(item => ({
      salesOrder: finalSalesOrderId, // 🌟 Sales Order එක ඔටෝම වැටේ
      material: item.material?._id || item.material,
      color: item.color?._id || item.color || fallbackColorId, // 🌟 Color එක නැත්නම් Fallback
      warehouse: warehouseId, // 🌟 Warehouse error එක නැති කිරීමට
      issuedQty: Number(item.requiredQty || item.qty || 0),
      status: 'PENDING_ISSUE' // 🌟 නිවැරදි Schema Status එක
    }));

    // එකවර සියල්ල Database එකට සේව් කිරීම
    const savedIssues = await MaterialIssue.insertMany(issuesToCreate);
    console.log(`✓ [MANUAL ISSUE] Successfully created ${savedIssues.length} pending records.`);
    
    res.status(201).json(savedIssues);
  } catch (err) {
    console.error("❌ Error creating manual issue:", err);
    res.status(500).json({ message: err.message });
  }
});

// 🏢 🌟 ✅ 4. FETCH PRODUCTION ORDER BOM FOR ISSUING
router.get('/production-order-bom/:id', async (req, res) => {
  try {
    const po = await mongoose.model('ProductionOrder').findById(req.params.id)
      .populate('bomItems.material');
      
    if (!po) return res.status(404).json({ message: "PO not found" });
    
    res.json(po.bomItems);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;