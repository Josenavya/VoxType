const mongoose = require('mongoose');

const tailorSchema = new mongoose.Schema(
  {
    name:      { type: String, required: true, trim: true },
    phone:     { type: String, required: true, trim: true },
    specialty: { type: String, trim: true },
    isActive:  { type: Boolean, default: true },
    notes:     { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Tailor', tailorSchema);
