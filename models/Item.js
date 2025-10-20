import mongoose from 'mongoose';

const itemSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 200
  },
  price: {
    type: Number,
    default: 0,
    min: 0 
  },
  category: {
    type: String,
    default: 'general',
    trim: true,
    lowercase: true,
    maxlength: 50
  }
}, {
  timestamps: true,
  versionKey: false,
  toJSON: {
    virtuals: true,
    transform: (_doc, ret) => {
      ret.id = ret._id.toString();
      delete ret._id;
      return ret;
    }
  },
  toObject: {
    virtuals: true,
    transform: (_doc, ret) => {
      ret.id = ret._id.toString();
      delete ret._id;
      return ret;
    }
  }
});

itemSchema.index({ category: 1, price: 1 });

itemSchema.index(
  { title: 'text' },
  { weights: { title: 10 }, name: 'text_title_weighted' }
);

export default mongoose.model('Item', itemSchema);
