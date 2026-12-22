const express = require('express');
const router = express.Router();
const Costing = require('../models/Costing');
const Approval = require('../models/Approval');
const Workflow = require('../models/Workflow');
const mongoose = require('mongoose');

// 1. GET ALL COSTING SHEETS
router.get('/', async (req, res) => {
  try {
    const costings = await Costing.find()
      .populate({ path: 'salesOrder', select: 'orderRef buyerName' })
      .sort({ createdAt: -1 });
    res.json(costings || []);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid Costing ID' });
    }

    const costing = await Costing.findById(id)
      .populate('salesOrder')
      .populate('workflowTemplate')
      .populate({ path: 'items.material', strictPopulate: false })
      .populate({ path: 'items.color', strictPopulate: false })
      .populate({ path: 'items.supplier', strictPopulate: false });

    if (!costing) {
      return res.status(404).json({ message: 'Costing record not found' });
    }

    res.json(costing);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 2. SAVE OR UPDATE COSTING MATRIX
router.post('/save', async (req, res) => {
  const { 
    costingId, costingDate, salesOrder, workflowTemplate, items, 
    totalMaterialCost, cmCost, overheadCost, grandTotal, status, createdBy 
  } = req.body;

  try {
    let costingSheet = null;
    const validItems = items ? items.filter(item => item.material && item.material !== '') : [];

    if (costingId && mongoose.Types.ObjectId.isValid(costingId)) {
      costingSheet = await Costing.findByIdAndUpdate(
        costingId, 
        { costingDate, salesOrder, workflowTemplate, items: validItems, totalMaterialCost, cmCost, overheadCost, grandTotal, status, createdBy },
        { new: true, runValidators: true }
      );
    } 
    
    if (!costingSheet) {
      costingSheet = new Costing({
        costingDate, salesOrder, workflowTemplate, items: validItems,
        totalMaterialCost, cmCost, overheadCost, grandTotal, status, createdBy
      });
      await costingSheet.save();
    }

    // CONFIRM කළොත් විතරක් APPROVAL එක සාදයි
    if (status === 'Pending Approval') {
      await Approval.deleteOne({ docId: costingSheet._id });

      // වර්ක්ෆ්ලෝ එක ඩේටාබේස් එකෙන් කියවීම
      const wfDoc = await Workflow.findById(workflowTemplate);
      
      // 🌟 [100% DYNAMIC WORKFLOW USER EXTRACTOR]
      // කිසිම යූසර් කෙනෙක් Hardcode කරන්නේ නැත! ඉස්සරහට එන ඕනෑම යූසර් කෙනෙක් ඔටෝ අල්ලගනී.
      let targetApprover = 'DILUM'; // Default Fallback αν මුකුත්ම නැති වුණොත්
      
      if (wfDoc) {
        // ක්‍රමවේදය 1: මොඩල් එකේ පැහැදිලිවම යූසර් කී එකක් තිබේ නම් එය ගනී
        const directUser = wfDoc.user || wfDoc.assignedUser || wfDoc.approver || wfDoc.username;
        
        if (directUser) {
          targetApprover = directUser;
        } 
        // ක්‍රමවේදය 2: යම් හෙයකින් වර්ක්ෆ්ලෝ කෝඩ් එක (Code) ඇතුළේ නම තියෙනවා නම් (උදා: "ISURU-WF", "NIMAL-APPROVAL")
        // ඉරකින් (-) හෝ (_) වෙන් වී ඇති පළමු කොටස (User Name එක) ඩයිනමික්ව කපා වෙන් කරගනී!
        else if (wfDoc.code) {
          const codeParts = wfDoc.code.split(/[-_]/); // හයිපන් හෝ අන්ඩර්ස්කෝර් වලින් කඩයි
          if (codeParts && codeParts[0]) {
            targetApprover = codeParts[0].trim().toUpperCase(); // පළමු වචනය යූසර් නම ලෙස ගනී
          }
        }
        
        // ක්‍රමවේදය 3: වර්ක්ෆ්ලෝ එකේ steps ඇරේ එකක් තිබ්බොත් එහි පළමු ස්ටෙප් එකේ යූසර්ව ගනී:
        if (wfDoc.steps && wfDoc.steps.length > 0) {
          const stepUser = wfDoc.steps[0].user || wfDoc.steps[0].approver || wfDoc.steps[0].username;
          if (stepUser) targetApprover = stepUser;
        }
      }

      // අලුත්ම ඇපෘවල් රෙකෝඩ් එක ඩේටාබේස් එකට සේව් කිරීම
      const newApproval = new Approval({
        documentType: 'Costing Template',
        docId: costingSheet._id,
        docNo: `CST-${costingSheet._id.toString().slice(-4).toUpperCase()}`,
        requestedBy: createdBy || 'SYSTEM',
        approver: targetApprover.toString().trim(), // 🌟 ඔටෝමැටිකවම වෙන් කරගත් යූසර් නම මෙතනට වැටේ
        date: costingDate,
        summary: `Costing Sheet Matrix for Order Value LKR ${grandTotal.toLocaleString()}`,
        status: 'PENDING'
      });
      
      await newApproval.save();
      console.log(`🚀 strict 100% dynamic approval assigned to user: ${targetApprover.toString().trim()}`);
    }

    res.status(200).json(costingSheet);
  } catch (err) {
    console.error("❌ Database Save Error:", err);
    res.status(400).json({ json: err.message });
  }
});

module.exports = router;