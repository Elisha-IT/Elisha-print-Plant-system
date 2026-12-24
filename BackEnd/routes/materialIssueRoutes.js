const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const MaterialIssue = require('../models/MaterialIssue');

const generateIssueNo = async (prefix = 'GI') => {
  const count = await MaterialIssue.countDocuments();
  const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '').slice(2);
  return `${prefix}-${dateStr}-${(count + 1).toString().padStart(4, '0')}`;
};

const POPULATE_CONFIG = [
  { path: 'salesOrder', select: 'orderRef buyerName' },
  { path: 'productionOrder', select: 'productionOrderNo' },
  { path: 'material', select: 'materialName materialCode' },
  { path: 'color', select: 'name colorName code' },
  { path: 'warehouse', select: 'warehouseName warehouseCode' },
  { path: 'supplier', select: 'supplierName' },
  { path: 'grnReference', select: 'grnNo invoiceNo' },
  { path: 'items.material', select: 'materialName materialCode uom' },
  { path: 'items.color', select: 'name colorName code' },
  { path: 'items.warehouse', select: 'warehouseName warehouseCode' },
];

// Deduct stock for both PRODUCTION GI and SUPPLIER_RETURN (supports multi-item & legacy)
const deductStockForIssue = async (issueDoc) => {
  const Stock = mongoose.model('Stock');
  const lines =
    Array.isArray(issueDoc.items) && issueDoc.items.length > 0
      ? issueDoc.items
      : [issueDoc];

  for (const line of lines) {
    const materialId = line.material?._id || line.material;
    const warehouseId = line.warehouse?._id || line.warehouse || issueDoc.warehouse;
    const colorId = line.color?._id || line.color || null;
    const qtyToDeduct = Number(line.issuedQty ?? line.qty ?? 0);

    if (!materialId || qtyToDeduct <= 0) continue;

    let remaining = qtyToDeduct;

    // 1. Exact match (material + warehouse + color when present)
    const exactQuery = { material: materialId };
    if (warehouseId) exactQuery.warehouse = warehouseId;
    if (colorId) exactQuery.color = colorId;

    let stockDocs = await Stock.find(exactQuery).sort({ createdAt: 1 });

    // 2. Fallback if line has no color: deduct from matching material + warehouse stocks
    if (stockDocs.length === 0 && !colorId) {
      const fallbackQuery = { material: materialId };
      if (warehouseId) fallbackQuery.warehouse = warehouseId;
      stockDocs = await Stock.find(fallbackQuery).sort({ createdAt: 1 });
    }

    for (const s of stockDocs) {
      if (remaining <= 0) break;
      const currentQty = Number(s.qty ?? s.balanceQty ?? 0);
      if (currentQty <= 0) continue;

      const take = Math.min(currentQty, remaining);
      const nextQty = Number((currentQty - take).toFixed(6));

      s.qty = nextQty;
      if ('balanceQty' in s) s.balanceQty = nextQty;
      await s.save();

      remaining = Number((remaining - take).toFixed(6));
    }

    if (remaining > 0) {
      const err = new Error(
        `Insufficient stock for material ${materialId} (short by ${remaining})`
      );
      err.statusCode = 400;
      throw err;
    }
  }
};

// 1. GET ALL MATERIAL ISSUES (Supports both legacy single-item & new multi-item)
router.get('/', async (req, res) => {
  try {
    const issues = await MaterialIssue.find()
      .populate(POPULATE_CONFIG)
      .sort({ createdAt: -1 });

    res.json(issues);
  } catch (err) {
    console.error('MaterialIssue Fetch Error:', err);
    res.status(500).json({ message: err.message });
  }
});

// 2. FINALIZE (Single GI / Return Note with all its items + Stock Deduction)
router.put('/:id/finalize', async (req, res) => {
  const { warehouse } = req.body;

  try {
    const issue = await MaterialIssue.findById(req.params.id);
    if (!issue) {
      return res.status(404).json({ message: 'Issuing record not found' });
    }
    if (issue.status === 'FULLY_ISSUED') {
      return res.status(400).json({ message: 'Issuing record is already finalized.' });
    }

    issue.status = 'FULLY_ISSUED';
    issue.dateIssued = new Date();

    if (warehouse && mongoose.Types.ObjectId.isValid(warehouse)) {
      const whId = new mongoose.Types.ObjectId(warehouse);
      issue.warehouse = whId;
      if (Array.isArray(issue.items) && issue.items.length > 0) {
        issue.items.forEach((it) => {
          if (!it.warehouse) it.warehouse = whId;
        });
      }
    }

    await deductStockForIssue(issue);
    await issue.save();

    const updatedIssue = await MaterialIssue.findById(issue._id).populate(POPULATE_CONFIG);
    res.json(updatedIssue);
  } catch (err) {
    console.error('Finalize Issuing Error:', err);
    res.status(err.statusCode || 500).json({ message: err.message });
  }
});

