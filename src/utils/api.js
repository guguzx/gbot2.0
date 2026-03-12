const rawBase = (import.meta.env.VITE_API_BASE || '').trim();

export const API_BASE = rawBase.replace(/\/+$/, '');

export const buildApiUrl = (path) => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  if (!API_BASE) {
    return normalizedPath;
  }

  const baseLower = API_BASE.toLowerCase();
  const pathLower = normalizedPath.toLowerCase();

  // Prevent `/api` + `/api/...` => `/api/api/...`
  if (baseLower.endsWith('/api') && pathLower.startsWith('/api/')) {
    return `${API_BASE}${normalizedPath.slice(4)}`;
  }

  return `${API_BASE}${normalizedPath}`;
};
