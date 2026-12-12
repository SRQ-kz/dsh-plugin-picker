# dsh-plugin-picker

新会话那一排多一个「插件」按钮：这次对话用哪些**额外插件**，当场勾。没勾的插件，它的工具在这次对话里不出现、调不到，也不进提示词（不花 token）。DSH 自带工具始终可用。

## 怎么用

1. 新会话页面，点「插件：已开 0/N」；
2. 勾这次要用的插件——画画就勾 MC 渲染，聊天就勾 QQ 桥接；
3. 点「完成」。下一次模型请求起生效，不用重启。

默认**全部关闭**：新对话一开始没有额外插件，按场景开。

## 别人的机器上

插件不自带清单：启动后从 DSH 的插件管理器读**当前 profile 装了哪些包**，逐包列一行（官方 `@deepseek-ai/*` 和本插件自己不列）。

- 能对上已知工具族的包（如 `dsh-blender-mc` → `mc_*`、`dsh-ops` → `ops_*`），按包名显示；
- MCP 服务器按 `mcp__<server>__*` 自动拆成一行；
- 认不出的工具按名字前缀归成「插件：<前缀>」一行，仍然可勾；
- 不注册任何工具的包也会列出来，但灰掉不可勾。

所以别人装上就能用，不需要改代码。想给某个插件更精确的归属，在 `PLUGIN_RULES` 加一行 `test(name)` 即可。

## 设置

设置 → 插件组合现在只有一个**常驻白名单**：

- 输入插件 id（`surfcore`、`dsh-ops`）或单个工具名（`read`），点「添加」；
- 输入框带候选，列出当前可选的插件；
- 每条后面的 × 移除。

白名单里的东西任何会话都不隐藏，也不会出现在勾选面板里。

## ⚠ 会影响原生功能的工具

`working_directory` / `load_workspace_dependencies`（工作区选择）、`exit_plan_mode`（模式预设）、`list_subagent_models`（模型选择）、`plugin_manager`（插件管理）、Agent 协作四件套——启用带 ⚠ 的插件时面板会提示。

## 数据

`~/.dsh/storages/plugin-picker/rule.json`

```json
{
  "whitelist": ["dsh-ops"],
  "defaultMode": "none",
  "sessions": { "<会话id>": { "hidePlugins": ["surfcore"] } },
  "exceptionPresets": ["qq-chat", "qq-chat-v2"]
}
```

没开会话时先勾的存进 `__next__`，新会话沿用；插件加载时已存在的会话按老规则全开。

## 发布

- GitHub：`github:SRQ-kz/dsh-plugin-picker#v0.7.0`（DSH 插件管理器直接认 git 规格）；
- 本地 tgz：`npm pack` 产物，`npm install ./dsh-plugin-picker-0.7.0.tgz`；
- npm（可选）：包名 `dsh-plugin-picker`，`npm publish --access public` 后可 `npm install dsh-plugin-picker`。

依赖只需要 `dsh-tools` / `cordis` / `schemastery`，没有额外运行时；数据按用户 home 存，不写工作区。

## 接口

| 方法 | 路径 | 作用 |
|---|---|---|
| GET | `/dsh-plugin-picker/tools` | 插件清单（id、名称、工具数、⚠ 影响） |
| GET | `/dsh-plugin-picker/profile?sessionId=…` | 该会话关掉的插件 |
| POST | `/dsh-plugin-picker/profile` | `{sessionId, hidePlugins}` / `{sessionId, remove:true}` |
| GET/POST | `/dsh-plugin-picker/config` | 白名单 / 默认模式 |
| GET | `/dsh-plugin-picker/bundles` | 插件包清单 |

## 边界

- **工具层面零损耗**：没勾插件的工具不进 schema、不可调用、不占提示词。
- **进程层面不卸载**：DSH 插件是进程级加载，勾选只把工具对这次对话藏起来；要真正不加载，得在插件管理里全局停用并重启。
- 生效在下一步；正在生成的那一步用旧清单。