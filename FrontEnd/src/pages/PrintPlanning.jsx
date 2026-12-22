import React, { useState, useEffect, useCallback, useMemo } from "react";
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
} from "lucide-react";
import { printPlanningApi } from "../api/printPlanningApi";
import { salesOrderApi } from "../api/salesOrderApi";

const todayStr = () => new Date().toISOString().split("T")[0];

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
  const sizeStr = String(line.size || "").trim().toUpperCase();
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
  const [groups, setGroups] = useState([]);
  const [salesOrders, setSalesOrders] = useState([]);
  const [summaryRows, setSummaryRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Modals & Tabs
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  const [showRosterModal, setShowRosterModal] = useState(false);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [outputTargetRow, setOutputTargetRow] = useState(null);
  const [viewTab, setViewTab] = useState("active"); // "active" | "completed"

  // Forms
  const [groupForm, setGroupForm] = useState(emptyGroupForm);
  const [planForm, setPlanForm] = useState(() => emptyPlanForm(todayStr()));
  const [outputForm, setOutputForm] = useState({
    outputDate: todayStr(),
    goodQty: "",
    rejectQty: 0,
    reprintQty: 0,
    recordedBy: (localStorage.getItem("username") || "System").toUpperCase(),
    remarks: "",
  });

  const activeRows = useMemo(
    () => summaryRows.filter((r) => r.status !== "Completed"),
    [summaryRows],
  );
  const completedRows = useMemo(
    () => summaryRows.filter((r) => r.status === "Completed"),
    [summaryRows],
  );
  const visibleRows = viewTab === "completed" ? completedRows : activeRows;

  const selectedSalesOrder = useMemo(
    () => salesOrders.find((o) => String(o._id) === String(planForm.salesOrder)),
    [salesOrders, planForm.salesOrder],
  );

  const getLineAlreadyPlanned = useCallback(
    (soId, line, idx) => {
      if (!soId || !line) return 0;
      const lineKey = getSoLineKey(line, idx);
      const lineMatId = getEntityId(
        line.finishedGood || line.material || line.itemId,
      );
      const lineColorId = getEntityId(line.color);
      const lineSize = String(line.size || "").trim().toLowerCase();

      return summaryRows
        .filter((r) => getEntityId(r.salesOrder) === String(soId))
        .filter((r) => {
          if (r.salesOrderLineId && String(r.salesOrderLineId) === lineKey) {
            return true;
          }
          const rMatId = getEntityId(r.material || r.finishedGood);
          const rColorId = getEntityId(r.color);
          const rSize = String(r.size || "").trim().toLowerCase();

          if (!lineMatId || rMatId !== lineMatId) return false;
          if (lineColorId && rColorId && rColorId !== lineColorId) return false;
          if (lineSize && rSize && rSize !== lineSize) return false;
          return true;
        })
        .reduce((sum, r) => sum + (Number(r.plannedToday) || 0), 0);
    },
    [summaryRows],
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

  const loadAll = useCallback(async (date) => {
    try {
      setLoading(true);
      const [groupsRes, ordersRes, summaryRes] = await Promise.all([
        printPlanningApi.getGroups().catch(() => ({ data: [] })),
        salesOrderApi.getAllOrders().catch(() => ({ data: [] })),
        printPlanningApi.getSummary(date).catch(() => ({ data: { data: [] } })),
      ]);

      setGroups(Array.isArray(groupsRes.data) ? groupsRes.data : []);
      setSalesOrders(Array.isArray(ordersRes.data) ? ordersRes.data : []);
      setSummaryRows(
        Array.isArray(summaryRes.data?.data) ? summaryRes.data.data : [],
      );
    } catch (err) {
      console.error("Failed to load print planning data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll(selectedDate);
    setPlanForm((prev) => ({ ...prev, planDate: selectedDate }));
  }, [selectedDate, loadAll]);

  // --- Sales Order & Line Handlers ---
  const handleSelectSalesOrder = (soId) => {
    const so = salesOrders.find((o) => String(o._id) === String(soId));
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
      return;
    }

    const lines = Array.isArray(so.items) ? so.items : [];
    if (lines.length > 0) {
      const firstLine = lines[0];
      const lineKey = getSoLineKey(firstLine, 0);
      const lineQty = getSoLineQty(firstLine);
      const plannedSoFar = getLineAlreadyPlanned(so._id, firstLine, 0);
      const balanceQty = Math.max(0, Math.ceil(lineQty * 1.03) - plannedSoFar);

      const autoMaterialId = getEntityId(
        firstLine.finishedGood || firstLine.material || firstLine.itemId,
      );
      const autoColorId = getEntityId(firstLine.color);
      const autoSize = String(firstLine.size || "").trim();
      const autoStyleRef =
        firstLine.itemCode ||
        firstLine.styleRef ||
        firstLine.finishedGood?.itemCode ||
        firstLine.material?.itemCode ||
        firstLine.itemName ||
        "";

      setPlanForm((prev) => ({
        ...prev,
        salesOrder: soId,
        salesOrderLineId: lineKey,
        material: autoMaterialId,
        color: autoColorId,
        size: autoSize,
        styleRef: autoStyleRef,
        plannedQty: balanceQty > 0 ? balanceQty : lineQty || "",
      }));
      return;
    }

    const maxWith3Pct = Math.ceil((Number(so.totalQuantity) || 0) * 1.03);
    const alreadyPlannedForSo = summaryRows
      .filter((r) => getEntityId(r.salesOrder) === String(soId))
      .reduce((sum, r) => sum + (Number(r.plannedToday) || 0), 0);
    const suggestedQty = Math.max(0, maxWith3Pct - alreadyPlannedForSo);

    setPlanForm((prev) => ({
      ...prev,
      salesOrder: soId,
      salesOrderLineId: "",
      material: "",
      color: "",
      size: "",
      styleRef: so.orderRef || "",
      plannedQty: suggestedQty > 0 ? suggestedQty : so.totalQuantity || "",
    }));
  };

  const handleSelectSalesOrderLine = (lineKey) => {
    if (!selectedSalesOrder) return;
    const lines = selectedSalesOrder.items || [];
    const idx = lines.findIndex((line, i) => getSoLineKey(line, i) === lineKey);
    if (idx === -1) {
      setPlanForm((prev) => ({
        ...prev,
        salesOrderLineId: "",
        material: "",
        color: "",
        size: "",
      }));
      return;
    }

    const line = lines[idx];
    const lineQty = getSoLineQty(line);
    const plannedSoFar = getLineAlreadyPlanned(selectedSalesOrder._id, line, idx);
    const balanceQty = Math.max(0, Math.ceil(lineQty * 1.03) - plannedSoFar);

    const autoMaterialId = getEntityId(
      line.finishedGood || line.material || line.itemId,
    );
    const autoColorId = getEntityId(line.color);
    const autoSize = String(line.size || "").trim();
    const autoStyleRef =
      line.itemCode ||
      line.styleRef ||
      line.finishedGood?.itemCode ||
      line.material?.itemCode ||
      line.itemName ||
      prevStyleFallback(planForm.styleRef);

    setPlanForm((prev) => ({
      ...prev,
      salesOrderLineId: lineKey,
      material: autoMaterialId,
      color: autoColorId,
      size: autoSize,
      styleRef: autoStyleRef,
      plannedQty: balanceQty > 0 ? balanceQty : lineQty || "",
    }));
  };

  const prevStyleFallback = (val) => (val && val !== "-" ? val : "");

  // --- Group / Member Handlers ---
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

  const handleMemberChange = (idx, field, value) => {
    setGroupForm((prev) => ({
      ...prev,
      members: prev.members.map((m, i) =>
        i === idx ? { ...m, [field]: value } : m,
      ),
    }));
  };

  const addMemberRow = () => {
    setGroupForm((prev) => ({
      ...prev,
      members: [...prev.members, { name: "", role: "Operator" }],
    }));
  };

  const removeMemberRow = (idx) => {
    setGroupForm((prev) => {
      const next = prev.members.filter((_, i) => i !== idx);
      return {
        ...prev,
        members: next.length > 0 ? next : [{ name: "", role: "Operator" }],
      };
    });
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
      await loadAll(selectedDate);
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
      await loadAll(selectedDate);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to delete group.");
    }
  };

  // --- Plan Handlers ---
  const handleCreatePlan = async (e) => {
    e.preventDefault();
    const qty = Number(planForm.plannedQty) || 0;
    if (qty <= 0) {
      alert("Planned Qty must be greater than 0.");
      return;
    }

    if (selectedLineMeta && qty > selectedLineMeta.balanceQty) {
      const ok = window.confirm(
        `Planned Qty (${qty}) exceeds remaining SO line balance (${selectedLineMeta.balanceQty}). Proceed as over-plan?`,
      );
      if (!ok) return;
    }

    try {
      setSubmitting(true);
      await printPlanningApi.createPlan({
        planDate: planForm.planDate,
        productionGroup: planForm.productionGroup,
        salesOrder: planForm.salesOrder,
        salesOrderLineId: planForm.salesOrderLineId || null,
        material: planForm.material || null,
        color: planForm.color || null,
        size: planForm.size || "",
        styleRef: planForm.styleRef.trim(),
        plannedQty: qty,
        shift: planForm.shift,
        remarks: planForm.remarks.trim(),
      });

      setPlanForm(emptyPlanForm(selectedDate));
      setShowPlanModal(false);
      setViewTab("active");
      await loadAll(selectedDate);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to assign daily plan.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePlan = async (planId) => {
    if (!window.confirm("Delete this daily plan and its outputs?")) return;
    try {
      await printPlanningApi.deletePlan(planId);
      await loadAll(selectedDate);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to delete plan.");
    }
  };

  // --- Output Handlers ---
  const openOutputModal = (row) => {
    setOutputTargetRow(row);
    setOutputForm({
      outputDate: selectedDate,
      goodQty: "",
      rejectQty: 0,
      reprintQty: 0,
      recordedBy: (localStorage.getItem("username") || "System").toUpperCase(),
      remarks: "",
    });
  };

  const handleCreateOutput = async (e) => {
    e.preventDefault();
    if (!outputTargetRow) return;

    const incomingGood = Number(outputForm.goodQty) || 0;
    const remainingPlanTarget = Math.max(
      0,
      (outputTargetRow.plannedToday || 0) - (outputTargetRow.outputToday || 0),
    );

    if (incomingGood > remainingPlanTarget) {
      alert(
        `Good Qty (${incomingGood}) exceeds remaining plan target (${remainingPlanTarget}).`,
      );
      return;
    }

    try {
      setSubmitting(true);
      await printPlanningApi.createOutput({
        plan: outputTargetRow.planId,
        outputDate: outputForm.outputDate,
        productionGroup: outputTargetRow.group?._id,
        salesOrder: outputTargetRow.salesOrder?._id,
        goodQty: incomingGood,
        rejectQty: Number(outputForm.rejectQty) || 0,
        reprintQty: Number(outputForm.reprintQty) || 0,
        recordedBy: outputForm.recordedBy,
        remarks: outputForm.remarks,
      });

      setOutputTargetRow(null);
      await loadAll(selectedDate);
    } catch (err) {
      alert(err.response?.data?.message || "Failed to save output.");
    } finally {
      setSubmitting(false);
    }
  };

  const totals = useMemo(
    () =>
      summaryRows.reduce(
        (acc, r) => {
          acc.planned += Number(r.plannedToday) || 0;
          acc.output += Number(r.outputToday) || 0;
          acc.reject += Number(r.totalRejectToday) || 0;
          acc.balance += Number(r.balanceQty) || 0;
          return acc;
        },
        { planned: 0, output: 0, reject: 0, balance: 0 },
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
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            Print Planning & Output
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Group-wise daily style allocations, team rosters, and output
            tracking.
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
            <Users size={16} /> Manage Teams ({groups.length})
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
            onClick={() => {
              setPlanForm(emptyPlanForm(selectedDate));
              setShowPlanModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg font-medium border-none cursor-pointer"
          >
            <Plus size={16} /> Assign Plan
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-400 uppercase font-semibold">
            Planned Today
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {totals.planned}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-400 uppercase font-semibold">
            Good Output Today
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            {totals.output}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-400 uppercase font-semibold">
            Reject Today
          </div>
          <div className="text-2xl font-bold text-rose-600 mt-1">
            {totals.reject}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <div className="text-xs text-slate-400 uppercase font-semibold">
            Order Balance
          </div>
          <div className="text-2xl font-bold text-slate-800 mt-1">
            {totals.balance}
          </div>
        </div>
      </div>

      {/* Active / Completed Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setViewTab("active")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border-none cursor-pointer ${
              viewTab === "active"
                ? "bg-emerald-900 text-white"
                : "bg-transparent text-slate-600 hover:bg-slate-50"
            }`}
          >
            Active ({activeRows.length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab("completed")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border-none cursor-pointer ${
              viewTab === "completed"
                ? "bg-emerald-900 text-white"
                : "bg-transparent text-slate-600 hover:bg-slate-50"
            }`}
          >
            Completed ({completedRows.length})
          </button>
        </div>
      </div>

      {/* Group-wise Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {visibleRows.length > 0 ? (
          visibleRows.map((row) => {
            const pct = row.plannedToday
              ? Math.min(
                  100,
                  Math.round((row.outputToday / row.plannedToday) * 100),
                )
              : 0;
            const overProduced =
              row.totalOutputToDate > row.salesOrderQty &&
              row.salesOrderQty > 0;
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
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {row.group?.groupCode || "GRP"}
                        </span>
                        {overProduced && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                            Over SO (+
                            {row.totalOutputToDate - row.salesOrderQty})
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
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                        isCompleted
                          ? "bg-emerald-50 text-emerald-700"
                          : row.status === "In-Progress"
                            ? "bg-amber-50 text-amber-700"
                            : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {row.status}
                    </span>
                  </div>

                  <div className="text-xs bg-slate-50 rounded-lg p-3 space-y-1.5 border border-slate-100">
                    <div>
                      <span className="text-slate-400">SO:</span>{" "}
                      <strong className="text-slate-800">
                        {row.salesOrder?.orderRef || "-"}
                      </strong>{" "}
                      ({row.salesOrder?.buyerName || "-"})
                    </div>
                    <div>
                      <span className="text-slate-400">Item:</span>{" "}
                      <strong className="text-slate-800">
                        {row.material?.itemCode
                          ? `[${row.material.itemCode}] ${row.material.itemName}`
                          : row.styleRef || "-"}
                      </strong>
                      {colorName ? ` · ${colorName}` : ""}
                      {row.size ? ` · Size: ${row.size}` : ""}
                      {" · SO Qty: "}
                      <strong>{row.salesOrderQty}</strong>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                      <span className="text-slate-500 truncate">
                        Team:{" "}
                        {row.group?.members?.length > 0
                          ? row.group.members.map((m) => m.name).join(", ")
                          : "No members assigned"}
                      </span>
                      {row.group && (
                        <button
                          type="button"
                          onClick={() => openEditGroupModal(row.group)}
                          className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 hover:underline bg-transparent border-none cursor-pointer p-0"
                        >
                          <Pencil size={12} /> Edit
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span>
                        Output: <strong>{row.outputToday}</strong> /{" "}
                        {row.plannedToday}
                      </span>
                      <span className="text-slate-500">
                        Balance: {row.balanceQty}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-700"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  {!isCompleted ? (
                    <button
                      type="button"
                      onClick={() => openOutputModal(row)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-medium border-none cursor-pointer"
                    >
                      <CheckCircle2 size={15} /> Log Output
                    </button>
                  ) : (
                    <div className="flex-1 py-2 px-3 bg-emerald-50 text-emerald-700 rounded-lg text-xs font-semibold text-center border border-emerald-200">
                      Output Completed
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeletePlan(row.planId)}
                    className="p-2 text-slate-400 hover:text-rose-600 bg-transparent border border-slate-200 rounded-lg cursor-pointer"
                    title="Delete Plan"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="col-span-full bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-400">
            <ClipboardList className="mx-auto mb-2 text-slate-300" size={28} />
            {viewTab === "completed" ? (
              <>No completed print plans for {selectedDate}.</>
            ) : (
              <>
                No active print plans for {selectedDate}. Click{" "}
                <strong>Assign Plan</strong> to start.
              </>
            )}
          </div>
        )}
      </div>

      {/* Manage Teams / Roster Modal */}
      {showRosterModal && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-2xl rounded-2xl border border-slate-200 overflow-hidden max-h-[85vh] flex flex-col">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                <Users size={18} className="text-emerald-800" /> Production
                Teams & Members
              </h3>
              <button
                type="button"
                onClick={() => setShowRosterModal(false)}
                className="bg-transparent border-none cursor-pointer text-slate-400"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              {groups.length > 0 ? (
                groups.map((g) => (
                  <div
                    key={g._id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                          {g.groupCode}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {g.name}
                        </span>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                            g.status === "Active"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {g.status || "Active"}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">
                        Leader:{" "}
                        <strong className="text-slate-700">
                          {g.leaderName || "-"}
                        </strong>{" "}
                        · Daily Capacity:{" "}
                        <strong className="text-slate-700">
                          {g.dailyCapacity || 0}
                        </strong>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {g.members && g.members.length > 0 ? (
                          g.members.map((m, idx) => (
                            <span
                              key={m._id || `${g._id}-m-${idx}`}
                              className="text-xs px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700"
                            >
                              {m.name}{" "}
                              <span className="text-slate-400">
                                ({m.role || "Operator"})
                              </span>
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-slate-400 italic">
                            No members added
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setShowRosterModal(false);
                          openEditGroupModal(g);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 cursor-pointer"
                      >
                        <Pencil size={13} /> Edit Members
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGroup(g)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 bg-white border border-slate-200 rounded-lg cursor-pointer"
                        title="Delete Group"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-slate-400">
                  No production groups created yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Group Modal */}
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
                onClick={() => {
                  setShowGroupModal(false);
                  setEditingGroup(null);
                }}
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
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Group Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="GRP-B"
                    value={groupForm.groupCode}
                    onChange={(e) =>
                      setGroupForm({ ...groupForm, groupCode: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Team Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Team B"
                    value={groupForm.name}
                    onChange={(e) =>
                      setGroupForm({ ...groupForm, name: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Leader
                  </label>
                  <input
                    type="text"
                    placeholder="Kasun"
                    value={groupForm.leaderName}
                    onChange={(e) =>
                      setGroupForm({ ...groupForm, leaderName: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Daily Capacity
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={groupForm.dailyCapacity}
                    onChange={(e) =>
                      setGroupForm({
                        ...groupForm,
                        dailyCapacity: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Status
                  </label>
                  <select
                    value={groupForm.status}
                    onChange={(e) =>
                      setGroupForm({ ...groupForm, status: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-500">
                    Team Members
                  </label>
                  <button
                    type="button"
                    onClick={addMemberRow}
                    className="text-xs font-medium text-emerald-800 hover:underline bg-transparent border-none cursor-pointer"
                  >
                    + Add Member
                  </button>
                </div>

                {groupForm.members.map((m, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Member name"
                      value={m.name}
                      onChange={(e) =>
                        handleMemberChange(idx, "name", e.target.value)
                      }
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                    <select
                      value={m.role}
                      onChange={(e) =>
                        handleMemberChange(idx, "role", e.target.value)
                      }
                      className="w-32 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="Operator">Operator</option>
                      <option value="Helper">Helper</option>
                      <option value="Leader">Leader</option>
                      <option value="QC">QC</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeMemberRow(idx)}
                      className="p-2 text-slate-400 hover:text-rose-600 bg-transparent border border-slate-200 rounded-lg cursor-pointer"
                      title="Remove member"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowGroupModal(false);
                    setEditingGroup(null);
                  }}
                  className="flex-1 py-2.5 bg-slate-100 rounded-lg border-none cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 bg-emerald-900 text-white rounded-lg border-none cursor-pointer font-medium"
                >
                  {submitting
                    ? "Saving..."
                    : editingGroup
                      ? "Update Group"
                      : "Save Group"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Daily Plan Modal */}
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
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Sales Order
                </label>
                <select
                  required
                  value={planForm.salesOrder}
                  onChange={(e) => handleSelectSalesOrder(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="">-- Select Sales Order --</option>
                  {salesOrders.map((so) => (
                    <option key={so._id} value={so._id}>
                      {so.orderRef} ({so.totalQuantity} pcs)
                    </option>
                  ))}
                </select>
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
                    <option value="">-- Select Color / Size Line --</option>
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
                      const colorName =
                        getColorLabel(line.color) || "Default";
                      const sizeLabel = line.size || "-";
                      const itemCode =
                        line.material?.itemCode ||
                        line.finishedGood?.itemCode ||
                        line.itemCode ||
                        "";

                      return (
                        <option key={key} value={key}>
                          {colorName} / {sizeLabel}{" "}
                          {itemCode ? `· ${itemCode}` : ""} (Planned:{" "}
                          {plannedSoFar}/{lineQty} · Bal: {balanceQty})
                        </option>
                      );
                    })}
                  </select>
                  {selectedLineMeta && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Line Balance:{" "}
                      <strong className="text-emerald-800">
                        {selectedLineMeta.balanceQty}
                      </strong>{" "}
                      (Max +3%: {selectedLineMeta.maxWith3Pct} · Already
                      Planned: {selectedLineMeta.plannedSoFar})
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
                  placeholder="e.g., ST-5080"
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
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Remarks
                </label>
                <input
                  type="text"
                  placeholder="Optional notes"
                  value={planForm.remarks}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, remarks: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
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
                  disabled={submitting}
                  className="flex-1 py-2.5 bg-emerald-900 text-white rounded-lg border-none cursor-pointer font-medium"
                >
                  {submitting ? "Saving..." : "Save Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Log Daily Output Modal */}
      {outputTargetRow && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="font-semibold text-slate-900">
                Log Output · {outputTargetRow.group?.name}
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
                  Good Qty
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  placeholder="0"
                  value={outputForm.goodQty}
                  onChange={(e) =>
                    setOutputForm({ ...outputForm, goodQty: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Remaining target:{" "}
                  {Math.max(
                    0,
                    (outputTargetRow.plannedToday || 0) -
                      (outputTargetRow.outputToday || 0),
                  )}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Reject Qty
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={outputForm.rejectQty}
                    onChange={(e) =>
                      setOutputForm({
                        ...outputForm,
                        rejectQty: e.target.value,
                      })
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
                    value={outputForm.reprintQty}
                    onChange={(e) =>
                      setOutputForm({
                        ...outputForm,
                        reprintQty: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                  />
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
                  placeholder="Optional notes"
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
    </div>
  );
};

export default PrintPlanning;