// 3. CREATE MANUAL PRODUCTION ISSUE — ONE GI DOCUMENT WITH ALL BOM ITEMS
router.post('/manual-issue', async (req, res) => {
  const { salesOrderId, productionOrderId, items, finalizeNow } = req.body;

  try {
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'No BOM items provided.' });
    }

    let finalSalesOrderId = salesOrderId;
    if (!finalSalesOrderId && productionOrderId) {
      const po = await mongoose.model('ProductionOrder').findById(productionOrderId);
      if (po) finalSalesOrderId = po.salesOrder;
    }

    const defaultWarehouse = await mongoose.model('Warehouse').findOne();
    const fallbackWarehouseId = defaultWarehouse ? defaultWarehouse._id : null;

    const formattedItems = items.map((item) => {
      const qty = Number(item.requiredQty ?? item.qty ?? 0);
      return {
        material: item.material?._id || item.material,
        color: item.color?._id || item.color || null,
        warehouse:
          item.warehouse?._id ||
          item.warehouse ||
          item.storeLocation?._id ||
          item.storeLocation ||
          fallbackWarehouseId,
        size: item.size || 'M',
        uom: item.uom || 'Pcs',
        issuedQty: qty,
        qty,
      };
    });

    const totalQty = formattedItems.reduce((sum, it) => sum + it.issuedQty, 0);
    const issueNo = await generateIssueNo('GI');
    const isFinal = Boolean(finalizeNow);

    const issueDoc = new MaterialIssue({
      issueNo,
      salesOrder: finalSalesOrderId || null,
      productionOrder: productionOrderId || null,
      warehouse: formattedItems[0]?.warehouse || fallbackWarehouseId,
      issueType: 'Manual',
      issueCategory: 'PRODUCTION',
      items: formattedItems,
      issuedQty: totalQty,
      status: isFinal ? 'FULLY_ISSUED' : 'PENDING_ISSUE',
      dateIssued: isFinal ? new Date() : null,
    });

    if (isFinal) {
      await deductStockForIssue(issueDoc);
    }

    const savedIssue = await issueDoc.save();
    res.status(201).json(savedIssue);
  } catch (err) {
    console.error('Error creating manual issue:', err);
    res.status(err.statusCode || 500).json({ message: err.message });
  }
});

// 4. CREATE SUPPLIER RETURN — ONE RETURN DOCUMENT WITH ALL RETURNED ITEMS
router.post('/supplier-return', async (req, res) => {
  const { grnId, supplierId, warehouseId, reason, items, finalizeNow } = req.body;

  try {
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Please provide at least one item to return.' });
    }

    const defaultWarehouse = warehouseId
      ? null
      : await mongoose.model('Warehouse').findOne();
    const finalWarehouseId = warehouseId || defaultWarehouse?._id || null;

    if (!finalWarehouseId) {
      return res.status(400).json({ message: 'Warehouse is required.' });
    }

    const formattedItems = items
      .filter((it) => (it.material?._id || it.material) && Number(it.returnQty) > 0)
      .map((it) => {
        const qty = Number(it.returnQty || 0);
        return {
          material: it.material?._id || it.material,
          color: it.color?._id || it.color || null,
          warehouse: it.storeLocation?._id || it.storeLocation || finalWarehouseId,
          size: it.size || 'M',
          uom: it.uom || 'Pcs',
          issuedQty: qty,
          qty,
        };
      });

    if (formattedItems.length === 0) {
      return res.status(400).json({ message: 'Return quantity must be greater than 0.' });
    }

    const totalQty = formattedItems.reduce((sum, it) => sum + it.issuedQty, 0);
    const issueNo = await generateIssueNo('RET');
    const isFinal = finalizeNow !== false;

    const returnDoc = new MaterialIssue({
      issueNo,
      salesOrder: null,
      productionOrder: null,
      warehouse: finalWarehouseId,
      issueType: 'Manual',
      issueCategory: 'SUPPLIER_RETURN',
      supplier: supplierId && mongoose.Types.ObjectId.isValid(supplierId) ? supplierId : null,
      grnReference: grnId && mongoose.Types.ObjectId.isValid(grnId) ? grnId : null,
      reason: reason || 'Damaged / Rejected Return to Supplier',
      items: formattedItems,
      issuedQty: totalQty,
      status: isFinal ? 'FULLY_ISSUED' : 'PENDING_ISSUE',
      dateIssued: isFinal ? new Date() : null,
    });

    if (isFinal) {
      await deductStockForIssue(returnDoc);
    }

    const savedReturn = await returnDoc.save();
    res.status(201).json(savedReturn);
  } catch (err) {
    console.error('Supplier Return Create Error:', err);
    res.status(err.statusCode || 500).json({ message: err.message });
  }
});

// 5. FETCH PRODUCTION ORDER BOM
router.get('/production-order-bom/:id', async (req, res) => {
  try {
    const po = await mongoose.model('ProductionOrder').findById(req.params.id)
      .populate('bomItems.material');
    if (!po) return res.status(404).json({ message: 'PO not found' });
    res.json(po.bomItems);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;