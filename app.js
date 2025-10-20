import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import cookieParser from 'cookie-parser';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import dotenv from 'dotenv';
import cors from 'cors';

import passport from './config/passport.js';
import { connectDB } from './config/db.js';

import authRouter from './routes/auth.js';
import itemsRouterJSON from './routes/items.api.js';
import viewsRouterEJS from './routes/items.view.js';
import ensureAuth from './middleware/ensureAuth.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev_session_secret';
const IS_PROD = process.env.NODE_ENV === 'production';


if (IS_PROD) app.set('trust proxy', 1);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000'],
  credentials: true
}));

app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({ mongoUrl: process.env.MONGODB_URI }),
  cookie: {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 2 
  }
}));

app.use(passport.initialize());
app.use(passport.session());

app.use(express.static(path.join(__dirname, 'public')));
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

app.use('/auth', authRouter);           
app.use('/api/items', itemsRouterJSON); 
app.use('/', viewsRouterEJS);           

app.get('/login',    (req, res) => res.render('ejs/login.ejs',    { title: 'Логін' }));
app.get('/register', (req, res) => res.render('ejs/register.ejs', { title: 'Реєстрація' }));
app.get('/protected', ensureAuth, (req, res) => {
  res.render('ejs/protected.ejs', { title: 'Protected', user: req.user });
});
app.get('/', (req, res) => res.render('ejs/home.ejs', { title: 'Головна' }));

app.use((req, res) => {
  if (req.accepts('json')) return res.status(404).json({ error: 'Not found' });
  res.status(404).send('Not found');
});

app.use((err, req, res, next) => {
  console.error(err);
  const status =
    err.name === 'ValidationError' ? 400 :
    err.name === 'CastError'       ? 400 :
    err.code === 11000             ? 409 : 500;

  const message = err.code === 11000 ? 'Duplicate key' : (err.message || 'Server error');
  if (req.accepts('json')) return res.status(status).json({ error: message });
  res.status(status).send(message);
});

const start = async () => {
  try {
    await connectDB(); 
    app.listen(PORT, () => {
      console.log(`Server listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Не вдалося підключитись до БД:', err.message);
    process.exit(1);
  }
};
start();

export default app;
