export const getWhitelist = () => {
  const wallets = process.env.WHITELIST_WALLETS || '';
  return wallets
    .split(',')
    .map((wallet) => wallet.trim().toLowerCase())
    .filter((wallet) => wallet && wallet !== 'your_wallet_address_here');
};

const TRUTHY_VALUES = new Set(['1', 'true', 'yes', 'on']);

export const isWhitelistBypassed = () => {
  const raw =
    process.env.BYPASS_WHITELIST ||
    process.env.WHITELIST_BYPASS ||
    '';
  return TRUTHY_VALUES.has(String(raw).trim().toLowerCase());
};

export const isWhitelisted = (address) => {
  if (isWhitelistBypassed()) return true;
  if (!address) return false;
  return getWhitelist().includes(address.toLowerCase());
};
