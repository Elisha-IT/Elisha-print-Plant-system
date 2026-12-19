const mongoose = require('mongoose');

const MaterialIssueSchema = new mongoose.Schema({
  // පරණ fields ටික එහෙමම තියෙයි
  salesOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesOrder', required: true },
  material: { type: mongoose.Schema.Types.ObjectId, ref: 'Material', required: true },
  color: { type: mongoose.Schema.Types.ObjectId, ref: 'Color', required: true },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  issuedQty: { type: Number, required: true },
  status: { type: String, enum: ['PENDING_ISSUE', 'ISSUED', 'DRAFT'], default: 'DRAFT' }, // 🌟 Status වලට DRAFT එකතු කළා

  // 🌟 Manual Issuing සඳහා අලුතින් එකතු කළ fields:
  productionOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductionOrder' }, 
  issueType: { type: String, enum: ['Auto', 'Manual'], default: 'Auto' },
  items: [{ // Manual Issuing වලදී බහුවිධ අයිතම (BOM) එකට සේව් කරන්න
      material: { type: mongoose.Schema.Types.ObjectId, ref: 'Material' },
      qty: Number,
      value: Number
  }]
}, { timestamps: true });

module.exports = mongoose.model('MaterialIssue', MaterialIssueSchema);