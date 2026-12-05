const router = require('express').Router();
const Measurement = require('../models/Measurement');

// GET all measurements for a customer
router.get('/customer/:customerId', async (req, res) => {
  try {
    const measurements = await Measurement.find({ customer: req.params.customerId }).sort({ createdAt: -1 });
    res.json(measurements);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET single measurement
router.get('/:id', async (req, res) => {
  try {
    const measurement = await Measurement.findById(req.params.id).populate('customer', 'name phone');
    if (!measurement) return res.status(404).json({ message: 'Measurement not found' });
    res.json(measurement);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST create measurement
router.post('/', async (req, res) => {
  try {
    const measurement = new Measurement(req.body);
    const saved = await measurement.save();
    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// PUT update measurement
router.put('/:id', async (req, res) => {
  try {
    const updated = await Measurement.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ message: 'Measurement not found' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE measurement
router.delete('/:id', async (req, res) => {
  try {
    await Measurement.findByIdAndDelete(req.params.id);
    res.json({ message: 'Measurement deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
