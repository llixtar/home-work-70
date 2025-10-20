import { Router } from 'express';
import passport from 'passport';
import { createUser } from '../config/passport.js';

const router = Router();

router.get('/login', (req, res) => {
  res.render('ejs/login.ejs', { title: 'Логін' });
});

router.post('/register', async (req, res, next) => {
  try {
    const { email, username, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Потрібні email і password' });
    }

    const safeUser = await createUser({
      email,
      username: username?.trim() || email,
      password
    });

    return res.status(201).json({ message: 'Користувача створено', user: safeUser });
  } catch (e) {
    if (e?.code === 11000) {
      return res.status(409).json({ error: 'Такий email вже існує' });
    }
    return next(e);
  }
});

router.post('/login', (req, res, next) => {
  passport.authenticate('local', (err, user, info) => {
    if (err) return next(err);
    if (!user) {
      return res.status(401).json({ error: info?.message || 'Невірні облікові дані' });
    }

    req.session.regenerate((errReg) => {
      if (errReg) return next(errReg);

      req.login(user, (errLogin) => {
        if (errLogin) return next(errLogin);
        return res.json({ message: 'Увійшли', user });
      });
    });
  })(req, res, next);
});

router.post('/logout', (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);

    req.session?.destroy((err2) => {
      if (err2) return next(err2);

      res.clearCookie('connect.sid');
      return res.json({ message: 'Вийшли' });
    });
  });
});

router.get('/me', (req, res) => {
  
  res.json({ user: req.user ?? null });
});

export default router;
