const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");

const ChartOfAccount = require("../models/ChartOfAccount");
const JournalEntry = require("../models/JournalEntry");
const AuditLog = require("../models/AuditLog");
const SalesInvoice = require("../models/SalesInvoice");
const GRN = require("../models/GRN");
const Supplier = require("../models/Supplier");
const Customer = require("../models/Customer");
const {
  HeaderAccount,
  ClassDescription,
  JournalType,
  AnalysisCode,
  BankDetail,
} = require("../models/AccountMaster");
const {
  PaymentReceipt,
  DepositVoucher,
  PaymentVoucher,
  BankStatementBatch,
} = require("../models/AccountTransactions");
const {
  postJournal,
  getControlAccount,
  writeAuditLog,
} = require("../utils/accountingPoster");

const nextSeqNo = async (Model, field, prefix) => {
  const dateStr = new Date().toISOString().split("T")[0].replace(/-/g, "").slice(2);
  const fullPrefix = `${prefix}-${dateStr}-`;
  const last = await Model.findOne({ [field]: { $regex: `^${fullPrefix}` } })
    .sort({ [field]: -1 })
    .lean();
  let seq = 1;
  if (last?.[field]) {
    const n = parseInt(last[field].split("-")[2], 10);
    if (!Number.isNaN(n)) seq = n + 1;
  }
  return `${fullPrefix}${String(seq).padStart(4, "0")}`;
};

