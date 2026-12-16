<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  AlertTriangle,
  CheckCircle2,
  HardDrive,
  KeyRound,
  ShieldCheck,
  Trash2,
  Volume2,
  XCircle
} from '@lucide/vue'
import type { TtsConfig, TtsLang, TtsMode, TtsProviderPreset, TtsPublicStatus } from '@shared/types'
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
import { formatBytes } from '@renderer/utils/date'
import { useAudio } from '@renderer/composables/useAudio'

const props = defineProps<{
  config: TtsConfig
  defaultAccent?: 'US' | 'UK'
}>()

const emit = defineEmits<{
  saveTts: [partial: Partial<TtsConfig>]
}>()

interface PresetMeta {
  label: string
  mode: TtsMode
  patch: Partial<TtsConfig>
}

const PRESETS: Record<TtsProviderPreset, PresetMeta> = {
  edge: {
    label: 'Edge-TTS（免费神经语音 · 推荐默认）',
    mode: 'edge',
    patch: { mode: 'edge' }
  },
  '302ai': {
    label: '302.AI（OpenAI 兼容 · 可复用 AI Key）',
    mode: 'openai',
    patch: {
      mode: 'openai',
      baseUrl: 'https://api.302.ai/v1',
      model: 'tts-1',
      reuseAiKey: true,
      voiceUs: 'alloy',
      voiceUk: 'fable',
      voiceZh: 'nova'
    }
  },
  '302ai-sf': {
    label: '302.AI · SiliconFlow（CosyVoice2 / IndexTTS）',
    mode: 'openai',
    patch: {
      mode: 'openai',
      baseUrl: 'https://api.302.ai/siliconflow/v1',
      model: 'FunAudioLLM/CosyVoice2-0.5B',
      reuseAiKey: true,
      voiceUs: 'FunAudioLLM/CosyVoice2-0.5B:alex',
      voiceUk: 'FunAudioLLM/CosyVoice2-0.5B:anna',
      voiceZh: 'FunAudioLLM/CosyVoice2-0.5B:alex'
    }
  },
  siliconflow: {
    label: '硅基流动 SiliconFlow（官方）',
    mode: 'openai',
    patch: {
      mode: 'openai',
      baseUrl: 'https://api.siliconflow.cn/v1',
      model: 'FunAudioLLM/CosyVoice2-0.5B',
      reuseAiKey: true,
      voiceUs: 'FunAudioLLM/CosyVoice2-0.5B:alex',
      voiceUk: 'FunAudioLLM/CosyVoice2-0.5B:anna',
      voiceZh: 'FunAudioLLM/CosyVoice2-0.5B:alex'
    }
  },
  openai: {
    label: 'OpenAI 官方 TTS',
    mode: 'openai',
    patch: {
      mode: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini-tts',
      reuseAiKey: false,
      voiceUs: 'alloy',
      voiceUk: 'fable',
      voiceZh: 'nova'
    }
  },
  'local-openai': {
    label: '本地 OpenAI-TTS（Kokoro / vLLM-Omni）',
    mode: 'openai',
    patch: {
      mode: 'openai',
      baseUrl: 'http://127.0.0.1:8880/v1',
      model: 'kokoro',
      reuseAiKey: false,
      voiceUs: 'af_heart',
      voiceUk: 'bf_emma',
      voiceZh: 'zf_xiaobei'
    }
  },
  'gpt-sovits': {
    label: '本地 GPT-SoVITS（api_v2 声音克隆）',
    mode: 'gpt-sovits',
    patch: {
      mode: 'gpt-sovits',
      sovitsUrl: 'http://127.0.0.1:9880',
      sovitsPromptLang: 'en',
      sovitsMediaType: 'wav'
    }
  },
  indextts2: {
    label: '本地 IndexTTS2（FastAPI / 声音克隆）',
    mode: 'custom-http',
    patch: {
      mode: 'custom-http',
      customUrl: 'http://127.0.0.1:8002/tts',
      customMethod: 'POST',
      customHeaders: '{\n  "Content-Type": "application/json"\n}',
      customBody: '{\n  "text": "{{text}}",\n  "spk_audio_prompt": "{{voice}}"\n}'
    }
  },
  'custom-http': {
    label: '自定义 HTTP 模板（Fish Audio / 任意接口）',
    mode: 'custom-http',
    patch: {
      mode: 'custom-http'
    }
  }
}

