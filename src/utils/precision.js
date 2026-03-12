/**
 * 精度处理工具
 * 用于安全处理加密货币金额，避免 JavaScript 浮点数精度问题
 */
import BigNumber from 'bignumber.js';

// 配置 BigNumber
BigNumber.config({
  DECIMAL_PLACES: 18,      // 最大小数位数
  ROUNDING_MODE: BigNumber.ROUND_DOWN, // 向下取整，避免超出余额
  EXPONENTIAL_AT: [-18, 18] // 避免科学计数法
});

/**
 * 安全加法
 * @param {string|number} a 
 * @param {string|number} b 
 * @returns {string}
 */
export const safeAdd = (a, b) => {
  return new BigNumber(a || 0).plus(new BigNumber(b || 0)).toString();
};

/**
 * 安全减法
 * @param {string|number} a 
 * @param {string|number} b 
 * @returns {string}
 */
export const safeSubtract = (a, b) => {
  return new BigNumber(a || 0).minus(new BigNumber(b || 0)).toString();
};

/**
 * 安全乘法
 * @param {string|number} a 
 * @param {string|number} b 
 * @returns {string}
 */
export const safeMultiply = (a, b) => {
  return new BigNumber(a || 0).times(new BigNumber(b || 0)).toString();
};

/**
 * 安全除法
 * @param {string|number} a 
 * @param {string|number} b 
 * @returns {string}
 */
export const safeDivide = (a, b) => {
  if (new BigNumber(b || 0).isZero()) {
    return '0';
  }
  return new BigNumber(a || 0).dividedBy(new BigNumber(b || 0)).toString();
};

/**
 * 安全格式化显示（固定小数位）
 * @param {string|number} value 
 * @param {number} decimals 小数位数，默认6
 * @returns {string}
 */
export const safeFormat = (value, decimals = 6) => {
  if (!value && value !== 0) return '0';
  return new BigNumber(value).toFixed(decimals);
};

/**
 * 安全格式化显示（移除尾部0）
 * @param {string|number} value 
 * @param {number} maxDecimals 最大小数位数，默认8
 * @returns {string}
 */
export const safeFormatTrim = (value, maxDecimals = 8) => {
  if (!value && value !== 0) return '0';
  const bn = new BigNumber(value);
  // 先限制小数位，再移除尾部0
  return bn.decimalPlaces(maxDecimals, BigNumber.ROUND_DOWN).toString();
};

/**
 * 生成随机金额（用于提币）
 * 基础金额 + 随机小数部分
 * @param {string} baseAmount 基础金额
 * @param {number} randomStart 随机范围开始 (如 1 表示 0.000001)
 * @param {number} randomEnd 随机范围结束 (如 999999 表示 0.999999)
 * @returns {string} 最终金额，8位小数
 */
export const generateRandomAmount = (baseAmount, randomStart, randomEnd) => {
  if (!baseAmount || new BigNumber(baseAmount).isNaN() || new BigNumber(baseAmount).isLessThanOrEqualTo(0)) {
    return '0';
  }
  
  // 生成随机整数
  const randomInt = Math.floor(Math.random() * (randomEnd - randomStart + 1) + randomStart);
  
  // 将随机整数转换为小数部分 (例如: 123456 -> 0.123456)
  const randomDecimalStr = randomInt.toString().padStart(6, '0');
  const randomDecimal = new BigNumber('0.' + randomDecimalStr);
  
  // 基础金额 + 随机小数
  const result = new BigNumber(baseAmount).plus(randomDecimal);
  
  // 返回8位小数
  return result.toFixed(8);
};

/**
 * 计算金额范围（用于显示提币范围）
 * @param {string} baseAmount 基础金额
 * @param {number} randomStart 随机范围开始
 * @param {number} randomEnd 随机范围结束
 * @returns {{ min: string, max: string }}
 */
export const calculateAmountRange = (baseAmount, randomStart, randomEnd) => {
  if (!baseAmount || new BigNumber(baseAmount).isNaN() || new BigNumber(baseAmount).isLessThanOrEqualTo(0)) {
    return { min: '0', max: '0' };
  }
  
  const base = new BigNumber(baseAmount);
  
  // 最小值: 基础金额 + 最小随机小数
  const minDecimalStr = randomStart.toString().padStart(6, '0');
  const minDecimal = new BigNumber('0.' + minDecimalStr);
  const min = base.plus(minDecimal).toFixed(8);
  
  // 最大值: 基础金额 + 最大随机小数
  const maxDecimalStr = randomEnd.toString().padStart(6, '0');
  const maxDecimal = new BigNumber('0.' + maxDecimalStr);
  const max = base.plus(maxDecimal).toFixed(8);
  
  return { min, max };
};

/**
 * 验证金额是否有效
 * @param {string|number} value 
 * @returns {boolean}
 */
export const isValidAmount = (value) => {
  if (!value && value !== 0) return false;
  const bn = new BigNumber(value);
  return !bn.isNaN() && bn.isGreaterThan(0);
};

/**
 * 比较两个金额
 * @param {string|number} a 
 * @param {string|number} b 
 * @returns {number} -1: a < b, 0: a == b, 1: a > b
 */
export const compareAmount = (a, b) => {
  return new BigNumber(a || 0).comparedTo(new BigNumber(b || 0));
};

/**
 * 检查金额是否大于0
 * @param {string|number} value 
 * @returns {boolean}
 */
export const isPositive = (value) => {
  return new BigNumber(value || 0).isGreaterThan(0);
};

// 导出 BigNumber 供直接使用
export { BigNumber };
