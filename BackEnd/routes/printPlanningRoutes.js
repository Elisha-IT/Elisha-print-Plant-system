const express = require("express");
const router = express.Router();
const ProductionGroup = require("../models/ProductionGroup");
const PrintDailyPlan = require("../models/PrintDailyPlan");
const PrintDailyOutput = require("../models/PrintDailyOutput");
const SalesOrder = require("../models/SalesOrder");

const ALLOWANCE_PCT = 3;

const getAllowedQtyWithAllowance = (orderQty, allowancePct = ALLOWANCE_PCT) => {
  const base = Number(orderQty || 0);
  if (base <= 0) return 0;
  return Math.ceil(base * (1 + allowancePct / 100));
};

const isAdminOverrideAllowed = (req) =>
  Boolean(req.body?.allowOverride) &&
  String(req.body?.recordedBy || req.body?.user || "")
    .trim()
    .toUpperCase() === "ADMIN";

// --- 1. PRODUCTION GROUPS ---

// Get all groups
router.get("/groups", async (req, res) => {
  try {
    const groups = await ProductionGroup.find().sort({ groupCode: 1 });
    res.json(groups);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Create a new group
router.post("/groups", async (req, res) => {
  try {
    const { groupCode, name, leaderName, members, dailyCapacity, status } =
      req.body;
    const newGroup = new ProductionGroup({
      groupCode,
      name,
      leaderName,
      members: members || [],
      dailyCapacity: Number(dailyCapacity) || 0,
      status: status || "Active",
    });

    const saved = await newGroup.save();
    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Update group details or members
router.put("/groups/:id", async (req, res) => {
  try {
    const updated = await ProductionGroup.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true },
    );
    if (!updated) {
      return res.status(404).json({ message: "Production group not found." });
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Delete group
router.delete("/groups/:id", async (req, res) => {
  try {
    const deleted = await ProductionGroup.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: "Production group not found." });
    }
    res.json({ message: "Production group removed successfully." });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- 2. DAILY PLANS ---

// Get plans by date (or all if no date query)
router.get("/plans", async (req, res) => {
  try {
    const { date, groupId } = req.query;
    const filter = {};
    if (date) filter.planDate = date;
    if (groupId) filter.productionGroup = groupId;

    const plans = await PrintDailyPlan.find(filter)
      .populate("productionGroup")
      .populate("salesOrder", "orderRef buyerName totalQuantity status")
      .populate("productionOrder", "productionOrderNo status")
      .sort({ createdAt: -1 });

    res.json(plans);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Create daily plan allocation (enforces SO Qty + 3% buffer)
router.post("/plans", async (req, res) => {
  try {
    const {
      planDate,
      productionGroup,
      salesOrder,
      productionOrder,
      styleRef,
      plannedQty,
      shift,
      remarks,
    } = req.body;

    const soDoc = await SalesOrder.findById(salesOrder);
    if (!soDoc) {
      return res.status(404).json({ message: "Sales order not found." });
    }

    const incomingPlanQty = Number(plannedQty);
    if (!Number.isFinite(incomingPlanQty) || incomingPlanQty <= 0) {
      return res
        .status(400)
        .json({ message: "Planned qty must be greater than 0." });
    }

    const existingPlans = await PrintDailyPlan.find({ salesOrder });
    const alreadyPlanned = existingPlans.reduce(
      (sum, p) => sum + (p.plannedQty || 0),
      0,
    );
    const maxAllowedPlanQty = getAllowedQtyWithAllowance(
      soDoc.totalQuantity,
      ALLOWANCE_PCT,
    );
    const remainingAllowedPlan = Math.max(
      0,
      maxAllowedPlanQty - alreadyPlanned,
    );

    if (
      soDoc.totalQuantity > 0 &&
      incomingPlanQty > remainingAllowedPlan &&
      !isAdminOverrideAllowed(req)
    ) {
      return res.status(400).json({
        message: `Planned qty (${incomingPlanQty}) exceeds allowed limit with ${ALLOWANCE_PCT}% buffer. Remaining allowed: ${remainingAllowedPlan} (SO: ${soDoc.totalQuantity}, Max: ${maxAllowedPlanQty}).`,
      });
    }

    const newPlan = new PrintDailyPlan({
      planDate,
      productionGroup,
      salesOrder,
      productionOrder: productionOrder || null,
      styleRef,
      plannedQty: incomingPlanQty,
      shift: shift || "Day",
      remarks,
    });

    const saved = await newPlan.save();
    const populated = await PrintDailyPlan.findById(saved._id)
      .populate("productionGroup")
      .populate("salesOrder", "orderRef buyerName totalQuantity status")
      .populate("productionOrder", "productionOrderNo status");

    res.status(201).json(populated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Update plan status or plannedQty
router.put("/plans/:id", async (req, res) => {
  try {
    const updated = await PrintDailyPlan.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true },
    )
      .populate("productionGroup")
      .populate("salesOrder", "orderRef buyerName totalQuantity status")
      .populate("productionOrder", "productionOrderNo status");

    if (!updated) {
      return res.status(404).json({ message: "Daily plan not found." });
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Delete daily plan
router.delete("/plans/:id", async (req, res) => {
  try {
    await PrintDailyOutput.deleteMany({ plan: req.params.id });
    const deleted = await PrintDailyPlan.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: "Daily plan not found." });
    }
    res.json({ message: "Daily plan and related outputs removed." });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- 3. DAILY OUTPUTS ---

// Log daily output against a plan (enforces SO Qty + 3% buffer BEFORE saving)
router.post("/outputs", async (req, res) => {
  try {
    const {
      plan,
      outputDate,
      productionGroup,
      salesOrder,
      goodQty,
      rejectQty,
      reprintQty,
      recordedBy,
      remarks,
    } = req.body;

    const planDoc = await PrintDailyPlan.findById(plan);
    if (!planDoc) {
      return res.status(404).json({ message: "Daily plan not found." });
    }

    const effectiveSalesOrderId = salesOrder || planDoc.salesOrder;
    const effectiveGroupId = productionGroup || planDoc.productionGroup;
    const incomingGood = Number(goodQty || 0);

    // 1. Check plan target
    const existingPlanOutputs = await PrintDailyOutput.find({ plan });
    const currentPlanGood = existingPlanOutputs.reduce(
      (sum, o) => sum + (o.goodQty || 0),
      0,
    );

    if (
      planDoc.plannedQty > 0 &&
      currentPlanGood + incomingGood > planDoc.plannedQty &&
      !isAdminOverrideAllowed(req)
    ) {
      return res.status(400).json({
        message: `Good output (${currentPlanGood + incomingGood}) exceeds plan target (${planDoc.plannedQty}).`,
      });
    }

    // 2. Check SO Qty + 3% allowance
    const soForOutput = await SalesOrder.findById(effectiveSalesOrderId);
    const existingOutputs = await PrintDailyOutput.find({
      salesOrder: effectiveSalesOrderId,
    });
    const currentGood = existingOutputs.reduce(
      (sum, o) => sum + (o.goodQty || 0),
      0,
    );
    const maxAllowedGood = getAllowedQtyWithAllowance(
      soForOutput?.totalQuantity || 0,
      ALLOWANCE_PCT,
    );

    if (
      soForOutput?.totalQuantity > 0 &&
      currentGood + incomingGood > maxAllowedGood &&
      !isAdminOverrideAllowed(req)
    ) {
      return res.status(400).json({
        message: `Total good output (${currentGood + incomingGood}) exceeds SO qty (${soForOutput.totalQuantity}) + ${ALLOWANCE_PCT}% allowance (${maxAllowedGood}).`,
      });
    }

    const newOutput = new PrintDailyOutput({
      plan,
      outputDate,
      productionGroup: effectiveGroupId,
      salesOrder: effectiveSalesOrderId,
      goodQty: incomingGood,
      rejectQty: Number(rejectQty || 0),
      reprintQty: Number(reprintQty || 0),
      recordedBy: recordedBy || "System",
      remarks,
    });

    const saved = await newOutput.save();

    // Update plan status based on total output for this plan
    const outputsForPlan = await PrintDailyOutput.find({ plan });
    const totalGood = outputsForPlan.reduce(
      (sum, item) => sum + (item.goodQty || 0),
      0,
    );
    if (totalGood >= planDoc.plannedQty) {
      planDoc.status = "Completed";
    } else if (totalGood > 0) {
      planDoc.status = "In-Progress";
    }
    await planDoc.save();

    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Get outputs for a specific plan or date
router.get("/outputs", async (req, res) => {
  try {
    const { date, planId, groupId } = req.query;
    const filter = {};
    if (date) filter.outputDate = date;
    if (planId) filter.plan = planId;
    if (groupId) filter.productionGroup = groupId;

    const outputs = await PrintDailyOutput.find(filter)
      .populate("productionGroup", "groupCode name")
      .populate("salesOrder", "orderRef buyerName")
      .sort({ createdAt: -1 });

    res.json(outputs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- 4. GROUP-WISE DAILY SUMMARY ---

router.get("/summary", async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().split("T")[0];

    const plans = await PrintDailyPlan.find({ planDate: date })
      .populate("productionGroup")
      .populate("salesOrder", "orderRef buyerName totalQuantity")
      .populate("productionOrder", "productionOrderNo");

    const summary = await Promise.all(
      plans.map(async (plan) => {
        const planOutputs = await PrintDailyOutput.find({ plan: plan._id });
        const outputToday = planOutputs
          .filter((o) => o.outputDate === date)
          .reduce((sum, o) => sum + (o.goodQty || 0), 0);
        const totalRejectToday = planOutputs
          .filter((o) => o.outputDate === date)
          .reduce((sum, o) => sum + (o.rejectQty || 0), 0);

        const allOrderOutputs = await PrintDailyOutput.find({
          salesOrder: plan.salesOrder?._id,
        });
        const totalOutputToDate = allOrderOutputs.reduce(
          (sum, o) => sum + (o.goodQty || 0),
          0,
        );
        const salesOrderQty = plan.salesOrder?.totalQuantity || 0;
        const balanceQty = Math.max(0, salesOrderQty - totalOutputToDate);

        return {
          planId: plan._id,
          planDate: plan.planDate,
          shift: plan.shift,
          status: plan.status,
          styleRef: plan.styleRef || "",
          salesOrder: plan.salesOrder,
          productionOrder: plan.productionOrder,
          group: plan.productionGroup,
          membersCount: plan.productionGroup?.members?.length || 0,
          salesOrderQty,
          plannedToday: plan.plannedQty,
          outputToday,
          totalRejectToday,
          totalOutputToDate,
          balanceQty,
          remarks: plan.remarks || "",
        };
      }),
    );

    res.json({ date, count: summary.length, data: summary });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Completed print plans ready for FG GRN
router.get("/completed-queue", async (req, res) => {
  try {
    const q = String(req.query.q || "")
      .trim()
      .toLowerCase();

    const plans = await PrintDailyPlan.find({
      status: "Completed",
      grnStatus: { $nin: ["Pending", "Posted"] },
    })
      .populate("productionGroup", "groupCode name leaderName")
      .populate("material", "itemCode itemName uom unitCost unitPrice")
      .populate("color", "colorName colorCode name code")
      .populate({
        path: "salesOrder",
        select: "orderRef buyerName totalQuantity items",
        populate: [
          {
            path: "items.material",
            select: "itemCode itemName uom unitCost unitPrice",
          },
          { path: "items.color", select: "colorName colorCode name code" },
        ],
      })
      .sort({ updatedAt: -1 });

    const queue = await Promise.all(
      plans.map(async (plan) => {
        const outputs = await PrintDailyOutput.find({ plan: plan._id });
        const goodQty = outputs.reduce((s, o) => s + (o.goodQty || 0), 0);
        const rejectQty = outputs.reduce((s, o) => s + (o.rejectQty || 0), 0);
        const reprintQty = outputs.reduce((s, o) => s + (o.reprintQty || 0), 0);

        return {
          planId: plan._id,
          planDate: plan.planDate,
          shift: plan.shift,
          styleRef: plan.styleRef || plan.salesOrder?.orderRef || "",
          salesOrder: plan.salesOrder,
          group: plan.productionGroup,
          plannedQty: plan.plannedQty,
          goodQty,
          rejectQty,
          reprintQty,
        };
      }),
    );

    const filtered = q
      ? queue.filter((item) => {
          const hay = [
            item.salesOrder?.orderRef,
            item.salesOrder?.buyerName,
            item.styleRef,
            item.group?.groupCode,
            item.group?.name,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        })
      : queue;

    res.json({ count: filtered.length, data: filtered });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
