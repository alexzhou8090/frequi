import { ref, computed, onMounted, onUnmounted } from 'vue'
import axios from 'axios'
import { getCurrentConfig, REMOTE_DATA_CONFIG } from '@/config/remoteData'

interface LatestData {
  date: number
  open: number
  high: number
  low: number
  close: number
  volume: number
  rsi: number
  macd: number
  macdsignal: number
  macdhist: number
  macd_golden_cross: boolean
  macd_death_cross: boolean
  macd_above_signal: boolean
  macd_below_signal: boolean
  rsi_1h: number
  macd_1h: number
  macdsignal_1h: number
  macdhist_1h: number
  macd_golden_cross_1h: boolean
  macd_death_cross_1h: boolean
  macd_above_signal_1h: boolean
  macd_below_signal_1h: boolean
  macd_adhesion_1h: boolean
  macd_adhesion_3periods_1h: boolean
  is_adhesion_1h: boolean
  adhesion_duration_1h: number
  adhesion_3periods_1h: boolean
  adhesion_5periods_1h: boolean
  adhesion_10periods_1h: boolean
  adhesion_strength_1h: number
  adhesion_avg_strength_1h: number
  adhesion_end_1h: boolean
  breakout_direction_1h: number
  breakout_strength_1h: number
  breakout_type_1h: string
  adhesion_state_1h: string
  volume_mean_1h: number
  volume_ratio_1h: number
  volume_change_1h: number
  price_change_1h: number
  enter_long: number
  exit_long: number
}

interface RealtimeData {
  realtime_rsi: number
  last_updated: string
  realtime_volume_change: number
  realtime_sell_rsi_base: number
  realtime_sell_rsi_correction: number
  realtime_sell_rsi_threshold: number
  realtime_buy_rsi_base: number
  realtime_buy_rsi_correction: number
  realtime_buy_rsi_threshold: number
  realtime_price: number
  realtime_volume: number
}

interface RsiSeries {
  interested: Record<string, number>
  all: Record<string, number>
}

