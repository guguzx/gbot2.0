import React, { useState, useEffect } from 'react';
import { Copy, Plus, ArrowRight, X, RefreshCw, Save, Trash, Download, Database, ToggleLeft, ToggleRight, Wand2, Check, AlertCircle, FileText, Database as DatabaseIcon, FileOutput } from 'lucide-react';

// 默认模板
const DEFAULT_TEMPLATE = `{
  "trackedWalletAddress": "{钱包地址}",
  "name": "{备注}",
  "emoji": "{分组}",
  "alertsOn": true
}`;

// GMGN模板
const GMGN_TEMPLATE = `{钱包地址}:{备注}`;

// 示例JSON数据
const EXAMPLE_DATA = `[
  {
    "trackedWalletAddress": "yxaJPG4kRRkyVGVNmFKN7FaPY5W2uMpeFJMgt4bp8jJ",
    "name": "逆天改命 自己",
    "emoji": "🎊",
    "alertsOn": true
  }
]`;

// 示例文本数据
const EXAMPLE_TEXT_DATA = `yxaJPG4kRRkyVGVNmFKN7FaPY5W2uMpeFJMgt4bp8jJ:逆天改命 自己:🎊
2Ue7mKUd1YEzHE3BPRWMWcRyzPMH9XEHYxd4FFP95G4K:测试钱包:🚀
EEvxWMuKfMJW99Au1f6X3WqgkJpqLaSU8DSCGxTKmhU:小白的钱包:💰`;

// 示例学习样本
const EXAMPLE_SAMPLE = `{
  "trackedWalletAddress": "UBV8VG7c4AuotGFja2rjnR942AEPUPnJxZKnPgvaiLX",
  "name": "猫哥地址N",
  "emoji": "👻",
  "alertsOn": true
}`;

// 示例学习模板
const EXAMPLE_TEMPLATE = `{
  "trackedWalletAddress": "{钱包地址}",
  "name": "{备注}",
  "emoji": "{分组}",
  "alertsOn": true
}`;

// 子页面枚举
const PAGES = {
  EXTRACT: '提取数据',
  WALLETS: '已提取信息',
  GENERATE: '生成格式'
};

// 输入格式枚举
const INPUT_FORMATS = {
  SAMPLE: '示例学习'
};

