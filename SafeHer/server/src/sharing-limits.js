import rateLimit from 'express-rate-limit';

// Periodic GPS updates, polls and acknowledgements must not consume the
// allowance to stop tracking. Revocation still requires authentication,
// ownership, a confirmed write and its own independent rate limit.
export function installSharingLimits(app, production) {
  const limit = (max,minutes=1) => rateLimit({
    windowMs: minutes*60000, max: production ? max : 1000000,
    standardHeaders:true, legacyHeaders:false,
    message:{success:false,error:'Too many requests. Please try again shortly.'}
  });
  const revoke = limit(60);
  const mark = (_req,res,next) => { res.locals.revoking = true; next(); };
  app.post(['/api/share/:token/stop','/api/sos/cancel'],revoke,mark);
  app.delete('/api/live/:id',revoke,mark);
  app.post(['/api/share','/api/live'],limit(40,5));
  const updates = limit(120);
  app.post('/api/share/:token/location',updates);
  app.put('/api/live/:id',updates);
  app.post('/api/share/:token/acknowledge',limit(40));
  app.get(['/api/share/:token','/api/share/:token/receipts','/api/live/:id'],limit(120));
  app.post('/api/sos',limit(60));
}
