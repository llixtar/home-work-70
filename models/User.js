import mongoose from 'mongoose';

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    index: true,
    trim: true,
    lowercase: true,
    validate: {
      validator: (v) => emailRegex.test(v),
      message: 'Невалідна адреса email'
    }
  },
  username: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 40
  },
  passwordHash: {
    type: String,
    required: true,
    select: false 
  }
}, {
  timestamps: true,
  versionKey: false, 
  toJSON: {
    virtuals: true,
    transform: (_doc, ret) => {
      ret.id = ret._id.toString();
      delete ret._id;
      delete ret.passwordHash;
      return ret;
    }
  },
  toObject: {
    virtuals: true,
    transform: (_doc, ret) => {
      ret.id = ret._id.toString();
      delete ret._id;
      delete ret.passwordHash;
      return ret;
    }
  }
});

export default mongoose.model('User', userSchema);
