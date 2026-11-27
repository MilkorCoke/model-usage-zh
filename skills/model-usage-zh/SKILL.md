---
name: model-usage-zh
description: 管理 Antigravity 模型选择器与用量配额弹窗的独立汉化插件：打开控制面板、开关汉化、一键诊断修复、扫描未汉化词条或执行词典与插件更新/回滚。
---

# 模型与用量汉化插件（Model & Usage ZH）

本插件为 Antigravity 模型选择菜单、推理等级、用量配额弹窗及环境切换器提供独立、无损可逆的中文汉化，与 Obsidian Prism 零冲突共存。

## 快捷操作

1. **打开控制面板**：在对话中给出侧栏链接 `[模型与用量汉化面板](sidecar://model-usage-zh/panel/ui.html)`，用户可在面板中直接：
   - 实时开关总汉化与各子模块（模型菜单、推理等级、用量弹窗、底部触发器、环境切换器），关闭即刻无损还原英文；
   - 运行健康体检与一键重注修复；
   - 扫描并捕获未汉化的新英文词条，一键加入自定义词典；
   - 从本地源目录、Git 仓库或远程词典 JSON URL 检查并应用更新，支持自动备份与一键回滚。
2. **在插件页开关整个插件**：提供 `[模型与用量汉化 · Model & Usage ZH](customization://model-usage-zh)` 链接，关闭插件时侧栏守护进程会自动还原宿主页面原始英文文本。
3. **本地管理接口**：运行时服务地址记录在 `~/.gemini/config/plugins/model-usage-zh/runtime_server.json`，支持通过 HTTP API 查询状态、切换开关、触发修复与更新。
