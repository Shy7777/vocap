<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  CloudDownload,
  Database,
  Download,
  FileUp,
  FolderOpen,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X
} from '@lucide/vue'
import type {
  AppState,
  BookMeta,
  FsrsQueueOrder,
  ImportWordbookPreview,
  LocalSyncConfig,
  LocalWordBookMeta,
  OpenWordBookItem
} from '@shared/types'
import type { FsrsBookStats } from '@shared/fsrs'
import { Button } from '@renderer/components/ui/button'
import { Badge } from '@renderer/components/ui/badge'
import { Card } from '@renderer/components/ui/card'
import { Input } from '@renderer/components/ui/input'
import LocalSyncCard from './LocalSyncCard.vue'

const props = defineProps<{
  books: LocalWordBookMeta[]
  activeBook: BookMeta
  fsrsRetention: number
  fsrsQueueOrder: FsrsQueueOrder
  fsrsStats?: FsrsBookStats
  localSync: LocalSyncConfig
}>()

const emit = defineEmits<{
  switchBook: [bookId: number]
  deleteBook: [bookId: number]
  imported: [state: AppState]
  updateFsrs: [partial: { fsrsRetention?: number; fsrsQueueOrder?: FsrsQueueOrder }]
  updateLocalSync: [partial: Partial<LocalSyncConfig>]
}>()

const RETENTION_PRESETS: Array<{ value: number; label: string; hint: string }> = [
  { value: 0.85, label: '85% 轻松', hint: '复习少' },
  { value: 0.9, label: '90% 标准', hint: '推荐' },
  { value: 0.95, label: '95% 强记', hint: '冲刺' }
]

const QUEUE_ORDER_PRESETS: Array<{ value: FsrsQueueOrder; label: string }> = [
  { value: 'mix', label: '穿插复习' },
  { value: 'review-first', label: '先复习' },
  { value: 'new-first', label: '先新学' }
]

const pasteOpen = ref(false)
const pasteText = ref('')
const preview = ref<ImportWordbookPreview | null>(null)
const importName = ref('')
const importDesc = ref('')
const busy = ref(false)
const statusMsg = ref('')
const statusErr = ref(false)

// Open-Source Wordbook Catalog
const catalog = ref<OpenWordBookItem[]>([])
const catalogOpen = ref(props.books.length === 0)
const catalogCategory = ref('全部')
const downloadingId = ref<string | null>(null)
const enrichingId = ref<number | null>(null)
const restoring = ref(false)

const catalogCategories = computed(() => {
  const cats = Array.from(new Set(catalog.value.map((b) => b.category)))
  return ['全部', ...cats]
})

const filteredCatalog = computed(() =>
  catalogCategory.value === '全部'
    ? catalog.value
    : catalog.value.filter((b) => b.category === catalogCategory.value)
)

async function loadCatalog(): Promise<void> {
  try {
    catalog.value = await window.api.localGetOpenCatalog()
  } catch {
    // ignore
  }
}

async function downloadOpenBook(item: OpenWordBookItem): Promise<void> {
  if (downloadingId.value) return
  downloadingId.value = item.id
  statusErr.value = false
  statusMsg.value = `正在下载开源词书「${item.name}」…`
  try {
    const res = await window.api.localDownloadOpenBook(item.id)
    if (res.ok && res.state) {
      statusErr.value = false
      const enrichHint =
        res.enrichedCount && res.enrichedCount > 0
          ? `，并已用 ECDICT 自动补全 ${res.enrichedCount} 词`
          : ''
      statusMsg.value = `已导入「${res.book?.name || item.name}」（共 ${res.book?.count ?? 0} 词${enrichHint}）`
      emit('imported', res.state)
    } else {
      statusErr.value = true
      statusMsg.value = res.error || '下载开源词书失败'
    }
  } catch (err) {
    statusErr.value = true
    statusMsg.value = err instanceof Error ? err.message : String(err)
  } finally {
    downloadingId.value = null
  }
}

