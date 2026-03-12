export const readJsonResponse = async (response, defaultErrorMessage = 'Request failed') => {
  const raw = await response.text();
  let payload = {};

  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      throw new Error(`Server returned non-JSON response (HTTP ${response.status})`);
    }
  }

  if (!response.ok) {
    throw new Error(payload.error || `${defaultErrorMessage} (HTTP ${response.status})`);
  }

  return payload;
};
