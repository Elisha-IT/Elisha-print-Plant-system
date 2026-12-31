const mongoose = require('mongoose');

const QcBreakdownSchema = new mongoose.Schema(
  {
    printDamageB: { type: Number, default: 0, min: 0 },
    printDamageC: { type: Number, default: 0, min: 0 },
    fabricDamage: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const PrintDailyOutputSchema = new mongoose.Schema(
  {
    plan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PrintDailyPlan',
      required: true,
    },
    outputDate: {
      type: String,
      required: true,
    }, // YYYY-MM-DD
    productionGroup: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProductionGroup',
      required: true,
    },
    salesOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalesOrder',
      required: true,
    },
    // Stage 1: Floor output (primary)
    outputQty: {
      type: Number,
      required: true,
      min: 0,
    },
    // Backward compatibility mirrors
    goodQty: {
      type: Number,
      default: 0,
      min: 0,
    },
    rejectQty: {
      type: Number,
      default: 0,
      min: 0,
    },
    reprintQty: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Stage 2: QC & Damage breakdown
    qcStatus: {
      type: String,
      enum: ['PENDING_QC', 'PARTIAL_QC', 'QC_DONE'],
      default: 'PENDING_QC',
    },
    qcPassQty: {
      type: Number,
      default: 0,
      min: 0,
    },
    qcBreakdown: {
      type: QcBreakdownSchema,
      default: () => ({}),
    },
    qcCheckedBy: {
      type: String,
      trim: true,
      default: '',
    },
    qcCheckedAt: {
      type: Date,
      default: null,
    },
    qcRemarks: {
      type: String,
      trim: true,
      default: '',
    },
    // Stage 3: Reconciliation
    reconciliationStatus: {
      type: String,
      enum: ['UNRECONCILED', 'BALANCED', 'SHORTAGE', 'OVERAGE', 'OVERRIDE_APPROVED'],
      default: 'UNRECONCILED',
    },
    varianceQty: {
      type: Number,
      default: 0,
    },
    reconciliationOverrideReason: {
      type: String,
      trim: true,
      default: '',
    },
    recordedBy: {
      type: String,
      trim: true,
      default: 'System',
    },
    remarks: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PrintDailyOutput', PrintDailyOutputSchema);