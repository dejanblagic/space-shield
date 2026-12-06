/**
 * Protects data sync endpoints. Accepts SYNC_SECRET or Vercel CRON_SECRET via Authorization: Bearer <secret>.
 * In production, sync is denied if no secret is configured.
 */
function requireSyncSecret(req, res, next) {
  const secret = process.env.SYNC_SECRET || process.env.CRON_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({ error: 'Sync is not configured on this deployment.' });
    }
    return next();
  }
  const header = req.headers.authorization;
  if (header === `Bearer ${secret}`) {
    return next();
  }
  return res.status(401).json({ error: 'Unauthorized' });
}

module.exports = { requireSyncSecret };