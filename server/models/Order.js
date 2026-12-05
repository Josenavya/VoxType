const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema(
  {
    customer:    { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    measurement: { type: mongoose.Schema.Types.ObjectId, ref: 'Measurement' },
    assignedTailor: { type: mongoose.Schema.Types.ObjectId, ref: 'Tailor' },
    assignedDate:   { type: Date },

    description:  { type: String, required: true },
    garmentType:  {
      type: String,
      enum: ['Shirt','Pant','Suit','Blouse','Saree Blouse','Kurta','Dress','Other'],
      default: 'Other',
    },
    status: {
      type: String,
      enum: ['Pending','Assigned','In Progress','Completed','Delivered'],
      default: 'Pending',
    },

    // Billing
    customerProvidesMaterial: { type: Boolean, default: false },
    stitchingCost: { type: Number, default: 0 },
    materialCost:  { type: Number, default: 0 },
    gstPercent:    { type: Number, default: 5 },
    gstAmount:     { type: Number, default: 0 },
    totalAmount:   { type: Number, default: 0 },
    advancePaid:   { type: Number, default: 0 },

    orderDate:     { type: Date, default: Date.now },
    dueDate:       { type: Date },
    deliveredDate: { type: Date },
    notes:         { type: String },
  },
  { timestamps: true }
);

// Auto-calc totals before save
orderSchema.pre('save', function (next) {
  const subtotal = this.stitchingCost + (this.customerProvidesMaterial ? 0 : this.materialCost);
  this.gstAmount   = parseFloat((subtotal * this.gstPercent / 100).toFixed(2));
  this.totalAmount = parseFloat((subtotal + this.gstAmount).toFixed(2));
  next();
});

module.exports = mongoose.model('Order', orderSchema);
