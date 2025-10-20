export default function ensureAuth(req, res, next) {
  const isAuthed = typeof req.isAuthenticated === 'function'
    ? req.isAuthenticated()
    : !!req.user;

  if (isAuthed) return next();

  const acceptsHtml = req.accepts(['html', 'json']) === 'html';
  if (acceptsHtml) {
    const nextUrl = encodeURIComponent(req.originalUrl || '/');
    return res.redirect(`/login?next=${nextUrl}`);
  }
  return res.status(401).json({ error: 'Необхідна авторизація' });
}