async function enrichBook(book: LocalWordBookMeta): Promise<void> {
  if (enrichingId.value !== null) return
  enrichingId.value = book.id
  statusErr.value = false
  statusMsg.value = `正在使用本地离线 ECDICT 补全「${book.name}」…`
  try {
    const res = await window.api.localEnrichBookEcdict(book.id)
    if (res.ok) {
      statusErr.value = false
      statusMsg.value =
        res.updatedCount && res.updatedCount > 0
          ? `已扫描 ${res.checkedCount ?? 0} 词，成功补全 ${res.updatedCount} 条音标/中文释义`
          : `已扫描 ${res.checkedCount ?? 0} 词，所有可匹配词条均已完整`
      if (res.state) emit('imported', res.state)
    } else {
      statusErr.value = true
      statusMsg.value = res.error || 'ECDICT 补全失败'
    }
  } catch (err) {
    statusErr.value = true
    statusMsg.value = err instanceof Error ? err.message : String(err)
  } finally {
    enrichingId.value = null
  }
}

async function restoreBackup(): Promise<void> {
  if (restoring.value) return
  restoring.value = true
  statusErr.value = false
  statusMsg.value = ''
  try {
    const res = await window.api.localImportBackup()
    if (res.ok && !res.canceled) {
      statusErr.value = false
      statusMsg.value = `备份恢复成功（导入 ${res.importedBooks ?? 0} 本词书 / 合并 ${res.mergedProgress ?? 0} 条 FSRS 进度 / ${res.mergedDays ?? 0} 天统计）`
      if (res.state) emit('imported', res.state)
    } else if (!res.ok) {
      statusErr.value = true
      statusMsg.value = `恢复失败：${res.error || '备份文件格式无效'}`
    }
  } catch (err) {
    statusErr.value = true
    statusMsg.value = `恢复失败：${err instanceof Error ? err.message : String(err)}`
  } finally {
    restoring.value = false
  }
}

onMounted(() => {
  void loadCatalog()
})

function clearPreview(): void {
  preview.value = null
  importName.value = ''
  importDesc.value = ''
}

async function pickFile(): Promise<void> {
  busy.value = true
  statusMsg.value = ''
  statusErr.value = false
  try {
    const res = await window.api.localPickImportFile()
    if (res.canceled) return
    if (res.ok) {
      pasteOpen.value = false
      preview.value = res
      importName.value = res.suggestedName || '自定义词书'
    } else {
      statusErr.value = true
      statusMsg.value = res.error || '文件解析失败'
    }
  } catch (err) {
    statusErr.value = true
    statusMsg.value = err instanceof Error ? err.message : String(err)
  } finally {
    busy.value = false
  }
}

async function parsePasted(): Promise<void> {
  const clean = pasteText.value.trim()
  if (!clean) return
  busy.value = true
  statusMsg.value = ''
  statusErr.value = false
  try {
    const res = await window.api.localPreviewImport({
      rawText: clean,
      fileName: 'pasted.txt'
    })
    if (res.ok) {
      preview.value = res
      importName.value = importName.value.trim() || '自定义词单'
    } else {
      statusErr.value = true
      statusMsg.value = res.error || '未能解析出有效单词'
    }
  } finally {
    busy.value = false
  }
}

async function confirmImport(): Promise<void> {
  if (!preview.value) return
  busy.value = true
  statusMsg.value = ''
  statusErr.value = false
  try {
    const res = await window.api.localImportWordbook({
      filePath: preview.value.filePath,
      rawText: preview.value.filePath ? undefined : pasteText.value,
      fileName: preview.value.filePath ? undefined : 'pasted.txt',
      name: importName.value.trim() || preview.value.suggestedName || '自定义词书',
      desc: importDesc.value.trim()
    })
    if (res.ok && res.state) {
      statusErr.value = false
      statusMsg.value = `已导入「${res.book?.name}」（共 ${res.book?.count ?? 0} 词）并切换学习`
      clearPreview()
      pasteText.value = ''
      pasteOpen.value = false
      emit('imported', res.state)
    } else {
      statusErr.value = true
      statusMsg.value = res.error || '导入失败'
    }
  } catch (err) {
    statusErr.value = true
    statusMsg.value = err instanceof Error ? err.message : String(err)
  } finally {
    busy.value = false
  }
}

