const express = require("express");
const router = express.Router();
const Approval = require("../models/Approval");
const SalesOrder = require("../models/SalesOrder");
const Costing = require("../models/Costing");

// 1. GET PENDING APPROVALS FOR THE CURRENT LOGGED-IN USER ONLY
router.get("/pending", async (req, res) => {
  const { username, role } = req.query;

  try {
    if (!username) {
      return res
        .status(400)
        .json({ message: "Username query parameter is required." });
    }

    const allPending = await Approval.find({
      status: { $regex: /^pending$/i },
    }).sort({ createdAt: -1 });

    if (role && role.toString().toLowerCase() === "admin") {
      return res.json(allPending || []);
    }

    const loggedInUser = username.trim().toUpperCase();
    const filteredApprovals = allPending.filter((app) => {
      const targetUser = app.assignedUser || app.approver;
      if (!targetUser) return false;
      return targetUser.trim().toUpperCase() === loggedInUser;
    });

    res.json(filteredApprovals || []);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 2. APPROVAL ACTION (APPROVE / REJECT RUNNER)
router.post("/:id/action", async (req, res) => {
  const { status } = req.body; // ලැබෙන්නේ 'APPROVED' හෝ 'REJECTED' (හෝ lowercase වලින් විය හැක)
  try {
    console.log(
      "🔍 Action Request - ID:",
      req.params.id,
      "Status received:",
      status,
    );

    const normalizedStatus = status
      ? status.toString().toUpperCase()
      : "APPROVED";

    const approval = await Approval.findByIdAndUpdate(
      req.params.id,
      { status: normalizedStatus },
      { new: true },
    );

    if (!approval)
      return res.status(404).json({ message: "Approval request not found" });

    console.log(
      "🔍 Found Approval Doc:",
      approval.documentType,
      "DocID:",
      approval.docId,
    );

    // 🌟 1. Sales Order එකක් නම් (documentType එකේ අකුරු කොහොම තිබුණත් හරියටම අල්ලා ගනී)
    if (
      approval.documentType &&
      approval.documentType.toString().toLowerCase().includes("sales order")
    ) {
      const isApproved = normalizedStatus === "APPROVED";
      const finalStatus = isApproved ? "Completed" : "Draft";

      const updatedOrder = await SalesOrder.findByIdAndUpdate(
        approval.docId,
        { status: finalStatus },
        { new: true },
      );

      console.log(
        `✅ Sales Order (${approval.docId}) status successfully changed to: ${finalStatus}`,
      );
    }

    // 🌟 2. Costing Template එකක් නම්
    if (
      approval.documentType &&
      approval.documentType.toString().toLowerCase().includes("costing")
    ) {
      const isApproved = normalizedStatus === "APPROVED";
      const finalCostingStatus = isApproved ? "Completed" : "Draft";

      await Costing.findByIdAndUpdate(approval.docId, {
        status: finalCostingStatus,
      });

      const costingDoc = await Costing.findById(approval.docId);
      if (costingDoc && costingDoc.salesOrder && isApproved) {
        await SalesOrder.findByIdAndUpdate(costingDoc.salesOrder, {
          status: "Costed & Approved",
        });
      }
    }

    res.json({ message: `Document action processed successfully!`, approval });
  } catch (err) {
    console.error("❌ Approval Action Error:", err);
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
