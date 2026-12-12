import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'picker-plugin-'));
process.env.USERPROFILE = home;
process.env.HOME = home;
const ruleDir = path.join(home, '.dsh', 'storages', 'plugin-picker');
fs.mkdirSync(ruleDir, { recursive: true });
const ruleFile = path.join(ruleDir, 'rule.json');

const { apply } = await import('../index.js');

// Two extra-plugin tools (MC, QQ) plus two DSH-owned tools that must never go away.
const ALL = ['read', 'ops_bash', 'bb_scene', 'mc_shoot', 'subagent_mc_content', 'mcp__snowluma__qq_status'];

function boot(rule) {
  fs.writeFileSync(ruleFile, JSON.stringify(rule));
  const routes = {};
  const handlers = {};
  const ctx = {
    on: (event, fn) => { handlers[event] = fn; },
    effect: (fn) => { try { fn(); } catch {} },
    webServer: { register: (entry) => { routes[entry.path] = entry.handler; return () => {}; } },
    get: (name) => {
      if (name === 'tools') return { definitions: () => ALL.map((name) => ({ name })) };
      if (name === 'agentPresets') return { composedPreset: () => 'standard' };
      if (name === 'agents') return { list: () => [] };
      return undefined;
    },
  };
  apply(ctx, {});
  return { handlers, routes };
}

async function denyFor(rule) {
  const booted = boot(rule);
  await new Promise((resolve) => setTimeout(resolve, 30));
  const calls = [];
  const layers = [];
  const registry = {
    definitions: () => ALL.filter((n) => !layers.flat().includes(n)).map((name) => ({ name })),
    restrict({ deny }) { calls.push([...deny]); layers.push(new Set(deny)); return () => {}; },
  };
  const agent = { id: 's1', ctx: { tools: registry } };
  await booted.handlers['agent/pre-step']({ agent }, async () => {});
  return calls.flat();
}

const results = {};
results.oldToolRule = await denyFor({
  whitelist: [], presets: [], defaultPreset: null, exceptionPresets: [], defaultMode: 'all',
  sessions: { s1: { hideTools: ['read', 'bb_scene'] } },
});
results.pluginRule = await denyFor({
  whitelist: [], presets: [], defaultPreset: null, exceptionPresets: [], defaultMode: 'all',
  sessions: { s1: { hidePlugins: ['dsh-blender-mc'] } },
});
results.defaultNone = await denyFor({
  whitelist: [], presets: [], defaultPreset: null, exceptionPresets: [], defaultMode: 'none',
  sessions: {},
});
results.nextSlot = await denyFor({
  whitelist: [], presets: [], defaultPreset: null, exceptionPresets: [], defaultMode: 'none',
  sessions: { __next__: { hidePlugins: ['surfcore'] } },
});
results.whitelisted = await denyFor({
  whitelist: ['dsh-blender-mc'], presets: [], defaultPreset: null, exceptionPresets: [], defaultMode: 'none',
  sessions: {},
});

console.log(JSON.stringify(results, null, 2));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ok =
  eq(results.oldToolRule, ['bb_scene']) &&
  eq(results.pluginRule, ['mc_shoot', 'subagent_mc_content']) &&
  eq(results.defaultNone, ['bb_scene', 'mc_shoot', 'mcp__snowluma__qq_status', 'ops_bash', 'subagent_mc_content']) &&
  eq(results.nextSlot, ['mcp__snowluma__qq_status']) &&
  eq(results.whitelisted, ['bb_scene', 'mcp__snowluma__qq_status', 'ops_bash']);
console.log(ok ? 'ALL OK' : 'FAILED');
process.exit(ok ? 0 : 1);
