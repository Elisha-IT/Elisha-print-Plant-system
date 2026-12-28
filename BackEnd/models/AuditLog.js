const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    module: { type: String, required: true }, // ACCOUNTS, SALES_INVOICE, GRN, BANK_RECON
    action: { type: String, required: true }, // CREATE, UPDATE, POST, REVERSE, RECONCILE
    entityType: { type: String, required: true },
    entityId: { type: String, default: "" },
    refNo: { type: String, default: "" },
    actor: { type: String, default: "ADMIN" },
    summary: { type: String, default: "" },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);

module.exports = mongoose.model("AuditLog", auditLogSchema);