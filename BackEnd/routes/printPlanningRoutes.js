const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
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

const recalculatePlanQcAndStatus = async (planId) => {
  const planDoc = await PrintDailyPlan.findById(planId);
  if (!planDoc) return null;

  const outputs = await PrintDailyOutput.find({ plan: planId }).lean();
  const totalOutput = outputs.reduce(
    (s, o) => s + Number(o.outputQty ?? o.goodQty ?? 0),
    0,
  );
  const totalPass = outputs.reduce((s, o) => s + Number(o.qcPassQty ?? 0), 0);
  const totalReject = outputs.reduce(
    (s, o) =>
      s +
      Number(o.qcBreakdown?.printDamageB ?? 0) +
      Number(o.qcBreakdown?.printDamageC ?? 0) +
      Number(o.qcBreakdown?.fabricDamage ?? 0),
    0,
  );

  const allQcDone =
    outputs.length > 0 && outputs.every((o) => o.qcStatus === "QC_DONE");
  const totalAccounted = totalPass + totalReject;

  planDoc.qcStatus = allQcDone ? "QC Done" : "Pending QC";

  if (
    allQcDone &&
    (totalAccounted >= Number(planDoc.plannedQty || 0) ||
      totalOutput >= Number(planDoc.plannedQty || 0))
  ) {
    planDoc.status = "Completed";
  } else if (totalOutput > 0 || totalPass > 0) {
    planDoc.status = "In-Progress";
  }

  await planDoc.save();
  return planDoc;
};
// --- 1. PRODUCTION GROUPS ---

