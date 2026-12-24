const mongoose = require("mongoose");

const transactionTypeSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    typeName: {
      type: String,
      required: true,
      trim: true,
    },
    description: { type: String, trim: true },

    sourceType: {
      type: String,
      enum: [
        "with_po",
        "with_issuing",
        "with_invoice",
        "with_grn",
        "open_balance",
        "with_print_output",
      ],
      required: true,
      default: "with_po",
    },

    requiresPO: { type: Boolean, default: false },
    requiresSupplier: { type: Boolean, default: true },
    requiresIssuing: { type: Boolean, default: false },
    requiresInvoice: { type: Boolean, default: false },
    requiresGRN: { type: Boolean, default: false },
    requiresPrintOutput: { type: Boolean, default: false },
    requiresQC: { type: Boolean, default: false },
    allowsPartialReceipt: { type: Boolean, default: true },

    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

module.exports = mongoose.model("TransactionType", transactionTypeSchema);