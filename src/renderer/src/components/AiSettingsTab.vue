<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  CheckCircle2,
  KeyRound,
  Keyboard,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle
} from '@lucide/vue'
import type { AiConfig, AiProviderPreset, AiPublicStatus } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Badge } from '@renderer/components/ui/badge'
import { Card } from '@renderer/components/ui/card'
import { Input } from '@renderer/components/ui/input'
import { Switch } from '@renderer/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'

const props = defineProps<{
  config: AiConfig
  isMac: boolean
}>()

const emit = defineEmits<{
  saveAi: [partial: Partial<AiConfig>]
}>()

const PRESETS: Record<
  AiProviderPreset,
  { label: string; baseUrl: string; model: string; needKey: boolean }
> = {
  deepseek: {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    needKey: true
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    needKey: true
  },
  siliconflow: {
    label: '硅基流动 (SiliconFlow)',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-7B-Instruct',
    needKey: true
  },
  openrouter: {
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'google/gemini-2.5-flash',
    needKey: true
  },
  gemini: {
    label: 'Gemini (OpenAI 兼容)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
    needKey: true
  },
  ollama: {
    label: '本地 Ollama（离线零费用）',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5:7b',
    needKey: false
  },
  custom: {
    label: '自定义 OpenAI 兼容接口',
    baseUrl: '',
    model: '',
    needKey: true
  }
}

const status = ref<AiPublicStatus>({
  hasApiKey: false,
  apiKeyMask: '',
  cacheStats: { wordNotes: 0, stories: 0, notebook: 0, hasCoach: false }
})

const baseUrl = ref(props.config.baseUrl)
const model = ref(props.config.model)
const userContext = ref(props.config.userContext)
const apiKeyInput = ref('')
const keySavedMsg = ref('')
const testing = ref(false)
const testResult = ref<{ ok: boolean; msg: string } | null>(null)
const clearingCache = ref(false)

watch(
  () => props.config,
  (cfg) => {
    baseUrl.value = cfg.baseUrl
    model.value = cfg.model
    userContext.value = cfg.userContext
  },
  { deep: true }
)

const isOllama = computed(() => props.config.provider === 'ollama')

async function refreshStatus(): Promise<void> {
  status.value = await window.api.aiGetStatus()
}

onMounted(() => {
  void refreshStatus()
})

function onSelectPreset(preset: unknown): void {
  const key = String(preset || '') as AiProviderPreset
  const meta = PRESETS[key]
  if (!meta) return
  if (key === 'custom') {
    emit('saveAi', { provider: key })
    return
  }
  baseUrl.value = meta.baseUrl
  model.value = meta.model
  testResult.value = null
  emit('saveAi', {
    provider: key,
    baseUrl: meta.baseUrl,
    model: meta.model
  })
}

function commitConnectionFields(): void {
  emit('saveAi', {
    baseUrl: baseUrl.value.trim(),
    model: model.value.trim(),
    userContext: userContext.value.trim()
  })
}

async function saveApiKey(): Promise<void> {
  const val = apiKeyInput.value.trim()
  if (!val) return
  status.value = await window.api.aiSetApiKey(val)
  apiKeyInput.value = ''
  keySavedMsg.value = '已加密保存至系统钥匙串'
  setTimeout(() => {
    keySavedMsg.value = ''
  }, 2500)
}

async function clearApiKey(): Promise<void> {
  status.value = await window.api.aiSetApiKey('')
  apiKeyInput.value = ''
  keySavedMsg.value = '已清除本机 API Key'
  setTimeout(() => {
    keySavedMsg.value = ''
  }, 2500)
}

