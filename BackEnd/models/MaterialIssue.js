const mongoose = require('mongoose');

const MaterialIssueItemSchema = new mongoose.Schema({
  material: { type: mongoose.Schema.Types.ObjectId, ref: 'Material', required: true },
  color: { type: mongoose.Schema.Types.ObjectId, ref: 'Color', default: null },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', default: null },
  size: { type: String, default: 'M' },
  uom: { type: String, default: 'Pcs' },
  issuedQty: { type: Number, required: true },
  qty: { type: Number, default: 0 }, // backward compatibility
  value: { type: Number, default: 0 }
});

const MaterialIssueSchema = new mongoose.Schema({
  issueNo: { type: String, default: '' }, // e.g., GI-261224-0001 / SUP-RET-261224-0001
  salesOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesOrder', default: null },
  productionOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductionOrder', default: null },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', default: null },

  // Legacy single-item fields (kept optional so old records don't break)
  material: { type: mongoose.Schema.Types.ObjectId, ref: 'Material', default: null },
  color: { type: mongoose.Schema.Types.ObjectId, ref: 'Color', default: null },
  issuedQty: { type: Number, default: 0 },

  // Main multi-item array
  items: [MaterialIssueItemSchema],

  issueType: { type: String, enum: ['Auto', 'Manual'], default: 'Manual' },
  issueCategory: {
    type: String,
    enum: ['PRODUCTION', 'SUPPLIER_RETURN'],
    default: 'PRODUCTION'
  },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
  grnReference: { type: mongoose.Schema.Types.ObjectId, ref: 'GRN', default: null },
  reason: { type: String, default: '' },
  dateIssued: { type: Date, default: null },

  status: {
    type: String,
    enum: ['PENDING_ISSUE', 'ISSUED', 'DRAFT', 'FULLY_ISSUED'],
    default: 'PENDING_ISSUE'
  }
}, { timestamps: true });

module.exports = mongoose.model('MaterialIssue', MaterialIssueSchema);