async function exportBook(bookId: number): Promise<void> {
  const res = await window.api.localExportWordbook(bookId)
  if (res.ok && !res.canceled) {
    statusErr.value = false
    statusMsg.value = `已导出词书至：${res.path}`
  } else if (!res.ok) {
    statusErr.value = true
    statusMsg.value = `导出失败：${res.error || '未知错误'}`
  }
}

async function exportBackup(): Promise<void> {
  const res = await window.api.localExportBackup()
  if (res.ok && !res.canceled) {
    statusErr.value = false
    statusMsg.value = `已导出全部本地数据备份：${res.path}`
  } else if (!res.ok) {
    statusErr.value = true
    statusMsg.value = `备份失败：${res.error || '未知错误'}`
  }
}

function formatLabel(fmt: string): string {
  return fmt.toUpperCase()
}
</script>

<template>
  <div class="space-y-3" data-panel="local-source">
    <!-- Import Card -->
    <Card class="space-y-2.5 p-3.5">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <FileUp class="h-3.5 w-3.5 text-primary" />
            导入自定义词库
          </h3>
          <p class="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
            支持 TXT / CSV / TSV / JSON / JSONL（兼容开源词表）与 Anki .apkg，存入本机
            SQLite（WAL），完全离线可用。
          </p>
        </div>
        <Badge variant="success" class="shrink-0 text-[10px]">SQLite</Badge>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <Button
          variant="default"
          size="sm"
          data-act="local-pick-file"
          :disabled="busy"
          @click="pickFile"
        >
          <FolderOpen class="h-3.5 w-3.5" />
          选择本地文件
        </Button>
        <Button
          variant="outline"
          size="sm"
          data-act="local-toggle-paste"
          :disabled="busy"
          @click="
            () => {
              pasteOpen = !pasteOpen
              if (!pasteOpen) clearPreview()
            }
          "
        >
          <ClipboardPaste class="h-3.5 w-3.5" />
          {{ pasteOpen ? '收起粘贴框' : '粘贴词表导入' }}
        </Button>
      </div>

      <!-- Paste Area -->
      <div v-if="pasteOpen && !preview" class="space-y-2 pt-1">
        <textarea
          v-model="pasteText"
          rows="5"
          spellcheck="false"
          data-act="local-paste-textarea"
          placeholder="每行一个词，支持以下写法：&#10;serendipity /ˌserənˈdɪpəti/ n. 机缘巧合&#10;ephemeral - adj. 短暂的；转瞬即逝的&#10;resilient&#9;adj. 有韧性的&#10;或直接粘贴 CSV / JSON 词表内容…"
          class="lexis-scroll w-full resize-none rounded-lg border border-white/10 bg-black/25 px-2.5 py-2 font-mono text-[11px] leading-relaxed text-foreground placeholder:text-muted-foreground/70 outline-none focus:border-primary/50"
        />
        <Button
          variant="soft"
          size="sm"
          class="w-full"
          data-act="local-parse-paste"
          :disabled="busy || !pasteText.trim()"
          @click="parsePasted"
        >
          解析并预览词表
        </Button>
      </div>

      <!-- Preview & Confirm -->
      <div
        v-if="preview"
        data-panel="local-import-preview"
        class="space-y-2.5 rounded-xl border border-primary/30 bg-primary/[0.06] p-3"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <CheckCircle2 class="h-3.5 w-3.5 text-emerald-400" />
            <span>已解析 {{ preview.totalCount }} 个单词</span>
            <Badge variant="secondary" class="font-mono text-[9.5px]">
              {{ formatLabel(preview.format || 'txt') }}
            </Badge>
          </div>
          <Button variant="ghost" size="icon-sm" class="h-6 w-6" @click="clearPreview">
            <X class="h-3.5 w-3.5" />
          </Button>
        </div>

        <div class="space-y-1.5">
          <Input
            v-model="importName"
            type="text"
            data-act="local-import-name"
            placeholder="给这本词书起个名字"
            class="h-8 text-xs"
          />
          <Input
            v-model="importDesc"
            type="text"
            placeholder="备注说明（可选）"
            class="h-7 text-[11px]"
          />
        </div>

        <div class="space-y-1 rounded-lg bg-black/25 p-2 text-[11px]">
          <div class="text-[10px] text-muted-foreground">前 5 条解析预览：</div>
          <div
            v-for="(item, idx) in preview.sample || []"
            :key="idx"
            class="flex items-baseline gap-1.5 truncate"
          >
            <span class="font-semibold text-foreground">{{ item.w }}</span>
            <span v-if="item.us" class="font-mono text-[10px] text-muted-foreground">
              /{{ item.us }}/
            </span>
            <span class="truncate text-foreground/75">{{
              item.meaning || '（无释义，可用 AI 精讲补全）'
            }}</span>
          </div>
        </div>

        <Button
          variant="default"
          size="sm"
          class="w-full"
          data-act="local-confirm-import"
          :disabled="busy || !importName.trim()"
          @click="confirmImport"
        >
          {{ busy ? '正在写入本地数据库…' : `确认导入 ${preview.totalCount} 词并开始学习` }}
        </Button>
      </div>

      <p
        v-if="statusMsg"
        class="break-all text-[11px] leading-relaxed"
        :class="statusErr ? 'text-rose-400' : 'text-emerald-400'"
      >
        {{ statusMsg }}
      </p>
    </Card>

    <!-- Open-Source Wordbook Catalog (Runtime Fetch, Zero Bundled Content) -->
    <Card class="space-y-2.5 p-3.5" data-card="open-catalog">
      <button
        type="button"
        data-act="toggle-open-catalog"
        class="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
        @click="catalogOpen = !catalogOpen"
      >
        <div class="flex items-center gap-1.5">
          <CloudDownload class="h-3.5 w-3.5 text-emerald-400" />
          <span class="text-xs font-semibold text-foreground">开源词书市场（一键拉取）</span>
          <Badge variant="outline" class="font-mono text-[9.5px]">{{ catalog.length }} 本</Badge>
        </div>
        <ChevronUp v-if="catalogOpen" class="h-3.5 w-3.5 text-muted-foreground" />
        <ChevronDown v-else class="h-3.5 w-3.5 text-muted-foreground" />
      </button>

      <template v-if="catalogOpen">
        <p class="text-[10.5px] leading-relaxed text-muted-foreground">
          运行时按需从 GitHub 社区开源词库拉取入本机 SQLite（安装包零内置）；若已安装 ECDICT
          将自动补全音标与释义。
        </p>

        <div class="flex flex-wrap gap-1">
          <button
            v-for="cat in catalogCategories"
            :key="cat"
            type="button"
            class="rounded-full border px-2 py-0.5 text-[10.5px] transition-colors cursor-pointer"
            :class="
              catalogCategory === cat
                ? 'border-emerald-400/50 bg-emerald-500/18 text-emerald-300'
                : 'border-white/10 bg-white/[0.03] text-muted-foreground hover:text-foreground'
            "
            @click="catalogCategory = cat"
          >
            {{ cat }}
          </button>
        </div>

        <div class="lexis-scroll max-h-[215px] space-y-1.5 overflow-y-auto pr-0.5">
          <div
            v-for="item in filteredCatalog"
            :key="item.id"
            class="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-2"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="truncate text-xs font-medium text-foreground">{{ item.name }}</span>
                <Badge variant="secondary" class="shrink-0 font-mono text-[9px]">
                  ~{{ item.approxCount }}
                </Badge>
              </div>
              <div class="mt-0.5 truncate text-[10px] text-muted-foreground">{{ item.desc }}</div>
            </div>
            <Button
              variant="soft"
              size="xs"
              class="h-6 shrink-0 px-2 text-[10.5px]"
              :data-open-book="item.id"
              :disabled="downloadingId !== null"
              @click="downloadOpenBook(item)"
            >
              <Loader2 v-if="downloadingId === item.id" class="h-3 w-3 animate-spin" />
              <CloudDownload v-else class="h-3 w-3" />
              {{ downloadingId === item.id ? '拉取中' : '导入' }}
            </Button>
          </div>
        </div>
      </template>
    </Card>

    <!-- FSRS-5 Memory Engine Card -->
    <Card class="space-y-2.5 p-3.5" data-card="fsrs-settings">
      <div class="flex items-center justify-between gap-2">
        <span class="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Brain class="h-3.5 w-3.5 text-primary" />
          FSRS-5 智能记忆曲线
        </span>
        <Badge variant="outline" class="font-mono text-[10px]">
          {{
            fsrsStats && fsrsStats.avgDifficulty > 0
              ? `均难 D ${fsrsStats.avgDifficulty.toFixed(1)}`
              : '自适应间隔'
          }}
        </Badge>
      </div>

      <div class="space-y-1.5">
        <div class="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>目标记忆留存率</span>
          <span class="font-mono text-[10.5px] text-foreground/85"
            >{{ Math.round(fsrsRetention * 100) }}%</span
          >
        </div>
        <div class="grid grid-cols-3 gap-1.5">
          <button
            v-for="preset in RETENTION_PRESETS"
            :key="preset.value"
            type="button"
            :data-fsrs-retention="preset.value"
            class="rounded-lg border px-2 py-1.5 text-center transition-colors cursor-pointer"
            :class="
              Math.abs(fsrsRetention - preset.value) < 0.015
                ? 'border-primary/50 bg-primary/18 text-primary'
                : 'border-white/10 bg-white/[0.03] text-muted-foreground hover:text-foreground'
            "
            @click="emit('updateFsrs', { fsrsRetention: preset.value })"
          >
            <div class="text-[11px] font-medium leading-tight">{{ preset.label }}</div>
            <div class="mt-0.5 text-[9.5px] opacity-75">{{ preset.hint }}</div>
          </button>
        </div>
      </div>

      <div class="space-y-1.5">
        <div class="text-[11px] text-muted-foreground">每日复习与新词排序</div>
        <div class="grid grid-cols-3 gap-1.5">
          <button
            v-for="opt in QUEUE_ORDER_PRESETS"
            :key="opt.value"
            type="button"
            :data-fsrs-order="opt.value"
            class="rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer"
            :class="
              fsrsQueueOrder === opt.value
                ? 'border-emerald-400/50 bg-emerald-500/18 text-emerald-300'
                : 'border-white/10 bg-white/[0.03] text-muted-foreground hover:text-foreground'
            "
            @click="emit('updateFsrs', { fsrsQueueOrder: opt.value })"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <div v-if="fsrsStats" class="grid grid-cols-4 gap-1.5 pt-0.5 text-center">
        <div class="rounded-lg bg-white/[0.04] px-1.5 py-1.5">
          <div class="font-mono text-xs font-semibold text-amber-300">{{ fsrsStats.dueCount }}</div>
          <div class="text-[9.5px] text-muted-foreground">今日待复习</div>
        </div>
        <div class="rounded-lg bg-white/[0.04] px-1.5 py-1.5">
          <div class="font-mono text-xs font-semibold text-rose-300">
            {{ fsrsStats.learningCount }}
          </div>
          <div class="text-[9.5px] text-muted-foreground">巩固中</div>
        </div>
        <div class="rounded-lg bg-white/[0.04] px-1.5 py-1.5">
          <div class="font-mono text-xs font-semibold text-sky-300">
            {{ fsrsStats.reviewCount }}
          </div>
          <div class="text-[9.5px] text-muted-foreground">长期复习</div>
        </div>
        <div class="rounded-lg bg-white/[0.04] px-1.5 py-1.5">
          <div class="font-mono text-xs font-semibold text-emerald-300">
            {{ fsrsStats.masteredCount }}
          </div>
          <div class="text-[9.5px] text-muted-foreground">已稳固</div>
        </div>
      </div>
    </Card>

    <!-- Local Wordbook List -->
    <Card class="space-y-2 p-3.5">
      <div class="flex items-center justify-between">
        <span class="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <BookOpen class="h-3.5 w-3.5 text-primary" />
          本机已导入词书（{{ books.length }}）
        </span>
        <div class="flex items-center gap-1">
          <Button
            variant="ghost"
            size="xs"
            data-act="local-restore-backup"
            class="h-6 px-2 text-[10.5px] text-muted-foreground hover:text-foreground"
            :disabled="restoring"
            @click="restoreBackup"
          >
            <Upload class="h-3 w-3" />
            恢复备份
          </Button>
          <Button
            v-if="books.length"
            variant="ghost"
            size="xs"
            data-act="local-export-backup"
            class="h-6 px-2 text-[10.5px] text-muted-foreground hover:text-foreground"
            @click="exportBackup"
          >
            <Download class="h-3 w-3" />
            全库备份
          </Button>
        </div>
      </div>

      <div v-if="books.length" class="space-y-1.5">
        <div
          v-for="b in books"
          :key="b.id"
          class="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition-colors"
          :class="
            b.id === activeBook.bookId
              ? 'border-primary/40 bg-primary/[0.08]'
              : 'border-white/[0.06] bg-white/[0.03]'
          "
        >
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span class="truncate text-xs font-medium text-foreground">{{ b.name }}</span>
              <Badge variant="outline" class="font-mono text-[9px] uppercase">
                {{ b.sourceFormat }}
              </Badge>
            </div>
            <div class="mt-0.5 font-mono text-[10px] text-muted-foreground">
              共 {{ b.count }} 词{{ b.desc ? ` · ${b.desc}` : '' }}
            </div>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <Badge v-if="b.id === activeBook.bookId" variant="success">在学</Badge>
            <Button
              v-else
              variant="outline"
              size="xs"
              class="h-6 px-2 text-[10.5px]"
              :data-local-switch="b.id"
              @click="emit('switchBook', b.id)"
            >
              切换
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              class="h-6 w-6 text-muted-foreground hover:text-amber-300"
              title="使用本地离线 ECDICT 一键补全音标与中文释义"
              :data-local-enrich="b.id"
              :disabled="enrichingId !== null"
              @click="enrichBook(b)"
            >
              <Loader2 v-if="enrichingId === b.id" class="h-3 w-3 animate-spin text-primary" />
              <Sparkles v-else class="h-3 w-3" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              class="h-6 w-6 text-muted-foreground hover:text-foreground"
              title="导出该词书为 JSON"
              @click="exportBook(b.id)"
            >
              <Download class="h-3 w-3" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              class="h-6 w-6 text-muted-foreground hover:text-rose-400"
              title="删除该本地词书"
              :data-local-delete="b.id"
              @click="emit('deleteBook', b.id)"
            >
              <Trash2 class="h-3 w-3" />
            </Button>
          </div>
        </div>
      </div>

      <div
        v-else
        class="flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-white/10 py-5 text-center"
      >
        <Database class="h-5 w-5 text-muted-foreground/70" />
        <p class="text-xs text-muted-foreground">尚未导入本地词书</p>
        <p class="text-[10.5px] text-muted-foreground/75">
          点上方「开源词书市场」一键拉取，或导入自定义词表文件
        </p>
      </div>
    </Card>

    <!-- Cross-Device Local Sync (WebDAV / Sync Folder) -->
    <LocalSyncCard
      :config="localSync"
      @save-config="(partial) => emit('updateLocalSync', partial)"
      @synced="(st) => emit('imported', st)"
    />
  </div>
</template>
