<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { BookMarked, Download, FolderOpen, Trash2, X } from '@lucide/vue'
import type { EcdictProgressEvent, EcdictStatus } from '@shared/types'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import { Card } from '@renderer/components/ui/card'
import { Progress } from '@renderer/components/ui/progress'
import { Switch } from '@renderer/components/ui/switch'
import { formatBytes } from '@renderer/utils/date'

defineProps<{
  onlineDictFallback: boolean
}>()

const emit = defineEmits<{
  'update:onlineDictFallback': [val: boolean]
}>()

const status = ref<EcdictStatus>({
  installed: false,
  wordCount: 0,
  dbBytes: 0,
  downloading: false,
  phase: 'idle',
  percent: 0
})
const progressMsg = ref('')
const progressPct = ref(0)
const errMsg = ref('')
const busy = ref(false)
let offProgress: (() => void) | null = null

async function refreshStatus(): Promise<void> {
  try {
    const st = await window.api.dictGetStatus()
    status.value = st
    busy.value = st.downloading
    if (st.downloading) {
      progressPct.value = st.percent || 0
      progressMsg.value = st.message || '正在处理中…'
    }
  } catch {
    // ignore
  }
}

async function startDownload(): Promise<void> {
  busy.value = true
  errMsg.value = ''
  progressPct.value = 1
  progressMsg.value = '正在准备下载 ECDICT（约 63 MB）…'
  try {
    const res = await window.api.dictDownloadEcdict()
    if (res.status) status.value = res.status
    if (!res.ok) {
      errMsg.value = res.error || '下载失败'
    } else {
      progressMsg.value = `已就绪（共 ${status.value.wordCount.toLocaleString()} 词）`
    }
  } catch (err) {
    errMsg.value = err instanceof Error ? err.message : String(err)
  } finally {
    busy.value = false
  }
}

async function cancelDownload(): Promise<void> {
  await window.api.dictCancelEcdict()
}

async function importLocal(): Promise<void> {
  busy.value = true
  errMsg.value = ''
  try {
    const res = await window.api.dictImportEcdictFile()
    if (res.canceled) return
    if (res.status) status.value = res.status
    if (!res.ok) {
      errMsg.value = res.error || '导入失败'
    } else {
      progressMsg.value = `已导入离线词典（共 ${status.value.wordCount.toLocaleString()} 词）`
    }
  } catch (err) {
    errMsg.value = err instanceof Error ? err.message : String(err)
  } finally {
    busy.value = false
  }
}

async function removeEcdict(): Promise<void> {
  busy.value = true
  errMsg.value = ''
  progressMsg.value = ''
  try {
    const res = await window.api.dictRemoveEcdict()
    if (res.status) status.value = res.status
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  void refreshStatus()
  offProgress = window.api.onDictProgress((ev: EcdictProgressEvent) => {
    progressPct.value = ev.percent
    if (ev.message) progressMsg.value = ev.message
    if (ev.phase === 'error') {
      errMsg.value = ev.message || '词典构建失败'
      busy.value = false
    } else if (ev.phase === 'done') {
      errMsg.value = ''
      busy.value = false
      void refreshStatus()
    }
  })
})

onUnmounted(() => {
  offProgress?.()
})
</script>

<template>
  <Card class="space-y-3 p-3.5" data-card="dict-settings">
    <div class="flex items-center justify-between gap-2">
      <span class="flex items-center gap-1.5 text-xs font-semibold text-foreground">
        <BookMarked class="h-3.5 w-3.5 text-primary" />
        通用查词词典 &amp; 离线大词典
      </span>
      <Badge :variant="status.installed ? 'success' : 'outline'" class="font-mono text-[10px]">
        {{
          status.installed ? `ECDICT ${(status.wordCount / 10000).toFixed(1)}万词` : '离线词典未装'
        }}
      </Badge>
    </div>

    <!-- Online fallback toggle -->
    <div class="flex items-center justify-between gap-3 rounded-lg bg-white/[0.03] px-2.5 py-2">
      <div class="min-w-0">
        <div class="text-xs font-medium text-foreground">在线词典兜底（查后永久缓存）</div>
        <div class="text-[10.5px] leading-snug text-muted-foreground">
          例句/词组点词在当前词库未命中时，自动走有道公共词典补全音标与中文释义，纯离线可关
        </div>
      </div>
      <Switch
        data-act="toggle-online-dict"
        :model-value="onlineDictFallback"
        @update:model-value="(v) => emit('update:onlineDictFallback', !!v)"
      />
    </div>

    <!-- MIT ECDICT offline SQLite section -->
    <div class="space-y-2 rounded-lg border border-white/[0.06] bg-white/[0.025] p-2.5">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="text-xs font-medium text-foreground">ECDICT 开源离线英汉词典（MIT）</div>
          <p class="mt-0.5 text-[10.5px] leading-snug text-muted-foreground">
            <template v-if="status.installed">
              已索引 {{ status.wordCount.toLocaleString() }} 条词目 ·
              {{ formatBytes(status.dbBytes) }}（云端与本地均可用，断网 &lt; 1ms 秒查）
            </template>
            <template v-else>
              运行时按需下载约 63 MB 并自动构建本机 SQLite 索引（不占安装包体积，涵盖 77 万词条）
            </template>
          </p>
        </div>
      </div>

      <div v-if="busy" class="space-y-1.5">
        <Progress :model-value="progressPct" class="h-1.5" />
        <div class="flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
          <span class="truncate">{{ progressMsg || '正在处理中…' }}</span>
          <span class="font-mono shrink-0">{{ progressPct }}%</span>
        </div>
        <Button variant="outline" size="xs" class="w-full" @click="cancelDownload">
          <X class="h-3 w-3" />
          取消
        </Button>
      </div>

      <div v-else class="flex flex-wrap gap-1.5">
        <Button
          :variant="status.installed ? 'outline' : 'default'"
          size="xs"
          data-act="download-ecdict"
          class="flex-1"
          @click="startDownload"
        >
          <Download class="h-3 w-3" />
          {{ status.installed ? '重新下载更新' : '一键下载安装' }}
        </Button>
        <Button
          variant="outline"
          size="xs"
          data-act="import-ecdict"
          class="flex-1"
          title="支持手动导入 ecdict.csv 或 stardict.db"
          @click="importLocal"
        >
          <FolderOpen class="h-3 w-3" />
          导入 CSV / DB
        </Button>
        <Button
          v-if="status.installed"
          variant="ghost"
          size="icon-sm"
          data-act="remove-ecdict"
          class="h-7 w-7 text-muted-foreground hover:text-rose-400"
          title="卸载并清理 ECDICT 离线库"
          @click="removeEcdict"
        >
          <Trash2 class="h-3.5 w-3.5" />
        </Button>
      </div>

      <p v-if="errMsg" class="text-[10.5px] leading-snug text-rose-400">{{ errMsg }}</p>
      <p v-else-if="progressMsg && !busy" class="text-[10.5px] leading-snug text-emerald-400">
        {{ progressMsg }}
      </p>
    </div>
  </Card>
</template>
