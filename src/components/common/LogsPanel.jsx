import React, { useState, useCallback } from 'react';
import { ChevronDown, ChevronUp, Trash2, Download, Copy } from 'lucide-react';

/**
 * 日志面板组件
 * @param {Array} logs - 日志列表 [{id, time, message, type}]
 * @param {function} onClear - 清空日志回调
 * @param {boolean} showExport - 是否显示导出按钮
 * @param {boolean} defaultExpanded - 默认是否展开
 * @param {string} title - 面板标题
 * @param {number} maxHeight - 最大高度 (px)
 */
const LogsPanel = ({
  logs = [],
  onClear,
  showExport = false,
  defaultExpanded = true,
  title = '操作日志',
  maxHeight = 200
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  // 获取日志样式
  const getLogStyle = (type) => {
    switch (type) {
      case 'error':
        return 'bg-red-100 text-red-800';
      case 'success':
        return 'bg-green-100 text-green-800';
      case 'warning':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-blue-50 text-blue-800';
    }
  };

  // 导出日志
  const handleExport = useCallback(() => {
    const content = logs.map(log => 
      `[${log.time}] [${log.type?.toUpperCase() || 'INFO'}] ${log.message}`
    ).join('\n');
    
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `logs_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [logs]);

  // 复制所有日志
  const handleCopyAll = useCallback(async () => {
    const content = logs.map(log => 
      `[${log.time}] [${log.type?.toUpperCase() || 'INFO'}] ${log.message}`
    ).join('\n');
    
    try {
      await navigator.clipboard.writeText(content);
    } catch (err) {
      console.error('复制失败:', err);
    }
  }, [logs]);

  return (
    <div className="bg-white shadow-md rounded-lg overflow-hidden">
      {/* 标题栏 */}
      <div className="flex justify-between items-center px-4 py-3 bg-gray-50 border-b">
        <div className="flex items-center">
          <h3 className="text-lg font-medium text-black">{title}</h3>
          {logs.length > 0 && (
            <span className="ml-2 px-2 py-0.5 bg-gray-200 text-gray-700 text-xs rounded-full">
              {logs.length}
            </span>
          )}
        </div>
        
        <div className="flex items-center space-x-2">
          {showExport && logs.length > 0 && (
            <>
              <button
                onClick={handleCopyAll}
                className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded"
                title="复制所有日志"
              >
                <Copy className="w-4 h-4" />
              </button>
              <button
                onClick={handleExport}
                className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded"
                title="导出日志"
              >
                <Download className="w-4 h-4" />
              </button>
            </>
          )}
          
          {onClear && logs.length > 0 && (
            <button
              onClick={onClear}
              className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded"
              title="清空日志"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          
          <button
            onClick={() => setExpanded(!expanded)}
            className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>
      
      {/* 日志内容 */}
      {expanded && (
        <div 
          className="overflow-y-auto p-3 bg-gray-50"
          style={{ maxHeight: `${maxHeight}px` }}
        >
          {logs.length === 0 ? (
            <div className="text-center text-gray-500 py-4">
              暂无日志
            </div>
          ) : (
            <div className="space-y-1">
              {logs.map(log => (
                <div 
                  key={log.id} 
                  className={`text-sm p-2 rounded ${getLogStyle(log.type)}`}
                >
                  <span className="text-xs text-gray-500 mr-2">[{log.time}]</span>
                  <span>{log.message}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/**
 * 日志记录 Hook
 * @param {number} maxLogs - 最大日志数量
 * @returns {Object} { logs, addLog, clearLogs, updateLog }
 */
export const useLogger = (maxLogs = 50) => {
  const [logs, setLogs] = React.useState([]);

  const addLog = useCallback((message, type = 'info') => {
    const logEntry = {
      id: Date.now() + Math.random(),
      time: new Date().toLocaleTimeString(),
      message,
      type
    };
    
    setLogs(prev => {
      const newLogs = [logEntry, ...prev];
      return newLogs.slice(0, maxLogs);
    });
    
    return logEntry.id;
  }, [maxLogs]);

  const updateLog = useCallback((id, message, type) => {
    setLogs(prev => prev.map(log => 
      log.id === id 
        ? { ...log, message, ...(type && { type }) }
        : log
    ));
  }, []);

  const clearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  return { logs, addLog, clearLogs, updateLog };
};

export default LogsPanel;
