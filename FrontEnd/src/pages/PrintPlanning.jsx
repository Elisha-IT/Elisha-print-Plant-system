import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  Calendar,
  Users,
  Plus,
  CheckCircle2,
  Loader2,
  X,
  ClipboardList,
  Layers,
  Trash2,
  Pencil,
  ShieldCheck,
  ArrowRightCircle,
  AlertTriangle,
  Search,
} from "lucide-react";
import { printPlanningApi } from "../api/printPlanningApi";
import { salesOrderApi } from "../api/salesOrderApi";

const todayStr = () => new Date().toISOString().split("T")[0];
const monthStr = (dateStr) => String(dateStr || todayStr()).slice(0, 7);

const emptyGroupForm = {
  groupCode: "",
  name: "",
  leaderName: "",
  dailyCapacity: 500,
  status: "Active",
  members: [{ name: "", role: "Operator" }],
};

const emptyPlanForm = (date = todayStr()) => ({
  planDate: date,
  productionGroup: "",
  salesOrder: "",
  salesOrderLineId: "",
  material: "",
  color: "",
  size: "",
  styleRef: "",
  plannedQty: "",
  shift: "Day",
  remarks: "",
});

const getEntityId = (val) => {
  if (!val) return "";
  if (typeof val === "string") return val;
  return String(val._id || val.id || "");
};

const getSoLineKey = (line, idx) => {
  if (!line) return "";
  if (line._id) return String(line._id);
  const matId = getEntityId(line.finishedGood || line.material || line.itemId);
  const colId = getEntityId(line.color);
  const sizeStr = String(line.size || "")
    .trim()
    .toUpperCase();
  return `${idx}:${matId}:${colId}:${sizeStr}`;
};

const getSoLineQty = (line) =>
  Number(line?.quantity ?? line?.orderQty ?? line?.qty ?? 0) || 0;

const getColorLabel = (colorVal) => {
  if (!colorVal) return "";
  if (typeof colorVal === "object") {
    return colorVal.colorName || colorVal.name || colorVal.nameS || "";
  }
  return "";
};

