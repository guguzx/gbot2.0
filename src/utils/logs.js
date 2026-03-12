export const getLogExactTime = (log) => {
  if (Number.isFinite(log?.exactTime)) {
    return log.exactTime;
  }
  const parsed = Date.parse(log?.timestamp || '');
  return Number.isFinite(parsed) ? parsed : 0;
};

export const createLogEntry = ({
  message,
  type = 'info',
  txHash = '',
  category,
  timeKey = 'timestamp'
}) => {
  const exactTime = Date.now();
  const entry = {
    id: `${exactTime}-${Math.random().toString(36).slice(2, 7)}`,
    message,
    type,
    txHash,
    exactTime
  };
  entry[timeKey] = new Date(exactTime).toLocaleTimeString();
  if (category !== undefined) {
    entry.category = category;
  }
  return entry;
};

export const sortLogsByExactTimeDesc = (logs) =>
  [...logs].sort((a, b) => getLogExactTime(b) - getLogExactTime(a));

