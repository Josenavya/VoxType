const router = require('express').Router();
const Tailor = require('../models/Tailor');
const Order  = require('../models/Order');

router.get('/', async (req, res) => {
  try {
    const tailors = await Tailor.find().sort({ name: 1 });
    res.json(tailors);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const tailor = await Tailor.findById(req.params.id);
    if (!tailor) return res.status(404).json({ message: 'Tailor not found' });
    res.json(tailor);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.get('/:id/orders', async (req, res) => {
  try {
    const orders = await Order.find({ assignedTailor: req.params.id })
      .populate('customer', 'name phone')
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.post('/', async (req, res) => {
  try {
    const tailor = new Tailor(req.body);
    const saved = await tailor.save();
    res.status(201).json(saved);
  } catch (err) { res.status(400).json({ message: err.message }); }
});

router.put('/:id', async (req, res) => {
  try {
    const updated = await Tailor.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ message: 'Tailor not found' });
    res.json(updated);
  } catch (err) { res.status(400).json({ message: err.message }); }
});

router.delete('/:id', async (req, res) => {
  try {
    await Tailor.findByIdAndDelete(req.params.id);
    await Order.updateMany({ assignedTailor: req.params.id }, { $unset: { assignedTailor: 1 } });
    res.json({ message: 'Tailor deleted' });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
