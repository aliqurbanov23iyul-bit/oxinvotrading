import helmet from 'helmet';

const browserSecurity = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'https://bin.bnbstatic.com', 'https://cdn.jsdelivr.net'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'self'"]
    }
  },
  strictTransportSecurity: false,
  xFrameOptions: { action: 'deny' },
  referrerPolicy: { policy: 'no-referrer' },
  originAgentCluster: false
});

const httpsOnly = helmet.strictTransportSecurity({maxAge:31536000,includeSubDomains:false});

export function secureHeaders(req,res,next) {
  res.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  browserSecurity(req,res,()=>{
    if (req.hostname==='oxinvo.com') httpsOnly(req,res,next);
    else next();
  });
}
