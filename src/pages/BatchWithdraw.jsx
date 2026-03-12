import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle, RefreshCw, Settings, Key, Trash2, Upload, Wallet } from 'lucide-react';
import CryptoJS from 'crypto-js';
import { 
  generateRandomAmount as safeGenerateRandomAmount, 
  calculateAmountRange, 
  isValidAmount 
} from '../utils/precision';
import { fetchPublicIp } from '../utils/publicIp';

// API鐘舵€佸父閲?
const API_STATUS = {
    UNCONFIGURED: 'unconfigured',
    VALIDATING: 'validating',
    VALID: 'valid',
    INVALID: 'invalid'
};

// API鍩虹URL
const getBaseUrl = () => {
    if (import.meta.env.DEV) {
        return '/binance-api';
    }
    return '/api/binance';
};

const PROXY_IP_ENDPOINT = '/proxy-ip';

const buildSignedQuery = (params) => (
    Object.entries(params)
        .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
        .join('&')
);

const parseJsonSafe = async (response) => {
    const raw = await response.text();
    if (!raw) return {};
    try {
        return JSON.parse(raw);
    } catch {
        throw new Error(`Server returned non-JSON response (HTTP ${response.status})`);
    }
};

// 鏍煎紡鍖栨椂闂村嚱鏁?
const formatTime = (date) => {
    return date.toLocaleTimeString('zh-CN', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
};

const BatchWithdraw = () => {
    // API鐩稿叧鐘舵€?
    const [apiStatus, setApiStatus] = useState(API_STATUS.UNCONFIGURED);
    const [apiError, setApiError] = useState('');
    const [showApiConfig, setShowApiConfig] = useState(false);
    const [apiConfig, setApiConfig] = useState(() => {
        try {
            const savedConfig = window.sessionStorage.getItem('binance_api_config');
            return savedConfig ? JSON.parse(savedConfig) : {
                apiKey: '',
                secretKey: ''
            };
        } catch {
            return {
                apiKey: '',
                secretKey: ''
            };
        }
    });

    // 甯佺鍜岀綉缁滅姸鎬?
    const [availableCoins, setAvailableCoins] = useState([]);
    const [networkOptions, setNetworkOptions] = useState({});
    const [coin, setCoin] = useState('');
    const [network, setNetwork] = useState('');

    // 鍩虹鐘舵€?
    const [addresses, setAddresses] = useState('');
    const [baseAmount, setBaseAmount] = useState('');
    const [amountRange, setAmountRange] = useState({ min: '0', max: '0' });
    const [minDelay, setMinDelay] = useState(10);
    const [maxDelay, setMaxDelay] = useState(30);
    const [isProcessing, setIsProcessing] = useState(false);
    const [logs, setLogs] = useState([]);
    const [systemLogs, setSystemLogs] = useState(() => {
        try {
            const savedLogs = window.localStorage.getItem('system_logs');
            return savedLogs ? JSON.parse(savedLogs) : [];
        } catch {
            return [];
        }
    });
    const [randomStart, setRandomStart] = useState(100000);
    const [randomEnd, setRandomEnd] = useState(999999);
    const [balance, setBalance] = useState(null);
    const [isCheckingBalance, setIsCheckingBalance] = useState(false);
    const [publicIp, setPublicIp] = useState('');
    const [proxyIp, setProxyIp] = useState('');
    const [isLoadingIp, setIsLoadingIp] = useState(false);
    const [ipError, setIpError] = useState('');
    const [ipCopied, setIpCopied] = useState(false);

    const buildApiErrorMessage = (payload, fallback) => {
        const code = payload?.code;
        const msg = payload?.msg || payload?.message || fallback || 'Request failed';

        if (code === -2015 || /Invalid API-key, IP, or permissions/i.test(msg)) {
            return [
                `${msg}${code !== undefined ? ` (code: ${code})` : ''}`,
                proxyIp ? `Binance sees proxy egress IP: ${proxyIp}` : 'Binance sees the proxy/container egress IP (not always your browser IP).',
                'Check API key whitelist against that IP, and ensure Withdraw permission is enabled.'
            ].join('\n');
        }

        return code !== undefined ? `${msg} (code: ${code})` : msg;
    };

    const requestBinance = async ({ path, method = 'GET', params = {}, config = apiConfig, body }) => {
        const query = { ...params };
        if (config?.secretKey) {
            query.timestamp = Date.now();
            query.recvWindow = 5000;
            const queryStringForSign = buildSignedQuery(query);
            query.signature = CryptoJS.HmacSHA256(queryStringForSign, config.secretKey).toString();
        }

        const queryString = buildSignedQuery(query);
        const url = `${getBaseUrl()}${path}${queryString ? `?${queryString}` : ''}`;
        const response = await fetch(url, {
            method,
            headers: {
                ...(config?.apiKey ? { 'X-MBX-APIKEY': config.apiKey } : {}),
                ...(body ? { 'Content-Type': 'application/json' } : {})
            },
            ...(body ? { body: JSON.stringify(body) } : {})
        });
        const payload = await parseJsonSafe(response);

        if (!response.ok) {
            throw new Error(buildApiErrorMessage(payload, 'Binance API request failed'));
        }
        if (payload?.code && payload.code !== 0) {
            throw new Error(buildApiErrorMessage(payload, 'Binance API business error'));
        }

        return payload;
    };

    // 娣诲姞绯荤粺鏃ュ織
    const addSystemLog = (type, message, details = '') => {
        const newLog = {
            type,
            message,
            details,
            timestamp: formatTime(new Date())
        };
        setSystemLogs(prev => [newLog, ...prev]);
    };

    // 鑾峰彇鍙彁甯佸竵绉嶅拰缃戠粶
    const fetchAvailableCoins = async (config = apiConfig) => {
        if (!config.apiKey || !config.secretKey) return;

        try {
            const balanceData = await requestBinance({
                path: '/api/v3/account',
                config
            });
            const coinConfigData = await requestBinance({
                path: '/sapi/v1/capital/config/getall',
                config
            });

            const balances = (balanceData.balances || [])
                .filter((item) => isValidAmount(item.free))
                .map((item) => item.asset);

            const coins = {};
            coinConfigData.forEach((item) => {
                if (balances.includes(item.coin) && item.networkList?.length) {
                    coins[item.coin] = item.networkList
                        .filter((networkItem) => networkItem.withdrawEnable)
                        .map((networkItem) => ({
                            value: networkItem.network,
                            label: `${networkItem.name} (${networkItem.network})`
                        }));
                }
            });

            const nextAvailableCoins = Object.keys(coins).filter((item) => coins[item].length > 0);
            setAvailableCoins(nextAvailableCoins);
            setNetworkOptions(coins);

            if (nextAvailableCoins.length > 0) {
                const nextCoin = (!coin || !nextAvailableCoins.includes(coin)) ? nextAvailableCoins[0] : coin;
                setCoin(nextCoin);
                const nextNetworks = coins[nextCoin] || [];
                const hasCurrentNetwork = nextNetworks.some((item) => item.value === network);
                setNetwork(hasCurrentNetwork ? network : (nextNetworks[0]?.value || ''));
            } else {
                setCoin('');
                setNetwork('');
            }

            addSystemLog(
                'success',
                'Loaded withdrawable coins',
                `Count: ${nextAvailableCoins.length}\nCoins: ${nextAvailableCoins.join(', ')}`
            );
        } catch (error) {
            addSystemLog('error', 'Failed to load withdrawable coins', error.message);
        }
    };

    const loadPublicIp = async () => {
        setIsLoadingIp(true);
        setIpError('');
        try {
            const [browserIp, proxiedIpResp] = await Promise.all([
                fetchPublicIp(),
                fetch(PROXY_IP_ENDPOINT)
            ]);
            const proxiedIpData = await parseJsonSafe(proxiedIpResp);
            setPublicIp(browserIp || '');
            setProxyIp(proxiedIpData?.ip || '');
        } catch (error) {
            setPublicIp('');
            setProxyIp('');
            setIpError(error.message || 'Failed to load IP info');
        } finally {
            setIsLoadingIp(false);
        }
    };

    const copyPublicIp = async () => {
        const ipToCopy = proxyIp || publicIp;
        if (!ipToCopy) return;
        try {
            await navigator.clipboard.writeText(ipToCopy);
            setIpCopied(true);
            setTimeout(() => setIpCopied(false), 1500);
        } catch {
            setIpCopied(false);
        }
    };

    // 淇濆瓨绯荤粺鏃ュ織鍒發ocalStorage
    useEffect(() => {
        try {
            window.localStorage.setItem('system_logs', JSON.stringify(systemLogs));
        } catch (error) {
            console.error('Failed to save logs:', error);
        }
    }, [systemLogs]);

    useEffect(() => {
        loadPublicIp();
    }, []);

    // 褰撳竵绉嶆敼鍙樻椂鏇存柊缃戠粶閫夐」
    useEffect(() => {
        const options = networkOptions[coin] || [];
        if (options.length === 0) {
            setNetwork('');
            setBalance(null);
            return;
        }
        const keepCurrentNetwork = options.some((item) => item.value === network);
        if (!keepCurrentNetwork) {
            setNetwork(options[0].value);
        }
        setBalance(null);
    }, [coin, networkOptions, network]);

    // 璁＄畻閲戦鑼冨洿锛堜娇鐢ㄧ簿搴﹀畨鍏ㄧ殑璁＄畻锛?
    useEffect(() => {
        if (isValidAmount(baseAmount)) {
            const range = calculateAmountRange(baseAmount, randomStart, randomEnd);
            setAmountRange(range);
        } else {
            setAmountRange({ min: '0', max: '0' });
        }
    }, [baseAmount, randomStart, randomEnd]);

    // 鏂囦欢涓婁紶澶勭悊鍑芥暟
    const handleFileUpload = (event) => {
        const file = event.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const content = e.target.result;
                setAddresses(content);
                addSystemLog('info', '文件上传成功', '已导入地址列表');
            };
            reader.readAsText(file);
        }
    };

    // 鐢熸垚闅忔満閲戦锛堜娇鐢ㄧ簿搴﹀畨鍏ㄧ殑璁＄畻锛?
    const generateRandomAmount = (base) => {
        return safeGenerateRandomAmount(base, randomStart, randomEnd);
    };

    // 鐢熸垚鎻愬竵ID
    const generateWithdrawOrderId = () => {
        const timestamp = Date.now();
        const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
        return `W${timestamp}${random}`;
    };

    // 楠岃瘉鍦板潃
    const validateAddress = (address) => {
        return address.trim().length > 0;
    };
    // API楠岃瘉鍑芥暟
    const validateApiConfig = async (config) => {
        setApiStatus(API_STATUS.VALIDATING);
        setApiError('');
        addSystemLog('info', 'Validating Binance API config', 'Checking API key and permissions...');

        try {
            const [statusData, restrictionsData] = await Promise.all([
                requestBinance({ path: '/sapi/v1/account/status', config }),
                requestBinance({ path: '/sapi/v1/account/apiRestrictions', config })
            ]);

            setApiStatus(API_STATUS.VALID);
            addSystemLog('success', 'API validation passed', JSON.stringify(statusData, null, 2));
            addSystemLog('info', 'API permissions', JSON.stringify(restrictionsData, null, 2));

            await fetchAvailableCoins(config);
            return true;
        } catch (error) {
            setApiStatus(API_STATUS.INVALID);
            const errorMessage = error.message === 'Failed to fetch'
                ? 'Network request failed. Check connection and proxy settings.'
                : error.message;
            setApiError(errorMessage);
            addSystemLog('error', 'API validation failed', errorMessage);
            return false;
        }
    };

    // 浣欓鏌ヨ鍑芥暟
    const checkBalance = async () => {
        if (!apiConfig.apiKey || !apiConfig.secretKey) {
            addSystemLog('error', 'Config error', 'Please configure API first');
            return;
        }

        setIsCheckingBalance(true);
        addSystemLog('info', 'Checking balance', 'Coin: ' + coin);

        try {
            const data = await requestBinance({ path: '/api/v3/account' });
            const coinBalance = (data.balances || []).find((item) => item.asset === coin);
            if (coinBalance) {
                setBalance(coinBalance.free);
                addSystemLog('success', 'Balance loaded', coin + ' available: ' + coinBalance.free);
            } else {
                addSystemLog('error', 'Balance not found', 'No balance found for ' + coin);
            }
        } catch (error) {
            addSystemLog('error', 'Balance query failed', error.message);
            setBalance(null);
        } finally {
            setIsCheckingBalance(false);
        }
    };

    // 澶勭悊鎻愪氦
    const handleSubmit = async (e) => {
        e.preventDefault();
        
        if (!apiConfig.apiKey || !apiConfig.secretKey) {
            addSystemLog('error', '配置错误', '请先配置 API');
            return;
        }

        if (!isValidAmount(baseAmount)) {
            addSystemLog('error', '参数错误', '无效的基础金额');
            return;
        }

        if (!coin || !network) {
            addSystemLog('error', 'Config error', 'Please select coin and network');
            return;
        }

        if (randomStart >= randomEnd || randomStart < 0 || randomEnd > 999999) {
            addSystemLog('error', 'Config error', 'Invalid random range settings');
            return;
        }

        if (minDelay < 0 || maxDelay < 0 || minDelay > maxDelay) {
            addSystemLog('error', '参数错误', '延迟范围设置无效');
            return;
        }

        setIsProcessing(true);
        setLogs([]);

        const addressList = addresses.trim().split('\n').filter(addr => addr.trim());
        
        if (addressList.length === 0) {
            addSystemLog('error', '参数错误', '地址列表为空');
            setIsProcessing(false);
            return;
        }

        const normalizeAddressKey = (addr) => (
            /^0x[0-9a-fA-F]{40}$/.test(addr) ? addr.toLowerCase() : addr
        );
        const seenAddressKeys = new Set();
        const duplicatedAddresses = [];
        for (const rawAddress of addressList) {
            const key = normalizeAddressKey(rawAddress.trim());
            if (seenAddressKeys.has(key)) {
                duplicatedAddresses.push(rawAddress.trim());
            } else {
                seenAddressKeys.add(key);
            }
        }
        if (duplicatedAddresses.length > 0) {
            addSystemLog(
                'error',
                '地址校验失败',
                '发现重复地址 ' + duplicatedAddresses.length + ' 个，请去重后再提交\\n' + duplicatedAddresses.join('\\n')
            );
            setIsProcessing(false);
            return;
        }

        const invalidAddresses = addressList.filter(addr => !validateAddress(addr.trim()));
        if (invalidAddresses.length > 0) {
            addSystemLog('error', '地址校验失败', 
                '发现 ' + invalidAddresses.length + ' 个无效地址:\\n' + invalidAddresses.join('\\n')
            );
            setIsProcessing(false);
            return;
        }

        addSystemLog('info', 'Batch processing started', 'Total addresses: ' + addressList.length);

        for (let i = 0; i < addressList.length; i++) {
            const address = addressList[i].trim();
            const amount = generateRandomAmount(baseAmount);
            const withdrawOrderId = generateWithdrawOrderId();

            try {
                const params = {
                    coin,
                    network,
                    address,
                    amount,
                    withdrawOrderId
                };

                addSystemLog('info', 'Processing withdraw', 'Item ' + (i + 1) + '/' + addressList.length + '\nAddress: ' + address + '\nAmount: ' + amount + ' ' + coin);

                const data = await requestBinance({
                    path: '/sapi/v1/capital/withdraw/apply',
                    method: 'POST',
                    params
                });

                addSystemLog('success', 'Withdraw success #' + (i + 1),
                    `Order ID: ${withdrawOrderId}\n` +
                    `Address: ${address}\n` +
                    `Amount: ${amount} ${coin}\n` +
                    `Network: ${network}\n` +
                    `Tx ID: ${data.id}\n` +
                    `Response: ${JSON.stringify(data, null, 2)}`
                );

                if (i < addressList.length - 1) {
                    const delay = Math.random() * (maxDelay - minDelay) * 1000 + minDelay * 1000;
                    addSystemLog('info', 'Waiting next transfer', 'Delay ' + (delay/1000).toFixed(1) + 's');
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
            } catch (error) {
                addSystemLog('error', 'Withdraw failed #' + (i + 1), error.message);
            }
        }

        setIsProcessing(false);
        addSystemLog('info', 'Batch processing completed', 'Processed count: ' + addressList.length);
    };

    // API鐘舵€佹樉绀虹粍浠?
    const ApiStatus = () => {
        const clearApiConfig = () => {
            if (window.confirm('确定要清除 API 配置吗？')) {
                window.sessionStorage.removeItem('binance_api_config');
                setApiConfig({ apiKey: '', secretKey: '' });
                setApiStatus(API_STATUS.UNCONFIGURED);
                setApiError('');
                addSystemLog('info', 'API config cleared');
            }
        };

        const getStatusDisplay = () => {
            switch (apiStatus) {
                case API_STATUS.VALIDATING:
                    return (
                        <div className="flex items-center gap-2">
                            <RefreshCw size={16} className="animate-spin text-black" />
                            <span className="text-black">验证中...</span>
                        </div>
                    );
                case API_STATUS.VALID:
                    return (
                        <div className="flex items-center gap-2">
                            <CheckCircle size={16} className="text-green-500" />
                            <span className="text-black">API可用</span>
                        </div>
                    );
                case API_STATUS.INVALID:
                    return (
                        <div className="flex flex-col">
                            <div className="flex items-center gap-2">
                                <AlertCircle size={16} className="text-red-500" />
                                <span className="text-black">API无效</span>
                            </div>
                            {apiError && (
                                <span className="text-xs text-red-500">{apiError}</span>
                            )}
                        </div>
                    );
                default:
                    return (
                        <div className="flex items-center gap-2">
                            <Key size={16} className="text-black" />
                            <span className="text-black">未配置 API</span>
                        </div>
                    );
            }
        };

        return (
            <div className="flex items-center gap-4">
                {getStatusDisplay()}
                {apiConfig.apiKey && (
                    <button
                        onClick={clearApiConfig}
                        className="text-sm text-red-500 hover:text-red-600"
                    >
                        清除配置
                    </button>
                )}
            </div>
        );
    };

    const getCoinSelectPlaceholder = () => {
        if (apiStatus === API_STATUS.UNCONFIGURED) return '请先配置 API';
        if (apiStatus === API_STATUS.VALIDATING) return 'API 验证中...';
        if (apiStatus === API_STATUS.INVALID) return 'API 无效，请重新配置';
        return '无可提币币种（检查余额/提币权限）';
    };

    // API 配置弹窗
    const APIConfigModal = ({ show, onClose }) => {
        const [tempConfig, setTempConfig] = useState({
            apiKey: apiConfig.apiKey || '',
            secretKey: apiConfig.secretKey || ''
        });
        const [isValidating, setIsValidating] = useState(false);

        const handleSave = async () => {
            setIsValidating(true);

            const normalizedConfig = {
                apiKey: (tempConfig.apiKey || '').trim(),
                secretKey: (tempConfig.secretKey || '').trim()
            };

            if (await validateApiConfig(normalizedConfig)) {
                window.sessionStorage.setItem('binance_api_config', JSON.stringify(normalizedConfig));
                setApiConfig(normalizedConfig);
                onClose();
            }

            setIsValidating(false);
        };

        if (!show) return null;

        return (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                <div className="bg-white rounded-lg p-6 w-96">
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-xl font-bold text-black">API 配置</h2>
                        <button 
                            onClick={onClose}
                            className="text-black hover:text-gray-700"
                        >
                            ×
                        </button>
                    </div>
                    <div className="space-y-4">
                        <div>
                            <label className="block mb-2 text-black">API Key</label>
                            <input
                                type="text"
                                value={tempConfig.apiKey}
                                onChange={(e) => setTempConfig({
                                    ...tempConfig,
                                    apiKey: e.target.value
                                })}
                                className="w-full p-2 border rounded font-mono text-sm text-black"
                                placeholder="输入 API Key"
                            />
                        </div>
                        <div>
                            <label className="block mb-2 text-black">Secret Key</label>
                            <input
                                type="password"
                                value={tempConfig.secretKey}
                                onChange={(e) => setTempConfig({
                                    ...tempConfig,
                                    secretKey: e.target.value
                                })}
                                className="w-full p-2 border rounded font-mono text-sm text-black"
                                placeholder="输入 Secret Key"
                            />
                        </div>
                        {apiError && (
                            <div className="text-sm text-red-500 bg-red-50 p-2 rounded">
                                {apiError}
                            </div>
                        )}
                        <div className="flex flex-col gap-2 text-sm text-black">
                            <p>Security notes:</p>
                            <ul className="list-disc pl-4 space-y-1">
                                <li>Ensure this API key has withdrawal permission enabled.</li>
                                <li>Whitelist the Binance proxy egress IP shown above.</li>
                                <li>定期更换 API 密钥</li>
                            </ul>
                        </div>
                        <div className="pt-4 flex gap-2 justify-end">
                            <button
                                onClick={onClose}
                                className="px-4 py-2 border rounded hover:bg-gray-50 text-black"
                                disabled={isValidating}
                            >
                                取消
                            </button>
                            <button
                                onClick={handleSave}
                                disabled={isValidating}
                                className={`px-4 py-2 text-white rounded flex items-center gap-2
                                    ${isValidating 
                                        ? 'bg-gray-400 cursor-not-allowed' 
                                        : 'bg-blue-500 hover:bg-blue-600'}`}
                            >
                                {isValidating && <RefreshCw size={16} className="animate-spin" />}
                                {isValidating ? 'Validating...' : 'Save & Validate'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    // 系统日志组件
    const SystemLogs = () => {
        const clearSystemLogs = () => {
            if (window.confirm('确定要清除所有系统日志吗？')) {
                setSystemLogs([]);
                window.localStorage.removeItem('system_logs');
            }
        };

        const getLogIcon = (type) => {
            switch (type) {
                case 'success':
                    return <CheckCircle size={16} className="text-green-500" />;
                case 'error':
                    return <AlertCircle size={16} className="text-red-500" />;
                default:
                    return <RefreshCw size={16} className="text-blue-500" />;
            }
        };

        return (
            <div className="mt-8">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-lg font-bold text-black">系统日志</h2>
                    <button
                        onClick={clearSystemLogs}
                        className="flex items-center gap-1 text-sm text-red-500 hover:text-red-600"
                    >
                        <Trash2 size={14} />
                        清除日志
                    </button>
                </div>
                <div className="border rounded-lg overflow-hidden">
                    <div className="h-96 overflow-y-auto p-4 space-y-2 bg-gray-50">
                        {systemLogs.map((log, index) => (
                            <div
                                key={index}
                                className="flex items-start gap-2 text-sm border-b pb-2"
                            >
                                <div className="mt-1">{getLogIcon(log.type)}</div>
                                <div className="flex-1 text-black">
                                    <div className="flex items-center gap-2">
                                        <span className="font-medium">{log.message}</span>
                                        <span className="text-gray-500 text-xs">{log.timestamp}</span>
                                    </div>
                                    {log.details && (
                                        <pre className="mt-1 text-xs text-gray-600 whitespace-pre-wrap font-mono">
                                            {log.details}
                                        </pre>
                                    )}
                                </div>
                            </div>
                        ))}
                        {systemLogs.length === 0 && (
                            <div className="text-center text-gray-500 py-4">
                                暂无日志
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    };
    // 主渲染
    return (
        <div className="container mx-auto p-4 max-w-4xl">
            <div className="flex justify-between items-center mb-8">
                <h1 className="text-2xl font-bold text-black">币安批量提币工具</h1>
                <div className="flex items-center gap-4">
                    <div className="text-gray-600 flex items-center gap-3 text-sm">
                        <div className="font-mono">
                            浏览器出口 IP: {isLoadingIp ? 'loading...' : (publicIp || '-')}
                        </div>
                        <div className="font-mono">
                            Binance 代理出口 IP: {isLoadingIp ? 'loading...' : (proxyIp || '-')}
                        </div>
                        <button
                            type="button"
                            onClick={loadPublicIp}
                            className="p-1 rounded border border-gray-300 hover:bg-gray-100 disabled:opacity-60"
                            disabled={isLoadingIp}
                            title="刷新 IP"
                        >
                            <RefreshCw size={14} className={isLoadingIp ? 'animate-spin' : ''} />
                        </button>
                        <button
                            type="button"
                            onClick={copyPublicIp}
                            className="px-2 py-1 rounded border border-gray-300 hover:bg-gray-100 disabled:opacity-60"
                            disabled={!(proxyIp || publicIp)}
                            title="复制 IP"
                        >
                            {ipCopied ? '已复制' : '复制'}
                        </button>
                    </div>
                    <ApiStatus />
                    <button
                        onClick={() => setShowApiConfig(true)}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
                    >
                        <Settings size={16} />
                        API 配置
                    </button>
                </div>
            </div>
            {ipError && (
                <div className="mb-4 p-2 rounded bg-yellow-50 border border-yellow-200 text-yellow-700 text-sm">
                    IP 诊断失败: {ipError}
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                        <label className="block mb-2 text-black">地址列表</label>
                        <div className="flex flex-col gap-2">
                            <textarea
                                value={addresses}
                                onChange={(e) => setAddresses(e.target.value)}
                                className="w-full h-40 p-2 border rounded font-mono text-sm text-black"
                                placeholder="每行一个地址"
                                disabled={isProcessing}
                            />
                            <div className="flex items-center gap-2">
                                <input
                                    type="file"
                                    accept=".txt"
                                    onChange={handleFileUpload}
                                    className="hidden"
                                    id="address-file"
                                    disabled={isProcessing}
                                />
                                <label
                                    htmlFor="address-file"
                                    className="flex items-center gap-1 px-3 py-1 bg-gray-100 text-gray-700 rounded cursor-pointer hover:bg-gray-200"
                                >
                                    <Upload size={14} />
                                    导入地址
                                </label>
                                <span className="text-xs text-gray-500">
                                    {addresses && `${addresses.trim().split('\n').length} 个地址`}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div>
                            <label className="block mb-2 text-black">币种和网络</label>
                            <div className="grid grid-cols-2 gap-4">
                                <select
                                    value={coin}
                                    onChange={(e) => setCoin(e.target.value)}
                                    className="p-2 border rounded text-black"
                                    disabled={isProcessing || availableCoins.length === 0}
                                >
                                    {availableCoins.length === 0 ? (
                                        <option value="">{getCoinSelectPlaceholder()}</option>
                                    ) : (
                                        availableCoins.map((coin) => (
                                            <option key={coin} value={coin}>{coin}</option>
                                        ))
                                    )}
                                </select>
                                <select
                                    value={network}
                                    onChange={(e) => setNetwork(e.target.value)}
                                    className="p-2 border rounded text-black"
                                    disabled={isProcessing || !networkOptions[coin]}
                                >
                                    {networkOptions[coin]?.map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div>
                            <div className="flex justify-between items-center mb-2">
                                <label className="text-black">基础金额</label>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={checkBalance}
                                        disabled={isCheckingBalance || isProcessing || !coin}
                                        className="flex items-center gap-1 text-sm text-blue-500 hover:text-blue-600"
                                    >
                                        <Wallet size={14} />
                                        查询余额
                                    </button>
                                    {balance !== null && (
                                        <span className="text-sm text-gray-500">
                                            可用: {balance} {coin}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <input
                                type="number"
                                value={baseAmount}
                                onChange={(e) => setBaseAmount(e.target.value)}
                                className="w-full p-2 border rounded text-black"
                                placeholder="输入基础金额"
                                disabled={isProcessing}
                                step="0.00000001"
                            />
                        </div>

                        <div>
                            <label className="block mb-2 text-black">随机数范围 (6位)</label>
                            <div className="grid grid-cols-2 gap-4">
                                <input
                                    type="number"
                                    value={randomStart}
                                    onChange={(e) => setRandomStart(parseInt(e.target.value) || 0)}
                                    className="p-2 border rounded text-black"
                                    placeholder="最小值"
                                    min="0"
                                    max="999999"
                                    disabled={isProcessing}
                                />
                                <input
                                    type="number"
                                    value={randomEnd}
                                    onChange={(e) => setRandomEnd(parseInt(e.target.value) || 0)}
                                    className="p-2 border rounded text-black"
                                    placeholder="最大值"
                                    min="0"
                                    max="999999"
                                    disabled={isProcessing}
                                />
                            </div>
                            <div className="mt-2 text-sm text-gray-500">
                                实际金额范围: {amountRange.min} - {amountRange.max} {coin}
                            </div>
                        </div>

                        <div>
                            <label className="block mb-2 text-black">延迟范围 (秒)</label>
                            <div className="grid grid-cols-2 gap-4">
                                <input
                                    type="number"
                                    value={minDelay}
                                    onChange={(e) => setMinDelay(parseInt(e.target.value) || 0)}
                                    className="p-2 border rounded text-black"
                                    placeholder="最小延迟"
                                    min="1"
                                    disabled={isProcessing}
                                />
                                <input
                                    type="number"
                                    value={maxDelay}
                                    onChange={(e) => setMaxDelay(parseInt(e.target.value) || 0)}
                                    className="p-2 border rounded text-black"
                                    placeholder="最大延迟"
                                    min="1"
                                    disabled={isProcessing}
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={isProcessing || apiStatus !== API_STATUS.VALID}
                            className={`w-full py-2 px-4 rounded text-white flex items-center justify-center gap-2
                                ${isProcessing || apiStatus !== API_STATUS.VALID
                                    ? 'bg-gray-400 cursor-not-allowed'
                                    : 'bg-blue-500 hover:bg-blue-600'
                                }`}
                        >
                            {isProcessing && <RefreshCw size={16} className="animate-spin" />}
                            {isProcessing ? '处理中...' : '开始处理'}
                        </button>
                    </div>
                </div>
            </form>

            <SystemLogs />
            <APIConfigModal show={showApiConfig} onClose={() => setShowApiConfig(false)} />
        </div>
    );
};

export default BatchWithdraw;



