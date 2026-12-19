const mongoose = require('mongoose');

const StockSchema = new mongoose.Schema({
  material: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Material', 
    required: true 
  },
  color: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Color', 
    required: true 
  },
  warehouse: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Warehouse', 
    required: true 
  },
  // 🌟 ✅ FIXED: මිල අනුව තොගය වෙන් වෙන්ව ඩේටාබේස් එකේ සේව් වීමට මේ ෆීල්ඩ් එක අනිවාර්යයෙන්ම තිබිය යුතුය!
  unitPrice: { 
    type: Number, 
    default: 0, 
    required: true 
  }, 
  qty: { 
    type: Number, 
    default: 0 
  }
}, { timestamps: true });

// 🌟 ✅ FIXED INDEX: මිල, පාට, ගබඩාව සහ මැටීරියල් එක කියන 4ම ගැලපෙන පරිදි ඉන්ඩෙක්ස් එක අප්ඩේට් කළා
StockSchema.index({ material: 1, color: 1, warehouse: 1, unitPrice: 1 }, { unique: true });

module.exports = mongoose.model('Stock', StockSchema);