const EDGE_US_VOICES = [
  { value: 'en-US-AvaMultilingualNeural', label: 'Ava（自然美音女声）' },
  { value: 'en-US-AndrewMultilingualNeural', label: 'Andrew（自然美音男声）' },
  { value: 'en-US-EmmaMultilingualNeural', label: 'Emma（温和美音女声）' },
  { value: 'en-US-JennyNeural', label: 'Jenny（清晰美音女声）' },
  { value: 'en-US-GuyNeural', label: 'Guy（播音美音男声）' }
]

const EDGE_UK_VOICES = [
  { value: 'en-GB-SoniaNeural', label: 'Sonia（自然英音女声）' },
  { value: 'en-GB-RyanNeural', label: 'Ryan（自然英音男声）' },
  { value: 'en-GB-LibbyNeural', label: 'Libby（轻快英音女声）' },
  { value: 'en-GB-MaisieNeural', label: 'Maisie（清晰英音女声）' }
]

const EDGE_ZH_VOICES = [
  { value: 'zh-CN-XiaoxiaoNeural', label: '晓晓（自然中文女声）' },
  { value: 'zh-CN-YunxiNeural', label: '云希（自然中文男声）' },
  { value: 'zh-CN-XiaoyiNeural', label: '晓伊（温和中文女声）' },
  { value: 'zh-CN-YunjianNeural', label: '云健（沉稳中文男声）' }
]

const PREVIEW_SAMPLES: Record<TtsLang, string> = {
  US: 'Good morning! Vocap makes reviewing vocabulary effortless.',
  UK: 'Brilliant! Listening to natural speech helps every word stick.',
  ZH: '你好，欢迎使用 Vocap 自定义语音朗读功能。'
}

const audio = useAudio()
const status = ref<TtsPublicStatus>({
  hasApiKey: false,
  apiKeyMask: '',
  cacheFiles: 0,
  cacheBytes: 0
})

const baseUrl = ref(props.config.baseUrl)
const model = ref(props.config.model)
const voiceUs = ref(props.config.voiceUs)
const voiceUk = ref(props.config.voiceUk)
const voiceZh = ref(props.config.voiceZh)
const sovitsUrl = ref(props.config.sovitsUrl)
const sovitsRefAudio = ref(props.config.sovitsRefAudio)
const sovitsPromptText = ref(props.config.sovitsPromptText)
const customUrl = ref(props.config.customUrl)
const customHeaders = ref(props.config.customHeaders)
const customBody = ref(props.config.customBody)

const apiKeyInput = ref('')
const keySavedMsg = ref('')
const previewLang = ref<TtsLang>(props.defaultAccent || 'US')

watch(
  () => props.defaultAccent,
  (acc) => {
    if (acc && previewLang.value !== 'ZH') {
      previewLang.value = acc
    }
  }
)
const previewing = ref(false)
const previewResult = ref<{ tone: 'ok' | 'warn' | 'err'; msg: string } | null>(null)
const clearingCache = ref(false)

watch(
  () => props.config,
  (cfg) => {
    baseUrl.value = cfg.baseUrl
    model.value = cfg.model
    voiceUs.value = cfg.voiceUs
    voiceUk.value = cfg.voiceUk
    voiceZh.value = cfg.voiceZh
    sovitsUrl.value = cfg.sovitsUrl
    sovitsRefAudio.value = cfg.sovitsRefAudio
    sovitsPromptText.value = cfg.sovitsPromptText
    customUrl.value = cfg.customUrl
    customHeaders.value = cfg.customHeaders
    customBody.value = cfg.customBody
  },
  { deep: true }
)

const isLocalOpenAi = computed(() => props.config.preset === 'local-openai')
const showEdgeFallbackPicker = computed(
  () => props.config.mode !== 'edge' && props.config.fallbackEdge !== false
)

async function refreshStatus(): Promise<void> {
  status.value = await window.api.ttsGetStatus()
}

onMounted(() => {
  void refreshStatus()
})

