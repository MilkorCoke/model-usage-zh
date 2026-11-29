/**
 * Antigravity Full-UI & Model/Usage ZH — v2.0.0
 * Ultra-low-overhead, pre-paint zero-flicker, WeakMap-reversible DOM localization engine.
 * Features:
 * - Document-start pre-injection support (Page.addScriptToEvaluateOnNewDocument)
 * - Pre-paint microtask synchronous translation inside MutationObserver
 * - O(1) flat hash lookup + O(1) TreeWalker FILTER_REJECT hard-pruning on chat/code/terminal noise
 * - Third-party i18n conflict detection & Smart Yield (smart / full / yieldAll)
 * - Systemic UI English pattern engine & filtered systemic English collector
 */
(function (root) {
  'use strict';

  const GLOBAL_KEY = '__agModelUsageZh';
  const RUNTIME_VERSION = '3.0.0';
  const SYNC_BUDGET_MS = 4.5;
  const MAX_SYNC_ANCHORS = 24;
  const CHURN_WINDOW_MS = 1200;
  const CHURN_MAX_HITS = 6;
  const MAX_UNTRANSLATED = 150;

  const IGNORED_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'PATH', 'CANVAS',
    'CODE', 'PRE', 'TEXTAREA', 'SELECT', 'OPTION',
    'KBD', 'IFRAME', 'VIDEO', 'AUDIO', 'TITLE', 'META', 'LINK',
  ]);

  // Hard-pruned containers: TreeWalker rejects the entire subtree in O(1)
  const IGNORED_SUBTREE_SEL = [
    '.monaco-editor',
    '.monaco-diff-editor',
    '.xterm',
    '.prose',
    '.markdown-body',
    '.shiki',
    '.select-text',
    '.ag-pp-mini-keycap',
    '.ag-cs-model-glyph',
    '.ag-dsh-cot-drawer',
    '.ag-dsh-cot-pill',
    '.ag-dsh-cot-preview',
    '#ag-prism-periodic-picker-root',
    '#ag-prism-settings-sec',
    '#ag-cs-settings-sec',
    '#ag-muzh-plugin-settings',
    '[data-testid="user-message-content"]',
    '[data-testid="user-message-bubble"]',
    '[data-testid="planner-response-text"]',
    '[data-testid="terminal-output"]',
    '[data-testid="artifact-view"]',
    '[data-testid="thinking-collapsible-trigger"] ~ div',
    '[contenteditable="true"]',
    '[data-ag-muzh-ignore="1"]',
    '[data-ag-no-i18n="1"]',
    '[data-antigravity-zh-skip="1"]',
    '[data-prism-ignore="1"]',
    '[data-ag-owned="1"]',
    '[data-ag-dsh-cot-ui="1"]',
    '[data-ag-prism-ui="1"]',
    '[data-ag-cot-card]',
  ].join(',');

  // Containers whose text nodes are user data (titles/project names), but whose button aria-labels/titles ARE system UI
  const USER_DATA_TEXT_ANCESTOR_SEL = [
    '[data-testid="conversation-row-sidebar"]',
    '[data-testid="project-header"]',
    '[data-testid="breadcrumb-segment"]',
  ].join(',');

  const MODEL_PROPER_NOUN_RE =
    /^(?:Gemini(?:\s+[\w.-]+)*|Claude(?:\s+[\w.-]+)*|GPT(?:[-\s][\w.-]+)*|DeepSeek(?:[-\s][\w.-]+)*|Qwen(?:[-\s][\w.-]+)*|Llama(?:[-\s][\w.-]+)*|o[134](?:-[\w.-]+)*|Antigravity|\d+[A-Z][a-z]?)(?:…|\.{3})?$/i;

  const SHORTCUT_RE = /^(?:(?:Ctrl|Alt|Shift|Meta|Cmd|Win|Opt|Option)\+)+[A-Za-z0-9[\]\\;',./`=-]+$/i;
  const PATH_OR_URL_RE = /^(?:https?:\/\/|file:\/\/|vscode-file:\/\/|sidecar:\/\/|customization:\/\/|[A-Za-z]:\\|\/[\w.-]+\/|~\/|\.\.?\/)/i;
  const CODE_TOKEN_RE = /^(?:[a-z]+_[a-z0-9_]+|[a-z]+[A-Z][A-Za-z0-9]*|[A-Z0-9_]{3,}|[a-f0-9]{8,}|v?\d+\.\d+(?:\.\d+)?(?:-[\w.-]+)?|[\w.-]+\.(?:js|ts|tsx|jsx|mjs|cjs|json|md|css|html|py|sh|ps1|yaml|yml|toml|png|jpg|svg|zip))$/;

  const USAGE_MARKER_RE =
    /\b(?:Weekly limit|Daily limit|Monthly limit|Hourly limit|\d+\s*[hdm]\s+limit|Gemini Models|Claude and GPT models?|Claude Models|GPT Models|Resets in|Refreshes in|Resets soon|Limit reached|\d+(?:\.\d+)?%\s*(?:left|remaining|used))\b/i;

  const MODEL_MENU_MARKER_RE =
    /\b(?:View Usage|Thinking effort|Reasoning effort|Orchestrator|Leaving Soon|Executor Model|Planner Model|Select model|Manage models)\b/i;

  const ENV_MENU_MARKER_RE =
    /\b(?:This Computer|Local environment|Cloud environment|Run on this computer|Worktree)\b/i;

  const SIDEBAR_MENU_MARKER_RE =
    /\b(?:Rename|Unpin|Mark Unread|Mark Read|Mark as Unread|Mark as Read|Split Right|Split Down|Split Left|Split Up|Replace with New Conversation|Conversation Name|Conversation ID|Project Name|Project Settings|Reveal in File Explorer|Show in Explorer|Archive|Unarchive|Delete Project|Remove Project|New Conversation)\b/i;

  const POPUP_MENU_MARKER_RE =
    /\b(?:Add context|Local Permissions|Request Review|Set up|Upload file|Upload image|Attach file|Are you sure|cannot be undone|Permission Required|Allow once|Always allow|No commands found|Search commands)\b/i;

  const PERM_ARIA_RE = /^Agent permissions preset selector,\s*current:\s*(.+)$/i;
  const REMOVED_ON_RE = /^(.+?)\s+will be removed from Antigravity on\s+([A-Za-z]+\s+\d+(?:,\s*\d{4})?)\.?$/i;
  const LEAVING_ON_RE = /^(.+?)\.\s*Leaving on\s+([A-Za-z]+\s+\d+(?:,\s*\d{4})?)\.?$/i;

  const MONTH_MAP_ZH = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
    sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
  };

  function formatEnglishDateZh(raw) {
    const m = /^([A-Za-z]+)\s+(\d{1,2})(?:,\s*(\d{4}))?$/.exec(String(raw || '').trim());
    if (!m) return null;
    const mon = MONTH_MAP_ZH[m[1].toLowerCase()];
    if (!mon) return null;
    const day = Number.parseInt(m[2], 10);
    return m[3] ? `${m[3]}年${mon}月${day}日` : `${mon}月${day}日`;
  }

  const EFFORT_WORD_RE = /^(High|Medium|Low|Extra High|Extra|XHigh|Max|Minimal|Off|None|Auto|Adaptive|Fixed|Thinking)$/i;
  const MODEL_PAREN_EFFORT_RE = /^(.+?)\s*\((High|Medium|Low|Extra High|Extra|XHigh|Max|Minimal|Off|Auto|Thinking)\)$/;
  const MODEL_TAIL_EFFORT_RE = /^((?:Gemini|Claude|GPT|DeepSeek|Qwen|Llama|o[134])\b.+?)\s+(High|Medium|Low|Extra|XHigh|Max|Minimal|Auto)$/;
  const ORCH_PREFIX_RE = /^Orchestrator\s+(.+)$/;
  const PCT_LEFT_RE = /^(\d+(?:\.\d+)?)\s*%\s*(?:left|remaining)$/i;
  const PCT_USED_RE = /^(\d+(?:\.\d+)?)\s*%\s*used$/i;
  const SPLIT_PCT_LEFT_RE = /^%\s*(?:left|remaining)$/i;
  const SPLIT_PCT_USED_RE = /^%\s*used$/i;
  const N_UNIT_LIMIT_RE = /^(\d+)\s*(h|d|m)\s+limit$/i;
  const RESETS_IN_RE = /^Resets\s+in\s+(.+)$/i;
  const REFRESHES_IN_RE = /^Refreshes\s+in\s+(.+)$/i;
  const RESETS_AT_RE = /^Resets\s+(?:at|on)\s+(.+)$/i;
  const TRIGGER_ARIA_RE = /^Select model,\s*current:\s*(.+?)\.\s*Applies to \/btw and messages sent after this turn$/i;
  const TRIGGER_ARIA_SIMPLE_RE = /^Select model,\s*current:\s*(.+)$/i;

  // Systemic UI English dynamic templates
  const WORKED_FOR_RE = /^(Worked|Thought|Ran|Thinking|Working|Elapsed)\s+for\s+(.+)$/i;
  const TURN_OF_RE = /^Turn\s+(\d+)\s+of\s+(\d+)$/i;
  const STEP_OF_RE = /^Step\s+(\d+)\s+of\s+(\d+)$/i;
  const STEPS_FRAC_RE = /^(\d+)\s*\/\s*(\d+)\s+steps?(\.\s*Show\s+plan)?$/i;
  const LOAD_OLDER_ARIA_RE = /^Load older messages,\s*showing\s+(\d+)\s+of\s+(\d+)$/i;
  const SHOWING_OF_RE = /^Showing\s+(\d+)\s+of\s+(\d+)(?:\s+([a-z]+))?$/i;
  const FILES_CHANGED_RE = /^(\d+)\s+files?\s+changed$/i;
  const COUNT_NOUN_RE = /^(\d+)\s+(items?|conversations?|projects?|plugins?|skills?|rules?|servers?|tools?|results?|matches?|files?|folders?|tabs?|messages?|turns?|steps?|warnings?|errors?|unread|selected|automations?|workflows?|hooks?|commands?|agents?|subagents?)$/i;
  const TIME_AGO_RE = /^(?:(Updated|Created|Modified|Saved|Last run|Last updated|Edited|Sent)\s+)?(.+?)\s+ago$/i;
  const COLON_PREFIX_RE = /^(Project|Conversation|Workspace|Model|Status|Version|Author|Path|Branch|Account):\s*(.+)$/i;
  const OPEN_PLUGIN_RE = /^Open the\s+(.+?)\s+plugin$/i;
  const VERB_NOUN_RE = /^(Search|Filter|Add|Create|New|Delete|Remove|Edit|Copy|Manage|Show|Hide|Enable|Disable|Open|Close|View|Refresh|Reload|Reset|Import|Export|Install|Uninstall|Configure|No)\s+([A-Za-z][A-Za-z\s-]{1,36}?)(\.{3}|…|\s+(?:found|yet|available))?$/i;

  const SYSTEMIC_NOUN_ZH = {
    item: '项', items: '项',
    conversation: '会话', conversations: '会话',
    project: '项目', projects: '项目',
    plugin: '插件', plugins: '插件',
    skill: '技能', skills: '技能',
    rule: '规则', rules: '规则',
    server: '服务器', servers: '服务器',
    'mcp server': 'MCP 服务器', 'mcp servers': 'MCP 服务器',
    tool: '工具', tools: '工具',
    result: '结果', results: '结果',
    match: '匹配项', matches: '匹配项',
    file: '文件', files: '文件',
    folder: '文件夹', folders: '文件夹',
    tab: '标签页', tabs: '标签页',
    message: '消息', messages: '消息',
    turn: '轮次', turns: '轮次',
    step: '步骤', steps: '步骤',
    warning: '警告', warnings: '警告',
    error: '错误', errors: '错误',
    unread: '未读', selected: '已选',
    automation: '自动化', automations: '自动化',
    workflow: '工作流', workflows: '工作流',
    hook: '钩子', hooks: '钩子',
    command: '命令', commands: '命令',
    agent: '智能体', agents: '智能体',
    subagent: '子智能体', subagents: '子智能体',
    setting: '设置', settings: '设置',
    model: '模型', models: '模型',
    customization: '自定义项', customizations: '自定义项',
    shortcut: '快捷键', shortcuts: '快捷键',
    keybinding: '快捷键', keybindings: '快捷键',
    permission: '权限', permissions: '权限',
    section: '分区', sections: '分区',
    change: '更改', changes: '更改',
    comment: '评论', comments: '评论',
    backup: '备份', backups: '备份',
    log: '日志', logs: '日志',
    history: '历史记录',
    archived: '已归档',
    'archived conversations': '已归档会话',
    'new project': '新项目',
    'new conversation': '新会话',
    'new tab': '新标签页',
    'sidebar': '侧边栏',
    'overview panel': '概览面板',
    'details': '详情',
    'all': '全部',
  };

  const SYSTEMIC_VERB_ZH = {
    search: '搜索', filter: '筛选', add: '添加', create: '创建', new: '新建',
    delete: '删除', remove: '移除', edit: '编辑', copy: '复制', manage: '管理',
    show: '显示', hide: '隐藏', enable: '启用', disable: '禁用',
    open: '打开', close: '关闭', view: '查看', refresh: '刷新', reload: '重新加载',
    reset: '重置', import: '导入', export: '导出', install: '安装', uninstall: '卸载',
    configure: '配置',
  };

  const DURATION_PART_RE = /(\d+)\s*(years?|y|months?|mo|weeks?|w|days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/gi;
  const DURATION_UNIT_ZH = {
    y: '年', year: '年', years: '年',
    mo: '个月', month: '个月', months: '个月',
    w: '周', week: '周', weeks: '周',
    d: '天', day: '天', days: '天',
    h: '小时', hr: '小时', hrs: '小时', hour: '小时', hours: '小时',
    m: '分钟', min: '分钟', mins: '分钟', minute: '分钟', minutes: '分钟',
    s: '秒', sec: '秒', secs: '秒', second: '秒', seconds: '秒',
  };

  function formatDurationZh(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    if (/^(?:<\s*1\s*m(?:in(?:ute)?)?|less than (?:a|1) min(?:ute)?)$/i.test(s)) return '不到 1 分钟';
    if (/^(?:<\s*1\s*h(?:our)?|less than (?:an|1) hour)$/i.test(s)) return '不到 1 小时';
    if (/^(?:<\s*1\s*s(?:ec(?:ond)?)?|less than (?:a|1) sec(?:ond)?)$/i.test(s)) return '不到 1 秒';
    DURATION_PART_RE.lastIndex = 0;
    const matches = [...s.matchAll(DURATION_PART_RE)];
    if (!matches.length) return null;
    const leftover = s.replace(DURATION_PART_RE, '').replace(/[,·\s]+|\band\b/gi, '').trim();
    if (leftover) return null;
    return matches.map((m) => `${m[1]}${DURATION_UNIT_ZH[m[2].toLowerCase()] || m[2]}`).join(' ');
  }

  function hasEnglishLetters(s) {
    return /[A-Za-z]{2,}/.test(s);
  }

  function hasChinese(s) {
    return /[\u4e00-\u9fa5]/.test(s);
  }

  function preservePadding(raw, translated) {
    const lead = raw.match(/^\s*/)?.[0] || '';
    const trail = raw.match(/\s*$/)?.[0] || '';
    return `${lead}${translated}${trail}`;
  }

  function createEngine(initialPayload) {
    if (root[GLOBAL_KEY] && typeof root[GLOBAL_KEY].destroy === 'function') {
      try { root[GLOBAL_KEY].destroy(); } catch {}
    }

    let config = normalizeConfig(initialPayload?.config);
    let dictionary = normalizeDictionary(initialPayload?.dictionary);
    let hostConflicts = Array.isArray(initialPayload?.hostConflicts) ? initialPayload.hostConflicts : [];
    let bundleHash = String(initialPayload?.bundleHash || '');
    let destroyed = false;
    let applying = false;
    let observer = null;
    let bodyWaitObserver = null;
    let pacifyTimer = 0;
    let rafId = 0;
    let dirtyFull = false;
    const dirtyRoots = new Set();

    const textMeta = new WeakMap();
    const trackedTextNodes = new Set();
    const attrMeta = new WeakMap();
    const trackedAttrEls = new Set();
    const seenUntranslated = new Map();
    const nodeChurn = new WeakMap();
    const circuitBrokenNodes = new WeakSet();

    const stats = {
      version: RUNTIME_VERSION,
      bundleHash,
      bootedAt: Date.now(),
      lastScanAt: 0,
      scanCount: 0,
      prePaintFlushes: 0,
      lastFlushDurationMs: 0,
      circuitBrokenCount: 0,
      translatedNodes: 0,
      translatedAttrs: 0,
      restoredCount: 0,
      patternHits: 0,
      externalRevertCount: 0,
      pacifiedReverseEnforcers: 0,
    };
    let lastObservedPrismRestored = null;

    function normalizeConfig(raw) {
      const src = raw && typeof raw === 'object' ? raw : {};
      const m = src.modules && typeof src.modules === 'object' ? src.modules : {};
      const custom = src.customExact && typeof src.customExact === 'object' ? src.customExact : {};
      const cp = ['smart', 'full', 'yieldAll'].includes(src.conflictPolicy) ? src.conflictPolicy : 'smart';
      return {
        enabled: src.enabled !== false,
        conflictPolicy: cp,
        modules: {
          fullUi: m.fullUi !== false,
          modelPanel: m.modelPanel !== false,
          effortLabels: m.effortLabels !== false,
          usagePanel: m.usagePanel !== false,
          triggerLabel: m.triggerLabel !== false,
          envSwitcher: m.envSwitcher !== false,
          sidebarMenu: m.sidebarMenu !== false,
          popupsAndDialogs: m.popupsAndDialogs !== false,
        },
        customExact: { ...custom },
      };
    }

    function normalizeDictionary(raw) {
      const src = raw && typeof raw === 'object' ? raw : {};
      const sec = src.sections && typeof src.sections === 'object' ? src.sections : {};
      const mkLower = (obj) => {
        const lower = Object.create(null);
        if (obj && typeof obj === 'object') {
          for (const [k, v] of Object.entries(obj)) {
            if (typeof k === 'string' && typeof v === 'string' && k.trim() && v.trim()) {
              lower[k.trim().toLowerCase()] = v;
            }
          }
        }
        return lower;
      };
      const sections = {
        globalUi: { ...(sec.globalUi || {}) },
        titleMenuBar: { ...(sec.titleMenuBar || {}) },
        settingsUi: { ...(sec.settingsUi || {}) },
        customizationsUi: { ...(sec.customizationsUi || {}) },
        automationsUi: { ...(sec.automationsUi || {}) },
        conversationChrome: { ...(sec.conversationChrome || {}) },
        modelPanel: { ...(sec.modelPanel || {}) },
        effortLabels: { ...(sec.effortLabels || {}) },
        usagePanel: { ...(sec.usagePanel || {}) },
        envSwitcher: { ...(sec.envSwitcher || {}) },
        sidebarMenu: { ...(sec.sidebarMenu || {}) },
        popupsAndDialogs: { ...(sec.popupsAndDialogs || {}) },
      };
      const lower = Object.create(null);
      for (const [name, obj] of Object.entries(sections)) {
        lower[name] = mkLower(obj);
      }

      // Compile O(1) flat lookup maps for fullUi mode (excluding effortLabels so effort toggle stays independent)
      const flatExact = Object.create(null);
      const flatLower = Object.create(null);
      const flatOrder = [
        'popupsAndDialogs',
        'sidebarMenu',
        'envSwitcher',
        'usagePanel',
        'modelPanel',
        'conversationChrome',
        'automationsUi',
        'customizationsUi',
        'settingsUi',
        'titleMenuBar',
        'globalUi',
      ];
      for (const name of flatOrder) {
        const obj = sections[name];
        for (const [k, v] of Object.entries(obj)) {
          if (typeof k === 'string' && typeof v === 'string' && k.trim() && v.trim()) {
            flatExact[k] = v;
            flatLower[k.trim().toLowerCase()] = v;
          }
        }
      }

      return {
        version: String(src.dictionaryVersion || '2.0.0'),
        sections,
        lower,
        flatExact,
        flatLower,
      };
    }

    function buildCustomLower() {
      const lower = Object.create(null);
      for (const [k, v] of Object.entries(config.customExact || {})) {
        if (typeof k === 'string' && typeof v === 'string' && k.trim() && v.trim()) {
          lower[k.trim().toLowerCase()] = v;
        }
      }
      return lower;
    }

    let customLower = buildCustomLower();

    function detectConflictState() {
      const runtimeSignals = [];
      let prismI18n = null;
      let prismI18nExplicitlyOff = false;
      try {
        if (root.__agPrismHostI18n && typeof root.__agPrismHostI18n.getStatus === 'function') {
          prismI18n = root.__agPrismHostI18n.getStatus();
          const pMode = String(prismI18n?.mode || '').toLowerCase();
          const pStatus = String(prismI18n?.status || '').toLowerCase();
          if (
            !prismI18n ||
            prismI18n.yielded ||
            pMode === 'off' ||
            pMode === 'disabled' ||
            pStatus === 'off' ||
            pStatus === 'off-enforced' ||
            pStatus === 'disabled' ||
            !prismI18n.active
          ) {
            prismI18nExplicitlyOff = true;
            if (typeof prismI18n?.restoredCount === 'number') {
              if (lastObservedPrismRestored !== null && prismI18n.restoredCount > lastObservedPrismRestored) {
                stats.externalRevertCount += (prismI18n.restoredCount - lastObservedPrismRestored);
              }
              lastObservedPrismRestored = prismI18n.restoredCount;
            }
          } else {
            runtimeSignals.push({
              id: 'obsidian-prism-runtime',
              name: 'Obsidian Prism (内置汉化运行中)',
              source: 'runtime',
            });
          }
        } else if (document.documentElement?.getAttribute?.('data-ag-prism-host-i18n') === 'off-enforced') {
          prismI18nExplicitlyOff = true;
        }
      } catch {}

      try {
        const owner = document.documentElement?.getAttribute?.('data-ag-i18n-owner');
        if (owner && owner !== 'model-usage-zh') {
          runtimeSignals.push({
            id: `dom-owner:${owner}`,
            name: `外部汉化接管 (${owner})`,
            source: 'dom',
          });
        }
      } catch {}

      const enabledHostConflicts = (hostConflicts || []).filter((p) => {
        if (!p || !p.enabled) return false;
        // If Obsidian Prism is installed/enabled for visuals, but its built-in host-i18n is explicitly OFF, it is NOT a localization conflict!
        if (prismI18nExplicitlyOff && String(p.id || '').toLowerCase() === 'obsidian-prism') {
          return false;
        }
        return true;
      });
      const hasConflict = enabledHostConflicts.length > 0 || runtimeSignals.length > 0;

      let effectiveMode = 'disabled';
      if (!config.enabled) {
        effectiveMode = 'disabled';
      } else if (hasConflict && config.conflictPolicy === 'yieldAll') {
        effectiveMode = 'yielded';
      } else if (hasConflict && config.conflictPolicy === 'smart') {
        effectiveMode = 'scoped';
      } else if (config.modules.fullUi) {
        effectiveMode = 'full';
      } else {
        effectiveMode = 'scoped';
      }

      const names = [
        ...new Set([
          ...enabledHostConflicts.map((p) => p.displayName || p.id),
          ...runtimeSignals.map((s) => s.name),
        ]),
      ];

      let summary = '未检测到其他汉化插件，当前全界面零闪烁汉化运行中';
      if (!config.enabled) {
        summary = '汉化总开关已关闭，界面处于原生英文状态';
      } else if (hasConflict) {
        if (effectiveMode === 'scoped') {
          summary = `检测到 ${names.join('、')}，已自动智能让路：通用界面交给对方，本插件专注汉化模型/用量/弹窗区域`;
        } else if (effectiveMode === 'yielded') {
          summary = `检测到 ${names.join('、')}，已按策略自动暂停全部汉化`;
        } else {
          summary = `检测到 ${names.join('、')}，当前处于强制全接管模式（可能存在界面竞争，建议改为智能让路）`;
        }
      } else if (stats.pacifiedReverseEnforcers > 0) {
        summary = `已自动静默 Obsidian Prism 的 off-enforced 反向还原器（${stats.pacifiedReverseEnforcers} 次），当前全界面零闪烁稳定运行`;
      } else if (stats.externalRevertCount > 0) {
        summary = `检测到外部插件曾尝试将中文还原为英文（${stats.externalRevertCount} 次），已持续保护当前汉化`;
      }

      return {
        hasConflict,
        conflictPolicy: config.conflictPolicy,
        effectiveMode,
        detectedPlugins: enabledHostConflicts,
        runtimeSignals,
        names,
        summary,
        externalRevertCount: stats.externalRevertCount,
        pacifiedReverseEnforcers: stats.pacifiedReverseEnforcers,
        prismCompatible: !prismI18n || !prismI18n.yielded,
        prismI18nStatus: prismI18n
          ? { active: prismI18n.active, mode: prismI18n.mode, status: prismI18n.status, restoredCount: prismI18n.restoredCount, yielded: prismI18n.yielded, reason: prismI18n.reason }
          : null,
      };
    }

    function pacifyExternalReverseEnforcer(conflict) {
      if (!config.enabled || !conflict || conflict.effectiveMode !== 'full') return;
      try {
        const inst = root.__agPrismHostI18n;
        if (!inst || typeof inst.getStatus !== 'function' || typeof inst.destroy !== 'function') return;
        const st = inst.getStatus();
        const pMode = String(st?.mode || '').toLowerCase();
        const pStatus = String(st?.status || '').toLowerCase();
        // ONLY pacify when the user has explicitly turned Prism's i18n OFF, yet Prism keeps an active off-enforced reverse-translator running
        if (st && st.active && (pMode === 'off' || pStatus === 'off-enforced')) {
          inst.destroy();
          stats.pacifiedReverseEnforcers += 1;
        }
      } catch {}
    }

    function lookupExact(trimmed, sectionName) {
      if (Object.prototype.hasOwnProperty.call(config.customExact, trimmed)) {
        return config.customExact[trimmed];
      }
      const low = trimmed.toLowerCase();
      if (customLower[low]) return customLower[low];
      if (sectionName === 'globalUi') {
        if (dictionary.flatExact[trimmed]) return dictionary.flatExact[trimmed];
        if (dictionary.flatLower[low]) return dictionary.flatLower[low];
        return null;
      }
      const sec = dictionary.sections[sectionName];
      if (sec && Object.prototype.hasOwnProperty.call(sec, trimmed)) {
        return sec[trimmed];
      }
      const secLow = dictionary.lower[sectionName];
      if (secLow && secLow[low]) return secLow[low];
      return null;
    }

    function translateEffortWord(word) {
      if (!config.modules.effortLabels) return null;
      return lookupExact(word, 'effortLabels');
    }

    function translateSystemicPattern(trimmed) {
      if (trimmed.length > 180) return null;

      let m = WORKED_FOR_RE.exec(trimmed);
      if (m) {
        const dur = formatDurationZh(m[2]);
        if (dur) {
          const v = m[1].toLowerCase();
          const map = { worked: '已工作', thought: '已思考', ran: '已运行', thinking: '正在思考', working: '正在处理', elapsed: '已耗时' };
          stats.patternHits += 1;
          return `${map[v] || '已耗时'} ${dur}`;
        }
      }

      m = TURN_OF_RE.exec(trimmed);
      if (m) {
        stats.patternHits += 1;
        return `第 ${m[1]} / ${m[2]} 轮`;
      }

      m = STEP_OF_RE.exec(trimmed);
      if (m) {
        stats.patternHits += 1;
        return `第 ${m[1]} / ${m[2]} 步`;
      }

      m = STEPS_FRAC_RE.exec(trimmed);
      if (m) {
        stats.patternHits += 1;
        return m[3] ? `${m[1]}/${m[2]} 步骤。查看计划` : `${m[1]}/${m[2]} 步骤`;
      }

      m = LOAD_OLDER_ARIA_RE.exec(trimmed);
      if (m) {
        stats.patternHits += 1;
        return `加载更早的消息，当前显示 ${m[1]} / ${m[2]} 条`;
      }

      m = SHOWING_OF_RE.exec(trimmed);
      if (m) {
        const nounZh = m[3] ? SYSTEMIC_NOUN_ZH[m[3].toLowerCase()] : '';
        stats.patternHits += 1;
        return nounZh ? `当前显示 ${m[1]} / ${m[2]} ${nounZh}` : `当前显示 ${m[1]} / ${m[2]}`;
      }

      m = FILES_CHANGED_RE.exec(trimmed);
      if (m) {
        stats.patternHits += 1;
        return `已更改 ${m[1]} 个文件`;
      }

      m = COUNT_NOUN_RE.exec(trimmed);
      if (m) {
        const nounZh = SYSTEMIC_NOUN_ZH[m[2].toLowerCase()];
        if (nounZh) {
          stats.patternHits += 1;
          return `${m[1]} ${nounZh}`;
        }
      }

      m = TIME_AGO_RE.exec(trimmed);
      if (m) {
        const dur = formatDurationZh(m[2]);
        if (dur) {
          const pfx = (m[1] || '').toLowerCase();
          const pfxMap = {
            updated: '更新于', created: '创建于', modified: '修改于',
            saved: '保存于', 'last run': '上次运行于', 'last updated': '上次更新于',
            edited: '编辑于', sent: '发送于',
          };
          stats.patternHits += 1;
          return pfx ? `${pfxMap[pfx]} ${dur}前` : `${dur}前`;
        }
      }

      m = COLON_PREFIX_RE.exec(trimmed);
      if (m) {
        const pMap = {
          project: '项目', conversation: '会话', workspace: '工作区',
          model: '模型', status: '状态', version: '版本', author: '作者',
          path: '路径', branch: '分支', account: '账号',
        };
        const label = pMap[m[1].toLowerCase()];
        if (label) {
          stats.patternHits += 1;
          return `${label}：${m[2]}`;
        }
      }

      m = OPEN_PLUGIN_RE.exec(trimmed);
      if (m) {
        stats.patternHits += 1;
        return `打开 ${m[1]} 插件`;
      }

      // Comma-joined tool group summaries: e.g. "Explored, ran command, edited file"
      if (trimmed.includes(',') && trimmed.length <= 120) {
        const parts = trimmed.split(/,\s*/).map((s) => s.trim()).filter(Boolean);
        if (parts.length >= 2 && parts.length <= 6) {
          const TOOL_CLAUSE_ZH = {
            explored: '已浏览',
            exploring: '正在浏览',
            'explored file': '已浏览文件',
            'explored files': '已浏览文件',
            'exploring files': '正在浏览文件',
            'ran command': '已运行命令',
            'ran commands': '已运行命令',
            'running command': '正在运行命令',
            'running commands': '正在运行命令',
            'edited file': '已编辑文件',
            'edited files': '已编辑文件',
            'editing file': '正在编辑文件',
            'editing files': '正在编辑文件',
            'created file': '已创建文件',
            'created files': '已创建文件',
            'deleted file': '已删除文件',
            'deleted files': '已删除文件',
            'read file': '已读取文件',
            'read files': '已读取文件',
            searched: '已搜索',
            searching: '正在搜索',
            'searched web': '已搜索网页',
            analyzed: '已分析',
            'listed files': '已列出文件',
            'used tools': '已调用工具',
            'called tools': '已调用工具',
          };
          const mapped = [];
          let allOk = true;
          for (const p of parts) {
            const lowP = p.toLowerCase();
            if (TOOL_CLAUSE_ZH[lowP]) {
              mapped.push(TOOL_CLAUSE_ZH[lowP]);
              continue;
            }
            const nm = /^(explored|edited|created|deleted|read|analyzed|listed)\s+(\d+)\s+files?$/i.exec(p);
            if (nm) {
              const vMap = { explored: '已浏览', edited: '已编辑', created: '已创建', deleted: '已删除', read: '已读取', analyzed: '已分析', listed: '已列出' };
              mapped.push(`${vMap[nm[1].toLowerCase()]} ${nm[2]} 个文件`);
              continue;
            }
            const cm = /^ran\s+(\d+)\s+commands?$/i.exec(p);
            if (cm) {
              mapped.push(`已运行 ${cm[1]} 条命令`);
              continue;
            }
            allOk = false;
            break;
          }
          if (allOk && mapped.length === parts.length) {
            stats.patternHits += 1;
            return mapped.join('、');
          }
        }
      }

      // Tool action prefix with summary: e.g. "Ran 查找全局规则文件路径与内容"
      const ranPrefix = /^(Ran|Running)\s+(.+)$/.exec(trimmed);
      if (ranPrefix && ranPrefix[2].length <= 80 && (hasChinese(ranPrefix[2]) || ranPrefix[2].length <= 42)) {
        stats.patternHits += 1;
        return `${ranPrefix[1] === 'Running' ? '正在运行' : '已运行'} ${ranPrefix[2]}`;
      }

      // Settings dynamic phrases
      const bkMatch = /^Show\s+(\d+)\s+breakdowns?$/i.exec(trimmed);
      if (bkMatch) {
        stats.patternHits += 1;
        return `展开 ${bkMatch[1]} 项明细`;
      }
      const planMatch = /^Your plan:\s*(.+)$/i.exec(trimmed);
      if (planMatch) {
        stats.patternHits += 1;
        return `当前套餐：${planMatch[1]}`;
      }
      const fbAsMatch = /^Send feedback as\s+(.+)$/i.exec(trimmed);
      if (fbAsMatch) {
        stats.patternHits += 1;
        return `以 ${fbAsMatch[1]} 身份发送反馈`;
      }

      m = VERB_NOUN_RE.exec(trimmed);
      if (m) {
        const verbRaw = m[1].toLowerCase();
        const nounRaw = m[2].trim().toLowerCase();
        const suffix = (m[3] || '').trim().toLowerCase();
        const nounZh = SYSTEMIC_NOUN_ZH[nounRaw];
        if (nounZh) {
          stats.patternHits += 1;
          if (verbRaw === 'no') {
            if (suffix === 'found') return `未找到${nounZh}`;
            return `暂无${nounZh}`;
          }
          const verbZh = SYSTEMIC_VERB_ZH[verbRaw];
          if (verbZh) {
            return `${verbZh}${nounZh}${suffix === '...' || suffix === '…' ? '...' : ''}`;
          }
        }
      }

      return null;
    }

    function translateTextForScope(trimmed, scope) {
      if (!trimmed || trimmed.length > 260) return null;
      if (SHORTCUT_RE.test(trimmed)) return null;
      if (PATH_OR_URL_RE.test(trimmed)) return null;

      // 1. Custom exact override always wins
      const low = trimmed.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(config.customExact, trimmed)) {
        return config.customExact[trimmed];
      }
      if (customLower[low]) return customLower[low];

      // 2. Scope-specific exact + dynamic translation
      if (scope === 'usagePanel') {
        if (!config.modules.usagePanel) return null;
        const exact = lookupExact(trimmed, 'usagePanel') || lookupExact(trimmed, 'modelPanel');
        if (exact) return exact;

        let m = PCT_LEFT_RE.exec(trimmed);
        if (m) return `剩余 ${m[1]}%`;
        m = PCT_USED_RE.exec(trimmed);
        if (m) return `已用 ${m[1]}%`;
        if (SPLIT_PCT_LEFT_RE.test(trimmed)) return '% 剩余';
        if (SPLIT_PCT_USED_RE.test(trimmed)) return '% 已用';
        m = N_UNIT_LIMIT_RE.exec(trimmed);
        if (m) {
          const u = m[2].toLowerCase() === 'h' ? '小时' : m[2].toLowerCase() === 'd' ? '天' : '分钟';
          return `${m[1]} ${u}限额`;
        }
        m = RESETS_IN_RE.exec(trimmed);
        if (m) {
          const dur = formatDurationZh(m[1]);
          return dur ? `${dur}后重置` : null;
        }
        m = REFRESHES_IN_RE.exec(trimmed);
        if (m) {
          const dur = formatDurationZh(m[1]);
          return dur ? `${dur}后刷新` : null;
        }
        m = RESETS_AT_RE.exec(trimmed);
        if (m) return `将于 ${m[1]} 重置`;
        return null;
      }

      if (scope === 'envSwitcher') {
        if (!config.modules.envSwitcher) return null;
        return lookupExact(trimmed, 'envSwitcher');
      }

      if (scope === 'sidebarMenu') {
        if (!config.modules.sidebarMenu) return null;
        return lookupExact(trimmed, 'sidebarMenu') || (config.modules.popupsAndDialogs ? lookupExact(trimmed, 'popupsAndDialogs') : null);
      }

      if (scope === 'popupsAndDialogs') {
        if (!config.modules.popupsAndDialogs) return null;
        if (/^\/[a-z0-9_-]+$/i.test(trimmed)) return null;
        const exact =
          lookupExact(trimmed, 'popupsAndDialogs') ||
          lookupExact(trimmed, 'modelPanel') ||
          lookupExact(trimmed, 'sidebarMenu') ||
          lookupExact(trimmed, 'globalUi');
        if (exact) return exact;

        let m = REMOVED_ON_RE.exec(trimmed);
        if (m) {
          const dZh = formatEnglishDateZh(m[2]);
          if (dZh) return `${m[1]} 将于 ${dZh} 从 Antigravity 下线。`;
        }
        m = LEAVING_ON_RE.exec(trimmed);
        if (m) {
          const dZh = formatEnglishDateZh(m[2]);
          if (dZh) {
            const headTr = lookupExact(m[1], 'modelPanel') || lookupExact(m[1], 'popupsAndDialogs') || m[1];
            return `${headTr}。将于 ${dZh} 下线。`;
          }
        }
        return translateSystemicPattern(trimmed);
      }

      if (scope === 'triggerLabel') {
        if (!config.modules.triggerLabel) return null;
        if (trimmed === 'Orchestrator') {
          return lookupExact('Orchestrator', 'modelPanel') || '编排器';
        }
        let m = ORCH_PREFIX_RE.exec(trimmed);
        if (m) {
          const rest = translateTextForScope(m[1], 'triggerLabel') || m[1];
          return `编排器 ${rest}`;
        }
        if (config.modules.effortLabels) {
          if (EFFORT_WORD_RE.test(trimmed)) return translateEffortWord(trimmed);
          m = MODEL_PAREN_EFFORT_RE.exec(trimmed);
          if (m) {
            const ef = translateEffortWord(m[2]);
            if (ef) return `${m[1]} (${ef})`;
          }
          m = MODEL_TAIL_EFFORT_RE.exec(trimmed);
          if (m) {
            const ef = translateEffortWord(m[2]);
            if (ef) return `${m[1]} ${ef}`;
          }
        }
        return null;
      }

      if (scope === 'modelPanel') {
        if (config.modules.modelPanel) {
          const exact = lookupExact(trimmed, 'modelPanel') || lookupExact(trimmed, 'globalUi');
          if (exact) return exact;
        }
        if (config.modules.effortLabels) {
          if (EFFORT_WORD_RE.test(trimmed)) return translateEffortWord(trimmed);
          let m = MODEL_PAREN_EFFORT_RE.exec(trimmed);
          if (m) {
            const ef = translateEffortWord(m[2]);
            if (ef) return `${m[1]} (${ef})`;
          }
          m = MODEL_TAIL_EFFORT_RE.exec(trimmed);
          if (m) {
            const ef = translateEffortWord(m[2]);
            if (ef) return `${m[1]} ${ef}`;
          }
        }
        if (config.modules.modelPanel) {
          const om = ORCH_PREFIX_RE.exec(trimmed);
          if (om) {
            const rest = translateTextForScope(om[1], 'modelPanel') || om[1];
            return `编排器 ${rest}`;
          }
        }
        return null;
      }

      // 3. Global Full-UI scope: O(1) flat lookup + systemic patterns + date/usage patterns
      if (scope === 'globalUi') {
        if (/^\/[a-z0-9_-]+$/i.test(trimmed)) return null;
        const exact = lookupExact(trimmed, 'globalUi');
        if (exact) return exact;

        let m = REMOVED_ON_RE.exec(trimmed);
        if (m) {
          const dZh = formatEnglishDateZh(m[2]);
          if (dZh) return `${m[1]} 将于 ${dZh} 从 Antigravity 下线。`;
        }
        m = LEAVING_ON_RE.exec(trimmed);
        if (m) {
          const dZh = formatEnglishDateZh(m[2]);
          if (dZh) {
            const headTr = lookupExact(m[1], 'modelPanel') || lookupExact(m[1], 'globalUi') || m[1];
            return `${headTr}。将于 ${dZh} 下线。`;
          }
        }
        return translateSystemicPattern(trimmed);
      }

      return null;
    }

    function translateAttrValue(raw, attrName, scope) {
      const trimmed = String(raw || '').trim();
      if (!trimmed || trimmed.length > 220) return null;
      if (PATH_OR_URL_RE.test(trimmed)) return null;

      if (attrName === 'aria-label') {
        let m = TRIGGER_ARIA_RE.exec(trimmed);
        if (m && config.modules.triggerLabel) {
          const cur = translateTextForScope(m[1].trim(), 'triggerLabel') || m[1].trim();
          return `选择模型，当前：${cur}。适用于 /btw 及本轮之后发送的消息`;
        }
        m = TRIGGER_ARIA_SIMPLE_RE.exec(trimmed);
        if (m && config.modules.triggerLabel) {
          const cur = translateTextForScope(m[1].trim(), 'triggerLabel') || m[1].trim();
          return `选择模型，当前：${cur}`;
        }
        m = PERM_ARIA_RE.exec(trimmed);
        if (m && config.modules.popupsAndDialogs) {
          const modeZh = lookupExact(m[1].trim(), 'popupsAndDialogs') || m[1].trim();
          return `智能体权限预设，当前：${modeZh}`;
        }
      }

      return translateTextForScope(trimmed, scope);
    }

    function isIgnoredElement(el) {
      if (!el || el.nodeType !== 1) return true;
      if (IGNORED_TAGS.has(el.tagName)) return true;
      if (typeof el.closest === 'function' && el.closest(IGNORED_SUBTREE_SEL)) return true;
      return false;
    }

    function isUserDataTextNode(parentEl) {
      if (!parentEl || typeof parentEl.closest !== 'function') return false;
      return Boolean(parentEl.closest(USER_DATA_TEXT_ANCESTOR_SEL));
    }

    function isSystemicUiCandidate(trimmed, parentEl) {
      if (!trimmed || trimmed.length < 2 || trimmed.length > 100) return false;
      if (!hasEnglishLetters(trimmed) || hasChinese(trimmed)) return false;
      if (MODEL_PROPER_NOUN_RE.test(trimmed)) return false;
      if (SHORTCUT_RE.test(trimmed) || PATH_OR_URL_RE.test(trimmed) || CODE_TOKEN_RE.test(trimmed)) return false;
      if (/^[\d\s%.,:/+-]+$/.test(trimmed)) return false;
      if (!parentEl || parentEl.nodeType !== 1) return false;
      // Only collect from recognizable UI chrome elements
      const tag = parentEl.tagName;
      const role = parentEl.getAttribute('role') || '';
      const isUiEl =
        tag === 'BUTTON' || tag === 'LABEL' || tag === 'A' || tag === 'TH' ||
        /^H[1-6]$/.test(tag) ||
        /^(button|menuitem|tab|option|heading|tooltip|dialog|alertdialog|switch|checkbox|radio|link|columnheader)$/.test(role) ||
        Boolean(parentEl.closest('button, [role="menuitem"], [role="tab"], [role="dialog"], [role="alertdialog"], [role="tooltip"], nav, aside, header, [data-testid="title-menu-bar"], [data-testid="model-selector-panel"], [data-hover-card-popup]'));
      return isUiEl;
    }

    function recordUntranslated(trimmed, scope, parentEl) {
      if (!isSystemicUiCandidate(trimmed, parentEl)) return;
      const route = (typeof location !== 'undefined' && location.pathname) ? location.pathname : '/';
      const role = parentEl?.getAttribute?.('role') || parentEl?.tagName?.toLowerCase() || 'text';
      const key = `${scope}::${trimmed}`;
      const prev = seenUntranslated.get(key);
      if (prev) {
        prev.count += 1;
        prev.lastSeen = Date.now();
        prev.route = route;
      } else {
        if (seenUntranslated.size >= MAX_UNTRANSLATED) {
          const firstKey = seenUntranslated.keys().next().value;
          if (firstKey) seenUntranslated.delete(firstKey);
        }
        seenUntranslated.set(key, {
          text: trimmed,
          scope,
          route,
          role,
          count: 1,
          lastSeen: Date.now(),
        });
      }
    }

    function isRunningProseToken(node, parent) {
      // Never translate individual word spans inside streaming AI prose / paragraphs / thinking bodies
      if (!parent || parent.tagName !== 'SPAN') return false;
      const gp = parent.parentElement;
      if (!gp) return false;
      if (gp.tagName === 'P' || gp.tagName === 'LI' || gp.tagName === 'BLOCKQUOTE' || gp.tagName === 'ARTICLE') {
        return gp.childNodes.length > 2;
      }
      if (parent.closest && parent.closest('[data-testid="agent-response"]')) {
        if (gp.children && gp.children.length >= 4 && !parent.closest('[data-testid="worked-for-collapsible"], [data-testid="step-plan-chip"], [data-testid="tool-group-collapsible"], [aria-label="Response actions"]')) {
          return true;
        }
      }
      return false;
    }

    function processTextNode(node, scope) {
      if (!node || node.nodeType !== 3 || !node.isConnected) return;
      if (circuitBrokenNodes.has(node)) return;
      const parent = node.parentElement;
      if (!parent || isIgnoredElement(parent)) return;
      if (scope === 'globalUi' && isUserDataTextNode(parent)) return;
      if (scope === 'globalUi' && isRunningProseToken(node, parent)) return;

      const cur = node.nodeValue || '';
      const meta = textMeta.get(node);

      // Never let a generic globalUi pass overwrite or revert a specialized scope node (e.g. modelPanel / triggerLabel / usagePanel)
      if (scope === 'globalUi' && meta && meta.scope && meta.scope !== 'globalUi') {
        return;
      }

      if (meta && meta.expected === cur) {
        const reTranslated = translateTextForScope(meta.original.trim(), scope);
        if (!reTranslated) {
          node.nodeValue = meta.original;
          textMeta.delete(node);
          trackedTextNodes.delete(node);
          stats.restoredCount += 1;
        } else {
          const nextVal = preservePadding(meta.original, reTranslated);
          if (nextVal !== cur) {
            node.nodeValue = nextVal;
            meta.expected = nextVal;
          }
        }
        return;
      }

      if (meta && meta.expected !== cur) {
        const now = Date.now();
        const rec = nodeChurn.get(node);
        if (rec && now - rec.windowStart < CHURN_WINDOW_MS) {
          rec.count += 1;
          if (rec.count > CHURN_MAX_HITS) {
            circuitBrokenNodes.add(node);
            textMeta.delete(node);
            trackedTextNodes.delete(node);
            stats.circuitBrokenCount += 1;
            return;
          }
        } else {
          nodeChurn.set(node, { count: 1, windowStart: now });
        }
      }

      const trimmed = cur.trim();
      if (!trimmed) return;

      const translated = translateTextForScope(trimmed, scope);
      if (translated && translated !== trimmed) {
        const nextVal = preservePadding(cur, translated);
        textMeta.set(node, { original: cur, expected: nextVal, scope });
        trackedTextNodes.add(node);
        node.nodeValue = nextVal;
      } else {
        recordUntranslated(trimmed, scope, parent);
      }
    }

    function processElementAttrs(el, scope) {
      if (!el || el.nodeType !== 1 || !el.isConnected) return;
      if (IGNORED_TAGS.has(el.tagName)) return;
      // Allow placeholder on INPUT/TEXTAREA only if not inside ignored subtrees
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        if (typeof el.closest === 'function' && el.closest(IGNORED_SUBTREE_SEL)) return;
      } else if (isIgnoredElement(el)) {
        return;
      }
      const attrs = (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')
        ? ['placeholder', 'aria-label', 'title']
        : ['title', 'aria-label', 'placeholder'];
      let elMap = attrMeta.get(el);
      for (const attr of attrs) {
        if (!el.hasAttribute(attr)) continue;
        const cur = el.getAttribute(attr) || '';
        const rec = elMap && elMap.get(attr);
        if (scope === 'globalUi' && rec && rec.scope && rec.scope !== 'globalUi') {
          continue;
        }
        if (rec && rec.expected === cur) {
          const reTr = translateAttrValue(rec.original, attr, scope);
          if (!reTr) {
            el.setAttribute(attr, rec.original);
            elMap.delete(attr);
          } else if (reTr !== cur) {
            el.setAttribute(attr, reTr);
            rec.expected = reTr;
          }
          continue;
        }
        const tr = translateAttrValue(cur, attr, scope);
        if (tr && tr !== cur) {
          if (!elMap) {
            elMap = new Map();
            attrMeta.set(el, elMap);
          }
          elMap.set(attr, { original: cur, expected: tr, scope });
          trackedAttrEls.add(el);
          el.setAttribute(attr, tr);
        }
      }
    }

    function translateSubtree(container, scope, skipContainers = null) {
      if (!container || container.nodeType !== 1 || !container.isConnected) return;
      if (isIgnoredElement(container)) return;

      processElementAttrs(container, scope);
      const walker = document.createTreeWalker(
        container,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
        {
          acceptNode(node) {
            if (node.nodeType === 1) {
              if (IGNORED_TAGS.has(node.tagName)) return NodeFilter.FILTER_REJECT;
              if (skipContainers && skipContainers.has(node)) return NodeFilter.FILTER_REJECT;
              if (typeof node.matches === 'function' && node.matches(IGNORED_SUBTREE_SEL)) {
                return NodeFilter.FILTER_REJECT;
              }
              return NodeFilter.FILTER_ACCEPT;
            }
            return NodeFilter.FILTER_ACCEPT;
          },
        }
      );
      let n = walker.nextNode();
      while (n) {
        if (n.nodeType === 3) {
          processTextNode(n, scope);
        } else if (n.nodeType === 1) {
          processElementAttrs(n, scope);
        }
        n = walker.nextNode();
      }
    }

    function classifyPortalContainer(el) {
      if (!el || el.nodeType !== 1 || !el.isConnected) return null;
      if (el.getAttribute('data-testid') === 'model-selector-panel') return 'modelPanel';
      if (el.querySelector && el.querySelector('[data-testid="model-selector-panel"], [data-testid="model-selector-header"]')) {
        return 'modelPanel';
      }
      if (el.querySelector && el.querySelector('[data-testid="quota-progress-circle"]')) {
        return 'usagePanel';
      }
      const txt = (el.textContent || '').slice(0, 1200);
      if (!txt.trim()) return null;
      if (USAGE_MARKER_RE.test(txt) || /^\s*Usage\b/i.test(txt)) return 'usagePanel';
      if (MODEL_MENU_MARKER_RE.test(txt)) return 'modelPanel';
      // Model selector submenus (note: el.textContent concatenates adjacent divs/spans WITHOUT spaces, e.g. "LowMediumHighExtra High" or "Gemini 4 NeonMedium")
      if (
        (el.querySelector && el.querySelector('[data-effort], [data-testid*="model-selector"]')) ||
        (/(?:Gemini|Claude|GPT|DeepSeek|Qwen|Llama)/i.test(txt) && /(?:Low|Medium|High|Extra\s*High|Minimal|Auto|Max)/i.test(txt)) ||
        (/(?:Low|Minimal).*Medium.*High/i.test(txt)) ||
        (/(?:High|Medium).*Extra\s*High/i.test(txt))
      ) {
        return 'modelPanel';
      }
      if (ENV_MENU_MARKER_RE.test(txt)) return 'envSwitcher';
      if (config.modules.popupsAndDialogs) {
        const role = el.getAttribute('role') || '';
        if (role === 'tooltip') return 'popupsAndDialogs';
        if (role === 'alertdialog' || (role === 'dialog' && !el.querySelector('#ag-cs-settings-sec, #ag-prism-settings-sec, #ag-muzh-plugin-settings') && txt.length < 1000)) {
          return 'popupsAndDialogs';
        }
        if (role === 'listbox' || el.getAttribute('data-testid') === 'slash-command-menu') return 'popupsAndDialogs';
        if (POPUP_MENU_MARKER_RE.test(txt)) return 'popupsAndDialogs';
      }
      if (config.modules.sidebarMenu) {
        if (SIDEBAR_MENU_MARKER_RE.test(txt)) return 'sidebarMenu';
        if ((el.getAttribute('role') === 'menu' || (el.querySelector && el.querySelector('[role="menu"]'))) && el.querySelector && el.querySelector('[role="menuitem"]')) {
          return 'sidebarMenu';
        }
      }
      if ((el.getAttribute('role') === 'tooltip' || el.hasAttribute('data-hover-card-popup')) && /\b(?:Orchestrator|Leaving Soon|Leaving on|removed from Antigravity|deprecated|preview|model|quota|limit)\b/i.test(txt)) {
        return config.modules.popupsAndDialogs ? 'popupsAndDialogs' : 'modelPanel';
      }
      return null;
    }

    function collectScopedTargets(rootNode, effectiveMode) {
      const targets = [];
      const seen = new Set();
      const add = (el, scope) => {
        if (!el || el.nodeType !== 1 || !el.isConnected || seen.has(el)) return;
        if (isIgnoredElement(el)) return;
        seen.add(el);
        targets.push({ el, scope });
      };

      const base = rootNode && rootNode.nodeType === 1 && rootNode.isConnected ? rootNode : document;

      // 1. Specialized high-priority scopes (always translated with their dedicated rules first)
      if (base !== document && base.matches && base.matches('[data-testid="model-selector-panel"]')) add(base, 'modelPanel');
      for (const p of base.querySelectorAll('[data-testid="model-selector-panel"]')) add(p, 'modelPanel');

      if (base !== document && base.matches && base.matches('[data-testid="model-selector-trigger"]')) add(base, 'triggerLabel');
      for (const t of base.querySelectorAll('[data-testid="model-selector-trigger"]')) add(t, 'triggerLabel');

      const floatSel = '[data-base-ui-portal], [data-hover-card-popup], [data-floating-ui-portal], [role="menu"], [role="tooltip"], [role="dialog"], [role="alertdialog"], [role="listbox"], [data-testid="slash-command-menu"]';
      if (base !== document && base.matches && base.matches(floatSel)) {
        const sc = classifyPortalContainer(base);
        if (sc) add(base, sc);
      } else if (base !== document && typeof base.closest === 'function') {
        const parentPortal = base.closest(floatSel);
        if (parentPortal && (!parentPortal.querySelector || !parentPortal.querySelector('[data-testid="model-selector-panel"]'))) {
          const sc = classifyPortalContainer(parentPortal);
          if (sc) add(parentPortal, sc);
        }
      }
      for (const f of base.querySelectorAll(floatSel)) {
        if (f.querySelector && f.querySelector('[data-testid="model-selector-panel"]')) continue;
        const sc = classifyPortalContainer(f);
        if (sc) add(f, sc);
      }

      if (config.modules.envSwitcher) {
        for (const btn of base.querySelectorAll('button, [role="button"]')) {
          if (btn.getAttribute('data-testid') === 'model-selector-trigger') continue;
          const txt = (btn.textContent || '').trim();
          if (txt === 'This Computer' || txt === '本机' || btn.hasAttribute('data-ag-muzh-env-btn')) {
            btn.setAttribute('data-ag-muzh-env-btn', '1');
            add(btn, 'envSwitcher');
          }
        }
      }

      if (config.modules.sidebarMenu) {
        for (const hdr of base.querySelectorAll('[data-testid="sidebar-split"] [data-testid="section-header"], [data-testid="conversation-list-sidebar"] [data-testid="section-header"]')) {
          add(hdr, 'sidebarMenu');
        }
      }

      if (config.modules.popupsAndDialogs) {
        const permSel = '[data-testid="permissions-selector-trigger"], [data-testid="send-button"], [data-testid="revert-button"], [data-testid="media-overflow-menu"], [data-testid="suggested-actions-section"], button[aria-label="Add context"], button[aria-label="Record voice memo"]';
        if (base !== document && base.matches && base.matches(permSel)) add(base, 'popupsAndDialogs');
        for (const el of base.querySelectorAll(permSel)) add(el, 'popupsAndDialogs');
      }

      // 2. Full-UI mode: translate the remaining UI shell with O(1) noise pruning
      if (effectiveMode === 'full') {
        const rootEl = base === document ? document.body : base;
        if (rootEl && !seen.has(rootEl) && !isIgnoredElement(rootEl)) {
          if (rootEl !== document.body && typeof rootEl.closest === 'function') {
            if (rootEl.closest('[data-testid="model-selector-panel"]')) {
              add(rootEl, 'modelPanel');
            } else if (rootEl.closest('[data-testid="model-selector-trigger"]')) {
              add(rootEl, 'triggerLabel');
            } else {
              add(rootEl, 'globalUi');
            }
          } else {
            add(rootEl, 'globalUi');
          }
        }
      }

      return targets;
    }

    function pruneTracked() {
      for (const node of trackedTextNodes) {
        if (!node.isConnected) trackedTextNodes.delete(node);
      }
      for (const el of trackedAttrEls) {
        if (!el.isConnected) trackedAttrEls.delete(el);
      }
      stats.translatedNodes = trackedTextNodes.size;
      stats.translatedAttrs = trackedAttrEls.size;
    }

    function runScan(full = false) {
      if (destroyed || !document.body) return;
      const conflict = detectConflictState();
      if (!config.enabled || conflict.effectiveMode === 'yielded') {
        restoreAll();
        return;
      }
      pacifyExternalReverseEnforcer(conflict);
      applying = true;
      try {
        const rootsToScan = full || dirtyRoots.size === 0 ? [document] : [...dirtyRoots];
        dirtyRoots.clear();
        dirtyFull = false;

        const applied = new Set();
        for (const r of rootsToScan) {
          const targets = collectScopedTargets(r, conflict.effectiveMode);
          for (const { el, scope } of targets) {
            if (applied.has(el)) continue;
            translateSubtree(el, scope, scope === 'globalUi' ? applied : null);
            applied.add(el);
          }
        }
        pruneTracked();
        stats.lastScanAt = Date.now();
        stats.scanCount += 1;
      } catch (err) {
        // Never crash host UI
      } finally {
        if (observer) {
          try { observer.takeRecords(); } catch {}
        }
        applying = false;
      }
    }

    function runSyncPrePaintFlush(anchors) {
      if (destroyed || !document.body || !config.enabled || !anchors || anchors.size === 0) return;
      const conflict = detectConflictState();
      if (conflict.effectiveMode === 'yielded') {
        restoreAll();
        return;
      }
      pacifyExternalReverseEnforcer(conflict);
      const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
      applying = true;
      let deferred = false;
      try {
        const applied = new Set();
        let processedAnchors = 0;
        for (const anchor of anchors) {
          if (!anchor || !anchor.isConnected) continue;
          const elapsed = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - t0;
          if (processedAnchors >= MAX_SYNC_ANCHORS || (processedAnchors > 0 && elapsed >= SYNC_BUDGET_MS)) {
            scheduleScan(anchor, false);
            deferred = true;
            continue;
          }
          processedAnchors += 1;
          const targets = collectScopedTargets(anchor, conflict.effectiveMode);
          for (const { el, scope } of targets) {
            if (applied.has(el)) continue;
            translateSubtree(el, scope, scope === 'globalUi' ? applied : null);
            applied.add(el);
          }
        }
        pruneTracked();
        stats.prePaintFlushes += 1;
        stats.lastScanAt = Date.now();
        stats.scanCount += 1;
        stats.lastFlushDurationMs = Number(
          (((typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) - t0)).toFixed(2)
        );
      } catch (err) {
        // Never crash host UI
      } finally {
        if (observer) {
          try { observer.takeRecords(); } catch {}
        }
        applying = false;
      }
      if (deferred && !rafId) {
        scheduleScan(null, false);
      }
    }

    function restoreAll() {
      applying = true;
      try {
        for (const node of [...trackedTextNodes]) {
          const meta = textMeta.get(node);
          if (meta && node.isConnected && node.nodeValue === meta.expected) {
            node.nodeValue = meta.original;
            stats.restoredCount += 1;
          }
          textMeta.delete(node);
          trackedTextNodes.delete(node);
        }
        for (const el of [...trackedAttrEls]) {
          const elMap = attrMeta.get(el);
          if (elMap && el.isConnected) {
            for (const [attr, rec] of elMap.entries()) {
              if (el.getAttribute(attr) === rec.expected) {
                el.setAttribute(attr, rec.original);
              }
            }
          }
          attrMeta.delete(el);
          trackedAttrEls.delete(el);
        }
        for (const envBtn of document.querySelectorAll('[data-ag-muzh-env-btn]')) {
          envBtn.removeAttribute('data-ag-muzh-env-btn');
        }
        stats.translatedNodes = 0;
        stats.translatedAttrs = 0;
      } finally {
        if (observer) {
          try { observer.takeRecords(); } catch {}
        }
        applying = false;
      }
    }

    function scheduleScan(targetNode, full = false) {
      if (destroyed || !config.enabled) return;
      if (full) {
        dirtyFull = true;
      } else if (targetNode && targetNode.nodeType === 1) {
        dirtyRoots.add(targetNode);
      } else if (targetNode && targetNode.nodeType === 3 && targetNode.parentElement) {
        dirtyRoots.add(targetNode.parentElement);
      }
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (destroyed) return;
        runScan(dirtyFull);
      });
    }

    const SYNC_ANCHOR_SEL =
      '[data-testid="model-selector-panel"], [data-testid="model-selector-trigger"], [data-testid="permissions-selector-trigger"], [data-testid="suggested-actions-section"], [data-hover-card-popup], [role="menu"], [role="tooltip"], [role="dialog"], [role="alertdialog"], [role="listbox"], [data-testid="slash-command-menu"], [data-base-ui-portal], [data-floating-ui-portal], [data-ag-muzh-env-btn], [data-testid="section-header"]';

    function resolveSyncAnchor(node, effectiveMode) {
      if (!node) return null;
      const el = node.nodeType === 3 ? node.parentElement : node;
      if (!el || el.nodeType !== 1 || !el.isConnected) return null;
      if (isIgnoredElement(el)) return null;
      if (typeof el.closest === 'function') {
        const hit = el.closest(SYNC_ANCHOR_SEL);
        if (hit && !isIgnoredElement(hit)) return hit;
      }
      if (effectiveMode === 'full') {
        // In full-UI mode, any non-ignored UI element gets instant pre-paint translation!
        return el;
      }
      if (
        typeof el.querySelector === 'function' &&
        el.querySelector('[data-testid="model-selector-panel"], [data-testid="model-selector-trigger"], [data-testid="suggested-actions-section"], [data-testid="quota-progress-circle"], [data-hover-card-popup], [role="menu"], .agy-overlay')
      ) {
        return el;
      }
      return null;
    }

    function startObserver() {
      if (observer || !document.body) return;
      observer = new MutationObserver((mutations) => {
        if (applying || destroyed || !config.enabled) return;
        const conflict = detectConflictState();
        if (conflict.effectiveMode === 'yielded') return;
        const syncAnchors = new Set();
        for (const m of mutations) {
          if (m.type === 'characterData') {
            const a = resolveSyncAnchor(m.target, conflict.effectiveMode);
            if (a) syncAnchors.add(a);
          } else if (m.type === 'childList') {
            let addedHit = false;
            for (const added of m.addedNodes) {
              if (added.nodeType === 1) {
                const aa = resolveSyncAnchor(added, conflict.effectiveMode);
                if (aa) { syncAnchors.add(aa); addedHit = true; }
              } else if (added.nodeType === 3 && added.parentElement) {
                const pa = resolveSyncAnchor(added.parentElement, conflict.effectiveMode);
                if (pa) { syncAnchors.add(pa); addedHit = true; }
              }
            }
            if (!addedHit && m.target && m.target !== document.body && m.target !== document.documentElement) {
              const ta = resolveSyncAnchor(m.target, conflict.effectiveMode);
              if (ta) syncAnchors.add(ta);
            }
          }
        }
        if (syncAnchors.size > 0) {
          runSyncPrePaintFlush(syncAnchors);
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }

    function bootWhenBodyReady() {
      if (destroyed) return;
      if (document.body) {
        startObserver();
        if (config.enabled) runScan(true);
        return;
      }
      // Document-start pre-injection: wait for <body> to appear and attach BEFORE first paint!
      if (!bodyWaitObserver && document.documentElement) {
        bodyWaitObserver = new MutationObserver(() => {
          if (document.body) {
            try { bodyWaitObserver.disconnect(); } catch {}
            bodyWaitObserver = null;
            startObserver();
            if (config.enabled) runScan(true);
          }
        });
        bodyWaitObserver.observe(document.documentElement, { childList: true });
      }
    }

    function onUserInteraction(ev) {
      if (destroyed || !config.enabled) return;
      // Only trigger fallback scan on explicit click / contextmenu, never on every pointerenter mouseover
      if (ev.type === 'pointerenter') return;
      const t = ev && ev.target;
      if (
        ev.type === 'contextmenu' ||
        (t &&
          typeof t.closest === 'function' &&
          t.closest(
            '[data-testid="model-selector-trigger"], [data-testid="model-selector-panel"], [data-base-ui-portal], [data-ag-muzh-env-btn], [data-testid="sidebar-split"], [data-testid="conversation-kebab"], [data-testid="project-header-actions"], [role="menu"]'
          ))
      ) {
        scheduleScan(t, false);
      }
    }

    document.addEventListener('pointerenter', onUserInteraction, true);
    document.addEventListener('click', onUserInteraction, true);
    document.addEventListener('contextmenu', onUserInteraction, true);

    bootWhenBodyReady();

    // Lightweight 3s guard: if Obsidian Prism's daemon re-activates off-enforced while its i18n is OFF, silence it and re-sync immediately
    pacifyTimer = setInterval(() => {
      if (destroyed || !config.enabled || !document.body) return;
      const inst = root.__agPrismHostI18n;
      if (!inst || typeof inst.getStatus !== 'function') return;
      try {
        const st = inst.getStatus();
        const pMode = String(st?.mode || '').toLowerCase();
        const pStatus = String(st?.status || '').toLowerCase();
        if (st && st.active && (pMode === 'off' || pStatus === 'off-enforced')) {
          const conflict = detectConflictState();
          if (conflict.effectiveMode === 'full') {
            pacifyExternalReverseEnforcer(conflict);
            runScan(true);
          }
        }
      } catch {}
    }, 3000);

    const api = {
      version: RUNTIME_VERSION,
      getBundleHash: () => bundleHash,
      getStatus: () => {
        pruneTracked();
        const conflict = detectConflictState();
        return {
          version: RUNTIME_VERSION,
          bundleHash,
          enabled: config.enabled,
          conflictPolicy: config.conflictPolicy,
          effectiveMode: conflict.effectiveMode,
          modules: { ...config.modules },
          dictionaryVersion: dictionary.version,
          customCount: Object.keys(config.customExact || {}).length,
          stats: { ...stats },
          untranslatedCount: seenUntranslated.size,
          conflict,
          prismCompatible: conflict.prismCompatible,
          prismI18nStatus: conflict.prismI18nStatus,
        };
      },
      getUntranslated: () => {
        return [...seenUntranslated.values()].sort((a, b) => b.lastSeen - a.lastSeen);
      },
      clearUntranslated: () => {
        seenUntranslated.clear();
        return true;
      },
      setConfig: (nextConfig, nextDictionary, nextHash, nextHostConflicts) => {
        if (destroyed) return false;
        restoreAll();
        if (nextConfig) config = normalizeConfig(nextConfig);
        if (nextDictionary) dictionary = normalizeDictionary(nextDictionary);
        if (Array.isArray(nextHostConflicts)) hostConflicts = nextHostConflicts;
        if (typeof nextHash === 'string' && nextHash) {
          bundleHash = nextHash;
          stats.bundleHash = nextHash;
        }
        customLower = buildCustomLower();
        seenUntranslated.clear();
        if (config.enabled) {
          runScan(true);
        }
        return api.getStatus();
      },
      forceScan: () => {
        if (destroyed) return null;
        runScan(true);
        return api.getStatus();
      },
      destroy: () => {
        if (destroyed) return;
        destroyed = true;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (pacifyTimer) {
          clearInterval(pacifyTimer);
          pacifyTimer = 0;
        }
        if (bodyWaitObserver) {
          try { bodyWaitObserver.disconnect(); } catch {}
          bodyWaitObserver = null;
        }
        if (observer) {
          try { observer.disconnect(); } catch {}
          observer = null;
        }
        document.removeEventListener('pointerenter', onUserInteraction, true);
        document.removeEventListener('click', onUserInteraction, true);
        document.removeEventListener('contextmenu', onUserInteraction, true);
        restoreAll();
        if (root[GLOBAL_KEY] === api) {
          delete root[GLOBAL_KEY];
        }
      },
    };

    root[GLOBAL_KEY] = api;
    return api;
  }

  root.__agModelUsageZhFactory = createEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
