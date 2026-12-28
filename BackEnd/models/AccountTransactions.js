const mongoose = require("mongoose");

const allocationSchema = new mongoose.Schema(
  {
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesInvoice",
      required: true,
    },
    invoiceNo: { type: String, default: "" },
    amount: { type: Number, required: true },
  },
  { _id: false },
);

const paymentReceiptSchema = new mongoose.Schema(
  {
    receiptNo: { type: String, required: true, unique: true },
    receiptDate: { type: String, required: true },
    customerName: { type: String, required: true },
    method: {
      type: String,
      enum: ["CASH", "CHEQUE", "BANK_TRANSFER"],
      default: "CASH",
    },
    chequeNo: { type: String, default: "" },
    referenceNo: { type: String, default: "" },
    bankAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BankDetail",
      default: null,
    },
    allocations: [allocationSchema],
    totalAmount: { type: Number, required: true },
    depositStatus: {
      type: String,
      enum: ["PENDING_DEPOSIT", "DEPOSITED", "DIRECT_BANK"],
      default: "PENDING_DEPOSIT",
    },
    depositVoucher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "DepositVoucher",
      default: null,
    },
    journalEntry: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    status: {
      type: String,
      enum: ["DRAFT", "CONFIRMED", "CANCELLED"],
      default: "DRAFT",
    },
    remarks: { type: String, default: "" },
    createdBy: { type: String, default: "ADMIN" },
  },
  { timestamps: true },
);

const depositVoucherSchema = new mongoose.Schema(
  {
    depositNo: { type: String, required: true, unique: true },
    depositDate: { type: String, required: true },
    slipNo: { type: String, default: "" },
    bankAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BankDetail",
      required: true,
    },
    receiptIds: [
      { type: mongoose.Schema.Types.ObjectId, ref: "PaymentReceipt" },
    ],
    totalAmount: { type: Number, required: true },
    journalEntry: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    status: {
      type: String,
      enum: ["DRAFT", "POSTED", "RECONCILED"],
      default: "POSTED",
    },
    createdBy: { type: String, default: "ADMIN" },
  },
  { timestamps: true },
);

const paymentVoucherSchema = new mongoose.Schema(
  {
    voucherNo: { type: String, required: true, unique: true },
    voucherDate: { type: String, required: true },
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Supplier",
      default: null,
    },
    payeeName: { type: String, required: true },
    method: {
      type: String,
      enum: ["CASH", "CHEQUE", "BANK_TRANSFER"],
      default: "BANK_TRANSFER",
    },
    chequeNo: { type: String, default: "" },
    bankAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BankDetail",
      default: null,
    },
    expenseOrApAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChartOfAccount",
      required: true,
    },
    refDocNo: { type: String, default: "" }, // GRN / PO ref
    totalAmount: { type: Number, required: true },
    journalEntry: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    status: {
      type: String,
      enum: ["DRAFT", "POSTED", "CANCELLED"],
      default: "POSTED",
    },
    remarks: { type: String, default: "" },
    createdBy: { type: String, default: "ADMIN" },
  },
  { timestamps: true },
);

const statementLineSchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    description: { type: String, default: "" },
    reference: { type: String, default: "" },
    debit: { type: Number, default: 0 }, // Bank withdrawal
    credit: { type: Number, default: 0 }, // Bank deposit
    matchedJournalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    matchStatus: {
      type: String,
      enum: ["UNMATCHED", "MATCHED", "ADJUSTED"],
      default: "UNMATCHED",
    },
  },
  { _id: true },
);

const bankStatementBatchSchema = new mongoose.Schema(
  {
    batchNo: { type: String, required: true, unique: true },
    bankAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BankDetail",
      required: true,
    },
    periodFrom: { type: String, required: true },
    periodTo: { type: String, required: true },
    statementOpeningBalance: { type: Number, default: 0 },
    statementClosingBalance: { type: Number, required: true },
    bookBalance: { type: Number, default: 0 },
    variance: { type: Number, default: 0 },
    lines: [statementLineSchema],
    status: {
      type: String,
      enum: ["OPEN", "RECONCILED"],
      default: "OPEN",
    },
    reconciledBy: { type: String, default: "" },
    reconciledAt: { type: Date, default: null },
    createdBy: { type: String, default: "ADMIN" },
  },
  { timestamps: true },
);

module.exports = {
  PaymentReceipt: mongoose.model("PaymentReceipt", paymentReceiptSchema),
  DepositVoucher: mongoose.model("DepositVoucher", depositVoucherSchema),
  PaymentVoucher: mongoose.model("PaymentVoucher", paymentVoucherSchema),
  BankStatementBatch: mongoose.model(
    "BankStatementBatch",
    bankStatementBatchSchema,
  ),
};