# 架构与 IPC 说明

## 1. 窗口与跨平台交互

- **窗口形态**：无边框纯透明置顶浮窗（`frame: false, transparent: true, hasShadow: false, roundedCorners: false`）。
  - macOS：层级 `screen-saver`，开启全空间与全屏应用上方可见（`setVisibleOnAllWorkspaces`），使用单色模板托盘图标。
  - Windows：层级 `pop-up-menu`，使用彩色 20×20 托盘图标。
  - Linux：启用 `--enable-transparent-visuals`，层级 `floating`，使用彩色 20×20 托盘图标。
- **尺寸**：收起胶囊自适应宽度（`210–640 × 46`），展开学习卡 `420 × 640`，默认锚定在主屏右下角（边距 `18px`）。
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

后台预取采用低并发（上限 3 并发 + 请求间隔）策略，仅在学习当前队列、展开词书分组或切词时按需拉取。

## 3. `window.api` IPC 契约

完整 TypeScript 类型定义见 `src/shared/types.ts` 与 `src/preload/index.ts`：

- 状态与词书：`getState`, `getWordbooks`, `switchWordbook`, `prefetchWords`
- 词条与音频：`getDetail`, `lookupWord`, `getAudio`, `getAlphabet`, `fetchRemoteAudio`, `synthesizeTts`
- 窗口控制：`setCollapsed`, `wantMouse`, `settingsOpen`, `walkmanState`, `setDragging`, `fitCapsuleWidth`, `getBounds`, `moveWindow`, `resize`, `resetPosition`, `toggleBoss`, `quitApp`, `showContextMenu`, `openExternal`
- 学习与设置：`mark`, `fav`, `saveSettings`, `savePreferences`
- 同步与统计：`loginSend`, `loginVerify`, `logout`, `syncPull`, `reportDuration`, `getDashboard`, `getOverview`, `exportOverview`, `signIn`, `updateDailyLearn`, `finishDailyPlan`
- AI 增强层（BYOK）：`aiGetStatus`, `aiSetApiKey`, `aiTestConnection`, `aiClearCache`, `aiAbort`, `aiGetWordNote`, `aiGenerateWordNote`, `aiReviewSentence`, `aiSaveWordSentence`, `aiDeleteWordSentence`, `aiListStories`, `aiDeleteStory`, `aiGenerateStory`, `aiContextLookup`, `aiListNotebook`, `aiAddNotebook`, `aiRemoveNotebook`, `aiGetCoachReport`, `aiGenerateCoachReport`
- 主进程事件（返回取消订阅函数）：`onInit`, `onWordsUpdated`, `onCollapsed`, `onPause`, `onWalkmanCmd`, `onOpenSettings`, `onAiStream`, `onOpenAiLookup`

## 4. AI 本地增强层隔离设计

- **独立模块**：`src/main/aiClient.ts`（零依赖原生 `fetch` + SSE + `AbortController`）、`src/main/aiStore.ts`、`src/main/aiPrompts.ts`、`src/main/aiIpc.ts`。
- **密钥隔离**：API Key 仅通过 `safeStorage` 加密存放在 `ai-secret.enc`（`0600`），不写入 `settings.json`，渲染进程只获取脱敏掩码。
- **本地目录**：词条精讲、串词短文、AI 生词本与复盘缓存均存在 `userData/ai/`，与官方词书及云端同步队列完全隔离。
