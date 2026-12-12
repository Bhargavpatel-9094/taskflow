const mongoose = require('mongoose');
const { TASK_STATUS_LIST, PRIORITY_LIST } = require('../config/constants');

const taskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: '', maxlength: 5000 },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    priority: { type: String, enum: PRIORITY_LIST, default: 'Medium' },
    status: { type: String, enum: TASK_STATUS_LIST, default: 'Todo' },
    dueDate: { type: Date, default: null },
    labels: { type: [String], default: [] },
    // Ordering inside a Kanban column (lower = higher up).
    position: { type: Number, default: 0 },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Indexes that back the common list/dashboard queries.
taskSchema.index({ projectId: 1, status: 1, position: 1 });
taskSchema.index({ assignedTo: 1, status: 1, dueDate: 1 });
taskSchema.index({ dueDate: 1 });
taskSchema.index({ title: 'text', description: 'text', labels: 'text' });

taskSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});

module.exports = mongoose.model('Task', taskSchema);
