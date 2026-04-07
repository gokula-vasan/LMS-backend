const Notification = require('../models/Notification');

const notifyUser = async (userId, message) => {
  try {
    const notification = new Notification({ user: userId, message });
    await notification.save();
  } catch (error) {
    console.error('Error sending notification:', error);
  }
};

module.exports = notifyUser;
