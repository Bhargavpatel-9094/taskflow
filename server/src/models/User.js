const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { ROLE_LIST, ROLES } = require('../config/constants');

const SALT_ROUNDS = 12;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Not required: Google/Facebook-only users have no local password.
    password: { type: String, select: false, minlength: 8 },
    role: { type: String, enum: ROLE_LIST, default: ROLES.MEMBER, index: true },
    avatar: { type: String, default: '' },
    jobTitle: { type: String, default: '', maxlength: 80 },
    googleId: { type: String, index: { unique: true, sparse: true } },
    facebookId: { type: String, index: { unique: true, sparse: true } },
    providers: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 0 }, // hidden by toJSON
    lastLoginAt: Date,
  },
  { timestamps: true }
);

userSchema.index({ name: 'text', email: 'text' });

// Async hook without `next` works on Mongoose 8 and 9.
userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password') || !this.password) return;
  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  if (!this.password) return Promise.resolve(false);
  return bcrypt.compare(candidate, this.password);
};

// Never leak secrets when serialising.
userSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.password;
    delete ret.tokenVersion;
    delete ret.googleId;
    delete ret.facebookId;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
