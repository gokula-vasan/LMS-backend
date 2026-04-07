const express = require('express');
const bcrypt = require('bcrypt');
const User = require('../models/User');
const auth = require('../middleware/auth');

const router = express.Router();

router.post('/add', auth, async (req, res) => {
  try {
    const { name, email, password, role, department, classId } = req.body;

    // Validate hierarchy
    const adderRole = req.user.role;
    if (adderRole === 'Principal' && role !== 'HOD') return res.status(403).json({ error: 'Principal can only add HODs' });
    if (adderRole === 'HOD' && role !== 'Staff') return res.status(403).json({ error: 'HOD can only add Staff' });
    if (adderRole === 'Staff' && role !== 'Student') return res.status(403).json({ error: 'Staff can only add Students' });
    if (adderRole === 'Student') return res.status(403).json({ error: 'Students cannot add users' });

    let finalDepartment = department;
    
    // If it's a student or staff, inherit department from their adder to prevent broken notification chains
    const adderUser = await User.findById(req.user.id);
    if ((role === 'Student' || role === 'Staff') && adderUser) {
      finalDepartment = adderUser.department || department;
    }

    const hashpswd = await bcrypt.hash(password, 10);
    const newUser = new User({
      name, email, password: hashpswd, role, department: finalDepartment, classId, addedBy: req.user.id
    });

    await newUser.save();
    res.status(201).json({ message: 'User created successfully', user: newUser });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/subordinates', auth, async (req, res) => {
  try {
    const subordinates = await User.find({ addedBy: req.user.id }).select('-password');
    res.json(subordinates);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
