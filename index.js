import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Host half of dsh-plugin-picker.
 *
 * Data model (v2):
 *   unit    a tool provider: an MCP server, or a tool-name prefix (`ops`, `read`)
 *   preset  a named set of units to HIDE, saved once and reused per session
 *   whitelist  units that stay visible in every preset (host-level plugins)
 *
 * Endpoints:
 *   GET  /dsh-plugin-picker/bundles
 *   GET  /dsh-plugin-picker/presets      agent presets declared in this profile
 *   GET  /dsh-plugin-picker/tools        units discovered so far
 *   GET  /dsh-plugin-picker/config       units, whitelist, tool presets
 *   POST /dsh-plugin-picker/config
 *   GET  /dsh-plugin-picker/profile?sessionId=…
 *   POST /dsh-plugin-picker/profile      { sessionId, presetId | remove }
 */

const BASE = '/dsh-plugin-picker';
const MAX_BODY_BYTES = 256 * 1024;

const UNIT_LABELS = {
  'mcp__snowluma': 'QQ 桥接（SnowLuma）',
  'mcp__snowluma-host': 'QQ 宿主（SnowLuma Host）',
  'mcp__web-search-safe': '安全搜索（web-search-safe）',
  ops: 'OPS 本地工具',
  cordis: 'Cordis 插件运行时',
  schedule: '定时任务',
  job: '后台任务',
  team: 'Agent 团队',
  subagent: '子 Agent',
  agent: 'Agent 控制',
  goal: '目标',
  todo: '待办',
  web: '网页读取',
  skill: '技能',
  plan: '计划模式',
  present: '交付文件',
  image: '图片读取',
  workspace: '工作区',
  plugins: '插件管理',
  ask: '提问工具',
  '(core)': 'DSH 核心工具',
};

/** Exact tool names that map onto a family unit. */
const UNIT_BY_NAME = {
  list_agents: 'agent',
  send_message: 'agent',
  wait_agent: 'agent',
  interrupt_agent: 'agent',
  list_subagent_models: 'agent',
  subagent: 'subagent',
  subagent_fork: 'subagent',
  create_goal: 'goal',
  get_goal: 'goal',
  update_goal: 'goal',
  todo_write: 'todo',
  ask_user_question: 'ask',
  present: 'present',
  read_image: 'image',
  plugin_manager: 'plugins',
  working_directory: 'workspace',
  load_workspace_dependencies: 'workspace',
  exit_plan_mode: 'plan',
};

/**
 * Tools that back a native surface. Hiding one is allowed, but the picker warns
 * that the matching native control (workspace / mode preset / model selector)
 * may stop working — the user asked to see that coupling before ticking them.
 */
const HAZARDS = {
  working_directory: '工作区选择',
  load_workspace_dependencies: '工作区选择',
  exit_plan_mode: '模式预设（计划模式）',
  list_subagent_models: '模型选择',
  plugin_manager: '插件管理页',
  list_agents: 'Agent 列表',
  send_message: 'Agent 协作',
  wait_agent: 'Agent 协作',
  interrupt_agent: 'Agent 协作',
};

function hazardsOf(name) {
  return HAZARDS[name] || null;
}

/**
 * Extra (non-DSH) plugins and the tools they contribute. The picker's unit of
 * choice is the PLUGIN, not the tool: tick MC rendering for a drawing session,
 * leave the QQ bridge off. Anything not matched here is DSH's own toolset and is
 * never hidden.
 */
const PLUGIN_RULES = [
  {
    id: 'dsh-blender-mc',
    label: 'MC 渲染（Blender：封面 / 动画 / 地图）',
    test: (name) =>
      name.startsWith('subagent_mc_') ||
      /^mc_(ai_char|anim|camera_path|check|doctor|extract_models|film|map_import|mobs|scan|search|setup|shoot)$/.test(name),
  },
  {
    id: 'minecraft-dev',
    label: 'MC 开发（脚手架 / Gradle / 分工引擎）',
    test: (name) => /^mc_(arbitrate|codex|content|gradle|plan|scaffold|shard|skeleton|verify)$/.test(name),
  },
  {
    id: '@local/dsh-blockbench-agent',
    label: 'Blockbench 建模（YSM 皮肤 / 模型）',
    test: (name) => name.startsWith('bb_'),
  },
  {
    id: 'surfcore',
    label: 'Surfcore（QQ 桥接 / 宿主 / 联网搜索）',
    test: (name) =>
      name.startsWith('mcp__snowluma__') || name.startsWith('mcp__snowluma-host__') || name.startsWith('mcp__web-search-safe__'),
  },
  {
    id: 'dsh-ops',
    label: 'OPS 本地工具（文件 / Shell / 表格）',
    test: (name) => name.startsWith('ops_'),
  },
];