const FormatConverter = () => {
  // 状态管理
  const [currentPage, setCurrentPage] = useState(PAGES.EXTRACT);
  const [generateTemplate, setGenerateTemplate] = useState('');
  const [result, setResult] = useState('');
  const [copySuccess, setCopySuccess] = useState(false);
  
  // 输入格式
  const [inputFormat, setInputFormat] = useState(INPUT_FORMATS.SAMPLE);
  
  // 格式生成选项
  const [prefixText, setPrefixText] = useState('');
  const [suffixText, setSuffixText] = useState('');
  const [separatorText, setSeparatorText] = useState('\n');
  const [wrapInQuotes, setWrapInQuotes] = useState(false);
  const [formatIndent, setFormatIndent] = useState(false);
  
  // 示例学习
  const [sampleText, setSampleText] = useState(EXAMPLE_SAMPLE);
  const [templateText, setTemplateText] = useState(EXAMPLE_TEMPLATE);
  const [sampleParsed, setSampleParsed] = useState(false);
  const [extractRules, setExtractRules] = useState(null);
  const [bulkText, setBulkText] = useState('');
  const [fieldMappings, setFieldMappings] = useState([
    { original: 'trackedWalletAddress', mapped: '{钱包地址}' },
    { original: 'name', mapped: '{备注}' },
    { original: 'emoji', mapped: '{分组}' }
  ]);
  
  // 提取出的钱包数据
  const [extractedData, setExtractedData] = useState([]);
  
  // 自动保存/加载状态
  const [lastSaved, setLastSaved] = useState(null);
  
  // 搜索和筛选
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('全部');
  
  // 分组列表
  const [groups, setGroups] = useState(['全部']);
  
  // 上传/下载状态
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  // 自动更新分组列表
  useEffect(() => {
    // 获取所有独特的分组
    const uniqueGroups = [...new Set(extractedData.map(item => item.group || '未分组'))];
    setGroups(['全部', ...uniqueGroups]);
  }, [extractedData]);
  
  // 自动加载数据
  useEffect(() => {
    // 组件挂载时自动加载保存的数据
    const savedData = localStorage.getItem('extractedWalletData');
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        if (Array.isArray(parsed) && parsed.length > 0) {
          console.log('自动加载已保存的数据:', parsed.length, '条记录');
          setExtractedData(parsed);
          setDownloadSuccess(true);
          setTimeout(() => setDownloadSuccess(false), 2000);
        }
      } catch (e) {
        console.error('加载保存数据失败:', e);
      }
    }
  }, []);
  
  // 自动保存数据 - 当数据或页面变化时
  useEffect(() => {
    // 只在有数据时保存
    if (extractedData.length > 0) {
      const now = new Date();
      // 检查距离上次保存是否已经过了至少1秒钟
      if (!lastSaved || now - lastSaved > 1000) {
        console.log('自动保存数据:', extractedData.length, '条记录');
        localStorage.setItem('extractedWalletData', JSON.stringify(extractedData));
        setLastSaved(now);
      }
    }
  }, [extractedData, currentPage]);

  // 加载示例数据
  const loadExampleData = () => {
    setSampleText(EXAMPLE_SAMPLE);
    setTemplateText(EXAMPLE_TEMPLATE);
    setSampleParsed(false); // 重置解析状态，需要用户点击解析按钮
  };

  // 复制结果到剪贴板
  const copyToClipboard = () => {
    navigator.clipboard.writeText(result).then(() => {
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    });
  };

  // 保存提取的数据到localStorage
  const saveExtractedData = () => {
    localStorage.setItem('extractedWalletData', JSON.stringify(extractedData));
    setLastSaved(new Date());
    setUploadSuccess(true);
    setTimeout(() => setUploadSuccess(false), 2000);
  };

  // 从localStorage加载提取的数据
  const loadExtractedData = () => {
    const savedData = localStorage.getItem('extractedWalletData');
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        setExtractedData(parsed);
        setDownloadSuccess(true);
        setTimeout(() => setDownloadSuccess(false), 2000);
      } catch (e) {
        console.error('加载数据失败:', e);
        alert('加载数据失败: ' + e.message);
      }
    } else {
      alert('没有找到保存的数据');
    }
  };

  // 清空所有字段
  const clearAll = () => {
    if (currentPage === PAGES.EXTRACT) {
      setSampleText('');
      setBulkText('');
      setResult('');
      setSampleParsed(false);
      setExtractRules(null);
    } else if (currentPage === PAGES.GENERATE) {
      setGenerateTemplate('');
      setResult('');
    }
  };

  // 清空提取的数据
  const clearExtractedData = () => {
    if (confirm('确定要清空所有已提取的数据吗？')) {
      setExtractedData([]);
      localStorage.removeItem('extractedWalletData');
    }
  };

  // 解析示例文本
  const parseSample = () => {
    try {
      // 首先尝试智能解析
      if (templateText.includes('{钱包地址}') && templateText.includes('{备注}')) {
        return parseByPattern();
      }
      
      // 尝试解析为JSON
      let sampleObj;
      try {
        sampleObj = JSON.parse(sampleText);
      } catch (e) {
        // 不是JSON格式，尝试其他格式解析
        return parseNonJsonSample();
      }
      
      // 如果是数组，取第一个元素
      if (Array.isArray(sampleObj)) {
        sampleObj = sampleObj[0];
      }
      
      // 如果不是对象，报错
      if (typeof sampleObj !== 'object' || sampleObj === null) {
        setResult('错误: 示例必须是对象或数组');
        return false;
      }
      
      // 生成字段映射
      const newMappings = [];
      let hasAddress = false;
      
      // 分析字段
      for (const [key, value] of Object.entries(sampleObj)) {
        if (typeof value === 'string' || typeof value === 'number') {
          let mappedValue = '';
          
          // 智能识别字段类型
          const keyLower = key.toLowerCase();
          if (keyLower.includes('address') || keyLower.includes('wallet') || keyLower.includes('钱包') || keyLower.includes('地址')) {
            mappedValue = '{钱包地址}';
            hasAddress = true;
          } else if (keyLower.includes('name') || keyLower.includes('备注') || keyLower.includes('描述')) {
            mappedValue = '{备注}';
          } else if (keyLower.includes('emoji') || keyLower.includes('group') || keyLower.includes('分组') || keyLower.includes('类型')) {
            mappedValue = '{分组}';
          } else {
            // 其他字段保持原样
            mappedValue = value.toString();
          }
          
          newMappings.push({
            original: key,
            mapped: mappedValue
          });
        }
      }
      
      // 必须要有钱包地址字段
      if (!hasAddress) {
        setResult('错误: 无法识别钱包地址字段，请在示例中包含"address"、"wallet"或"钱包地址"关键字的字段');
        return false;
      }
      
      // 更新字段映射和模板
      setFieldMappings(newMappings);
      
      // 构建模板
      const template = {};
      for (const mapping of newMappings) {
        template[mapping.original] = mapping.mapped;
      }
      
      // 把其他非字符串字段也添加到模板中
      for (const [key, value] of Object.entries(sampleObj)) {
        if (typeof value !== 'string' && typeof value !== 'number') {
          template[key] = value;
        }
      }
      
      // 更新模板文本
      setTemplateText(JSON.stringify(template, null, 2));
      
      // 构建提取规则
      const rules = {
        address: newMappings.find(m => m.mapped === '{钱包地址}')?.original,
        name: newMappings.find(m => m.mapped === '{备注}')?.original,
        group: newMappings.find(m => m.mapped === '{分组}')?.original
      };
      
      setExtractRules(rules);
      setSampleParsed(true);
      setResult('示例解析成功！请输入批量数据进行提取');
      return true;
    } catch (e) {
      console.error('解析示例错误:', e);
      setResult(`错误: ${e.message || '示例格式有误'}`);
      return false;
    }
  };
  
  // 通过模式解析（万能解析器）
  const parseByPattern = () => {
    try {
      console.log("===DEBUG=== 开始解析模板:", templateText);
      console.log("===DEBUG=== 样本数据:", sampleText);
      
      // 分析模板中的通配符位置和类型
      const patternInfo = analyzePattern(templateText);
      console.log("===DEBUG=== 模板分析结果:", patternInfo);
      
      if (!patternInfo.valid) {
        setResult('错误: 通配符模板格式无效，请确保包含{钱包地址}通配符');
        return false;
      }
      
      // 根据模式解析示例数据
      const extractedData = extractDataByPattern(sampleText, patternInfo);
      console.log("===DEBUG=== 提取结果:", extractedData);
      
      if (!extractedData) {
        setResult('错误: 无法根据模板解析示例数据');
        return false;
      }
      
      // 构建字段映射
      const newMappings = [];
      
      // 添加字段映射
      if (extractedData.address) {
        newMappings.push({
          original: '钱包地址',
          mapped: '{钱包地址}'
        });
      }
      
      if (extractedData.name) {
        newMappings.push({
          original: '备注',
          mapped: '{备注}'
        });
      }
      
      if (extractedData.group) {
        newMappings.push({
          original: '分组',
          mapped: '{分组}'
        });
      }
      
      // 确保有至少一个映射
      if (newMappings.length === 0) {
        console.error("===DEBUG=== 没有创建任何字段映射");
        setResult('错误: 无法创建字段映射');
        return false;
      }
      
      console.log("===DEBUG=== 创建的字段映射:", newMappings);
      
      // 更新字段映射
      setFieldMappings(newMappings);
      
      // 构建提取规则 - 修复这里，直接使用硬编码的字段名
      const rules = {
        address: 'trackedWalletAddress',
        name: 'name',
        group: 'emoji'
      };
      
      console.log("===DEBUG=== 设置提取规则:", rules);
      
      // 先设置基本规则
      setExtractRules(rules);
      
      // 合并规则和patternInfo
      const mergedRules = {...rules, ...patternInfo};
      console.log("===DEBUG=== 合并后的规则:", mergedRules);
      
      // 然后设置合并后的规则
      setExtractRules(mergedRules);
      
      setSampleParsed(true);
      setResult('示例解析成功！请输入批量数据进行提取');
      return true;
    } catch (e) {
      console.error('模式解析错误:', e);
      setResult(`错误: ${e.message || '模式解析失败'}`);
      return false;
    }
  };
  
  // 分析通配符模式
  const analyzePattern = (pattern) => {
    const result = {
      valid: false,
      hasAddress: false,
      hasName: false,
      hasGroup: false,
      pattern: pattern,
      addressIndex: -1,
      nameIndex: -1,
      groupIndex: -1,
      delimiter: null,
      format: 'unknown'
    };
    
    // 检查是否包含必要的通配符
    if (!pattern.includes('{钱包地址}')) {
      return result;
    }
    
    result.hasAddress = true;
    result.valid = true;
    
    // 检查其他通配符
    result.hasName = pattern.includes('{备注}');
    result.hasGroup = pattern.includes('{分组}');
    
    // 尝试确定格式和分隔符
    if (pattern.trim() === '{钱包地址}:{备注}:{分组}' || 
        pattern.trim() === '{钱包地址}:{备注}' ||
        pattern.trim() === '{钱包地址}:{分组}') {
      result.format = 'colon-separated';
      result.delimiter = ':';
      
      // 确定字段顺序
      const parts = pattern.split(':');
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i].trim();
        if (part === '{钱包地址}') result.addressIndex = i;
        else if (part === '{备注}') result.nameIndex = i;
        else if (part === '{分组}') result.groupIndex = i;
      }
    } else if (pattern.includes('{钱包地址}') && pattern.includes('{备注}') && pattern.includes('{分组}')) {
      // 复杂模式，需要精确定位
      result.format = 'complex';
      result.addressIndex = pattern.indexOf('{钱包地址}');
      if (result.hasName) result.nameIndex = pattern.indexOf('{备注}');
      if (result.hasGroup) result.groupIndex = pattern.indexOf('{分组}');
    }
    
    return result;
  };
  
  // 直接修改JSON解析逻辑，简化函数
  const extractDataByPattern = (input, patternInfo) => {
    if (!patternInfo.valid) return null;
    
    const result = {
      address: null,
      name: null,
      group: null
    };
    
    console.log("===DEBUG=== extractDataByPattern 输入:", input);
    
    // 首先尝试解析为JSON
    try {
      // 确保输入是有效的JSON字符串
      const trimmedInput = input.trim();
      console.log("===DEBUG=== 尝试解析JSON:", trimmedInput);
      
      // 解析JSON
      const jsonObj = JSON.parse(trimmedInput);
      console.log("===DEBUG=== JSON解析成功:", jsonObj);
      
      // 直接查找关键字段
      if (jsonObj.trackedWalletAddress) {
        result.address = jsonObj.trackedWalletAddress;
      }
      
      if (jsonObj.name) {
        result.name = jsonObj.name;
      }
      
      if (jsonObj.emoji) {
        result.group = jsonObj.emoji;
      }
      
      // 检查是否找到了地址
      if (result.address) {
        console.log("===DEBUG=== 提取成功:", result);
        return result;
      }
    } catch (e) {
      console.error("===DEBUG=== JSON解析失败:", e);
    }
    
    // 处理冒号分隔格式
    if (patternInfo.format === 'colon-separated') {
      const parts = input.split(':');
      
      // 根据字段顺序提取数据
      if (patternInfo.addressIndex >= 0 && patternInfo.addressIndex < parts.length) {
        result.address = parts[patternInfo.addressIndex].trim();
      }
      
      if (patternInfo.nameIndex >= 0 && patternInfo.nameIndex < parts.length) {
        result.name = parts[patternInfo.nameIndex].trim();
      }
      
      if (patternInfo.groupIndex >= 0 && patternInfo.groupIndex < parts.length) {
        result.group = parts[patternInfo.groupIndex].trim();
      }
      
      if (result.address) {
        console.log("===DEBUG=== 冒号分隔格式提取成功:", result);
        return result;
      }
    }
    
    // 简单文本格式
    if (input.trim() && !input.includes('\n') && !input.includes('{') && !input.includes('}')) {
      result.address = input.trim();
      console.log("===DEBUG=== 简单文本格式提取成功:", result);
      return result;
    }
    
    console.log("===DEBUG=== 所有解析方法都失败");
    return null;
  };

  // 解析非JSON格式的示例
  const parseNonJsonSample = () => {
    try {
      // 将样本文本按行分割
      const lines = sampleText.split('\n').filter(line => line.trim());
      
      // 初始化提取规则和字段映射
      const rules = {
        address: null,
        name: null,
        group: null
      };
      
      const newMappings = [];
      
      // 分析每一行，找出对应的字段和值
      for (const line of lines) {
        const colonPos = line.indexOf(':');
        if (colonPos > 0) {
          const key = line.substring(0, colonPos).trim();
          const value = line.substring(colonPos + 1).trim();
          const keyLower = key.toLowerCase();
          
          let mappedValue = '';
          
          if (keyLower.includes('钱包') || keyLower.includes('地址') || keyLower.includes('address')) {
            rules.address = key;
            mappedValue = '{钱包地址}';
          } else if (keyLower.includes('备注') || keyLower.includes('name') || keyLower.includes('名称')) {
            rules.name = key;
            mappedValue = '{备注}';
          } else if (keyLower.includes('分组') || keyLower.includes('group') || keyLower.includes('类型')) {
            rules.group = key;
            mappedValue = '{分组}';
          } else {
            mappedValue = value;
          }
          
          newMappings.push({
            original: key,
            mapped: mappedValue
          });
        }
      }
      
      // 检查是否至少有地址字段
      if (rules.address) {
        setFieldMappings(newMappings);
        setExtractRules(rules);
        setSampleParsed(true);
        
        // 构建模板文本
        const templateLines = newMappings.map(m => `${m.original}: ${m.mapped}`);
        setTemplateText(templateLines.join('\n'));
        
        setResult('示例解析成功！请输入批量数据进行提取');
        return true;
      } else {
        setResult('错误: 无法在示例中找到钱包地址字段');
        return false;
      }
    } catch (e) {
      console.error('解析示例错误:', e);
      setResult(`错误: ${e.message || '示例格式有误'}`);
      return false;
    }
  };

  // 通过示例学习提取数据
  const extractDataFromBulk = () => {
    if (!extractRules) {
      setResult('请先解析示例');
      return;
    }
    
    try {
      console.log("===DEBUG=== 批量提取，规则:", extractRules);
      console.log("===DEBUG=== 批量数据:", bulkText);
      
      // 检查解析模式
      if (extractRules.format === 'colon-separated') {
        // 使用模式提取器处理批量数据
        return extractBulkByPattern();
      }
      
      // 尝试解析为JSON
      let bulkData;
      try {
        bulkData = JSON.parse(bulkText);
        console.log("===DEBUG=== 批量JSON解析成功:", bulkData);
      } catch (e) {
        console.error("===DEBUG=== 批量JSON解析失败:", e);
        // 不是JSON格式，按文本处理
        return extractFromTextBulk();
      }
      
      // 确保数据是数组
      if (!Array.isArray(bulkData)) {
        bulkData = [bulkData];
      }
      
      const newExtractedData = [];
      
      // 处理每个对象
      for (const item of bulkData) {
        console.log("===DEBUG=== 处理数组项:", item);
        
        const extractedItem = {};
        
        // 使用字段直接匹配，而不是规则
        if (item.trackedWalletAddress) {
          extractedItem.address = item.trackedWalletAddress;
        }
        
        if (item.name) {
          extractedItem.name = item.name;
        }
        
        if (item.emoji) {
          extractedItem.group = item.emoji;
        }
        
        // 只添加有地址的项
        if (extractedItem.address) {
          const exists = extractedData.some(data => data.address === extractedItem.address);
          if (!exists) {
            newExtractedData.push(extractedItem);
          }
        }
      }
      
      console.log("===DEBUG=== 提取完成，新数据:", newExtractedData);
      
      // 更新提取的数据
      setExtractedData(prev => [...prev, ...newExtractedData]);
      setResult(`成功提取${newExtractedData.length}条数据`);
      
      // 自动切换到已提取信息页面
      if (newExtractedData.length > 0) {
        setTimeout(() => {
          setCurrentPage(PAGES.WALLETS);
        }, 1000);
      }
    } catch (e) {
      console.error('提取错误:', e);
      setResult(`错误: ${e.message || '批量数据格式有误'}`);
    }
  };
  
  // 按模式提取批量数据
  const extractBulkByPattern = () => {
    try {
      // 将批量文本按行分割
      const lines = bulkText.split('\n').filter(line => line.trim());
      const newExtractedData = [];
      
      // 处理每一行数据
      for (const line of lines) {
        // 使用模式提取数据
        const extractedItem = extractDataByPattern(line, extractRules);
        
        // 只添加有地址的项
        if (extractedItem && extractedItem.address) {
          const exists = extractedData.some(data => data.address === extractedItem.address);
          if (!exists) {
            newExtractedData.push(extractedItem);
          }
        }
      }
      
      // 更新提取的数据
      setExtractedData(prev => [...prev, ...newExtractedData]);
      setResult(`成功提取${newExtractedData.length}条数据`);
      
      // 自动切换到已提取信息页面
      if (newExtractedData.length > 0) {
        setTimeout(() => {
          setCurrentPage(PAGES.WALLETS);
        }, 1000);
      }
    } catch (e) {
      console.error('批量提取错误:', e);
      setResult(`错误: ${e.message || '批量数据格式有误'}`);
    }
  };
  
  // 从文本数据中提取
  const extractFromTextBulk = () => {
    try {
      // 将批量文本按块分割（空行分隔）
      const blocks = bulkText.split('\n\n').filter(block => block.trim());
      const newExtractedData = [];
      
      // 处理每一块数据
      for (const block of blocks) {
        const lines = block.split('\n').filter(line => line.trim());
        const extractedItem = {};
        
        // 根据提取规则分析每一行
        for (const line of lines) {
          // 找到冒号位置
          const colonPos = line.indexOf(':');
          if (colonPos > 0) {
            const key = line.substring(0, colonPos).trim();
            const value = line.substring(colonPos + 1).trim();
            
            // 处理钱包地址
            if (extractRules.address && key === extractRules.address) {
              extractedItem.address = value;
            }
            
            // 处理备注
            if (extractRules.name && key === extractRules.name) {
              extractedItem.name = value;
            }
            
            // 处理分组
            if (extractRules.group && key === extractRules.group) {
              extractedItem.group = value;
            }
          }
        }
        
        // 只添加有地址的项
        if (extractedItem.address) {
          const exists = extractedData.some(data => data.address === extractedItem.address);
          if (!exists) {
            newExtractedData.push(extractedItem);
          }
        }
      }
      
      // 更新提取的数据
      setExtractedData(prev => [...prev, ...newExtractedData]);
      setResult(`成功提取${newExtractedData.length}条数据`);
      
      // 自动切换到已提取信息页面
      if (newExtractedData.length > 0) {
        setTimeout(() => {
          setCurrentPage(PAGES.WALLETS);
        }, 1000);
      }
    } catch (e) {
      console.error('提取错误:', e);
      setResult(`错误: ${e.message || '批量数据格式有误'}`);
    }
  };

  // 执行提取操作
  const handleExtract = () => {
    try {
      // 先解析示例，然后处理批量数据
      if (!sampleParsed) {
        const success = parseSample();
        if (success && bulkText.trim()) {
          extractDataFromBulk();
        }
        return;
      } else {
        extractDataFromBulk();
        return;
      }
    } catch (e) {
      console.error('提取错误:', e);
      setResult(`错误: ${e.message || '输入数据或模板格式有误'}`);
    }
  };

  // 删除某个提取的数据
  const deleteExtractedItem = (address) => {
    setExtractedData(prev => prev.filter(item => item.address !== address));
  };

  // 生成格式化数据
  const handleGenerate = () => {
    if (!generateTemplate) {
      setResult('请输入生成模板');
      return;
    }
    
    if (extractedData.length === 0) {
      setResult('没有可用的数据');
      return;
    }
    
    try {
      // 根据选择的分组筛选数据
      const filteredData = selectedGroup === '全部' 
        ? extractedData 
        : extractedData.filter(item => (item.group || '未分组') === selectedGroup);
      
      // 进一步根据搜索词筛选
      const searchedData = searchTerm
        ? filteredData.filter(item => {
            const searchLower = searchTerm.toLowerCase();
            return (
              (item.address && item.address.toLowerCase().includes(searchLower)) ||
              (item.name && item.name.toLowerCase().includes(searchLower)) ||
              (item.group && item.group.toLowerCase().includes(searchLower))
            );
          })
        : filteredData;
      
      // 生成结果
      let results = searchedData.map(item => {
        let output = generateTemplate;
        
        // 替换通配符
        if (item.address) output = output.replace(/\{钱包地址\}/g, item.address);
        if (item.name) output = output.replace(/\{备注\}/g, item.name);
        if (item.group) output = output.replace(/\{分组\}/g, item.group);
        
        // 如果需要加引号
        if (wrapInQuotes && !output.trim().startsWith('{') && !output.trim().startsWith('[')) {
          output = `"${output}"`;
        }
        
        return output;
      });
      
      // 使用用户自定义的分隔符
      const separator = separatorText || '\n';
      results = results.join(separator);
      
      // 添加前缀和后缀
      if (prefixText || suffixText) {
        results = prefixText + results + suffixText;
      }
      
      // 应用缩进格式化
      if (formatIndent && results.includes('{') && results.includes('}')) {
        try {
          // 尝试解析和格式化JSON
          const jsonData = JSON.parse(results);
          results = JSON.stringify(jsonData, null, 2);
        } catch (e) {
          console.error("格式化JSON失败:", e);
          // 如果失败，保持原样
        }
      }
      
      setResult(results);
    } catch (e) {
      console.error('生成错误:', e);
      setResult(`错误: ${e.message || '生成过程中出现错误'}`);
    }
  };

  // 更新通配符模板
  const updateTemplateText = (newTemplate) => {
    try {
      setTemplateText(newTemplate);
      
      // 如果已经解析过示例，更新映射关系
      if (sampleParsed) {
        // 尝试解析为JSON
        try {
          const templateObj = JSON.parse(newTemplate);
          const sampleObj = JSON.parse(sampleText);
          
          if (typeof templateObj === 'object' && templateObj !== null && 
              typeof sampleObj === 'object' && sampleObj !== null) {
            // 更新字段映射
            const newMappings = [];
            
            // 分析每个字段
            for (const [key, value] of Object.entries(templateObj)) {
              if (typeof value === 'string' && sampleObj.hasOwnProperty(key)) {
                // 检查是否包含通配符
                if (value.includes('{') && value.includes('}')) {
                  newMappings.push({
                    original: key,
                    mapped: value
                  });
                  
                  // 更新提取规则
                  if (value === '{钱包地址}') {
                    setExtractRules(prev => ({ ...prev, address: key }));
                  } else if (value === '{备注}') {
                    setExtractRules(prev => ({ ...prev, name: key }));
                  } else if (value === '{分组}') {
                    setExtractRules(prev => ({ ...prev, group: key }));
                  }
                }
              }
            }
            
            // 更新映射关系
            if (newMappings.length > 0) {
              setFieldMappings(newMappings);
            }
          }
        } catch (e) {
          // 不是JSON格式，可能是简单文本
          console.log('模板不是有效的JSON', e);
          // 这里可以添加对非JSON格式的处理
        }
      }
    } catch (e) {
      console.error('更新模板错误:', e);
    }
  };

  // 渲染提取页面
  const renderExtractPage = () => (
    <>
      {/* 工具栏 */}
      <div className="flex gap-2 justify-between items-center bg-gray-50 p-3 rounded-lg">
        <div className="flex gap-2">
          <button
            onClick={clearAll}
            className="flex items-center gap-1 px-3 py-2 bg-gray-500 text-white rounded-md hover:bg-gray-600"
          >
            <RefreshCw size={20} />
            清空
          </button>
          <button
            onClick={loadExampleData}
            className="flex items-center gap-1 px-3 py-2 bg-gray-300 text-black rounded-md hover:bg-gray-400"
          >
            AXIOM模板
          </button>
        </div>
        <button
          onClick={handleExtract}
          className="px-4 py-2 bg-green-500 text-white rounded-md hover:bg-green-600"
        >
          <div className="flex items-center">
            <ArrowRight size={20} className="mr-2" />
            提取数据
          </div>
        </button>
      </div>
      
      {/* 示例对照区域 */}
      <div className="border rounded-lg p-4 bg-white mb-4">
        <div className="flex justify-between items-center mb-3">
          <h3 className="text-lg font-medium text-black">原始示例与通配符对照</h3>
          {sampleParsed && (
            <div className="flex items-center text-green-500 gap-1">
              <Check size={16} />
              <span>字段映射已完成</span>
            </div>
          )}
        </div>
        
        <div className="text-sm text-gray-500 mb-4">
          请输入一个数据样本，在右侧替换通配符让系统学习格式
        </div>
        
        <div className="grid grid-cols-2 gap-4">
          {/* 左侧：原始示例 */}
          <div>
            <div className="font-medium mb-2 text-gray-700">原始数据</div>
            <textarea
              className="w-full h-64 p-3 border rounded font-mono text-sm text-black"
              value={sampleText}
              onChange={e => {
                setSampleText(e.target.value);
                setSampleParsed(false);
              }}
              placeholder="输入原始数据示例..."
              disabled={sampleParsed}
            />
          </div>
          
          {/* 右侧：通配符替换 */}
          <div>
            <div className="font-medium mb-2 text-gray-700">通配符替换</div>
            <textarea
              className="w-full h-64 p-3 border rounded font-mono text-sm text-black"
              value={templateText}
              onChange={e => updateTemplateText(e.target.value)}
              placeholder="解析后的通配符替换结果将显示在这里，您也可以手动编辑"
            />
            <div className="text-xs text-gray-500 mt-1">
              支持的通配符: {'{钱包地址}'}, {'{备注}'}, {'{分组}'}，可以手动编辑
            </div>
          </div>
        </div>
        
        {/* 字段映射表格 */}
        {sampleParsed && fieldMappings.length > 0 && (
          <div className="mt-4">
            <h4 className="font-medium mb-2 text-gray-700">字段映射关系</h4>
            <div className="border rounded overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">原始字段</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">通配符</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {fieldMappings.map((mapping, idx) => (
                    <tr key={idx}>
                      <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">{mapping.original}</td>
                      <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">{mapping.mapped}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        
        {!sampleParsed && (
          <div className="flex justify-end mt-4">
            <button
              onClick={parseSample}
              className="flex items-center gap-1 px-3 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600"
            >
              <Wand2 size={16} />
              学习示例
            </button>
          </div>
        )}
      </div>
      
      {/* 批量数据区域 */}
      <div className="border rounded-lg p-4 bg-white">
        <div className="flex justify-between items-center mb-3">
          <h3 className="text-lg font-medium text-black">批量数据</h3>
          {!sampleParsed && (
            <div className="flex items-center text-amber-500 gap-1">
              <AlertCircle size={16} />
              <span>请先解析示例</span>
            </div>
          )}
        </div>
        <div className="text-sm text-gray-500 mb-2">
          粘贴要处理的所有数据，系统将按照上面的字段映射进行提取
        </div>
        <textarea
          className="w-full h-64 p-3 border rounded font-mono text-sm text-black"
          value={bulkText}
          onChange={e => setBulkText(e.target.value)}
          placeholder={`粘贴需要处理的所有数据...\n支持JSON数组或按示例格式的文本数据`}
          disabled={!sampleParsed}
        />
      </div>
      
      {/* 结果区域 */}
      <div className="border rounded-lg p-4 bg-white mt-4">
        <div className="flex justify-between items-center mb-2">
          <span className="font-medium text-black">提取结果</span>
        </div>
        <div className="p-3 border rounded bg-gray-50 text-black">
          {result}
        </div>
      </div>
    </>
  );

  // 渲染已提取信息页面
  const renderWalletsPage = () => (
    <>
      {/* 工具栏 */}
      <div className="flex gap-2 justify-between items-center bg-gray-50 p-3 rounded-lg">
        <div className="flex gap-2">
          <button
            onClick={saveExtractedData}
            className="flex items-center gap-1 px-3 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600"
          >
            <Save size={20} />
            保存数据
          </button>
          <button
            onClick={loadExtractedData}
            className="flex items-center gap-1 px-3 py-2 bg-green-500 text-white rounded-md hover:bg-green-600"
          >
            <Download size={20} />
            加载数据
          </button>
          <button
            onClick={clearExtractedData}
            className="flex items-center gap-1 px-3 py-2 bg-red-500 text-white rounded-md hover:bg-red-600"
          >
            <Trash size={20} />
            清空数据
          </button>
        </div>
        <div className="flex items-center gap-2">
          {uploadSuccess && <span className="text-green-500">保存成功</span>}
          {downloadSuccess && <span className="text-green-500">加载成功</span>}
          {lastSaved && <span className="text-xs text-gray-500">上次自动保存: {lastSaved.toLocaleTimeString()}</span>}
          <span className="text-black font-medium">共 {extractedData.length} 条数据</span>
        </div>
      </div>
      
      {/* 搜索和筛选 */}
      <div className="flex gap-4 my-4">
        <div className="flex-1">
          <input
            type="text"
            placeholder="搜索钱包地址、名称或分组"
            className="w-full p-2 border rounded"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
        <div>
          <select
            className="p-2 border rounded"
            value={selectedGroup}
            onChange={e => setSelectedGroup(e.target.value)}
          >
            {groups.map(group => (
              <option key={group} value={group}>{group}</option>
            ))}
          </select>
        </div>
      </div>
      
      {/* 数据表格 */}
      <div className="border rounded-lg overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">钱包地址</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">名称</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">分组</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {extractedData
              .filter(item => {
                if (selectedGroup !== '全部' && (item.group || '未分组') !== selectedGroup) {
                  return false;
                }
                
                if (searchTerm) {
                  const searchLower = searchTerm.toLowerCase();
                  return (
                    (item.address && item.address.toLowerCase().includes(searchLower)) ||
                    (item.name && item.name.toLowerCase().includes(searchLower)) ||
                    (item.group && item.group.toLowerCase().includes(searchLower))
                  );
                }
                
                return true;
              })
              .map((item, idx) => (
                <tr key={idx} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{item.address}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.name || '-'}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.group || '未分组'}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <button
                      onClick={() => deleteExtractedItem(item.address)}
                      className="text-red-600 hover:text-red-900"
                    >
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            
            {extractedData.length === 0 && (
              <tr>
                <td colSpan="4" className="px-6 py-4 text-center text-sm text-gray-500">
                  没有数据，请先提取数据或加载已保存的数据
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );

  // 渲染生成页面
  const renderGeneratePage = () => (
    <>
      {/* 工具栏 */}
      <div className="flex gap-2 justify-between items-center bg-gray-50 p-3 rounded-lg">
        <div className="flex gap-2">
          <button
            onClick={clearAll}
            className="flex items-center gap-1 px-3 py-2 bg-gray-500 text-white rounded-md hover:bg-gray-600"
          >
            <RefreshCw size={20} />
            清空
          </button>
          <button
            onClick={() => setGenerateTemplate(DEFAULT_TEMPLATE)}
            className="flex items-center gap-1 px-3 py-2 bg-gray-300 text-black rounded-md hover:bg-gray-400"
          >
            <Database size={20} />
            AXIOM模板
          </button>
          <button
            onClick={() => setGenerateTemplate(GMGN_TEMPLATE)}
            className="flex items-center gap-1 px-3 py-2 bg-gray-300 text-black rounded-md hover:bg-gray-400"
          >
            <FileText size={20} />
            GMGN模板
          </button>
        </div>
        <button
          onClick={handleGenerate}
          className="px-4 py-2 bg-green-500 text-white rounded-md hover:bg-green-600"
        >
          <div className="flex items-center">
            <ArrowRight size={20} className="mr-2" />
            生成格式
          </div>
        </button>
      </div>
      
      {/* 输入模板 */}
      <div className="border rounded-lg p-4 bg-white my-4">
        <div className="flex justify-between items-center mb-3">
          <h3 className="text-lg font-medium text-black">输出格式模板</h3>
          <div className="text-sm text-gray-500">
            支持通配符: {'{钱包地址}'}, {'{备注}'}, {'{分组}'}
          </div>
        </div>
        <textarea
          className="w-full h-32 p-3 border rounded font-mono text-sm text-black"
          value={generateTemplate}
          onChange={e => setGenerateTemplate(e.target.value)}
          placeholder="设置输出格式模板... 例如：{钱包地址},{备注},{分组}"
        />
        
        {/* 格式化选项 */}
        <div className="mt-4 bg-gray-50 p-3 rounded-lg">
          <h4 className="font-medium text-gray-700 mb-3">格式化选项</h4>
          
          <div className="grid grid-cols-2 gap-x-6 gap-y-4">
            {/* 前缀 */}
            <div>
              <label htmlFor="prefixText" className="block text-gray-600 text-sm mb-1">
                在头部增加内容：
              </label>
              <input
                type="text"
                id="prefixText"
                value={prefixText}
                onChange={e => setPrefixText(e.target.value)}
                className="w-full p-2 border rounded text-sm font-mono"
                placeholder="例如：["
              />
              <div className="text-xs text-gray-500 mt-1">
                在结果开头添加的内容
              </div>
            </div>
            
            {/* 后缀 */}
            <div>
              <label htmlFor="suffixText" className="block text-gray-600 text-sm mb-1">
                在尾部增加内容：
              </label>
              <input
                type="text"
                id="suffixText"
                value={suffixText}
                onChange={e => setSuffixText(e.target.value)}
                className="w-full p-2 border rounded text-sm font-mono"
                placeholder="例如：]"
              />
              <div className="text-xs text-gray-500 mt-1">
                在结果末尾添加的内容
              </div>
            </div>
            
            {/* 分隔符 */}
            <div>
              <label htmlFor="separatorText" className="block text-gray-600 text-sm mb-1">
                数据之间的分隔符：
              </label>
              <input
                type="text"
                id="separatorText"
                value={separatorText}
                onChange={e => setSeparatorText(e.target.value)}
                className="w-full p-2 border rounded text-sm font-mono"
                placeholder="例如：,\n"
              />
              <div className="text-xs text-gray-500 mt-1">
                可以使用\n表示换行，默认为换行符
              </div>
            </div>
            
            {/* 常用分隔符示例 */}
            <div>
              <label className="block text-gray-600 text-sm mb-1">常用分隔符：</label>
              <div className="flex flex-wrap gap-2">
                <button 
                  className="px-2 py-1 text-xs bg-gray-200 rounded hover:bg-gray-300"
                  onClick={() => setSeparatorText('\n')}
                >
                  换行
                </button>
                <button 
                  className="px-2 py-1 text-xs bg-gray-200 rounded hover:bg-gray-300"
                  onClick={() => setSeparatorText(',\n')}
                >
                  逗号+换行
                </button>
                <button 
                  className="px-2 py-1 text-xs bg-gray-200 rounded hover:bg-gray-300"
                  onClick={() => setSeparatorText(',')}
                >
                  仅逗号
                </button>
                <button 
                  className="px-2 py-1 text-xs bg-gray-200 rounded hover:bg-gray-300"
                  onClick={() => setSeparatorText('\t')}
                >
                  制表符
                </button>
              </div>
            </div>
            
            {/* 常用格式组合 */}
            <div>
              <label className="block text-gray-600 text-sm mb-1">常用格式组合：</label>
              <div className="flex flex-wrap gap-2">
                <button 
                  className="px-2 py-1 text-xs bg-gray-200 rounded hover:bg-gray-300"
                  onClick={() => {
                    setPrefixText('[');
                    setSuffixText(']');
                    setSeparatorText(',\n');
                  }}
                >
                  JSON数组
                </button>
                <button 
                  className="px-2 py-1 text-xs bg-gray-200 rounded hover:bg-gray-300"
                  onClick={() => {
                    setPrefixText('');
                    setSuffixText('');
                    setSeparatorText('\n');
                  }}
                >
                  纯文本
                </button>
                <button 
                  className="px-2 py-1 text-xs bg-gray-200 rounded hover:bg-gray-300"
                  onClick={() => {
                    setPrefixText('{');
                    setSuffixText('}');
                    setSeparatorText(',\n');
                  }}
                >
                  JSON对象
                </button>
              </div>
            </div>
            
            {/* 其他选项 */}
            <div className="col-span-2 flex gap-4 mt-2">
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="wrapInQuotes"
                  checked={wrapInQuotes}
                  onChange={e => setWrapInQuotes(e.target.checked)}
                  className="mr-2"
                />
                <label htmlFor="wrapInQuotes" className="text-gray-600">将每个结果用引号包裹</label>
              </div>
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="formatIndent"
                  checked={formatIndent}
                  onChange={e => setFormatIndent(e.target.checked)}
                  className="mr-2"
                />
                <label htmlFor="formatIndent" className="text-gray-600">美化JSON格式（缩进）</label>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      {/* 搜索和筛选 */}
      <div className="flex gap-4 my-4">
        <div className="flex-1">
          <input
            type="text"
            placeholder="搜索钱包地址、名称或分组"
            className="w-full p-2 border rounded"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
        <div>
          <select
            className="p-2 border rounded"
            value={selectedGroup}
            onChange={e => setSelectedGroup(e.target.value)}
          >
            {groups.map(group => (
              <option key={group} value={group}>{group}</option>
            ))}
          </select>
        </div>
      </div>
      
      {/* 结果区域 */}
      <div className="border rounded-lg p-4 bg-white">
        <div className="flex justify-between items-center mb-2">
          <span className="font-medium text-black">生成结果</span>
          {result && (
            <button
              onClick={copyToClipboard}
              className="flex items-center gap-1 px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-md text-black"
            >
              <Copy size={20} />
              {copySuccess ? '已复制' : '复制结果'}
            </button>
          )}
        </div>
        <textarea
          className="w-full h-64 p-3 border rounded font-mono text-sm bg-gray-50 text-black"
          value={result}
          readOnly
          placeholder="转换结果将显示在这里..."
        />
      </div>
    </>
  );

  // 根据当前页面渲染内容
  const renderContent = () => {
    switch (currentPage) {
      case PAGES.EXTRACT:
        return renderExtractPage();
      case PAGES.WALLETS:
        return renderWalletsPage();
      case PAGES.GENERATE:
        return renderGeneratePage();
      default:
        return null;
    }
  };

  // 渲染顶部选项卡
  const renderTabs = () => (
    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl shadow-sm mb-6 overflow-hidden border border-gray-200">
      <div className="flex">
        {Object.entries(PAGES).map(([key, page]) => {
          // 为每个选项卡选择对应的图标
          let Icon;
          switch(key) {
            case 'EXTRACT':
              Icon = FileText;
              break;
            case 'WALLETS':
              Icon = DatabaseIcon;
              break;
            case 'GENERATE':
              Icon = FileOutput;
              break;
            default:
              Icon = FileText;
          }
          
          const isActive = currentPage === page;
          
          return (
            <button
              key={page}
              onClick={() => setCurrentPage(page)}
              className={`relative flex-1 flex items-center justify-center py-5 px-6 transition-all duration-300 ${
                isActive
                  ? 'bg-white text-blue-600 font-semibold shadow-sm'
                  : 'text-gray-600 hover:bg-white/50 hover:text-gray-900'
              }`}
            >
              <div className="flex items-center">
                <Icon size={20} className={`mr-3 ${isActive ? 'text-blue-600' : 'text-gray-500'}`} />
                <span className="text-base">{page}</span>
              </div>
              {isActive && (
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-600"></div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  // 主渲染函数
  return (
    <div className="max-w-6xl mx-auto p-4 space-y-4 text-black">
      <h2 className="text-xl font-bold text-center">监控转换</h2>
      {renderTabs()}
      {renderContent()}
    </div>
  );
};

export default FormatConverter; 