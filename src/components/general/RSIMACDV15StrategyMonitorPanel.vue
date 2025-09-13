<template>
  <div class="strategy-panel p-4" v-if="!loading || !isInitialLoad">
    <!-- 核心决策信号 -->
    <Card class="mb-4 border-2" :class="getDecisionCardClass()">
      <template #title>
        <div class="flex items-center justify-between">
          <div class="flex items-center">
            <i :class="getDecisionIcon()" class="text-2xl mr-2"></i>
            <span class="text-xl font-bold">{{ getDecisionText() }}</span>
          </div>
          <div class="text-right">
            <div class="text-lg font-bold">{{ getSignalStrength() }}</div>
            <div class="text-xs text-gray-600">信号强度</div>
            <div class="text-xs text-gray-500 mt-1">策略: realtime_strategy_v15.py</div>
          </div>
        </div>
      </template>
      <template #content>
        <div class="grid grid-cols-3 gap-4">
          <!-- RSI核心 -->
          <div class="text-center p-3 bg-gray-50 rounded">
            <div class="text-2xl font-bold" :class="getRSIColorClass()">
              {{ rsiSignals?.current.rsi.toFixed(1) || '-' }}
            </div>
            <div class="text-sm text-gray-600">当前RSI</div>
            <div class="text-xs mt-1">
              买≤{{ rsiSignals?.buy?.threshold?.toFixed(1) || '-' }} | 
              卖≥{{ rsiSignals?.sell?.threshold?.toFixed(1) || '-' }}
            </div>
          </div>

          <!-- MACD趋势 -->
          <div class="text-center p-3 bg-gray-50 rounded">
            <div class="flex items-center justify-center mb-1">
              <i :class="getMACDTrendIcon()" class="text-lg mr-1"></i>
              <span class="font-bold">{{ getMACDTrendText() }}</span>
            </div>
            <div class="text-sm text-gray-600">MACD趋势</div>
            <div class="text-xs mt-1">
              {{ macdStatus?.h1?.histogram?.toFixed(6) || '-' }}
            </div>
          </div>

          <!-- 粘黏突破 -->
          <div class="text-center p-3 bg-gray-50 rounded">
            <div class="flex items-center justify-center mb-1">
              <i :class="getAdhesionIcon()" class="text-lg mr-1"></i>
              <span class="font-bold">{{ getAdhesionText() }}</span>
            </div>
            <div class="text-sm text-gray-600">粘黏状态</div>
            <div class="text-xs mt-1">
              {{ adhesionStatus?.breakoutType || '无突破' }}
            </div>
          </div>
        </div>
      </template>
    </Card>

    <!-- 关键指标监控 -->
    <div class="grid grid-cols-2 gap-4 mb-4">
      <!-- 价格动量 -->
      <Card class="border border-gray-200">
        <template #title>
          <div class="flex items-center">
            <i class="pi pi-chart-line mr-2 text-blue-500"></i>
            价格动量
          </div>
        </template>
        <template #content>
          <div class="space-y-2">
            <div class="flex justify-between">
              <span class="text-sm">实时价格:</span>
              <span class="font-mono font-semibold">
                {{ priceVolumeInfo?.realtime.price.toFixed(4) || '-' }}
              </span>
            </div>
            <div class="flex justify-between">
              <span class="text-sm">1H变化:</span>
              <span class="font-mono" :class="getPriceChangeClass()">
                {{ getPriceChangeText() }}
              </span>
            </div>
            <div class="flex justify-between">
              <span class="text-sm">量比:</span>
              <span class="font-mono" :class="getVolumeRatioClass()">
                {{ (priceVolumeInfo?.latest?.volumeRatio?.toFixed(2) || '-') }}x
              </span>
            </div>
          </div>
        </template>
      </Card>

      <!-- 技术状态 -->
      <Card class="border border-gray-200">
        <template #title>
          <div class="flex items-center">
            <i class="pi pi-sitemap mr-2 text-purple-500"></i>
            技术状态
          </div>
        </template>
        <template #content>
          <div class="space-y-2">
            <div class="flex justify-between">
              <span class="text-sm">MACD:</span>
              <Badge v-if="macdStatus?.h1.goldenCross" value="金叉" severity="success" />
              <Badge v-else-if="macdStatus?.h1.deathCross" value="死叉" severity="danger" />
              <Badge v-else :value="macdStatus?.h1.trend === 'bullish' ? '看涨' : '看跌'" 
                     :severity="macdStatus?.h1.trend === 'bullish' ? 'info' : 'warn'" />
            </div>
            <div class="flex justify-between">
              <span class="text-sm">粘黏:</span>
              <div class="flex gap-1">
                <Badge v-if="adhesionStatus?.adhesion3Periods" value="3" severity="success" size="small" />
                <Badge v-if="adhesionStatus?.adhesion5Periods" value="5" severity="success" size="small" />
                <Badge v-if="adhesionStatus?.adhesion10Periods" value="10" severity="success" size="small" />
                <span v-if="!adhesionStatus?.isAdhesion" class="text-xs text-gray-500">无</span>
              </div>
            </div>
            <div class="flex justify-between">
              <span class="text-sm">信号:</span>
              <Badge v-if="rsiSignals?.buy.shouldBuy" value="买入" severity="success" />
              <Badge v-else-if="rsiSignals?.sell.shouldSell" value="卖出" severity="danger" />
              <Badge v-else value="观望" severity="secondary" />
            </div>
          </div>
        </template>
      </Card>
    </div>

    <!-- 策略参数概览 -->
    <Card class="border border-gray-200 mb-4">
      <template #title>
        <div class="flex items-center justify-between">
          <div class="flex items-center">
            <i class="pi pi-cog mr-2 text-green-600"></i>
            策略参数
          </div>
          <div class="text-sm text-gray-500">
            RSI动态阈值 + MACD粘黏突破 | 
            <span class="font-semibold" :class="rsiSignals?.buy.macdState === 'golden_cross' ? 'text-green-600' : 'text-red-600'">
              {{ rsiSignals?.buy.macdState === 'golden_cross' ? '金叉模式' : '死叉模式' }}
            </span>
          </div>
        </div>
      </template>
      <template #content>
        <div class="grid grid-cols-4 gap-3">
          <div class="text-center p-2 border border-green-200 rounded bg-green-50">
            <div class="font-bold text-green-700">
              {{ rsiSignals?.buy?.threshold?.toFixed(1) || '-' }}
            </div>
            <div class="text-xs text-green-600">买入阈值</div>
          </div>
          
          <div class="text-center p-2 border border-red-200 rounded bg-red-50">
            <div class="font-bold text-red-700">
              {{ rsiSignals?.sell?.threshold?.toFixed(1) || '-' }}
            </div>
            <div class="text-xs text-red-600">卖出阈值</div>
          </div>

          <div class="text-center p-2 border border-blue-200 rounded bg-blue-50">
            <div class="font-bold text-blue-700">
              {{ adhesionStatus?.strength ? (adhesionStatus.strength * 100).toFixed(1) : '-' }}%
            </div>
            <div class="text-xs text-blue-600">粘黏强度</div>
          </div>

          <div class="text-center p-2 border border-orange-200 rounded bg-orange-50">
            <div class="font-bold text-orange-700">
              {{ adhesionStatus?.breakoutStrength ? (adhesionStatus.breakoutStrength * 1000).toFixed(1) : '-' }}
            </div>
            <div class="text-xs text-orange-600">突破强度</div>
          </div>
        </div>
      </template>
    </Card>

    <!-- 价格参考区域 -->
    <Card class="border border-gray-200 mb-4">
      <template #title>
        <div class="flex items-center justify-between">
          <div class="flex items-center">
            <i class="pi pi-target mr-2 text-indigo-600"></i>
            价格参考指南
          </div>
          <div class="text-sm text-gray-500">
            基于RSI值的买卖价位建议
          </div>
        </div>
      </template>
      <template #content>
        <div class="space-y-4">
          <!-- 当前价格位置指示器 -->
          <div class="relative">
            <div class="flex justify-between items-center mb-2">
              <span class="text-sm font-medium text-gray-700">当前价格位置</span>
              <span class="font-mono text-lg font-bold">
                {{ priceVolumeInfo?.realtime.price.toFixed(4) || '-' }}
              </span>
            </div>
            <div class="w-full bg-gray-200 rounded-full h-2 relative">
              <div 
                class="h-2 rounded-full transition-all duration-300"
                :class="getCurrentPriceBarClass()"
                :style="getCurrentPriceBarStyle()"
              ></div>
              <!-- 当前价格指示器 -->
              <div 
                class="absolute top-0 w-1 h-2 bg-black rounded-full transform -translate-x-1/2 transition-all duration-300"
                :style="getCurrentPriceIndicatorStyle()"
              ></div>
            </div>
            <div class="flex justify-between text-xs text-gray-500 mt-1">
              <span>超卖区 (RSI ≤ {{ rsiSignals?.buy?.threshold?.toFixed(0) || '24' }})</span>
              <span>中性区</span>
              <span>超买区 (RSI ≥ {{ rsiSignals?.sell?.threshold?.toFixed(0) || '77' }})</span>
            </div>
          </div>

          <!-- 关键价位表格 -->
          <div class="grid grid-cols-2 gap-4">
            <!-- 买入机会 -->
            <div>
              <div class="flex items-center mb-2">
                <i class="pi pi-arrow-down text-green-600 mr-1"></i>
                <span class="text-sm font-semibold text-green-700">买入机会价位</span>
              </div>
              <div ref="buyOpportunitiesRef" class="space-y-1 max-h-64 overflow-y-auto">
                <div 
                  v-for="level in getBuyOpportunities()" 
                  :key="level.price"
                  class="flex justify-between items-center p-2 rounded text-sm"
                  :class="level.isNear ? 'bg-green-100 border border-green-300' : 'bg-gray-50'"
                >
                  <span class="font-mono">{{ level.rsi?.toFixed(2) || '-' }}：{{ level.price }}</span>
                  <div class="flex items-center space-x-2">
                    <span 
                      class="text-xs px-1 rounded"
                      :class="level.urgency === 'high' ? 'bg-green-200 text-green-800' : 
                             level.urgency === 'medium' ? 'bg-yellow-200 text-yellow-800' : 
                             'bg-gray-200 text-gray-600'"
                    >
                      {{ level.distance }}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- 卖出机会 -->
            <div>
              <div class="flex items-center mb-2">
                <i class="pi pi-arrow-up text-red-600 mr-1"></i>
                <span class="text-sm font-semibold text-red-700">卖出机会价位</span>
              </div>
              <div ref="sellOpportunitiesRef" class="space-y-1 max-h-64 overflow-y-auto">
                <div 
                  v-for="level in getSellOpportunities()" 
                  :key="level.price"
                  class="flex justify-between items-center p-2 rounded text-sm"
                  :class="level.isNear ? 'bg-red-100 border border-red-300' : 'bg-gray-50'"
                >
                  <span class="font-mono">{{ level.price }}：{{ level.rsi?.toFixed(2) || '-' }}</span>
                  <div class="flex items-center space-x-2">
                    <span 
                      class="text-xs px-1 rounded"
                      :class="level.urgency === 'high' ? 'bg-red-200 text-red-800' : 
                             level.urgency === 'medium' ? 'bg-yellow-200 text-yellow-800' : 
                             'bg-gray-200 text-gray-600'"
                    >
                      {{ level.distance }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 快速操作建议 -->
          <div class="bg-blue-50 p-3 rounded-lg border border-blue-200">
            <div class="flex items-center justify-between">
              <div class="flex items-center">
                <i class="pi pi-lightbulb mr-2 text-blue-600"></i>
                <span class="text-sm font-semibold text-blue-800">操作建议</span>
              </div>
              <div class="text-right">
                <div class="text-xs text-blue-600">{{ getActionSuggestion().type }}</div>
                <div class="font-mono text-sm font-bold text-blue-800">{{ getActionSuggestion().price }}</div>
              </div>
            </div>
            <div class="text-xs text-blue-700 mt-1">{{ getActionSuggestion().description }}</div>
          </div>
        </div>
      </template>
    </Card>

    <!-- 状态栏 -->
    <div class="flex justify-between items-center p-3 bg-gray-50 rounded border text-sm">
      <div class="flex items-center gap-4 text-gray-600">
        <div class="flex items-center">
          <i class="pi pi-clock mr-1"></i>
          <span>{{ lastUpdateTime || '未更新' }}</span>
        </div>
        <div class="flex items-center">
          <div class="w-2 h-2 bg-green-500 rounded-full animate-pulse mr-1"></div>
          <span>实时监控</span>
        </div>
        <div v-if="loading && !isInitialLoad" class="flex items-center text-blue-600">
          <i class="pi pi-spin pi-spinner mr-1"></i>
          <span>更新中...</span>
        </div>
      </div>
      
      <Button 
        @click="manualRefresh" 
        size="small" 
        severity="secondary"
        :loading="loading && !isInitialLoad"
      >
        <i class="pi pi-refresh mr-1"></i>
        刷新
      </Button>
    </div>
  </div>

  <!-- 初始加载状态 -->
  <div v-else class="flex justify-center items-center h-64">
    <ProgressSpinner />
    <span class="ml-2 text-gray-600">正在加载策略数据...</span>
  </div>

  <!-- 错误状态 -->
  <div v-if="error" class="text-red-500 text-center p-4">
    <i class="pi pi-exclamation-triangle mr-2"></i>
    {{ error }}
    <Button @click="manualRefresh" size="small" class="ml-2">重新加载</Button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue'
import { useRealTimeData } from '@/composables/useRealTimeData'

const {
  loading,
  error,
  isInitialLoad,
  lastUpdateTime,
  macdStatus,
  adhesionStatus,
  rsiSignals,
  priceVolumeInfo,
  rsiSeries,
  manualRefresh
} = useRealTimeData()

// 买入和卖出机会列表的ref引用
const buyOpportunitiesRef = ref<HTMLElement | null>(null)
const sellOpportunitiesRef = ref<HTMLElement | null>(null)

// 当数据更新时，滚动到接近当前价格和RSI的位置
watch([priceVolumeInfo, rsiSignals], () => {
  nextTick(() => {
    scrollToNearbyPrices()
  })
}, { deep: true })

// 滚动到接近当前价格和RSI的位置
function scrollToNearbyPrices() {
  // 滚动买入机会列表
  if (buyOpportunitiesRef.value) {
    const firstNearItem = buyOpportunitiesRef.value.querySelector('.bg-green-100') as HTMLElement
    if (firstNearItem) {
      // 计算元素在容器中的位置并滚动到该位置
      const container = buyOpportunitiesRef.value
      const scrollTop = firstNearItem.offsetTop - container.offsetTop - (container.clientHeight / 2) + (firstNearItem.clientHeight / 2)
      container.scrollTo({
        top: scrollTop,
        behavior: 'smooth'
      })
    }
  }
  
  // 滚动卖出机会列表
  if (sellOpportunitiesRef.value) {
    const firstNearItem = sellOpportunitiesRef.value.querySelector('.bg-red-100') as HTMLElement
    if (firstNearItem) {
      // 计算元素在容器中的位置并滚动到该位置
      const container = sellOpportunitiesRef.value
      const scrollTop = firstNearItem.offsetTop - container.offsetTop - (container.clientHeight / 2) + (firstNearItem.clientHeight / 2)
      container.scrollTo({
        top: scrollTop,
        behavior: 'smooth'
      })
    }
  }
}

// 决策卡片样式
function getDecisionCardClass() {
  if (rsiSignals.value?.buy.shouldBuy) return 'border-green-500 bg-green-50'
  if (rsiSignals.value?.sell.shouldSell) return 'border-red-500 bg-red-50'
  return 'border-gray-300 bg-gray-50'
}

// 决策图标
function getDecisionIcon() {
  if (rsiSignals.value?.buy.shouldBuy) return 'pi pi-arrow-up text-green-600'
  if (rsiSignals.value?.sell.shouldSell) return 'pi pi-arrow-down text-red-600'
  return 'pi pi-minus text-gray-600'
}

// 决策文字
function getDecisionText() {
  if (rsiSignals.value?.buy.shouldBuy) return '买入信号'
  if (rsiSignals.value?.sell.shouldSell) return '卖出信号'
  return '观望等待'
}

// 信号强度
function getSignalStrength() {
  if (!rsiSignals.value) return '无信号'
  
  const rsi = rsiSignals.value.current.rsi
  const buyThreshold = rsiSignals.value.buy.threshold
  const sellThreshold = rsiSignals.value.sell.threshold
  
  if (rsi <= buyThreshold) {
    const strength = ((buyThreshold - rsi) / buyThreshold * 100)
    return `${Math.min(strength, 100).toFixed(0)}%`
  }
  
  if (rsi >= sellThreshold) {
    const strength = ((rsi - sellThreshold) / (100 - sellThreshold) * 100)
    return `${Math.min(strength, 100).toFixed(0)}%`
  }
  
  return '弱信号'
}

// RSI颜色
function getRSIColorClass() {
  if (!rsiSignals.value) return 'text-gray-600'
  
  const rsi = rsiSignals.value.current.rsi
  if (rsi <= rsiSignals.value.buy.threshold) return 'text-green-600'
  if (rsi >= rsiSignals.value.sell.threshold) return 'text-red-600'
  if (rsi < 30) return 'text-orange-600'
  if (rsi > 70) return 'text-orange-600'
  return 'text-blue-600'
}

// MACD趋势图标
function getMACDTrendIcon() {
  if (macdStatus.value?.h1.goldenCross) return 'pi pi-arrow-up text-green-600'
  if (macdStatus.value?.h1.deathCross) return 'pi pi-arrow-down text-red-600'
  if (macdStatus.value?.h1.trend === 'bullish') return 'pi pi-chevron-up text-blue-600'
  return 'pi pi-chevron-down text-orange-600'
}

// MACD趋势文字
function getMACDTrendText() {
  if (macdStatus.value?.h1.goldenCross) return '金叉'
  if (macdStatus.value?.h1.deathCross) return '死叉'
  if (macdStatus.value?.h1.trend === 'bullish') return '看涨'
  return '看跌'
}

// 粘黏图标
function getAdhesionIcon() {
  if (adhesionStatus.value?.isAdhesion) return 'pi pi-link text-orange-600'
  if (adhesionStatus.value?.adhesionEnd && adhesionStatus.value?.breakoutDirection !== 0) {
    return adhesionStatus.value.breakoutDirection > 0 
      ? 'pi pi-arrow-up text-green-600' 
      : 'pi pi-arrow-down text-red-600'
  }
  return 'pi pi-minus text-gray-600'
}

// 粘黏文字
function getAdhesionText() {
  if (adhesionStatus.value?.isAdhesion) return '粘黏中'
  if (adhesionStatus.value?.adhesionEnd && adhesionStatus.value?.breakoutDirection !== 0) {
    return adhesionStatus.value.breakoutDirection > 0 ? '向上突破' : '向下突破'
  }
  return '无粘黏'
}

// 价格变化颜色
function getPriceChangeClass() {
  const change = priceVolumeInfo.value?.latest.priceChange || 0
  return change >= 0 ? 'text-green-600' : 'text-red-600'
}

// 价格变化文字
function getPriceChangeText() {
  const change = priceVolumeInfo.value?.latest.priceChange || 0
  return `${(change * 100).toFixed(2)}%`
}

// 成交量比率颜色
function getVolumeRatioClass() {
  const ratio = priceVolumeInfo.value?.latest.volumeRatio || 0
  return ratio >= 1 ? 'text-green-600' : 'text-red-600'
}

// ========= RSI-价格参考功能实现 =========

// 获取买入机会价位列表
function getBuyOpportunities() {
  const currentPrice = priceVolumeInfo.value?.realtime.price
  const currentRsi = rsiSignals.value?.current.rsi
  const macdState = rsiSignals.value?.buy.macdState || 'death_cross'
  
  if (!currentPrice || !rsiSeries.value) return []
  
  // 直接使用数据源中的interested字段所有数据
  const interestedData = rsiSeries.value.interested || {}
  
  // 不进行RSI筛选，展示所有数据，买入时RSI倒序（从高到低）
  const opportunities = Object.entries(interestedData)
    .map(([price, rsi]) => {
      const priceNum = parseFloat(price)
      const priceDiff = Math.abs(currentPrice - priceNum)
      const percentDiff = (priceDiff / currentPrice) * 100
      const rsiDiff = Math.abs(currentRsi - rsi)
      
      // 根据RSI值确定紧迫度（但不筛选）
      let urgency = 'low'
      if (rsi <= 25) urgency = 'high'
      else if (rsi <= 45) urgency = 'medium'
      
      return {
        price: price,
        rsi: Number(rsi.toFixed(2)),
        urgency: urgency,
        isNear: percentDiff <= 2,
        distance: percentDiff <= 1 ? '极近' : 
                 percentDiff <= 2 ? '接近' : 
                 percentDiff <= 5 ? '中等' : '较远',
        percentDiff: percentDiff,
        rsiDiff: rsiDiff,
        priceNum: priceNum
      }
    })
    .sort((a, b) => {
      // 首先按接近当前价格和RSI的程度排序
      const proximityDiff = (a.percentDiff + a.rsiDiff/10) - (b.percentDiff + b.rsiDiff/10)
      if (Math.abs(proximityDiff) > 0.001) {
        return proximityDiff
      }
      // 如果接近程度相同，则按RSI倒序排列
      return b.rsi - a.rsi
    })
  
  return opportunities
}

// 获取卖出机会价位列表  
function getSellOpportunities() {
  const currentPrice = priceVolumeInfo.value?.realtime.price
  const currentRsi = rsiSignals.value?.current.rsi
  
  if (!currentPrice || !rsiSeries.value) return []
  
  // 直接使用数据源中的interested字段所有数据
  const interestedData = rsiSeries.value.interested || {}
  
  // 不进行RSI筛选，展示所有数据，卖出时RSI正序（从低到高）
  const opportunities = Object.entries(interestedData)
    .map(([price, rsi]) => {
      const priceNum = parseFloat(price)
      const priceDiff = Math.abs(currentPrice - priceNum)
      const percentDiff = (priceDiff / currentPrice) * 100
      const rsiDiff = Math.abs(currentRsi - rsi)
      
      // 根据RSI值确定紧迫度（但不筛选）
      let urgency = 'low'
      if (rsi >= 75) urgency = 'high'
      else if (rsi >= 60) urgency = 'medium'
      
      return {
        price: price,
        rsi: Number(rsi.toFixed(2)),
        urgency: urgency,
        isNear: percentDiff <= 2,
        distance: percentDiff <= 1 ? '极近' : 
                 percentDiff <= 2 ? '接近' : 
                 percentDiff <= 5 ? '中等' : '较远',
        percentDiff: percentDiff,
        rsiDiff: rsiDiff,
        priceNum: priceNum
      }
    })
    .sort((a, b) => {
      // 首先按接近当前价格和RSI的程度排序
      const proximityDiff = (a.percentDiff + a.rsiDiff/10) - (b.percentDiff + b.rsiDiff/10)
      if (Math.abs(proximityDiff) > 0.001) {
        return proximityDiff
      }
      // 如果接近程度相同，则按RSI正序排列
      return a.rsi - b.rsi
    })
  
  return opportunities
}

// 当前价格进度条样式类
function getCurrentPriceBarClass() {
  const rsi = rsiSignals.value?.current.rsi
  const buyThreshold = rsiSignals.value?.buy.threshold || 23.75
  const sellThreshold = rsiSignals.value?.sell.threshold || 76.55
  
  if (!rsi) return 'bg-gray-400'
  
  if (rsi <= buyThreshold) return 'bg-green-500'
  if (rsi >= sellThreshold) return 'bg-red-500'
  return 'bg-blue-400'
}

// 当前价格进度条样式
function getCurrentPriceBarStyle() {
  const rsi = rsiSignals.value?.current.rsi || 50
  // RSI转换为百分比位置
  const position = Math.min(Math.max(rsi, 0), 100)
  return { width: `${position}%` }
}

// 当前价格指示器位置
function getCurrentPriceIndicatorStyle() {
  const rsi = rsiSignals.value?.current.rsi || 50
  const position = Math.min(Math.max(rsi, 0), 100)
  return { left: `${position}%` }
}

// 获取操作建议
function getActionSuggestion() {
  const currentPrice = priceVolumeInfo.value?.realtime.price
  const rsi = rsiSignals.value?.current.rsi
  const buyThreshold = rsiSignals.value?.buy.threshold || 23.75
  const sellThreshold = rsiSignals.value?.sell.threshold || 76.55
  const macdState = rsiSignals.value?.buy.macdState || 'death_cross'
  
  if (!currentPrice || !rsi) {
    return {
      type: '数据不足',
      price: '等待数据',
      description: '正在获取实时数据...'
    }
  }
  
  const macdModeText = macdState === 'golden_cross' ? '金叉模式' : '死叉模式'
  
  // 强买入信号
  if (rsi <= buyThreshold) {
    const strength = buyThreshold - rsi
    return {
      type: '买入机会',
      price: currentPrice.toFixed(4),
      description: `${macdModeText} - RSI(${rsi.toFixed(1)})已触及买入阈值${buyThreshold.toFixed(1)}，建议分批买入。强度: ${strength.toFixed(1)}`
    }
  }
  
  // 强卖出信号  
  if (rsi >= sellThreshold) {
    const strength = rsi - sellThreshold
    return {
      type: '卖出机会',
      price: currentPrice.toFixed(4),
      description: `RSI(${rsi.toFixed(1)})已触及卖出阈值${sellThreshold.toFixed(1)}，建议分批卖出。强度: ${strength.toFixed(1)}`
    }
  }
  
  // 接近买入区域
  if (rsi <= buyThreshold + 5) {
    const targetPrice = (currentPrice * (buyThreshold / rsi)).toFixed(4)
    return {
      type: '准备买入',
      price: targetPrice,
      description: `${macdModeText} - 价格接近买入区域，目标价位约${targetPrice}，等待RSI回落至${buyThreshold.toFixed(1)}`
    }
  }
  
  // 接近卖出区域
  if (rsi >= sellThreshold - 5) {
    const targetPrice = (currentPrice * (sellThreshold / rsi)).toFixed(4)
    return {
      type: '准备卖出',
      price: targetPrice,
      description: `价格接近卖出区域，目标价位约${targetPrice}，等待RSI上升至${sellThreshold.toFixed(1)}`
    }
  }
  
  // 中性区域
  return {
    type: '观望等待',
    price: currentPrice.toFixed(4),
    description: `${macdModeText} - RSI(${rsi.toFixed(1)})处于中性区域，建议观望等待更明确信号`
  }
}
</script>

<style scoped>
.strategy-panel {
  height: 100%;
  overflow-y: auto;
  scroll-behavior: smooth;
}

.font-mono {
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
}

/* 动画优化 */
.strategy-panel > * {
  transition: all 0.2s ease-in-out;
}

/* 滚动条美化 */
.strategy-panel::-webkit-scrollbar {
  width: 4px;
}

.strategy-panel::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 2px;
}

.strategy-panel::-webkit-scrollbar-thumb {
  background: #c1c1c1;
  border-radius: 2px;
}

.strategy-panel::-webkit-scrollbar-thumb:hover {
  background: #a8a8a8;
}
</style>