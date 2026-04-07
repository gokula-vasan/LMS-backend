const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ error: 'Invalid credentials' });

    const token = jwt.sign(
      { id: user._id, role: user.role, email: user.email }, 
      process.env.JWT_SECRET, 
      { expiresIn: '1d' }
    );
    res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role, department: user.department, classId: user.classId } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const authMiddleware = require('../middleware/auth');

router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) return res.status(404).json({ error: 'User not found' });

    res.json({ user: { id: user._id, name: user.name, email: user.email, role: user.role, department: user.department, classId: user.classId } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Setup Initial Principal (Run once manually or via Postman)
router.post('/setup-principal', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const hashpswd = await bcrypt.hash(password, 10);
    const principal = new User({ name, email, password: hashpswd, role: 'Principal' });
    await principal.save();
    res.status(201).json({ message: 'Principal created', principal });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