// Rows for installed plugins that register no tool of their own are added from
// the live plugin inventory (see pluginUnits), so this table stays portable.

/** Tools the harness itself ships; they are never hideable per session. */
const CORE_TOOLS = new Set([
  'read', 'write', 'edit', 'glob', 'grep', 'pwsh', 'read_image',
  'ask_user_question', 'present', 'todo_write', 'skill', 'exit_plan_mode',
  'working_directory', 'load_workspace_dependencies',
  'list_agents', 'send_message', 'wait_agent', 'interrupt_agent', 'list_subagent_models',
  'subagent', 'subagent_fork', 'web_fetch', 'web_search',
  'list_mcp_resources', 'read_mcp_resource', 'list_mcp_resource_templates',
]);
const CORE_PREFIXES = ['schedule_', 'job_', 'team_task_', 'create_goal', 'get_goal', 'update_goal'];

function isCoreTool(name) {
  return CORE_TOOLS.has(name) || CORE_PREFIXES.some((prefix) => name.startsWith(prefix));
}

/** The picker itself is never offered as a per-session plugin. */
const OWN_PLUGIN_ID = (() => {
  try {
    const here = fileURLToPath(new URL('./package.json', import.meta.url));
    return JSON.parse(fs.readFileSync(here, 'utf8')).name || 'dsh-plugin-picker';
  } catch {
    return 'dsh-plugin-picker';
  }
})();

/** Extra plugin that owns this tool, or null when the tool is DSH's own. */
function pluginOf(name) {
  for (const rule of PLUGIN_RULES) if (rule.test(name)) return rule;
  if (name.startsWith('mcp__')) {
    const server = name.split('__')[1] || name;
    return { id: 'mcp-' + server, label: 'MCP：' + server, test: null };
  }
  // Anything else belongs to some plugin that ships its own tool family; group by
  // its leading token so a foreign setup still gets a hideable row.
  if (isCoreTool(name)) return null;
  const prefix = name.split('_')[0] || name;
  return { id: 'plugin-' + prefix, label: '插件：' + prefix, test: null };
}

export const inject = ['webServer'];

function text(value) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    if (typeof value.zh === 'string') return value.zh;
    if (typeof value.en === 'string') return value.en;
    const first = Object.values(value).find((entry) => typeof entry === 'string');
    if (typeof first === 'string') return first;
  }
  return undefined;
}

/** Tool name -> provider unit. */
function unitOf(name) {
  if (name.startsWith('mcp__')) {
    const parts = name.split('__');
    return parts.length >= 2 ? `${parts[0]}__${parts[1]}` : name;
  }
  const exact = UNIT_BY_NAME[name];
  if (exact) return exact;
  const families = [
    ['ops_', 'ops'],
    ['cordis_', 'cordis'],
    ['schedule_', 'schedule'],
    ['job_', 'job'],
    ['team_task_', 'team'],
    ['web_', 'web'],
    ['skill', 'skill'],
  ];
  for (const [prefix, unit] of families) {
    if (name.startsWith(prefix)) return unit;
  }
  return '(core)';
}

function unitLabel(name) {
  return UNIT_LABELS[name] || name;
}

function strings(value) {
  return Array.isArray(value) ? value.filter((entry) => typeof entry === 'string' && entry.length > 0) : [];
}

