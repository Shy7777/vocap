# 架构与 IPC 说明

## 1. 窗口与跨平台交互

- **窗口形态**：无边框纯透明置顶浮窗（`frame: false, transparent: true, hasShadow: false, roundedCorners: false`）。
  - macOS：层级 `screen-saver`，开启全空间与全屏应用上方可见（`setVisibleOnAllWorkspaces`），使用单色模板托盘图标。
  - Windows：层级 `pop-up-menu`，使用彩色 20×20 托盘图标。
  - Linux：启用 `--enable-transparent-visuals`，层级 `floating`，使用彩色 20×20 托盘图标。
- **尺寸**：收起胶囊自适应宽度（`104–640 × 46`），展开学习卡默认 `420 × 640` 并支持四边与四角自由拖拽缩放（`390×500 ~ 860×980`，自动记忆尺寸，双击边框或 `⌘⇧L` 恢复默认尺寸与位置），默认锚定在主屏右下角（边距 `18px`）。
- **展开 / 收起与拖拽**：关闭悬停展开时点击展开、按住直接拖动并记忆屏幕锚点；开启悬停展开或鼠标穿透时由主进程轮询鼠标位置驱动。按 `⌘⇧L` / `Ctrl+Shift+L` 复位默认位置。
- **安全与权限**：
  - `contextIsolation: true`、`nodeIntegration: false`。
  - 主进程统一拒绝所有浏览器敏感权限请求（摄像头、麦克风、定位、通知）。
  - 会话凭据通过 Electron `safeStorage` 加密保存在本机 `session.enc`（降级为 `0600` 权限文件）。

## 2. 运行时动态缓存体系（零内置版权资源）

仓库不携带任何词库或音频文件，所有数据在运行时按需拉取并缓存在本机用户数据目录（`app.getPath('userData')/cache/`）：

- `cache/books/<code_v>.json`：下载并解析后的词书词表与章节结构（无原生章节的自制词书自动按每 20 词生成虚拟分组）。
- `cache/word-meta.json`：词条音标与中文简释轻量索引，二次启动即刻可用。
- `cache/details/<id>.json`：词条详情缓存（释义、例句、词组、易混词）。
- `cache/audio/<id>.<us|uk>.mp3`：词条美式/英式单词发音缓存。
- `cache/dict-lookup.json`：例句点词查词结果缓存。
- `cache/tts/<sha1>.<mp3|wav|ogg|aac>`：自定义 TTS 与 Edge-TTS 音频持久化缓存（150 MB LRU 上限，自动清理最旧条目）。

后台预取采用低并发（上限 3 并发 + 请求间隔）策略，仅在学习当前队列、展开词书分组或切词时按需拉取。

## 3. `window.api` IPC 契约

完整 TypeScript 类型定义见 `src/shared/types.ts` 与 `src/preload/index.ts`：

- 状态与词书：`getState`, `getWordbooks`, `switchWordbook`, `prefetchWords`
- 词条与音频：`getDetail`, `lookupWord`, `getAudio`, `getAlphabet`, `fetchRemoteAudio`, `synthesizeTts`
- 窗口控制：`setCollapsed`, `wantMouse`, `settingsOpen`, `walkmanState`, `setDragging`, `fitCapsuleWidth`, `getBounds`, `moveWindow`, `setWindowBounds`, `resize`, `resetPosition`, `toggleBoss`, `quitApp`, `showContextMenu`, `openExternal`
- 学习与设置：`mark`, `fav`, `saveSettings`, `savePreferences`
- 同步与统计：`loginSend`, `loginVerify`, `logout`, `syncPull`, `reportDuration`, `getDashboard`, `getOverview`, `exportOverview`, `signIn`, `updateDailyLearn`, `finishDailyPlan`
- AI 增强层（BYOK）：`aiGetStatus`, `aiSetApiKey`, `aiTestConnection`, `aiClearCache`, `aiAbort`, `aiGetWordNote`, `aiGenerateWordNote`, `aiReviewSentence`, `aiSaveWordSentence`, `aiDeleteWordSentence`, `aiListStories`, `aiDeleteStory`, `aiGenerateStory`, `aiContextLookup`, `aiListNotebook`, `aiAddNotebook`, `aiRemoveNotebook`, `aiGetCoachReport`, `aiGenerateCoachReport`
- 自定义 TTS 与 Edge-TTS：`ttsGetStatus`, `ttsSetApiKey`, `ttsClearCache`, `ttsSynthesize`, `ttsPrefetch`
- 双底座与本地 SQLite 词库：`switchDataSource`, `localPickImportFile`, `localPreviewImport`, `localImportWordbook`, `localListWordbooks`, `localSwitchWordbook`, `localDeleteWordbook`, `localExportWordbook`, `localExportBackup`, `localImportBackup`, `localGetOpenCatalog`, `localDownloadOpenBook`, `localEnrichBookEcdict`, `localAddWord`
- 本地跨设备同步：`localSyncGetStatus`, `localSyncSetPassword`, `localSyncPickFolder`, `localSyncTestWebdav`, `localSyncNow`
- 更新检测与 PDF 导出：`appCheckUpdate`, `exportDictationPdf`
- 通用查词与离线 ECDICT：`dictGetStatus`, `dictDownloadEcdict`, `dictCancelEcdict`, `dictImportEcdictFile`, `dictRemoveEcdict`
- 主进程事件（返回取消订阅函数）：`onInit`, `onWordsUpdated`, `onCollapsed`, `onPause`, `onWalkmanCmd`, `onOpenSettings`, `onSelectSkin`, `onAiStream`, `onOpenAiLookup`, `onDictProgress`

