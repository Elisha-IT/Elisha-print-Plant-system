const mongoose = require('mongoose');

const PrintDailyOutputSchema = new mongoose.Schema({
  plan: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PrintDailyPlan',
    required: true
  },
  outputDate: {
    type: String,
    required: true
  }, // YYYY-MM-DD
  productionGroup: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ProductionGroup',
    required: true
  },
  salesOrder: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SalesOrder',
    required: true
  },
  goodQty: {
    type: Number,
    required: true,
    min: 0
  },
  rejectQty: {
    type: Number,
    default: 0,
    min: 0
  },
  reprintQty: {
    type: Number,
    default: 0,
    min: 0
  },
  recordedBy: {
    type: String,
    trim: true,
    default: 'System'
  },
  remarks: {
    type: String,
    trim: true
  }
}, { timestamps: true });

module.exports = mongoose.model('PrintDailyOutput', PrintDailyOutputSchema);