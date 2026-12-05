const mongoose = require('mongoose');

const measurementSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    unit: { type: String, enum: ['inches', 'cm'], default: 'inches' },
    chest: { type: Number },
    waist: { type: Number },
    hip: { type: Number },
    shoulder: { type: Number },
    sleeveLength: { type: Number },
    inseam: { type: Number },
    neck: { type: Number },
    backLength: { type: Number },
    thigh: { type: Number },
    voiceTranscript: { type: String },
    notes: { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Measurement', measurementSchema);
