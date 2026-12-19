const express = require('express');
const router = express.Router();
const ProductionOrder = require('../models/ProductionOrder');
const Stock = require('../models/Stock');
const SalesOrder = require('../models/SalesOrder');
const Costing = require('../models/Costing');

// 🏢 1. CREATE NEW PRODUCTION ORDER With DYNAMIC BOM & SHORTAGE CALCULATION
router.post('/create', async (req, res) => {
  const { 
    targetDate, 
    workflowId, 
    salesOrderId, 
    costingId, 
    garmentQuantities, 
    bomItems,          
    remarks 
  } = req.body;

  try {
    if (!targetDate || !workflowId || !salesOrderId || !costingId) {
      return res.status(400).json({ message: "Please provide all required fields." });
    }

    // Live Stock Ledger එකෙන් තොගය පරික්ෂා කර අවසන් Shortage එක හැදීම
    const processedBomItems = await Promise.all((bomItems || []).map(async (item) => {
      let matId = null;
      if (item && item.material) {
        matId = item.material._id || item.material.materialId || item.material;
      } else if (item) {
        matId = item.materialId;
      }

      let colId = null;
      if (item && item.color) {
        colId = item.color._id || item.color.colorId || item.color;
      } else if (item) {
        colId = item.colorId;
      }

      const validatedMatId = matId || costingId; 

      const stockCheck = await Stock.findOne({ 
        material: validatedMatId,
        color: colId,
        size: item.size || 'M'
      });

      const availableStock = stockCheck ? stockCheck.qty : 0;
      const requiredQty = Number(item.requiredQty) || 0;
      const shortage = requiredQty > availableStock ? (requiredQty - availableStock) : 0;

      return {
        material: validatedMatId,
        color: colId,
        size: item.size || 'M',
        unitCost: Number(item.unitCost) || 0,
        requiredQty: requiredQty,
        availableStockQty: availableStock,
        shortageQty: shortage,
        status: 'Pending'
      };
    }));

    const newPO = new ProductionOrder({
      targetDate,
      workflow: workflowId,
      salesOrder: salesOrderId,
      costing: costingId,
      garmentQuantities,
      bomItems: processedBomItems,
      remarks: remarks,
      status: 'Draft' // 🌟 මුලින්ම ඕඩර් එකක් හදද්දී status එක Draft විදිහට සේව් වේ.
    });

    await newPO.save();
    
    const populatedPO = await ProductionOrder.findById(newPO._id)
      .populate({ path: 'salesOrder', options: { strictPopulate: false } })
      .populate({ path: 'workflow', options: { strictPopulate: false } })
      .populate({ path: 'bomItems.material', options: { strictPopulate: false } })
      .populate({ path: 'bomItems.color', options: { strictPopulate: false } });

    console.log(`✓ [PRODUCTION ORDER CREATED] PO No: ${newPO.productionOrderNo} successfully logged.`);
    res.status(201).json(populatedPO);
  } catch (err) {
    console.error("❌ Error creating Production Order:", err);
    res.status(500).json({ message: err.message });
  }
});

// 🏢 2. UPDATE PRODUCTION ORDER STATUS ROUTE (404 FIX)
router.put('/:id', async (req, res) => {
  try {
    const { status } = req.body;
    
    const updatedPO = await ProductionOrder.findByIdAndUpdate(
      req.params.id,
      { status: status || 'Completed' },
      { new: true, runValidators: true }
    );

    if (!updatedPO) {
      return res.status(404).json({ message: "Production Order worksheet not found." });
    }

    console.log(`✓ [PRODUCTION ORDER UPDATED] PO ID: ${req.params.id} marked as ${status}`);
    res.json(updatedPO);
  } catch (err) {
    console.error("❌ Error updating Production Order status:", err);
    res.status(500).json({ message: err.message });
  }
});

// 🏢 3. 🌟 ✅ NEW ADDED: PERMANENTLY SAVE CALCULATED BOM ITEMS TO DB
// Frontend එකේ Create BOM බටන් එක ඔබපු ගමන්, ගණනය වුණු ලිස්ට් එක මෙතනින් DB එකට ස්ථිරවම ලොක් කරනවා මචං
router.put('/save-bom/:id', async (req, res) => {
  try {
    const { bomItems } = req.body;
    
    const updatedPO = await ProductionOrder.findByIdAndUpdate(
      req.params.id,
      { bomItems: bomItems },
      { new: true }
    ).populate({ path: 'bomItems.material', options: { strictPopulate: false } })
     .populate({ path: 'bomItems.color', options: { strictPopulate: false } });

    if (!updatedPO) {
      return res.status(404).json({ message: "Production Order not found." });
    }

    console.log(`✓ [BOM STORAGE LOCKED] Permanently saved calculated BOM list for PO ID: ${req.params.id}`);
    res.json(updatedPO);
  } catch (err) {
    console.error("❌ Error saving permanently calculated BOM items:", err);
    res.status(500).json({ message: err.message });
  }
});

// 🏢 4. GET ALL PRODUCTION ORDERS MATRIX
router.get('/', async (req, res) => {
  try {
    const pos = await ProductionOrder.find()
      .populate({ path: 'salesOrder', options: { strictPopulate: false } })
      .populate({ path: 'workflow', options: { strictPopulate: false } })
      .populate({ path: 'bomItems.material', options: { strictPopulate: false } })
      .populate({ path: 'bomItems.color', options: { strictPopulate: false } })
      .sort({ createdAt: -1 });
    res.json(pos);
  } catch (err) {
    console.error("❌ Error fetching POs:", err);
    res.status(500).json({ message: err.message });
  }
});

// 🏢 5. HELPER: FETCH SALES ORDER SIZES & QUANTITIES FOR FRONTEND FORM LOAD
router.get('/sales-order-details/:id', async (req, res) => {
  try {
    const order = await SalesOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Sales Order not found" });
    
    const sizeQuantities = order.quantities || order.items || [];
    res.json(sizeQuantities);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 🏢 6. HELPER: FETCH COSTING CONSUMPTION ITEMS FOR DYNAMIC BOM ALLOCATION
router.get('/costing-details/:id', async (req, res) => {
  try {
    const costing = await Costing.findById(req.params.id)
      .populate({
        path: 'items.material',
        model: 'Material',
        options: { strictPopulate: false }
      })
      .populate({
        path: 'items.color',
        model: 'Color',
        options: { strictPopulate: false }
      });
      
    if (!costing) return res.status(404).json({ message: "Costing Sheet not found" });
    
    res.json(costing);
  } catch (err) {
    console.error("❌ Error in costing-details route:", err);
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;