export function useRealTimeData() {
  // 在函数内部获取配置，确保环境变量正确读取
  const config = getCurrentConfig()
  const files = REMOTE_DATA_CONFIG.files
  
  // 强制输出日志，确保能看到组件被调用
  console.log('\n='.repeat(80))
  console.log('🚀 useRealTimeData 初始化 - 强制日志输出')
  console.log('='.repeat(80))
  console.log('📍 当前时间:', new Date().toLocaleString())
  console.log('🌐 环境信息:', {
    env: import.meta.env?.MODE,
    isDev: import.meta.env?.MODE === 'development',
    baseUrl: config.baseUrl,
    timeout: config.timeout,
    files: files
  })
  
  // 输出配置详情
  console.log('📋 远程数据配置详情:', {
    config,
    REMOTE_DATA_CONFIG,
    'meta.env': import.meta.env
  })
  console.log('='.repeat(80) + '\n')
  
  const latestData = ref<LatestData[]>([])
  const realtimeData = ref<RealtimeData | null>(null)
  const rsiSeries = ref<RsiSeries | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const isInitialLoad = ref(true) // 标识是否为初始加载
  const lastUpdateTime = ref<string>('')
  
  let intervalId: number | null = null

  // 获取最新的数据项
  const currentData = computed(() => {
    return latestData.value.length > 0 ? latestData.value[0] : null
  })

  // MACD状态计算
  const macdStatus = computed(() => {
    const data = currentData.value
    if (!data) return null

    return {
      // 1小时MACD状态
      h1: {
        macd: data.macd_1h,
        signal: data.macdsignal_1h,
        histogram: data.macdhist_1h,
        goldenCross: data.macd_golden_cross_1h,
        deathCross: data.macd_death_cross_1h,
        aboveSignal: data.macd_above_signal_1h,
        belowSignal: data.macd_below_signal_1h,
        trend: data.macd_above_signal_1h ? 'bullish' : 'bearish'
      },
      // 当前时间框架MACD状态
      current: {
        macd: data.macd,
        signal: data.macdsignal,
        histogram: data.macdhist,
        goldenCross: data.macd_golden_cross,
        deathCross: data.macd_death_cross,
        aboveSignal: data.macd_above_signal,
        belowSignal: data.macd_below_signal,
        trend: data.macd_above_signal ? 'bullish' : 'bearish'
      }
    }
  })

  // 粘黏状态
  const adhesionStatus = computed(() => {
    const data = currentData.value
    if (!data) return null

    // 使用实际存在的字段，并提供默认值
    return {
      isAdhesion: data.is_adhesion_1h || data.macd_adhesion_1h || false,
      macdAdhesion: data.macd_adhesion_1h || false,
      adhesion3Periods: data.adhesion_3periods_1h || data.macd_adhesion_3periods_1h || false,
      adhesion5Periods: data.adhesion_5periods_1h || false,
      adhesion10Periods: data.adhesion_10periods_1h || false,
      duration: data.adhesion_duration_1h || 0,
      strength: data.adhesion_strength_1h || data.macd_adhesion_1h ? 1 : 0, // 如果有粘黏则默认强度为1
      avgStrength: data.adhesion_avg_strength_1h || 0,
      adhesionEnd: data.adhesion_end_1h || false,
      breakoutDirection: data.breakout_direction_1h || 0,
      breakoutStrength: data.breakout_strength_1h || (data.macd_adhesion_1h ? 0.5 : 0), // 如果有粘黏则默认突破强度为0.5
      breakoutType: data.breakout_type_1h || (data.macd_adhesion_1h ? 'MACD粘黏' : '无突破'),
      state: data.adhesion_state_1h || (data.macd_adhesion_1h ? '粘黏中' : '无粘黏')
    }
  })

  // RSI买卖信号
  const rsiSignals = computed(() => {
    const realtime = realtimeData.value
    const data = currentData.value
    if (!realtime || !data) return null

    // 获取MACD状态（使用1小时数据）
    const isGoldenCross = data.macd_above_signal_1h // 金叉状态：MACD在信号线上方
    const isDeathCross = data.macd_below_signal_1h  // 死叉状态：MACD在信号线下方
    
    // 根据MACD状态动态确定买入基础阈值
    const buyRsiBase = isGoldenCross ? 45.0 : 25.0 // 金叉时45，死叉时25
    
    // 使用原有的修正值逻辑
    const buyThreshold = buyRsiBase + realtime.realtime_buy_rsi_correction
    
    // 卖出阈值保持75.05不变（金叉死叉都一样）
    const sellThreshold = realtime.realtime_sell_rsi_base + realtime.realtime_sell_rsi_correction

    return {
      current: {
        rsi: realtime.realtime_rsi,
        rsi1h: data.rsi_1h,
        rsiCurrent: data.rsi
      },
      buy: {
        base: buyRsiBase, // 动态基础阈值
        correction: realtime.realtime_buy_rsi_correction,
        threshold: buyThreshold, // 动态计算的最终阈值
        shouldBuy: realtime.realtime_rsi <= buyThreshold,
        macdState: isGoldenCross ? 'golden_cross' : 'death_cross' // 增加MACD状态信息
      },
      sell: {
        base: realtime.realtime_sell_rsi_base,
        correction: realtime.realtime_sell_rsi_correction,
        threshold: sellThreshold,
        shouldSell: realtime.realtime_rsi >= sellThreshold
      }
    }
  })

  // 价格和成交量信息
  const priceVolumeInfo = computed(() => {
    const realtime = realtimeData.value
    const data = currentData.value
    if (!realtime || !data) return null

    return {
      realtime: {
        price: realtime.realtime_price,
        volume: realtime.realtime_volume,
        volumeChange: realtime.realtime_volume_change
      },
      latest: {
        price: data.close,
        volume: data.volume,
        volumeRatio: data.volume_rate_1h,
        volumeChange: data.volume_change_1h,
        priceChange: data.price_change_1h
      }
    }
  })

  // 获取数据（带重试机制）
  async function fetchData(silentRefresh = false) {
    let attempt = 0
    
    while (attempt < config.retryAttempts) {
      try {
        // 只有初始加载或手动刷新时才显示加载状态
        if (!silentRefresh) {
          loading.value = true
        }
        
        if (attempt === 0) {
          error.value = null
        }

        // 从远程文件服务器获取数据
        console.log(`获取远程数据 (${attempt + 1}/${config.retryAttempts}): ${config.baseUrl}`)
        
        const axiosConfig = {
          timeout: config.timeout,
          headers: {
            'Accept': 'application/json',
            'Cache-Control': 'no-cache'
          }
        }
        
        const [latestResponse, realtimeResponse, rsiResponse] = await Promise.all([
          axios.get(`${config.baseUrl}/${files.latest}`, axiosConfig),
          axios.get(`${config.baseUrl}/${files.realtime}`, axiosConfig),
          axios.get(`${config.baseUrl}/${files.rsiSeries}`, axiosConfig)
        ])

        latestData.value = latestResponse.data
        realtimeData.value = realtimeResponse.data
        rsiSeries.value = rsiResponse.data
        lastUpdateTime.value = new Date().toLocaleString()
        
        // 详细的数据加载日志
        console.log('✅ 远程数据获取成功', {
          latestDataCount: Array.isArray(latestResponse.data) ? latestResponse.data.length : 'N/A',
          realtimeRSI: realtimeResponse.data?.realtime_rsi,
          realtimePrice: realtimeResponse.data?.realtime_price,
          rsiSeriesCount: Object.keys(rsiResponse.data?.interested || {}).length,
          timestamp: new Date().toISOString()
        })
        
        // 初始加载完成
        if (isInitialLoad.value) {
          isInitialLoad.value = false
          console.log('🎉 初始数据加载完成')
        }
        
        break // 成功后退出循环

      } catch (err: any) {
        attempt++
        const errorMsg = `获取远程数据失败 (${attempt}/${config.retryAttempts})`
        
        console.error(errorMsg, {
          error: err,
          message: err.message,
          code: err.code,
          status: err.response?.status,
          statusText: err.response?.statusText,
          headers: err.response?.headers,
          config: {
            url: err.config?.url,
            method: err.config?.method,
            timeout: err.config?.timeout
          }
        })
        
        if (attempt >= config.retryAttempts) {
          // 所有重试都失败 - 提供更详细的错误信息
          let detailedError = '未知错误'
          
          if (err.code === 'NETWORK_ERROR' || err.message.includes('Network Error')) {
            detailedError = `网络连接失败，请检查文件服务器是否正常运行 (${config.baseUrl})`
          } else if (err.code === 'ECONNREFUSED') {
            detailedError = `连接被拒绝，服务器可能未启动 (${config.baseUrl})`
          } else if (err.response?.status === 404) {
            detailedError = '数据文件不存在，请检查服务器中的数据文件路径'
          } else if (err.code === 'ENOTFOUND') {
            detailedError = `DNS解析失败，无法找到服务器 (${config.baseUrl})`
          } else if (err.code === 'ETIMEDOUT' || err.code === 'ECONNABORTED') {
            detailedError = `请求超时，服务器响应时间超过${config.timeout}ms`
          } else if (err.response?.status === 403) {
            detailedError = 'CORS跨域访问被拒绝或IP被限制'
          } else if (err.response?.status === 429) {
            detailedError = '请求过于频繁，触发服务器限流'
          } else if (err.response?.status >= 500) {
            detailedError = `服务器内部错误 (${err.response.status}): ${err.response.statusText}`
          } else {
            detailedError = `请求失败 (${err.response?.status || err.code}): ${err.message}`
          }
          
          error.value = detailedError
          console.error('🚨 最终错误详情:', {
            baseUrl: config.baseUrl,
            files,
            error: detailedError,
            originalError: err
          })
        } else {
          // 还有重试机会，等待一段时间后重试
          await new Promise(resolve => setTimeout(resolve, config.retryDelay || 1000))
        }
      } finally {
        if (!silentRefresh && attempt >= config.retryAttempts) {
          loading.value = false
        }
      }
    }
  }

  // 开始自动刷新
  function startAutoRefresh(interval = 5000) {
    stopAutoRefresh()
    intervalId = setInterval(() => {
      // 自动刷新使用静默模式，不影响用户体验
      fetchData(true)
    }, interval)
  }

  // 手动刷新函数
  function manualRefresh() {
    // 手动刷新显示加载状态
    fetchData(false)
  }

  // 停止自动刷新
  function stopAutoRefresh() {
    if (intervalId) {
      clearInterval(intervalId)
      intervalId = null
    }
  }

  // 组件挂载时获取数据
  onMounted(() => {
    fetchData()
    startAutoRefresh()
  })

  // 组件卸载时清理定时器
  onUnmounted(() => {
    stopAutoRefresh()
  })

  return {
    latestData,
    realtimeData,
    rsiSeries,
    loading,
    error,
    isInitialLoad,
    lastUpdateTime,
    currentData,
    macdStatus,
    adhesionStatus,
    rsiSignals,
    priceVolumeInfo,
    fetchData,
    manualRefresh,
    startAutoRefresh,
    stopAutoRefresh
  }
}