const mongoose = require('mongoose');

const VariantSchema = new mongoose.Schema(
  {
    size: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Size',
      default: null,
    },
    color: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Color',
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { _id: true }
);

const FinishedGoodSchema = new mongoose.Schema(
  {
    itemCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    itemName: {
      type: String,
      required: true,
      trim: true,
    },
    uom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'UOM',
      required: true,
    },
    size: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Size',
      default: null,
    },
    colors: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Color',
      },
    ],
    variants: {
      type: [VariantSchema],
      default: [],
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

module.exports = mongoose.model('FinishedGood', FinishedGoodSchema);