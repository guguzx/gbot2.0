const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://192.168.5.55:4173'  // 本机局域网地址
];

const parseAllowedOrigins = () => {
  const configured = process.env.ALLOWED_ORIGINS || '';
  const parsed = configured
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return parsed.length > 0 ? parsed : [];
};

const ALLOWED_ORIGINS = parseAllowedOrigins();

export const applyCors = (req, res, methods = 'POST, OPTIONS') => {
  const requestOrigin = req.headers.origin;
  const allowOrigin = ALLOWED_ORIGINS.length > 0
    ? (requestOrigin && ALLOWED_ORIGINS.includes(requestOrigin) ? requestOrigin : ALLOWED_ORIGINS[0])
    : (requestOrigin || DEFAULT_ALLOWED_ORIGINS[0]);

  res.setHeader('Access-Control-Allow-Origin', allowOrigin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
};
