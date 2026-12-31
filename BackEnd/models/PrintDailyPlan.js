const mongoose = require('mongoose');

const PrintDailyPlanSchema = new mongoose.Schema(
  {
    planDate: {
      type: String,
      required: true,
    },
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
    productionOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProductionOrder',
      default: null,
    },
    salesOrderLineId: {
      type: String,
      trim: true,
      default: '',
    },
    styleRef: {
      type: String,
      trim: true,
    },
    plannedQty: {
      type: Number,
      required: true,
      min: 1,
    },
    shift: {
      type: String,
      enum: ['Day', 'Night'],
      default: 'Day',
    },
    material: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FinishedGood',
      default: null,
    },
    color: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Color',
      default: null,
    },
    size: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['Planned', 'In-Progress', 'Completed'],
      default: 'Planned',
    },
    qcStatus: {
      type: String,
      enum: ['Pending QC', 'QC Done'],
      default: 'Pending QC',
    },
    grnStatus: {
      type: String,
      enum: ['None', 'Pending', 'Posted'],
      default: 'None',
    },
    carriedFromPlan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PrintDailyPlan',
      default: null,
    },
    remarks: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PrintDailyPlan', PrintDailyPlanSchema);