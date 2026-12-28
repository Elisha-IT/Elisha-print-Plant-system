const mongoose = require("mongoose");

const headerAccountSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    accountType: {
      type: String,
      enum: ["ASSET", "LIABILITY", "EQUITY", "REVENUE", "COGS", "EXPENSE"],
      required: true,
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

const classDescriptionSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    description: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

const journalTypeSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true }, // GJ, SJ, PJ, CR, CP, DEP, REC
    name: { type: String, required: true },
    prefix: { type: String, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

const analysisCodeSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true }, // e.g., SITE-VEY, DEPT-PRINT
    name: { type: String, required: true },
    category: {
      type: String,
      enum: ["SITE", "DEPARTMENT", "COST_CENTER", "PROJECT"],
      default: "DEPARTMENT",
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

const bankDetailSchema = new mongoose.Schema(
  {
    bankName: { type: String, required: true },
    branch: { type: String, default: "" },
    accountName: { type: String, required: true },
    accountNo: { type: String, required: true, unique: true },
    currency: { type: String, default: "LKR" },
    coaAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChartOfAccount",
      default: null,
    },
    openingBalance: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

module.exports = {
  HeaderAccount: mongoose.model("HeaderAccount", headerAccountSchema),
  ClassDescription: mongoose.model("ClassDescription", classDescriptionSchema),
  JournalType: mongoose.model("JournalType", journalTypeSchema),
  AnalysisCode: mongoose.model("AnalysisCode", analysisCodeSchema),
  BankDetail: mongoose.model("BankDetail", bankDetailSchema),
};