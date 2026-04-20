const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const Notification = require('../../models/Notification');

// GET /api/notifications — fetch user notifications
router.get('/', protect, async (req, res) => {
  try {
    const notifications = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    
    const unreadCount = await Notification.countDocuments({ userId: req.user._id, read: false });

    res.json({ 
      success: true, 
      data: { notifications, unreadCount }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// PUT /api/notifications/read-all — mark all as read
router.put('/read-all', protect, async (req, res) => {
  try {
    await Notification.updateMany(
      { userId: req.user._id, read: false },
      { $set: { read: true } }
    );
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