## 4. AI 本地增强层隔离设计

- **独立模块**：`src/main/aiClient.ts`（零依赖原生 `fetch` + SSE + `AbortController`）、`src/main/aiStore.ts`、`src/main/aiPrompts.ts`、`src/main/aiIpc.ts`。
- **密钥隔离**：API Key 仅通过 `safeStorage` 加密存放在 `ai-secret.enc`（`0600`），不写入 `settings.json`，渲染进程只获取脱敏掩码。
- **本地目录**：词条精讲、串词短文、AI 生词本与复盘缓存均存在 `userData/ai/`，与官方词书及云端同步队列完全隔离。

## 5. 多引擎 TTS 服务 (`ttsService.ts` / `ttsIpc.ts`)

- **驱动解耦**：主进程统一封装 `Edge-TTS`（`msedge-tts` WebSocket 直连）、`OpenAI-compatible`（`POST /audio/speech`）、`GPT-SoVITS`（`POST /tts`）与通用 `Custom HTTP Template` 四类驱动，支持二进制魔数格式探测（MP3/WAV/OGG/FLAC/AAC）与 JSON `audio_base64` / `audio_url` 提取。
- **并发去重与自动兜底**：相同合成参数在飞行中自动复用同一 Promise；主 TTS 失败且开启 `fallbackEdge` 时自动降级至 `Edge-TTS`，渲染层在全部在线引擎不可用时回退本机 `speechSynthesis`。
- **密钥隔离**：独立 TTS API Key 经 `safeStorage` 加密存放在 `tts-secret.enc`（`0600`），勾选「复用 AI Key」时由主进程直接从 `VocapAiStore` 读取，绝不经由渲染进程中转。

## 6. 可插拔双底座架构 (`src/main/providers/`)

- **目录物理隔离**：
  - `src/main/providers/types.ts`：定义统一 `VocabProvider` 接口与 `ProviderCapabilities` 能力位。
  - `src/main/providers/cloud/`：收口全部云端同步与解码模块（`sync.ts`、`bookLoader.ts`、`assets.ts`），与本地底座零耦合。
  - `src/main/providers/local/`：纯本地离线底座（`localDb.ts` 基于 `node:sqlite` + WAL 与离线形近易混词计算、`importer.ts` 多格式解析与 Anki `.apkg` 内嵌音频提取、`tatoebaService.ts` Tatoeba CC BY 双语例句与真人音频按需拉取、`openCatalog.ts` 社区开源词书按需拉取目录、`localSync.ts` WebDAV / 同步文件夹双向合并引擎、`localProvider.ts` 含后台静默例句预取），独立落盘在 `userData/local/vocap.db` 与 `userData/local/media/`，WebDAV 密码经 `safeStorage` 加密保存在 `webdav-secret.enc`（`0600`），并内置共享的零依赖 `src/shared/fsrs.ts`（FSRS-5 间隔重复引擎），主进程持久化计算与渲染层按钮实时预告复用同一套算法。
- **辅助主进程服务**：`src/main/updateService.ts` + `src/main/macZipInstall.ts`（基于 `electron-updater` 的应用内自动更新，含国内加速节点测速、GitHub API 降级与 macOS `ditto` 原子自替换重启）与 `src/main/pdfExport.ts`（使用 Electron 内置离屏 `BrowserWindow.webContents.printToPDF` 生成零依赖 A4 默写纸 PDF）。
- **数据隔离与跨底座复用**：云端与本地的词书、学习进度与每日统计完全隔离存储；AI 精讲（`userData/ai/`）与 TTS 音频缓存（`userData/cache/tts/`）天然跨底座共享。

## 7. 本地皮肤

`src/shared/skins.ts` 定义皮肤选项。设置页和原生菜单共用 `saveSettings`，只更新本机 `settings.json` 的 `skin` 字段。缺失或未知值按 `default` 处理。菜单通过 `onSelectSkin` 通知渲染层，避免重新初始化学习队列。

渲染层将 `data-skin` 设在文档根节点并同步切换 `.dark` 类，同时将 `--lexis-capsule-alpha` / `--lexis-card-alpha` 同步到 `:root`，让三套皮肤的胶囊、卡片与挂载到 `body` 的下拉菜单都能实时响应换肤与透明度调节。浅色清透皮肤使用 `assets/light.css`（Apple HIG 浅灰底色 + 纯白浮起卡片与靛蓝主调），钉钉浅色皮肤使用 `assets/dingtalk.css`（L 型顶栏+侧栏布局与钉钉蓝主调）；两款浅色皮肤均启用浅色原生菜单，切回默认时恢复系统深色菜单配色。

在有图形桌面的环境中运行 `pnpm test:skins`，可用临时用户目录验证旧配置、切换、重启及恢复默认。
