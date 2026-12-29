const express = require('express');
const router = express.Router();
const SalesOrder = require('../models/SalesOrder');
const Approval = require('../models/Approval');
const Stock = require('../models/Stock'); 
const MaterialIssue = require('../models/MaterialIssue'); 
const Workflow = require('../models/Workflow'); 
const mongoose = require('mongoose');

// 1. GET ALL SALES ORDERS
router.get('/', async (req, res) => {
  try {
    const orders = await SalesOrder.find()
      .populate({
        path: 'items.material',
        model: 'FinishedGood'
      })
      .populate('items.color')
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 1.1 GET SINGLE SALES ORDER BY ID
router.get('/:id', async (req, res) => {
  try {
    const order = await SalesOrder.findById(req.params.id)
      .populate({
        path: 'items.material',
        model: 'FinishedGood'
      })
      .populate('items.color');
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json(order);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 2. CREATE NEW SALES ORDER BASE ENTRY
router.post('/', async (req, res) => {
  const { orderRef, buyerName, shipmentDate, workflowTemplate, warehouse, status } = req.body;
  try {
    const newOrder = new SalesOrder({ 
      orderRef, 
      buyerName, 
      shipmentDate, 
      workflowTemplate,
      warehouse,
      items: [],
      totalQuantity: 0,
      totalAmount: 0,
      status: status || 'Draft' 
    });
    
    const savedOrder = await newOrder.save();
    res.status(201).json(savedOrder);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 3. ADD ITEM TO SALES ORDER BREAKDOWN GRID
router.post('/:id/items', async (req, res) => {
  const { material, printNumber, color, size, quantity, unitPrice, warehouse } = req.body;
  const reqQty = Number(quantity || 0);

  try {
    const order = await SalesOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const cleanMaterialId = material && material._id ? String(material._id).trim() : String(material || '').trim();
    const cleanPrintNo = String(printNumber || '').trim();
    if (!cleanMaterialId || !cleanPrintNo) {
      return res.status(400).json({ message: 'Material and Print Number are required.' });
    }

    const rawColorId = color && color._id ? String(color._id).trim() : String(color || '').trim();
    const cleanColorId = mongoose.Types.ObjectId.isValid(rawColorId)
      ? new mongoose.Types.ObjectId(rawColorId)
      : null;
    const cleanSize = String(size || '').trim();

    let queryFilter = {
      material: new mongoose.Types.ObjectId(cleanMaterialId)
    };
    if (cleanColorId) queryFilter.color = cleanColorId;
    if (warehouse) queryFilter.warehouse = warehouse;

    const availableStocks = await Stock.find(queryFilter);

    let remainingToIssue = reqQty;
    let totalAutoIssued = 0;

    for (let stockDoc of availableStocks) {
      if (remainingToIssue <= 0) break;

      const stockQty = stockDoc.qty !== undefined ? stockDoc.qty : (stockDoc.availableQty || 0);
      if (stockQty <= 0) continue;

      const issueFromThisWarehouse = Math.min(stockQty, remainingToIssue);

      await Stock.findByIdAndUpdate(stockDoc._id, {
        $inc: { qty: -issueFromThisWarehouse }
      });

      const newIssueNode = new MaterialIssue({
        salesOrder: order._id,
        material: new mongoose.Types.ObjectId(cleanMaterialId),
        color: cleanColorId || stockDoc.color || null,
        size: cleanSize,
        warehouse: stockDoc.warehouse,
        issuedQty: issueFromThisWarehouse,
        status: 'PENDING_ISSUE'
      });
      await newIssueNode.save();

      remainingToIssue -= issueFromThisWarehouse;
      totalAutoIssued += issueFromThisWarehouse;
    }

    order.items.push({
      material: new mongoose.Types.ObjectId(cleanMaterialId),
      printNumber: cleanPrintNo,
      color: cleanColorId,
      size: cleanSize,
      quantity: reqQty,
      netRequiredQty: Number(remainingToIssue),
      autoIssuedQty: Number(totalAutoIssued),
      unitPrice: Number(unitPrice || 0)
    });

    order.totalQuantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
    order.totalAmount = order.items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);

    await order.save();

    const populatedOrder = await SalesOrder.findById(order._id)
      .populate({ path: 'items.material', model: 'FinishedGood' })
      .populate('items.color');

    res.json(populatedOrder);
  } catch (err) {
    console.error('❌ MRP Error inside Sales Order Breakdown:', err);
    res.status(400).json({ message: err.message });
  }
});

// 4.1 UPDATE SALES ORDER STATUS (🌟 100% Fixed Workflow & User ObjectId Resolution)
router.put('/:id/status', async (req, res) => {
  const { status, workflowId, requestedBy } = req.body; 

  try {
    const order = await SalesOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Sales Order not found' });

    if (order.status === 'Completed') {
      return res.status(400).json({ message: 'This Sales Order is already completed.' });
    }

    order.status = status; 
    if (workflowId) {
      order.workflowTemplate = workflowId;
    }
    await order.save();

    // 🌟 'Submit For Approval' කළ විට තෝරාගත් වර්ක්ෆ්ලෝ එකෙන් නිවැරදි යූසර් අල්ලා ගැනීම
    if (status === 'Pending Approval') {
      let assignedUser = '';
      let currentWorkflowStep = 1;
      let totalWorkflowLevels = 1;

      const targetWorkflowId = workflowId || order.workflowTemplate;
      console.log("🔍 Resolved Workflow ID for Approval:", targetWorkflowId);

      if (targetWorkflowId && mongoose.Types.ObjectId.isValid(targetWorkflowId)) {
        // 🌟 'usersConfiguration.user' පමණක් පොපුලේට් කරමු
        const workflowDoc = await Workflow.findById(targetWorkflowId).populate('usersConfiguration.user');
        console.log("🔍 Full Workflow Document Found:", JSON.stringify(workflowDoc, null, 2));

        if (workflowDoc && workflowDoc.usersConfiguration && workflowDoc.usersConfiguration.length > 0) {
          const configList = workflowDoc.usersConfiguration;
          const sortedConfigs = configList.sort((a, b) => (a.order || 1) - (b.order || 1));
          const firstConfig = sortedConfigs[0];
          
          console.log("🔍 First Config Node:", firstConfig);

          let targetUserObj = firstConfig.user || firstConfig.assignedUser || firstConfig.approver;
          
          if (targetUserObj) {
            if (typeof targetUserObj === 'object' && (targetUserObj.username || targetUserObj.name)) {
              assignedUser = targetUserObj.username || targetUserObj.name;
            } else if (mongoose.Types.ObjectId.isValid(String(targetUserObj))) {
              try {
                const User = mongoose.model('User');
                const userDoc = await User.findById(targetUserObj);
                if (userDoc) {
                  assignedUser = userDoc.username || userDoc.name || userDoc.email || '';
                  console.log("✅ Successfully Fetched User Name from DB:", assignedUser);
                }
              } catch (uErr) {
                console.error("⚠️ Could not fetch User model:", uErr.message);
              }
            } else {
              assignedUser = String(targetUserObj);
            }
          }
        }
      }

      if (!assignedUser || assignedUser.trim() === '') {
        assignedUser = requestedBy || 'Admin';
      }

      console.log("👉 Final Resolved Assigned User for Approval Notification:", assignedUser);

      await Approval.findOneAndUpdate(
        { docId: order._id },
        {
          documentType: 'Sales Order',
          docId: order._id,
          docNo: order.orderRef,
          requestedBy: requestedBy || 'System User',
          assignedUser: assignedUser.trim(), 
          currentStep: currentWorkflowStep,
          totalLevels: totalWorkflowLevels,
          date: order.shipmentDate || new Date().toISOString().split('T')[0],
          summary: `Buyer: ${order.buyerName} | Total Items: ${order.totalQuantity} | Total Value: LKR ${order.totalAmount}`,
          status: 'PENDING'
        },
        { upsert: true, new: true }
      );
    }

    if (status === 'Completed') {
      const linkedIssues = await MaterialIssue.find({ salesOrder: order._id });

      for (let issueDoc of linkedIssues) {
        if (issueDoc.issuedQty > 0) {
          issueDoc.status = 'PENDING_ISSUE'; 
          await issueDoc.save();
        } else {
          await MaterialIssue.findByIdAndDelete(issueDoc._id);
        }
      }
    }

    const populatedOrder = await SalesOrder.findById(order._id)
      .populate({
        path: 'items.material',
        model: 'FinishedGood'
      })
      .populate('items.color');

    res.json(populatedOrder);
  } catch (err) {
    console.error("❌ Status Update Route Error:", err);
    res.status(500).json({ message: err.message });
  }
});

// 5. DELETE ITEM FROM BREAKDOWN GRID
router.delete('/:id/items/:itemId', async (req, res) => {
  try {
    const order = await SalesOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const targetItem = order.items.find(item => item._id.toString() === req.params.itemId);
    
    if (targetItem) {
      const cleanMatId = targetItem.material && targetItem.material._id ? targetItem.material._id : targetItem.material;
      const cleanColId = targetItem.color && targetItem.color._id ? targetItem.color._id : targetItem.color;

      const linkedIssues = await MaterialIssue.find({ salesOrder: order._id, material: cleanMatId, color: cleanColId, status: 'PENDING_ISSUE' });
      for (let issueDoc of linkedIssues) {
        await Stock.findOneAndUpdate(
          { material: issueDoc.material, color: issueDoc.color, warehouse: issueDoc.warehouse }, 
          { $inc: { qty: issueDoc.issuedQty } }
        );
        await MaterialIssue.findByIdAndDelete(issueDoc._id);
      }
    }

    order.items = order.items.filter(item => item._id.toString() !== req.params.itemId);

    order.totalQuantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
    order.totalAmount = order.items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);

    const updatedOrder = await order.save();
    
    const populatedOrder = await SalesOrder.findById(updatedOrder._id)
      .populate({
        path: 'items.material',
        model: 'FinishedGood'
      })
      .populate('items.color');

    res.json(populatedOrder);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;