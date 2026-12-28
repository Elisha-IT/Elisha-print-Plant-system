import React, { useState, useEffect } from "react";
import {
  Landmark,
  BookOpen,
  Receipt,
  ArrowDownLeft,
  FileSpreadsheet,
  ShieldCheck,
  Plus,
  CheckCircle2,
  Upload,
  RefreshCw,
  X,
  Printer,
} from "lucide-react";
import API from "../api/axiosInstance";
import PaymentReceipts from "./PaymentReceipts";

const NAV_SECTIONS = [
  {
    title: "MASTER DATA",
    items: [
      { id: "coa", label: "Chart of Accounts", icon: BookOpen },
      { id: "headers", label: "Header Account" },
      { id: "classes", label: "Class Description" },
      { id: "banks", label: "Bank Details", icon: Landmark },
      { id: "journal-types", label: "Journal Type" },
      { id: "analysis", label: "Analysis Code" },
    ],
  },
  {
    title: "TRANSACTIONS",
    items: [
      { id: "receipts", label: "Payment Receipt", icon: ArrowDownLeft },
      { id: "vouchers", label: "Payment Voucher", icon: Receipt },
      { id: "deposits", label: "Deposit Voucher" },
      { id: "journals", label: "Journal Entries" },
      { id: "recon", label: "Bank Reconciliation", icon: FileSpreadsheet },
    ],
  },
  {
    title: "REPORTS",
    items: [
      { id: "gl", label: "General Ledger" },
      { id: "tb", label: "Trial Balance" },
      { id: "audit", label: "Audit Log", icon: ShieldCheck },
    ],
  },
];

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

const parseSimpleCsv = (text) => {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length <= 1) return [];
  return lines.slice(1).map((line) => {
    const [
      date = "",
      description = "",
      reference = "",
      debit = "0",
      credit = "0",
    ] = line.split(",").map((c) => c.replace(/^"|"$/g, "").trim());
    return {
      date,
      description,
      reference,
      debit: Number(debit || 0),
      credit: Number(credit || 0),
    };
  });
};