router.get("/groups", async (req, res) => {
  try {
    const groups = await ProductionGroup.find().sort({ groupCode: 1 });
    res.json(groups);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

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
      .populate("material", "itemCode itemName uom")
      .populate("color", "colorName colorCode name code")
      .sort({ createdAt: -1 });

    res.json(plans);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post("/plans", async (req, res) => {
  try {
    const {
      planDate,
      productionGroup,
      salesOrder,
      productionOrder,
      salesOrderLineId,
      material,
      color,
      size,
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
      salesOrderLineId: salesOrderLineId || "",
      material: material || null,
      color: color || null,
      size: size || "",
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

// Pending / Carry-Over plans from earlier dates
router.get("/pending-carryover", async (req, res) => {
  try {
    const beforeDate =
      String(req.query.beforeDate || "").trim() ||
      new Date().toISOString().split("T")[0];

    const candidates = await PrintDailyPlan.find({
      planDate: { $lt: beforeDate },
      status: { $nin: ["Completed", "Carried"] },
      $or: [{ carriedToPlan: null }, { carriedToPlan: { $exists: false } }],
    })
      .populate("productionGroup", "groupCode name leaderName")
      .populate("salesOrder", "orderRef buyerName totalQuantity")
      .populate("material", "itemCode itemName")
      .populate("color", "colorName name code")
      .sort({ planDate: 1, createdAt: -1 })
      .lean();

    const rows = await Promise.all(
      candidates.map(async (plan) => {
        const outputs = await PrintDailyOutput.find({ plan: plan._id }).lean();
        const totalOutput = outputs.reduce(
          (s, o) => s + Number(o.outputQty ?? o.goodQty ?? 0),
          0,
        );
        const totalPass = outputs.reduce(
          (s, o) => s + Number(o.qcPassQty ?? 0),
          0,
        );
        const remainingQty = Math.max(
          0,
          Number(plan.plannedQty || 0) - Math.max(totalOutput, totalPass),
        );

        return {
          ...plan,
          totalOutput,
          totalPass,
          remainingQty,
        };
      }),
    );

    res.json({
      beforeDate,
      count: rows.filter((r) => r.remainingQty > 0).length,
      data: rows.filter((r) => r.remainingQty > 0),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Carry forward a pending plan to a new date (creates new plan & marks old Carried)
router.post("/plans/:id/carry-forward", async (req, res) => {
  try {
    const { targetDate, qty } = req.body;
    if (!targetDate) {
      return res.status(400).json({ message: "targetDate is required." });
    }

    const source = await PrintDailyPlan.findById(req.params.id);
    if (!source) {
      return res.status(404).json({ message: "Source plan not found." });
    }

    // 1. Block duplicate carry-forward to the same targetDate
    const existingCarried = await PrintDailyPlan.findOne({
      carriedFromPlan: source._id,
      planDate: targetDate,
    }).lean();

    if (existingCarried) {
      return res.status(409).json({
        message: `Already forwarded to ${targetDate}.`,
        alreadyForwarded: true,
        carriedPlanId: existingCarried._id,
      });
    }

    if (source.status === "Carried" || source.carriedToPlan) {
      return res.status(409).json({
        message: "This plan has already been forwarded.",
        alreadyForwarded: true,
      });
    }

    const outputs = await PrintDailyOutput.find({ plan: source._id }).lean();
    const totalOutput = outputs.reduce(
      (s, o) => s + Number(o.outputQty ?? o.goodQty ?? 0),
      0,
    );
    const defaultRemaining = Math.max(
      1,
      Number(source.plannedQty || 0) - totalOutput,
    );
    const carryQty = Math.max(1, Number(qty || defaultRemaining));

    const allQcDone =
      outputs.length > 0 && outputs.every((o) => o.qcStatus === "QC_DONE");

    // 2. Create new plan on targetDate carrying latest QC state
    const carriedPlan = await PrintDailyPlan.create({
      planDate: targetDate,
      productionGroup: source.productionGroup,
      salesOrder: source.salesOrder,
      productionOrder: source.productionOrder || null,
      salesOrderLineId: source.salesOrderLineId || "",
      material: source.material || null,
      color: source.color || null,
      size: source.size || "",
      styleRef: source.styleRef || "",
      plannedQty: carryQty,
      shift: source.shift || "Day",
      status: totalOutput > 0 ? "In-Progress" : "Planned",
      qcStatus: allQcDone ? "QC Done" : source.qcStatus || "Pending QC",
      grnStatus: source.grnStatus || "None",
      carriedFromPlan: source._id,
      remarks: `Carried forward from ${source.planDate}${source.remarks ? ` · ${source.remarks}` : ""}`,
    });

    // 3. Move existing output & QC records to the new plan & targetDate
    if (outputs.length > 0) {
      await PrintDailyOutput.updateMany(
        { plan: source._id },
        {
          $set: {
            plan: carriedPlan._id,
            outputDate: targetDate,
          },
        },
      );
    }

    // 4. Mark old plan as Completed/Carried so it leaves Pending Carry-Over & Active
    source.status = "Completed";
    source.qcStatus = "QC Done";
    source.carriedToPlan = carriedPlan._id;
    source.remarks = `${source.remarks ? `${source.remarks} | ` : ""}Forwarded to ${targetDate}`;
    await source.save();

    await recalculatePlanQcAndStatus(carriedPlan._id);

    res.status(201).json(carriedPlan);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// --- 3. DAILY OUTPUTS (STAGE 1: FLOOR OUTPUT ONLY) ---

router.post("/outputs", async (req, res) => {
  try {
    const {
      plan,
      outputDate,
      productionGroup,
      salesOrder,
      outputQty,
      goodQty,
      recordedBy,
      remarks,
    } = req.body;

    const planDoc = await PrintDailyPlan.findById(plan);
    if (!planDoc) {
      return res.status(404).json({ message: "Daily plan not found." });
    }

    const effectiveSalesOrderId = salesOrder || planDoc.salesOrder;
    const effectiveGroupId = productionGroup || planDoc.productionGroup;
    const incomingQty = Number(outputQty ?? goodQty ?? 0);

    if (!Number.isFinite(incomingQty) || incomingQty <= 0) {
      return res
        .status(400)
        .json({ message: "Output qty must be greater than 0." });
    }

    const existingPlanOutputs = await PrintDailyOutput.find({ plan }).lean();
    const currentPlanOutput = existingPlanOutputs.reduce(
      (sum, o) => sum + Number(o.outputQty ?? o.goodQty ?? 0),
      0,
    );

    if (
      planDoc.plannedQty > 0 &&
      currentPlanOutput + incomingQty > planDoc.plannedQty &&
      !isAdminOverrideAllowed(req)
    ) {
      return res.status(400).json({
        message: `Output qty (${currentPlanOutput + incomingQty}) exceeds plan target (${planDoc.plannedQty}).`,
      });
    }

    const soForOutput = await SalesOrder.findById(effectiveSalesOrderId);
    const existingOutputs = await PrintDailyOutput.find({
      salesOrder: effectiveSalesOrderId,
    }).lean();
    const currentSoOutput = existingOutputs.reduce(
      (sum, o) => sum + Number(o.outputQty ?? o.goodQty ?? 0),
      0,
    );
    const maxAllowed = getAllowedQtyWithAllowance(
      soForOutput?.totalQuantity || 0,
      ALLOWANCE_PCT,
    );

    if (
      soForOutput?.totalQuantity > 0 &&
      currentSoOutput + incomingQty > maxAllowed &&
      !isAdminOverrideAllowed(req)
    ) {
      return res.status(400).json({
        message: `Total output (${currentSoOutput + incomingQty}) exceeds SO qty (${soForOutput.totalQuantity}) + ${ALLOWANCE_PCT}% allowance (${maxAllowed}).`,
      });
    }

    const newOutput = new PrintDailyOutput({
      plan,
      outputDate: outputDate || planDoc.planDate,
      productionGroup: effectiveGroupId,
      salesOrder: effectiveSalesOrderId,
      outputQty: incomingQty,
      goodQty: incomingQty,
      rejectQty: 0,
      reprintQty: 0,
      qcStatus: "PENDING_QC",
      qcPassQty: 0,
      qcBreakdown: {
        printDamageB: 0,
        printDamageC: 0,
        fabricDamage: 0,
      },
      reconciliationStatus: "UNRECONCILED",
      varianceQty: incomingQty,
      recordedBy: recordedBy || "System",
      remarks,
    });

    const saved = await newOutput.save();
    await recalculatePlanQcAndStatus(planDoc._id);

    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Stage 2: Record QC + 3-way Reject Breakdown + Reconciliation
router.post("/outputs/:id/qc", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid output ID." });
    }

    const outputDoc = await PrintDailyOutput.findById(req.params.id);
    if (!outputDoc) {
      return res
        .status(404)
        .json({ message: "Daily output record not found." });
    }

    const {
      qcPassQty,
      printDamageB = 0,
      printDamageC = 0,
      fabricDamage = 0,
      reprintQty = 0,
      checkedBy = "QC",
      remarks = "",
      markDone = false,
      overrideVariance = false,
      overrideReason = "",
    } = req.body;

    const passQty = Math.max(0, Number(qcPassQty || 0));
    const dmgB = Math.max(0, Number(printDamageB || 0));
    const dmgC = Math.max(0, Number(printDamageC || 0));
    const fabDmg = Math.max(0, Number(fabricDamage || 0));
    const repQty = Math.max(0, Number(reprintQty || 0));

    const totalReject = dmgB + dmgC + fabDmg;
    const baseOutput = Number(outputDoc.outputQty ?? outputDoc.goodQty ?? 0);
    const varianceQty = Number(
      (baseOutput - (passQty + totalReject)).toFixed(3),
    );

    let reconciliationStatus = "BALANCED";
    if (varianceQty > 0) reconciliationStatus = "SHORTAGE";
    else if (varianceQty < 0) reconciliationStatus = "OVERAGE";

    if (markDone && varianceQty !== 0) {
      if (!overrideVariance || !String(overrideReason || "").trim()) {
        return res.status(400).json({
          message: `Reconciliation mismatch (Variance: ${varianceQty}). Provide an override reason to mark QC Done.`,
          varianceQty,
          reconciliationStatus,
        });
      }
      reconciliationStatus = "OVERRIDE_APPROVED";
    }

    outputDoc.qcPassQty = passQty;
    outputDoc.goodQty = passQty;
    outputDoc.rejectQty = totalReject;
    outputDoc.reprintQty = repQty;
    outputDoc.qcBreakdown = {
      printDamageB: dmgB,
      printDamageC: dmgC,
      fabricDamage: fabDmg,
    };
    outputDoc.varianceQty = varianceQty;
    outputDoc.reconciliationStatus = reconciliationStatus;
    outputDoc.reconciliationOverrideReason = overrideVariance
      ? String(overrideReason || "").trim()
      : "";
    outputDoc.qcCheckedBy = String(checkedBy || "QC").trim();
    outputDoc.qcCheckedAt = new Date();
    outputDoc.qcRemarks = String(remarks || "").trim();
    outputDoc.qcStatus = markDone ? "QC_DONE" : "PARTIAL_QC";

    await outputDoc.save();
    await recalculatePlanQcAndStatus(outputDoc.plan);

    const populated = await PrintDailyOutput.findById(outputDoc._id)
      .populate("productionGroup", "groupCode name")
      .populate("salesOrder", "orderRef buyerName")
      .populate("plan", "planDate styleRef plannedQty status qcStatus");

    res.json(populated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.get("/outputs", async (req, res) => {
  try {
    const { date, planId, groupId, qcStatus } = req.query;
    const filter = {};
    if (date) filter.outputDate = date;
    if (planId) filter.plan = planId;
    if (groupId) filter.productionGroup = groupId;
    if (qcStatus) filter.qcStatus = qcStatus;

    const outputs = await PrintDailyOutput.find(filter)
      .populate("productionGroup", "groupCode name")
      .populate("salesOrder", "orderRef buyerName")
      .populate("plan", "planDate styleRef plannedQty status qcStatus")
      .sort({ createdAt: -1 });

    res.json(outputs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- 4. RECONCILIATION & CALENDAR ---

router.get("/reconciliation", async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().split("T")[0];

    const outputs = await PrintDailyOutput.find({ outputDate: date })
      .populate("productionGroup", "groupCode name")
      .populate("salesOrder", "orderRef buyerName totalQuantity")
      .populate("plan", "planDate styleRef plannedQty qcStatus grnStatus")
      .lean();

    const totals = outputs.reduce(
      (acc, o) => {
        const outQty = Number(o.outputQty ?? o.goodQty ?? 0);
        const passQty = Number(o.qcPassQty ?? 0);
        const b = Number(o.qcBreakdown?.printDamageB ?? 0);
        const c = Number(o.qcBreakdown?.printDamageC ?? 0);
        const f = Number(o.qcBreakdown?.fabricDamage ?? 0);
        const rej = b + c + f;
        const variance = Number((outQty - (passQty + rej)).toFixed(3));

        acc.outputQty += outQty;
        acc.qcPassQty += passQty;
        acc.printDamageB += b;
        acc.printDamageC += c;
        acc.fabricDamage += f;
        acc.totalReject += rej;
        acc.varianceQty = Number((acc.varianceQty + variance).toFixed(3));
        return acc;
      },
      {
        outputQty: 0,
        qcPassQty: 0,
        printDamageB: 0,
        printDamageC: 0,
        fabricDamage: 0,
        totalReject: 0,
        varianceQty: 0,
      },
    );

    res.json({
      date,
      count: outputs.length,
      totals,
      rows: outputs.map((o) => {
        const outQty = Number(o.outputQty ?? o.goodQty ?? 0);
        const passQty = Number(o.qcPassQty ?? 0);
        const b = Number(o.qcBreakdown?.printDamageB ?? 0);
        const c = Number(o.qcBreakdown?.printDamageC ?? 0);
        const f = Number(o.qcBreakdown?.fabricDamage ?? 0);
        const totalReject = b + c + f;
        return {
          ...o,
          outputQty: outQty,
          qcPassQty: passQty,
          printDamageB: b,
          printDamageC: c,
          fabricDamage: f,
          totalReject,
          varianceQty: Number((outQty - (passQty + totalReject)).toFixed(3)),
        };
      }),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/active-open", async (req, res) => {
  try {
    const plans = await PrintDailyPlan.find({
      status: { $ne: "Completed" },
    })
      .populate("productionGroup")
      .populate("salesOrder", "orderRef buyerName totalQuantity")
      .populate("productionOrder", "productionOrderNo")
      .populate("material", "itemCode itemName")
      .populate("color", "colorName colorCode name code")
      .sort({ planDate: 1, createdAt: -1 })
      .lean();

    const rows = await Promise.all(
      plans.map(async (plan) => {
        const planOutputs = await PrintDailyOutput.find({
          plan: plan._id,
        }).lean();
        const outputTotal = planOutputs.reduce(
          (sum, o) => sum + Number(o.outputQty ?? o.goodQty ?? 0),
          0,
        );
        const qcPassTotal = planOutputs.reduce(
          (sum, o) => sum + Number(o.qcPassQty ?? 0),
          0,
        );
        const totalReject = planOutputs.reduce(
          (sum, o) => sum + Number(o.rejectQty ?? 0),
          0,
        );

        const allOrderOutputs = await PrintDailyOutput.find({
          salesOrder: plan.salesOrder?._id,
        }).lean();
        const totalOutputToDate = allOrderOutputs.reduce(
          (sum, o) => sum + Number(o.outputQty ?? o.goodQty ?? 0),
          0,
        );
        const salesOrderQty = plan.salesOrder?.totalQuantity || 0;
        const balanceQty = Math.max(0, salesOrderQty - totalOutputToDate);

        return {
          planId: plan._id,
          planDate: plan.planDate,
          shift: plan.shift,
          status: plan.status,
          qcStatus: plan.qcStatus || "Pending QC",
          grnStatus: plan.grnStatus || "None",
          styleRef: plan.styleRef || "",
          salesOrder: plan.salesOrder,
          productionOrder: plan.productionOrder,
          material: plan.material,
          color: plan.color,
          size: plan.size || "",
          group: plan.productionGroup,
          membersCount: plan.productionGroup?.members?.length || 0,
          salesOrderQty,
          plannedToday: plan.plannedQty,
          outputToday: outputTotal,
          qcPassToday: qcPassTotal,
          totalRejectToday: totalReject,
          totalOutputToDate,
          balanceQty,
          remarks: plan.remarks || "",
        };
      }),
    );

    res.json({ count: rows.length, data: rows });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/calendar-summary", async (req, res) => {
  try {
    const month = String(req.query.month || "").trim(); // YYYY-MM
    const filter = month ? { planDate: { $regex: `^${month}` } } : {};

    const plans = await PrintDailyPlan.find(filter).lean();
    const dates = [...new Set(plans.map((p) => p.planDate))];
    const outputs = await PrintDailyOutput.find({
      outputDate: { $in: dates },
    }).lean();

    const map = new Map();
    for (const p of plans) {
      const entry = map.get(p.planDate) || {
        date: p.planDate,
        plansCount: 0,
        plannedQty: 0,
        outputQty: 0,
        qcDonePlans: 0,
        pendingQcPlans: 0,
      };
      entry.plansCount += 1;
      entry.plannedQty += Number(p.plannedQty || 0);
      if (p.qcStatus === "QC Done") entry.qcDonePlans += 1;
      else entry.pendingQcPlans += 1;
      map.set(p.planDate, entry);
    }

    for (const o of outputs) {
      const entry = map.get(o.outputDate);
      if (entry) {
        entry.outputQty += Number(o.outputQty ?? o.goodQty ?? 0);
      }
    }

    res.json({ month, days: [...map.values()] });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// --- 5. GROUP-WISE DAILY SUMMARY ---

router.get("/summary", async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().split("T")[0];

    const plans = await PrintDailyPlan.find({ planDate: date })
      .populate("productionGroup")
      .populate("salesOrder", "orderRef buyerName totalQuantity")
      .populate("productionOrder", "productionOrderNo")
      .populate("material", "itemCode itemName")
      .populate("color", "colorName colorCode name code");

    const summary = await Promise.all(
      plans.map(async (plan) => {
        const planOutputs = await PrintDailyOutput.find({ plan: plan._id });
        const outputToday = planOutputs
          .filter((o) => o.outputDate === date)
          .reduce((sum, o) => sum + Number(o.outputQty ?? o.goodQty ?? 0), 0);
        const qcPassToday = planOutputs
          .filter((o) => o.outputDate === date)
          .reduce((sum, o) => sum + Number(o.qcPassQty ?? 0), 0);
        const totalRejectToday = planOutputs
          .filter((o) => o.outputDate === date)
          .reduce((sum, o) => sum + Number(o.rejectQty ?? 0), 0);

        const allOrderOutputs = await PrintDailyOutput.find({
          salesOrder: plan.salesOrder?._id,
        });
        const totalOutputToDate = allOrderOutputs.reduce(
          (sum, o) => sum + Number(o.outputQty ?? o.goodQty ?? 0),
          0,
        );
        const salesOrderQty = plan.salesOrder?.totalQuantity || 0;
        const balanceQty = Math.max(0, salesOrderQty - totalOutputToDate);

        return {
          planId: plan._id,
          planDate: plan.planDate,
          shift: plan.shift,
          status: plan.status,
          qcStatus: plan.qcStatus || "Pending QC",
          grnStatus: plan.grnStatus || "None",
          styleRef: plan.styleRef || "",
          salesOrder: plan.salesOrder,
          productionOrder: plan.productionOrder,
          material: plan.material,
          color: plan.color,
          size: plan.size || "",
          group: plan.productionGroup,
          membersCount: plan.productionGroup?.members?.length || 0,
          salesOrderQty,
          plannedToday: plan.plannedQty,
          outputToday,
          qcPassToday,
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

// Completed & QC-Done print plans ready for FG GRN
router.get("/completed-queue", async (req, res) => {
  try {
    const q = String(req.query.q || "")
      .trim()
      .toLowerCase();

    const plans = await PrintDailyPlan.find({
      status: "Completed",
      qcStatus: "QC Done",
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
        const outputQty = outputs.reduce(
          (s, o) => s + Number(o.outputQty ?? o.goodQty ?? 0),
          0,
        );
        const goodQty = outputs.reduce(
          (s, o) => s + Number(o.qcPassQty ?? o.goodQty ?? 0),
          0,
        );
        const printDamageB = outputs.reduce(
          (s, o) => s + Number(o.qcBreakdown?.printDamageB ?? 0),
          0,
        );
        const printDamageC = outputs.reduce(
          (s, o) => s + Number(o.qcBreakdown?.printDamageC ?? 0),
          0,
        );
        const fabricDamage = outputs.reduce(
          (s, o) => s + Number(o.qcBreakdown?.fabricDamage ?? 0),
          0,
        );
        const rejectQty = printDamageB + printDamageC + fabricDamage;
        const reprintQty = outputs.reduce(
          (s, o) => s + Number(o.reprintQty ?? 0),
          0,
        );

        return {
          planId: plan._id,
          planDate: plan.planDate,
          shift: plan.shift,
          styleRef: plan.styleRef || plan.salesOrder?.orderRef || "",
          salesOrder: plan.salesOrder,
          group: plan.productionGroup,
          plannedQty: plan.plannedQty,
          outputQty,
          goodQty,
          rejectQty,
          printDamageB,
          printDamageC,
          fabricDamage,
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
