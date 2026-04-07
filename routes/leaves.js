const express = require('express');
const multer = require('multer');
const Leave = require('../models/Leave');
const User = require('../models/User');
const auth = require('../middleware/auth');
const notifyUser = require('../utils/notify');

const router = express.Router();

// Multer setup - use memory storage for cloud deployment
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit
});

// Apply for leave (Student only)
router.post('/apply', auth, upload.single('proof'), async (req, res) => {
  try {
    if (req.user.role !== 'Student') return res.status(403).json({ error: 'Only students can apply' });
    
    // Find the student to get department
    const student = await User.findById(req.user.id);
    
    let dept = student.department;
    if (!dept && student.addedBy) {
      const staffUser = await User.findById(student.addedBy);
      if (staffUser) dept = staffUser.department;
    }

    // Build proof object from uploaded file
    let proofData = null;
    if (req.file) {
      proofData = {
        data: req.file.buffer.toString('base64'),
        contentType: req.file.mimetype,
        originalName: req.file.originalname
      };
    }

    const leave = new Leave({
      student: req.user.id,
      reason: req.body.reason,
      proof: proofData,
      department: dept,
      classId: student.classId,
      status: 'Pending_Staff'
    });

    // Add history log
    leave.history.push({
      actionBy: req.user.id,
      status: 'Applied',
      comment: 'Leave applied by student'
    });

    await leave.save();
    
    // Notify the staff who manages this student
    if (student.addedBy) {
      await notifyUser(student.addedBy, `${student.name} applied for leave.`);
    }

    // Return leave without the large base64 data
    const leaveResponse = leave.toObject();
    if (leaveResponse.proof && leaveResponse.proof.data) {
      leaveResponse.proof = {
        hasProof: true,
        originalName: leaveResponse.proof.originalName,
        contentType: leaveResponse.proof.contentType
      };
    }

    res.status(201).json({ message: 'Leave applied successfully', leave: leaveResponse });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get My Leaves (Student only)
router.get('/mine', auth, async (req, res) => {
  try {
    const leaves = await Leave.find({ student: req.user.id })
      .select('-proof.data')
      .populate('student', 'name')
      .sort({ createdAt: -1 });
    res.json(leaves);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get Pending Leaves for the current user's role
router.get('/pending', auth, async (req, res) => {
  try {
    let query = {};
    const me = await User.findById(req.user.id);

    if (req.user.role === 'Staff') {
      // Staff see 'Pending_Staff' leaves for students they added
      const myStudents = await User.find({ addedBy: req.user.id }).select('_id');
      const studentIds = myStudents.map(s => s._id);
      query = { status: 'Pending_Staff', student: { $in: studentIds } };
    } else if (req.user.role === 'HOD') {
      query = { status: 'Pending_HOD', department: me.department };
    } else if (req.user.role === 'Principal') {
      query = { status: 'Pending_Principal' };
    } else {
      return res.status(403).json({ error: 'Unauthorized to view pending leaves' });
    }

    const leaves = await Leave.find(query)
      .select('-proof.data')
      .populate('student', 'name email')
      .sort({ createdAt: 1 });
    res.json(leaves);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serve proof file for a leave
router.get('/:id/proof', auth, async (req, res) => {
  try {
    const leave = await Leave.findById(req.params.id);
    if (!leave) return res.status(404).json({ error: 'Leave not found' });
    if (!leave.proof || !leave.proof.data) return res.status(404).json({ error: 'No proof document attached' });

    const buffer = Buffer.from(leave.proof.data, 'base64');
    res.set({
      'Content-Type': leave.proof.contentType,
      'Content-Disposition': `inline; filename="${leave.proof.originalName}"`,
      'Content-Length': buffer.length
    });
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Action on Leave
router.put('/:id/action', auth, async (req, res) => {
  try {
    const { action, comment } = req.body; // action = 'Approve' | 'Reject'
    const leave = await Leave.findById(req.params.id).select('-proof.data').populate('student');
    if (!leave) return res.status(404).json({ error: 'Leave not found' });

    let newStatus = leave.status;
    let nextPersonToNotify = null;
    let notifyMessage = '';

    if (action === 'Reject') {
      newStatus = 'Rejected';
      await notifyUser(leave.student._id, `Your leave request was REJECTED by ${req.user.role}.`);
    } else if (action === 'Approve') {
      if (req.user.role === 'Staff' && leave.status === 'Pending_Staff') {
        newStatus = 'Pending_HOD';
        // Notify HOD
        let dept = leave.department;
        if (!dept && leave.student && leave.student.addedBy) {
          const staffUser = await User.findById(leave.student.addedBy);
          if (staffUser) dept = staffUser.department;
        }
        
        const hod = await User.findOne({ role: 'HOD', department: dept });
        if(hod) nextPersonToNotify = hod._id;
        notifyMessage = `Leave forwarded from Staff for student ${leave.student.name}`;
      } else if (req.user.role === 'HOD' && leave.status === 'Pending_HOD') {
        newStatus = 'Pending_Principal';
        // Notify Principal
        const principal = await User.findOne({ role: 'Principal' });
        if(principal) nextPersonToNotify = principal._id;
        notifyMessage = `Leave forwarded from HOD for student ${leave.student.name}`;
      } else if (req.user.role === 'Principal' && leave.status === 'Pending_Principal') {
        newStatus = 'Approved';
        await notifyUser(leave.student._id, `Your leave request was APPROVED by the Principal. Final approval document generated.`);
      } else {
        return res.status(400).json({ error: 'Invalid operation for your role or current status' });
      }
    }

    // Update via the model to avoid loading proof.data
    await Leave.findByIdAndUpdate(req.params.id, {
      status: newStatus,
      $push: {
        history: {
          actionBy: req.user.id,
          status: newStatus,
          comment: comment || ''
        }
      }
    });
    
    if (nextPersonToNotify) {
      await notifyUser(nextPersonToNotify, notifyMessage);
    }

    res.json({ message: `Leave ${action.toLowerCase()}ed successfully`, status: newStatus });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
