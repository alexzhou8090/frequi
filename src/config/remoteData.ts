// FreqUI 远程数据服务器配置
export const REMOTE_DATA_CONFIG = {
  // 生产环境配置
  production: {
    baseUrl: '/remote-data',  // 使用代理路径解决CORS问题
    timeout: 10000,
    retryAttempts: 3,
    retryDelay: 1000
  },
  
  // 本地开发环境配置 - 使用代理路径解决CORS问题
  development: {
    baseUrl: '/remote-data',  // 使用代理路径解决CORS问题
    timeout: 8000,
    retryAttempts: 2,
    retryDelay: 500
  },
  
  // 数据文件路径
  files: {
    latest: 'latest_df.json',
    realtime: 'realtimes.json',
    rsiSeries: 'rsi_series.json'
  }
}

// 根据环境获取配置
export function getDataConfig(environment: 'production' | 'development' = 'production') {
  return REMOTE_DATA_CONFIG[environment]
}

// 获取当前使用的配置
export function getCurrentConfig() {
  // 检查环境变量
  const mode = import.meta.env?.MODE
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost'
  const port = typeof window !== 'undefined' ? window.location.port : '3001'
  
  // 在开发环境下强制使用本地配置
  const isDev = mode === 'development' || hostname === '127.0.0.1' || hostname === 'localhost'
  
  console.log('🔧 环境配置检查:', {
    'import.meta.env.MODE': mode,
    'hostname': hostname,
    'port': port,
    'isDev': isDev,
    'forcedLocal': isDev
  })
  
  // 强制在开发环境下使用本地配置
  const config = getDataConfig(isDev ? 'development' : 'production')
  
  console.log('📋 当前使用配置:', {
    environment: isDev ? 'development' : 'production',
    config: config
  })
  
  return config
}