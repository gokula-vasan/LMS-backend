const mongoose = require('mongoose');

const leaveSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reason: { type: String, required: true },
  proof: {
    data: { type: String },        // Base64 encoded file data
    contentType: { type: String },  // MIME type (e.g. image/png, application/pdf)
    originalName: { type: String }  // Original filename
  },
  status: { 
    type: String, 
    enum: ['Pending_Staff', 'Pending_HOD', 'Pending_Principal', 'Approved', 'Rejected'],
    default: 'Pending_Staff'
  },
  department: { type: String },
  classId: { type: String },
  history: [{
    actionBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    status: String,
    comment: String,
    createdAt: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

module.exports = mongoose.model('Leave', leaveSchema);