function normaliseConfig(raw) {
  const config = raw && typeof raw === 'object' ? raw : {};
  const presets = Array.isArray(config.presets)
    ? config.presets
        .filter((preset) => preset && typeof preset === 'object' && typeof preset.id === 'string')
        .map((preset) => ({
          id: preset.id,
          name: typeof preset.name === 'string' && preset.name ? preset.name : preset.id,
          hide: strings(preset.hide),
        }))
    : [];

  // v1 shape: hiddenGroups had no presets. Keep the rule, give it a home.
  const legacyHidden = strings(config.hiddenGroups);
  if (!presets.length && legacyHidden.length) {
    presets.push({ id: 'default', name: '默认精简', hide: legacyHidden });
  }

  const sessions = {};
  if (config.sessions && typeof config.sessions === 'object') {
    for (const id of Object.keys(config.sessions).slice(-200)) {
      const value = config.sessions[id];
      if (typeof value === 'string') sessions[id] = value;
      else if (value === null) sessions[id] = null;
      else if (value && typeof value === 'object') {
        if (Array.isArray(value.hidePlugins)) sessions[id] = { hidePlugins: strings(value.hidePlugins) };
        else if (Array.isArray(value.hideTools)) sessions[id] = { hideTools: strings(value.hideTools) };
        else if (typeof value.presetId === 'string') sessions[id] = value.presetId;
      }
    }
  }

  const defaultPreset =
    typeof config.defaultPreset === 'string' && config.defaultPreset
      ? config.defaultPreset
      : presets.length && legacyHidden.length
        ? presets[0].id
        : null;

  return {
    whitelist: strings(config.whitelist),
    // 'none' = a brand-new session starts with every (non-whitelisted) tool
    // unticked, which is the per-session picker's default.
    defaultMode: config.defaultMode === 'all' ? 'all' : 'none',
    presets,
    defaultPreset,
    exceptionPresets: strings(config.exceptionPresets),
    sessions,
  };
}

