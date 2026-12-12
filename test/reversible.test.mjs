import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'picker-test-'));
process.env.USERPROFILE = home;
process.env.HOME = home;

const ruleDir = path.join(home, '.dsh', 'storages', 'plugin-picker');
fs.mkdirSync(ruleDir, { recursive: true });
const ruleFile = path.join(ruleDir, 'rule.json');
const baseRule = () => ({
  presets: [{ id: 'draw', name: 'Draw', hide: ['mcp__snowluma'] }],
  whitelist: [], defaultPreset: null, exceptionPresets: [], sessions: { s1: 'draw' },
});
fs.writeFileSync(ruleFile, JSON.stringify(baseRule()));

const { apply } = await import('../index.js');

const ALL = ['mcp__snowluma__qq_status', 'mcp__snowluma__qq_send_message', 'ops_bash', 'read'];

async function scenario(mode) {
  fs.writeFileSync(ruleFile, JSON.stringify(baseRule()));

  const calls = [];
  const layers = [];
  const agent = { id: 's1', ctx: {} };
  const registry = {
    definitions() {
      const denied = new Set(layers.flatMap((layer) => [...layer]));
      return ALL.filter((n) => !denied.has(n)).map((name) => ({ name }));
    },
    restrict({ deny }) {
      calls.push([...deny]);
      const layer = new Set(deny);
      layers.push(layer);
      return () => {
        if (mode === 'broken') return;
        const index = layers.indexOf(layer);
        if (index >= 0) layers.splice(index, 1);
      };
    },
  };
  agent.ctx.tools = registry;

  const routes = {};
  const handlers = {};
  const ctx = {
    on: (event, fn) => { handlers[event] = fn; },
    effect: (fn) => { try { fn(); } catch {} },
    webServer: { register: (entry) => { routes[entry.path] = entry.handler; return () => {}; } },
    get: (name) => {
      if (name === 'tools') return registry;
      if (name === 'agentPresets') return { composedPreset: () => 'chat' };
      if (name === 'agents') return { list: () => [agent] };
      return undefined;
    },
  };

  function call(pathname, method, payload) {
    return new Promise((resolve) => {
      const body = payload === undefined ? '' : JSON.stringify(payload);
      const listeners = { data: [], end: [], error: [] };
      const req = {
        method, url: pathname,
        on(event, fn) {
          (listeners[event] ||= []).push(fn);
          if (event === 'end') {
            setTimeout(() => {
              for (const f of listeners.data) f(Buffer.from(body));
              for (const f of listeners.end) f();
            }, 0);
          }
          return req;
        },
        destroy() {},
      };
      const res = { writeHead(code) { this.code = code; }, end(text) { resolve({ code: this.code, body: JSON.parse(text) }); } };
      routes[pathname.split('?')[0]](req, res);
    });
  }

  apply(ctx, {});
  await handlers['agent/created']({ agent });
  const hidden = registry.definitions(agent.ctx).map((d) => d.name);

  await call('/dsh-plugin-picker/profile', 'POST', { sessionId: 's1', remove: true });
  await handlers['agent/pre-step']({ agent }, async () => {});
  const restored = registry.definitions(agent.ctx).map((d) => d.name);
  const profile = await call('/dsh-plugin-picker/profile?sessionId=s1', 'GET');

  return {
    mode,
    hidden,
    restrictCalls: calls,
    restored,
    restartRequired: profile.body.restartRequired,
    restartHiddenTools: profile.body.restartHiddenTools,
  };
}

console.log(JSON.stringify({
  live: await scenario('live'),
  broken: await scenario('broken'),
}, null, 2));
