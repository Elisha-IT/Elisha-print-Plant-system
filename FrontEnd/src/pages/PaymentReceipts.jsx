import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  X,
  ArrowLeft,
  Search,
  CheckCircle2,
  Sparkles,
  Printer,
} from "lucide-react";
import API from "../api/axiosInstance";

const norm = (v) =>
  String(v || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

const getWorkflowLabel = (wf) =>
  wf?.templateName ||
  wf?.workflowName ||
  wf?.name ||
  wf?.title ||
  wf?.label ||
  wf?.code ||
  `Workflow (${String(wf?._id || "")
    .slice(-6)
    .toUpperCase()})`;

const PaymentReceipts = () => {
  const currentUsername = localStorage.getItem("username") || "ADMIN";

  const [receipts, setReceipts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [coa, setCoa] = useState([]);
  const [banks, setBanks] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [openInvoices, setOpenInvoices] = useState([]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [printReceipt, setPrintReceipt] = useState(null);
  const [invSearch, setInvSearch] = useState("");
  const [allocMap, setAllocMap] = useState({});
  const [savingAlloc, setSavingAlloc] = useState(false);

  const [form, setForm] = useState({
    workflow: "",
    txType: "RECSH", // RECSH | RECHK | REBNK | REDIR
    debitAccount: "",
    creditAccount: "",
    amount: "",
    customerName: "",
    bankName: "",
    branch: "",
    chequeNo: "",
    bankingDate: new Date().toISOString().split("T")[0],
    date: new Date().toISOString().split("T")[0],
    description: "",
  });

  const loadData = async () => {
    const [rcpRes, cusRes, coaRes, bnkRes, wfRes, invRes] = await Promise.all([
      API.get("/accounts/receipts").catch(() => ({ data: [] })),
      API.get("/customers").catch(() => ({ data: [] })),
      API.get("/accounts/coa").catch(() => ({ data: [] })),
      API.get("/accounts/banks").catch(() => ({ data: [] })),
      API.get("/workflows").catch(() => ({ data: [] })),
      API.get("/accounts/receivables/open-invoices").catch(() => ({
        data: [],
      })),
    ]);

    const parsedCoa = coaRes.data || [];
    const wfData = wfRes.data;
    const parsedWf = Array.isArray(wfData) ? wfData : wfData?.data || [];

    setReceipts(rcpRes.data || []);
    setCustomers(Array.isArray(cusRes.data) ? cusRes.data : []);
    setCoa(parsedCoa);
    setBanks(bnkRes.data || []);
    setWorkflows(parsedWf);
    setOpenInvoices(invRes.data || []);

    const cashAcc = parsedCoa.find(
      (a) => a.controlKey === "CASH" || a.code === "1100",
    );
    const arAcc = parsedCoa.find(
      (a) => a.controlKey === "AR" || a.code === "1200",
    );

    setForm((prev) => ({
      ...prev,
      workflow: prev.workflow || parsedWf[0]?._id || "",
      debitAccount:
        prev.debitAccount || (prev.txType === "RECSH" ? cashAcc?._id || "" : ""),
      creditAccount: prev.creditAccount || arAcc?._id || "",
    }));
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleTxTypeChange = (txType) => {
    const cashAcc = coa.find(
      (a) => a.controlKey === "CASH" || a.code === "1100",
    );
    const chequeAcc = coa.find(
      (a) => a.controlKey === "UNDEPOSITED_FUNDS" || a.code === "1150",
    );
    const arAcc = coa.find((a) => a.controlKey === "AR" || a.code === "1200");

    let nextDebit = "";
    if (txType === "RECSH") nextDebit = cashAcc?._id || "";
    if (txType === "RECHK") nextDebit = chequeAcc?._id || "";

    setForm((prev) => ({
      ...prev,
      txType,
      debitAccount: nextDebit,
      creditAccount:
        txType === "REDIR" ? "" : prev.creditAccount || arAcc?._id || "",
    }));
  };

  const handleCreateReceipt = async (e) => {
    e.preventDefault();
    const amt = Number(form.amount || 0);
    if (amt <= 0) {
      alert("Amount received must be greater than 0.");
      return;
    }

    const method =
      form.txType === "RECSH"
        ? "CASH"
        : form.txType === "RECHK"
          ? "CHEQUE"
          : "BANK_TRANSFER";
    const linkedBank = banks.find(
      (b) => String(b.coaAccount) === String(form.debitAccount),
    );

    const res = await API.post("/accounts/receipts", {
      receiptDate: form.date,
      customerName: form.customerName || "Direct Source",
      method,
      chequeNo: form.chequeNo,
      referenceNo:
        form.txType === "RECHK"
          ? `${form.bankName || ""} ${form.branch || ""}`.trim()
          : form.txType,
      bankAccount: linkedBank?._id || null,
      creditAccount: form.creditAccount || null,
      allocations: [],
      totalAmount: amt,
      remarks: `[${form.txType}] ${form.description || ""}`.trim(),
      createdBy: currentUsername,
    });

    setIsModalOpen(false);
    setForm((prev) => ({
      ...prev,
      amount: "",
      customerName: "",
      chequeNo: "",
      bankName: "",
      branch: "",
      description: "",
    }));
    await loadData();

    if (form.txType !== "REDIR" && res.data?._id) {
      openAllocationPage(res.data);
    }
  };

  const openAllocationPage = (rcp) => {
    setPrintReceipt(null);
    setSelectedReceipt(rcp);
    setInvSearch("");

    const initial = {};
    for (const al of rcp.allocations || []) {
      const id = String(al.invoiceId?._id || al.invoiceId || "");
      if (!id) continue;
      initial[id] = {
        checked: true,
        amount: Number(al.amount || 0),
        remark: al.remark || "",
      };
    }
    setAllocMap(initial);
  };

  const handleRowClick = (rcp) => {
    const isConfirmed =
      rcp.status === "CONFIRMED" || (rcp.allocations || []).length > 0;
    if (isConfirmed) {
      setSelectedReceipt(null);
      setPrintReceipt(rcp);
      return;
    }
    openAllocationPage(rcp);
  };

  const customerInvoices = useMemo(() => {
    if (!selectedReceipt) return [];
    const target = selectedReceipt.customerName;
    const existingIds = new Set(
      (selectedReceipt.allocations || []).map((a) =>
        String(a.invoiceId?._id || a.invoiceId || ""),
      ),
    );

    return openInvoices.filter((inv) => {
      const sameCustomer = norm(inv.customerName) === norm(target);
      const due = Number(inv.balanceDue ?? inv.grandTotal ?? 0);
      const matchesSearch =
        !invSearch.trim() ||
        String(inv.invoiceNo || "")
          .toLowerCase()
          .includes(invSearch.toLowerCase());
      return (
        sameCustomer &&
        (due > 0 || existingIds.has(String(inv._id))) &&
        matchesSearch
      );
    });
  }, [selectedReceipt, openInvoices, invSearch]);

  const totalAllocated = useMemo(() => {
    return Object.entries(allocMap).reduce((sum, [, row]) => {
      if (!row?.checked) return sum;
      return sum + Number(row.amount || 0);
    }, 0);
  }, [allocMap]);

  const handleAutoFifo = () => {
    if (!selectedReceipt) return;
    let remainingBudget = Number(selectedReceipt.totalAmount || 0);
    const next = {};

    const sorted = [...customerInvoices].sort((a, b) =>
      String(a.invoiceDate || "").localeCompare(String(b.invoiceDate || "")),
    );

    for (const inv of sorted) {
      const due = Number(inv.balanceDue ?? inv.grandTotal ?? 0);
      if (remainingBudget <= 0 || due <= 0) {
        next[inv._id] = { checked: false, amount: 0, remark: "" };
        continue;
      }
      const take = Math.min(due, remainingBudget);
      remainingBudget = Number((remainingBudget - take).toFixed(2));
      next[inv._id] = { checked: true, amount: take, remark: "" };
    }
    setAllocMap(next);
  };

  const handleSaveAllocation = async () => {
    if (!selectedReceipt) return;
    const receiptAmount = Number(selectedReceipt.totalAmount || 0);

    if (Math.abs(totalAllocated - receiptAmount) > 0.01) {
      alert(
        `Allocated Total (${totalAllocated.toLocaleString()}) must equal Receipt Amount (${receiptAmount.toLocaleString()}).`,
      );
      return;
    }

    const allocations = Object.entries(allocMap)
      .filter(([, row]) => row?.checked && Number(row.amount || 0) > 0)
      .map(([invoiceId, row]) => {
        const inv = openInvoices.find((i) => String(i._id) === String(invoiceId));
        return {
          invoiceId,
          invoiceNo: inv?.invoiceNo || "",
          amount: Number(row.amount || 0),
          remark: row.remark || "",
        };
      });

    if (allocations.length === 0) {
      alert("At least one invoice allocation is required.");
      return;
    }

    try {
      setSavingAlloc(true);
      await API.put(`/accounts/receipts/${selectedReceipt._id}/allocate`, {
        allocations,
        updatedBy: currentUsername,
      });
      alert("Invoice allocations confirmed and locked!");
      setSelectedReceipt(null);
      await loadData();
    } catch (err) {
      alert(err.response?.data?.message || "Failed to save allocation.");
    } finally {
      setSavingAlloc(false);
    }
  };

  // PRINT-ONLY VIEW (CONFIRMED RECEIPT)
  if (printReceipt) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="flex items-center justify-between border-b pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPrintReceipt(null)}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer border-none"
            >
              <ArrowLeft size={14} /> Back
            </button>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Confirmed Receipt · {printReceipt.receiptNo}
              </h2>
              <p className="text-xs text-slate-500">
                {printReceipt.customerName} · {printReceipt.method} · LKR{" "}
                {Number(printReceipt.totalAmount || 0).toLocaleString()}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 bg-emerald-900 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border-none"
          >
            <Printer size={14} /> Print Receipt
          </button>
        </div>

        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b text-left text-slate-500">
              <th className="p-2.5">Invoice No</th>
              <th className="p-2.5">Remark</th>
              <th className="p-2.5 text-right">Allocated Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(printReceipt.allocations || []).map((al, i) => (
              <tr key={i}>
                <td className="p-2.5 font-mono font-bold">{al.invoiceNo}</td>
                <td className="p-2.5">{al.remark || "-"}</td>
                <td className="p-2.5 text-right font-mono font-bold">
                  {Number(al.amount || 0).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // FULL-PAGE ALLOCATION VIEW
  if (selectedReceipt) {
    const receiptAmount = Number(selectedReceipt.totalAmount || 0);
    const unallocated = Number((receiptAmount - totalAllocated).toFixed(2));

    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedReceipt(null)}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer border-none"
            >
              <ArrowLeft size={14} /> Back
            </button>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Receipt Allocation · {selectedReceipt.receiptNo}
              </h2>
              <p className="text-xs text-slate-500">
                Customer: <strong>{selectedReceipt.customerName}</strong> ·
                Method: {selectedReceipt.method}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAutoFifo}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer border-none"
            >
              <Sparkles size={13} /> Auto-Allocate (FIFO)
            </button>
            <button
              type="button"
              disabled={savingAlloc}
              onClick={handleSaveAllocation}
              className="px-4 py-2 bg-emerald-900 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border-none"
            >
              <CheckCircle2 size={14} /> Confirm & Allocate
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border">
            <div className="text-slate-500">Receipt Amount</div>
            <div className="text-base font-bold font-mono text-slate-900">
              LKR {receiptAmount.toLocaleString()}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
            <div className="text-emerald-800">Allocated Total</div>
            <div
              className={`text-base font-bold font-mono ${
                Math.abs(unallocated) > 0.01 ? "text-rose-600" : "text-emerald-900"
              }`}
            >
              LKR {totalAllocated.toLocaleString()}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
            <div className="text-amber-800">Remaining</div>
            <div className="text-base font-bold font-mono text-amber-900">
              LKR {unallocated.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 max-w-sm bg-slate-50 border rounded-lg px-3 py-2">
          <Search size={14} className="text-slate-400" />
          <input
            value={invSearch}
            onChange={(e) => setInvSearch(e.target.value)}
            placeholder="Search Invoice No..."
            className="w-full bg-transparent text-xs focus:outline-none"
          />
        </div>

        <div className="border rounded-xl overflow-hidden">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b text-slate-500">
                <th className="p-2.5 w-10"></th>
                <th className="p-2.5 text-left">Invoice No</th>
                <th className="p-2.5 text-left">Date</th>
                <th className="p-2.5 text-right">Invoice Total</th>
                <th className="p-2.5 text-right">Due Amount</th>
                <th className="p-2.5 text-right w-36">Allocated</th>
                <th className="p-2.5 text-left">Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {customerInvoices.map((inv) => {
                const due = Number(inv.balanceDue ?? inv.grandTotal ?? 0);
                const row = allocMap[inv._id] || {
                  checked: false,
                  amount: 0,
                  remark: "",
                };
                return (
                  <tr key={inv._id} className="hover:bg-slate-50/70">
                    <td className="p-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={row.checked}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setAllocMap((prev) => ({
                            ...prev,
                            [inv._id]: {
                              checked,
                              amount: checked
                                ? Math.min(due, Math.max(0, unallocated))
                                : 0,
                              remark: prev[inv._id]?.remark || "",
                            },
                          }));
                        }}
                      />
                    </td>
                    <td className="p-2.5 font-mono font-bold text-emerald-950">
                      {inv.invoiceNo}
                    </td>
                    <td className="p-2.5 text-slate-500">{inv.invoiceDate}</td>
                    <td className="p-2.5 text-right font-mono">
                      {Number(inv.grandTotal || 0).toLocaleString()}
                    </td>
                    <td className="p-2.5 text-right font-mono font-bold text-rose-700">
                      {due.toLocaleString()}
                    </td>
                    <td className="p-2.5 text-right">
                      <input
                        type="number"
                        min="0"
                        max={due}
                        step="any"
                        disabled={!row.checked}
                        value={row.checked ? row.amount : ""}
                        onChange={(e) => {
                          const val = Math.min(
                            due,
                            Math.max(0, Number(e.target.value || 0)),
                          );
                          setAllocMap((prev) => ({
                            ...prev,
                            [inv._id]: {
                              checked: true,
                              amount: val,
                              remark: prev[inv._id]?.remark || "",
                            },
                          }));
                        }}
                        className="w-full p-1.5 border rounded text-right font-mono"
                      />
                    </td>
                    <td className="p-2.5">
                      <input
                        value={row.remark || ""}
                        onChange={(e) =>
                          setAllocMap((prev) => ({
                            ...prev,
                            [inv._id]: {
                              checked: prev[inv._id]?.checked ?? true,
                              amount: prev[inv._id]?.amount ?? 0,
                              remark: e.target.value,
                            },
                          }))
                        }
                        placeholder="Remark"
                        className="w-full p-1.5 border rounded text-xs"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // LIST VIEW
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Payment Receipts
          </h2>
          <p className="text-xs text-slate-500">
            Click a pending receipt to allocate; click a confirmed receipt to
            print.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2 bg-emerald-900 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border-none"
        >
          <Plus size={14} /> Add Receipt Voucher
        </button>
      </div>

      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="bg-slate-50 border-b text-left text-slate-500">
            <th className="p-2.5">Receipt No</th>
            <th className="p-2.5">Customer</th>
            <th className="p-2.5">Method</th>
            <th className="p-2.5">Deposit Status</th>
            <th className="p-2.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {receipts.map((r) => {
            const isConfirmed =
              r.status === "CONFIRMED" || (r.allocations || []).length > 0;
            return (
              <tr
                key={r._id}
                onClick={() => handleRowClick(r)}
                className="hover:bg-emerald-50/50 cursor-pointer"
              >
                <td className="p-2.5 font-mono font-bold text-emerald-950">
                  {r.receiptNo}{" "}
                  {isConfirmed && (
                    <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      CONFIRMED
                    </span>
                  )}
                </td>
                <td className="p-2.5">{r.customerName}</td>
                <td className="p-2.5">{r.method}</td>
                <td className="p-2.5">{r.depositStatus}</td>
                <td className="p-2.5 text-right font-mono font-bold">
                  {Number(r.totalAmount || 0).toLocaleString()}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* HEADER-ONLY MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateReceipt}
            className="bg-white w-full max-w-xl rounded-2xl border shadow-xl p-6 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-sm font-bold uppercase">Receipt Voucher</h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="bg-transparent border-none cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">Workflow</label>
              <select
                value={form.workflow}
                onChange={(e) => setForm({ ...form, workflow: e.target.value })}
                className="col-span-2 p-2 border rounded-lg text-xs bg-slate-50"
              >
                <option value="">Select Workflow</option>
                {workflows.map((wf) => (
                  <option key={wf._id} value={wf._id}>
                    {getWorkflowLabel(wf)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">
                Transaction Type
              </label>
              <select
                value={form.txType}
                onChange={(e) => handleTxTypeChange(e.target.value)}
                className="col-span-2 p-2 border rounded-lg text-xs font-semibold"
              >
                <option value="RECSH">RECSH (CASH)</option>
                <option value="RECHK">RECHK (CHEQUE)</option>
                <option value="REBNK">REBNK (BANK)</option>
                <option value="REDIR">REDIR (DIRECT)</option>
              </select>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">
                Debit Account
              </label>
              <select
                required
                disabled={form.txType === "RECSH" || form.txType === "RECHK"}
                value={form.debitAccount}
                onChange={(e) =>
                  setForm({ ...form, debitAccount: e.target.value })
                }
                className="col-span-2 p-2 border rounded-lg text-xs"
              >
                <option value="">Select Debit Account</option>
                {coa.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.code} - {a.name}
                  </option>
                ))}
              </select>
            </div>

            {form.txType === "RECHK" && (
              <div className="p-3 rounded-lg bg-slate-50 border grid grid-cols-2 gap-2">
                <input
                  placeholder="Bank"
                  value={form.bankName}
                  onChange={(e) =>
                    setForm({ ...form, bankName: e.target.value })
                  }
                  className="p-2 border rounded-lg text-xs bg-white"
                />
                <input
                  placeholder="Branch"
                  value={form.branch}
                  onChange={(e) => setForm({ ...form, branch: e.target.value })}
                  className="p-2 border rounded-lg text-xs bg-white"
                />
                <input
                  placeholder="Cheque Number"
                  value={form.chequeNo}
                  onChange={(e) =>
                    setForm({ ...form, chequeNo: e.target.value })
                  }
                  className="p-2 border rounded-lg text-xs bg-white"
                />
                <input
                  type="date"
                  value={form.bankingDate}
                  onChange={(e) =>
                    setForm({ ...form, bankingDate: e.target.value })
                  }
                  className="p-2 border rounded-lg text-xs bg-white"
                />
              </div>
            )}

            {form.txType !== "REDIR" ? (
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-[11px] font-bold uppercase">
                  Received From
                </label>
                <select
                  required
                  value={form.customerName}
                  onChange={(e) =>
                    setForm({ ...form, customerName: e.target.value })
                  }
                  className="col-span-2 p-2 border rounded-lg text-xs"
                >
                  <option value="">Select Customer</option>
                  {customers.map((c) => {
                    const label =
                      c.customerName || c.name || c.companyName || "Customer";
                    return (
                      <option key={c._id} value={label}>
                        {label}
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-3 items-center gap-2">
                <label className="text-[11px] font-bold uppercase">
                  Received From
                </label>
                <input
                  required
                  placeholder="Source / Payee (e.g. Scrap, Director)"
                  value={form.customerName}
                  onChange={(e) =>
                    setForm({ ...form, customerName: e.target.value })
                  }
                  className="col-span-2 p-2 border rounded-lg text-xs"
                />
              </div>
            )}

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">
                Amount Received
              </label>
              <input
                required
                type="number"
                step="any"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="col-span-2 p-2 border rounded-lg text-xs"
              />
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">
                Credit Account
              </label>
              <select
                required
                value={form.creditAccount}
                onChange={(e) =>
                  setForm({ ...form, creditAccount: e.target.value })
                }
                className="col-span-2 p-2 border rounded-lg text-xs"
              >
                <option value="">Select Credit Account</option>
                {coa.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.code} - {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">Date</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="col-span-2 p-2 border rounded-lg text-xs"
              />
            </div>

            <div className="grid grid-cols-3 items-start gap-2">
              <label className="text-[11px] font-bold uppercase pt-2">
                Description
              </label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                className="col-span-2 p-2 border rounded-lg text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 bg-slate-100 rounded-lg text-xs font-semibold cursor-pointer border-none"
              >
                Cancel
              </button>
              <button className="px-4 py-2 bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer border-none">
                Save & Allocate
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default PaymentReceipts;