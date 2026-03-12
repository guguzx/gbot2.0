import React, { useState, useEffect, useCallback, useMemo, useContext } from 'react';
import { ethers } from 'ethers';
import { 
  Settings, 
  RefreshCw, 
  CheckCircle2,
  AlertCircle,
  Search,
  Check,
  X,
  Image as ImageIcon,
  Package,
  Loader2,
  Wallet,
  ArrowRightLeft,
  History
} from 'lucide-react';
import { decryptPrivateKey } from '../utils/crypto';
import { WalletContext } from '../contexts';
import RpcModal from '../components/common/RpcModal';
import { RECOMMENDED_RPCS, API_KEYS } from '../utils/constants';

// ERC721 ABI
const ERC721_ABI = [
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
  'function totalSupply() view returns (uint256)'
];

// ERC721Enumerable 接口 ID
const ERC721_ENUMERABLE_INTERFACE_ID = '0x780e9d63';

// ERC1155 ABI
const ERC1155_ABI = [
  'function balanceOf(address account, uint256 id) view returns (uint256)',
  'function balanceOfBatch(address[] accounts, uint256[] ids) view returns (uint256[])',
  'function uri(uint256 id) view returns (string)',
  'function safeTransferFrom(address from, address to, uint256 id, uint256 amount, bytes data)',
  'function safeBatchTransferFrom(address from, address to, uint256[] ids, uint256[] amounts, bytes data)',
  'function supportsInterface(bytes4 interfaceId) view returns (bool)'
];

// Interface IDs
const ERC721_INTERFACE_ID = '0x80ac58cd';
const ERC1155_INTERFACE_ID = '0xd9b67a26';
const ALCHEMY_API_KEY_STORAGE = 'alchemyApiKey';
const ERC721_TRANSFER_EVENT = 'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)';
const NFT_QUERY_CONCURRENCY = 8;
const NFT_QUERY_BATCH_DELAY_MS = 0;

