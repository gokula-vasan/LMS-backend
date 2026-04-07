const dotenv = require('dotenv');
dotenv.config();
const mongoose = require('mongoose');

mongoose.connect(process.env.MONGO_URI).then(async () => {
    const User = require('./models/User');
    const Leave = require('./models/Leave');
    
    // Fix Pavan and Deepak's department to match Raju's so they link up correctly
    await User.updateMany({ department: 'ECE' }, { $set: { department: 'CSE' } });
    await Leave.updateMany({ department: 'ECE' }, { $set: { department: 'CSE' } });
    console.log('Fixed Database Mismatches');
    process.exit();
}).catch(console.error);