function onSelectPreset(raw: unknown): void {
  const key = String(raw || '') as TtsProviderPreset
  const meta = PRESETS[key]
  if (!meta) return
  previewResult.value = null
  emit('saveTts', { preset: key, ...meta.patch })
}

function buildEditedFields(): Partial<TtsConfig> {
  return {
    baseUrl: baseUrl.value.trim(),
    model: model.value.trim(),
    voiceUs: voiceUs.value.trim(),
    voiceUk: voiceUk.value.trim(),
    voiceZh: voiceZh.value.trim(),
    sovitsUrl: sovitsUrl.value.trim(),
    sovitsRefAudio: sovitsRefAudio.value.trim(),
    sovitsPromptText: sovitsPromptText.value.trim(),
    customUrl: customUrl.value.trim(),
    customHeaders: customHeaders.value,
    customBody: customBody.value
  }
}

function commitFields(): void {
  emit('saveTts', buildEditedFields())
}

async function saveApiKey(): Promise<void> {
  const val = apiKeyInput.value.trim()
  if (!val) return
  status.value = await window.api.ttsSetApiKey(val)
  apiKeyInput.value = ''
  keySavedMsg.value = '已加密保存至系统钥匙串'
  setTimeout(() => {
    keySavedMsg.value = ''
  }, 2500)
}

async function clearApiKey(): Promise<void> {
  status.value = await window.api.ttsSetApiKey('')
  apiKeyInput.value = ''
  keySavedMsg.value = '已清除本机 TTS Key'
  setTimeout(() => {
    keySavedMsg.value = ''
  }, 2500)
}

async function runPreview(): Promise<void> {
  commitFields()
  previewing.value = true
  previewResult.value = null
  try {
    const edited = buildEditedFields()
    // Pass plain object clone so Electron IPC never encounters Vue reactive Proxies
    const overrideConfig: Partial<TtsConfig> = {
      enabled: true,
      preset: props.config.preset,
      mode: props.config.mode,
      reuseAiKey: props.config.reuseAiKey,
      sovitsPromptLang: props.config.sovitsPromptLang,
      sovitsMediaType: props.config.sovitsMediaType,
      customMethod: props.config.customMethod,
      fallbackEdge: props.config.fallbackEdge,
      edgeVoiceUs: props.config.edgeVoiceUs,
      edgeVoiceUk: props.config.edgeVoiceUk,
      edgeVoiceZh: props.config.edgeVoiceZh,
      ...edited
    }
    const res = await window.api.ttsSynthesize({
      text: PREVIEW_SAMPLES[previewLang.value],
      lang: previewLang.value,
      rate: 1,
      skipCache: true,
      overrideConfig,
      ...(apiKeyInput.value.trim() ? { overrideApiKey: apiKeyInput.value.trim() } : {})
    })
    if (res.ok && res.audioBase64) {
      await audio.playBase64(res.audioBase64, res.mime || 'audio/mpeg', 'tts-preview')
      if (apiKeyInput.value.trim()) {
        await saveApiKey()
      }
      if (!props.config.enabled) {
        emit('saveTts', { enabled: true })
      }
      if (res.fallbackUsed) {
        previewResult.value = {
          tone: 'warn',
          msg: `主 TTS 失败（${res.error || '请检查配置'}），已自动切到 ${res.engine || 'Edge-TTS'} 兜底播放 (${res.latencyMs ?? 0}ms)`
        }
      } else {
        previewResult.value = {
          tone: 'ok',
          msg: `试听成功 · ${res.engine || 'TTS'} (${res.latencyMs ?? 0}ms)`
        }
      }
      await refreshStatus()
    } else {
      previewResult.value = {
        tone: 'err',
        msg: res.error || '试听失败，请检查接口地址、音色或网络'
      }
    }
  } catch (err) {
    previewResult.value = {
      tone: 'err',
      msg: err instanceof Error ? err.message : String(err)
    }
  } finally {
    previewing.value = false
  }
}

async function clearTtsCache(): Promise<void> {
  clearingCache.value = true
  try {
    status.value = await window.api.ttsClearCache()
  } finally {
    clearingCache.value = false
  }
}
</script>

