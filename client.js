/**
 * Client half of dsh-plugin-picker.
 *
 *  - Settings → 插件组合: manage tool PRESETS (named sets of hidden units),
 *    per-unit visibility, and a whitelist for host-level plugins.
 *  - New-session row: a 「工具」 chip that applies one preset to that session.
 */
window.__ModuleLoader__.load({
  id: 'dsh-plugin-picker',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useState } = React;

    const API = '/dsh-plugin-picker';
    const NS = 'plugin-picker';
    const P = 'dspk';

    const COPY = {
      zh: {
        nav: '插件组合',
        title: '插件组合',
        intro: '按插件决定每个会话能看见哪些工具，把常用的几组存成预设，一次套用。',
        loading: '正在读取…',
        failed: '读取失败',
        statsTools: '工具',
        statsUnits: '插件单位',
        statsPresets: '预设',
        presetTitle: '预设',
        presetIntro: '一个预设 = 这组会话要隐藏哪些插件。新建一个，勾掉不要的，就像给“绘画”单独配一套。',
        newPreset: '新建预设',
        rename: '预设名称',
        remove: '删除',
        cannotRemoveLast: '至少要留一个预设',
        unitTitle: '插件单位',
        unitIntro: '「可见」控制当前预设；「常驻」表示它是挂在 DSH 上的基础设施，任何预设都不隐藏它。',
        colVisible: '可见',
        colAlways: '常驻',
        colTools: '工具数',
        defaultTitle: '新会话默认用哪个预设',
        defaultFollow: '不隐藏（全部工具）',
        exceptionsTitle: '豁免的 Agent 预设',
        exceptionsIntro: '这些 Agent 预设开的会话永远看得见全部工具（例如 QQ 聊天）。',
        save: '保存',
        saving: '保存中…',
        saved: '已保存',
        savedMemory: '已保存（仅本次运行）',
        unsaved: '有未保存的改动',
        refresh: '刷新',
        bundlesTitle: '插件包清单（只读）',
        bundlesIntro: '每个插件包在加载器里声明了多少行。行数不是 token 成本，工具才是。',
        orphanTitle: '不属于任何插件包的行',
        orphanIntro: '直接写在 profile 补丁里的行，没有对应插件包。',
        chipTitle: '插件',
        chipFollow: '跟随默认',
        chipAll: '全部插件',
        chipNoSession: '先开一个会话才能绑定',
        chipFailed: '保存失败',
        chipRestart: '已保存 · 下一步生效',
        chipPending: '有 {n} 个工具要重开会话才回来',
        chipSelected: '已开 {n}/{m} 个插件',
        chipPickTitle: '本次会话启用哪些插件',
        chipFilter: '搜索插件…',
        chipSelectAll: '全部启用',
        chipClearAll: '全部关闭',
        chipDone: '完成',
        chipSaved: '已保存 · 下一步生效',
        chipHint: 'DSH 自带的工具始终可用；勾上的插件才会把它的工具带进这次会话。',
        chipNone: '未选',
        chipNoPlugins: '这个 profile 里没有可选的额外插件。',
        chipNoTools: '无工具',
        whitelistTitle: '常驻白名单',
        whitelistIntro: '加进来的插件或工具，任何会话都不会被隐藏，也不会出现在新会话的勾选面板里。',
        whitelistListTitle: '当前白名单',
        whitelistEmpty: '还没有条目。',
        whitelistAdd: '添加',
        whitelistPlaceholder: '插件名或工具名，如 surfcore、read',
        whitelistHint: '按插件名（如 surfcore、dsh-ops）或单个工具名添加；输入时下面有候选。',
        chipHazard: '可能影响：',
      },
      en: {
        nav: 'Plugin set',
        title: 'Plugin set',
        intro: 'Decide per plugin which tools a session can see, save the common ones as presets, apply with one pick.',
        loading: 'Loading…',
        failed: 'Failed',
        statsTools: 'Tools',
        statsUnits: 'Units',
        statsPresets: 'Presets',
        presetTitle: 'Presets',
        presetIntro: 'A preset names the plugins a session hides. Make one, untick what you do not need.',
        newPreset: 'New preset',
        rename: 'Preset name',
        remove: 'Delete',
        cannotRemoveLast: 'Keep at least one preset',
        unitTitle: 'Plugin units',
        unitIntro: 'Visible applies to the selected preset; Always marks a host-level plugin that no preset hides.',
        colVisible: 'Visible',
        colAlways: 'Always',
        colTools: 'Tools',
        defaultTitle: 'Default preset for new sessions',
        defaultFollow: 'Hide nothing (all tools)',
        exceptionsTitle: 'Exempt agent presets',
        exceptionsIntro: 'Sessions opened with these agent presets always see every tool (for example QQ chat).',
        save: 'Save',
        saving: 'Saving…',
        saved: 'Saved',
        savedMemory: 'Saved (this run only)',
        unsaved: 'Unsaved changes',
        refresh: 'Refresh',
        bundlesTitle: 'Bundle inventory (read-only)',
        bundlesIntro: 'Loader rows each bundle declares. Rows are not the token cost; tools are.',
        orphanTitle: 'Rows outside any bundle',
        orphanIntro: 'Rows written directly in the profile patch, with no owning bundle.',
        chipTitle: 'Plugins',
        chipFollow: 'Follow default',
        chipAll: 'All plugins',
        chipNoSession: 'Start a session first',
        chipFailed: 'Save failed',
        chipRestart: 'Saved · applies on the next step',
        chipPending: '{n} tool(s) need a new session to come back',
        chipSelected: '{n}/{m} plugins on',
        chipPickTitle: 'Plugins for this session',
        chipFilter: 'Filter plugins…',
        chipSelectAll: 'Enable all',
        chipClearAll: 'Disable all',
        chipDone: 'Done',
        chipSaved: 'Saved · applies on the next step',
        chipHint: "DSH's own tools always stay available; a ticked plugin brings its tools into this session.",
        chipNone: 'none',
        chipNoPlugins: 'No extra plugins in this profile.',
        chipNoTools: 'no tools',
        whitelistTitle: 'Always-on whitelist',
        whitelistIntro: 'Anything listed here is never hidden in any session, and never shown in the new-session picker.',
        whitelistListTitle: 'Current whitelist',
        whitelistEmpty: 'No entries yet.',
        whitelistAdd: 'Add',
        whitelistPlaceholder: 'Plugin or tool name, e.g. surfcore, read',
        whitelistHint: 'Add a plugin id (surfcore, dsh-ops) or a single tool name; suggestions appear as you type.',
        chipHazard: 'May affect: ',
      },
    };

    function pickLanguage(ctx) {
      try {
        const locale = ctx.get('locale');
        const snapshot = locale && typeof locale.getLocale === 'function' ? locale.getLocale() : null;
        const id = String((snapshot && (snapshot.id || snapshot.locale || snapshot.language)) || '');
        if (id) return id.toLowerCase().startsWith('zh') ? 'zh' : 'en';
      } catch {
        /* fall through */
      }
      try {
        return /^zh/i.test(String(navigator.language || '')) ? 'zh' : 'en';
      } catch {
        return 'zh';
      }
    }

    const CSS = `
.${P}-root { display: flex; flex-direction: column; gap: 16px; color: var(--dsw-alias-label-primary); }
.${P}-title { font-size: 16px; font-weight: 600; margin: 0; }
.${P}-intro { margin: 0; font-size: 13px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }
.${P}-block { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1); padding: 12px; display: flex; flex-direction: column; gap: 9px; }
.${P}-blocktitle { font-size: 13px; font-weight: 600; margin: 0; }
.${P}-sub { margin: 0; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.${P}-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.${P}-stat { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1); padding: 8px 10px; display: flex; flex-direction: column; }
.${P}-statv { font-size: 17px; font-weight: 600; }
.${P}-statl { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.${P}-chips { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.${P}-pchip { font-size: 12px; padding: 5px 10px; border-radius: 999px; cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary); }
.${P}-pchip-on { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.${P}-pchip-add { border-style: dashed; }
.${P}-pchip-x { border: 0; background: transparent; cursor: pointer; color: inherit; margin-left: 6px; font-size: 13px; }
.${P}-row { display: grid; grid-template-columns: 52px 52px 1fr 56px; align-items: center;
  gap: 8px; padding: 6px 8px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1); font-size: 12px; }
.${P}-rowhead { font-size: 11px; color: var(--dsw-alias-label-secondary); padding: 0 8px; }
.${P}-row input { accent-color: var(--dsw-alias-brand-primary); margin: 0; }
.${P}-unitname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.${P}-unitid { font-size: 11px; color: var(--dsw-alias-label-secondary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.${P}-count { text-align: right; color: var(--dsw-alias-label-secondary); }
.${P}-off { opacity: 0.45; }
.${P}-field { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.${P}-input, .${P}-select { font-size: 12px; padding: 5px 8px; border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary); }
.${P}-foot { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.${P}-btn { font-size: 12px; padding: 6px 12px; border-radius: 7px; cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary); }
.${P}-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-1); }
.${P}-btn:disabled { cursor: default; opacity: 0.55; }
.${P}-primary { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.${P}-status { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.${P}-ok { color: var(--dsw-alias-state-success-primary); }
.${P}-warn { color: var(--dsw-alias-state-warn-primary); }
.${P}-err { color: var(--dsw-alias-state-error-primary); }
.${P}-details summary { cursor: pointer; font-size: 12px; color: var(--dsw-alias-label-secondary); }
`;

    const CHIP_CSS = `
.${P}-chiproot { position: relative; display: inline-flex; align-items: center; gap: 6px; }
.${P}-chipbtn { display: inline-flex; align-items: center; gap: 5px; font-size: 12px;
  padding: 4px 9px; border-radius: 999px; cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary); }
.${P}-chipbtn:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.${P}-chipbtn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.${P}-caret { font-size: 9px; opacity: 0.7; }
.${P}-chipnote { font-size: 11px; color: var(--dsw-alias-state-warn-primary); }
.${P}-menu { position: absolute; top: calc(100% + 6px); right: 0; z-index: 40;
  min-width: 220px; padding: 5px; border-radius: 9px; display: flex; flex-direction: column; gap: 2px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-overlay);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22); }
.${P}-menuitem { display: flex; flex-direction: column; gap: 2px; align-items: flex-start;
  text-align: left; padding: 7px 9px; border-radius: 7px; border: 1px solid transparent;
  background: transparent; cursor: pointer; color: var(--dsw-alias-label-primary); }
.${P}-menuitem:hover { background: var(--dsw-alias-bg-layer-2); }
.${P}-menuitem-on { border-color: var(--dsw-alias-brand-primary); }
.${P}-menuname { font-size: 12px; }
.${P}-menuhint { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.${P}-panel { position: absolute; top: calc(100% + 6px); right: 0; z-index: 40;
  width: 340px; max-width: 92vw; padding: 10px; border-radius: 10px; display: flex; flex-direction: column; gap: 8px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-overlay);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22); }
.${P}-panelhead { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 12px; }
.${P}-panelinput { width: 100%; box-sizing: border-box; }
.${P}-panellist { max-height: 46vh; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
.${P}-unitz { border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); }
.${P}-unitrow { display: flex; align-items: center; gap: 8px; padding: 6px 8px; font-size: 12px; }
.${P}-unitrow input { accent-color: var(--dsw-alias-brand-primary); margin: 0; }
.${P}-unitlabel { flex: 1; text-align: left; background: transparent; border: none; cursor: pointer;
  color: var(--dsw-alias-label-primary); font-size: 12px; padding: 0; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.${P}-toollist { display: flex; flex-direction: column; gap: 2px; padding: 2px 8px 8px 30px; }
.${P}-toolrow { display: flex; align-items: center; gap: 6px; font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--dsw-alias-label-secondary); }
.${P}-toolrow input { accent-color: var(--dsw-alias-brand-primary); margin: 0; }
.${P}-warn { font-size: 11px; color: var(--dsw-alias-state-warn-primary); cursor: help; }
.${P}-panelfoot { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.${P}-panelfoot .${P}-chipnote { margin-left: auto; }
`;

    const EMPTY = { whitelist: [], presets: [], defaultPreset: null, exceptionPresets: [] };

    function clone(value) {
      return JSON.parse(JSON.stringify(value));
    }

    /* ---------------------------------------------------------------- chip */

    function createToolsChip(lang) {
      const copy = COPY[lang] || COPY.zh;
      const API_ROOT = API;
      return function ToolsChip(props) {
        // A brand-new session has no id yet: keep the pick in a shared slot so
        // it applies to whatever session starts next, and later sessions inherit it.
        const sessionId = String((props && props.sessionId) || '__next__');
        const [open, setOpen] = useState(false);
        const [plugins, setPlugins] = useState(null);
        const [hidden, setHidden] = useState(null);
        const [query, setQuery] = useState('');
        const [note, setNote] = useState('');

        const list = (plugins || []).filter((plugin) => !plugin.whitelisted);
        const offCount = hidden ? hidden.size : 0;
        const onCount = Math.max(0, list.length - offCount);
        const label = copy.chipSelected.replace('{n}', String(onCount)).replace('{m}', String(list.length));

        useEffect(() => {
          let alive = true;
          fetch(API_ROOT + '/tools', { headers: { accept: 'application/json' } })
            .then((response) => response.json())
            .then((body) => {
              if (alive && body && body.ok) setPlugins(body.plugins || []);
            })
            .catch(() => undefined);
          return () => {
            alive = false;
          };
        }, []);

        useEffect(() => {
          let alive = true;
          fetch(API_ROOT + '/profile?sessionId=' + encodeURIComponent(sessionId), { headers: { accept: 'application/json' } })
            .then((response) => response.json())
            .then((body) => {
              if (!alive || !body || !body.ok) return;
              setHidden(new Set(body.hidePlugins || []));
              if (body.restartRequired) setNote(copy.chipPending.replace('{n}', String(body.restartHiddenTools || 0)));
            })
            .catch(() => undefined);
          return () => {
            alive = false;
          };
        }, [sessionId]);

        function save(next, memo) {
          setHidden(next);
          fetch(API_ROOT + '/profile', {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ sessionId, hidePlugins: Array.from(next) }),
          })
            .then((response) => response.json())
            .then((payload) => setNote(memo || (payload && payload.ok ? copy.chipSaved : copy.chipFailed)))
            .catch(() => setNote(copy.chipFailed));
        }

        function flip(plugin) {
          const next = new Set(hidden || []);
          const turningOn = next.has(plugin.id);
          if (turningOn) next.delete(plugin.id);
          else next.add(plugin.id);
          const hazard = turningOn && plugin.affects && plugin.affects.length ? copy.chipHazard + plugin.affects.join('、') : '';
          save(next, hazard);
        }

        function enableAll() {
          save(new Set());
        }

        function disableAll() {
          const next = new Set();
          for (const plugin of list) next.add(plugin.id);
          save(next);
        }

        const needle = query.trim().toLowerCase();
        const shown = list.filter(
          (plugin) => !needle || String(plugin.label || '').toLowerCase().indexOf(needle) >= 0 || plugin.id.toLowerCase().indexOf(needle) >= 0,
        );

        return h(
          'div',
          { className: P + '-chiproot' },
          h('style', null, CHIP_CSS),
          h(
            'button',
            {
              type: 'button',
              className: P + '-chipbtn',
              onClick: () => setOpen((value) => !value),
              'aria-expanded': open,
            },
            h('span', null, copy.chipTitle + '：' + label),
            h('span', { className: P + '-caret', 'aria-hidden': true }, '▾'),
          ),
          open
            ? h(
                'div',
                { className: P + '-panel', role: 'dialog', 'aria-label': copy.chipPickTitle },
                h(
                  'div',
                  { className: P + '-panelhead' },
                  h('strong', null, copy.chipPickTitle),
                  h('span', { className: P + '-menuhint' }, onCount + ' / ' + list.length),
                ),
                h('p', { className: P + '-sub', style: { margin: '0' } }, copy.chipHint),
                h('input', {
                  className: P + '-input ' + P + '-panelinput',
                  placeholder: copy.chipFilter,
                  value: query,
                  onChange: (event) => setQuery(event.target.value),
                }),
                h(
                  'div',
                  { className: P + '-panellist' },
                  ...shown.map((plugin) =>
                    h(
                      'label',
                      { key: plugin.id, className: P + '-unitrow' },
                      h('input', {
                        type: 'checkbox',
                        disabled: plugin.count === 0,
                        checked: plugin.count > 0 && !(hidden && hidden.has(plugin.id)),
                        onChange: () => flip(plugin),
                      }),
                      h('span', { className: P + '-unitlabel' }, plugin.label || plugin.id),
                      plugin.affects && plugin.affects.length
                        ? h('span', { className: P + '-warn', title: copy.chipHazard + plugin.affects.join('、') }, '⚠')
                        : null,
                      h('span', { className: P + '-menuhint' }, plugin.count > 0 ? String(plugin.count) : copy.chipNoTools),
                    ),
                  ),
                  shown.length === 0 ? h('p', { className: P + '-sub' }, copy.chipNoPlugins || copy.chipHint) : null,
                ),
                h(
                  'div',
                  { className: P + '-panelfoot' },
                  h('button', { type: 'button', className: P + '-btn', onClick: enableAll }, copy.chipSelectAll),
                  h('button', { type: 'button', className: P + '-btn', onClick: disableAll }, copy.chipClearAll),
                  h('span', { className: P + '-chipnote' }, note || copy.chipSaved),
                  h('button', { type: 'button', className: P + '-btn ' + P + '-primary', onClick: () => setOpen(false) }, copy.chipDone),
                ),
              )
            : null,
        );
      };
    }
    /* ------------------------------------------------------------ settings */

    function createSection(lang) {
      const copy = COPY[lang] || COPY.zh;
      return function Section() {
        const [cfg, setCfg] = useState(null);
        const [plugins, setPlugins] = useState([]);
        const [draft, setDraft] = useState('');
        const [save, setSave] = useState({ status: 'idle', error: '' });

        useEffect(() => {
          fetch(API + '/config', { headers: { accept: 'application/json' } })
            .then((response) => response.json())
            .then((body) => {
              if (!body || !body.ok) {
                setSave({ status: 'error', error: (body && body.error) || copy.failed });
                return;
              }
              setCfg(body.config);
              setPlugins((body.plugins || []).map((plugin) => ({ id: plugin.id, label: plugin.label, count: plugin.count })));
            })
            .catch((error) => setSave({ status: 'error', error: String((error && error.message) || error) }));
        }, []);

        function persist(next) {
          setCfg(next);
          fetch(API + '/config', {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify(next),
          })
            .then((response) => response.json())
            .then((body) => setSave({ status: body && body.ok ? 'saved' : 'error', error: (body && body.error) || '' }))
            .catch((error) => setSave({ status: 'error', error: String((error && error.message) || error) }));
        }

        function add(value) {
          const name = String(value || '').trim();
          if (!cfg || !name || cfg.whitelist.includes(name)) return;
          persist({ ...cfg, whitelist: [...cfg.whitelist, name] });
          setDraft('');
        }

        function remove(name) {
          if (!cfg) return;
          persist({ ...cfg, whitelist: cfg.whitelist.filter((entry) => entry !== name) });
        }

        if (!cfg) {
          return h('div', { className: P + '-root' }, h('style', null, CSS),
            h('h2', { className: P + '-title' }, copy.nav),
            h('p', { className: P + '-sub' }, save.error || copy.loading));
        }

        return h(
          'div',
          { className: P + '-root' },
          h('style', null, CSS),
          h('h2', { className: P + '-title' }, copy.whitelistTitle),
          h('p', { className: P + '-intro' }, copy.whitelistIntro),

          h(
            'div',
            { className: P + '-block' },
            h('p', { className: P + '-blocktitle' }, copy.whitelistListTitle + '（' + cfg.whitelist.length + '）'),
            cfg.whitelist.length === 0
              ? h('p', { className: P + '-sub' }, copy.whitelistEmpty)
              : h(
                  'div',
                  { className: P + '-chips' },
                  ...cfg.whitelist.map((name) =>
                    h(
                      'span',
                      { key: name, className: P + '-pchip' },
                      name,
                      h(
                        'button',
                        { type: 'button', className: P + '-pchip-x', onClick: () => remove(name), title: copy.remove },
                        '×',
                      ),
                    ),
                  ),
                ),

            h(
              'div',
              { className: P + '-field' },
              h('input', {
                className: P + '-input',
                list: P + '-wl-options',
                placeholder: copy.whitelistPlaceholder,
                value: draft,
                onChange: (event) => setDraft(event.target.value),
                onKeyDown: (event) => {
                  if (event.key === 'Enter') add(draft);
                },
              }),
              h('button', { type: 'button', className: P + '-btn ' + P + '-primary', onClick: () => add(draft) }, copy.whitelistAdd),
            ),
            h(
              'datalist',
              { id: P + '-wl-options' },
              ...plugins.filter((plugin) => plugin.count > 0).map((plugin) =>
                h('option', { key: plugin.id, value: plugin.id }, plugin.label + '（' + plugin.count + ' 个工具）'),
              ),
            ),
            h('p', { className: P + '-sub' }, copy.whitelistHint),
            save.status === 'saved' ? h('span', { className: P + '-status ' + P + '-ok' }, copy.saved) : null,
            save.status === 'error' ? h('span', { className: P + '-status ' + P + '-err' }, save.error) : null,
          ),
        );
      };
    }
    function apply(ctx) {
      const Section = createSection(pickLanguage(ctx));
      const ToolsChip = createToolsChip(pickLanguage(ctx));
      ctx.effect(
        () =>
          ctx.slots.inject('settings.section', () =>
            ctx.slots.register(
              { name: 'settings.section', id: NS, order: 18, label: () => COPY[pickLanguage(ctx)].nav },
              Section,
            ),
          ),
        'plugin-picker: settings section',
      );
      ctx.effect(
        () =>
          ctx.slots.inject('conversation.hero.options', () =>
            ctx.slots.register(
              { name: 'conversation.hero.options', id: 'plugin-picker-tools', order: 10 },
              ToolsChip,
            ),
          ),
        'plugin-picker: new-session tool chip',
      );
    }

    return { inject: ['slots'], apply };
  },
});
