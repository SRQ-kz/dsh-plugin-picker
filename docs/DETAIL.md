# 插件组合 v0.6：按会话启用插件

## 一句话

新会话那一排点「插件」，勾这次对话要用的额外插件；没勾的工具不出现、调不到、不进提示词。DSH 自带工具始终在。

## 数据模型

| 概念 | 说明 |
|---|---|
| 会话插件清单 | `sessions[<id>].hidePlugins`，这个会话关掉的插件 id |
| 默认模式 | `none`：新会话全关；`all`：全开。插件加载时已存在的会话不受影响 |
| 预选槽 | 会话还没 id 时写 `__next__`，新会话沿用 |
| 白名单 | 插件 id 或工具单元名；命中的永不被隐藏 |

## 插件识别

`PLUGIN_RULES` 把工具名映射到插件：`bb_/mc_/subagent_mc_` → `dsh-blender-mc`，`mcp__<server>__*` → `mcp-<server>`，其余是 DSH 自带。新增第三方插件时补一条规则即可。

## 生效

勾选 POST `/profile` → 下一次 `agent/pre-step` 用 `tools.restrict({deny})` 装 deny 列表 → 工具的 schema、查找、执行同时消失。取消勾选先调 disposer 再按新清单重装。

## ⚠ 原生控件联动

`HAZARDS`：`working_directory`/`load_workspace_dependencies`（工作区选择）、`exit_plan_mode`（模式预设）、`list_subagent_models`（模型选择）、`plugin_manager`（插件管理）、Agent 协作四件套。启用带 ⚠ 的插件时面板会提示。

## 限制

- 藏的是工具，不是插件进程：插件仍在加载、仍占内存。
- 生效在下一步；正在生成的那一步用旧清单。
