import { ref, computed } from 'vue'
import axios from 'axios'

/**
 * 本地文件访问组合式函数
 * 用于访问机器上其他路径的文件
 */

interface LocalFileConfig {
  baseUrl?: string
  timeout?: number
  retries?: number
}

interface FileMetadata {
  path: string
  size?: number
  lastModified?: string
  type?: string
}

export function useLocalFiles(config: LocalFileConfig = {}) {
  const loading = ref(false)
  const error = ref<string | null>(null)
  const fileCache = ref<Map<string, any>>(new Map())
  
  // 配置
  const baseUrl = config.baseUrl || '/localfiles'
  const timeout = config.timeout || 10000
  const retries = config.retries || 3
  
  // 健康检查
  const checkServerHealth = async (): Promise<boolean> => {
    try {
      const response = await axios.get(`${baseUrl}/health`, { timeout: 5000 })
      return response.status === 200
    } catch (err) {
      console.warn('Local file server not available:', err)
      return false
    }
  }
  
  // 读取文件
  const readFile = async <T = any>(filePath: string, useCache = true): Promise<T | null> => {
    // 检查缓存
    if (useCache && fileCache.value.has(filePath)) {
      return fileCache.value.get(filePath)
    }
    
    loading.value = true
    error.value = null
    
    let attempts = 0
    while (attempts < retries) {
      try {
        const response = await axios.get(`${baseUrl}/${filePath}`, {
          timeout,
          headers: {
            'Cache-Control': 'no-cache'
          }
        })
        
        const data = response.data
        
        // 缓存结果
        if (useCache) {
          fileCache.value.set(filePath, data)
        }
        
        loading.value = false
        return data
        
      } catch (err: any) {
        attempts++
        console.warn(`Attempt ${attempts} failed for ${filePath}:`, err.message)
        
        if (attempts >= retries) {
          error.value = `Failed to read file ${filePath}: ${err.message}`
          loading.value = false
          return null
        }
        
        // 等待后重试
        await new Promise(resolve => setTimeout(resolve, 1000 * attempts))
      }
    }
    
    loading.value = false
    return null
  }
  
  // 读取JSON文件
  const readJsonFile = async <T = any>(filePath: string, useCache = true): Promise<T | null> => {
    const data = await readFile<T>(filePath, useCache)
    return data
  }
  
  // 读取文本文件
  const readTextFile = async (filePath: string, useCache = true): Promise<string | null> => {
    const data = await readFile<string>(filePath, useCache)
    return data
  }
  
  // 批量读取文件
  const readMultipleFiles = async <T = any>(filePaths: string[], useCache = true): Promise<Array<T | null>> => {
    const promises = filePaths.map(path => readFile<T>(path, useCache))
    return Promise.all(promises)
  }
  
  // 清除缓存
  const clearCache = (filePath?: string) => {
    if (filePath) {
      fileCache.value.delete(filePath)
    } else {
      fileCache.value.clear()
    }
  }
  
  // 监听文件变化（需要配合后端实现）
  const watchFile = (filePath: string, callback: (data: any) => void, interval = 5000) => {
    let lastModified: string | null = null
    
    const check = async () => {
      try {
        const response = await axios.head(`${baseUrl}/${filePath}`)
        const currentModified = response.headers['last-modified']
        
        if (lastModified && currentModified !== lastModified) {
          // 文件已变化，重新读取
          const data = await readFile(filePath, false)
          if (data) {
            callback(data)
          }
        }
        
        lastModified = currentModified
      } catch (err) {
        console.warn('Error watching file:', err)
      }
    }
    
    const intervalId = setInterval(check, interval)
    check() // 立即检查一次
    
    return () => clearInterval(intervalId)
  }
  
  // 计算属性
  const isServerAvailable = computed(() => !loading.value && !error.value)
  const cacheSize = computed(() => fileCache.value.size)
  
  return {
    // 状态
    loading,
    error,
    isServerAvailable,
    cacheSize,
    
    // 方法
    checkServerHealth,
    readFile,
    readJsonFile,
    readTextFile,
    readMultipleFiles,
    clearCache,
    watchFile
  }
}

// 使用示例
export const useLocalDataFiles = () => {
  const localFiles = useLocalFiles({
    baseUrl: '/localfiles',
    timeout: 15000,
    retries: 2
  })
  
  // 读取交易数据
  const readTradingData = async (filename: string) => {
    return await localFiles.readJsonFile(`trading-data/${filename}`)
  }
  
  // 读取策略配置
  const readStrategyConfig = async (strategyName: string) => {
    return await localFiles.readJsonFile(`strategies/${strategyName}.json`)
  }
  
  // 读取日志文件
  const readLogFile = async (logPath: string) => {
    return await localFiles.readTextFile(`logs/${logPath}`)
  }
  
  return {
    ...localFiles,
    readTradingData,
    readStrategyConfig,
    readLogFile
  }
}