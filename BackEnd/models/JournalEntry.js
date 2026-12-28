const mongoose = require("mongoose");

const journalLineSchema = new mongoose.Schema(
  {
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChartOfAccount",
      required: true,
    },
    accountCode: { type: String, default: "" },
    accountName: { type: String, default: "" },
    description: { type: String, default: "" },
    debit: { type: Number, default: 0 },
    credit: { type: Number, default: 0 },
    analysisCode: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AnalysisCode",
      default: null,
    },
    partyName: { type: String, default: "" },
    reconciled: { type: Boolean, default: false },
    reconciledBatchId: { type: String, default: null },
  },
  { _id: true },
);

const journalEntrySchema = new mongoose.Schema(
  {
    journalNo: { type: String, required: true, unique: true },
    journalType: { type: String, default: "GJ" }, // GJ, SJ, PJ, CR, CP, DEP, REC
    postingDate: { type: String, required: true },
    sourceType: { type: String, default: "MANUAL" }, // SALES_INVOICE, GRN, PAYMENT_RECEIPT, DEPOSIT_VOUCHER, PAYMENT_VOUCHER, MANUAL
    sourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    sourceRefNo: { type: String, default: "" },
    eventKey: { type: String, unique: true, sparse: true }, // Idempotency key: e.g. SALES_INVOICE:<id>:COMPLETE
    narration: { type: String, default: "" },
    lines: [journalLineSchema],
    totalDebit: { type: Number, required: true },
    totalCredit: { type: Number, required: true },
    status: {
      type: String,
      enum: ["DRAFT", "POSTED", "REVERSED"],
      default: "POSTED",
    },
    isAutoPosted: { type: Boolean, default: false },
    createdBy: { type: String, default: "ADMIN" },
  },
  { timestamps: true },
);

module.exports = mongoose.model("JournalEntry", journalEntrySchema);