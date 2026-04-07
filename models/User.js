const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['Principal', 'HOD', 'Staff', 'Student'], required: true },
  department: { type: String }, // Relevant for HOD and Staff
  classId: { type: String }, // Relevant for Students
  addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' } // The manager who added them
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
