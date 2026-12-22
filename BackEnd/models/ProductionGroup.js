const mongoose = require('mongoose');

const ProductionGroupSchema = new mongoose.Schema({
  groupCode: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  leaderName: {
    type: String,
    trim: true
  },
  members: [{
    name: { type: String, required: true, trim: true },
    role: { type: String, default: 'Operator', trim: true }
  }],
  dailyCapacity: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['Active', 'Inactive'],
    default: 'Active'
  }
}, { timestamps: true });

module.exports = mongoose.model('ProductionGroup', ProductionGroupSchema);