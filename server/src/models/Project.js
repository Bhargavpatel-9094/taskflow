const mongoose = require('mongoose');
const { PROJECT_STATUS_LIST } = require('../config/constants');

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', maxlength: 2000 },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    status: { type: String, enum: PROJECT_STATUS_LIST, default: 'Active', index: true },
    startDate: Date,
    dueDate: Date,
  },
  { timestamps: true }
);

projectSchema.index({ name: 'text', description: 'text' });
projectSchema.index({ updatedAt: -1 });

/** Owner is always treated as a member. */
projectSchema.methods.hasMember = function hasMember(userId) {
  const id = String(userId);
  return String(this.owner?._id ?? this.owner) === id ||
    this.members.some((m) => String(m?._id ?? m) === id);
};

projectSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});

module.exports = mongoose.model('Project', projectSchema);
