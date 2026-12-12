const mongoose = require('mongoose');

/**
 * Append-only audit log. There are no update/delete endpoints, and the
 * query middleware below rejects in-place modifications at the model level too.
 */
const activitySchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, required: true },
    task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    // Snapshot of the target title so history stays readable after deletion.
    targetTitle: { type: String, default: '' },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

activitySchema.index({ task: 1, createdAt: -1 });
activitySchema.index({ project: 1, createdAt: -1 });

const immutable = async function immutable() {
  throw new Error('Activity history is append-only and cannot be modified');
};
['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace'].forEach((op) =>
  activitySchema.pre(op, immutable)
);
activitySchema.pre('save', async function onlyNew() {
  if (!this.isNew) throw new Error('Activity history is append-only and cannot be modified');
});

activitySchema.set('toJSON', {
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    return ret;
  },
});

module.exports = mongoose.model('Activity', activitySchema);
