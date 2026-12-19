const mongoose = require('mongoose');

const MaterialSchema = new mongoose.Schema({
  itemCode: { 
    type: String, 
    required: true, 
    unique: true, // 🌟 අලුත් එක විතරක් unique විය යුතුයි
    trim: true 
  },
  materialName: { 
    type: String, 
    required: true, 
    trim: true 
  },
  uom: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Uom', 
    required: true 
  },
  colors: [{ 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Color' 
  }],
  // 🌟 ✅ FIXED: Size Master එක ලින්ක් කිරීමට අලුතින් එක් කළා!
  // required: false නිසා සයිස් නැති මැටීරියල්ස් (Fabric/Buttons) කිසිම අවුලක් නැතුව සේව් කරන්න පුළුවන්.
  sizeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Size',
    required: false
  }
}, { timestamps: true });

module.exports = mongoose.model('Material', MaterialSchema);