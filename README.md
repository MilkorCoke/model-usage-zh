# Antigravity 全界面汉化 (`model-usage-zh`)

专为 **Google Antigravity** 打造的轻量、低占用、100% 无损可逆的全界面中文汉化插件。  
不修改 `app.asar`，不破坏原生结构；关闭总开关即可瞬间完整还原原生英文界面。

---

## 核心特性

- **全界面高覆盖（v3.0.0）**：内置 **1,605 条** 精选中文词典与系统性动态句式引擎，覆盖 Antigravity 前端 **95.7%** 真实 UI 文案（顶栏、侧边栏、首页、设置全部 8 个区域、自定义/插件/技能/MCP、自动化、模型选择与二级/三级推理等级子菜单、用量配额弹窗、权限预设、Git 审查、终端提示与错误提示等）。
- **低占用与内容隔离**：采用 O(1) 扁平哈希查表与节点剪枝，自动跳过聊天正文、AI 思考流、代码块、终端输出与用户输入区，保留模型名、快捷键键帽、文件路径等专有内容不被误翻。
- **兼容其他汉化插件**：内置第三方汉化插件冲突检测与 **智能让路** 策略（支持「智能让路 / 强制全接管 / 遇冲突暂停」三档切换），与已有汉化插件和平共存不打架。
- **原生插件配置中心**：直接在 Antigravity 的 `自定义 → 插件 → model-usage-zh` 详情页提供极简开关、冲突策略、自动抓词与自定义覆盖、健康体检、一键修复、在线词典更新与备份回滚。
- **离线全量抽词工具**：仓库内置 `scripts/extract-ui-strings.cjs`，Antigravity 官方更新后只需运行脚本即可快速对比出新版新增英文词条。

---

## 快速安装

### Windows (PowerShell)
```powershell
irm https://raw.githubusercontent.com/MilkorCoke/model-usage-zh/main/install.ps1 | iex
```

### macOS / Linux
```bash
curl -fsSL https://raw.githubusercontent.com/MilkorCoke/model-usage-zh/main/install.sh | bash
```

### 手动安装（Release 压缩包）
1. 前往 [Releases](https://github.com/MilkorCoke/model-usage-zh/releases) 下载最新版 `model-usage-zh-v3.0.0.zip`。
2. 解压至全局插件目录：`~/.gemini/config/plugins/model-usage-zh`。
3. 重启 Antigravity 即可自动生效。

---

## 配置与维护

- 打开 Antigravity 左侧 **自定义 → 插件 → Antigravity 全界面汉化** 即可管理：
  - **启用全界面汉化（总开关）**：开启全界面汉化；关闭后无损还原原生英文。
  - **汉化推理等级词条**：独立控制 `High / Medium / Low / Auto` 是否译为 `高 / 中 / 低 / 自动`。
  - **第三方汉化冲突策略**：默认「智能让路（推荐）」，也可按需切换。
  - **词典与抓词 / 体检与修复 / 更新与回滚**：支持自定义词条覆盖、远程词典热更新与快照回滚。

### 开发者：新版差异抽词
```bash
node scripts/extract-ui-strings.cjs
```

---

## 许可协议

[MIT License](./LICENSE)
