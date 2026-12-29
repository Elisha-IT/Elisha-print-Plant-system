const express = require('express');
const router = express.Router();
const ProductionOrder = require('../models/ProductionOrder');
const Stock = require('../models/Stock');
const SalesOrder = require('../models/SalesOrder');
const Costing = require('../models/Costing');

// Sequential Production Order Number Generator (PRO-00001)
const PRO_PREFIX = 'PRO-';
const PRO_PAD = 5;

const parseProSeq = (val) => {
  const match = String(val || '').match(/^PRO-(\d+)$/i);
  if (!match) return null;
  const n = parseInt(match[1], 10);
  return Number.isNaN(n) ? null : n;
};

const generateProductionOrderNo = async () => {
  const docs = await ProductionOrder.find({
    productionOrderNo: { $regex: /^PRO-\d+$/i },
  })
    .select('productionOrderNo')
    .lean();

  let maxSeq = 0;
  for (const d of docs) {
    const n = parseProSeq(d.productionOrderNo);
    if (n !== null && n > maxSeq) maxSeq = n;
  }

  return `${PRO_PREFIX}${String(maxSeq + 1).padStart(PRO_PAD, '0')}`;
};

// 1. CREATE NEW PRODUCTION ORDER WITH DYNAMIC BOM & SHORTAGE CALCULATION
router.post('/create', async (req, res) => {
  const {
    targetDate,
    workflowId,
    salesOrderId,
    costingId,
    garmentQuantities,
    bomItems,
    remarks,
  } = req.body;

  try {
    if (!targetDate || !workflowId || !salesOrderId || !costingId) {
      return res
        .status(400)
        .json({ message: 'Please provide all required fields.' });
    }

    const processedBomItems = await Promise.all(
      (bomItems || []).map(async (item) => {
        const matId = item?.material
          ? item.material._id || item.material.materialId || item.material
          : item?.materialId || null;

        const colId = item?.color
          ? item.color._id || item.color.colorId || item.color
          : item?.colorId || null;

        const cleanSize = String(item?.size || '').trim();
        const hasValidSize = cleanSize !== '' && cleanSize !== '-';
        const hasValidColor = colId !== null && String(colId).trim() !== '';

        const stockFilter = {};
        if (matId) stockFilter.material = matId;
        if (hasValidColor) stockFilter.color = colId;
        if (hasValidSize) stockFilter.size = cleanSize;

        const stockCheck =
          Object.keys(stockFilter).length > 0
            ? await Stock.findOne(stockFilter)
            : null;

        const availableStock = stockCheck ? Number(stockCheck.qty) || 0 : 0;
        const requiredQty = Number(item?.requiredQty) || 0;
        const shortage =
          requiredQty > availableStock ? requiredQty - availableStock : 0;

        return {
          material: matId || null,
          color: hasValidColor ? colId : null,
          size: hasValidSize ? cleanSize : '',
          unitCost: Number(item?.unitCost) || 0,
          requiredQty,
          availableStockQty: availableStock,
          shortageQty: shortage,
          status: 'Pending',
        };
      })
    );

    const productionOrderNo = await generateProductionOrderNo();

    const newPO = new ProductionOrder({
      productionOrderNo,
      targetDate,
      workflow: workflowId,
      salesOrder: salesOrderId,
      costing: costingId,
      garmentQuantities: Array.isArray(garmentQuantities)
        ? garmentQuantities.map((g) => ({
            ...g,
            size:
              String(g?.size || '').trim() === '-'
                ? ''
                : String(g?.size || '').trim(),
          }))
        : [],
      bomItems: processedBomItems,
      remarks: remarks || '',
      status: 'Draft',
    });

    await newPO.save();

    const populatedPO = await ProductionOrder.findById(newPO._id)
      .populate({ path: 'salesOrder', options: { strictPopulate: false } })
      .populate({ path: 'workflow', options: { strictPopulate: false } })
      .populate({ path: 'bomItems.material', options: { strictPopulate: false } })
      .populate({ path: 'bomItems.color', options: { strictPopulate: false } });

    console.log(
      `✓ [PRODUCTION ORDER CREATED] PO No: ${newPO.productionOrderNo} successfully logged.`
    );
    res.status(201).json(populatedPO);
  } catch (err) {
    console.error('❌ Error creating Production Order:', err);
    res.status(500).json({ message: err.message });
  }
});