const Accounts = () => {
  const [activeTab, setActiveTab] = useState("coa");
  const [activeModal, setActiveModal] = useState(null); // "voucher" | "deposit" | null
  const currentUsername = localStorage.getItem("username") || "ADMIN";

  const [workflows, setWorkflows] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [openGrns, setOpenGrns] = useState([]);
  const [coa, setCoa] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [classes, setClasses] = useState([]);
  const [banks, setBanks] = useState([]);
  const [journalTypes, setJournalTypes] = useState([]);
  const [analysisCodes, setAnalysisCodes] = useState([]);

  const [receipts, setReceipts] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [deposits, setDeposits] = useState([]);
  const [journals, setJournals] = useState([]);
  const [reconBatches, setReconBatches] = useState([]);
  const [glRows, setGlRows] = useState([]);
  const [trialBalance, setTrialBalance] = useState({
    rows: [],
    totalDebit: 0,
    totalCredit: 0,
    balanced: true,
  });
  const [auditLogs, setAuditLogs] = useState([]);

  const [coaForm, setCoaForm] = useState({
    code: "",
    name: "",
    type: "ASSET",
    normalBalance: "DEBIT",
    controlKey: "",
  });
  const [bankForm, setBankForm] = useState({
    bankName: "",
    branch: "",
    accountName: "",
    accountNo: "",
    coaAccount: "",
    openingBalance: 0,
  });

  const [voucherForm, setVoucherForm] = useState({
    workflow: "",
    txType: "PVCSH", // PVCSH | PVCHK | PVBNK | PVDIR
    creditAccount: "",
    debitAccount: "",
    isSupplierPayment: false,
    supplierId: "",
    payeeName: "",
    chequeBook: "",
    chequeNo: "",
    crossing: "No Crossing",
    bankingDate: new Date().toISOString().split("T")[0],
    amount: "",
    refDocNo: "",
    date: new Date().toISOString().split("T")[0],
    description: "",
  });

  const [depositForm, setDepositForm] = useState({
    workflow: "",
    date: new Date().toISOString().split("T")[0],
    bankAccount: "",
    depositType: "CASH", // CASH | CHEQUE
    receiptId: "",
    costCenter: "",
    amount: "",
    remark: "",
  });

  const [reconForm, setReconForm] = useState({
    bankAccount: "",
    periodFrom: new Date().toISOString().slice(0, 8) + "01",
    periodTo: new Date().toISOString().split("T")[0],
    statementOpeningBalance: 0,
    statementClosingBalance: 0,
    lines: [],
  });

  const loadOpenGrns = async (supplierId = "") => {
    const query = supplierId ? `?supplierId=${encodeURIComponent(supplierId)}` : "";
    const res = await API.get(`/accounts/payables/open-grns${query}`).catch(
      () => ({ data: [] }),
    );
    setOpenGrns(Array.isArray(res.data) ? res.data : []);
  };

  const loadAll = async () => {
    const [
      coaRes,
      hdrRes,
      clsRes,
      bnkRes,
      jtRes,
      anRes,
      rcpRes,
      pvRes,
      depRes,
      jrnRes,
      recRes,
      glRes,
      tbRes,
      audRes,
      wfRes,
      supRes,
      grnRes,
    ] = await Promise.all([
      API.get("/accounts/coa").catch(() => ({ data: [] })),
      API.get("/accounts/header-accounts").catch(() => ({ data: [] })),
      API.get("/accounts/classes").catch(() => ({ data: [] })),
      API.get("/accounts/banks").catch(() => ({ data: [] })),
      API.get("/accounts/journal-types").catch(() => ({ data: [] })),
      API.get("/accounts/analysis-codes").catch(() => ({ data: [] })),
      API.get("/accounts/receipts").catch(() => ({ data: [] })),
      API.get("/accounts/vouchers").catch(() => ({ data: [] })),
      API.get("/accounts/deposits").catch(() => ({ data: [] })),
      API.get("/accounts/journals").catch(() => ({ data: [] })),
      API.get("/accounts/reconciliation").catch(() => ({ data: [] })),
      API.get("/accounts/reports/gl").catch(() => ({ data: [] })),
      API.get("/accounts/reports/trial-balance").catch(() => ({
        data: { rows: [], totalDebit: 0, totalCredit: 0, balanced: true },
      })),
      API.get("/accounts/audit-logs").catch(() => ({ data: [] })),
      API.get("/workflows").catch(() => ({ data: [] })),
      API.get("/suppliers").catch(() => ({ data: [] })),
      API.get("/accounts/payables/open-grns").catch(() => ({ data: [] })),
    ]);

    const parsedCoa = coaRes.data || [];
    const wfData = wfRes.data;
    const parsedWorkflows = Array.isArray(wfData) ? wfData : wfData?.data || [];

    setCoa(parsedCoa);
    setHeaders(hdrRes.data || []);
    setClasses(clsRes.data || []);
    setBanks(bnkRes.data || []);
    setJournalTypes(jtRes.data || []);
    setAnalysisCodes(anRes.data || []);
    setReceipts(rcpRes.data || []);
    setVouchers(pvRes.data || []);
    setDeposits(depRes.data || []);
    setJournals(jrnRes.data || []);
    setReconBatches(recRes.data || []);
    setGlRows(glRes.data || []);
    setTrialBalance(
      tbRes.data || { rows: [], totalDebit: 0, totalCredit: 0, balanced: true },
    );
    setAuditLogs(audRes.data || []);
    setWorkflows(parsedWorkflows);
    setSuppliers(Array.isArray(supRes.data) ? supRes.data : []);
    setOpenGrns(Array.isArray(grnRes.data) ? grnRes.data : []);

    const cashAcc = parsedCoa.find(
      (a) => a.controlKey === "CASH" || a.code === "1100",
    );
    const defaultWf = parsedWorkflows[0]?._id || "";

    setVoucherForm((prev) => ({
      ...prev,
      workflow: prev.workflow || defaultWf,
      creditAccount:
        prev.creditAccount || (prev.txType === "PVCSH" ? cashAcc?._id || "" : ""),
    }));
    setDepositForm((prev) => ({
      ...prev,
      workflow: prev.workflow || defaultWf,
    }));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSeedDefaults = async () => {
    await API.post("/accounts/seed-defaults");
    await loadAll();
  };

  const handleCreateCoa = async (e) => {
    e.preventDefault();
    await API.post("/accounts/coa", {
      ...coaForm,
      isControlAccount: Boolean(coaForm.controlKey),
      createdBy: currentUsername,
    });
    setCoaForm({
      code: "",
      name: "",
      type: "ASSET",
      normalBalance: "DEBIT",
      controlKey: "",
    });
    await loadAll();
  };

  const handleCreateBank = async (e) => {
    e.preventDefault();
    await API.post("/accounts/banks", {
      ...bankForm,
      openingBalance: Number(bankForm.openingBalance || 0),
      createdBy: currentUsername,
    });
    setBankForm({
      bankName: "",
      branch: "",
      accountName: "",
      accountNo: "",
      coaAccount: "",
      openingBalance: 0,
    });
    await loadAll();
  };

  const handleVoucherTxTypeChange = (txType) => {
    const cashAcc = coa.find(
      (a) => a.controlKey === "CASH" || a.code === "1100",
    );
    const bankAcc = coa.find(
      (a) => a.controlKey === "BANK" || a.code === "1400",
    );
    let nextCredit = "";
    if (txType === "PVCSH") nextCredit = cashAcc?._id || "";
    if (txType === "PVCHK" || txType === "PVBNK") nextCredit = bankAcc?._id || "";

    setVoucherForm((prev) => ({
      ...prev,
      txType,
      creditAccount: nextCredit,
    }));
  };

  const handleCreateVoucher = async (e) => {
    e.preventDefault();
    const method =
      voucherForm.txType === "PVCSH"
        ? "CASH"
        : voucherForm.txType === "PVCHK"
          ? "CHEQUE"
          : "BANK_TRANSFER";

    const linkedBank = banks.find(
      (b) => String(b.coaAccount) === String(voucherForm.creditAccount),
    );
    const sup = suppliers.find(
      (s) => String(s._id) === String(voucherForm.supplierId),
    );

    await API.post("/accounts/vouchers", {
      voucherDate: voucherForm.date,
      supplier: voucherForm.isSupplierPayment ? sup?._id || null : null,
      payeeName:
        voucherForm.payeeName ||
        sup?.companyName ||
        sup?.name ||
        sup?.supplierName ||
        "General Payee",
      method,
      chequeNo: voucherForm.chequeNo,
      bankAccount: linkedBank?._id || null,
      expenseOrApAccount: voucherForm.debitAccount,
      refDocNo: voucherForm.refDocNo,
      totalAmount: Number(voucherForm.amount || 0),
      remarks:
        `[${voucherForm.txType}] ${voucherForm.crossing} ${voucherForm.description || ""}`.trim(),
      createdBy: currentUsername,
    });

    setActiveModal(null);
    setVoucherForm((prev) => ({
      ...prev,
      debitAccount: "",
      supplierId: "",
      payeeName: "",
      chequeBook: "",
      chequeNo: "",
      amount: "",
      refDocNo: "",
      description: "",
    }));
    await loadAll();
  };

  const printPaymentVoucher = (v) => {
    const win = window.open("", "_blank", "width=820,height=900");
    if (!win) return;
    win.document.write(`
      <html><head><title>Payment Voucher - ${v.voucherNo}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 32px; color: #0f172a; }
        .hdr { display: flex; justify-content: space-between; border-bottom: 2px solid #064e3b; padding-bottom: 12px; }
        table { width: 100%; border-collapse: collapse; margin-top: 24px; }
        th, td { border: 1px solid #cbd5e1; padding: 10px; font-size: 13px; }
        .right { text-align: right; }
      </style></head><body>
        <div class="hdr">
          <div><h2 style="margin:0;">ELISHA CLOTHING PVT LTD</h2><div>Payment Voucher</div></div>
          <div class="right"><strong>${v.voucherNo}</strong><br/>Date: ${v.voucherDate}<br/>Ref GRN: ${v.refDocNo || "-"}</div>
        </div>
        <table>
          <tr><th>Payee / Supplier</th><td>${v.payeeName}</td><th>Method</th><td>${v.method}</td></tr>
          <tr><th>Cheque No</th><td>${v.chequeNo || "-"}</td><th>Amount</th><td class="right"><strong>LKR ${Number(v.totalAmount || 0).toLocaleString()}</strong></td></tr>
          <tr><th>Remarks</th><td colspan="3">${v.remarks || "-"}</td></tr>
        </table>
        <script>window.print();</script>
      </body></html>
    `);
    win.document.close();
  };

  const printChequeLeaf = (v) => {
    const win = window.open("", "_blank", "width=900,height=460");
    if (!win) return;
    win.document.write(`
      <html><head><title>Cheque - ${v.chequeNo || v.voucherNo}</title>
      <style>
        @page { size: 210mm 99mm; margin: 0; }
        body { font-family: Arial, sans-serif; width: 210mm; height: 99mm; position: relative; margin: 0; }
        .date { position: absolute; top: 18mm; right: 20mm; font-size: 13px; letter-spacing: 2px; }
        .payee { position: absolute; top: 34mm; left: 26mm; font-size: 14px; font-weight: bold; }
        .amt-box { position: absolute; top: 44mm; right: 16mm; border: 1px solid #0f172a; padding: 4px 10px; font-weight: bold; }
        .crossing { position: absolute; top: 10mm; left: 10mm; border-top: 1.5px solid #0f172a; border-bottom: 1.5px solid #0f172a; padding: 2px 6px; font-size: 10px; }
      </style></head><body>
        <div class="crossing">A/C PAYEE ONLY</div>
        <div class="date">${v.voucherDate}</div>
        <div class="payee">${v.payeeName}</div>
        <div class="amt-box">LKR ${Number(v.totalAmount || 0).toLocaleString()}</div>
        <script>window.print();</script>
      </body></html>
    `);
    win.document.close();
  };

  const pendingReceipts = receipts.filter(
    (r) => r.depositStatus === "PENDING_DEPOSIT",
  );
  const filteredPendingReceipts = pendingReceipts.filter((r) =>
    depositForm.depositType === "CHEQUE"
      ? r.method === "CHEQUE"
      : r.method === "CASH",
  );

  const handleCreateDeposit = async (e) => {
    e.preventDefault();
    const ids = depositForm.receiptId ? [depositForm.receiptId] : [];
    if (!ids.length) {
      alert("Please select a pending receipt to deposit.");
      return;
    }

    await API.post("/accounts/deposits", {
      depositDate: depositForm.date,
      bankAccount: depositForm.bankAccount,
      slipNo: depositForm.remark || "",
      receiptIds: ids,
      createdBy: currentUsername,
    });

    setActiveModal(null);
    setDepositForm((prev) => ({
      ...prev,
      bankAccount: "",
      receiptId: "",
      amount: "",
      remark: "",
    }));
    await loadAll();
  };

  const handleCsvUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseSimpleCsv(String(reader.result || ""));
      setReconForm((prev) => ({ ...prev, lines: parsed }));
    };
    reader.readAsText(file);
  };

  const handleUploadRecon = async (e) => {
    e.preventDefault();
    await API.post("/accounts/reconciliation/upload", {
      ...reconForm,
      statementOpeningBalance: Number(reconForm.statementOpeningBalance || 0),
      statementClosingBalance: Number(reconForm.statementClosingBalance || 0),
      createdBy: currentUsername,
    });
    await loadAll();
  };

  const handleFinalizeRecon = async (batchId) => {
    await API.put(`/accounts/reconciliation/${batchId}/finalize`, {
      reconciledBy: currentUsername,
    });
    await loadAll();
  };

  return (
    <div className="flex min-h-[75vh] bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <aside className="w-64 shrink-0 border-r border-slate-200 bg-slate-50/70 p-4 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            Finance & Accounts
          </h2>
          <button
            type="button"
            onClick={handleSeedDefaults}
            className="text-[11px] px-2 py-1 rounded bg-emerald-900 text-white font-semibold cursor-pointer border-none inline-flex items-center gap-1"
          >
            <RefreshCw size={11} /> Seed COA
          </button>
        </div>

        {NAV_SECTIONS.map((sec) => (
          <div key={sec.title} className="space-y-1">
            <div className="text-[10px] font-bold tracking-wider text-slate-400 px-2">
              {sec.title}
            </div>
            {sec.items.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer border-none ${
                    active
                      ? "bg-emerald-900 text-white"
                      : "bg-transparent text-slate-700 hover:bg-slate-200/70"
                  }`}
                >
                  {Icon && <Icon size={14} />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </aside>

      <main className="flex-1 p-6 space-y-5 overflow-x-auto">
        {activeTab === "coa" && (
          <div className="space-y-4">
            <form onSubmit={handleCreateCoa} className="grid grid-cols-5 gap-2">
              <input
                required
                placeholder="Code (e.g. 1210)"
                value={coaForm.code}
                onChange={(e) =>
                  setCoaForm({ ...coaForm, code: e.target.value })
                }
                className="p-2 border rounded-lg text-xs"
              />
              <input
                required
                placeholder="Account Name"
                value={coaForm.name}
                onChange={(e) =>
                  setCoaForm({ ...coaForm, name: e.target.value })
                }
                className="p-2 border rounded-lg text-xs"
              />
              <select
                value={coaForm.type}
                onChange={(e) =>
                  setCoaForm({ ...coaForm, type: e.target.value })
                }
                className="p-2 border rounded-lg text-xs"
              >
                {[
                  "ASSET",
                  "LIABILITY",
                  "EQUITY",
                  "REVENUE",
                  "COGS",
                  "EXPENSE",
                ].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={coaForm.normalBalance}
                onChange={(e) =>
                  setCoaForm({ ...coaForm, normalBalance: e.target.value })
                }
                className="p-2 border rounded-lg text-xs"
              >
                <option value="DEBIT">DEBIT</option>
                <option value="CREDIT">CREDIT</option>
              </select>
              <button className="bg-emerald-900 text-white rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer border-none">
                <Plus size={14} /> Add Account
              </button>
            </form>

            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b text-left text-slate-500">
                  <th className="p-2.5">Code</th>
                  <th className="p-2.5">Name</th>
                  <th className="p-2.5">Type</th>
                  <th className="p-2.5">Normal</th>
                  <th className="p-2.5">Control Key</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {coa.map((a) => (
                  <tr key={a._id}>
                    <td className="p-2.5 font-mono font-bold">{a.code}</td>
                    <td className="p-2.5">{a.name}</td>
                    <td className="p-2.5">{a.type}</td>
                    <td className="p-2.5">{a.normalBalance}</td>
                    <td className="p-2.5 font-mono text-emerald-800">
                      {a.controlKey || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "banks" && (
          <div className="space-y-4">
            <form
              onSubmit={handleCreateBank}
              className="grid grid-cols-6 gap-2"
            >
              <input
                required
                placeholder="Bank Name"
                value={bankForm.bankName}
                onChange={(e) =>
                  setBankForm({ ...bankForm, bankName: e.target.value })
                }
                className="p-2 border rounded-lg text-xs"
              />
              <input
                placeholder="Branch"
                value={bankForm.branch}
                onChange={(e) =>
                  setBankForm({ ...bankForm, branch: e.target.value })
                }
                className="p-2 border rounded-lg text-xs"
              />
              <input
                required
                placeholder="Account Name"
                value={bankForm.accountName}
                onChange={(e) =>
                  setBankForm({ ...bankForm, accountName: e.target.value })
                }
                className="p-2 border rounded-lg text-xs"
              />
              <input
                required
                placeholder="Account No"
                value={bankForm.accountNo}
                onChange={(e) =>
                  setBankForm({ ...bankForm, accountNo: e.target.value })
                }
                className="p-2 border rounded-lg text-xs"
              />
              <select
                required
                value={bankForm.coaAccount}
                onChange={(e) =>
                  setBankForm({ ...bankForm, coaAccount: e.target.value })
                }
                className="p-2 border rounded-lg text-xs"
              >
                <option value="">COA Account</option>
                {coa.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.code} - {a.name}
                  </option>
                ))}
              </select>
              <button className="bg-emerald-900 text-white rounded-lg text-xs font-semibold cursor-pointer border-none">
                Save Bank
              </button>
            </form>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b text-left text-slate-500">
                  <th className="p-2.5">Bank</th>
                  <th className="p-2.5">Account Name</th>
                  <th className="p-2.5">Account No</th>
                  <th className="p-2.5 text-right">Opening</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {banks.map((b) => (
                  <tr key={b._id}>
                    <td className="p-2.5 font-semibold">
                      {b.bankName} ({b.branch})
                    </td>
                    <td className="p-2.5">{b.accountName}</td>
                    <td className="p-2.5 font-mono">{b.accountNo}</td>
                    <td className="p-2.5 text-right font-mono">
                      {Number(b.openingBalance || 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "receipts" && <PaymentReceipts />}

        {activeTab === "vouchers" && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-800">
                Payment Vouchers
              </h3>
              <button
                type="button"
                onClick={() => {
                  loadOpenGrns("");
                  setActiveModal("voucher");
                }}
                className="px-3.5 py-2 bg-emerald-900 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border-none"
              >
                <Plus size={14} /> Add Payment Voucher
              </button>
            </div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b text-left text-slate-500">
                  <th className="p-2.5">Voucher No</th>
                  <th className="p-2.5">Payee</th>
                  <th className="p-2.5">Method</th>
                  <th className="p-2.5">Ref GRN</th>
                  <th className="p-2.5 text-right">Amount</th>
                  <th className="p-2.5 text-center">Print</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {vouchers.map((v) => (
                  <tr key={v._id}>
                    <td className="p-2.5 font-mono font-bold">{v.voucherNo}</td>
                    <td className="p-2.5">{v.payeeName}</td>
                    <td className="p-2.5">{v.method}</td>
                    <td className="p-2.5 font-mono">{v.refDocNo || "-"}</td>
                    <td className="p-2.5 text-right font-mono font-bold">
                      {Number(v.totalAmount || 0).toLocaleString()}
                    </td>
                    <td className="p-2.5 text-center space-x-1">
                      <button
                        type="button"
                        onClick={() => printPaymentVoucher(v)}
                        className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer border-none"
                      >
                        <Printer size={12} /> Voucher
                      </button>
                      {v.method === "CHEQUE" && (
                        <button
                          type="button"
                          onClick={() => printChequeLeaf(v)}
                          className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer border-none"
                        >
                          <Printer size={12} /> Cheque
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "deposits" && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-800">
                Deposit Vouchers
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal("deposit")}
                className="px-3.5 py-2 bg-emerald-900 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border-none"
              >
                <Plus size={14} /> Add Deposit Voucher
              </button>
            </div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b text-left text-slate-500">
                  <th className="p-2.5">Deposit No</th>
                  <th className="p-2.5">Slip No</th>
                  <th className="p-2.5">Bank</th>
                  <th className="p-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {deposits.map((d) => (
                  <tr key={d._id}>
                    <td className="p-2.5 font-mono font-bold">{d.depositNo}</td>
                    <td className="p-2.5">{d.slipNo || "-"}</td>
                    <td className="p-2.5">{d.bankAccount?.bankName || "-"}</td>
                    <td className="p-2.5 text-right font-mono font-bold">
                      {Number(d.totalAmount || 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "recon" && (
          <div className="space-y-4">
            <form
              onSubmit={handleUploadRecon}
              className="space-y-3 bg-slate-50 p-4 rounded-xl border"
            >
              <div className="grid grid-cols-4 gap-2">
                <select
                  required
                  value={reconForm.bankAccount}
                  onChange={(e) =>
                    setReconForm({ ...reconForm, bankAccount: e.target.value })
                  }
                  className="p-2 border rounded-lg text-xs bg-white"
                >
                  <option value="">Bank Account</option>
                  {banks.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.bankName} - {b.accountNo}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={reconForm.periodFrom}
                  onChange={(e) =>
                    setReconForm({ ...reconForm, periodFrom: e.target.value })
                  }
                  className="p-2 border rounded-lg text-xs bg-white"
                />
                <input
                  type="date"
                  value={reconForm.periodTo}
                  onChange={(e) =>
                    setReconForm({ ...reconForm, periodTo: e.target.value })
                  }
                  className="p-2 border rounded-lg text-xs bg-white"
                />
                <input
                  required
                  type="number"
                  step="any"
                  placeholder="Statement Closing Balance"
                  value={reconForm.statementClosingBalance}
                  onChange={(e) =>
                    setReconForm({
                      ...reconForm,
                      statementClosingBalance: e.target.value,
                    })
                  }
                  className="p-2 border rounded-lg text-xs bg-white"
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <Upload size={14} /> Upload CSV
                  (date,description,reference,debit,credit)
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvUpload}
                    className="hidden"
                  />
                </label>
                <button className="px-4 py-2 bg-emerald-900 text-white rounded-lg text-xs font-semibold cursor-pointer border-none">
                  Upload & Auto-Match ({reconForm.lines.length} lines)
                </button>
              </div>
            </form>

            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b text-left text-slate-500">
                  <th className="p-2.5">Batch</th>
                  <th className="p-2.5">Bank</th>
                  <th className="p-2.5 text-right">Closing</th>
                  <th className="p-2.5 text-right">Variance</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {reconBatches.map((b) => (
                  <tr key={b._id}>
                    <td className="p-2.5 font-mono font-bold">{b.batchNo}</td>
                    <td className="p-2.5">{b.bankAccount?.bankName || "-"}</td>
                    <td className="p-2.5 text-right font-mono">
                      {Number(b.statementClosingBalance || 0).toLocaleString()}
                    </td>
                    <td className="p-2.5 text-right font-mono">
                      {Number(b.variance || 0).toLocaleString()}
                    </td>
                    <td className="p-2.5 font-semibold">{b.status}</td>
                    <td className="p-2.5 text-center">
                      {b.status !== "RECONCILED" ? (
                        <button
                          type="button"
                          onClick={() => handleFinalizeRecon(b._id)}
                          className="px-2.5 py-1 bg-emerald-900 text-white rounded text-xs inline-flex items-center gap-1 cursor-pointer border-none"
                        >
                          <CheckCircle2 size={12} /> Tally & Lock
                        </button>
                      ) : (
                        <span className="text-emerald-700 font-bold">
                          Locked
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "journals" && (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b text-left text-slate-500">
                <th className="p-2.5">Journal No</th>
                <th className="p-2.5">Date</th>
                <th className="p-2.5">Source Ref</th>
                <th className="p-2.5">Narration</th>
                <th className="p-2.5 text-right">Debit</th>
                <th className="p-2.5 text-right">Credit</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {journals.map((j) => (
                <tr key={j._id}>
                  <td className="p-2.5 font-mono font-bold">{j.journalNo}</td>
                  <td className="p-2.5">{j.postingDate}</td>
                  <td className="p-2.5 font-mono">
                    {j.sourceType} {j.sourceRefNo}
                  </td>
                  <td className="p-2.5">{j.narration}</td>
                  <td className="p-2.5 text-right font-mono">
                    {Number(j.totalDebit || 0).toLocaleString()}
                  </td>
                  <td className="p-2.5 text-right font-mono">
                    {Number(j.totalCredit || 0).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === "gl" && (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b text-left text-slate-500">
                <th className="p-2.5">Date</th>
                <th className="p-2.5">Journal</th>
                <th className="p-2.5">Account</th>
                <th className="p-2.5">Ref</th>
                <th className="p-2.5 text-right">Dr</th>
                <th className="p-2.5 text-right">Cr</th>
                <th className="p-2.5 text-right">Running</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {glRows.map((r, i) => (
                <tr key={i}>
                  <td className="p-2.5">{r.postingDate}</td>
                  <td className="p-2.5 font-mono">{r.journalNo}</td>
                  <td className="p-2.5">
                    {r.accountCode} - {r.accountName}
                  </td>
                  <td className="p-2.5 font-mono">{r.sourceRefNo}</td>
                  <td className="p-2.5 text-right font-mono">
                    {Number(r.debit || 0).toLocaleString()}
                  </td>
                  <td className="p-2.5 text-right font-mono">
                    {Number(r.credit || 0).toLocaleString()}
                  </td>
                  <td className="p-2.5 text-right font-mono font-bold">
                    {Number(r.runningBalance || 0).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeTab === "tb" && (
          <div className="space-y-3">
            <div className="text-xs font-bold">
              Balanced:{" "}
              {trialBalance.balanced ? "YES (Dr = Cr)" : "NO (Check Journals)"}{" "}
              · Dr: {Number(trialBalance.totalDebit || 0).toLocaleString()} ·
              Cr: {Number(trialBalance.totalCredit || 0).toLocaleString()}
            </div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b text-left text-slate-500">
                  <th className="p-2.5">Code</th>
                  <th className="p-2.5">Account</th>
                  <th className="p-2.5 text-right">Debit</th>
                  <th className="p-2.5 text-right">Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(trialBalance.rows || []).map((r) => (
                  <tr key={r.accountId}>
                    <td className="p-2.5 font-mono">{r.code}</td>
                    <td className="p-2.5">{r.name}</td>
                    <td className="p-2.5 text-right font-mono">
                      {Number(r.debit || 0).toLocaleString()}
                    </td>
                    <td className="p-2.5 text-right font-mono">
                      {Number(r.credit || 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "audit" && (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b text-left text-slate-500">
                <th className="p-2.5">Time</th>
                <th className="p-2.5">Module</th>
                <th className="p-2.5">Action</th>
                <th className="p-2.5">Ref</th>
                <th className="p-2.5">Actor</th>
                <th className="p-2.5">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {auditLogs.map((l) => (
                <tr key={l._id}>
                  <td className="p-2.5">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td className="p-2.5 font-semibold">{l.module}</td>
                  <td className="p-2.5">{l.action}</td>
                  <td className="p-2.5 font-mono">{l.refNo}</td>
                  <td className="p-2.5">{l.actor}</td>
                  <td className="p-2.5">{l.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {["headers", "classes", "journal-types", "analysis"].includes(
          activeTab,
        ) && (
          <div className="text-xs text-slate-500 bg-slate-50 p-4 rounded-xl border">
            Records loaded:{" "}
            {activeTab === "headers"
              ? headers.length
              : activeTab === "classes"
                ? classes.length
                : activeTab === "journal-types"
                  ? journalTypes.length
                  : analysisCodes.length}
            .
          </div>
        )}
      </main>

      {activeModal === "voucher" && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateVoucher}
            className="bg-white w-full max-w-xl rounded-2xl border shadow-xl p-6 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-sm font-bold uppercase">Payment Voucher</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="bg-transparent border-none cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">
                Workflow
              </label>
              <select
                value={voucherForm.workflow}
                onChange={(e) =>
                  setVoucherForm({ ...voucherForm, workflow: e.target.value })
                }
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
                value={voucherForm.txType}
                onChange={(e) => handleVoucherTxTypeChange(e.target.value)}
                className="col-span-2 p-2 border rounded-lg text-xs font-semibold"
              >
                <option value="PVCSH">PVCSH (CASH)</option>
                <option value="PVCHK">PVCHK (CHEQUE)</option>
                <option value="PVBNK">PVBNK (BANK)</option>
                <option value="PVDIR">PVDIR (DIRECT)</option>
              </select>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">
                Credit Account
              </label>
              <select
                required
                value={voucherForm.creditAccount}
                onChange={(e) =>
                  setVoucherForm({
                    ...voucherForm,
                    creditAccount: e.target.value,
                  })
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

            {voucherForm.txType === "PVCHK" && (
              <div className="p-3 rounded-lg bg-slate-50 border space-y-2">
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  Cheque Information
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Cheque Book Number"
                    value={voucherForm.chequeBook}
                    onChange={(e) =>
                      setVoucherForm({
                        ...voucherForm,
                        chequeBook: e.target.value,
                      })
                    }
                    className="p-2 border rounded-lg text-xs bg-white"
                  />
                  <input
                    placeholder="123-456"
                    value={voucherForm.chequeNo}
                    onChange={(e) =>
                      setVoucherForm({
                        ...voucherForm,
                        chequeNo: e.target.value,
                      })
                    }
                    className="p-2 border rounded-lg text-xs bg-white"
                  />
                  <select
                    value={voucherForm.crossing}
                    onChange={(e) =>
                      setVoucherForm({
                        ...voucherForm,
                        crossing: e.target.value,
                      })
                    }
                    className="p-2 border rounded-lg text-xs bg-white"
                  >
                    <option value="No Crossing">No Crossing</option>
                    <option value="Account Payee Only">
                      Account Payee Only
                    </option>
                  </select>
                  <input
                    type="date"
                    value={voucherForm.bankingDate}
                    onChange={(e) =>
                      setVoucherForm({
                        ...voucherForm,
                        bankingDate: e.target.value,
                      })
                    }
                    className="p-2 border rounded-lg text-xs bg-white"
                  />
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={voucherForm.isSupplierPayment}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setVoucherForm((prev) => ({
                    ...prev,
                    isSupplierPayment: checked,
                    supplierId: "",
                    refDocNo: "",
                  }));
                  loadOpenGrns("");
                }}
              />
              Supplier Payment
            </label>

            {voucherForm.isSupplierPayment && (
              <>
                <div className="grid grid-cols-3 items-center gap-2">
                  <label className="text-[11px] font-bold uppercase">
                    Supplier / Debtor
                  </label>
                  <select
                    value={voucherForm.supplierId}
                    onChange={(e) => {
                      const supId = e.target.value;
                      const sup = suppliers.find(
                        (s) => String(s._id) === String(supId),
                      );
                      setVoucherForm((prev) => ({
                        ...prev,
                        supplierId: supId,
                        payeeName:
                          sup?.companyName ||
                          sup?.name ||
                          sup?.supplierName ||
                          prev.payeeName,
                        refDocNo: "",
                      }));
                      loadOpenGrns(supId);
                    }}
                    className="col-span-2 p-2 border rounded-lg text-xs"
                  >
                    <option value="">Select Supplier / Debtor</option>
                    {suppliers.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.companyName || s.name || s.supplierName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 items-center gap-2">
                  <label className="text-[11px] font-bold uppercase">
                    Open GRN (Payable)
                  </label>
                  <select
                    value={voucherForm.refDocNo}
                    onChange={(e) => {
                      const grnNo = e.target.value;
                      const g = openGrns.find((x) => x.grnNo === grnNo);
                      setVoucherForm((prev) => ({
                        ...prev,
                        refDocNo: grnNo,
                        amount: g ? String(g.balanceDue) : prev.amount,
                      }));
                    }}
                    className="col-span-2 p-2 border rounded-lg text-xs"
                  >
                    <option value="">Select Completed GRN</option>
                    {openGrns.map((g) => (
                      <option key={g._id} value={g.grnNo}>
                        {g.grnNo} · {g.supplierName} (Due:{" "}
                        {Number(g.balanceDue).toLocaleString()})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 items-center gap-2">
                  <label className="text-[11px] font-bold uppercase">
                    Payee Name
                  </label>
                  <input
                    placeholder="Payable to"
                    value={voucherForm.payeeName}
                    onChange={(e) =>
                      setVoucherForm({
                        ...voucherForm,
                        payeeName: e.target.value,
                      })
                    }
                    className="col-span-2 p-2 border rounded-lg text-xs"
                  />
                </div>
              </>
            )}

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">
                Debit Account
              </label>
              <select
                required
                value={voucherForm.debitAccount}
                onChange={(e) =>
                  setVoucherForm({
                    ...voucherForm,
                    debitAccount: e.target.value,
                  })
                }
                className="col-span-2 p-2 border rounded-lg text-xs"
              >
                <option value="">Select Account</option>
                {coa.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.code} - {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">Amount</label>
              <input
                required
                type="number"
                step="any"
                value={voucherForm.amount}
                onChange={(e) =>
                  setVoucherForm({ ...voucherForm, amount: e.target.value })
                }
                className="col-span-2 p-2 border rounded-lg text-xs"
              />
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">Date</label>
              <input
                type="date"
                value={voucherForm.date}
                onChange={(e) =>
                  setVoucherForm({ ...voucherForm, date: e.target.value })
                }
                className="col-span-2 p-2 border rounded-lg text-xs"
              />
            </div>

            <div className="grid grid-cols-3 items-start gap-2">
              <label className="text-[11px] font-bold uppercase pt-2">
                Description
              </label>
              <textarea
                rows={3}
                value={voucherForm.description}
                onChange={(e) =>
                  setVoucherForm({
                    ...voucherForm,
                    description: e.target.value,
                  })
                }
                className="col-span-2 p-2 border rounded-lg text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 bg-slate-100 rounded-lg text-xs font-semibold cursor-pointer border-none"
              >
                Cancel
              </button>
              <button className="px-4 py-2 bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer border-none">
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {activeModal === "deposit" && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateDeposit}
            className="bg-white w-full max-w-xl rounded-2xl border shadow-xl p-6 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex justify-between items-center border-b pb-3">
              <h3 className="text-sm font-bold">Deposit Voucher Form</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="bg-transparent border-none cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">
                Workflow
              </label>
              <select
                value={depositForm.workflow}
                onChange={(e) =>
                  setDepositForm({ ...depositForm, workflow: e.target.value })
                }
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
              <label className="text-[11px] font-bold uppercase">Date</label>
              <input
                type="date"
                value={depositForm.date}
                onChange={(e) =>
                  setDepositForm({ ...depositForm, date: e.target.value })
                }
                className="col-span-2 p-2 border rounded-lg text-xs"
              />
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">Bank</label>
              <select
                required
                value={depositForm.bankAccount}
                onChange={(e) =>
                  setDepositForm({
                    ...depositForm,
                    bankAccount: e.target.value,
                  })
                }
                className="col-span-2 p-2 border rounded-lg text-xs"
              >
                <option value="">Select Bank</option>
                {banks.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.bankName} - {b.accountNo}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">
                Deposit Type
              </label>
              <select
                value={depositForm.depositType}
                onChange={(e) =>
                  setDepositForm({
                    ...depositForm,
                    depositType: e.target.value,
                    receiptId: "",
                    amount: "",
                  })
                }
                className="col-span-2 p-2 border rounded-lg text-xs"
              >
                <option value="CASH">CASH</option>
                <option value="CHEQUE">CHEQUE</option>
              </select>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">
                Payment Receipt
              </label>
              <select
                required
                value={depositForm.receiptId}
                onChange={(e) => {
                  const r = filteredPendingReceipts.find(
                    (x) => String(x._id) === String(e.target.value),
                  );
                  setDepositForm({
                    ...depositForm,
                    receiptId: e.target.value,
                    amount: r ? String(r.totalAmount || "") : "",
                  });
                }}
                className="col-span-2 p-2 border rounded-lg text-xs"
              >
                <option value="">Select Pending Receipt</option>
                {filteredPendingReceipts.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.receiptNo} · {r.customerName} (
                    {Number(r.totalAmount).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">
                CostCenter
              </label>
              <select
                value={depositForm.costCenter}
                onChange={(e) =>
                  setDepositForm({
                    ...depositForm,
                    costCenter: e.target.value,
                  })
                }
                className="col-span-2 p-2 border rounded-lg text-xs"
              >
                <option value="">Select CostCenter</option>
                {analysisCodes.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.code} - {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">Amount</label>
              <input
                readOnly
                value={depositForm.amount}
                placeholder="amount"
                className="col-span-2 p-2 border rounded-lg text-xs bg-slate-100"
              />
            </div>

            <div className="grid grid-cols-3 items-center gap-2">
              <label className="text-[11px] font-bold uppercase">Remark</label>
              <input
                value={depositForm.remark}
                onChange={(e) =>
                  setDepositForm({ ...depositForm, remark: e.target.value })
                }
                placeholder="Deposit Slip No / Remark"
                className="col-span-2 p-2 border rounded-lg text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 bg-slate-100 rounded-lg text-xs font-semibold cursor-pointer border-none"
              >
                Cancel
              </button>
              <button className="px-4 py-2 bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer border-none">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default Accounts;