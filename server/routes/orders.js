const router  = require('express').Router();
const Order   = require('../models/Order');
const Customer = require('../models/Customer');

router.get('/', async (req, res) => {
  try {
    const { status, customerId, tailorId } = req.query;
    const query = {};
    if (status && status !== 'All') query.status = status;
    if (customerId) query.customer = customerId;
    if (tailorId)   query.assignedTailor = tailorId;

    const orders = await Order.find(query)
      .populate('customer', 'name phone')
      .populate('assignedTailor', 'name phone')
      .populate('measurement')
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.get('/stats/summary', async (req, res) => {
  try {
    const [counts, revenue, tailorLoad] = await Promise.all([
      Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Order.aggregate([{ $group: { _id: null, totalAmount: { $sum: '$totalAmount' }, collected: { $sum: '$advancePaid' } } }]),
      Order.aggregate([
        { $match: { assignedTailor: { $exists: true, $ne: null } } },
        { $group: { _id: '$assignedTailor', count: { $sum: 1 } } },
        { $lookup: { from: 'tailors', localField: '_id', foreignField: '_id', as: 'tailor' } },
        { $unwind: '$tailor' },
        { $project: { name: '$tailor.name', count: 1 } },
      ]),
    ]);

    const byStatus = Object.fromEntries(counts.map(c => [c._id, c.count]));

    res.json({
      totalOrders: counts.reduce((s, c) => s + c.count, 0),
      pending:     byStatus['Pending']    || 0,
      assigned:    byStatus['Assigned']   || 0,
      inProgress:  byStatus['In Progress']|| 0,
      completed:   byStatus['Completed']  || 0,
      delivered:   byStatus['Delivered']  || 0,
      totalRevenue: revenue[0]?.totalAmount || 0,
      collected:    revenue[0]?.collected   || 0,
      tailorLoad,
    });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('customer', 'name phone email')
      .populate('assignedTailor', 'name phone')
      .populate('measurement');
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json(order);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.post('/', async (req, res) => {
  try {
    const order  = new Order(req.body);
    const saved  = await order.save();
    const pop    = await saved.populate('customer', 'name phone');
    res.status(201).json(pop);
  } catch (err) { res.status(400).json({ message: err.message }); }
});

router.put('/:id', async (req, res) => {
  try {
    if (req.body.status === 'Delivered' && !req.body.deliveredDate) {
      req.body.deliveredDate = new Date();
    }
    if (req.body.status === 'Assigned' && req.body.assignedTailor && !req.body.assignedDate) {
      req.body.assignedDate = new Date();
    }
    // Recalculate billing
    const doc = await Order.findById(req.params.id);
    if (doc) {
      Object.assign(doc, req.body);
      await doc.save();
      const updated = await Order.findById(req.params.id)
        .populate('customer', 'name phone')
        .populate('assignedTailor', 'name phone');
      return res.json(updated);
    }
    res.status(404).json({ message: 'Order not found' });
  } catch (err) { res.status(400).json({ message: err.message }); }
});

router.delete('/:id', async (req, res) => {
  try {
    await Order.findByIdAndDelete(req.params.id);
    res.json({ message: 'Order deleted' });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
