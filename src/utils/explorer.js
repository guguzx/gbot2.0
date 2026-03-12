const EXPLORER_BASE_URLS = {
  1: 'https://etherscan.io',
  10: 'https://optimistic.etherscan.io',
  56: 'https://bscscan.com',
  137: 'https://polygonscan.com',
  8453: 'https://basescan.org',
  42161: 'https://arbiscan.io'
};

export const getExplorerBaseUrl = (chainId) => {
  const normalizedChainId = Number(chainId);
  return EXPLORER_BASE_URLS[normalizedChainId] || EXPLORER_BASE_URLS[1];
};

export const getTxExplorerUrl = (chainId, txHash) => {
  if (!txHash) return '';
  return `${getExplorerBaseUrl(chainId)}/tx/${txHash}`;
};