// Seed default COA & control accounts (idempotent)
router.post("/seed-defaults", async (req, res) => {
  try {
    const defaults = [
      { code: "1100", name: "Cash on Hand", type: "ASSET", normalBalance: "DEBIT", isControlAccount: true, controlKey: "CASH" },
      { code: "1150", name: "Undeposited Funds", type: "ASSET", normalBalance: "DEBIT", isControlAccount: true, controlKey: "UNDEPOSITED_FUNDS" },
      { code: "1200", name: "Accounts Receivable (Customers)", type: "ASSET", normalBalance: "DEBIT", isControlAccount: true, controlKey: "AR" },
      { code: "1300", name: "Inventory / Stock Control", type: "ASSET", normalBalance: "DEBIT", isControlAccount: true, controlKey: "INVENTORY" },
      { code: "1400", name: "Bank Account - Main", type: "ASSET", normalBalance: "DEBIT", isControlAccount: true, controlKey: "BANK" },
      { code: "2100", name: "GRN Clearing / AP Control", type: "LIABILITY", normalBalance: "CREDIT", isControlAccount: true, controlKey: "AP" },
      { code: "4000", name: "Sales Revenue", type: "REVENUE", normalBalance: "CREDIT", isControlAccount: true, controlKey: "SALES" },
      { code: "4100", name: "Sales Returns & Allowances", type: "REVENUE", normalBalance: "DEBIT", isControlAccount: true, controlKey: "SALES_RETURN" },
      { code: "5000", name: "Cost of Goods Sold (COGS)", type: "COGS", normalBalance: "DEBIT", isControlAccount: true, controlKey: "COGS" },
      { code: "6900", name: "Bank Charges & Adjustments", type: "EXPENSE", normalBalance: "DEBIT", isControlAccount: true, controlKey: "BANK_CHARGES" },
    ];

    for (const acc of defaults) {
      await ChartOfAccount.findOneAndUpdate(
        { code: acc.code },
        { $setOnInsert: acc },
        { upsert: true, new: true },
      );
    }

    const journalTypes = [
      { code: "GJ", name: "General Journal", prefix: "GJ" },
      { code: "SJ", name: "Sales Journal", prefix: "SJ" },
      { code: "PJ", name: "Purchase Journal", prefix: "PJ" },
      { code: "CR", name: "Cash / Payment Receipt", prefix: "CR" },
      { code: "CP", name: "Payment Voucher", prefix: "CP" },
      { code: "DEP", name: "Bank Deposit Voucher", prefix: "DEP" },
      { code: "REC", name: "Bank Reconciliation", prefix: "REC" },
    ];
    for (const jt of journalTypes) {
      await JournalType.findOneAndUpdate(
        { code: jt.code },
        { $setOnInsert: jt },
        { upsert: true, new: true },
      );
    }

    res.json({ message: "Default COA & Journal Types seeded." });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Master Data CRUD helpers
const attachCrud = (path, Model) => {
  router.get(path, async (req, res) => {
    try {
      const rows = await Model.find().sort({ createdAt: -1 }).lean();
      res.json(rows);
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });
  router.post(path, async (req, res) => {
    try {
      const row = await Model.create(req.body);
      await writeAuditLog({
        module: "ACCOUNTS",
        action: "CREATE",
        entityType: Model.modelName,
        entityId: row._id,
        refNo: row.code || row.accountNo || row.name || "",
        actor: req.body.createdBy || "ADMIN",
        summary: `Created ${Model.modelName}`,
        after: row,
      });
      res.status(201).json(row);
    } catch (err) {
      res.status(400).json({ message: err.message });
    }
  });
};

attachCrud("/coa", ChartOfAccount);
attachCrud("/header-accounts", HeaderAccount);
attachCrud("/classes", ClassDescription);
attachCrud("/journal-types", JournalType);
attachCrud("/analysis-codes", AnalysisCode);
attachCrud("/banks", BankDetail);

// Fresh Supplier & Customer lists for Accounts
router.get("/parties/suppliers", async (req, res) => {
  try {
    const rows = await Supplier.find().sort({ name: 1 }).lean();
    res.json(rows || []);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/parties/customers", async (req, res) => {
  try {
    const rows = await Customer.find().sort({ createdAt: -1 }).lean();
    res.json(rows || []);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Open Payable GRNs for Supplier Payment Vouchers
router.get("/payables/open-grns", async (req, res) => {
  try {
    const { supplierId } = req.query;
    const query = { status: "Completed" };
    if (supplierId && mongoose.Types.ObjectId.isValid(supplierId)) {
      query.supplier = new mongoose.Types.ObjectId(supplierId);
    }

    const grns = await GRN.find(query)
      .populate("supplier", "supplierCode name companyName supplierName")
      .populate("grnType", "code typeCode sourceType typeName")
      .sort({ grnDate: -1 })
      .lean();

    const vouchers = await PaymentVoucher.find({
      status: { $ne: "CANCELLED" },
      refDocNo: { $ne: "" },
    }).lean();

    const paidByGrnNo = new Map();
    for (const v of vouchers) {
      paidByGrnNo.set(
        v.refDocNo,
        (paidByGrnNo.get(v.refDocNo) || 0) + Number(v.totalAmount || 0),
      );
    }

    const openPayables = grns
      .filter((g) => {
        const code = String(g.grnType?.code || g.grnType?.typeCode || "").toUpperCase();
        const src = String(g.grnType?.sourceType || "").toLowerCase();
        const isReturn = code.startsWith("RET-") || src.includes("return");
        return !isReturn && Number(g.grandTotal || 0) > 0;
      })
      .map((g) => {
        const grandTotal = Number(g.grandTotal || 0);
        const paidAmount = Number((paidByGrnNo.get(g.grnNo) || 0).toFixed(2));
        const balanceDue = Math.max(0, Number((grandTotal - paidAmount).toFixed(2)));
        return {
          _id: g._id,
          grnNo: g.grnNo,
          grnDate: g.grnDate,
          invoiceNo: g.invoiceNo,
          supplierId: g.supplier?._id || g.supplier,
          supplierName:
            g.supplier?.companyName ||
            g.supplier?.name ||
            g.supplier?.supplierName ||
            "Supplier",
          grandTotal,
          paidAmount,
          balanceDue,
        };
      })
      .filter((g) => g.balanceDue > 0.01);

    res.json(openPayables);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Open customer credit invoices
router.get("/receivables/open-invoices", async (req, res) => {
  try {
    const rows = await SalesInvoice.find({
      status: "Completed",
      paymentStatus: { $nin: ["PAID", "CLOSED"] },
    })
      .sort({ invoiceDate: 1 })
      .lean();

    const openRows = (rows || []).filter((inv) => {
      const net =
        Number(inv.grandTotal || 0) - Number(inv.returnedAmount || 0);
      const paid = Number(inv.paidAmount || 0);
      const due =
        inv.balanceDue !== undefined && inv.balanceDue !== null
          ? Number(inv.balanceDue)
          : Math.max(0, net - paid);
      return due > 0.01;
    });

    res.json(openRows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Payment Receipt (Header-first -> Full-page Invoice Allocation)
router.get("/receipts", async (req, res) => {
  const rows = await PaymentReceipt.find().sort({ createdAt: -1 }).lean();
  res.json(rows);
});

router.post("/receipts", async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let createdReceipt;
    await session.withTransaction(async () => {
      const {
        receiptDate,
        customerName,
        method = "CASH",
        chequeNo = "",
        referenceNo = "",
        bankAccount = null,
        creditAccount = null,
        allocations = [],
        totalAmount: requestedTotal = 0,
        remarks = "",
        createdBy = "ADMIN",
      } = req.body;

      const validAllocs = (allocations || []).filter(
        (a) => a.invoiceId && Number(a.amount) > 0,
      );

      const totalAmount =
        validAllocs.length > 0
          ? Number(
              validAllocs.reduce((s, a) => s + Number(a.amount), 0).toFixed(2),
            )
          : Number(Number(requestedTotal || 0).toFixed(2));

      if (totalAmount <= 0) {
        throw new Error("Receipt amount must be greater than 0.");
      }

      const receiptNo = await nextSeqNo(PaymentReceipt, "receiptNo", "CR");

      const creditAcc =
        creditAccount && mongoose.Types.ObjectId.isValid(creditAccount)
          ? (await ChartOfAccount.findById(creditAccount).lean()) ||
            (await getControlAccount("AR"))
          : await getControlAccount("AR");

      let debitAcc =
        method === "BANK_TRANSFER" && bankAccount
          ? await ChartOfAccount.findById(
              (await BankDetail.findById(bankAccount).lean())?.coaAccount,
            ).lean()
          : await getControlAccount("UNDEPOSITED_FUNDS");
      if (!debitAcc) debitAcc = await getControlAccount("UNDEPOSITED_FUNDS");

      const receipt = await PaymentReceipt.create(
        [
          {
            receiptNo,
            receiptDate: receiptDate || new Date().toISOString().split("T")[0],
            customerName: customerName || "Direct Source",
            method,
            chequeNo,
            referenceNo,
            bankAccount: bankAccount || null,
            allocations: validAllocs,
            totalAmount,
            depositStatus:
              method === "BANK_TRANSFER" ? "DIRECT_BANK" : "PENDING_DEPOSIT",
            remarks,
            createdBy,
          },
        ],
        { session },
      );
      createdReceipt = receipt[0];

      for (const al of validAllocs) {
        const inv = await SalesInvoice.findById(al.invoiceId).session(session);
        if (!inv) continue;
        const paid = Number((Number(inv.paidAmount || 0) + Number(al.amount)).toFixed(2));
        const netTotal = Number(
          (Number(inv.grandTotal || 0) - Number(inv.returnedAmount || 0)).toFixed(2),
        );
        const bal = Math.max(0, Number((netTotal - paid).toFixed(2)));
        inv.paidAmount = paid;
        inv.balanceDue = bal;
        inv.paymentStatus = bal <= 0.01 ? "PAID" : "PARTIAL";
        await inv.save({ session });
      }

      const je = await postJournal({
        journalType: "CR",
        postingDate: createdReceipt.receiptDate,
        sourceType: "PAYMENT_RECEIPT",
        sourceId: createdReceipt._id,
        sourceRefNo: receiptNo,
        eventKey: `PAYMENT_RECEIPT:${createdReceipt._id}:POST`,
        narration: `Receipt ${receiptNo} from ${createdReceipt.customerName}`,
        createdBy,
        lines: [
          {
            account: debitAcc._id,
            accountCode: debitAcc.code,
            accountName: debitAcc.name,
            debit: totalAmount,
            credit: 0,
            partyName: createdReceipt.customerName,
            description: `Receipt ${receiptNo} (${method})`,
          },
          {
            account: creditAcc._id,
            accountCode: creditAcc.code,
            accountName: creditAcc.name,
            debit: 0,
            credit: totalAmount,
            partyName: createdReceipt.customerName,
            description: `Credit settlement ${receiptNo}`,
          },
        ],
      });

      createdReceipt.journalEntry = je._id;
      await createdReceipt.save({ session });
    });

    res.status(201).json(createdReceipt);
  } catch (err) {
    res.status(400).json({ message: err.message });
  } finally {
    session.endSession();
  }
});

// Deposit Voucher (Undeposited Funds -> Bank)
router.get("/deposits", async (req, res) => {
  const rows = await DepositVoucher.find()
    .populate("bankAccount")
    .sort({ createdAt: -1 })
    .lean();
  res.json(rows);
});

router.post("/deposits", async (req, res) => {
  try {
    const {
      depositDate,
      slipNo = "",
      bankAccount,
      receiptIds = [],
      createdBy = "ADMIN",
    } = req.body;

    const bank = await BankDetail.findById(bankAccount).lean();
    if (!bank || !bank.coaAccount) {
      return res.status(400).json({ message: "Valid Bank Account with COA link required." });
    }

    const receipts = await PaymentReceipt.find({
      _id: { $in: receiptIds },
      depositStatus: "PENDING_DEPOSIT",
    });
    if (receipts.length === 0) {
      return res.status(400).json({ message: "No pending receipts selected." });
    }

    const totalAmount = Number(
      receipts.reduce((s, r) => s + Number(r.totalAmount || 0), 0).toFixed(2),
    );
    const depositNo = await nextSeqNo(DepositVoucher, "depositNo", "DEP");
    const undepAcc = await getControlAccount("UNDEPOSITED_FUNDS");
    const bankCoa = await ChartOfAccount.findById(bank.coaAccount).lean();

    const dep = await DepositVoucher.create({
      depositNo,
      depositDate: depositDate || new Date().toISOString().split("T")[0],
      slipNo,
      bankAccount: bank._id,
      receiptIds: receipts.map((r) => r._id),
      totalAmount,
      createdBy,
    });

    const je = await postJournal({
      journalType: "DEP",
      postingDate: dep.depositDate,
      sourceType: "DEPOSIT_VOUCHER",
      sourceId: dep._id,
      sourceRefNo: depositNo,
      eventKey: `DEPOSIT_VOUCHER:${dep._id}:POST`,
      narration: `Bank deposit ${depositNo} (Slip: ${slipNo || "N/A"})`,
      createdBy,
      lines: [
        {
          account: bankCoa._id,
          accountCode: bankCoa.code,
          accountName: bankCoa.name,
          debit: totalAmount,
          credit: 0,
          partyName: bank.bankName,
          description: `Deposit slip ${slipNo || depositNo}`,
        },
        {
          account: undepAcc._id,
          accountCode: undepAcc.code,
          accountName: undepAcc.name,
          debit: 0,
          credit: totalAmount,
          partyName: bank.bankName,
          description: `Clear undeposited funds ${depositNo}`,
        },
      ],
    });

    dep.journalEntry = je._id;
    await dep.save();

    await PaymentReceipt.updateMany(
      { _id: { $in: receipts.map((r) => r._id) } },
      { $set: { depositStatus: "DEPOSITED", depositVoucher: dep._id } },
    );

    res.status(201).json(dep);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Payment Voucher (Supplier / Expense)
router.get("/vouchers", async (req, res) => {
  const rows = await PaymentVoucher.find().sort({ createdAt: -1 }).lean();
  res.json(rows);
});

router.post("/vouchers", async (req, res) => {
  try {
    const {
      voucherDate,
      supplier = null,
      payeeName,
      method = "BANK_TRANSFER",
      chequeNo = "",
      bankAccount = null,
      expenseOrApAccount,
      refDocNo = "",
      totalAmount,
      remarks = "",
      createdBy = "ADMIN",
    } = req.body;

    const amt = Number(totalAmount || 0);
    if (amt <= 0) return res.status(400).json({ message: "Amount must be > 0." });

    const drAcc = await ChartOfAccount.findById(expenseOrApAccount).lean();
    if (!drAcc) return res.status(400).json({ message: "Debit account not found." });

    let crAcc;
    if (method === "CASH") {
      crAcc = await getControlAccount("CASH");
    } else {
      const bank = bankAccount ? await BankDetail.findById(bankAccount).lean() : null;
      crAcc = bank?.coaAccount
        ? await ChartOfAccount.findById(bank.coaAccount).lean()
        : await getControlAccount("BANK");
    }

    const voucherNo = await nextSeqNo(PaymentVoucher, "voucherNo", "CP");
    const pv = await PaymentVoucher.create({
      voucherNo,
      voucherDate: voucherDate || new Date().toISOString().split("T")[0],
      supplier,
      payeeName,
      method,
      chequeNo,
      bankAccount,
      expenseOrApAccount: drAcc._id,
      refDocNo,
      totalAmount: amt,
      remarks,
      createdBy,
    });

    const je = await postJournal({
      journalType: "CP",
      postingDate: pv.voucherDate,
      sourceType: "PAYMENT_VOUCHER",
      sourceId: pv._id,
      sourceRefNo: voucherNo,
      eventKey: `PAYMENT_VOUCHER:${pv._id}:POST`,
      narration: `Payment voucher ${voucherNo} to ${payeeName}`,
      createdBy,
      lines: [
        { account: drAcc._id, accountCode: drAcc.code, accountName: drAcc.name, debit: amt, credit: 0, partyName: payeeName },
        { account: crAcc._id, accountCode: crAcc.code, accountName: crAcc.name, debit: 0, credit: amt, partyName: payeeName },
      ],
    });

    pv.journalEntry = je._id;
    await pv.save();
    res.status(201).json(pv);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Manual Journal Entries
router.get("/journals", async (req, res) => {
  const rows = await JournalEntry.find().sort({ createdAt: -1 }).limit(300).lean();
  res.json(rows);
});

router.post("/journals/manual", async (req, res) => {
  try {
    const { postingDate, journalType = "GJ", narration = "", lines = [], createdBy = "ADMIN" } = req.body;
    const entry = await postJournal({
      journalType,
      postingDate,
      sourceType: "MANUAL",
      sourceRefNo: "MANUAL",
      narration,
      lines,
      isAutoPosted: false,
      createdBy,
    });
    res.status(201).json(entry);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Bank Reconciliation Upload, Auto-Match & Finalize
router.get("/reconciliation", async (req, res) => {
  const rows = await BankStatementBatch.find().populate("bankAccount").sort({ createdAt: -1 }).lean();
  res.json(rows);
});

router.post("/reconciliation/upload", async (req, res) => {
  try {
    const {
      bankAccount,
      periodFrom,
      periodTo,
      statementOpeningBalance = 0,
      statementClosingBalance,
      lines = [],
      createdBy = "ADMIN",
    } = req.body;

    const bank = await BankDetail.findById(bankAccount).lean();
    if (!bank) return res.status(400).json({ message: "Bank account not found." });

    const journals = await JournalEntry.find({ status: "POSTED" }).lean();
    const matchedLines = (lines || []).map((l) => {
      const amt = Number(l.credit || 0) > 0 ? Number(l.credit) : Number(l.debit || 0);
      const ref = String(l.reference || "").trim().toLowerCase();
      const hit = ref
        ? journals.find(
            (j) =>
              String(j.sourceRefNo || "").toLowerCase().includes(ref) &&
              Math.abs(Number(j.totalDebit || 0) - amt) < 0.05,
          )
        : null;
      return {
        date: l.date || periodFrom,
        description: l.description || "",
        reference: l.reference || "",
        debit: Number(l.debit || 0),
        credit: Number(l.credit || 0),
        matchedJournalId: hit?._id || null,
        matchStatus: hit ? "MATCHED" : "UNMATCHED",
      };
    });

    const batchNo = await nextSeqNo(BankStatementBatch, "batchNo", "REC");
    const bookBalance = Number(bank.openingBalance || 0);
    const variance = Number(
      (Number(statementClosingBalance || 0) - bookBalance).toFixed(2),
    );

    const batch = await BankStatementBatch.create({
      batchNo,
      bankAccount: bank._id,
      periodFrom,
      periodTo,
      statementOpeningBalance: Number(statementOpeningBalance || 0),
      statementClosingBalance: Number(statementClosingBalance || 0),
      bookBalance,
      variance,
      lines: matchedLines,
      createdBy,
    });

    await writeAuditLog({
      module: "BANK_RECON",
      action: "CREATE",
      entityType: "BankStatementBatch",
      entityId: batch._id,
      refNo: batchNo,
      actor: createdBy,
      summary: `Uploaded bank statement ${batchNo} (${matchedLines.length} lines)`,
    });

    res.status(201).json(batch);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

router.put("/reconciliation/:id/finalize", async (req, res) => {
  try {
    const batch = await BankStatementBatch.findById(req.params.id);
    if (!batch) return res.status(404).json({ message: "Batch not found." });

    batch.status = "RECONCILED";
    batch.reconciledBy = req.body.reconciledBy || "ADMIN";
    batch.reconciledAt = new Date();
    await batch.save();

    await writeAuditLog({
      module: "BANK_RECON",
      action: "RECONCILE",
      entityType: "BankStatementBatch",
      entityId: batch._id,
      refNo: batch.batchNo,
      actor: batch.reconciledBy,
      summary: `Finalized bank reconciliation ${batch.batchNo}`,
    });

    res.json(batch);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Reports: General Ledger & Trial Balance
router.get("/reports/gl", async (req, res) => {
  const { accountId } = req.query;
  const entries = await JournalEntry.find({ status: "POSTED" })
    .sort({ postingDate: 1, createdAt: 1 })
    .lean();

  const rows = [];
  let running = 0;
  for (const je of entries) {
    for (const line of je.lines || []) {
      if (accountId && String(line.account) !== String(accountId)) continue;
      const delta = Number(line.debit || 0) - Number(line.credit || 0);
      running = Number((running + delta).toFixed(2));
      rows.push({
        postingDate: je.postingDate,
        journalNo: je.journalNo,
        sourceType: je.sourceType,
        sourceRefNo: je.sourceRefNo,
        accountCode: line.accountCode,
        accountName: line.accountName,
        description: line.description || je.narration,
        debit: Number(line.debit || 0),
        credit: Number(line.credit || 0),
        runningBalance: running,
      });
    }
  }
  res.json(rows);
});

router.get("/reports/trial-balance", async (req, res) => {
  const accounts = await ChartOfAccount.find({ isActive: true }).sort({ code: 1 }).lean();
  const entries = await JournalEntry.find({ status: "POSTED" }).lean();

  const map = new Map();
  for (const a of accounts) {
    map.set(String(a._id), {
      accountId: a._id,
      code: a.code,
      name: a.name,
      type: a.type,
      debit: 0,
      credit: 0,
    });
  }

  for (const je of entries) {
    for (const l of je.lines || []) {
      const row = map.get(String(l.account));
      if (!row) continue;
      row.debit += Number(l.debit || 0);
      row.credit += Number(l.credit || 0);
    }
  }

  const list = [...map.values()];
  const totalDebit = Number(list.reduce((s, r) => s + r.debit, 0).toFixed(2));
  const totalCredit = Number(list.reduce((s, r) => s + r.credit, 0).toFixed(2));
  res.json({ rows: list, totalDebit, totalCredit, balanced: Math.abs(totalDebit - totalCredit) < 0.01 });
});

router.get("/audit-logs", async (req, res) => {
  const rows = await AuditLog.find().sort({ createdAt: -1 }).limit(300).lean();
  res.json(rows);
});

router.put("/receipts/:id/allocate", async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let updatedReceipt;
    await session.withTransaction(async () => {
      const receipt = await PaymentReceipt.findById(req.params.id).session(session);
      if (!receipt) throw new Error("Payment receipt not found.");

      if (receipt.status === "CONFIRMED" || (receipt.allocations || []).length > 0) {
        throw new Error("Receipt allocation is already confirmed and locked.");
      }

      const receiptAmount = Number(Number(receipt.totalAmount || 0).toFixed(2));
      const nextAllocs = (req.body.allocations || []).filter(
        (a) => a.invoiceId && Number(a.amount || 0) > 0,
      );

      if (nextAllocs.length === 0) {
        throw new Error("At least one invoice allocation is required.");
      }

      let allocSum = 0;
      for (const al of nextAllocs) {
        const inv = await SalesInvoice.findById(al.invoiceId).session(session);
        if (!inv) throw new Error(`Invoice not found: ${al.invoiceNo || al.invoiceId}`);

        const netTotal = Number(
          (Number(inv.grandTotal || 0) - Number(inv.returnedAmount || 0)).toFixed(2),
        );
        const currentPaid = Number(inv.paidAmount || 0);
        const due =
          inv.balanceDue !== undefined && inv.balanceDue !== null
            ? Number(inv.balanceDue)
            : Math.max(0, Number((netTotal - currentPaid).toFixed(2)));

        const amt = Number(Number(al.amount || 0).toFixed(2));
        if (amt - due > 0.01) {
          throw new Error(
            `Allocated amount (${amt}) exceeds Due Amount (${due}) for ${inv.invoiceNo}.`,
          );
        }

        allocSum = Number((allocSum + amt).toFixed(2));

        const paid = Number((currentPaid + amt).toFixed(2));
        const bal = Math.max(0, Number((netTotal - paid).toFixed(2)));
        inv.paidAmount = paid;
        inv.balanceDue = bal;
        inv.paymentStatus = bal <= 0.01 ? "PAID" : "PARTIAL";
        await inv.save({ session });
      }

      if (Math.abs(allocSum - receiptAmount) > 0.01) {
        throw new Error(
          `Allocated total (${allocSum}) must match Receipt Amount (${receiptAmount}).`,
        );
      }

      receipt.allocations = nextAllocs;
      receipt.status = "CONFIRMED";
      receipt.confirmedBy = req.body.updatedBy || "ADMIN";
      receipt.confirmedAt = new Date();
      updatedReceipt = await receipt.save({ session });
    });

    res.json(updatedReceipt);
  } catch (err) {
    res.status(400).json({ message: err.message });
  } finally {
    session.endSession();
  }
});

module.exports = router;