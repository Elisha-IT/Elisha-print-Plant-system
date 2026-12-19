const mongoose = require('mongoose');

const SizeSchema = new mongoose.Schema({
  sizeCode: { 
    type: String, 
    required: true, 
    unique: true, 
    uppercase: true, 
    trim: true 
  }, // උදා: 'S', 'M', 'L', 'XL', 'UK-10'
  sizeDescription: { 
    type: String, 
    trim: true 
  }, // උදා: 'Small', 'Medium', 'Large'
  status: { 
    type: String, 
    enum: ['Active', 'Inactive'], 
    default: 'Active' 
  }
}, { timestamps: true });

module.exports = mongoose.model('Size', SizeSchema);