# Contributing to Vocap

感谢你关注并参与 Vocap 开发！

## 开发环境

- **Node.js**：22 及以上（项目使用纯 Node 标准库解密词书与词条，并通过 Electron 44 内置的 `node:sqlite` 读取缓存数据库，无需安装 C++ 编译工具链）
- **包管理器**：pnpm 10+

```bash
pnpm install
pnpm dev:clean
```

## 目录结构

```text
src/
├── main/           # Electron 主进程：窗口管理、托盘、safeStorage、词书/词条运行时缓存与同步
├── preload/        # contextBridge 安全的 window.api 桥接层
├── shared/         # 主进程与渲染进程共享 TypeScript 类型定义
└── renderer/       # Vue 3 + Tailwind CSS v4 + shadcn-vue 渲染层
    └── src/
        ├── components/   # 悬浮胶囊、学习卡、随身听、听写、词书、统计、概览、设置
        ├── composables/  # 应用状态机、随身听音频引擎、窗口拖拽
        └── utils/        # 日期与音节拆分工具
```

## 提交代码前检查

请确保以下命令全部通过：

```bash
pnpm format
pnpm lint
pnpm typecheck
pnpm build
```

## 重要红线（请务必遵守）

1. **禁止提交任何版权词库或音频素材**：不要向仓库提交 `words.json`、`details.json`、`.db`、`.zpk`、`.mp3` 或任何第三方词典内容。
2. **禁止提交个人凭据或隐私数据**：不要提交 `session.enc`、`session.json`、`device.json`、手机号、UID、Token 或包含真实个人账号信息的截图。
3. **截图与演示数据**：如在 PR 或文档中附带界面截图，请使用示例/脱敏数据。
4. **保持零原生 C++ 依赖**：请避免引入需要 `node-gyp` 编译的原生模块，以保证 GitHub Actions 三端四架构（macOS arm64/x64、Windows x64、Linux x64）能够快速稳定打包。
