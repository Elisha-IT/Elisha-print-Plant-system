const mongoose = require('mongoose');

const MaterialSchema = new mongoose.Schema(
  {
    itemCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    materialName: {
      type: String,
      required: true,
      trim: true,
    },
    uom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Uom',
      required: true,
    },
    colors: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Color',
      },
    ],
    sizeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Size',
      required: false,
      default: null,
    },
    status: {
      type: String,
      enum: ['Active', 'Inactive'],
      default: 'Active',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Material', MaterialSchema);