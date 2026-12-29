const mongoose = require('mongoose');

const CostingItemSchema = new mongoose.Schema({
  material: { type: mongoose.Schema.Types.ObjectId, ref: 'Material', required: true },
  color: { type: mongoose.Schema.Types.ObjectId, ref: 'Color', default: null },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
  uom: { type: String, default: 'Pcs' },
  consumption: { type: Number, default: 0 },
  wastagePercentage: { type: Number, default: 0 },
  unitCost: { type: Number, default: 0 },
  totalCost: { type: Number, default: 0 },
  totalWithWastage: { type: Number, default: 0 },
});

const CostingSchema = new mongoose.Schema(
  {
    costingDate: { type: String, required: true },
    salesOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesOrder', required: true },
    workflowTemplate: { type: mongoose.Schema.Types.ObjectId, ref: 'Workflow', required: true },
    items: [CostingItemSchema],
    totalMaterialCost: { type: Number, default: 0 },
    cmCost: { type: Number, default: 0 },
    overheadCost: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },

    currentApprovalLevel: { type: Number, default: 1 },
    status: {
      type: String,
      enum: ['Draft', 'Pending Approval', 'Completed', 'Rejected'],
      default: 'Draft',
    },
    createdBy: { type: String, required: true },
    approvedBy: { type: String, default: null },
    approvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Costing', CostingSchema);