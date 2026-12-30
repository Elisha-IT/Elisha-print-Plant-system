const mongoose = require('mongoose');

const GRNItemSchema = new mongoose.Schema({
    material: { type: mongoose.Schema.Types.ObjectId, ref: 'Material', required: true },
    color: { type: mongoose.Schema.Types.ObjectId, ref: 'Color', default: null },
    uom: { type: String, default: 'Pcs' },
    orderedQty: { type: Number, default: 0 },
    receivedQty: { type: Number, required: true },
    unitPrice: { type: Number, default: 0 },
    totalPrice: { type: Number, default: 0 },
    storeLocation: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', default: null }
});

const GRNSchema = new mongoose.Schema({
    grnNo: { type: String, required: true, unique: true },
    grnDate: { type: String, required: true },

    grnType: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'TransactionType',
        required: true
    },

    purchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null },
    materialIssuing: { type: mongoose.Schema.Types.ObjectId, ref: 'MaterialIssue', default: null },
    salesInvoice: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesInvoice', default: null },
    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },

    invoiceNo: { type: String, required: true },
    vehicleNo: { type: String },
    items: [GRNItemSchema],
    grandTotal: { type: Number, default: 0 },
    remarks: { type: String },

     workflowTemplate: { type: mongoose.Schema.Types.ObjectId, ref: 'Workflow',default:null },
     
     sourcePlanIds: [{ type: String }],

    status: {
        type: String,
        enum: ['Draft', 'Pending Approval', 'Completed'],
        default: 'Draft'
    },
    createdBy: { type: String, required: true },
    approvedBy: { type: String, default: null },
    approvedAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('GRN', GRNSchema);