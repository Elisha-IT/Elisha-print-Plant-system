const mongoose = require('mongoose');

const purchaseOrderSchema = new mongoose.Schema({
  productionOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductionOrder', required: true },
  supplierName: { type: String, default: 'General Supplier' },
  orderDate: { type: Date, default: Date.now },
  expectedDeliveryDate: { type: Date },
  status: {
  type: String,
  enum: ['Draft', 'Pending', 'Ordered', 'Completed', 'Cancelled'],
  default: 'Draft',
},
  items: [
    {
      material: { type: mongoose.Schema.Types.ObjectId, ref: 'FinishedGood' },
      materialName: { type: String },
      itemCode: { type: String },
      colorName: { type: String },
      uom: { type: String },
      orderedQty: { type: Number, required: true },
      unitPrice: { type: Number, default: 0 }
    }
  ],
  totalAmount: { type: Number, default: 0 },
  remarks: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);