const PrintPlanning = () => {
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [calendarMonth, setCalendarMonth] = useState(monthStr(todayStr()));

  const [groups, setGroups] = useState([]);
  const [salesOrders, setSalesOrders] = useState([]);
  const [allPlans, setAllPlans] = useState([]);
  const [allActiveRows, setAllActiveRows] = useState([]);
  const [summaryRows, setSummaryRows] = useState([]);
  const [carryOverRows, setCarryOverRows] = useState([]);
  const [qcOutputs, setQcOutputs] = useState([]);
  const [calendarDays, setCalendarDays] = useState([]);
  const [reconTotals, setReconTotals] = useState({
    outputQty: 0,
    qcPassQty: 0,
    printDamageB: 0,
    printDamageC: 0,
    fabricDamage: 0,
    totalReject: 0,
    varianceQty: 0,
  });

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Searchable SO state for Assign Plan modal
  const [soSearchTerm, setSoSearchTerm] = useState("");
  const [isSoDropdownOpen, setIsSoDropdownOpen] = useState(false);
  const soDropdownRef = useRef(null);

  // Modals & Tabs
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  const [showRosterModal, setShowRosterModal] = useState(false);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [outputTargetRow, setOutputTargetRow] = useState(null);
  const [qcTargetOutput, setQcTargetOutput] = useState(null);
  const [viewTab, setViewTab] = useState("active"); // active | carryover | qc | completed | calendar

  // Forms
  const [groupForm, setGroupForm] = useState(emptyGroupForm);
  const [planForm, setPlanForm] = useState(() => emptyPlanForm(todayStr()));
  const [outputForm, setOutputForm] = useState({
    outputDate: todayStr(),
    outputQty: "",
    recordedBy: (localStorage.getItem("username") || "System").toUpperCase(),
    remarks: "",
  });
  const [qcForm, setQcForm] = useState({
    qcPassQty: 0,
    printDamageB: 0,
    printDamageC: 0,
    fabricDamage: 0,
    reprintQty: 0,
    checkedBy: (localStorage.getItem("username") || "QC").toUpperCase(),
    remarks: "",
    markDone: true,
    overrideVariance: false,
    overrideReason: "",
  });

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (soDropdownRef.current && !soDropdownRef.current.contains(e.target)) {
        setIsSoDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  // All open/pending plans across all dates & months
  const activeRows = useMemo(
    () => allActiveRows.filter((r) => r.status !== "Completed"),
    [allActiveRows],
  );
  const completedRows = useMemo(
    () => summaryRows.filter((r) => r.status === "Completed"),
    [summaryRows],
  );

  const selectedSalesOrder = useMemo(
    () =>
      salesOrders.find((o) => String(o._id) === String(planForm.salesOrder)),
    [salesOrders, planForm.salesOrder],
  );

  const plansForBalance = useMemo(
    () => (allPlans.length > 0 ? allPlans : summaryRows),
    [allPlans, summaryRows],
  );

  const getSoAlreadyPlanned = useCallback(
    (soId) => {
      if (!soId) return 0;
      return plansForBalance
        .filter((p) => getEntityId(p.salesOrder) === String(soId))
        .reduce(
          (sum, p) => sum + (Number(p.plannedQty ?? p.plannedToday) || 0),
          0,
        );
    },
    [plansForBalance],
  );

  const availableSalesOrders = useMemo(() => {
    return salesOrders.filter((so) => {
      const st = String(so.status || "").toLowerCase();
      if (["completed", "closed", "cancelled", "delivered"].includes(st)) {
        return false;
      }

      const soQty = Number(so.totalQuantity || 0);
      if (soQty <= 0) return false;

      const maxWith3Pct = Math.ceil(soQty * 1.03);
      const alreadyPlanned = getSoAlreadyPlanned(so._id);
      const remaining = Math.max(0, maxWith3Pct - alreadyPlanned);

      const hasCompletedPlanForSo = plansForBalance.some(
        (p) =>
          getEntityId(p.salesOrder) === String(so._id) &&
          p.status === "Completed" &&
          p.qcStatus === "QC Done" &&
          remaining <= 0,
      );

      if (hasCompletedPlanForSo) return false;
      return remaining > 0;
    });
  }, [salesOrders, getSoAlreadyPlanned, plansForBalance]);

  const filteredSalesOrders = useMemo(() => {
    const q = soSearchTerm.trim().toLowerCase();
    if (!q) return availableSalesOrders;
    return availableSalesOrders.filter((so) => {
      const ref = String(so.orderRef || "").toLowerCase();
      const buyer = String(so.buyerName || "").toLowerCase();
      const style = String(so.styleRef || "").toLowerCase();
      return ref.includes(q) || buyer.includes(q) || style.includes(q);
    });
  }, [availableSalesOrders, soSearchTerm]);

  const getLineAlreadyPlanned = useCallback(
    (soId, line, idx) => {
      if (!soId || !line) return 0;
      const lineKey = getSoLineKey(line, idx);
      const lineMatId = getEntityId(
        line.finishedGood || line.material || line.itemId,
      );
      const lineColorId = getEntityId(line.color);
      const lineSize = String(line.size || "")
        .trim()
        .toLowerCase();

      return plansForBalance
        .filter((r) => getEntityId(r.salesOrder) === String(soId))
        .filter((r) => {
          if (r.salesOrderLineId && String(r.salesOrderLineId) === lineKey) {
            return true;
          }
          const rMatId = getEntityId(r.material || r.finishedGood);
          const rColorId = getEntityId(r.color);
          const rSize = String(r.size || "")
            .trim()
            .toLowerCase();

          if (!lineMatId || rMatId !== lineMatId) return false;
          if (lineColorId && rColorId && rColorId !== lineColorId) return false;
          if (lineSize && rSize && rSize !== lineSize) return false;
          return true;
        })
        .reduce(
          (sum, r) => sum + (Number(r.plannedQty ?? r.plannedToday) || 0),
          0,
        );
    },
    [plansForBalance],
  );

  const selectedLineMeta = useMemo(() => {
    const lines = selectedSalesOrder?.items || [];
    if (!lines.length || !planForm.salesOrderLineId) return null;

    const idx = lines.findIndex(
      (line, i) => getSoLineKey(line, i) === String(planForm.salesOrderLineId),
    );
    if (idx === -1) return null;

    const line = lines[idx];
    const orderQty = getSoLineQty(line);
    const maxWith3Pct = Math.ceil(orderQty * 1.03);
    const plannedSoFar = getLineAlreadyPlanned(
      selectedSalesOrder._id,
      line,
      idx,
    );
    const balanceQty = Math.max(0, maxWith3Pct - plannedSoFar);

    return {
      line,
      index: idx,
      orderQty,
      maxWith3Pct,
      plannedSoFar,
      balanceQty,
    };
  }, [selectedSalesOrder, planForm.salesOrderLineId, getLineAlreadyPlanned]);

  const loadAll = useCallback(async (date, month) => {
    try {
      setLoading(true);
      const [
        groupsRes,
        ordersRes,
        plansRes,
        activeRes,
        summaryRes,
        carryRes,
        outputsRes,
        reconRes,
        calRes,
      ] = await Promise.all([
        printPlanningApi.getGroups().catch(() => ({ data: [] })),
        salesOrderApi.getAllOrders().catch(() => ({ data: [] })),
        printPlanningApi.getPlans().catch(() => ({ data: [] })),
        printPlanningApi
          .getActiveOpen()
          .catch(() => ({ data: { data: [] } })),
        printPlanningApi.getSummary(date).catch(() => ({ data: { data: [] } })),
        printPlanningApi
          .getPendingCarryover(date)
          .catch(() => ({ data: { data: [] } })),
        printPlanningApi.getOutputs({ date }).catch(() => ({ data: [] })),
        printPlanningApi
          .getReconciliation(date)
          .catch(() => ({ data: { totals: reconTotals } })),
        printPlanningApi
          .getCalendarSummary(month)
          .catch(() => ({ data: { days: [] } })),
      ]);

      setGroups(Array.isArray(groupsRes.data) ? groupsRes.data : []);
      setSalesOrders(Array.isArray(ordersRes.data) ? ordersRes.data : []);
      setAllPlans(Array.isArray(plansRes.data) ? plansRes.data : []);
      setAllActiveRows(
        Array.isArray(activeRes.data?.data) ? activeRes.data.data : [],
      );
      setSummaryRows(
        Array.isArray(summaryRes.data?.data) ? summaryRes.data.data : [],
      );
      setCarryOverRows(
        Array.isArray(carryRes.data?.data) ? carryRes.data.data : [],
      );
      setQcOutputs(Array.isArray(outputsRes.data) ? outputsRes.data : []);
      if (reconRes.data?.totals) setReconTotals(reconRes.data.totals);
      setCalendarDays(Array.isArray(calRes.data?.days) ? calRes.data.days : []);
    } catch (err) {
      console.error("Failed to load print planning data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const m = monthStr(selectedDate);
    setCalendarMonth(m);
    loadAll(selectedDate, m);
    setPlanForm((prev) => ({ ...prev, planDate: selectedDate }));
  }, [selectedDate, loadAll]);

  const openPlanModalWithReset = () => {
    setPlanForm(emptyPlanForm(selectedDate));
    setSoSearchTerm("");
    setIsSoDropdownOpen(false);
    setShowPlanModal(true);
  };

  // --- Sales Order & Line Handlers ---
  const handleSelectSalesOrder = (so) => {
    if (!so) {
      setPlanForm((prev) => ({
        ...prev,
        salesOrder: "",
        salesOrderLineId: "",
        material: "",
        color: "",
        size: "",
        styleRef: "",
        plannedQty: "",
      }));
      setSoSearchTerm("");
      setIsSoDropdownOpen(false);
      return;
    }

    const soId = so._id;
    setSoSearchTerm(`${so.orderRef} (${so.totalQuantity} pcs)`);
    setIsSoDropdownOpen(false);

    const lines = Array.isArray(so.items) ? so.items : [];
    if (lines.length > 0) {
      const firstLine = lines[0];
      const lineKey = getSoLineKey(firstLine, 0);
      const lineQty = getSoLineQty(firstLine);
      const plannedSoFar = getLineAlreadyPlanned(soId, firstLine, 0);
      const balanceQty = Math.max(0, Math.ceil(lineQty * 1.03) - plannedSoFar);

      setPlanForm((prev) => ({
        ...prev,
        salesOrder: soId,
        salesOrderLineId: lineKey,
        material: getEntityId(
          firstLine.finishedGood || firstLine.material || firstLine.itemId,
        ),
        color: getEntityId(firstLine.color),
        size: String(firstLine.size || "").trim(),
        styleRef:
          firstLine.itemCode ||
          firstLine.styleRef ||
          firstLine.finishedGood?.itemCode ||
          firstLine.material?.itemCode ||
          firstLine.itemName ||
          "",
        plannedQty: balanceQty > 0 ? balanceQty : "",
      }));
      return;
    }

    const maxWith3Pct = Math.ceil((Number(so.totalQuantity) || 0) * 1.03);
    const alreadyPlanned = getSoAlreadyPlanned(soId);
    const balanceQty = Math.max(0, maxWith3Pct - alreadyPlanned);

    setPlanForm((prev) => ({
      ...prev,
      salesOrder: soId,
      salesOrderLineId: "",
      styleRef: so.orderRef || "",
      plannedQty: balanceQty > 0 ? balanceQty : "",
    }));
  };

  const handleSelectSalesOrderLine = (lineKey) => {
    if (!selectedSalesOrder) return;
    const lines = selectedSalesOrder.items || [];
    const idx = lines.findIndex((line, i) => getSoLineKey(line, i) === lineKey);
    if (idx === -1) return;
    const line = lines[idx];
    const lineQty = getSoLineQty(line);
    const plannedSoFar = getLineAlreadyPlanned(
      selectedSalesOrder._id,
      line,
      idx,
    );
    const balanceQty = Math.max(0, Math.ceil(lineQty * 1.03) - plannedSoFar);

    setPlanForm((prev) => ({
      ...prev,
      salesOrderLineId: lineKey,
      material: getEntityId(line.finishedGood || line.material || line.itemId),
      color: getEntityId(line.color),
      size: String(line.size || "").trim(),
      styleRef:
        line.itemCode ||
        line.styleRef ||
        line.finishedGood?.itemCode ||
        line.material?.itemCode ||
        line.itemName ||
        prev.styleRef,
      plannedQty: balanceQty > 0 ? balanceQty : "",
    }));
  };

  // --- Group Handlers ---
  const openCreateGroupModal = () => {
    setEditingGroup(null);
    setGroupForm({
      ...emptyGroupForm,
      members: [{ name: "", role: "Operator" }],
    });
    setShowGroupModal(true);
  };

  const openEditGroupModal = (group) => {
    if (!group) return;
    setEditingGroup(group);
    setGroupForm({
      groupCode: group.groupCode || "",
      name: group.name || "",
      leaderName: group.leaderName || "",
      dailyCapacity: group.dailyCapacity ?? 500,
      status: group.status || "Active",
      members:
        group.members && group.members.length > 0
          ? group.members.map((m) => ({
              name: m.name || "",
              role: m.role || "Operator",
            }))
          : [{ name: "", role: "Operator" }],
    });
    setShowGroupModal(true);
  };

  const handleSaveGroup = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const cleanedMembers = (groupForm.members || [])
        .map((m) => ({
          name: (m.name || "").trim(),
          role: (m.role || "Operator").trim() || "Operator",
        }))
        .filter((m) => m.name.length > 0);

      const payload = {
        groupCode: groupForm.groupCode.trim(),
        name: groupForm.name.trim(),
        leaderName: groupForm.leaderName.trim(),
        dailyCapacity: Number(groupForm.dailyCapacity) || 0,
        status: groupForm.status || "Active",
        members: cleanedMembers,
      };

      if (editingGroup?._id) {
        await printPlanningApi.updateGroup(editingGroup._id, payload);
      } else {
        await printPlanningApi.createGroup(payload);
      }

      setShowGroupModal(false);
      setEditingGroup(null);
      await loadAll(selectedDate, calendarMonth);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to save group.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteGroup = async (group) => {
    if (!group?._id) return;
    if (!window.confirm(`Delete group "${group.name}" (${group.groupCode})?`)) {
      return;
    }
    try {
      await printPlanningApi.deleteGroup(group._id);
      await loadAll(selectedDate, calendarMonth);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to delete group.");
    }
  };

  // --- Plan Handlers ---
  const handleCreatePlan = async (e) => {
    e.preventDefault();
    if (!planForm.salesOrder) {
      alert("Please search and select a Sales Order.");
      return;
    }
    const qty = Number(planForm.plannedQty) || 0;
    if (qty <= 0) {
      alert("Planned Qty must be greater than 0.");
      return;
    }

    try {
      setSubmitting(true);
      await printPlanningApi.createPlan({
        ...planForm,
        plannedQty: qty,
        styleRef: planForm.styleRef.trim(),
        remarks: planForm.remarks.trim(),
      });
      setPlanForm(emptyPlanForm(selectedDate));
      setSoSearchTerm("");
      setIsSoDropdownOpen(false);
      setShowPlanModal(false);
      setViewTab("active");
      await loadAll(selectedDate, calendarMonth);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to assign daily plan.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCarryForward = async (plan) => {
    if (plan.carriedToPlan || plan.alreadyForwardedToDate) {
      alert(`This plan has already been forwarded to ${selectedDate}.`);
      return;
    }
    const qty = plan.remainingQty > 0 ? plan.remainingQty : plan.plannedQty;
    if (
      !window.confirm(
        `Carry forward ${qty} pcs of ${plan.salesOrder?.orderRef || plan.styleRef} from ${plan.planDate} to ${selectedDate}?`,
      )
    ) {
      return;
    }
    try {
      setSubmitting(true);
      await printPlanningApi.carryForwardPlan(plan._id, {
        targetDate: selectedDate,
        qty,
      });
      await loadAll(selectedDate, calendarMonth);
      setViewTab("active");
    } catch (err) {
      alert(
        err.response?.data?.message || "This plan has already been forwarded.",
      );
      await loadAll(selectedDate, calendarMonth);
    } finally {
      setSubmitting(false);
    }
  };

  // --- Stage 1: Log Output ---
  const openOutputModal = (row) => {
    setOutputTargetRow(row);
    setOutputForm({
      outputDate: selectedDate,
      outputQty: "",
      recordedBy: (localStorage.getItem("username") || "System").toUpperCase(),
      remarks: "",
    });
  };

  const handleCreateOutput = async (e) => {
    e.preventDefault();
    if (!outputTargetRow) return;
    const qty = Number(outputForm.outputQty) || 0;
    if (qty <= 0) {
      alert("Enter printed output qty greater than 0.");
      return;
    }

    const plannedQty = Number(outputTargetRow.plannedToday || 0);
    const loggedOutput = Number(outputTargetRow.outputToday || 0);
    const pendingQty = Math.max(0, plannedQty - loggedOutput);
    const isAdmin =
      String(outputForm.recordedBy || "")
        .trim()
        .toUpperCase() === "ADMIN";

    if (plannedQty > 0 && qty > pendingQty) {
      if (!isAdmin) {
        alert(
          `Output qty (${qty}) exceeds remaining pending target (${pendingQty}).`,
        );
        return;
      }
      const ok = window.confirm(
        `Output qty (${qty}) exceeds remaining pending target (${pendingQty}). Submit with ADMIN override?`,
      );
      if (!ok) return;
    }

    try {
      setSubmitting(true);
      await printPlanningApi.createOutput({
        plan: outputTargetRow.planId,
        outputDate: outputForm.outputDate,
        productionGroup: outputTargetRow.group?._id,
        salesOrder: outputTargetRow.salesOrder?._id,
        outputQty: qty,
        recordedBy: outputForm.recordedBy,
        remarks: outputForm.remarks,
        allowOverride: isAdmin && qty > pendingQty,
      });
      setOutputTargetRow(null);
      await loadAll(selectedDate, calendarMonth);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to log output.");
    } finally {
      setSubmitting(false);
    }
  };

  // --- Stage 2: QC & Reconciliation ---
  const openQcModal = (out) => {
    const baseOut = Number(out.outputQty ?? out.goodQty ?? 0);
    setQcTargetOutput(out);
    setQcForm({
      qcPassQty: out.qcPassQty ?? baseOut,
      printDamageB: out.qcBreakdown?.printDamageB ?? 0,
      printDamageC: out.qcBreakdown?.printDamageC ?? 0,
      fabricDamage: out.qcBreakdown?.fabricDamage ?? 0,
      reprintQty: out.reprintQty ?? 0,
      checkedBy: (localStorage.getItem("username") || "QC").toUpperCase(),
      remarks: out.qcRemarks || "",
      markDone: true,
      overrideVariance: false,
      overrideReason: out.reconciliationOverrideReason || "",
    });
  };

  const liveVariance = useMemo(() => {
    if (!qcTargetOutput) return 0;
    const baseOut = Number(
      qcTargetOutput.outputQty ?? qcTargetOutput.goodQty ?? 0,
    );
    const accounted =
      Number(qcForm.qcPassQty || 0) +
      Number(qcForm.printDamageB || 0) +
      Number(qcForm.printDamageC || 0) +
      Number(qcForm.fabricDamage || 0);
    return Number((baseOut - accounted).toFixed(3));
  }, [qcTargetOutput, qcForm]);

  const handleSubmitQc = async (e) => {
    e.preventDefault();
    if (!qcTargetOutput) return;
    try {
      setSubmitting(true);
      await printPlanningApi.recordOutputQc(qcTargetOutput._id, qcForm);
      setQcTargetOutput(null);
      await loadAll(selectedDate, calendarMonth);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to record QC.");
    } finally {
      setSubmitting(false);
    }
  };

  const monthGrid = useMemo(() => {
    const [y, m] = calendarMonth.split("-").map(Number);
    if (!y || !m) return [];
    const firstDay = new Date(y, m - 1, 1).getDay();
    const daysInMonth = new Date(y, m, 0).getDate();
    const lookup = new Map(calendarDays.map((d) => [d.date, d]));
    const cells = [];

    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${calendarMonth}-${String(day).padStart(2, "0")}`;
      cells.push({ day, iso, info: lookup.get(iso) || null });
    }
    return cells;
  }, [calendarMonth, calendarDays]);

  const totals = useMemo(
    () =>
      summaryRows.reduce(
        (acc, r) => {
          acc.planned += Number(r.plannedToday) || 0;
          acc.output += Number(r.outputToday) || 0;
          acc.pass += Number(r.qcPassToday) || 0;
          acc.balance += Number(r.balanceQty) || 0;
          return acc;
        },
        { planned: 0, output: 0, pass: 0, balance: 0 },
      ),
    [summaryRows],
  );

  if (loading) {
    return (
      <div className="p-12 flex items-center justify-center gap-2 text-slate-500">
        <Loader2 className="animate-spin text-emerald-800" size={20} /> Loading
        print planning board...
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 text-sm text-slate-700">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            Print Planning, QC & Reconciliation
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Floor output → QC damage breakdown (B/C/Fabric) → auto
            reconciliation → FG GRN queue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
            <Calendar size={16} className="text-slate-500" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-sm focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowRosterModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-medium border-none cursor-pointer"
          >
            <Users size={16} /> Teams ({groups.length})
          </button>

          <button
            type="button"
            onClick={openCreateGroupModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-medium border-none cursor-pointer"
          >
            <Plus size={16} /> New Group
          </button>

          <button
            type="button"
            onClick={openPlanModalWithReset}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg font-medium border-none cursor-pointer"
          >
            <Plus size={16} /> Assign Plan
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
          <div className="text-[11px] text-slate-400 uppercase font-semibold">
            Planned
          </div>
          <div className="text-xl font-bold text-slate-900 mt-0.5">
            {totals.planned}
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
          <div className="text-[11px] text-slate-400 uppercase font-semibold">
            Floor Output
          </div>
          <div className="text-xl font-bold text-slate-800 mt-0.5">
            {reconTotals.outputQty}
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
          <div className="text-[11px] text-slate-400 uppercase font-semibold">
            QC Pass
          </div>
          <div className="text-xl font-bold text-emerald-700 mt-0.5">
            {reconTotals.qcPassQty}
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
          <div className="text-[11px] text-slate-400 uppercase font-semibold">
            Dmg B / C
          </div>
          <div className="text-xl font-bold text-amber-700 mt-0.5">
            {reconTotals.printDamageB} / {reconTotals.printDamageC}
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
          <div className="text-[11px] text-slate-400 uppercase font-semibold">
            Fabric Dmg
          </div>
          <div className="text-xl font-bold text-rose-600 mt-0.5">
            {reconTotals.fabricDamage}
          </div>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-slate-200">
          <div className="text-[11px] text-slate-400 uppercase font-semibold">
            Variance
          </div>
          <div
            className={`text-xl font-bold mt-0.5 ${
              reconTotals.varianceQty === 0
                ? "text-emerald-700"
                : "text-rose-600"
            }`}
          >
            {reconTotals.varianceQty}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="inline-flex flex-wrap bg-white p-1 rounded-xl border border-slate-200 gap-1">
        {[
          { id: "active", label: `Active (${activeRows.length})` },
          {
            id: "carryover",
            label: `Pending Carry-Over (${carryOverRows.length})`,
          },
          { id: "qc", label: `QC & Reconciliation (${qcOutputs.length})` },
          { id: "completed", label: `Completed (${completedRows.length})` },
          { id: "calendar", label: "Calendar View" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setViewTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border-none cursor-pointer ${
              viewTab === t.id
                ? "bg-emerald-900 text-white"
                : "bg-transparent text-slate-600 hover:bg-slate-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: ACTIVE / COMPLETED */}
      {(viewTab === "active" || viewTab === "completed") && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(viewTab === "completed" ? completedRows : activeRows).length > 0 ? (
            (viewTab === "completed" ? completedRows : activeRows).map(
              (row) => {
                const pct = row.plannedToday
                  ? Math.min(
                      100,
                      Math.round((row.outputToday / row.plannedToday) * 100),
                    )
                  : 0;
                const isCompleted = row.status === "Completed";
                const colorName = getColorLabel(row.color);

                return (
                  <div
                    key={row.planId}
                    className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {row.group?.groupCode || "GRP"}
                            </span>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                                row.qcStatus === "QC Done"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-amber-50 text-amber-700"
                              }`}
                            >
                              {row.qcStatus || "Pending QC"}
                            </span>
                            {row.planDate && (
                              <span className="text-[11px] font-mono text-slate-500 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                                {row.planDate}
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-semibold text-slate-900 mt-1">
                            {row.group?.name || "Team"} ({row.shift})
                          </h3>
                          <p className="text-xs text-slate-500">
                            Leader: {row.group?.leaderName || "-"} ·{" "}
                            {row.membersCount} members
                          </p>
                        </div>
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                          {row.status}
                        </span>
                      </div>

                      <div className="text-xs bg-slate-50 rounded-lg p-3 space-y-1 border border-slate-100">
                        <div>
                          <span className="text-slate-400">SO:</span>{" "}
                          <strong>{row.salesOrder?.orderRef || "-"}</strong> (
                          {row.salesOrder?.buyerName || "-"})
                        </div>
                        <div>
                          <span className="text-slate-400">Item:</span>{" "}
                          <strong>{row.styleRef || "-"}</strong>
                          {colorName ? ` · ${colorName}` : ""}
                          {row.size ? ` · Size: ${row.size}` : ""}
                        </div>
                        <div className="text-slate-500">
                          Output: <strong>{row.outputToday}</strong> · QC Pass:{" "}
                          <strong className="text-emerald-700">
                            {row.qcPassToday}
                          </strong>{" "}
                          · Plan: <strong>{row.plannedToday}</strong>
                        </div>
                      </div>

                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-700"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      {isCompleted ? (
                        <div
                          className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold text-center border ${
                            row.qcStatus === "QC Done"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          {row.qcStatus === "QC Done"
                            ? "QC Done · Ready for GRN"
                            : "Completed · Pending QC"}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openOutputModal(row)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-medium border-none cursor-pointer"
                        >
                          <CheckCircle2 size={15} /> Log Output
                        </button>
                      )}
                    </div>
                  </div>
                );
              },
            )
          ) : (
            <div className="col-span-full bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-400">
              <ClipboardList
                className="mx-auto mb-2 text-slate-300"
                size={28}
              />
              {viewTab === "completed"
                ? `No completed plans found for ${selectedDate}.`
                : "No open/pending plans found across any date."}
            </div>
          )}
        </div>
      )}

      {/* TAB: PENDING CARRY-OVER */}
      {viewTab === "carryover" && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold">
              <tr>
                <th className="p-3.5">Date</th>
                <th className="p-3.5">Group</th>
                <th className="p-3.5">SO / Style</th>
                <th className="p-3.5 text-right">Planned</th>
                <th className="p-3.5 text-right">Remaining</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {carryOverRows.length > 0 ? (
                carryOverRows.map((p) => {
                  const isForwarded = Boolean(
                    p.carriedToPlan || p.alreadyForwardedToDate,
                  );
                  return (
                    <tr key={p._id}>
                      <td className="p-3.5 font-mono">{p.planDate}</td>
                      <td className="p-3.5 font-semibold">
                        {p.productionGroup?.groupCode} -{" "}
                        {p.productionGroup?.name}
                      </td>
                      <td className="p-3.5">
                        {p.salesOrder?.orderRef} · {p.styleRef || "-"}
                      </td>
                      <td className="p-3.5 text-right">{p.plannedQty}</td>
                      <td className="p-3.5 text-right font-bold text-amber-700">
                        {p.remainingQty}
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          disabled={submitting || isForwarded}
                          onClick={() => handleCarryForward(p)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border-none ${
                            isForwarded
                              ? "bg-slate-200 text-slate-500 cursor-not-allowed"
                              : "bg-emerald-900 text-white cursor-pointer"
                          }`}
                        >
                          <ArrowRightCircle size={13} />
                          {isForwarded
                            ? "Already Forwarded"
                            : `Carry to ${selectedDate}`}
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="6" className="p-10 text-center text-slate-400">
                    No pending carry-over plans before {selectedDate}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB: QC & RECONCILIATION */}
      {viewTab === "qc" && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold">
              <tr>
                <th className="p-3.5">Group / SO</th>
                <th className="p-3.5 text-right">Output</th>
                <th className="p-3.5 text-right">QC Pass</th>
                <th className="p-3.5 text-right">Dmg B</th>
                <th className="p-3.5 text-right">Dmg C</th>
                <th className="p-3.5 text-right">Fabric</th>
                <th className="p-3.5 text-right">Variance</th>
                <th className="p-3.5">QC Status</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {qcOutputs.length > 0 ? (
                qcOutputs.map((o) => {
                  const outQty = Number(o.outputQty ?? o.goodQty ?? 0);
                  const b = Number(o.qcBreakdown?.printDamageB ?? 0);
                  const c = Number(o.qcBreakdown?.printDamageC ?? 0);
                  const f = Number(o.qcBreakdown?.fabricDamage ?? 0);
                  const v = Number(o.varianceQty ?? 0);

                  return (
                    <tr key={o._id}>
                      <td className="p-3.5">
                        <div className="font-semibold text-slate-900">
                          {o.productionGroup?.groupCode || "GRP"} ·{" "}
                          {o.salesOrder?.orderRef || "-"}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {o.plan?.styleRef || ""}
                        </div>
                      </td>
                      <td className="p-3.5 text-right font-mono font-bold">
                        {outQty}
                      </td>
                      <td className="p-3.5 text-right font-mono text-emerald-700 font-bold">
                        {o.qcPassQty || 0}
                      </td>
                      <td className="p-3.5 text-right font-mono">{b}</td>
                      <td className="p-3.5 text-right font-mono">{c}</td>
                      <td className="p-3.5 text-right font-mono">{f}</td>
                      <td
                        className={`p-3.5 text-right font-mono font-bold ${
                          v === 0 ? "text-emerald-700" : "text-rose-600"
                        }`}
                      >
                        {v}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            o.qcStatus === "QC_DONE"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {o.qcStatus || "PENDING_QC"}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openQcModal(o)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold border-none cursor-pointer"
                        >
                          <ShieldCheck size={13} /> QC Check
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="9" className="p-10 text-center text-slate-400">
                    No floor outputs logged for {selectedDate} yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB: CALENDAR VIEW */}
      {viewTab === "calendar" && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">
              Month Overview · {calendarMonth}
            </h3>
            <input
              type="month"
              value={calendarMonth}
              onChange={(e) => {
                const m = e.target.value;
                setCalendarMonth(m);
                loadAll(selectedDate, m);
              }}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
            />
          </div>
          <div className="grid grid-cols-7 gap-2 text-xs">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div
                key={d}
                className="text-center font-semibold text-slate-400 py-1"
              >
                {d}
              </div>
            ))}
            {monthGrid.map((cell, i) =>
              !cell ? (
                <div key={`empty-${i}`} className="h-20" />
              ) : (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.iso);
                    setViewTab("active");
                  }}
                  className={`h-20 p-2 rounded-xl border text-left flex flex-col justify-between cursor-pointer ${
                    cell.iso === selectedDate
                      ? "bg-emerald-50 border-emerald-700"
                      : "bg-slate-50/50 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <span className="font-bold text-slate-800">{cell.day}</span>
                  {cell.info ? (
                    <div className="text-[10px] space-y-0.5">
                      <div>Plans: {cell.info.plansCount}</div>
                      <div className="text-emerald-700 font-semibold">
                        QC Done: {cell.info.qcDonePlans}
                      </div>
                    </div>
                  ) : (
                    <span className="text-[10px] text-slate-300">-</span>
                  )}
                </button>
              ),
            )}
          </div>
        </div>
      )}

      {/* STAGE 1 MODAL: LOG OUTPUT ONLY */}
      {outputTargetRow && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="font-semibold text-slate-900">
                Log Daily Output · {outputTargetRow.group?.name}
              </h3>
              <button
                type="button"
                onClick={() => setOutputTargetRow(null)}
                className="bg-transparent border-none cursor-pointer text-slate-400"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateOutput} className="p-5 space-y-3">
              {(() => {
                const plannedQty = Number(outputTargetRow.plannedToday || 0);
                const loggedOutput = Number(outputTargetRow.outputToday || 0);
                const pendingQty = Math.max(0, plannedQty - loggedOutput);
                const enteredNow = Number(outputForm.outputQty || 0);
                const afterSubmitPending = Math.max(0, pendingQty - enteredNow);

                return (
                  <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Plan Target
                      </span>
                      <strong className="text-sm text-slate-900 tabular-nums">
                        {plannedQty.toLocaleString()}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Logged Output
                      </span>
                      <strong className="text-sm text-emerald-700 tabular-nums">
                        {loggedOutput.toLocaleString()}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Pending Left
                      </span>
                      <strong
                        className={`text-sm tabular-nums ${
                          afterSubmitPending === 0
                            ? "text-emerald-700"
                            : "text-amber-700"
                        }`}
                      >
                        {pendingQty.toLocaleString()}
                        {enteredNow > 0 && (
                          <span className="block text-[10px] font-medium text-slate-500">
                            After save: {afterSubmitPending.toLocaleString()}
                          </span>
                        )}
                      </strong>
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Output Date
                </label>
                <input
                  type="date"
                  required
                  value={outputForm.outputDate}
                  onChange={(e) =>
                    setOutputForm({ ...outputForm, outputDate: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Printed Output Qty *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={outputForm.outputQty}
                  onChange={(e) =>
                    setOutputForm({ ...outputForm, outputQty: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                  <span>
                    Pending:{" "}
                    <strong className="text-amber-700">
                      {Math.max(
                        0,
                        Number(outputTargetRow.plannedToday || 0) -
                          Number(outputTargetRow.outputToday || 0),
                      )}
                    </strong>
                  </span>
                  <span>
                    Logged: {Number(outputTargetRow.outputToday || 0)} /{" "}
                    {Number(outputTargetRow.plannedToday || 0)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Recorded By
                </label>
                <input
                  type="text"
                  value={outputForm.recordedBy}
                  onChange={(e) =>
                    setOutputForm({ ...outputForm, recordedBy: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Remarks
                </label>
                <input
                  type="text"
                  value={outputForm.remarks}
                  onChange={(e) =>
                    setOutputForm({ ...outputForm, remarks: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOutputTargetRow(null)}
                  className="flex-1 py-2.5 bg-slate-100 rounded-lg border-none cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 bg-slate-900 text-white rounded-lg border-none cursor-pointer font-medium"
                >
                  {submitting ? "Saving..." : "Submit Output"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* STAGE 2 MODAL: QC & RECONCILIATION */}
      {qcTargetOutput && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="font-semibold text-slate-900">
                QC & Reconciliation · {qcTargetOutput.salesOrder?.orderRef}
              </h3>
              <button
                type="button"
                onClick={() => setQcTargetOutput(null)}
                className="bg-transparent border-none cursor-pointer text-slate-400"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitQc} className="p-5 space-y-3">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex justify-between text-xs">
                <span>
                  Floor Output:{" "}
                  <strong>
                    {qcTargetOutput.outputQty ?? qcTargetOutput.goodQty ?? 0}
                  </strong>
                </span>
                <span
                  className={
                    liveVariance === 0
                      ? "text-emerald-700 font-bold"
                      : "text-rose-600 font-bold"
                  }
                >
                  Variance: {liveVariance}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    QC Pass Qty (FG GRN)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={qcForm.qcPassQty}
                    onChange={(e) =>
                      setQcForm({ ...qcForm, qcPassQty: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Reprint Qty
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={qcForm.reprintQty}
                    onChange={(e) =>
                      setQcForm({ ...qcForm, reprintQty: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Print Damage B
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={qcForm.printDamageB}
                    onChange={(e) =>
                      setQcForm({ ...qcForm, printDamageB: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Print Damage C
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={qcForm.printDamageC}
                    onChange={(e) =>
                      setQcForm({ ...qcForm, printDamageC: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Fabric Damage
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={qcForm.fabricDamage}
                    onChange={(e) =>
                      setQcForm({ ...qcForm, fabricDamage: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {liveVariance !== 0 && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 text-amber-800 font-semibold">
                    <AlertTriangle size={14} /> Variance detected (
                    {liveVariance}
                    ). Override required to mark QC Done.
                  </div>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={qcForm.overrideVariance}
                      onChange={(e) =>
                        setQcForm({
                          ...qcForm,
                          overrideVariance: e.target.checked,
                        })
                      }
                    />
                    Approve variance override
                  </label>
                  {qcForm.overrideVariance && (
                    <input
                      type="text"
                      placeholder="Override reason..."
                      value={qcForm.overrideReason}
                      onChange={(e) =>
                        setQcForm({
                          ...qcForm,
                          overrideReason: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg"
                    />
                  )}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQcTargetOutput(null)}
                  className="flex-1 py-2.5 bg-slate-100 rounded-lg border-none cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 bg-emerald-900 text-white rounded-lg border-none cursor-pointer font-medium"
                >
                  {submitting ? "Saving..." : "Save & Mark QC Done"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN PLAN MODAL */}
      {showPlanModal && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="font-semibold text-slate-900">
                Assign Daily Print Plan
              </h3>
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="bg-transparent border-none cursor-pointer text-slate-400"
              >
                <X size={18} />
              </button>
            </div>
            <form
              onSubmit={handleCreatePlan}
              className="p-5 space-y-3 overflow-y-auto"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Plan Date
                </label>
                <input
                  type="date"
                  required
                  value={planForm.planDate}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, planDate: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Production Group
                </label>
                <select
                  required
                  value={planForm.productionGroup}
                  onChange={(e) =>
                    setPlanForm({
                      ...planForm,
                      productionGroup: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="">-- Select Group --</option>
                  {groups.map((g) => (
                    <option key={g._id} value={g._id}>
                      {g.groupCode} - {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div ref={soDropdownRef} className="relative">
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Search Pending Sales Order *
                </label>
                <div className="relative">
                  <Search
                    size={15}
                    className="absolute left-3 top-2.5 text-slate-400 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={soSearchTerm}
                    onFocus={() => setIsSoDropdownOpen(true)}
                    onChange={(e) => {
                      setSoSearchTerm(e.target.value);
                      setIsSoDropdownOpen(true);
                      if (planForm.salesOrder) {
                        setPlanForm((prev) => ({
                          ...prev,
                          salesOrder: "",
                          salesOrderLineId: "",
                          plannedQty: "",
                        }));
                      }
                    }}
                    placeholder="Type SO-00006 or buyer name..."
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-emerald-800"
                  />
                  {soSearchTerm && (
                    <button
                      type="button"
                      onClick={() => handleSelectSalesOrder(null)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 bg-transparent border-none cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                {isSoDropdownOpen && (
                  <div className="mt-1 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100 z-30">
                    {filteredSalesOrders.length > 0 ? (
                      filteredSalesOrders.map((so) => {
                        const maxWith3Pct = Math.ceil(
                          Number(so.totalQuantity || 0) * 1.03,
                        );
                        const rem = Math.max(
                          0,
                          maxWith3Pct - getSoAlreadyPlanned(so._id),
                        );
                        return (
                          <button
                            key={so._id}
                            type="button"
                            onClick={() => handleSelectSalesOrder(so)}
                            className="w-full px-3.5 py-2 text-left text-xs hover:bg-emerald-50 flex items-center justify-between bg-transparent border-none cursor-pointer"
                          >
                            <div>
                              <div className="font-bold text-slate-800">
                                {so.orderRef} ({so.totalQuantity} pcs)
                              </div>
                              {so.buyerName && (
                                <div className="text-[10px] text-slate-400">
                                  {so.buyerName}
                                </div>
                              )}
                            </div>
                            <span className="text-[11px] font-semibold text-emerald-800">
                              Bal: {rem}
                            </span>
                          </button>
                        );
                      })
                    ) : (
                      <div className="px-3.5 py-3 text-xs text-slate-400 italic">
                        No pending sales orders available.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {selectedSalesOrder?.items?.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    SO Line (Color / Size) *
                  </label>
                  <select
                    required
                    value={planForm.salesOrderLineId}
                    onChange={(e) => handleSelectSalesOrderLine(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="">-- Select Line --</option>
                    {selectedSalesOrder.items.map((line, idx) => {
                      const key = getSoLineKey(line, idx);
                      const lineQty = getSoLineQty(line);
                      const plannedSoFar = getLineAlreadyPlanned(
                        selectedSalesOrder._id,
                        line,
                        idx,
                      );
                      const balanceQty = Math.max(
                        0,
                        Math.ceil(lineQty * 1.03) - plannedSoFar,
                      );
                      if (balanceQty <= 0) return null;
                      return (
                        <option key={key} value={key}>
                          {getColorLabel(line.color) || "Default"} /{" "}
                          {line.size || "-"} (Bal: {balanceQty})
                        </option>
                      );
                    })}
                  </select>
                  {selectedLineMeta && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Line Balance:{" "}
                      <strong>{selectedLineMeta.balanceQty}</strong>
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Style Ref
                </label>
                <input
                  type="text"
                  value={planForm.styleRef}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, styleRef: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Planned Qty
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    max={selectedLineMeta?.balanceQty || undefined}
                    value={planForm.plannedQty}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, plannedQty: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Shift
                  </label>
                  <select
                    value={planForm.shift}
                    onChange={(e) =>
                      setPlanForm({ ...planForm, shift: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="Day">Day</option>
                    <option value="Night">Night</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPlanModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 rounded-lg border-none cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !planForm.salesOrder}
                  className="flex-1 py-2.5 bg-emerald-900 text-white rounded-lg border-none cursor-pointer font-medium disabled:opacity-50"
                >
                  {submitting ? "Saving..." : "Save Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showGroupModal && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-200 overflow-hidden max-h-[88vh] flex flex-col">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                <Layers size={18} className="text-emerald-800" />
                {editingGroup
                  ? `Edit Group · ${editingGroup.groupCode}`
                  : "Create Production Group"}
              </h3>
              <button
                type="button"
                onClick={() => setShowGroupModal(false)}
                className="bg-transparent border-none cursor-pointer text-slate-400"
              >
                <X size={18} />
              </button>
            </div>
            <form
              onSubmit={handleSaveGroup}
              className="p-5 space-y-3 overflow-y-auto"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Group Code (GRP-B)"
                  value={groupForm.groupCode}
                  onChange={(e) =>
                    setGroupForm({ ...groupForm, groupCode: e.target.value })
                  }
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Team Name"
                  value={groupForm.name}
                  onChange={(e) =>
                    setGroupForm({ ...groupForm, name: e.target.value })
                  }
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Leader"
                  value={groupForm.leaderName}
                  onChange={(e) =>
                    setGroupForm({ ...groupForm, leaderName: e.target.value })
                  }
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Daily Capacity"
                  value={groupForm.dailyCapacity}
                  onChange={(e) =>
                    setGroupForm({
                      ...groupForm,
                      dailyCapacity: e.target.value,
                    })
                  }
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-semibold text-slate-500">
                  <span>Members</span>
                  <button
                    type="button"
                    onClick={() =>
                      setGroupForm((p) => ({
                        ...p,
                        members: [...p.members, { name: "", role: "Operator" }],
                      }))
                    }
                    className="text-emerald-800 bg-transparent border-none cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
                {groupForm.members.map((m, idx) => (
                  <div key={idx} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Member name"
                      value={m.name}
                      onChange={(e) =>
                        setGroupForm((p) => ({
                          ...p,
                          members: p.members.map((row, i) =>
                            i === idx ? { ...row, name: e.target.value } : row,
                          ),
                        }))
                      }
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                    <select
                      value={m.role}
                      onChange={(e) =>
                        setGroupForm((p) => ({
                          ...p,
                          members: p.members.map((row, i) =>
                            i === idx ? { ...row, role: e.target.value } : row,
                          ),
                        }))
                      }
                      className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="Operator">Operator</option>
                      <option value="Helper">Helper</option>
                      <option value="Leader">Leader</option>
                      <option value="QC">QC</option>
                    </select>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowGroupModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 rounded-lg border-none cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 bg-emerald-900 text-white rounded-lg border-none cursor-pointer font-medium"
                >
                  {submitting ? "Saving..." : "Save Group"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showRosterModal && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-2xl rounded-2xl border border-slate-200 overflow-hidden max-h-[85vh] flex flex-col">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="font-semibold text-slate-900">Production Teams</h3>
              <button
                type="button"
                onClick={() => setShowRosterModal(false)}
                className="bg-transparent border-none cursor-pointer text-slate-400"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              {groups.map((g) => (
                <div
                  key={g._id}
                  className="p-4 rounded-xl border border-slate-200 flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {g.groupCode} · {g.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Members:{" "}
                      {g.members?.length
                        ? g.members.map((m) => m.name).join(", ")
                        : "None"}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowRosterModal(false);
                        openEditGroupModal(g);
                      }}
                      className="px-2.5 py-1 bg-slate-100 rounded-lg text-xs border-none cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteGroup(g)}
                      className="px-2.5 py-1 bg-rose-50 text-rose-700 rounded-lg text-xs border-none cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PrintPlanning;