async function runTest(): Promise<void> {
  commitConnectionFields()
  testing.value = true
  testResult.value = null
  try {
    const res = await window.api.aiTestConnection({
      baseUrl: baseUrl.value.trim(),
      model: model.value.trim(),
      provider: props.config.provider,
      ...(apiKeyInput.value.trim() ? { apiKey: apiKeyInput.value.trim() } : {})
    })
    if (res.ok) {
      testResult.value = {
        ok: true,
        msg: `连接成功 (${res.latencyMs ?? 0}ms) · 回复: ${res.reply || 'OK'}`
      }
      if (apiKeyInput.value.trim()) {
        await saveApiKey()
      }
      if (!props.config.enabled) {
        emit('saveAi', { enabled: true })
      }
    } else {
      testResult.value = { ok: false, msg: res.error || '连接失败' }
    }
  } catch (err) {
    testResult.value = { ok: false, msg: err instanceof Error ? err.message : String(err) }
  } finally {
    testing.value = false
  }
}

async function clearAiCache(): Promise<void> {
  clearingCache.value = true
  try {
    status.value = await window.api.aiClearCache()
  } finally {
    clearingCache.value = false
  }
}
</script>

<template>
  <div class="space-y-3">
    <!-- Master toggle -->
    <Card class="border-primary/25 bg-primary/[0.06] px-3 py-2.5">
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Sparkles class="h-3.5 w-3.5 text-primary shrink-0" />
            启用 AI 本地增强层（BYOK）
          </div>
          <p class="mt-0.5 text-[10.5px] leading-snug text-muted-foreground">
            解锁词条 AI 精讲/微造句、今日串词短文、剪贴板语境精讲与概览复盘；不触碰原同步协议。
          </p>
        </div>
        <Switch
          data-act="ai-enable-switch"
          :model-value="config.enabled"
          @update:model-value="(v) => emit('saveAi', { enabled: !!v })"
        />
      </div>
    </Card>

    <!-- Provider & Model Config -->
    <Card class="space-y-2.5 p-3">
      <div class="space-y-1">
        <label class="text-[11px] font-medium text-muted-foreground">模型服务预设</label>
        <Select :model-value="config.provider" @update:model-value="onSelectPreset">
          <SelectTrigger class="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="(meta, key) in PRESETS" :key="key" :value="key">
              {{ meta.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div class="space-y-1">
        <label class="text-[11px] font-medium text-muted-foreground">Base URL（OpenAI 兼容）</label>
        <Input
          v-model="baseUrl"
          type="text"
          data-act="ai-base-url"
          placeholder="https://api.deepseek.com/v1"
          class="font-mono text-xs"
          @blur="commitConnectionFields"
        />
      </div>

      <div class="space-y-1">
        <label class="text-[11px] font-medium text-muted-foreground">模型名称（Model）</label>
        <Input
          v-model="model"
          type="text"
          data-act="ai-model"
          placeholder="deepseek-chat / gpt-4o-mini / qwen2.5:7b"
          class="font-mono text-xs"
          @blur="commitConnectionFields"
        />
      </div>

      <!-- Encrypted API Key -->
      <div class="space-y-1.5">
        <div class="flex items-center justify-between">
          <label class="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <KeyRound class="h-3 w-3 text-primary" />
            API Key{{ isOllama ? '（Ollama 本地模型可留空）' : '' }}
          </label>
          <Badge v-if="status.hasApiKey" variant="success" class="font-mono text-[10px]">
            {{ status.apiKeyMask }}
          </Badge>
          <span v-else class="text-[10.5px] text-muted-foreground">未保存</span>
        </div>

        <div class="flex gap-1.5">
          <Input
            v-model="apiKeyInput"
            type="password"
            data-act="ai-api-key"
            :placeholder="
              status.hasApiKey
                ? '输入新 Key 以覆盖（不回显明文）'
                : isOllama
                  ? '本地模型无需填写'
                  : 'sk-...'
            "
            class="flex-1 font-mono text-xs"
            @keydown.enter="saveApiKey"
          />
          <Button
            variant="soft"
            size="sm"
            data-act="ai-save-key"
            :disabled="!apiKeyInput.trim()"
            @click="saveApiKey"
          >
            保存
          </Button>
          <Button
            v-if="status.hasApiKey"
            variant="ghost"
            size="icon-sm"
            title="清除已保存的 API Key"
            @click="clearApiKey"
          >
            <Trash2 class="h-3.5 w-3.5 text-rose-400" />
          </Button>
        </div>

        <p v-if="keySavedMsg" class="text-[10.5px] text-emerald-400">{{ keySavedMsg }}</p>
      </div>

      <div class="space-y-1">
        <label class="text-[11px] font-medium text-muted-foreground">
          个人学习场景（可选，用于定制例句与串词短文）
        </label>
        <Input
          v-model="userContext"
          type="text"
          placeholder="如：后端工程师、准备雅思、日常口语、读英文技术文档"
          class="text-xs"
          @blur="commitConnectionFields"
        />
      </div>

      <Button
        variant="default"
        size="sm"
        class="w-full"
        data-act="ai-test-conn"
        :disabled="testing"
        @click="runTest"
      >
        <PlugZap class="h-3.5 w-3.5" :class="testing ? 'animate-pulse' : ''" />
        {{ testing ? '正在测试连通性…' : '测试连接（通过后自动启用）' }}
      </Button>

      <div
        v-if="testResult"
        data-act="ai-test-result"
        class="flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] leading-snug"
        :class="
          testResult.ok
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
        "
      >
        <CheckCircle2 v-if="testResult.ok" class="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <XCircle v-else class="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span class="break-all">{{ testResult.msg }}</span>
      </div>
    </Card>

    <!-- Behavior & Shortcut -->
    <Card class="divide-y divide-white/[0.06] overflow-hidden">
      <div class="flex items-center justify-between px-3 py-2.5">
        <div class="pr-2">
          <div class="text-xs font-medium text-foreground">切到「AI 精讲」自动生成</div>
          <div class="text-[10.5px] text-muted-foreground">
            默认关闭（手动点击生成，避免切词误耗 Token）
          </div>
        </div>
        <Switch
          :model-value="config.autoGenerateWordTab"
          @update:model-value="(v) => emit('saveAi', { autoGenerateWordTab: !!v })"
        />
      </div>

      <div class="flex items-center justify-between px-3 py-2.5">
        <div class="pr-2">
          <div class="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <Keyboard class="h-3.5 w-3.5 text-primary" />
            全局剪贴板语境精讲
          </div>
          <div class="text-[10.5px] text-muted-foreground">
            复制英文单词或句子后按 {{ isMac ? '⌘⇧E' : 'Ctrl+Shift+E' }} 立刻唤出精讲
          </div>
        </div>
        <Switch
          :model-value="config.enableLookupShortcut !== false"
          @update:model-value="(v) => emit('saveAi', { enableLookupShortcut: !!v })"
        />
      </div>
    </Card>

    <!-- Local AI Cache Stats -->
    <Card class="space-y-2 p-3 text-xs">
      <div class="flex items-center justify-between">
        <span class="text-muted-foreground">本机 AI 持久化缓存</span>
        <span class="font-mono text-[11px] text-foreground/85">
          {{ status.cacheStats.wordNotes }} 词精讲 · {{ status.cacheStats.stories }} 短文 ·
          {{ status.cacheStats.notebook }} 生词本
        </span>
      </div>
      <div class="flex items-center justify-between gap-2">
        <span class="text-[10.5px] text-muted-foreground">
          清空缓存会移除词条精讲、短文和复盘，保留 API Key 与 AI 生词本。
        </span>
        <Button
          variant="outline"
          size="xs"
          class="shrink-0"
          :disabled="clearingCache"
          @click="clearAiCache"
        >
          <Trash2 class="h-3 w-3" />
          清空缓存
        </Button>
      </div>
    </Card>

    <Card class="space-y-1 p-3 text-[11px] leading-relaxed text-muted-foreground">
      <div class="flex items-center gap-1.5 font-medium text-foreground/90">
        <ShieldCheck class="h-3.5 w-3.5 text-emerald-400" />
        BYOK 隐私承诺
      </div>
      <p>
        API Key 仅用系统钥匙串/DPAPI 加密存放在本机 `ai-secret.enc`；请求直接从你的电脑发往所填 Base
        URL，不经过任何作者或第三方中转，Prompt 不包含手机号、UID 或会话凭据。
      </p>
    </Card>
  </div>
</template>
