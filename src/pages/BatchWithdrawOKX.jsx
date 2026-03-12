import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle, RefreshCw, Settings, Key, Trash2, Upload, Wallet } from 'lucide-react';
import CryptoJS from 'crypto-js';
import { 
  generateRandomAmount as safeGenerateRandomAmount, 
  calculateAmountRange, 
  isValidAmount,
  compareAmount,
  BigNumber
} from '../utils/precision';
import { fetchPublicIp } from '../utils/publicIp';

// API状态常量
const API_STATUS = {
    UNCONFIGURED: 'unconfigured',
    VALIDATING: 'validating',
    VALID: 'valid',
    INVALID: 'invalid'
};

// API基础URL
const getBaseUrl = () => {
    if (import.meta.env.DEV) {
        return '/okx-api';
    }
    return '/api/okx';
};

// 格式化时间
const formatTime = (date) => {
    return date.toLocaleTimeString('zh-CN', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
};

const BatchWithdrawOKX = () => {
    // API相关状态
    const [apiStatus, setApiStatus] = useState(API_STATUS.UNCONFIGURED);
    const [apiError, setApiError] = useState('');
    const [showApiConfig, setShowApiConfig] = useState(false);
    const [apiConfig, setApiConfig] = useState(() => {
        try {
            const savedConfig = window.sessionStorage.getItem('okx_api_config');
            return savedConfig ? JSON.parse(savedConfig) : {
                apiKey: '',
                secretKey: '',
                passphrase: ''
            };
        } catch {
            return {
                apiKey: '',
                secretKey: '',
                passphrase: ''
            };
        }
    });

    // 币种和网络状态
    const [availableCoins, setAvailableCoins] = useState([]);
    const [networkOptions, setNetworkOptions] = useState({});
    const [coin, setCoin] = useState('');
    const [network, setNetwork] = useState('');

    // 基础状态
    const [addresses, setAddresses] = useState('');
    const [baseAmount, setBaseAmount] = useState('');
    const [amountRange, setAmountRange] = useState({ min: '0', max: '0' });
    const [minDelay, setMinDelay] = useState(10);
    const [maxDelay, setMaxDelay] = useState(30);
    const [isProcessing, setIsProcessing] = useState(false);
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
    const [isLoadingIp, setIsLoadingIp] = useState(false);
    const [ipError, setIpError] = useState('');
    const [ipCopied, setIpCopied] = useState(false);

    // 添加系统日志
    const addSystemLog = (type, message, details = '') => {
        const newLog = {
            type,
            message,
            details,
            timestamp: formatTime(new Date())
        };
        setSystemLogs(prev => [newLog, ...prev]);
    };
    // API请求头生成
    const getHeaders = (method, path, body = '', config = apiConfig) => {
        const timestamp = new Date().toISOString();
        const message = timestamp + method + path + body;
        const sign = CryptoJS.HmacSHA256(message, config.secretKey).toString(CryptoJS.enc.Base64);
        
        return {
            'OK-ACCESS-KEY': config.apiKey,
            'OK-ACCESS-SIGN': sign,
            'OK-ACCESS-TIMESTAMP': timestamp,
            'OK-ACCESS-PASSPHRASE': config.passphrase,
            'Content-Type': 'application/json'
        };
    };

    // 获取可提币币种和网络
    const fetchAvailableCoins = async (config = apiConfig) => {
        try {
            // 获取资金账户余额
            const fundingBalanceResponse = await fetch(
                `${getBaseUrl()}/api/v5/asset/balances`,
                { headers: getHeaders('GET', '/api/v5/asset/balances', '', config) }
            );

            // 获取币种信息（包括网络）
            const currencyResponse = await fetch(
                `${getBaseUrl()}/api/v5/asset/currencies`,
                { headers: getHeaders('GET', '/api/v5/asset/currencies', '', config) }
            );

            // 获取提币币种
            const withdrawalCurrencyResponse = await fetch(
                `${getBaseUrl()}/api/v5/asset/currencies`,
                { headers: getHeaders('GET', '/api/v5/asset/currencies', '', config) }
            );

            const [fundingBalanceData, currencyData, withdrawalCurrencyData] = await Promise.all([
                fundingBalanceResponse.json(),
                currencyResponse.json(),
                withdrawalCurrencyResponse.json()
            ]);

            if (!fundingBalanceData.data || !currencyData.data || !withdrawalCurrencyData.data) {
                throw new Error('获取数据失败');
            }

            // 过滤有余额的币种（使用精度安全的比较）
            const balances = fundingBalanceData.data.filter(b => isValidAmount(b.availBal));
            const coins = {};

            // 遍历提币币种信息
            withdrawalCurrencyData.data.forEach(item => {
                // 检查是否有余额
                const hasBalance = balances.some(b => b.ccy === item.ccy);
                if (hasBalance) {
                    // 如果是新币种，初始化数组
                    if (!coins[item.ccy]) {
                        coins[item.ccy] = [];
                    }
                    
                    // 只添加可提现的网络
                    if (item.canWd === true || item.canWd === '1') {
                        coins[item.ccy].push({
                            value: item.chain,
                            label: `${item.chain} (费用:${item.minFee} ${item.ccy})`,
                            fee: item.minFee,
                            minWd: item.minWd,
                            maxWd: item.maxWd,
                            ccy: item.ccy
                        });
                    }
                }
            });

            // 过滤掉没有可用提现网络的币种
            const availableCoins = Object.keys(coins).filter(ccy => coins[ccy].length > 0);
            
            setAvailableCoins(availableCoins);
            setNetworkOptions(coins);
            
            if (availableCoins.length > 0) {
                const nextCoin = (!coin || !availableCoins.includes(coin))
                    ? availableCoins[0]
                    : coin;
                setCoin(nextCoin);

                const nextNetworks = coins[nextCoin] || [];
                if (nextNetworks.length > 0) {
                    const keepCurrentNetwork = nextNetworks.some((item) => item.value === network);
                    if (!keepCurrentNetwork) {
                        setNetwork(nextNetworks[0].value);
                    }
                } else {
                    setNetwork('');
                }
            } else {
                setCoin('');
                setNetwork('');
            }

            addSystemLog('success', '获取币种信息成功', 
                `可用币种: ${availableCoins.join(', ')}\n` +
                `网络详情:\n${availableCoins.map(ccy => 
                    `${ccy}: ${coins[ccy].map(n => n.label).join(', ')}`
                ).join('\n')}`
            );

        } catch (error) {
            addSystemLog('error', '获取币种信息失败', error.message);
        }
    };

    const loadPublicIp = async () => {
        setIsLoadingIp(true);
        setIpError('');
        try {
            const ip = await fetchPublicIp();
            setPublicIp(ip);
        } catch (error) {
            setPublicIp('');
            setIpError(error.message || '获取公网 IP 失败');
        } finally {
            setIsLoadingIp(false);
        }
    };

    const copyPublicIp = async () => {
        if (!publicIp) return;
        try {
            await navigator.clipboard.writeText(publicIp);
            setIpCopied(true);
            setTimeout(() => setIpCopied(false), 1500);
        } catch {
            setIpCopied(false);
        }
    };

    // 验证API配置
    const validateApiConfig = async (config) => {
        setApiStatus(API_STATUS.VALIDATING);
        setApiError('');

        try {
            const response = await fetch(
                `${getBaseUrl()}/api/v5/account/config`,
                {
                    headers: getHeaders('GET', '/api/v5/account/config', '', config)
                }
            );

            const data = await response.json();
            
            if (data.code === '0') {
                setApiStatus(API_STATUS.VALID);
                addSystemLog('success', 'API验证成功');
                await fetchAvailableCoins(config);
                return true;
            } else {
                throw new Error(data.msg || '验证失败');
            }
        } catch (error) {
            setApiStatus(API_STATUS.INVALID);
            setApiError(error.message);
            addSystemLog('error', 'API验证失败', error.message);
            return false;
        }
    };

    useEffect(() => {
        loadPublicIp();
    }, []);

    // 余额查询
    const checkBalance = async () => {
        if (!coin) return;
        
        setIsCheckingBalance(true);
        addSystemLog('info', '开始查询余额', `币种: ${coin}`);

        try {
            const response = await fetch(
                `${getBaseUrl()}/api/v5/asset/balances?ccy=${coin}`,
                { headers: getHeaders('GET', `/api/v5/asset/balances?ccy=${coin}`) }
            );

            const data = await response.json();
            
            if (data.code === '0' && data.data && data.data[0]) {
                const coinBalance = data.data[0];
                if(coinBalance) {
                    setBalance(coinBalance.availBal);
                    addSystemLog('success', '余额查询成功', 
                        `${coin} 可用余额: ${coinBalance.availBal}`);
                } else {
                    throw new Error('未找到币种余额');
                }
            } else {
                throw new Error(data.msg || '查询失败');
            }
        } catch (error) {
            addSystemLog('error', '余额查询失败', error.message);
            setBalance(null);
        } finally {
            setIsCheckingBalance(false);
        }
    };

    // 提币请求
    const withdrawRequest = async (address, amount) => {
        const networkInfo = networkOptions[coin]?.find(n => n.value === network);
        if (!networkInfo) {
            throw new Error('未找到对应网络配置，请重新选择币种与网络');
        }
        
        // 检查最小提现量（使用精度安全的比较）
        if(compareAmount(amount, networkInfo.minWd) < 0) {
            throw new Error(`提现数量小于最小提现量: ${networkInfo.minWd}`);
        }
        
        const params = {
            ccy: coin,
            amt: amount,
            dest: '4',            // 链上提币
            toAddr: address,
            chain: network,
            fee: networkInfo.fee
        };

        const path = '/api/v5/asset/withdrawal';
        const response = await fetch(
            `${getBaseUrl()}${path}`,
            {
                method: 'POST',
                headers: getHeaders('POST', path, JSON.stringify(params)),
                body: JSON.stringify(params)
            }
        );

        return await response.json();
    };
    // 处理文件上传
    const handleFileUpload = (event) => {
        const file = event.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const content = e.target.result;
                setAddresses(content);
                addSystemLog('info', '文件上传成功', `已导入地址列表`);
            };
            reader.readAsText(file);
        }
    };

    // 生成随机金额（使用精度安全的计算）
    const generateRandomAmount = (base) => {
        return safeGenerateRandomAmount(base, randomStart, randomEnd);
    };

    // 计算金额范围（使用精度安全的计算）
    useEffect(() => {
        if (isValidAmount(baseAmount)) {
            const range = calculateAmountRange(baseAmount, randomStart, randomEnd);
            setAmountRange(range);
        } else {
            setAmountRange({ min: '0', max: '0' });
        }
    }, [baseAmount, randomStart, randomEnd]);

    // 保存系统日志
    useEffect(() => {
        window.localStorage.setItem('system_logs', JSON.stringify(systemLogs));
    }, [systemLogs]);

    // 币种切换时更新网络
    useEffect(() => {
        if (!coin) {
            setNetwork('');
            return;
        }
        const options = networkOptions[coin] || [];
        setNetwork(options.length > 0 ? options[0].value : '');
    }, [coin, networkOptions]);

    // 处理提交
    const handleSubmit = async (e) => {
        e.preventDefault();
        
        if (!apiConfig.apiKey || !apiConfig.secretKey || !apiConfig.passphrase) {
            addSystemLog('error', '配置错误', '请先配置API');
            return;
        }

        if (!isValidAmount(baseAmount)) {
            addSystemLog('error', '参数错误', '无效的基础金额');
            return;
        }

        if (!coin || !network) {
            addSystemLog('error', '参数错误', '请选择币种和网络');
            return;
        }

        if (randomStart >= randomEnd || randomStart < 0 || randomEnd > 999999) {
            addSystemLog('error', '参数错误', '随机数范围设置无效');
            return;
        }

        if (minDelay < 0 || maxDelay < 0 || minDelay > maxDelay) {
            addSystemLog('error', '参数错误', '延迟范围设置无效');
            return;
        }

        setIsProcessing(true);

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
                `发现重复地址 ${duplicatedAddresses.length} 个，请去重后再提交:\n${duplicatedAddresses.join('\n')}`
            );
            setIsProcessing(false);
            return;
        }

        addSystemLog('info', '开始批量处理', `共 ${addressList.length} 个地址`);

        for (let i = 0; i < addressList.length; i++) {
            const address = addressList[i].trim();
            const amount = generateRandomAmount(baseAmount);

            try {
                addSystemLog('info', `处理第 ${i + 1} 笔`, 
                    `地址: ${address}\n金额: ${amount} ${coin}`);

                const response = await withdrawRequest(address, amount);

                if (response.code === '0') {
                    const wdId = response?.data?.[0]?.wdId || '-';
                    addSystemLog('success', `第 ${i + 1} 笔提币成功`, 
                        `地址: ${address}\n` +
                        `金额: ${amount} ${coin}\n` +
                        `网络: ${network}\n` +
                        `交易ID: ${wdId}`);
                } else {
                    throw new Error(response.msg || '提币失败');
                }

                if (i < addressList.length - 1) {
                    const delay = Math.random() * (maxDelay - minDelay) * 1000 + minDelay * 1000;
                    addSystemLog('info', `等待下一笔`, `延迟 ${(delay/1000).toFixed(1)} 秒`);
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
            } catch (error) {
                addSystemLog('error', `第 ${i + 1} 笔提币失败`, error.message);
            }
        }

        setIsProcessing(false);
        addSystemLog('info', '批量处理完成', `共处理 ${addressList.length} 笔`);
    };
    // 渲染部分
 return (
        <div className="container mx-auto px-4 py-8 max-w-4xl text-gray-700">
            <div className="flex justify-between items-center mb-6">
                <h1 className="text-2xl font-bold text-gray-700">OKX批量提币工具</h1>
                <div className="flex items-center gap-3">
                    <div className="text-gray-600 flex items-center gap-2 text-sm">
                        <span>当前出口IP:</span>
                        <span className="font-mono">
                            {isLoadingIp ? '获取中...' : (publicIp || '获取失败')}
                        </span>
                        <button
                            type="button"
                            onClick={loadPublicIp}
                            className="p-1 rounded border border-gray-300 hover:bg-gray-100 disabled:opacity-60"
                            disabled={isLoadingIp}
                            title="刷新公网 IP"
                        >
                            <RefreshCw size={14} className={isLoadingIp ? 'animate-spin' : ''} />
                        </button>
                        <button
                            type="button"
                            onClick={copyPublicIp}
                            className="px-2 py-1 rounded border border-gray-300 hover:bg-gray-100 disabled:opacity-60"
                            disabled={!publicIp}
                            title="复制公网 IP"
                        >
                            {ipCopied ? '已复制' : '复制'}
                        </button>
                    </div>
                    <button
                        type="button"
                        className="flex items-center px-4 py-2 bg-white border border-gray-200 rounded hover:bg-gray-50"
                        onClick={() => setShowApiConfig(true)}
                    >
                        <Settings className="w-4 h-4 mr-2 text-gray-500" />
                        API设置
                    </button>
                </div>
            </div>
            {ipError && (
                <div className="mb-4 p-2 rounded bg-yellow-50 border border-yellow-200 text-yellow-700 text-sm">
                    公网 IP 获取失败：{ipError}
                </div>
            )}

            {/* API配置弹窗 */}
            {showApiConfig && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                    <div className="bg-white p-6 rounded-lg shadow-xl w-96">
                        <h2 className="text-xl font-bold mb-4 text-gray-700">API配置</h2>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium mb-1 text-gray-600">API Key</label>
                                <input
                                    type="text"
                                    className="w-full border border-gray-200 rounded p-2 focus:outline-none focus:border-blue-500"
                                    value={apiConfig.apiKey}
                                    onChange={e => setApiConfig(prev => ({
                                        ...prev,
                                        apiKey: e.target.value
                                    }))}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1 text-gray-600">Secret Key</label>
                                <input
                                    type="password"
                                    className="w-full border border-gray-200 rounded p-2 focus:outline-none focus:border-blue-500"
                                    value={apiConfig.secretKey}
                                    onChange={e => setApiConfig(prev => ({
                                        ...prev,
                                        secretKey: e.target.value
                                    }))}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1 text-gray-600">Passphrase</label>
                                <input
                                    type="password"
                                    className="w-full border border-gray-200 rounded p-2 focus:outline-none focus:border-blue-500"
                                    value={apiConfig.passphrase}
                                    onChange={e => setApiConfig(prev => ({
                                        ...prev,
                                        passphrase: e.target.value
                                    }))}
                                />
                            </div>
                            <div className="flex space-x-4">
                                <button
                                    className="flex-1 bg-blue-500 text-white py-2 rounded hover:bg-blue-600"
                                    onClick={async () => {
                                        const isValid = await validateApiConfig(apiConfig);
                                        if (isValid) {
                                            window.sessionStorage.setItem('okx_api_config', 
                                                JSON.stringify(apiConfig));
                                            setShowApiConfig(false);
                                        }
                                    }}
                                >
                                    保存并验证
                                </button>
                                <button
                                    className="flex-1 bg-gray-100 text-gray-700 py-2 rounded hover:bg-gray-200"
                                    onClick={() => setShowApiConfig(false)}
                                >
                                    取消
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* API状态显示 */}
            <div className="mb-6">
                <div className="flex items-center space-x-2">
                    {apiStatus === API_STATUS.UNCONFIGURED && (
                        <>
                            <Key className="w-5 h-5 text-gray-400" />
                            <span className="text-gray-400">未配置API</span>
                        </>
                    )}
                    {apiStatus === API_STATUS.VALIDATING && (
                        <>
                            <RefreshCw className="w-5 h-5 text-blue-500 animate-spin" />
                            <span className="text-blue-500">验证中...</span>
                        </>
                    )}
                    {apiStatus === API_STATUS.VALID && (
                        <>
                            <CheckCircle className="w-5 h-5 text-green-500" />
                            <span className="text-green-500">API配置有效</span>
                        </>
                    )}
                    {apiStatus === API_STATUS.INVALID && (
                        <>
                            <AlertCircle className="w-5 h-5 text-red-500" />
                            <span className="text-red-500">API配置无效: {apiError}</span>
                        </>
                    )}
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
                {/* 币种和网络选择 */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium mb-1 text-gray-600">币种</label>
                        <select
                            className="w-full border border-gray-200 rounded p-2 focus:outline-none focus:border-blue-500"
                            value={coin}
                            onChange={e => setCoin(e.target.value)}
                        >
                            {availableCoins.map(c => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium mb-1 text-gray-600">网络</label>
                        <select
                            className="w-full border border-gray-200 rounded p-2 focus:outline-none focus:border-blue-500"
                            value={network}
                            onChange={e => setNetwork(e.target.value)}
                        >
                            {networkOptions[coin]?.map(n => (
                                <option key={n.value} value={n.value}>{n.label}</option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* 余额显示 */}
                <div className="flex items-center space-x-4">
                    <button
                        type="button"
                        className="flex items-center px-4 py-2 bg-white border border-gray-200 rounded hover:bg-gray-50"
                        onClick={checkBalance}
                        disabled={isCheckingBalance}
                    >
                        <Wallet className="w-4 h-4 mr-2 text-gray-500" />
                        查询余额
                    </button>
                    {isCheckingBalance && <span className="text-gray-500">查询中...</span>}
                    {balance !== null && (
                        <span className="text-gray-600">
                            可用余额: {balance} {coin}
                        </span>
                    )}
                </div>

                {/* 地址列表 */}
                <div>
                    <label className="block text-sm font-medium mb-1 text-gray-600">地址列表</label>
                    <div className="flex space-x-4 mb-2">
                        <input
                            type="file"
                            accept=".txt"
                            onChange={handleFileUpload}
                            className="hidden"
                            id="addressFile"
                        />
                        <label
                            htmlFor="addressFile"
                            className="flex items-center px-4 py-2 bg-white border border-gray-200 rounded hover:bg-gray-50 cursor-pointer"
                        >
                            <Upload className="w-4 h-4 mr-2 text-gray-500" />
                            导入地址
                        </label>
                        <button
                            type="button"
                            className="flex items-center px-4 py-2 bg-white border border-gray-200 rounded hover:bg-gray-50"
                            onClick={() => setAddresses('')}
                        >
                            <Trash2 className="w-4 h-4 mr-2 text-gray-500" />
                            清空
                        </button>
                    </div>
                    <textarea
                        className="w-full border border-gray-200 rounded p-2 h-32 focus:outline-none focus:border-blue-500"
                        value={addresses}
                        onChange={e => setAddresses(e.target.value)}
                        placeholder="每行一个地址"
                    />
                </div>

                {/* 基础金额和随机范围 */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label className="block text-sm font-medium mb-1 text-gray-600">基础金额</label>
                        <input
                            type="number"
                            step="any"
                            className="w-full border border-gray-200 rounded p-2 focus:outline-none focus:border-blue-500"
                            value={baseAmount}
                            onChange={e => setBaseAmount(e.target.value)}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium mb-1 text-gray-600">随机起始值</label>
                        <input
                            type="number"
                            className="w-full border border-gray-200 rounded p-2 focus:outline-none focus:border-blue-500"
                            value={randomStart}
                            onChange={e => setRandomStart(parseInt(e.target.value) || 0)}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium mb-1 text-gray-600">随机结束值</label>
                        <input
                            type="number"
                            className="w-full border border-gray-200 rounded p-2 focus:outline-none focus:border-blue-500"
                            value={randomEnd}
                            onChange={e => setRandomEnd(parseInt(e.target.value) || 0)}
                        />
                    </div>
                </div>

                {/* 金额范围展示 */}
                <div className="text-sm text-gray-500">
                    金额范围: {amountRange.min} - {amountRange.max} {coin}
                </div>

                {/* 延迟设置 */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium mb-1 text-gray-600">最小延迟(秒)</label>
                        <input
                            type="number"
                            className="w-full border border-gray-200 rounded p-2 focus:outline-none focus:border-blue-500"
                            value={minDelay}
                            onChange={e => setMinDelay(parseInt(e.target.value) || 0)}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium mb-1 text-gray-600">最大延迟(秒)</label>
                        <input
                            type="number"
                            className="w-full border border-gray-200 rounded p-2 focus:outline-none focus:border-blue-500"
                            value={maxDelay}
                            onChange={e => setMaxDelay(parseInt(e.target.value) || 0)}
                        />
                    </div>
                </div>

                {/* 提交按钮 */}
                <div>
                    <button
                        type="submit"
                        className="w-full bg-blue-500 text-white py-2 rounded hover:bg-blue-600 disabled:bg-gray-300 disabled:text-gray-500"
                        disabled={isProcessing || apiStatus !== API_STATUS.VALID}
                    >
                        {isProcessing ? '处理中...' : '开始处理'}
                    </button>
                </div>
            </form>

            {/* 系统日志 */}
            <div className="mt-8">
                <div className="flex justify-between items-center mb-2">
                    <h2 className="text-lg font-bold text-gray-700">系统日志</h2>
                    <button
                        className="text-sm text-gray-500 hover:text-gray-700"
                        onClick={() => setSystemLogs([])}
                    >
                        清空日志
                    </button>
                </div>
                <div className="border border-gray-200 rounded p-4 h-64 overflow-auto bg-gray-50">
                    {systemLogs.map((log, index) => (
                        <div key={index} className="mb-2">
                            <div className="flex items-center">
                                <span className="text-gray-400 text-sm">{log.timestamp}</span>
                                <span className={`ml-2 px-2 py-0.5 text-sm rounded ${
                                    log.type === 'error' ? 'bg-red-50 text-red-600' :
                                    log.type === 'success' ? 'bg-green-50 text-green-600' :
                                    'bg-blue-50 text-blue-600'
                                }`}>
                                    {log.message}
                                </span>
                            </div>
                            {log.details && (
                                <pre className="text-sm text-gray-500 ml-4 mt-1 whitespace-pre-wrap">
                                    {log.details}
                                </pre>
                            )}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default BatchWithdrawOKX;