function send(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function apply(ctx, config) {
  let live = normaliseConfig(config);
  const storageError = { value: undefined };
  const seen = new Set();
  const dataFile = path.join(os.homedir(), '.dsh', 'storages', 'plugin-picker', 'rule.json');
  const ERROR_FILE = path.join(os.homedir(), '.dsh', 'storages', 'plugin-picker', 'last-error.json');

  function loadRule() {
    try {
      live = normaliseConfig(JSON.parse(fs.readFileSync(dataFile, 'utf8')));
    } catch (error) {
      if (error && error.code !== 'ENOENT') storageError.value = String(error.message ?? error);
    }
  }

  function saveRule(next) {
    fs.mkdirSync(path.dirname(dataFile), { recursive: true });
    fs.writeFileSync(dataFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  }

  const legacy = new WeakSet();
  const ready = Promise.resolve().then(() => {
    loadRule();
    // Sessions that already existed when the picker loaded keep every tool; only
    // sessions opened afterwards inherit the "nothing ticked" default.
    const agents = ctx.get('agents');
    if (agents && typeof agents.list === 'function') {
      try {
        for (const agent of agents.list()) legacy.add(agent);
      } catch {
        /* no live agents yet */
      }
    }
  });

  function globalToolNames() {
    const tools = ctx.get('tools');
    if (!tools || typeof tools.definitions !== 'function') return [];
    try {
      return tools.definitions().map((definition) => String(definition.name));
    } catch {
      return [];
    }
  }

  function agentToolNames(agent) {
    const tools = ctx.get('tools');
    if (!tools || typeof tools.definitions !== 'function' || !agent) return [];
    for (const scope of [agent, agent.ctx]) {
      if (!scope) continue;
      try {
        const list = tools.definitions(scope);
        if (Array.isArray(list) && list.length) {
          return list.map((definition) => String(definition.name));
        }
      } catch {
        /* try the next scope shape */
      }
    }
    return [];
  }

  // Live inventory of installed, non-official bundles (refreshed per request), so
  // the picker mirrors whatever plugins this profile actually has.
  let installedBundles = [];
  async function refreshBundles() {
    const manager = ctx.get('pluginManager');
    if (!manager || typeof manager.listBundles !== 'function') return;
    try {
      const list = await manager.listBundles();
      installedBundles = (Array.isArray(list) ? list : [])
        .filter((bundle) => bundle && (bundle.enabled === true || bundle.installed === true))
        .map((bundle) => ({
          id: String(bundle.name ?? ''),
          label: text(bundle.meta && bundle.meta.title) || String(bundle.name ?? ''),
        }))
        .filter((bundle) => bundle.id && !bundle.id.startsWith('@deepseek-ai/') && bundle.id !== OWN_PLUGIN_ID);
    } catch {
      /* inventory unavailable; tools still produce rows below */
    }
  }

  /** Extra plugins available in this profile, with the tools each one adds. */
  function pluginUnits() {
    const names = new Set([...globalToolNames(), ...seen]);
    const map = new Map();
    for (const bundle of installedBundles) {
      const rule = PLUGIN_RULES.find((entry) => entry.id === bundle.id);
      map.set(bundle.id, { id: bundle.id, label: (rule && rule.label) || bundle.label, tools: [] });
    }
    for (const name of names) {
      const plugin = pluginOf(name);
      if (!plugin || plugin.id === OWN_PLUGIN_ID) continue;
      if (!map.has(plugin.id)) map.set(plugin.id, { id: plugin.id, label: plugin.label, tools: [] });
      map.get(plugin.id).tools.push(name);
    }
    return [...map.values()]
      .map((plugin) => ({
        id: plugin.id,
        label: plugin.label,
        count: plugin.tools.length,
        tools: plugin.tools.sort(),
        whitelisted: live.whitelist.includes(plugin.id),
        affects: [...new Set(plugin.tools.map(hazardsOf).filter(Boolean))],
      }))
      .sort((left, right) => right.count - left.count || left.id.localeCompare(right.id));
  }

  function units() {
    const names = new Set([...globalToolNames(), ...seen]);
    const map = new Map();
    for (const name of names) {
      const unit = unitOf(name);
      if (!map.has(unit)) map.set(unit, []);
      map.get(unit).push(name);
    }
    return [...map.entries()]
      .map(([name, members]) => ({
        name,
        label: unitLabel(name),
        count: members.length,
        tools: members.sort(),
        whitelisted: live.whitelist.includes(name),
        affects: [...new Set(members.map(hazardsOf).filter(Boolean))],
      }))
      .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name));
  }

  async function readBundles() {
    const manager = ctx.get('pluginManager');
    if (!manager || typeof manager.listBundles !== 'function') {
      return { status: 503, body: { ok: false, error: 'pluginManager service is not available in this profile.' } };
    }
    const [rawBundles, rawPlugins] = await Promise.all([
      manager.listBundles().catch((error) => error),
      typeof manager.listPlugins === 'function'
        ? manager.listPlugins().catch((error) => error)
        : Promise.resolve([]),
    ]);
    const bundles = Array.isArray(rawBundles)
      ? rawBundles.map((bundle) => ({
          name: String(bundle?.name ?? ''),
          title: text(bundle?.meta?.title) ?? text(bundle?.description),
          description: text(bundle?.meta?.description) ?? text(bundle?.description),
          version: bundle?.version ?? bundle?.installTarget?.version,
          enabled: bundle?.enabled === true,
          installed: bundle?.installed === true,
          official: bundle?.official === true,
          removable: bundle?.removable === true,
          update: bundle?.update,
          rows: Array.isArray(bundle?.rows)
            ? bundle.rows.map((row) => ({
                rowId: String(row?.rowId ?? ''),
                moduleName: String(row?.moduleName ?? ''),
                title: text(row?.meta?.title),
              }))
            : [],
        }))
      : [];
    const plugins = Array.isArray(rawPlugins)
      ? rawPlugins.map((plugin) => ({
          entryId: String(plugin?.entryId ?? ''),
          moduleName: String(plugin?.moduleName ?? ''),
          enabled: plugin?.enabled === true,
          fiberPhase: plugin?.fiberPhase ?? null,
        }))
      : [];
    return {
      status: 200,
      body: {
        ok: true,
        totals: {
          bundles: bundles.length,
          enabledBundles: bundles.filter((bundle) => bundle.enabled).length,
          installedBundles: bundles.filter((bundle) => bundle.installed).length,
          mountedRows: bundles
            .filter((bundle) => bundle.enabled)
            .reduce((total, bundle) => total + bundle.rows.length, 0),
          livePlugins: plugins.length,
        },
        bundles: bundles.sort((left, right) => {
          if (left.enabled !== right.enabled) return left.enabled ? -1 : 1;
          return left.name.localeCompare(right.name);
        }),
        plugins,
      },
    };
  }

  async function readPresets() {
    const presets = ctx.get('agentPresets');
    if (!presets || typeof presets.list !== 'function') {
      return { status: 503, body: { ok: false, error: 'agentPresets service is not available in this profile.' } };
    }
    const list = await presets.list();
    return {
      status: 200,
      body: {
        ok: true,
        presets: (Array.isArray(list) ? list : []).map((preset) => ({
          id: String(preset?.id ?? ''),
          name: preset?.name,
          description: preset?.description,
          broken: preset?.broken,
        })),
      },
    };
  }

  function readTools() {
    const list = units();
    return {
      status: 200,
      body: {
        ok: true,
        total: list.reduce((sum, unit) => sum + unit.count, 0),
        units: list,
        plugins: pluginUnits(),
      },
    };
  }

  function readConfig() {
    return {
      status: 200,
      body: {
        ok: true,
        config: live,
        units: units(),
        persisted: fs.existsSync(dataFile),
        storageError: storageError.value,
      },
    };
  }

  async function writeConfig(rawBody) {
    let parsed;
    try {
      parsed = JSON.parse(rawBody || '{}');
    } catch {
      return { status: 400, body: { ok: false, error: 'Body must be JSON.' } };
    }
    const next = normaliseConfig({ ...parsed, sessions: live.sessions });
    try {
      saveRule(next);
    } catch (error) {
      live = next;
      return { status: 200, body: { ok: true, persisted: false, storageError: String(error?.message ?? error) } };
    }
    live = next;
    return { status: 200, body: { ok: true, persisted: true, config: live } };
  }

  function readProfile(sessionId) {
    const stored = sessionId && Object.prototype.hasOwnProperty.call(live.sessions, sessionId)
      ? live.sessions[sessionId]
      : undefined;
    const rule = stored && typeof stored === 'object' ? stored : undefined;
    return {
      status: 200,
      body: {
        ok: true,
        sessionId: sessionId ?? null,
        presetId: rule ? (typeof rule.presetId === 'string' ? rule.presetId : null) : stored === undefined ? null : stored,
        hidePlugins:
          rule && Array.isArray(rule.hidePlugins)
            ? rule.hidePlugins
            : stored === undefined && live.defaultMode === 'none'
              ? pluginUnits()
                  .filter((plugin) => !plugin.whitelisted)
                  .map((plugin) => plugin.id)
              : null,
        hideTools: rule && Array.isArray(rule.hideTools) ? rule.hideTools : null,
        defaultMode: live.defaultMode,
        usesDefault: stored === undefined,
        defaultPreset: live.defaultPreset,
        restartRequired: restartRequired.has(sessionId || ''),
        restartHiddenTools: restartRequired.get(sessionId || '') || 0,
      },
    };
  }

  async function writeProfile(rawBody) {
    let parsed;
    try {
      parsed = JSON.parse(rawBody || '{}');
    } catch {
      return { status: 400, body: { ok: false, error: 'Body must be JSON.' } };
    }
    const sessionId = typeof parsed.sessionId === 'string' ? parsed.sessionId : '';
    if (!sessionId) return { status: 400, body: { ok: false, error: 'sessionId is required.' } };
    const sessions = { ...live.sessions };
    if (parsed.remove === true) delete sessions[sessionId];
    else if (Array.isArray(parsed.hidePlugins)) sessions[sessionId] = { hidePlugins: strings(parsed.hidePlugins) };
    else if (Array.isArray(parsed.hideTools)) sessions[sessionId] = { hideTools: strings(parsed.hideTools) };
    else sessions[sessionId] = typeof parsed.presetId === 'string' ? parsed.presetId : null;
    const next = { ...live, sessions };
    try {
      saveRule(next);
    } catch (error) {
      live = next;
      return { status: 200, body: { ok: true, persisted: false, storageError: String(error?.message ?? error) } };
    }
    live = next;
    return { status: 200, body: { ok: true, persisted: true } };
  }

  /**
   * The per-session rule for this Agent. The host may key a session by the Agent
   * id, by the session id, or with a "session-" prefix; accept every shape so a
   * binding made in the UI never silently misses.
   */
  function sessionRule(agent) {
    if (!agent) return undefined;
    const ids = [agent.id, agent.sessionId, agent.session && agent.session.id].filter(
      (value) => typeof value === 'string' && value.length > 0,
    );
    for (const id of ids) {
      if (Object.prototype.hasOwnProperty.call(live.sessions, id)) return { key: id, rule: live.sessions[id] };
      const bare = id.startsWith('session-') ? id.slice('session-'.length) : `session-${id}`;
      if (Object.prototype.hasOwnProperty.call(live.sessions, bare)) return { key: bare, rule: live.sessions[bare] };
    }
    // Picked before the session existed: the new-session row writes here, and
    // every later unbound session inherits the last choice.
    if (Object.prototype.hasOwnProperty.call(live.sessions, '__next__')) {
      return { key: '__next__', rule: live.sessions['__next__'] };
    }
    return undefined;
  }

  /** Units this Agent hides: its preset's list minus the whitelist. */
  function hiddenUnitsFor(agent) {
    const stored = sessionRule(agent);
    const rule = stored && stored.rule;
    const presetId = rule === undefined || rule === null ? live.defaultPreset : rule;
    if (!presetId || typeof presetId !== 'string') return [];
    const preset = live.presets.find((entry) => entry.id === presetId);
    if (!preset) return [];
    return preset.hide.filter((unit) => !live.whitelist.includes(unit));
  }

  function presetOf(agent) {
    const presets = ctx.get('agentPresets');
    if (!presets || !agent || !agent.ctx || typeof presets.composedPreset !== 'function') return undefined;
    try {
      return presets.composedPreset(agent.ctx) || undefined;
    } catch {
      return undefined;
    }
  }

  // agent -> { signature, dispose }: the restriction currently installed on that
  // scope, plus the exact disposer the registry handed back for it.
  const applied = new WeakMap();
  // session id -> number of tools that still need a new Agent to come back.
  const restartRequired = new Map();

  function scopeRegistry(agent) {
    const registry = agent && agent.ctx && agent.ctx.tools;
    return registry && typeof registry.restrict === 'function' ? registry : undefined;
  }

  /** Tool names this Agent should hide right now. */
  function desiredDeny(agent) {
    const stored = sessionRule(agent);
    const rule = stored && stored.rule;
    // Always answer from a stable universe. Reading back only the *visible*
    // tools would drop the hidden ones from the candidate set, flip the deny
    // list to empty on the next step, and make tools reappear — the harness
    // then reports an availability change mid-run.
    const source = [...new Set([...globalToolNames(), ...agentToolNames(agent), ...seen])].sort();
    // DSH's own tools always stay: only extra plugins are optional per session.
    const extra = (name) => {
      const plugin = pluginOf(name);
      if (!plugin) return null;
      if (live.whitelist.includes(plugin.id) || live.whitelist.includes(unitOf(name))) return null;
      return plugin;
    };

    // Per-session plugin selection from the new-session row.
    if (rule && typeof rule === 'object' && Array.isArray(rule.hidePlugins)) {
      const hidden = new Set(rule.hidePlugins);
      if (!hidden.size) return [];
      return source
        .filter((name) => {
          const plugin = extra(name);
          return plugin && hidden.has(plugin.id);
        })
        .sort();
    }

    // Sessions that stored explicit tool names: only extra-plugin tools count,
    // so an older rule can never take read/write away from a live session.
    if (rule && typeof rule === 'object' && Array.isArray(rule.hideTools)) {
      const hidden = new Set(rule.hideTools);
      if (!hidden.size) return [];
      return source.filter((name) => hidden.has(name) && extra(name) !== null).sort();
    }

    // Default: nothing ticked — every extra plugin off, DSH itself untouched.
    if (stored === undefined && live.defaultMode === 'none' && !legacy.has(agent)) {
      const exempt = presetOf(agent);
      const exemptId = typeof exempt === 'string' ? exempt : exempt && exempt.id;
      if (!exemptId || !live.exceptionPresets.includes(exemptId)) {
        return source.filter((name) => extra(name) !== null).sort();
      }
    }

    const preset = presetOf(agent);
    const presetId = typeof preset === 'string' ? preset : preset && preset.id;
    if (!presetId || live.exceptionPresets.includes(presetId)) return [];
    const hide = new Set(hiddenUnitsFor(agent));
    if (!hide.size) return [];
    return source.filter((name) => hide.has(unitOf(name))).sort();
  }

  /**
   * Install the deny list this Agent should have right now.
   *
   * tools.restrict() returns the exact disposer that lifts the restriction, so
   * switching presets and unbinding both take effect in the running session.
   */
  function applyRule(agent) {
    if (!agent || !agent.ctx) return;
    const names = agentToolNames(agent);
    if (names.length) for (const name of names) seen.add(name);
    const registry = scopeRegistry(agent);
    if (!registry) return;
    const sessionId = String(agent.id ?? '');
    const deny = desiredDeny(agent);
    const signature = deny.join('\n');
    const current = applied.get(agent);
    if (current && current.signature === signature && !current.failed) return;

    const previousDeny = current && current.signature ? current.signature.split('\n') : [];
    if (current && typeof current.dispose === 'function') {
      try {
        current.dispose();
      } catch {
        /* the restriction was already lifted */
      }
    }
    applied.set(agent, { signature, dispose: null });

    if (!deny.length) {
      // Nothing to hide. Read the scope back: if the lifted names are still
      // missing, only a new Agent can restore them.
      const remaining = agentToolNames(agent);
      const missing = previousDeny.filter((name) => name && !remaining.includes(name));
      if (missing.length) restartRequired.set(sessionId, missing.length);
      else restartRequired.delete(sessionId);
      return;
    }

    try {
      applied.set(agent, { signature, dispose: registry.restrict({ deny }) });
      restartRequired.delete(sessionId);
    } catch (error) {
      // Keep the failed signature installed so this is retried on the next
      // step, and leave a breadcrumb: a silent failure looks exactly like
      // "the plugin did nothing".
      applied.set(agent, { signature, dispose: null, failed: true });
      try {
        fs.mkdirSync(path.dirname(ERROR_FILE), { recursive: true });
        fs.writeFileSync(
          ERROR_FILE,
          JSON.stringify({
            at: new Date().toISOString(),
            sessionId,
            denyCount: deny.length,
            sample: deny.slice(0, 8),
            error: String(error?.message ?? error),
          }, null, 2),
        );
      } catch {
        /* diagnostics are best effort */
      }
    }
  }

  ctx.on('agent/created', async ({ agent }) => {
    await ready;
    applyRule(agent);
  });

  // A blank Session may own its Agent before the new-session preset is picked,
  // so the first step is the reliable moment to bind the choice.
  ctx.on('agent/pre-step', async (payload, next) => {
    await ready;
    applyRule(payload.agent);
    return next();
  });

  async function handle(request, response) {
    const url = new URL(request.url, 'http://localhost');
    const method = request.method || 'GET';
    if (method !== 'GET' && method !== 'POST') {
      send(response, 405, { ok: false, error: 'Only GET and POST are supported.' });
      return;
    }
    try {
      await refreshBundles();
      let result;
      // Catch up on tool names any running Agent already exposes.
      for (const agent of (ctx.get('agents') && typeof ctx.get('agents').list === 'function' ? ctx.get('agents').list() : [])) {
        for (const name of agentToolNames(agent)) seen.add(name);
      }
      if (url.pathname === `${BASE}/bundles`) result = await readBundles();
      else if (url.pathname === `${BASE}/presets`) result = await readPresets();
      else if (url.pathname === `${BASE}/tools`) result = readTools();
      else if (url.pathname === `${BASE}/profile`) {
        result =
          method === 'POST'
            ? await writeProfile(await readBody(request))
            : readProfile(url.searchParams.get('sessionId') || '');
      } else if (url.pathname === `${BASE}/config`) {
        result = method === 'POST' ? await writeConfig(await readBody(request)) : readConfig();
      } else result = { status: 404, body: { ok: false, error: 'Unknown endpoint.' } };
      send(response, result.status, result.body);
    } catch (error) {
      send(response, 500, { ok: false, error: String(error?.message ?? error) });
    }
  }

  for (const route of [`${BASE}/bundles`, `${BASE}/presets`, `${BASE}/tools`, `${BASE}/config`, `${BASE}/profile`]) {
    ctx.effect(
      () =>
        ctx.webServer.register({
          kind: 'exact',
          path: route,
          handler: (request, response) => handle(request, response),
        }),
      `plugin-picker: ${route}`,
    );
  }
}
