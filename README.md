# 模型与用量汉化 · Model & Usage ZH

专为 Google Antigravity 打造的**零侵入（Zero-ASAR）、绘制前零闪烁、100% 无损可逆**独立中文汉化插件，与 **Obsidian Prism**（含推理等级滑块与元素周期表选择器）完全兼容、零冲突。

## 覆盖范围

- **模型选择菜单（Model）**：标题、Orchestrator（编排器）、Thinking effort（推理等级）、View Usage（查看用量）、状态徽章（New / Leaving Soon / Notice / Beta / Preview 等）及模型 `ⓘ` 悬停说明气泡
- **推理等级词条（Effort）**：`High / Medium / Low / Auto` → `高 / 中 / 低 / 自动`（可独立开关）
- **用量配额弹窗（Usage）**：`Gemini 模型`、`Claude 与 GPT 模型`、`每周限额`、`5 小时限额`、`6天 22小时后重置`、`95% 剩余` 等动态翻译
- **左侧边栏右键与操作菜单**：会话与项目右键 / `...` 菜单（重命名、置顶、标记为未读、复制、分屏、停止、归档、删除等）及 `项目 / 会话` 分组标题
- **高频弹窗与首页推荐**：左下角 `+` 附件菜单、权限预设（`Turbo` → `极速`）、`/` 斜杠命令面板、二次确认框、`This Computer` → `本机` 及新建会话页推荐项

## 核心特性

- **绘制前微任务直译（零闪烁）**：在 `MutationObserver` 微任务阶段同步完成翻译，赶在浏览器绘制第一帧前换好中文，消除“先英文再变中文”的跳字感；内置时间预算、重入锁与单节点熔断保护。
- **自定义扩展原生配置中心**：直接在 Antigravity 的 **自定义扩展 → 插件 → 模型与用量汉化** 详情页即可调整配置、点击 **保存配置**、**一键重置**、**一键修复**、**抓词补译** 以及 **更新回滚**。
- **无损随时开关**：基于 `WeakMap` 保存原始文本，关闭开关或停用插件后立刻无损还原英文，无需重启客户端。

## 安装方式

### 环境要求
- Google Antigravity（开启本地 DevTools 端口）
- Node.js 18+（推荐 Node.js 20+）

### Windows（PowerShell）
```powershell
git clone https://github.com/MilkorCoke/model-usage-zh.git
cd model-usage-zh
.\install.ps1
```

### macOS / Linux
```bash
git clone https://github.com/MilkorCoke/model-usage-zh.git
cd model-usage-zh
chmod +x install.sh && ./install.sh
```

### 手动安装
将本仓库整个文件夹复制到 `~/.gemini/config/plugins/model-usage-zh`，Antigravity 会自动发现并启用插件。

## 如何打开配置中心

1. 点击 Antigravity 左侧栏 **「自定义扩展」** → **「插件」** → 点击 **「模型与用量汉化 · Model & Usage ZH」**；
2. 页面顶部会自动加载原生 **「插件配置中心」** 卡片：
   - **配置开关**：总开关 + 推理等级词条开关，修改后点 **保存配置** 立即生效，或点 **一键重置** 恢复默认；
   - **词典与抓词**：自动捕获界面中尚未翻译的新英文词条，支持一键补充译文；
   - **体检与修复**：6 项环境与兼容性体检，支持一键清理并强制重注；
   - **更新与回滚**：支持本地源码目录、Git Pull 或远程 HTTPS 词典 JSON 热更新，更新前自动创建快照备份，随时一键回滚。

## 卸载方式

在 Antigravity **自定义扩展 → 插件 → 模型与用量汉化** 页面停用或卸载，或直接删除 `~/.gemini/config/plugins/model-usage-zh` 目录即可。

## License

[MIT](./LICENSE)