// 2. UPDATE PRODUCTION ORDER STATUS ROUTE
router.put('/:id', async (req, res) => {
  try {
    const { status } = req.body;
    if (!status) {
      return res.status(400).json({ message: 'Status is required.' });
    }

    const updatedPO = await ProductionOrder.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    );

    if (!updatedPO) {
      return res
        .status(404)
        .json({ message: 'Production Order worksheet not found.' });
    }

    console.log(
      `✓ [PRODUCTION ORDER UPDATED] PO ID: ${req.params.id} marked as ${status}`
    );
    res.json(updatedPO);
  } catch (err) {
    console.error('❌ Error updating Production Order status:', err);
    res.status(500).json({ message: err.message });
  }
});

// 3. PERMANENTLY SAVE CALCULATED BOM ITEMS TO DB
router.put('/save-bom/:id', async (req, res) => {
  try {
    const { bomItems } = req.body;

    const updatedPO = await ProductionOrder.findByIdAndUpdate(
      req.params.id,
      { bomItems: Array.isArray(bomItems) ? bomItems : [] },
      { new: true }
    )
      .populate({ path: 'bomItems.material', options: { strictPopulate: false } })
      .populate({ path: 'bomItems.color', options: { strictPopulate: false } });

    if (!updatedPO) {
      return res.status(404).json({ message: 'Production Order not found.' });
    }

    console.log(
      `✓ [BOM STORAGE LOCKED] Permanently saved calculated BOM list for PO ID: ${req.params.id}`
    );
    res.json(updatedPO);
  } catch (err) {
    console.error('❌ Error saving permanently calculated BOM items:', err);
    res.status(500).json({ message: err.message });
  }
});

// 4. GET ALL PRODUCTION ORDERS MATRIX (auto-backfill missing PRO-00001)
router.get('/', async (req, res) => {
  try {
    const pos = await ProductionOrder.find()
      .populate({ path: 'salesOrder', options: { strictPopulate: false } })
      .populate({ path: 'workflow', options: { strictPopulate: false } })
      .populate({ path: 'bomItems.material', options: { strictPopulate: false } })
      .populate({ path: 'bomItems.color', options: { strictPopulate: false } })
      .sort({ createdAt: -1 });

    const existing = await ProductionOrder.find({
      productionOrderNo: { $regex: /^PRO-\d+$/i },
    })
      .select('productionOrderNo')
      .lean();

    let maxSeq = 0;
    for (const row of existing) {
      const n = parseProSeq(row.productionOrderNo);
      if (n !== null && n > maxSeq) maxSeq = n;
    }

    for (const po of pos) {
      if (!po.productionOrderNo || !/^PRO-\d+$/i.test(po.productionOrderNo)) {
        maxSeq += 1;
        po.productionOrderNo = `${PRO_PREFIX}${String(maxSeq).padStart(
          PRO_PAD,
          '0'
        )}`;
        await po.save().catch(() => {});
      }
    }

    res.json(pos);
  } catch (err) {
    console.error('❌ Error fetching POs:', err);
    res.status(500).json({ message: err.message });
  }
});

// 5. HELPER: FETCH SALES ORDER SIZES & QUANTITIES FOR FRONTEND FORM LOAD
router.get('/sales-order-details/:id', async (req, res) => {
  try {
    const order = await SalesOrder.findById(req.params.id);
    if (!order)
      return res.status(404).json({ message: 'Sales Order not found' });

    const sizeQuantities = order.quantities || order.items || [];
    res.json(sizeQuantities);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 6. HELPER: FETCH COSTING CONSUMPTION ITEMS FOR DYNAMIC BOM ALLOCATION
router.get('/costing-details/:id', async (req, res) => {
  try {
    const costing = await Costing.findById(req.params.id)
      .populate({
        path: 'items.material',
        model: 'Material',
        options: { strictPopulate: false },
      })
      .populate({
        path: 'items.color',
        model: 'Color',
        options: { strictPopulate: false },
      });

    if (!costing)
      return res.status(404).json({ message: 'Costing Sheet not found' });

    res.json(costing);
  } catch (err) {
    console.error('❌ Error in costing-details route:', err);
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;