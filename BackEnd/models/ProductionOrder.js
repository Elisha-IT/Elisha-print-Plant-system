const mongoose = require('mongoose');

const ProductionOrderSchema = new mongoose.Schema({
  productionOrderNo: {
    type: String,
    required: true,
    unique: true,
    default: () => 'PO-' + Math.floor(100000 + Math.random() * 900000)
  },
  // 🌟 අලුතින් එකතු කළ අවශ්‍යතා (New Requirements)
  targetDate: {
    type: Date,
    required: true
  },
  workflow: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Workflow',
    required: true
  },
  salesOrder: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SalesOrder',
    required: true
  },
  costing: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Costing',
    required: true
  },
  status: {
    type: String,
    enum: ['Draft', 'Planned', 'In-Production', 'Completed', 'Cancelled'],
    default: 'Draft'
  },
  // 🌟 මුළු ඕඩර් එකේම size සහ qty එක (BOM කැල්කියුලේෂන් එකට අනිවාර්යයි)
  garmentQuantities: [{
    size: { type: String, required: true },
    orderQty: { type: Number, required: true }
  }],
  // 🌟 BOM Matrix එක (Final result)
  bomItems: [{
    material: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Material',
      required: true
    },
    color: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Color'
    },
    size: {
      type: String,
      default: 'M'
    },
    unitCost: { // Costing එකෙන් එන මිල
      type: Number,
      default: 0
    },
    requiredQty: {
      type: Number,
      required: true
    },
    availableStockQty: {
      type: Number,
      default: 0
    },
    shortageQty: {
      type: Number,
      default: 0
    },
    status: {
      type: String,
      enum: ['Pending', 'Partially_Issued', 'Fully_Issued'],
      default: 'Pending'
    }
  }],
  remarks: String
}, { timestamps: true });

module.exports = mongoose.model('ProductionOrder', ProductionOrderSchema);