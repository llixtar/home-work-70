import mongoose from 'mongoose';

mongoose.set('strictQuery', true);
mongoose.set('runValidators', true);

let isConnected = false;
let hasProcessHandlers = false;

export async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri) throw new Error('MONGODB_URI не задано у .env');
  if (isConnected) return mongoose.connection;

  const isProd = process.env.NODE_ENV === 'production';
  const isTest = process.env.NODE_ENV === 'test';

  const opts = {
    serverSelectionTimeoutMS: 8000,
    socketTimeoutMS: 20000,
    autoIndex: !isProd,  
    autoCreate: true,
    readPreference: 'primary',
  };

  if (!hasProcessHandlers) {
    mongoose.connection.on('connected', () => console.log('MongoDB підключено'));
    mongoose.connection.on('error', err => console.error('Помилка MongoDB:', err.message));
    mongoose.connection.on('disconnected', () => console.warn('MongoDB відключено'));

    const close = async (signal) => {
      try {
        await mongoose.connection.close();
        console.log(`MongoDB зʼєднання закрито (${signal})`);
      } catch (e) {
        console.error('Помилка при закритті MongoDB:', e?.message);
      }
    };
    process.on('SIGINT',  () => close('SIGINT'));
    process.on('SIGTERM', () => close('SIGTERM'));

    hasProcessHandlers = true;
  }

  await mongoose.connect(uri, opts);
  isConnected = true;

  return mongoose.connection;
}

export async function disconnectDB() {
  if (!isConnected) return;
  await mongoose.connection.close();
  isConnected = false;
}
