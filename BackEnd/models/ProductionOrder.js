const mongoose = require('mongoose');

const ProductionOrderSchema = new mongoose.Schema(
  {
    productionOrderNo: {
      type: String,
      required: true,
      unique: true,
      default: () => 'PRO-' + Math.floor(100000 + Math.random() * 900000),
    },
    targetDate: {
      type: Date,
      required: true,
    },
    workflow: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workflow',
      required: true,
    },
    salesOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalesOrder',
      required: true,
    },
    costing: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Costing',
      required: true,
    },
    status: {
      type: String,
      enum: ['Draft', 'Planned', 'In-Production', 'Completed', 'Cancelled'],
      default: 'Draft',
    },
    // Size is optional for print-number / bulk orders without sizes
    garmentQuantities: [
      {
        size: { type: String, trim: true, default: '' },
        orderQty: { type: Number, required: true, default: 0 },
      },
    ],
    // BOM Matrix (Final result)
    bomItems: [
      {
        material: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Material',
          required: true,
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
        unitCost: {
          type: Number,
          default: 0,
        },
        requiredQty: {
          type: Number,
          required: true,
        },
        availableStockQty: {
          type: Number,
          default: 0,
        },
        shortageQty: {
          type: Number,
          default: 0,
        },
        status: {
          type: String,
          enum: ['Pending', 'Partially_Issued', 'Fully_Issued'],
          default: 'Pending',
        },
      },
    ],
    remarks: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ProductionOrder', ProductionOrderSchema);