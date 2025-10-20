import passport from 'passport';
import { Strategy as LocalStrategy } from 'passport-local';
import bcrypt from 'bcrypt';
import User from '../models/User.js';

const normEmail = (s) => String(s || '').trim().toLowerCase();

export async function createUser({ email, username, password }) {
  const e = normEmail(email);
  const passwordHash = await bcrypt.hash(password, 10);

  try {
    const doc = await User.create({ email: e, username, passwordHash });
    return { id: doc.id, email: doc.email, username: doc.username };
  } catch (err) {
    if (err?.code === 11000) {
      const e2 = new Error('Користувач уже існує');
      e2.code = 11000;
      throw e2;
    }
    throw err;
  }
}

export function findUserByEmail(email) {
  return User.findOne({ email: normEmail(email) }).lean();
}

passport.use(new LocalStrategy(
  { usernameField: 'email', passwordField: 'password' },
  async (email, password, done) => {
    try {
      const user = await User
        .findOne({ email: normEmail(email) })
        .select('+passwordHash')
        .lean();

      
      const bad = () => done(null, false, { message: 'Невірні облікові дані' });

      if (!user) return bad();

      const ok = await bcrypt.compare(password, user.passwordHash);
      if (!ok) return bad();

      return done(null, { id: user._id.toString(), email: user.email, username: user.username });
    } catch (e) {
      return done(e);
    }
  }
));

passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const u = await User.findById(id).lean();
    if (!u) return done(null, false);
    done(null, { id: u._id.toString(), email: u.email, username: u.username });
  } catch (e) {
    done(e);
  }
});

export default passport;