const NFTManager = () => {
  // 从 WalletContext 读取数据，避免重复维护状态
  // 从 WalletContext 获取上下文信息，避免在页面内重复维护 provider/rpcUrl 状态
  const walletContext = useContext(WalletContext) || {};
  const wallets = walletContext.wallets || [];
  const contextProvider = walletContext.provider || null;
  const contextRpcUrl = walletContext.rpcUrl || '';
  const setContextProvider = walletContext.setProvider || (() => {});
  const setContextRpcUrl = walletContext.setRpcUrl || (() => {});

  const [contractAddress, setContractAddress] = useState('');
  const [contractType, setContractType] = useState(''); // 'ERC721' or 'ERC1155'
  const [contractInfo, setContractInfo] = useState(null);
  const [nftData, setNftData] = useState([]); // NFT 数据
  const [selectedNFTs, setSelectedNFTs] = useState(new Set()); // 已选 NFT
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  // 已改为直接使用 contextProvider/contextRpcUrl，不再维护本地副本状态
  // const [provider, setProvider] = useState(contextProvider);
  // const [rpcUrl, setRpcUrl] = useState(contextRpcUrl || localStorage.getItem('lastRpcUrl') || '');
  const [showRpcModal, setShowRpcModal] = useState(false);
  const [mode, setMode] = useState('collect'); // 'collect' or 'distribute'
  const [targetAddress, setTargetAddress] = useState('');
  const [distributionList, setDistributionList] = useState(''); // 分发列表：地址,数量
  const [selectedWallets, setSelectedWallets] = useState(new Set()); // 已选钱包
  const [waitForConfirmation, setWaitForConfirmation] = useState(false); // 是否等待链上确认（默认关闭）
  const [isTransferring, setIsTransferring] = useState(false);
  const [transferProgress, setTransferProgress] = useState({ current: 0, total: 0 });
  const [transferLogs, setTransferLogs] = useState([]);
  const [currentNetwork, setCurrentNetwork] = useState(null);
  const [queryProgress, setQueryProgress] = useState({ current: 0, total: 0 });
  const [walletDiagnostics, setWalletDiagnostics] = useState([]);
  const [alchemyApiKeyInput, setAlchemyApiKeyInput] = useState(() => {
    try {
      const saved = localStorage.getItem(ALCHEMY_API_KEY_STORAGE);
      if (saved && saved.trim()) return saved.trim();
    } catch (err) {
      console.error('Failed to load local Alchemy API key:', err);
    }
    return (API_KEYS.ALCHEMY || '').trim();
  });
  const alchemyApiKey = (alchemyApiKeyInput || '').trim();
  const isAlchemyConfigured = Boolean(alchemyApiKey);

  useEffect(() => {
    try {
      if (alchemyApiKeyInput && alchemyApiKeyInput.trim()) {
        localStorage.setItem(ALCHEMY_API_KEY_STORAGE, alchemyApiKeyInput.trim());
      } else {
        localStorage.removeItem(ALCHEMY_API_KEY_STORAGE);
      }
    } catch (err) {
      console.error('Failed to persist Alchemy API key:', err);
    }
  }, [alchemyApiKeyInput]);
  
  // 监听 provider 变化并更新当前网络
  useEffect(() => {
    const updateNetwork = async () => {
      if (contextProvider) {
        try {
          const network = await contextProvider.getNetwork();
          const chainId = Number(network.chainId);
          const networkNames = {
            1: 'Ethereum',
            56: 'BSC',
            8453: 'Base',
            137: 'Polygon',
            42161: 'Arbitrum',
            10: 'Optimism',
          };
          setCurrentNetwork({
            chainId,
            name: networkNames[chainId] || `Chain ${chainId}`
          });
        } catch (err) {
          console.error('获取网络信息失败:', err);
          setCurrentNetwork(null);
        }
      } else {
        setCurrentNetwork(null);
      }
    };
    updateNetwork();
  }, [contextProvider]);
  
  // 钱包变化时默认全选
  useEffect(() => {
    if (wallets && wallets.length > 0) {
      const allWalletAddresses = new Set(wallets.map(w => w.address));
      setSelectedWallets(allWalletAddresses);
    }
  }, [wallets]);
  
  // 获取所有分组
  const groups = useMemo(() => {
    const groupSet = new Set(['all', ...wallets.map(w => w.group || '未分组')]);
    return Array.from(groupSet);
  }, [wallets]);

  // 切换单个钱包选择状态
  const toggleWalletSelection = (address) => {
    const newSelected = new Set(selectedWallets);
    if (newSelected.has(address)) {
      newSelected.delete(address);
    } else {
      newSelected.add(address);
    }
    setSelectedWallets(newSelected);
  };
  
  const selectAllWallets = () => {
    const allWalletAddresses = new Set(wallets.map(w => w.address));
    setSelectedWallets(allWalletAddresses);
  };
  
  const deselectAllWallets = () => {
    setSelectedWallets(new Set());
  };

  // 切换分组选择状态
  const toggleGroupSelection = (groupName) => {
    const groupWallets = wallets.filter(w => (w.group || '未分组') === groupName);
    const groupAddresses = new Set(groupWallets.map(w => w.address));
    const isGroupFullySelected = groupWallets.every(w => selectedWallets.has(w.address));
    
    const newSelected = new Set(selectedWallets);
    
    if (isGroupFullySelected) {
      // 如果分组已全选，则取消该分组
      groupAddresses.forEach(addr => newSelected.delete(addr));
    } else {
      // 如果分组未全选，则全选该分组
      groupAddresses.forEach(addr => newSelected.add(addr));
    }
    
    setSelectedWallets(newSelected);
  };
  
  // 解析分发列表
  const parseDistributionList = (text) => {
    if (!text.trim()) return [];
    
    const lines = text.trim().split('\n');
    const distributionData = [];
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      const parts = line.split(',');
      if (parts.length !== 2) {
        throw new Error(`第 ${i + 1} 行格式错误，正确格式：钱包地址,数量`);
      }
      
      const address = parts[0].trim();
      const quantityRaw = parts[1].trim();
      
      if (!ethers.isAddress(address)) {
        throw new Error(`第 ${i + 1} 行钱包地址格式错误：${address}`);
      }
      
      if (!/^[1-9]\d*$/.test(quantityRaw)) {
        throw new Error(`第 ${i + 1} 行数量必须是正整数：${quantityRaw}`);
      }

      const quantity = Number(quantityRaw);
      
      distributionData.push({ address, quantity });
    }
    
    return distributionData;
  };
  
  // 转移单个 NFT
  const transferNFT = async (nft, fromWallet, toAddress) => {
    if (!contextProvider) {
      throw new Error('RPC connection is not established');
    }

    // 直接解密私钥（使用系统密码）
    let decryptedPrivateKey;
    try {
      decryptedPrivateKey = decryptPrivateKey(fromWallet.privateKey);
      if (!decryptedPrivateKey) {
        throw new Error('私钥解密失败');
      }
    } catch (err) {
      throw new Error('私钥解密失败: ' + err.message);
    }

    // 创建签名钱包
    const wallet = new ethers.Wallet(decryptedPrivateKey, contextProvider);
    
    // 根据合约类型执行转移
    if (contractType === 'ERC721') {
      const contract = new ethers.Contract(contractAddress, ERC721_ABI, wallet);
      const tx = await contract.transferFrom(fromWallet.address, toAddress, nft.tokenId);
      return tx;
    } else if (contractType === 'ERC1155') {
      const contract = new ethers.Contract(contractAddress, ERC1155_ABI, wallet);
      const tx = await contract.safeTransferFrom(fromWallet.address, toAddress, nft.tokenId, 1, '0x');
      return tx;
    } else {
      throw new Error('不支持的合约类型');
    }
  };

  // 批量转移 NFT
  const batchTransferNFTs = async () => {
    if (selectedNFTs.size === 0) {
      setError('请先选择要转移的 NFT');
      return;
    }

    if (!contextProvider) {
      setError('请先连接 RPC');
      return;
    }

    let distributionData = [];
    let totalRequiredNFTs = 0;

    if (mode === 'collect') {
      // 归集模式：校验目标地址
      if (!targetAddress || !ethers.isAddress(targetAddress)) {
        setError('请输入有效的目标钱包地址');
        return;
      }
      distributionData = [{ address: targetAddress, quantity: selectedNFTs.size }];
      totalRequiredNFTs = selectedNFTs.size;
    } else {
      // 分发模式：解析分发列表
      try {
        distributionData = parseDistributionList(distributionList);
        if (distributionData.length === 0) {
          setError('请输入分发列表');
          return;
        }
        totalRequiredNFTs = distributionData.reduce((sum, item) => sum + item.quantity, 0);
        
        if (totalRequiredNFTs > selectedNFTs.size) {
          setError(`分发总数量 ${totalRequiredNFTs} 超过已选 NFT 数量 ${selectedNFTs.size}`);
          return;
        }
      } catch (err) {
        setError(err.message);
        return;
      }
    }

    setIsTransferring(true);
    setTransferProgress({ current: 0, total: totalRequiredNFTs });
    setTransferLogs([]);
    setError('');

    // 将已选 NFT 解析为可转移项
    const selectedNFTArray = Array.from(selectedNFTs).map(nftKey => {
      const [walletAddress, tokenId] = nftKey.split('-');
      const nft = nftData.find(n => 
        n.walletAddress.toLowerCase() === walletAddress.toLowerCase() && n.tokenId === tokenId
      );
      const wallet = wallets.find(w => 
        w.address.toLowerCase() === walletAddress.toLowerCase()
      );
      
      // 调试日志
      if (!nft) {
        console.warn(`未找到 NFT: walletAddress=${walletAddress}, tokenId=${tokenId}`);
      }
      if (!wallet) {
        console.warn(`未找到钱包: walletAddress=${walletAddress}`);
        console.log('可用钱包地址:', wallets.map(w => w.address));
      }
      
      return { nft, wallet, nftKey };
    }).filter(item => {
      if (!item.nft || !item.wallet) {
        console.warn(`过滤掉无效项: nft=${!!item.nft}, wallet=${!!item.wallet}, key=${item.nftKey}`);
      }
      return item.nft && item.wallet;
    })
    .sort((a, b) => {
      // 按 tokenId 排序
      const tokenIdA = parseInt(a.nft.tokenId) || 0;
      const tokenIdB = parseInt(b.nft.tokenId) || 0;
      return tokenIdA - tokenIdB;
    });

    // 检查是否有有效 NFT 可转移
    if (selectedNFTArray.length === 0) {
      setIsTransferring(false);
      console.error('调试信息:', {
        selectedNFTs: Array.from(selectedNFTs), 
        nftDataCount: nftData.length,
        walletsCount: wallets.length,
        firstNft: nftData[0],
        firstWallet: wallets[0]
      });
      
      setError(
        `Cannot match selected NFTs with wallets. Selected: ${selectedNFTs.size}, NFT data: ${nftData.length}, wallets: ${wallets.length}`
      );
      return;
    }

    // 如果实际可转移数量少于预期，更新总进度
    const actualTotal = Math.min(totalRequiredNFTs, selectedNFTArray.length);
    setTransferProgress({ current: 0, total: actualTotal });

    let successCount = 0;
    let failCount = 0;
    let currentNFTIndex = 0;
    let processedCount = 0;

    // Process distribution list sequentially
    for (let i = 0; i < distributionData.length; i++) {
      const { address, quantity } = distributionData[i];
      setTransferLogs((prev) => [...prev, `开始分发到 ${address}，数量：${quantity}`]);

      for (let j = 0; j < quantity && currentNFTIndex < selectedNFTArray.length; j++) {
        const { nft, wallet, nftKey } = selectedNFTArray[currentNFTIndex];
        processedCount++;
        currentNFTIndex++;

        try {
          setTransferProgress({ current: processedCount, total: actualTotal });

          const logMessage = `[${processedCount}/${actualTotal}] 转移 ${nft.name}（Token ID: ${nft.tokenId}）从 ${wallet.note || wallet.address} 到 ${address}...`;
          setTransferLogs((prev) => [...prev, logMessage]);

          const tx = await transferNFT(nft, wallet, address);
          let txHash = tx.hash;
          if (waitForConfirmation) {
            const receipt = await tx.wait();
            txHash = receipt.hash;
          }

          successCount++;
          const successMessage = waitForConfirmation
            ? `成功: ${nft.name} -> ${address} | 交易: ${txHash}`
            : `已广播: ${nft.name} -> ${address} | 交易: ${txHash}`;
          setTransferLogs((prev) => [...prev, successMessage]);

          setSelectedNFTs((prev) => {
            const newSelected = new Set(prev);
            newSelected.delete(nftKey);
            return newSelected;
          });
        } catch (err) {
          failCount++;
          const errorMessage = `失败: ${nft.name} -> ${address} | ${err.message}`;
          setTransferLogs((prev) => [...prev, errorMessage]);
          console.error('NFT transfer failed:', err);
        }
      }
    }

    setIsTransferring(false);
    
    const summaryMessage = waitForConfirmation
      ? `\n✅ 转移完成！成功: ${successCount}, 失败: ${failCount}`
      : `\n✅ 广播完成！已广播: ${successCount}, 失败: ${failCount}`;
    setTransferLogs(prev => [...prev, summaryMessage]);
    
    if (successCount > 0) {
      // 刷新 NFT 数据
      setTimeout(() => {
        queryNFTs();
      }, 2000);
    }
  };

  // 已移除本地状态同步逻辑，直接使用 context
  // useEffect(() => {
  //   if (contextProvider) {
  //     setProvider(contextProvider);
  //   }
  // }, [contextProvider]);

  // useEffect(() => {
  //   if (contextRpcUrl) {
  //     setRpcUrl(contextRpcUrl);
  //   }
  // }, [contextRpcUrl]);

  // 检测合约类型
  const detectContractType = async (address) => {
    if (!contextProvider) return null;
    
    try {
      const contract = new ethers.Contract(address, ERC721_ABI, contextProvider);
      
      // 检查是否支持 ERC721
      try {
        const isERC721 = await contract.supportsInterface(ERC721_INTERFACE_ID);
        if (isERC721) return 'ERC721';
      } catch (e) {}

      // 检查是否支持 ERC1155
      try {
        const contract1155 = new ethers.Contract(address, ERC1155_ABI, contextProvider);
        const isERC1155 = await contract1155.supportsInterface(ERC1155_INTERFACE_ID);
        if (isERC1155) return 'ERC1155';
      } catch (e) {}

      return null;
    } catch (err) {
      console.error('Contract type detection failed:', err);
      return null;
    }
  };

  // 获取合约信息
  const getContractInfo = async (address, type) => {
    if (!contextProvider) return null;

    try {
      const contract = new ethers.Contract(address, type === 'ERC721' ? ERC721_ABI : ERC1155_ABI, contextProvider);
      
      if (type === 'ERC721') {
        const [name, symbol] = await Promise.all([
          contract.name().catch(() => 'Unknown'),
          contract.symbol().catch(() => 'Unknown')
        ]);
        return { name, symbol, type };
      } else {
        // ERC1155 一般没有 name/symbol
        return { name: 'ERC1155 Collection', symbol: 'ERC1155', type };
      }
    } catch (err) {
      console.error('Failed to get contract info:', err);
      return null;
    }
  };

  const fetchMetadata = async (uri) => {
    try {
      // 处理 IPFS 链接
      let url = uri;
      if (uri.startsWith('ipfs://')) {
        url = uri.replace('ipfs://', 'https://ipfs.io/ipfs/');
      }
      
      const response = await fetch(url);
      const metadata = await response.json();
      
      // 处理 metadata.image 的 IPFS 链接
      if (metadata.image && metadata.image.startsWith('ipfs://')) {
        metadata.image = metadata.image.replace('ipfs://', 'https://ipfs.io/ipfs/');
      }
      
      return metadata;
    } catch (err) {
      console.error('Failed to fetch metadata:', err);
      return { name: 'Unknown', image: null };
    }
  };

  // 根据链 ID 获取 Alchemy 网络标识
  const getAlchemyNetwork = (chainId) => {
    const networkMap = {
      1: 'eth-mainnet',        // Ethereum Mainnet
      11155111: 'eth-sepolia', // Ethereum Sepolia
      56: 'bnb-mainnet',       // BSC Mainnet
      8453: 'base-mainnet',    // Base Mainnet
      84532: 'base-sepolia',   // Base Sepolia
      137: 'polygon-mainnet',  // Polygon Mainnet
      42161: 'arb-mainnet',    // Arbitrum Mainnet
      10: 'opt-mainnet',       // Optimism Mainnet
    };
    return networkMap[chainId] || null;
  };

  const queryERC721ByRpcFallback = async (contractAddr, walletAddress) => {
    if (!contextProvider) return [];

    try {
      const contract = new ethers.Contract(contractAddr, ERC721_ABI, contextProvider);
      const balance = await contract.balanceOf(walletAddress);
      const balanceNum = Number(balance);
      if (!Number.isFinite(balanceNum) || balanceNum <= 0) {
        return [];
      }

      const MAX_FALLBACK_TOKENS = 200;
      const tokenCount = Math.min(balanceNum, MAX_FALLBACK_TOKENS);
      const fallbackNfts = [];

      for (let i = 0; i < tokenCount; i++) {
        const tokenId = await contract.tokenOfOwnerByIndex(walletAddress, i);
        let metadata = {};
        try {
          const uri = await contract.tokenURI(tokenId);
          if (uri) {
            metadata = await fetchMetadata(uri);
          }
        } catch {
          metadata = {};
        }

        fallbackNfts.push({
          tokenId: tokenId.toString(),
          name: metadata?.name || `Token #${tokenId.toString()}`,
          image: metadata?.image || null,
          description: metadata?.description || '',
          collection: '',
          contractAddress: contractAddr,
          tokenType: 'ERC721',
          balance: '1'
        });
      }

      if (balanceNum > MAX_FALLBACK_TOKENS) {
        console.warn(`RPC fallback token list truncated for ${walletAddress}: ${balanceNum} > ${MAX_FALLBACK_TOKENS}`);
      }

      return fallbackNfts;
    } catch (err) {
      // Non-enumerable ERC721 or unsupported methods will land here.
      console.warn(`RPC fallback query failed for ${walletAddress}:`, err?.message || err);
      return [];
    }
  };

  const queryERC721ByTransferLogsFallback = async (contractAddr, walletList) => {
    if (!contextProvider || !walletList?.length) return [];

    try {
      const transferIface = new ethers.Interface([ERC721_TRANSFER_EVENT]);
      const transferTopic = ethers.id('Transfer(address,address,uint256)');
      const walletTopicMap = new Map(
        walletList.map((w) => [w.address.toLowerCase(), ethers.zeroPadValue(w.address.toLowerCase(), 32)])
      );
      const toTopics = Array.from(walletTopicMap.values());
      const TOPIC_CHUNK_SIZE = 10;
      const topicGroups = [];
      for (let i = 0; i < toTopics.length; i += TOPIC_CHUNK_SIZE) {
        topicGroups.push(toTopics.slice(i, i + TOPIC_CHUNK_SIZE));
      }
      const latestBlock = await contextProvider.getBlockNumber();
      const STEP = 100000;
      const candidateByWallet = new Map(walletList.map((w) => [w.address.toLowerCase(), new Set()]));
      const seenLogs = new Set();

      for (let fromBlock = 0; fromBlock <= latestBlock; fromBlock += STEP) {
        const toBlock = Math.min(latestBlock, fromBlock + STEP - 1);
        for (const groupTopics of topicGroups) {
          const logs = await contextProvider.getLogs({
            address: contractAddr,
            fromBlock,
            toBlock,
            topics: [transferTopic, null, groupTopics]
          });

          for (const log of logs) {
            try {
              const dedupeKey = `${log.transactionHash}-${log.index}`;
              if (seenLogs.has(dedupeKey)) continue;
              seenLogs.add(dedupeKey);

              const parsed = transferIface.parseLog(log);
              const to = String(parsed.args?.to || '').toLowerCase();
              const tokenId = parsed.args?.tokenId?.toString();
              if (!to || !tokenId) continue;
              const set = candidateByWallet.get(to);
              if (set) set.add(tokenId);
            } catch {
              // ignore unparsable logs
            }
          }
        }
      }

      const contract = new ethers.Contract(contractAddr, ERC721_ABI, contextProvider);
      const verified = [];

      for (const wallet of walletList) {
        const addrLc = wallet.address.toLowerCase();
        const tokenIds = Array.from(candidateByWallet.get(addrLc) || []);
        for (const tokenId of tokenIds) {
          try {
            const owner = await contract.ownerOf(tokenId);
            if (String(owner).toLowerCase() !== addrLc) continue;

            let metadata = {};
            try {
              const uri = await contract.tokenURI(tokenId);
              if (uri) metadata = await fetchMetadata(uri);
            } catch {
              metadata = {};
            }

            verified.push({
              walletAddress: wallet.address,
              walletNote: wallet.note || '',
              tokenId,
              name: metadata?.name || `Token #${tokenId}`,
              image: metadata?.image || null,
              metadata: {
                name: metadata?.name || `Token #${tokenId}`,
                description: metadata?.description || '',
                image: metadata?.image || null
              },
              contractType: 'ERC721'
            });
          } catch {
            // ignore tokens that fail owner verification
          }
        }
      }

      return verified;
    } catch (err) {
      console.warn('ERC721 transfer-log fallback failed:', err?.message || err);
      return [];
    }
  };

  // 使用 Alchemy API 查询指定合约在钱包中的 NFT
  const queryNFTsByAlchemy = async (contractAddress, walletAddress, retryCount = 0, alchemyNetworkOverride = null) => {
    const MAX_RETRIES = 3; // 最多重试 3 次
    const RETRY_DELAY = 3000; // 每次延迟 3 秒
    
    try {
      // 校验 RPC 连接
      if (!contextProvider) {
        throw new Error('请先连接 RPC');
      }
      
      let alchemyNetwork = alchemyNetworkOverride;
      if (!alchemyNetwork) {
        const network = await contextProvider.getNetwork();
        const chainId = Number(network.chainId);
        // 根据 chainId 获取 Alchemy 网络标识
        alchemyNetwork = getAlchemyNetwork(chainId);
      }
      if (!alchemyNetwork) {
        throw new Error('当前链不支持 Alchemy NFT 查询');
      }
      
      // Alchemy NFT API：查询指定合约 NFT
      if (!isAlchemyConfigured) {
        throw new Error('未配置 Alchemy API Key，请在下方输入或在 .env.local 设置 VITE_ALCHEMY_API_KEY');
      }
      const alchemyUrl = `https://${alchemyNetwork}.g.alchemy.com/v2/${alchemyApiKey}/getNFTs/?owner=${walletAddress}&contractAddresses[]=${contractAddress}&withMetadata=true&limit=100`;
      
      const response = await fetch(alchemyUrl, {
        headers: {
          'Accept': 'application/json'
        }
      });
      
      // 命中 429 时按重试策略等待
      if (response.status === 429 && retryCount < MAX_RETRIES) {
        const waitTime = RETRY_DELAY * (retryCount + 1); // 线性退避
        console.warn(`触发限流，${waitTime/1000}秒后重试 (${retryCount + 1}/${MAX_RETRIES})...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        return queryNFTsByAlchemy(contractAddress, walletAddress, retryCount + 1, alchemyNetworkOverride);
      }
      
      if (!response.ok) {
        throw new Error(`Alchemy API 请求失败: ${response.status} ${response.statusText}`);
      }
      
      const data = await response.json();
      
      if (data.ownedNfts && data.ownedNfts.length > 0) {
        const nftResults = data.ownedNfts.map(nft => {
          // 处理图片 URL，优先兼容 IPFS
          let imageUrl = null;
          
          // 优先使用 Alchemy 返回的 media gateway
          if (nft.media && nft.media.length > 0 && nft.media[0].gateway) {
            imageUrl = nft.media[0].gateway;
          } else if (nft.metadata?.image) {
            imageUrl = nft.metadata.image;
            // 若为 IPFS，转为可访问网关链接
            if (imageUrl.startsWith('ipfs://')) {
              const hash = imageUrl.replace('ipfs://', '');
              // 默认使用 Cloudflare IPFS 网关
              imageUrl = `https://cloudflare-ipfs.com/ipfs/${hash}`;
            }
          } else if (nft.media && nft.media.length > 0 && nft.media[0].raw) {
            imageUrl = nft.media[0].raw;
            // raw 字段也可能是 ipfs://
            if (imageUrl.startsWith('ipfs://')) {
              const hash = imageUrl.replace('ipfs://', '');
              imageUrl = `https://cloudflare-ipfs.com/ipfs/${hash}`;
            }
          }

          const normalizedTokenType = String(
            nft?.id?.tokenMetadata?.tokenType
            || nft?.contract?.tokenType
            || nft?.tokenType
            || ''
          ).toUpperCase();

          return {
            tokenId: nft.id.tokenId,
            name: nft.title || nft.metadata?.name || `Token #${nft.id.tokenId}`,
            image: imageUrl,
            description: nft.description || nft.metadata?.description,
            collection: nft.contract?.name || nft.contractMetadata?.name,
            contractAddress: nft.contract?.address,
            tokenType: normalizedTokenType || 'ERC721',
            balance: nft.balance
          };
        });
        
        return nftResults;
      } else {
        return [];
      }
      
    } catch (err) {
      console.error('Alchemy API 查询失败:', err);
      setError(`Alchemy API 查询失败: ${err.message}

可能原因：
1. RPC 连接异常
2. API Key 无效或已过期
3. 合约地址或钱包地址无效
4. 该钱包确实没有此合约 NFT
5. API 触发限流

建议：
1. 检查网络连接
2. 验证 API Key 是否正确
3. 确认合约地址和钱包地址是否正确
4. 稍后重试`);
      return [];
    }
  };

  const queryERC721NFTs = async (contractAddr) => {
    if (!isAlchemyConfigured) {
      setError('未配置 Alchemy API Key，请在下方输入或在 .env.local 设置 VITE_ALCHEMY_API_KEY');
      return [];
    }

    const selectedWalletList = wallets.filter((wallet) => selectedWallets.has(wallet.address));
    if (selectedWalletList.length === 0) {
      return [];
    }

    const startTime = Date.now();
    const network = await contextProvider.getNetwork();
    const chainId = Number(network.chainId);
    const alchemyNetwork = getAlchemyNetwork(chainId);
    if (!alchemyNetwork) {
      throw new Error(`当前链 ${chainId} 不支持 Alchemy NFT 查询`);
    }
    const BATCH_SIZE = NFT_QUERY_CONCURRENCY;
    const BATCH_DELAY = NFT_QUERY_BATCH_DELAY_MS;
    const results = [];
    const diagnosticsMap = new Map(
      selectedWalletList.map((wallet) => [
        wallet.address.toLowerCase(),
        {
          walletAddress: wallet.address,
          walletNote: wallet.note || '',
          alchemyCount: 0,
          rpcFallbackCount: 0,
          transferLogFallbackCount: 0,
          finalCount: 0,
          queryPath: [],
          error: ''
        }
      ])
    );

    setQueryProgress({ current: 0, total: selectedWalletList.length });

    for (let i = 0; i < selectedWalletList.length; i += BATCH_SIZE) {
      const batch = selectedWalletList.slice(i, i + BATCH_SIZE);
      const batchPromises = batch.map(async (wallet) => {
        const walletKey = wallet.address.toLowerCase();
        const current = diagnosticsMap.get(walletKey) || {
          walletAddress: wallet.address,
          walletNote: wallet.note || '',
          alchemyCount: 0,
          rpcFallbackCount: 0,
          transferLogFallbackCount: 0,
          finalCount: 0,
          queryPath: [],
          error: ''
        };

        try {
          const alchemyResults = await queryNFTsByAlchemy(contractAddr, wallet.address, 0, alchemyNetwork);
          current.alchemyCount = alchemyResults?.length || 0;
          if (!current.queryPath.includes('alchemy')) current.queryPath.push('alchemy');

          let nftResults = alchemyResults;
          if (!nftResults || nftResults.length === 0) {
            const rpcFallbackResults = await queryERC721ByRpcFallback(contractAddr, wallet.address);
            current.rpcFallbackCount = rpcFallbackResults?.length || 0;
            if (!current.queryPath.includes('rpc_fallback')) current.queryPath.push('rpc_fallback');
            nftResults = rpcFallbackResults;
          }

          current.finalCount = nftResults?.length || 0;
          diagnosticsMap.set(walletKey, current);

          return nftResults.map((nft) => ({
            walletAddress: wallet.address,
            walletNote: wallet.note || '',
            tokenId: nft.tokenId,
            name: nft.name,
            image: nft.image,
            metadata: {
              name: nft.name,
              description: nft.description,
              image: nft.image
            },
            contractType: 'ERC721',
            permalink: nft.permalink
          }));
        } catch (err) {
          current.error = err?.message || String(err);
          diagnosticsMap.set(walletKey, current);
          return [];
        }
      });

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults.flat());

      const currentProgress = Math.min(i + BATCH_SIZE, selectedWalletList.length);
      setQueryProgress({ current: currentProgress, total: selectedWalletList.length });

      if (i + BATCH_SIZE < selectedWalletList.length) {
        await new Promise((resolve) => setTimeout(resolve, BATCH_DELAY));
      }
    }

    setQueryProgress({ current: 0, total: 0 });

    try {
      const walletsFound = new Set(results.map((item) => item.walletAddress.toLowerCase()));
      const needReconcile =
        selectedWalletList.length <= 100 && walletsFound.size < selectedWalletList.length;

      if (needReconcile) {
        const missingWallets = selectedWalletList.filter(
          (w) => !walletsFound.has(w.address.toLowerCase())
        );
        const fallbackResults = await queryERC721ByTransferLogsFallback(contractAddr, missingWallets);

        if (fallbackResults.length > 0) {
          const seen = new Set(results.map((n) => `${n.walletAddress.toLowerCase()}-${String(n.tokenId)}`));
          fallbackResults.forEach((nft) => {
            const key = `${nft.walletAddress.toLowerCase()}-${String(nft.tokenId)}`;
            const walletKey = nft.walletAddress.toLowerCase();
            const current = diagnosticsMap.get(walletKey);
            if (current) {
              current.transferLogFallbackCount += 1;
              if (!current.queryPath.includes('transfer_logs_fallback')) {
                current.queryPath.push('transfer_logs_fallback');
              }
              diagnosticsMap.set(walletKey, current);
            }
            if (!seen.has(key)) {
              seen.add(key);
              results.push(nft);
            }
          });
        }
      }
    } catch (reconcileError) {
      console.warn('ERC721 reconcile fallback skipped:', reconcileError?.message || reconcileError);
    }

    const countByWallet = new Map();
    results.forEach((item) => {
      const walletKey = item.walletAddress.toLowerCase();
      countByWallet.set(walletKey, (countByWallet.get(walletKey) || 0) + 1);
    });

    selectedWalletList.forEach((wallet) => {
      const walletKey = wallet.address.toLowerCase();
      const current = diagnosticsMap.get(walletKey);
      if (!current) return;
      current.finalCount = countByWallet.get(walletKey) || 0;
      diagnosticsMap.set(walletKey, current);
    });

    setWalletDiagnostics(
      selectedWalletList
        .map((wallet) => diagnosticsMap.get(wallet.address.toLowerCase()))
        .filter(Boolean)
    );

    const endTime = Date.now();
    const duration = ((endTime - startTime) / 1000).toFixed(2);
    console.log(`ERC721 query completed in ${duration}s, found ${results.length} NFTs`);

    return results;
  };

  // 查询ERC1155 NFTs（简化版本，需要知道tokenId）
  const queryERC1155NFTs = async (contractAddr) => {
    if (!isAlchemyConfigured) {
      setError('未配置 Alchemy API Key，请在下方输入或在 .env.local 设置 VITE_ALCHEMY_API_KEY');
      return [];
    }

    const selectedWalletList = wallets.filter(wallet => selectedWallets.has(wallet.address));

    if (selectedWalletList.length === 0) {
      return [];
    }

    const network = await contextProvider.getNetwork();
    const chainId = Number(network.chainId);
    const alchemyNetwork = getAlchemyNetwork(chainId);
    if (!alchemyNetwork) {
      throw new Error(`当前链 ${chainId} 不支持 Alchemy NFT 查询`);
    }

    const BATCH_SIZE = NFT_QUERY_CONCURRENCY;
    const BATCH_DELAY = NFT_QUERY_BATCH_DELAY_MS;
    const results = [];
    const diagnosticsMap = new Map(
      selectedWalletList.map((wallet) => [
        wallet.address.toLowerCase(),
        {
          walletAddress: wallet.address,
          walletNote: wallet.note || '',
          alchemyCount: 0,
          rpcFallbackCount: 0,
          transferLogFallbackCount: 0,
          finalCount: 0,
          queryPath: ['alchemy'],
          error: ''
        }
      ])
    );
    setQueryProgress({ current: 0, total: selectedWalletList.length });

    const parseAmount = (rawAmount) => {
      if (rawAmount == null) return 1;
      try {
        return Number(BigInt(rawAmount));
      } catch {
        const parsed = Number(rawAmount);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
      }
    };

    for (let i = 0; i < selectedWalletList.length; i += BATCH_SIZE) {
      const batch = selectedWalletList.slice(i, i + BATCH_SIZE);

      const batchPromises = batch.map(async (wallet) => {
        const walletKey = wallet.address.toLowerCase();
        const current = diagnosticsMap.get(walletKey);
        try {
          const nftResults = await queryNFTsByAlchemy(contractAddr, wallet.address, 0, alchemyNetwork);
          if (current) {
            current.alchemyCount = nftResults?.length || 0;
            diagnosticsMap.set(walletKey, current);
          }

          const mappedResults = nftResults
            .filter((nft) => (nft.tokenType || '').toUpperCase() === 'ERC1155')
            .map((nft) => ({
              walletAddress: wallet.address,
              walletNote: wallet.note || '',
              tokenId: nft.tokenId,
              name: nft.name,
              image: nft.image,
              metadata: {
                name: nft.name,
                description: nft.description,
                image: nft.image
              },
              contractType: 'ERC1155',
              amount: parseAmount(nft.balance)
            }));
          if (current) {
            current.finalCount = mappedResults.length;
            diagnosticsMap.set(walletKey, current);
          }
          return mappedResults;
        } catch (err) {
          console.error(`ERC1155 query failed for ${wallet.address}:`, err.message);
          if (current) {
            current.error = err?.message || String(err);
            diagnosticsMap.set(walletKey, current);
          }
          return [];
        }
      });

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults.flat());

      const currentProgress = Math.min(i + BATCH_SIZE, selectedWalletList.length);
      setQueryProgress({ current: currentProgress, total: selectedWalletList.length });

      if (i + BATCH_SIZE < selectedWalletList.length) {
        await new Promise(resolve => setTimeout(resolve, BATCH_DELAY));
      }
    }

    setQueryProgress({ current: 0, total: 0 });
    setWalletDiagnostics(
      selectedWalletList
        .map((wallet) => diagnosticsMap.get(wallet.address.toLowerCase()))
        .filter(Boolean)
    );
    return results;
  };



  const queryNFTs = async () => {
    if (!contextProvider) {
      setError('Please connect RPC first');
      return;
    }

    if (!contractAddress || !ethers.isAddress(contractAddress)) {
      setError('Please enter a valid contract address');
      return;
    }

    if (wallets.length === 0) {
      setError('Please import wallets first');
      return;
    }

    if (selectedWallets.size === 0) {
      setError('Please select at least one wallet');
      return;
    }

    setIsLoading(true);
    setError('');
    setNftData([]);
    setWalletDiagnostics([]);

    try {
      const detectedType = await detectContractType(contractAddress);
      let effectiveType = detectedType;
      if (!effectiveType) {
        // Some proxy/non-standard NFT contracts do not expose supportsInterface reliably.
        // Fallback: try querying ERC721 path first, then ERC1155.
        console.warn('Contract type detection failed, fallback to adaptive query mode.');
        effectiveType = 'ERC721';
      }

      setContractType(effectiveType);

      const info = await getContractInfo(contractAddress, effectiveType);
      setContractInfo(info || {
        name: 'NFT Collection',
        symbol: effectiveType,
        type: effectiveType
      });

      let nfts = effectiveType === 'ERC1155'
        ? await queryERC1155NFTs(contractAddress)
        : await queryERC721NFTs(contractAddress);

      if (nfts.length === 0 && !detectedType) {
        nfts = await queryERC1155NFTs(contractAddress);
        if (nfts.length > 0) {
          setContractType('ERC1155');
        }
      }

      setNftData(nfts);

      if (nfts.length === 0) {
        setError(`No ${effectiveType} NFTs found for selected wallets.`);
      }
    } catch (err) {
      console.error('NFT query failed:', err);
      setError(`NFT query failed: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleNFT = (nftKey) => {
    const newSelected = new Set(selectedNFTs);
    if (newSelected.has(nftKey)) {
      newSelected.delete(nftKey);
    } else {
      newSelected.add(nftKey);
    }
    setSelectedNFTs(newSelected);
  };

  const selectAllForWallet = (walletAddress) => {
    const newSelected = new Set(selectedNFTs);
    nftData
      .filter(nft => nft.walletAddress === walletAddress)
      .forEach(nft => {
        const key = `${nft.walletAddress}-${nft.tokenId}`;
        newSelected.add(key);
      });
    setSelectedNFTs(newSelected);
  };

  const deselectAllForWallet = (walletAddress) => {
    const newSelected = new Set(selectedNFTs);
    nftData
      .filter(nft => nft.walletAddress === walletAddress)
      .forEach(nft => {
        const key = `${nft.walletAddress}-${nft.tokenId}`;
        newSelected.delete(key);
      });
    setSelectedNFTs(newSelected);
  };

  const selectAllNFTs = () => {
    const newSelected = new Set();
    nftData.forEach(nft => {
      const key = `${nft.walletAddress}-${nft.tokenId}`;
      newSelected.add(key);
    });
    setSelectedNFTs(newSelected);
  };

  const deselectAllNFTs = () => {
    setSelectedNFTs(new Set());
  };

  // 按钱包分组 NFT 数据
  const groupedNFTs = useMemo(() => {
    const groups = {};
    nftData.forEach(nft => {
      if (!groups[nft.walletAddress]) {
        groups[nft.walletAddress] = {
          address: nft.walletAddress,
          note: nft.walletNote,
          nfts: []
        };
      }
      groups[nft.walletAddress].nfts.push(nft);
    });
    return groups;
  }, [nftData]);

  // RPC 连接成功回调
  const handleRpcConnect = useCallback((url, newProvider, networkName) => {
    setContextProvider(newProvider);
    setContextRpcUrl(url);
    localStorage.setItem('lastRpcUrl', url);
    setShowRpcModal(false);
  }, [setContextProvider, setContextRpcUrl]);

  return (
    <div className="container mx-auto px-6 pt-12 pb-6 min-h-screen">
      <div className="bg-white rounded-lg shadow-lg p-6">
                  <h1 className="text-2xl font-bold text-gray-900 mb-6 flex items-center">
          <Package className="w-6 h-6 mr-2" />
          NFT 归集与分发管理
        </h1>

        {/* API状态显示 */}
        <div className={`mb-6 p-4 rounded-lg ${isAlchemyConfigured ? 'bg-green-50' : 'bg-red-50'}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600">NFT API:</span>
              <span className={`text-sm font-semibold ${isAlchemyConfigured ? 'text-green-700' : 'text-red-700'}`}>
                Alchemy API ({isAlchemyConfigured ? 'Configured' : 'Not configured'})
              </span>
              {isAlchemyConfigured ? (
                <CheckCircle2 className="w-4 h-4 text-green-500" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-500" />
              )}
            </div>
            <div className="text-xs text-gray-500">
              {isAlchemyConfigured
                ? 'API key is configured (local input takes priority, then .env.local).'
                : 'Please enter Alchemy API key below or set VITE_ALCHEMY_API_KEY in .env.local.'}
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <input
              type="password"
              value={alchemyApiKeyInput}
              onChange={(e) => setAlchemyApiKeyInput(e.target.value)}
              placeholder="Enter Alchemy API key (stored in this browser localStorage only)"
              className="flex-1 px-3 py-2 border border-gray-300 rounded text-sm text-gray-900 bg-white"
            />
            <button
              type="button"
              onClick={() => setAlchemyApiKeyInput('')}
              className="px-3 py-2 border border-gray-300 rounded text-sm text-gray-700 hover:bg-gray-100"
            >
              清空
            </button>
          </div>
        </div>

        {/* RPC设置区域 */}
        <div className="mb-6 p-4 bg-gray-50 rounded-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600">RPC 连接:</span>
              <span className="text-sm font-mono text-gray-900">
                {contextRpcUrl || 'Not connected'}
              </span>
              {currentNetwork && (
                <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs font-semibold">
                  {currentNetwork.name} (Chain ID: {currentNetwork.chainId})
                </span>
              )}
              {contextProvider && (
                <CheckCircle2 className="w-4 h-4 text-green-500" />
              )}
            </div>
            <button
              onClick={() => setShowRpcModal(true)}
              className="flex items-center px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
            >
              <Settings className="w-4 h-4 mr-1" />
              设置 RPC
            </button>
          </div>
        </div>



        {/* 合约地址查询 */}
        <div className="mb-6">
          <div className="flex gap-4">
            <div className="flex-1">
              <input
                type="text"
                value={contractAddress}
                onChange={(e) => setContractAddress(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-lg text-gray-900"
                placeholder="输入 NFT 合约地址（支持 ERC721 和 ERC1155）"
              />
            </div>
            <button
              onClick={queryNFTs}
              disabled={isLoading || selectedWallets.size === 0}
              className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <Search className="w-4 h-4 mr-2" />
              )}
              {isLoading && queryProgress.total > 0 
                ? `查询中 (${queryProgress.current}/${queryProgress.total})` 
                : isLoading 
                ? '查询中...' 
                : '查询 NFT'}
            </button>

          </div>
        </div>

        {/* 钱包分组选择 */}
        {wallets && wallets.length > 0 && (
          <div className="mb-6 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-900 flex items-center">
                <Wallet className="w-5 h-5 mr-2" />
                选择查询钱包 ({selectedWallets.size}/{wallets.length})
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={selectAllWallets}
                  className="px-3 py-1 bg-blue-500 text-white rounded text-sm hover:bg-blue-600"
                >
                  全选
                </button>
                <button
                  onClick={deselectAllWallets}
                  className="px-3 py-1 bg-red-500 text-white rounded text-sm hover:bg-red-600"
                >
                  清空
                </button>
              </div>
            </div>
            
            {/* 按分组选择 */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                按分组选择钱包
              </label>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {groups.filter(g => g !== 'all').map(group => {
                  const groupWallets = wallets.filter(w => (w.group || '未分组') === group);
                  const isGroupFullySelected = groupWallets.every(w => selectedWallets.has(w.address));
                  const isGroupPartiallySelected = groupWallets.some(w => selectedWallets.has(w.address)) && !isGroupFullySelected;
                  const selectedCount = groupWallets.filter(w => selectedWallets.has(w.address)).length;
                  
                  return (
                    <label key={group} className="flex items-center p-3 border border-gray-200 rounded cursor-pointer hover:bg-gray-50">
                      <input
                        type="checkbox"
                        checked={isGroupFullySelected}
                        ref={checkbox => {
                          if (checkbox) checkbox.indeterminate = isGroupPartiallySelected;
                        }}
                        onChange={() => toggleGroupSelection(group)}
                        className="mr-3 w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <div className="flex justify-between items-center w-full">
                        <span className="text-sm font-medium text-gray-900">{group}</span>
                        <span className="text-xs text-gray-500">
                          {selectedCount}/{groupWallets.length}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
            
            {/* Wallet selection status */}
            <div className="text-sm text-gray-600 bg-white p-2 rounded">
              {selectedWallets.size === 0 && "No wallet selected"}
              {selectedWallets.size > 0 && (
                <div>
                  Selected <span className="font-semibold text-blue-600">{selectedWallets.size}</span> wallets
                  {selectedWallets.size < wallets.length && (
                    <span className="ml-2 text-gray-500">
                      ({wallets.length - selectedWallets.size} remaining)
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Contract info */}
        {contractInfo && (
          <div className="mb-6 p-4 bg-blue-50 rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-gray-900">{contractInfo.name}</h3>
                <p className="text-sm text-gray-600">
                  {contractInfo.symbol} ({contractInfo.type})
                </p>
              </div>
              <div className="text-sm text-gray-600">
                Found {nftData.length} NFTs
              </div>
            </div>
          </div>
        )}

        {/* Error display */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-red-500 mr-2" />
              <span className="text-red-700">{error}</span>
            </div>
          </div>
        )}

        {/* NFT selection and actions */}
        {nftData.length > 0 && (
          <>
            {/* NFT 选择控制 */}
            <div className="mb-4 flex justify-between items-center">
              <div className="flex gap-2">
                <button
                  onClick={selectAllNFTs}
                  className="px-3 py-1 bg-green-100 text-green-700 rounded text-sm hover:bg-green-200"
                >
                  全选 NFT
                </button>
                <button
                  onClick={deselectAllNFTs}
                  className="px-3 py-1 bg-red-100 text-red-700 rounded text-sm hover:bg-red-200"
                >
                  取消全选
                </button>
              </div>
              <div className="text-sm text-gray-600">
                已选：{selectedNFTs.size} / {nftData.length}
              </div>
            </div>

            {/* 归集/分发操作 */}
            {selectedNFTs.size > 0 && (
              <div className="mb-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
                <h3 className="font-semibold text-gray-900 mb-4 flex items-center">
                  <ArrowRightLeft className="w-5 h-5 mr-2" />
                  NFT 归集/分发
                </h3>
                
                <div className="space-y-4">
                  {/* 模式 */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      模式
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <button
                        onClick={() => setMode('collect')}
                        className={`flex-1 px-4 py-2 rounded text-sm font-medium transition-colors ${
                          mode === 'collect'
                            ? 'bg-blue-500 text-white'
                            : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                        }`}
                      >
                        归集
                      </button>
                      <button
                        onClick={() => setMode('distribute')}
                        className={`flex-1 px-4 py-2 rounded text-sm font-medium transition-colors ${
                          mode === 'distribute'
                            ? 'bg-green-500 text-white'
                            : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                        }`}
                      >
                        分发
                      </button>
                    </div>
                  </div>

                  {/* 目标输入 */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {mode === 'collect' ? '归集目标钱包' : '分发列表'}
                    </label>
                    
                    {mode === 'collect' ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={targetAddress}
                          onChange={(e) => setTargetAddress(e.target.value)}
                          placeholder="0x..."
                          className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 placeholder-gray-400"
                        />
                        <select
                          value={targetAddress}
                          onChange={(e) => setTargetAddress(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 bg-white"
                        >
                          <option value="" className="text-gray-500">或选择已有钱包</option>
                          {wallets.map(wallet => (
                            <option key={wallet.address} value={wallet.address} className="text-gray-900">
                              {wallet.note || `${wallet.address.slice(0, 8)}...${wallet.address.slice(-6)}`}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <textarea
                          value={distributionList}
                          onChange={(e) => setDistributionList(e.target.value)}
                          placeholder="请输入分发列表，每行一条：地址,数量&#10;示例：&#10;0x1234...5678,3&#10;0xabcd...efgh,2&#10;0x9876...4321,1"
                          className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 placeholder-gray-400 resize-vertical"
                          rows="6"
                        />
                        <div className="text-xs text-gray-500">
                          <strong>格式：</strong>每行一条，格式为 <code>地址,数量</code>。
                          <br />
                          NFT 将按 tokenId 顺序分发。
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 操作摘要 */}
                <div className="mt-3 p-3 bg-white rounded border text-sm">
                  {mode === 'collect' ? (
                    <p className="text-blue-700">
                      <strong>归集模式：</strong>将选中的 {selectedNFTs.size} 个 NFT 从不同钱包归集到目标钱包
                    </p>
                  ) : (
                    (() => {
                      try {
                        const distributionData = parseDistributionList(distributionList);
                        const totalRequired = distributionData.reduce((sum, item) => sum + item.quantity, 0);
                        const isValid = totalRequired <= selectedNFTs.size;
                        
                        return (
                          <div className={isValid ? "text-green-700" : "text-red-700"}>
                            <p><strong>分发模式：</strong>按 Token ID 顺序分发</p>
                            <p>- 目标地址：{distributionData.length} 个</p>
                            <p>- 需要数量：{totalRequired} 个 NFT</p>
                            <p>- 已选数量：{selectedNFTs.size} 个 NFT</p>
                            {!isValid && <p className="text-red-600 font-medium">数量超过已选 NFT</p>}
                            {isValid && totalRequired > 0 && <p className="text-green-600 font-medium">分发计划有效</p>}
                          </div>
                        );
                      } catch (err) {
                        return (
                          <div className="text-gray-700">
                            <p><strong>分发模式：</strong>按 Token ID 顺序将 NFT 分发到多个地址</p>
                            <p>- 已选数量：{selectedNFTs.size} 个 NFT</p>
                            {distributionList.trim() && <p className="text-orange-600">分发列表格式错误：{err.message}</p>}
                          </div>
                        );
                      }
                    })()
                  )}
                </div>

                <div className="mt-3 p-3 bg-white rounded border text-sm">
                  <label className="flex items-center gap-2 text-gray-800">
                    <input
                      type="checkbox"
                      checked={waitForConfirmation}
                      disabled={isTransferring}
                      onChange={(e) => setWaitForConfirmation(e.target.checked)}
                      className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                    />
                    <span>等待链上确认（默认关闭）</span>
                  </label>
                  {!waitForConfirmation && (
                    <p className="mt-2 text-xs text-amber-700">
                      当前为快速模式：仅广播交易，不等待确认，速度更快。
                    </p>
                  )}
                </div>

                {/* 执行按钮 */}
                <div className="mt-4 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                  <div className="text-sm text-gray-600 order-2 sm:order-1">
                    {isTransferring && (
                      <span>进度：{transferProgress.current} / {transferProgress.total}</span>
                    )}
                  </div>
                  <button
                    onClick={batchTransferNFTs}
                    disabled={isTransferring || selectedNFTs.size === 0 || (mode === 'collect' ? !targetAddress : !distributionList.trim())}
                    className={`w-full sm:w-auto px-6 py-3 rounded font-medium transition-colors order-1 sm:order-2 ${
                      isTransferring || selectedNFTs.size === 0 || (mode === 'collect' ? !targetAddress : !distributionList.trim())
                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                        : mode === 'collect'
                        ? 'bg-blue-500 text-white hover:bg-blue-600'
                        : 'bg-green-500 text-white hover:bg-green-600'
                    }`}
                  >
                    {isTransferring ? (
                      <>
                        <div className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                        {mode === 'collect' ? '归集中...' : '分发中...'}
                      </>
                    ) : (
                      <>
                        {mode === 'collect' ? '开始归集' : '开始分发'}
                      </>
                    )}
                  </button>
                </div>

                {/* 转账日志 */}
                {transferLogs.length > 0 && (
                  <div className="mt-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
                    <div className="flex justify-between items-center mb-3">
                      <h4 className="font-medium text-gray-900 flex items-center">
                        <History className="w-4 h-4 mr-2" />
                        操作日志
                      </h4>
                      {isTransferring && (
                        <div className="flex items-center text-sm text-blue-600">
                          <div className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mr-2"></div>
                          运行中（{transferProgress.current}/{transferProgress.total}）
                        </div>
                      )}
                    </div>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {transferLogs.map((log, index) => (
                        <div 
                          key={index} 
                          className={`text-sm p-2 rounded ${
                            log.includes('成功') || log.includes('已广播') ? 'bg-green-100 text-green-800' :
                            log.includes('失败') ? 'bg-red-100 text-red-800' :
                            log.includes('开始') || log.includes('转移') ? 'bg-blue-100 text-blue-800' :
                            'bg-white text-gray-700'
                          }`}
                        >
                          {log}
                        </div>
                      ))}
                    </div>
                    {!isTransferring && transferLogs.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-gray-200">
                        <button
                          onClick={() => setTransferLogs([])}
                          className="text-sm text-gray-500 hover:text-gray-700"
                        >
                          清空日志
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* NFT list */}
        {nftData.length > 0 && (
          <div className="space-y-6">
            {Object.values(groupedNFTs).map(group => (
              <div key={group.address} className="border border-gray-200 rounded-lg p-4">
                <div className="flex justify-between items-center mb-4">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {group.note || 'Unnamed Wallet'}
                    </h3>
                    <p className="text-sm text-gray-600 font-mono">
                      {group.address}
                    </p>
                    <p className="text-sm text-gray-500">
                      {group.nfts.length} NFTs
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => selectAllForWallet(group.address)}
                      className="px-3 py-1 bg-blue-100 text-blue-700 rounded text-sm hover:bg-blue-200"
                    >
                      钱包内全选
                    </button>
                    <button
                      onClick={() => deselectAllForWallet(group.address)}
                      className="px-3 py-1 bg-gray-100 text-gray-700 rounded text-sm hover:bg-gray-200"
                    >
                      取消选择
                    </button>
                  </div>
                </div>

                {/* NFT grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                  {group.nfts.map(nft => {
                    const nftKey = `${nft.walletAddress}-${nft.tokenId}`;
                    const isSelected = selectedNFTs.has(nftKey);
                    
                    return (
                      <div
                        key={nftKey}
                        className={`relative border-2 rounded-lg p-2 cursor-pointer transition-all ${
                          isSelected 
                            ? 'border-blue-500 bg-blue-50' 
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                        onClick={() => toggleNFT(nftKey)}
                      >
                        {/* Selection checkbox */}
                        <div className="absolute top-2 right-2 z-10">
                          <div className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
                            isSelected 
                              ? 'bg-blue-500 border-blue-500' 
                              : 'bg-white border-gray-300'
                          }`}>
                            {isSelected && <Check className="w-3 h-3 text-white" />}
                          </div>
                        </div>

                        {/* NFT image */}
                        <div className="aspect-square mb-2 bg-gray-100 rounded overflow-hidden relative">
                          {nft.image ? (
                            <>
                              <img
                                src={nft.image}
                                alt={nft.name}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  console.log('Image failed, trying fallback gateways:', nft.image);
                                  
                                  // If image is IPFS, try fallback gateways
                                  if (nft.image.includes('/ipfs/')) {
                                    const hash = nft.image.split('/ipfs/')[1];
                                    const backupGateways = [
                                      `https://gateway.pinata.cloud/ipfs/${hash}`,
                                      `https://ipfs.io/ipfs/${hash}`,
                                      `https://dweb.link/ipfs/${hash}`,
                                      `https://nftstorage.link/ipfs/${hash}`
                                    ];
                                    
                                    let currentGateway = 0;
                                    const tryNextGateway = () => {
                                      if (currentGateway < backupGateways.length) {
                                        console.log(`Trying fallback gateway ${currentGateway + 1}:`, backupGateways[currentGateway]);
                                        e.target.src = backupGateways[currentGateway];
                                        currentGateway++;
                                      } else {
                                        // All gateways failed, show placeholder
                                          console.log('All fallback gateways failed');
                                        e.target.style.display = 'none';
                                        const placeholder = e.target.parentNode.querySelector('.image-placeholder');
                                        if (placeholder) {
                                          placeholder.style.display = 'flex';
                                        }
                                      }
                                    };
                                    
                                    e.target.onerror = tryNextGateway;
                                    tryNextGateway();
                                  } else {
                                    // Non-IPFS: directly show placeholder
                                    e.target.style.display = 'none';
                                    const placeholder = e.target.parentNode.querySelector('.image-placeholder');
                                    if (placeholder) {
                                      placeholder.style.display = 'flex';
                                    }
                                  }
                                }}
                                onLoad={(e) => {
                                  console.log('Image loaded:', e.target.src);
                                  const placeholder = e.target.parentNode.querySelector('.image-placeholder');
                                  if (placeholder) {
                                    placeholder.style.display = 'none';
                                  }
                                }}
                                style={{ display: 'block' }}
                              />
                              <div className="image-placeholder w-full h-full flex flex-col items-center justify-center absolute top-0 left-0 bg-gray-100" style={{ display: 'none' }}>
                                <ImageIcon className="w-8 h-8 text-gray-400 mb-1" />
                                <span className="text-xs text-gray-500">Load failed</span>
                              </div>
                            </>
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center">
                              <ImageIcon className="w-8 h-8 text-gray-400 mb-1" />
                              <span className="text-xs text-gray-500">No image</span>
                            </div>
                          )}
                        </div>

                        {/* NFT info */}
                        <div className="text-center">
                          <p className="text-xs font-medium text-gray-900 truncate">
                            {nft.name}
                          </p>
                          {/* Hide meaningless token IDs */}
                          {(() => {
                            const tokenId = nft.tokenId;
                            // Filter rules:
                            // 1. non-empty
                            // 2. not all-zero
                            // 3. not long hex-like
                            // 4. not 0x000... style
                            if (!tokenId) return null;
                            
                            const isZeroId = /^0+$/.test(tokenId); // all zero
                            const isLongHexId = tokenId.length > 10 || tokenId.startsWith('0x'); // long hex-like
                            const isAllZeroLong = /^0x0+$/.test(tokenId); // 0x + zeros
                            
                            if (isZeroId || isLongHexId || isAllZeroLong) {
                              return null;
                            }
                            
                            return (
                              <p className="text-xs text-gray-500">
                                #{tokenId}
                              </p>
                            );
                          })()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

      </div>

      {/* RPC modal */}
      <RpcModal 
        isOpen={showRpcModal} 
        onClose={() => setShowRpcModal(false)}
        currentRpcUrl={contextRpcUrl}
        onConnect={handleRpcConnect}
      />
    </div>
  );
};

export default NFTManager; 


