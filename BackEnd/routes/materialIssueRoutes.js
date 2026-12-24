const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const MaterialIssue = require('../models/MaterialIssue');

const generateIssueNo = async (prefix = 'GI') => {
  const count = await MaterialIssue.countDocuments();
  const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '').slice(2);
  return `${prefix}-${dateStr}-${(count + 1).toString().padStart(4, '0')}`;
};

// 1. GET ALL MATERIAL ISSUES (Supports both legacy single-item & new multi-item)
router.get('/', async (req, res) => {
  try {
    const issues = await MaterialIssue.find()
      .populate({ path: 'salesOrder', select: 'orderRef buyerName' })
      .populate({ path: 'productionOrder', select: 'productionOrderNo' })
      .populate({ path: 'material', select: 'materialName materialCode' })
      .populate({ path: 'color', select: 'name colorName code' })
      .populate({ path: 'warehouse', select: 'warehouseName warehouseCode' })
      .populate({ path: 'supplier', select: 'supplierName' })
      .populate({ path: 'grnReference', select: 'grnNo invoiceNo' })
      .populate({ path: 'items.material', select: 'materialName materialCode uom' })
      .populate({ path: 'items.color', select: 'name colorName code' })
      .populate({ path: 'items.warehouse', select: 'warehouseName warehouseCode' })
      .sort({ createdAt: -1 });

    res.json(issues);
  } catch (err) {
    console.error('MaterialIssue Fetch Error:', err);
    res.status(500).json({ message: err.message });
  }
});

// 2. FINALIZE (Single GI Note with all its items)
router.put('/:id/finalize', async (req, res) => {
  const { warehouse } = req.body;

  try {
    const issue = await MaterialIssue.findById(req.params.id);
    if (!issue) return res.status(404).json({ message: 'Issuing record not found' });

    issue.status = 'FULLY_ISSUED';
    issue.dateIssued = new Date();

    if (warehouse && mongoose.Types.ObjectId.isValid(warehouse)) {
      const whId = new mongoose.Types.ObjectId(warehouse);
      issue.warehouse = whId;
      // Update warehouse on all line items if not set
      if (Array.isArray(issue.items) && issue.items.length > 0) {
        issue.items.forEach((it) => {
          it.warehouse = whId;
        });
      }
    }

    await issue.save();

    const updatedIssue = await MaterialIssue.findById(issue._id)
      .populate({ path: 'salesOrder', select: 'orderRef buyerName' })
      .populate({ path: 'material', select: 'materialName materialCode' })
      .populate({ path: 'color', select: 'name colorName code' })
      .populate({ path: 'warehouse', select: 'warehouseName warehouseCode' })
      .populate({ path: 'supplier', select: 'supplierName' })
      .populate({ path: 'grnReference', select: 'grnNo invoiceNo' })
      .populate({ path: 'items.material', select: 'materialName materialCode uom' })
      .populate({ path: 'items.color', select: 'name colorName code' })
      .populate({ path: 'items.warehouse', select: 'warehouseName warehouseCode' });

    res.json(updatedIssue);
  } catch (err) {
    console.error('Finalize Issuing Error:', err);
    res.status(500).json({ message: err.message });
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
    const warehouseId = defaultWarehouse ? defaultWarehouse._id : null;

    const formattedItems = items.map((item) => {
      const qty = Number(item.requiredQty ?? item.qty ?? 0);
      return {
        material: item.material?._id || item.material,
        color: item.color?._id || item.color || null,
        warehouse: warehouseId,
        size: item.size || 'M',
        uom: item.uom || 'Pcs',
        issuedQty: qty,
        qty,
      };
    });

    const totalQty = formattedItems.reduce((sum, it) => sum + it.issuedQty, 0);
    const issueNo = await generateIssueNo('GI');
    const isFinal = Boolean(finalizeNow);

    const savedIssue = await MaterialIssue.create({
      issueNo,
      salesOrder: finalSalesOrderId || null,
      productionOrder: productionOrderId || null,
      warehouse: warehouseId,
      issueType: 'Manual',
      issueCategory: 'PRODUCTION',
      items: formattedItems,
      issuedQty: totalQty,
      status: isFinal ? 'FULLY_ISSUED' : 'PENDING_ISSUE',
      dateIssued: isFinal ? new Date() : null,
    });

    res.status(201).json(savedIssue);
  } catch (err) {
    console.error('Error creating manual issue:', err);
    res.status(500).json({ message: err.message });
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
    const isFinal = finalizeNow !== false; // default one-shot finalize for supplier return

    const savedReturn = await MaterialIssue.create({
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

    res.status(201).json(savedReturn);
  } catch (err) {
    console.error('Supplier Return Create Error:', err);
    res.status(500).json({ message: err.message });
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