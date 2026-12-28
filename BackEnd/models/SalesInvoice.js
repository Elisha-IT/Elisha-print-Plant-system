const mongoose = require('mongoose');

const salesInvoiceSchema = new mongoose.Schema(
  {
    invoiceNo: { type: String, required: true, unique: true },
    invoiceDate: { type: String, required: true },
    salesOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalesOrder',
      default: null,
    },
    customerName: { type: String, required: true },
    warehouse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Warehouse',
      required: true,
    },
    items: [
      {
        finishedGood: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'FinishedGood',
          required: true,
        },
        itemCode: { type: String, default: '' },
        itemName: { type: String, default: '' },
        color: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Color',
          default: null,
        },
        size: { type: String, default: '' },
        uom: { type: String, default: 'Pcs' },
        qty: { type: Number, required: true },
        unitPrice: { type: Number, default: 0 },
        totalPrice: { type: Number, default: 0 },
      },
    ],

    
    grandTotal: { type: Number, default: 0 },
    remarks: { type: String, default: '' },
    status: {
      type: String,
      enum: ['Draft', 'Completed', 'Cancelled'],
      default: 'Draft',
    },
    createdBy: { type: String, default: '' },

    // --- Accounting / Receivable Tracking ---
    paidAmount: { type: Number, default: 0 },
    returnedAmount: { type: Number, default: 0 },
    balanceDue: { type: Number, default: 0 },
    paymentStatus: {
      type: String,
      enum: ['UNPAID', 'PARTIAL', 'PAID', 'CLOSED'],
      default: 'UNPAID',
    },
    dueDate: { type: String, default: '' },
    journalEntry: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JournalEntry',
      default: null,
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model('SalesInvoice', salesInvoiceSchema);