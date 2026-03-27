const mongoose = require("mongoose");

const ShiftReportSchema = new mongoose.Schema({
  officerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: false // Optional for now depending on auth implementation
  },
  officerName: {
    type: String,
    required: true
  },
  shiftDateTime: {
    type: Date,
    required: true
  },
  activityLog: {
    type: String,
    required: true
  },
  review: {
    type: Boolean,
    default: false
  },
  linkedScans: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "Scan"
  }],
  // Assuming there might be an Alert model in the future or we just store IDs
  linkedAlerts: [{
    type: String
  }]
}, { timestamps: true });

module.exports = mongoose.model("ShiftReport", ShiftReportSchema);
