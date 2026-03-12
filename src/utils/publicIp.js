const IP_PROVIDERS = [
  'https://api.ipify.org?format=json',
  'https://api64.ipify.org?format=json',
  'https://ipinfo.io/json',
];

const fetchWithTimeout = async (url, timeoutMs = 5000) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeoutId);
  }
};

export const fetchPublicIp = async () => {
  let lastError;

  for (const url of IP_PROVIDERS) {
    try {
      const payload = await fetchWithTimeout(url);
      const ip = String(payload?.ip || '').trim();
      if (ip) return ip;
      throw new Error('Invalid IP payload');
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Failed to fetch public IP');
};
