const express = require("express");
const router = express.Router();
const Approval = require("../models/Approval");
const SalesOrder = require("../models/SalesOrder");
const Costing = require("../models/Costing");
const GRN = require("../models/GRN");
const Material = require("../models/Material");
const FinishedGood = require("../models/FinishedGood");
const Stock = require("../models/Stock");

// Helper: Update stock when GRN is approved
const applyStockForApprovedGrn = async (items = []) => {
  for (const item of items) {
    if (item.material && item.storeLocation) {
      await Material.findByIdAndUpdate(item.material, {
        $inc: { stockBalance: Number(item.receivedQty || 0) },
      }).catch(() => {});

      await FinishedGood.findByIdAndUpdate(item.material, {
        $inc: { stockBalance: Number(item.receivedQty || 0) },
      }).catch(() => {});

      await Stock.findOneAndUpdate(
        {
          material: item.material,
          color: item.color,
          warehouse: item.storeLocation,
          unitPrice: Number(item.unitPrice || 0),
        },
        { $inc: { qty: Number(item.receivedQty || 0) } },
        { upsert: true, new: true },
      );
    }
  }
};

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
  const { status, user } = req.body;
  try {
    const normalizedStatus = status
      ? status.toString().toUpperCase()
      : "APPROVED";

    const approval = await Approval.findByIdAndUpdate(
      req.params.id,
      {
        status: normalizedStatus,
        approvedBy: user || "ADMIN",
        actionDate: new Date().toISOString().split("T")[0],
      },
      { new: true },
    );

    if (!approval) {
      return res.status(404).json({ message: "Approval request not found" });
    }

    const docType = (approval.documentType || "").toString().toLowerCase();
    const isApproved = normalizedStatus === "APPROVED";

    // 1. Sales Order
    if (docType.includes("sales order")) {
      await SalesOrder.findByIdAndUpdate(
        approval.docId,
        { status: isApproved ? "Completed" : "Draft" },
        { new: true },
      );
    }

    // 2. Costing Template
    if (docType.includes("costing")) {
      await Costing.findByIdAndUpdate(approval.docId, {
        status: isApproved ? "Completed" : "Draft",
      });

      const costingDoc = await Costing.findById(approval.docId);
      if (costingDoc && costingDoc.salesOrder && isApproved) {
        await SalesOrder.findByIdAndUpdate(costingDoc.salesOrder, {
          status: "Costed & Approved",
        });
      }
    }

    // 3. GRN / Returns
    if (docType.includes("grn")) {
      const grn = await GRN.findById(approval.docId);
      if (grn && grn.status !== "Completed") {
        grn.status = isApproved ? "Completed" : "Draft";
        if (isApproved) {
          grn.approvedBy = user || "ADMIN";
          grn.approvedAt = new Date();
        }
        await grn.save();

        if (isApproved) {
          await applyStockForApprovedGrn(grn.items || []);
        }
      }
    }

    res.json({ message: "Document action processed successfully!", approval });
  } catch (err) {
    console.error("Approval Action Error:", err);
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;