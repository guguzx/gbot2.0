// RPC 推荐配置
export const RECOMMENDED_RPCS = [
  { name: 'ETH', url: 'https://ethereum-rpc.publicnode.com' },
  { name: 'BSC', url: 'https://bsc-dataseed.bnbchain.org' },
  { name: 'BASE', url: 'https://mainnet.base.org' },
  { name: 'Polygon', url: 'https://polygon-rpc.com' },
  { name: 'ETH-Backup', url: 'https://rpc.ankr.com/eth' },
];

// ERC20 ABI
export const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function name() view returns (string)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
];

// ERC721 ABI
export const ERC721_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)',
  'function tokenURI(uint256 tokenId) view returns (string)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function transferFrom(address from, address to, uint256 tokenId)',
  'function safeTransferFrom(address from, address to, uint256 tokenId)',
  'function approve(address to, uint256 tokenId)',
  'function getApproved(uint256 tokenId) view returns (address)',
  'function setApprovalForAll(address operator, bool approved)',
  'function isApprovedForAll(address owner, address operator) view returns (bool)',
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function supportsInterface(bytes4 interfaceId) view returns (bool)',
  'function totalSupply() view returns (uint256)',
];

// ERC1155 ABI
export const ERC1155_ABI = [
  'function balanceOf(address account, uint256 id) view returns (uint256)',
  'function balanceOfBatch(address[] accounts, uint256[] ids) view returns (uint256[])',
  'function uri(uint256 id) view returns (string)',
  'function safeTransferFrom(address from, address to, uint256 id, uint256 amount, bytes data)',
  'function safeBatchTransferFrom(address from, address to, uint256[] ids, uint256[] amounts, bytes data)',
  'function supportsInterface(bytes4 interfaceId) view returns (bool)',
];

// Interface IDs
export const ERC721_INTERFACE_ID = '0x80ac58cd';
export const ERC1155_INTERFACE_ID = '0xd9b67a26';
export const ERC721_ENUMERABLE_INTERFACE_ID = '0x780e9d63';

// 网络名称映射
export const NETWORK_NAMES = {
  1: 'Ethereum',
  56: 'BSC',
  8453: 'Base',
  137: 'Polygon',
  42161: 'Arbitrum',
  10: 'Optimism',
};

// 默认 Gas 配置
export const DEFAULT_GAS_CONFIG = {
  gasLimit: 21000,
  erc20GasLimit: 100000,
  refreshInterval: 3000, // 3秒
};

// LocalStorage Keys
export const STORAGE_KEYS = {
  WALLETS: 'wallets',
  LAST_RPC_URL: 'lastRpcUrl',
  BINANCE_API_CONFIG: 'binanceApiConfig',
  OKX_API_CONFIG: 'okxApiConfig',
  AUTH_SIGNATURE: 'authSignature',
  USER_ADDRESS: 'userAddress',
};

// API Keys（仅从环境变量读取，避免在前端硬编码敏感值）
export const API_KEYS = {
  ALCHEMY: import.meta.env.VITE_ALCHEMY_API_KEY || '',
};