<template>
  <div class="space-y-3" data-panel="tts-settings">
    <!-- Master Toggle -->
    <Card class="border-primary/25 bg-primary/[0.06] px-3 py-2.5">
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Volume2 class="h-3.5 w-3.5 text-primary shrink-0" />
            启用神经语音 / 自定义 TTS
          </div>
          <p class="mt-0.5 text-[10.5px] leading-snug text-muted-foreground">
            优先用自定义或免费 Edge-TTS 朗读 AI 短文、AI
            例句和短语；失败自动兜底，不破坏官方真人录音。
          </p>
        </div>
        <Switch
          data-act="tts-enable-switch"
          :model-value="config.enabled"
          @update:model-value="(v) => emit('saveTts', { enabled: !!v })"
        />
      </div>
    </Card>

    <!-- Provider Preset & Mode Config -->
    <Card class="space-y-2.5 p-3">
      <div class="space-y-1">
        <label class="text-[11px] font-medium text-muted-foreground">语音服务预设</label>
        <Select :model-value="config.preset" @update:model-value="onSelectPreset">
          <SelectTrigger class="w-full" data-act="tts-preset-select">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="(meta, key) in PRESETS" :key="key" :value="key">
              {{ meta.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <!-- Mode: Edge-TTS -->
      <template v-if="config.mode === 'edge'">
        <div
          class="flex items-center justify-between gap-2 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-[10.5px] text-emerald-300"
        >
          <span>微软 Edge 免费神经语音 · 无需 API Key，断网自动回退本机语音</span>
          <Badge variant="success" class="shrink-0 text-[9.5px]">免费</Badge>
        </div>

        <div class="space-y-1">
          <label class="text-[11px] font-medium text-muted-foreground">美音音色 (US)</label>
          <Select
            :model-value="config.edgeVoiceUs"
            @update:model-value="(v) => emit('saveTts', { edgeVoiceUs: String(v) })"
          >
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="v in EDGE_US_VOICES" :key="v.value" :value="v.value">
                {{ v.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div class="space-y-1">
          <label class="text-[11px] font-medium text-muted-foreground">英音音色 (UK)</label>
          <Select
            :model-value="config.edgeVoiceUk"
            @update:model-value="(v) => emit('saveTts', { edgeVoiceUk: String(v) })"
          >
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="v in EDGE_UK_VOICES" :key="v.value" :value="v.value">
                {{ v.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div class="space-y-1">
          <label class="text-[11px] font-medium text-muted-foreground">中文音色 (ZH)</label>
          <Select
            :model-value="config.edgeVoiceZh"
            @update:model-value="(v) => emit('saveTts', { edgeVoiceZh: String(v) })"
          >
            <SelectTrigger class="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="v in EDGE_ZH_VOICES" :key="v.value" :value="v.value">
                {{ v.label }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </template>

      <!-- Mode: OpenAI-compatible (/audio/speech) -->
      <template v-else-if="config.mode === 'openai'">
        <div class="space-y-1">
          <label class="text-[11px] font-medium text-muted-foreground">
            Base URL（自动拼接 /audio/speech）
          </label>
          <Input
            v-model="baseUrl"
            type="text"
            data-act="tts-base-url"
            placeholder="https://api.302.ai/v1"
            class="font-mono text-xs"
            @blur="commitFields"
          />
        </div>

        <div class="space-y-1">
          <label class="text-[11px] font-medium text-muted-foreground">模型名称（Model）</label>
          <Input
            v-model="model"
            type="text"
            data-act="tts-model"
            placeholder="tts-1 / gpt-4o-mini-tts / FunAudioLLM/CosyVoice2-0.5B"
            class="font-mono text-xs"
            @blur="commitFields"
          />
        </div>

        <div
          v-if="!isLocalOpenAi"
          class="flex items-center justify-between rounded-lg bg-contrast/[0.03] px-2.5 py-2"
        >
          <div class="pr-2">
            <div class="text-xs font-medium text-foreground">复用「AI」标签页的 API Key</div>
            <div class="text-[10px] text-muted-foreground">
              302.AI / 硅基流动等同一平台可直接复用，无需重复填写
            </div>
          </div>
          <Switch
            :model-value="config.reuseAiKey"
            @update:model-value="(v) => emit('saveTts', { reuseAiKey: !!v })"
          />
        </div>

        <!-- Dedicated encrypted TTS API Key -->
        <div v-if="!config.reuseAiKey || isLocalOpenAi" class="space-y-1.5">
          <div class="flex items-center justify-between">
            <label class="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
              <KeyRound class="h-3 w-3 text-primary" />
              TTS API Key{{ isLocalOpenAi ? '（本地服务可留空）' : '' }}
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
              data-act="tts-api-key"
              :placeholder="
                status.hasApiKey
                  ? '输入新 Key 覆盖（不回显明文）'
                  : isLocalOpenAi
                    ? '本地服务可留空'
                    : 'sk-...'
              "
              class="flex-1 font-mono text-xs"
              @keydown.enter="saveApiKey"
            />
            <Button
              variant="soft"
              size="sm"
              data-act="tts-save-key"
              :disabled="!apiKeyInput.trim()"
              @click="saveApiKey"
            >
              保存
            </Button>
            <Button
              v-if="status.hasApiKey"
              variant="ghost"
              size="icon-sm"
              title="清除已保存的 TTS Key"
              @click="clearApiKey"
            >
              <Trash2 class="h-3.5 w-3.5 text-rose-400" />
            </Button>
          </div>
          <p v-if="keySavedMsg" class="text-[10.5px] text-emerald-400">{{ keySavedMsg }}</p>
        </div>

        <div class="grid grid-cols-3 gap-1.5">
          <div class="space-y-1">
            <label class="text-[10.5px] text-muted-foreground">美音 Voice</label>
            <Input
              v-model="voiceUs"
              type="text"
              placeholder="alloy"
              class="font-mono text-[11px]"
              @blur="commitFields"
            />
          </div>
          <div class="space-y-1">
            <label class="text-[10.5px] text-muted-foreground">英音 Voice</label>
            <Input
              v-model="voiceUk"
              type="text"
              placeholder="fable"
              class="font-mono text-[11px]"
              @blur="commitFields"
            />
          </div>
          <div class="space-y-1">
            <label class="text-[10.5px] text-muted-foreground">中文 Voice</label>
            <Input
              v-model="voiceZh"
              type="text"
              placeholder="nova"
              class="font-mono text-[11px]"
              @blur="commitFields"
            />
          </div>
        </div>
      </template>

      <!-- Mode: GPT-SoVITS api_v2 -->
      <template v-else-if="config.mode === 'gpt-sovits'">
        <div class="space-y-1">
          <label class="text-[11px] font-medium text-muted-foreground">
            GPT-SoVITS api_v2 地址
          </label>
          <Input
            v-model="sovitsUrl"
            type="text"
            placeholder="http://127.0.0.1:9880"
            class="font-mono text-xs"
            @blur="commitFields"
          />
        </div>
        <div class="space-y-1">
          <label class="text-[11px] font-medium text-muted-foreground">
            参考音频路径（ref_audio_path，必填）
          </label>
          <Input
            v-model="sovitsRefAudio"
            type="text"
            placeholder="/path/to/reference.wav"
            class="font-mono text-xs"
            @blur="commitFields"
          />
        </div>
        <div class="space-y-1">
          <label class="text-[11px] font-medium text-muted-foreground">
            参考文本（prompt_text，可选）
          </label>
          <Input
            v-model="sovitsPromptText"
            type="text"
            placeholder="参考音频对应的文本内容"
            class="text-xs"
            @blur="commitFields"
          />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div class="space-y-1">
            <label class="text-[10.5px] text-muted-foreground">参考语种</label>
            <Select
              :model-value="config.sovitsPromptLang"
              @update:model-value="(v) => emit('saveTts', { sovitsPromptLang: v as 'en' | 'zh' })"
            >
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">英文 (en)</SelectItem>
                <SelectItem value="zh">中文 (zh)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div class="space-y-1">
            <label class="text-[10.5px] text-muted-foreground">输出格式</label>
            <Select
              :model-value="config.sovitsMediaType"
              @update:model-value="
                (v) => emit('saveTts', { sovitsMediaType: v as 'wav' | 'ogg' | 'aac' })
              "
            >
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="wav">WAV（无损）</SelectItem>
                <SelectItem value="ogg">OGG（轻量）</SelectItem>
                <SelectItem value="aac">AAC</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </template>

      <!-- Mode: Custom HTTP Template (IndexTTS2 / Fish Audio / Universal) -->
      <template v-else>
        <div class="grid grid-cols-[1fr_84px] gap-1.5">
          <div class="space-y-1">
            <label class="text-[11px] font-medium text-muted-foreground">接口 URL</label>
            <Input
              v-model="customUrl"
              type="text"
              placeholder="http://127.0.0.1:8002/tts"
              class="font-mono text-xs"
              @blur="commitFields"
            />
          </div>
          <div class="space-y-1">
            <label class="text-[11px] font-medium text-muted-foreground">方法</label>
            <Select
              :model-value="config.customMethod"
              @update:model-value="(v) => emit('saveTts', { customMethod: v as 'POST' | 'GET' })"
            >
              <SelectTrigger class="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="POST">POST</SelectItem>
                <SelectItem value="GET">GET</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div class="space-y-1">
          <label class="text-[11px] font-medium text-muted-foreground">
            默认音色 / 参考音频路径（映射到 &#123;&#123;voice&#125;&#125;）
          </label>
          <Input
            v-model="voiceUs"
            type="text"
            placeholder="如 IndexTTS2 的 /path/to/voice.wav 或音色 ID"
            class="font-mono text-xs"
            @blur="commitFields"
          />
        </div>

        <div class="space-y-1">
          <label class="text-[11px] font-medium text-muted-foreground">
            请求头（JSON 或每行 Header: Value）
          </label>
          <textarea
            v-model="customHeaders"
            rows="3"
            spellcheck="false"
            class="lexis-scroll w-full resize-none rounded-lg border border-contrast/10 bg-well px-2.5 py-2 font-mono text-[11px] leading-relaxed text-foreground outline-none focus:border-primary/50"
            @blur="commitFields"
          />
        </div>

        <div v-if="config.customMethod === 'POST'" class="space-y-1">
          <label class="text-[11px] font-medium text-muted-foreground">
            请求体模板（支持 &#123;&#123;text&#125;&#125; &#123;&#123;voice&#125;&#125;
            &#123;&#123;lang&#125;&#125; &#123;&#123;speed&#125;&#125;
            &#123;&#123;apiKey&#125;&#125;）
          </label>
          <textarea
            v-model="customBody"
            rows="4"
            spellcheck="false"
            class="lexis-scroll w-full resize-none rounded-lg border border-contrast/10 bg-well px-2.5 py-2 font-mono text-[11px] leading-relaxed text-foreground outline-none focus:border-primary/50"
            @blur="commitFields"
          />
          <p class="text-[10px] text-muted-foreground">
            自动识别二进制音频流（MP3/WAV/OGG）或 JSON 返回的 audio_base64 / audio_url。
          </p>
        </div>

        <!-- Optional API Key for custom HTTP -->
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <label class="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
              <KeyRound class="h-3 w-3 text-primary" />
              可选鉴权 Key（填入 &#123;&#123;apiKey&#125;&#125; 或 Bearer）
            </label>
            <Badge v-if="status.hasApiKey" variant="success" class="font-mono text-[10px]">
              {{ status.apiKeyMask }}
            </Badge>
          </div>
          <div class="flex gap-1.5">
            <Input
              v-model="apiKeyInput"
              type="password"
              :placeholder="status.hasApiKey ? '输入新 Key 覆盖' : '本地服务可留空'"
              class="flex-1 font-mono text-xs"
              @keydown.enter="saveApiKey"
            />
            <Button variant="soft" size="sm" :disabled="!apiKeyInput.trim()" @click="saveApiKey">
              保存
            </Button>
            <Button v-if="status.hasApiKey" variant="ghost" size="icon-sm" @click="clearApiKey">
              <Trash2 class="h-3.5 w-3.5 text-rose-400" />
            </Button>
          </div>
        </div>
      </template>

      <!-- Live Preview Bar -->
      <div class="space-y-2 border-t border-line-soft pt-2.5">
        <div class="flex items-center justify-between text-[10.5px] text-muted-foreground">
          <span>选择试听口音（仅用于下方试听；默认学习口音在「窗口外观」设置）</span>
        </div>
        <div class="flex items-center gap-1.5">
          <div class="flex rounded-lg border border-contrast/10 bg-contrast/[0.03] p-0.5">
            <button
              v-for="opt in [
                { v: 'US' as TtsLang, label: '美音' },
                { v: 'UK' as TtsLang, label: '英音' },
                { v: 'ZH' as TtsLang, label: '中文' }
              ]"
              :key="opt.v"
              type="button"
              class="rounded-md px-2 py-1 text-[11px] transition-colors cursor-pointer"
              :class="
                previewLang === opt.v
                  ? 'bg-primary/20 text-primary font-medium'
                  : 'text-muted-foreground hover:text-foreground'
              "
              @click="previewLang = opt.v"
            >
              {{ opt.label }}
            </button>
          </div>

          <Button
            variant="default"
            size="sm"
            class="flex-1"
            data-act="tts-preview-btn"
            :disabled="previewing"
            @click="runPreview"
          >
            <Volume2 class="h-3.5 w-3.5" :class="previewing ? 'animate-pulse' : ''" />
            {{ previewing ? '正在合成试听…' : '试听当前配置' }}
          </Button>
        </div>

        <div
          v-if="previewResult"
          data-act="tts-preview-result"
          class="flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] leading-snug"
          :class="
            previewResult.tone === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : previewResult.tone === 'warn'
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          "
        >
          <CheckCircle2 v-if="previewResult.tone === 'ok'" class="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <AlertTriangle
            v-else-if="previewResult.tone === 'warn'"
            class="mt-0.5 h-3.5 w-3.5 shrink-0"
          />
          <XCircle v-else class="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span class="break-all">{{ previewResult.msg }}</span>
        </div>
      </div>
    </Card>

    <!-- Fallback & Scope Switches -->
    <Card class="divide-y divide-line-soft overflow-hidden">
      <div v-if="config.mode !== 'edge'" class="space-y-2 px-3 py-2.5">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="text-xs font-medium text-foreground">失败自动切 Edge-TTS 兜底</div>
            <div class="text-[10.5px] text-muted-foreground">
              主 TTS 超时、未启动或欠费时无缝切免费微软神经语音
            </div>
          </div>
          <Switch
            :model-value="config.fallbackEdge !== false"
            @update:model-value="(v) => emit('saveTts', { fallbackEdge: !!v })"
          />
        </div>

        <div v-if="showEdgeFallbackPicker" class="grid grid-cols-3 gap-1.5 pt-1">
          <Select
            :model-value="config.edgeVoiceUs"
            @update:model-value="(v) => emit('saveTts', { edgeVoiceUs: String(v) })"
          >
            <SelectTrigger class="h-7 px-2 text-[10.5px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="v in EDGE_US_VOICES" :key="v.value" :value="v.value">
                US · {{ v.label.split('（')[0] }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select
            :model-value="config.edgeVoiceUk"
            @update:model-value="(v) => emit('saveTts', { edgeVoiceUk: String(v) })"
          >
            <SelectTrigger class="h-7 px-2 text-[10.5px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="v in EDGE_UK_VOICES" :key="v.value" :value="v.value">
                UK · {{ v.label.split('（')[0] }}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select
            :model-value="config.edgeVoiceZh"
            @update:model-value="(v) => emit('saveTts', { edgeVoiceZh: String(v) })"
          >
            <SelectTrigger class="h-7 px-2 text-[10.5px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="v in EDGE_ZH_VOICES" :key="v.value" :value="v.value">
                中 · {{ v.label.split('（')[0] }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div class="flex items-center justify-between px-3 py-2.5">
        <div class="pr-2">
          <div class="text-xs font-medium text-foreground">AI 短文与 AI 例句朗读</div>
          <div class="text-[10.5px] text-muted-foreground">
            串词短文逐句连播（后台预合成下一句）与精讲场景例句
          </div>
        </div>
        <Switch
          :model-value="config.useForAiContent !== false"
          @update:model-value="(v) => emit('saveTts', { useForAiContent: !!v })"
        />
      </div>

      <div class="flex items-center justify-between px-3 py-2.5">
        <div class="pr-2">
          <div class="text-xs font-medium text-foreground">词组与缺失官方音频兜底</div>
          <div class="text-[10.5px] text-muted-foreground">
            替代机械的系统语音朗读词组及未命中 CDN 的单词
          </div>
        </div>
        <Switch
          :model-value="config.useForPhrases !== false"
          @update:model-value="(v) => emit('saveTts', { useForPhrases: !!v })"
        />
      </div>

      <div class="flex items-center justify-between px-3 py-2.5">
        <div class="pr-2">
          <div class="text-xs font-medium text-foreground">覆盖单词官方真人发音</div>
          <div class="text-[10.5px] text-muted-foreground">
            默认关闭以保留官方真人录播；开启后用当前音色（如克隆声线）统一朗读
          </div>
        </div>
        <Switch
          :model-value="!!config.overrideWordAudio"
          @update:model-value="(v) => emit('saveTts', { overrideWordAudio: !!v })"
        />
      </div>

      <div class="flex items-center justify-between px-3 py-2.5">
        <div class="pr-2">
          <div class="text-xs font-medium text-foreground">例句优先使用当前 TTS 音色</div>
          <div class="text-[10.5px] text-muted-foreground">
            默认关闭以保留影视原声 / Tatoeba / Anki 真人录音；开启后例句统一按所选英美音色朗读
          </div>
        </div>
        <Switch
          :model-value="!!config.overrideExampleAudio"
          @update:model-value="(v) => emit('saveTts', { overrideExampleAudio: !!v })"
        />
      </div>

      <div class="flex items-center justify-between px-3 py-2.5">
        <div class="pr-2">
          <div class="text-xs font-medium text-foreground">随身听中文释义 / 例句译文</div>
          <div class="text-[10.5px] text-muted-foreground">
            开启后用当前 TTS 朗读中文，取代官方中文合成
          </div>
        </div>
        <Switch
          :model-value="!!config.useForWalkmanZh"
          @update:model-value="(v) => emit('saveTts', { useForWalkmanZh: !!v })"
        />
      </div>

      <div class="flex items-center justify-between px-3 py-2.5">
        <div class="pr-2">
          <div class="text-xs font-medium text-foreground">随身听单词字母拼读</div>
          <div class="text-[10.5px] text-muted-foreground">
            开启后用当前 TTS 逐字母拼读（关闭时使用系统语音）
          </div>
        </div>
        <Switch
          :model-value="!!config.useForWalkmanSpell"
          @update:model-value="(v) => emit('saveTts', { useForWalkmanSpell: !!v })"
        />
      </div>
    </Card>

    <!-- Local TTS Disk Cache -->
    <Card class="space-y-2 p-3 text-xs">
      <div class="flex items-center justify-between">
        <span class="flex items-center gap-1.5 text-muted-foreground">
          <HardDrive class="h-3.5 w-3.5 text-primary" />
          本机 TTS 音频缓存
        </span>
        <span class="font-mono text-[11px] text-foreground/85">
          {{ status.cacheFiles }} 条 · {{ formatBytes(status.cacheBytes) }}
        </span>
      </div>
      <div class="flex items-center justify-between gap-2">
        <span class="text-[10.5px] text-muted-foreground">
          已合成的句子持久化保存在本机（上限 150 MB 自动清理），二次播放 0 延迟、0 消耗。
        </span>
        <Button
          variant="outline"
          size="xs"
          class="shrink-0"
          :disabled="clearingCache || status.cacheFiles === 0"
          @click="clearTtsCache"
        >
          <Trash2 class="h-3 w-3" />
          清空缓存
        </Button>
      </div>
    </Card>

    <Card class="space-y-1 p-3 text-[11px] leading-relaxed text-muted-foreground">
      <div class="flex items-center gap-1.5 font-medium text-foreground/90">
        <ShieldCheck class="h-3.5 w-3.5 text-emerald-400" />
        本地直连与密钥安全
      </div>
      <p>
        独立 TTS Key 经系统钥匙串 / DPAPI 加密保存于 tts-secret.enc；合成请求直连你配置的服务或
        Edge-TTS，生成的音频仅缓存于本机目录。
      </p>
    </Card>
  </div>
</template>
