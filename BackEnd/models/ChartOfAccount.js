const mongoose = require("mongoose");

const chartOfAccountSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true }, // e.g. 1100, 1200, 4000
    name: { type: String, required: true },
    headerAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "HeaderAccount",
      default: null,
    },
    classDescription: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ClassDescription",
      default: null,
    },
    type: {
      type: String,
      enum: ["ASSET", "LIABILITY", "EQUITY", "REVENUE", "COGS", "EXPENSE"],
      required: true,
    },
    normalBalance: {
      type: String,
      enum: ["DEBIT", "CREDIT"],
      required: true,
    },
    isControlAccount: { type: Boolean, default: false },
    controlKey: { type: String, default: "" }, // AR, AP, INVENTORY, GRN_CLEARING, UNDEPOSITED_FUNDS, SALES, SALES_RETURN
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

module.exports = mongoose.model("ChartOfAccount", chartOfAccountSchema);