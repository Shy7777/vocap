# Vocap

[![CI](https://img.shields.io/github/actions/workflow/status/huangjunsen0406/vocap/ci.yml?label=CI)](https://github.com/huangjunsen0406/vocap/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/huangjunsen0406/vocap)](https://github.com/huangjunsen0406/vocap/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

桌面悬浮胶囊背单词客户端（Electron + Vue 3 + TypeScript + shadcn-vue）：把你正在学的词书、例句、随身听和学习轨迹变成屏幕角落一颗不打扰工作的全透明置顶小胶囊，支持 macOS、Windows 与 Linux。

_An always-on-top transparent floating vocabulary capsule for macOS, Windows, and Linux with dynamic wordbook caching, Walkman subtitle mode, dictation, and progress sync. Unofficial._

> **非官方项目**：本项目为个人学习与桌面端 UI 实验项目，与「不背单词」及其运营方没有任何关联或授权。**仓库本身不内置任何词库、例句或音频素材**，使用前请先阅读[声明](#声明)。

---

## 核心特性

- **全透明自适应悬浮胶囊**：默认收起为屏幕角落的单行胶囊（自动贴合词条宽度），可自由拖拽并记忆锚点，支持调节收起/展开透明度、悬停展开、鼠标穿透、老板键显隐、防截屏与空闲暂停。
- **三模式学习卡**：支持「浏览 / 回忆 / 四选一（含真实易混干扰项）」；展开卡内含释义、原声例句（支持点击例句中任意单词查词发音）、高频词组与形近易混词。
- **全站词书动态切换（含自制词书）**：仓库零内置静态词书；运行时按需从云端下载所选词书并缓存在本机用户目录，支持官方词书与个人自制词书一键切换，无章节词书自动按每 20 词虚拟分组。
- **悬浮条随身听**：支持基础（单词 + 逐字母拼读 + 释义）、进阶（单词 + 例句 + 慢速重播 + 译文）、速刷三种模式，支持定时关闭、盲听黑胶动画，缩回悬浮条后仍持续后台播放并实时显示逐字母拼读高亮与单行字幕。
- **听写 & 在学词书**：支持随堂测、按单元/按批听写（随机打乱、播放次数与间隔可调、纯本地自测不上报成绩），以及五态词表筛选与检索。
- **学习统计 & 概览趋势图**：内置连续签到、近 28 天打卡日历、每日目标调整、零依赖 SVG「单词输入量（周/月柱状图）」与「学习时长（周/月折线图）」及 JSON 数据导出。
- **BYOK 本地 AI 增强层（可选）**：兼容 DeepSeek / OpenAI / Gemini / OpenRouter / 硅基流动 / 本地 Ollama（离线零费用），独立本地运行不破坏原同步；提供词条 AI 深度精讲（核心意象、词源拆解、词族、易混辨析）与 15 秒微造句、今日词汇一键串词短文、全局快捷键剪贴板语境精讲 + 本地 AI 生词本（直通随身听/听写）以及概览 AI 学习复盘。
- **双向同步与只读开关**：登录后自动拉取计划、进度与统计；设置页提供「写回云端学习进度」开关，可随时切换双向同步或仅本地只读模式。

---

## 安装与下载

前往 [Releases](https://github.com/huangjunsen0406/vocap/releases) 页面下载对应平台安装包：

| 平台        | CPU 架构                        | 安装包                                        |
| ----------- | ------------------------------- | --------------------------------------------- |
| **macOS**   | Apple Silicon（M1–M4，`arm64`） | `Vocap-x.y.z-mac-arm64.dmg` / `.zip`          |
| **macOS**   | Intel（`x64`）                  | `Vocap-x.y.z-mac-x64.dmg` / `.zip`            |
| **Windows** | 64 位 PC（`x64`）               | `Vocap-x.y.z-win-x64-setup.exe` / 便携 `.zip` |
| **Linux**   | 64 位桌面 PC（`x64` / `amd64`） | `Vocap-x.y.z-linux-x64.AppImage` / `.deb`     |

### 首次运行提示（无商业代码签名）

本项目为个人开源项目，未购买苹果/微软商业代码签名证书，首次打开时系统可能拦截：

- **macOS**：将 `Vocap.app` 拖入「应用程序」后，打开「系统设置 → 隐私与安全性 → 仍要打开」，或在终端执行一次：
  ```bash
  xattr -dr com.apple.quarantine /Applications/Vocap.app
  ```
  如系统弹出访问钥匙串授权框（用于读写本机加密保存的登录凭据），选择「始终允许」即可。
- **Windows**：SmartScreen 提示「Windows 已保护你的电脑」时，点「更多信息 → 仍要运行」。
- **Linux**：AppImage 需先赋予可执行权限 `chmod +x Vocap-*.AppImage`；透明无边框浮窗需要桌面环境开启混成器（X11/GNOME/KDE 等）。

### 彻底卸载

- **macOS**：删除 `/Applications/Vocap.app` 与 `~/Library/Application Support/vocap/`。
- **Windows**：在「设置 → 应用」卸载后删除 `%APPDATA%\vocap\`。
- **Linux**：删除 AppImage（或 `sudo apt remove vocap`）及 `~/.config/vocap/`。

---

## 快捷键

| 快捷键                 | 作用                                             |
| ---------------------- | ------------------------------------------------ |
| `⌘⇧B` / `Ctrl+Shift+B` | 全局老板键：一键隐藏 / 显示浮窗                  |
| `⌘⇧L` / `Ctrl+Shift+L` | 全局复位：回到屏幕右下角默认位置                 |
| `⌘⇧E` / `Ctrl+Shift+E` | AI 剪贴板语境精讲（开启 AI 增强后生效）          |
| `⌘,` / `Ctrl+,`        | 打开偏好与设置                                   |
| `⌘Q` / `Ctrl+Q`        | 退出 Vocap（也支持右键浮窗、Dock、托盘与设置页） |
| `Space`                | 回忆模式揭晓答案 / 朗读当前词 / 随身听播停       |
| `1` `2` `3` `4`        | 标记「熟 / 认识 / 模糊 / 不认识」或四选一快选    |
| `←` / `→` / `Enter`    | 上一词 / 下一词                                  |
| `S`                    | 收藏 / 取消收藏当前单词                          |
| `Esc`                  | 逐层关闭弹层或返回上一页（随身听自动缩为悬浮条） |

---

## 本地开发与自动发版

环境要求：Node.js 22+（Electron 44 内置 `node:sqlite`，**零 C++ 原生编译依赖**）、pnpm 10+。

```bash
pnpm install
pnpm dev:clean          # 启动开发环境（避免继承 ELECTRON_RUN_AS_NODE）
pnpm lint               # ESLint 检查
pnpm typecheck          # 主进程 + 渲染进程 TypeScript 检查
pnpm build              # 构建产物
```

### 按平台本地打包

```bash
pnpm build:mac          # macOS arm64 + x64 (.dmg / .zip)
pnpm build:win          # Windows x64 (NSIS .exe / .zip)
pnpm build:linux        # Linux x64 (.AppImage / .deb)
```

### GitHub Actions CI/CD 自动发版

仓库内置两套工作流：

- [`.github/workflows/ci.yml`](.github/workflows/ci.yml)：`push` / `PR` 自动跑 `lint`、`typecheck` 与 `build`。
- [`.github/workflows/release.yml`](.github/workflows/release.yml)：推送 `v*` 标签（如 `git tag v1.0.0 && git push origin v1.0.0`）自动在 macOS / Windows / Linux 三个 runner 上并行构建全部 4 组架构安装包，生成 `SHA256SUMS.txt` 并发布 GitHub Release；也支持在 Actions 页面手动触发演练构建。

---

## 隐私与安全

- **凭据加密存储**：登录会话凭据与可选 BYOK AI API Key 均优先使用 Electron `safeStorage`（macOS 钥匙串 / Windows DPAPI / Linux Secret Service）分别加密保存于本机 `session.enc` / `ai-secret.enc`（`0600` 权限）；系统不支持加密存储时降级为 `0600` 权限文件。凭据不写入日志，也不回传明文给渲染层。
- **数据全部留在用户本机**：配置、进度、下载的词书与音频缓存均保存在本机用户数据目录（macOS：`~/Library/Application Support/vocap/`；Windows：`%APPDATA%\vocap\`；Linux：`~/.config/vocap/`）。
- **克制请求与网络范围**：应用仅按需访问对应学习服务的接口与静态资源域名（以及用户在「AI 增强」中主动配置的自有模型端点）。后台词条预取限制低并发与请求间隔，**无任何统计、埋点、广告或第三方中转**。
- **严格权限控制**：主进程统一拒绝渲染层发起的摄像头、麦克风、定位、通知等所有敏感权限请求。

---

## 声明

- 本项目是个人技术学习与桌面端交互实验项目，**与「不背单词」及其运营方没有任何关联，也未获得其授权**。相关产品名称与商标均归其各自权利人所有。
- 应用调用未公开文档的客户端接口，且**仅使用你自己的账号**。你可以在设置中随时关闭「写回云端学习进度」使其仅作本地只读使用。第三方接口随时可能变动导致功能失效。
- 词书词表、释义、例句、音频、剧照等内容的版权归原服务及其词典授权方所有。**本仓库与发布包不内置任何词库或音频素材**，所有内容均在运行时按需拉取并仅缓存在你自己的电脑上。请勿利用本项目批量抓取、二次打包或传播第三方版权内容。
- 数据解码部分均使用 TypeScript 独立重新实现，仓库不包含任何官方原始二进制文件、脚本或静态资源。
- 使用本软件产生的任何后果（包括但不限于账号风控或学习记录变动）由使用者自行承担；软件按「现状」提供，不提供任何形式担保。如涉及版权或合规问题，请通过 Issue 联系，确认后将及时下架处理。

---

## 文档与贡献

- [架构与 IPC 说明](docs/ARCHITECTURE.md)
- [功能说明](docs/FEATURES.md)
- [贡献指南](CONTRIBUTING.md)

## 许可证

本仓库中自行编写的源代码按 [MIT 许可证](LICENSE) 开源。MIT 许可仅覆盖本项目自身代码，第三方词库、音频、商标及服务接口不在本许可范围内（详见[声明](#声明)）。

## 友情链接

[LINUX DO](https://linux.do) — 新的理想型社区
