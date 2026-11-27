/**
 * Model & Usage ZH — Scoped, WeakMap-Reversible DOM Localization Runtime
 * Targets Antigravity Model Selector, Effort Labels, Usage Quota Popover & Environment Switcher.
 * Zero external dependencies; 100% reversible without restart; zero conflict with Obsidian Prism.
 */
(function (root) {
  'use strict';

  const GLOBAL_KEY = '__agModelUsageZh';
  const RUNTIME_VERSION = '1.6.0';
  const SYNC_BUDGET_MS = 4.5;
  const MAX_SYNC_ANCHORS = 16;
  const CHURN_WINDOW_MS = 1200;
  const CHURN_MAX_HITS = 6;

  const IGNORED_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'PATH', 'CANVAS',
    'CODE', 'PRE', 'INPUT', 'TEXTAREA', 'SELECT', 'OPTION',
    'KBD', 'IFRAME', 'VIDEO', 'AUDIO', 'TITLE',
  ]);

  const IGNORED_ANCESTOR_SEL = [
    '.monaco-editor',
    '.monaco-diff-editor',
    '.xterm',
    '.prose',
    '.markdown-body',
    '.ag-pp-mini-keycap',
    '.ag-cs-model-glyph',
    '#ag-prism-periodic-picker-root',
    '#ag-prism-settings-sec',
    '#ag-cs-settings-sec',
    '[data-testid="user-message"]',
    '[data-testid="assistant-message"]',
    '[data-testid="planner-response-text"]',
    '[data-testid="terminal-output"]',
    '[data-testid="artifact-view"]',
    '[data-ag-muzh-ignore="1"]',
  ].join(',');

  const MODEL_PROPER_NOUN_RE =
    /^(?:Gemini(?:\s+[\w.-]+)*|Claude(?:\s+[\w.-]+)*|GPT(?:[-\s][\w.-]+)*|DeepSeek(?:[-\s][\w.-]+)*|Qwen(?:[-\s][\w.-]+)*|Llama(?:[-\s][\w.-]+)*|o[134](?:-[\w.-]+)*|\d+[A-Z][a-z]?)(?:…|\.{3})?$/i;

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
    if (/^(?:<\s*1\s*m(?:in(?:ute)?)?|less than (?:a|1) min(?:ute)?)$/i.test(s)) {
      return '不到 1 分钟';
    }
    if (/^(?:<\s*1\s*h(?:our)?|less than (?:an|1) hour)$/i.test(s)) {
      return '不到 1 小时';
    }
    DURATION_PART_RE.lastIndex = 0;
    const matches = [...s.matchAll(DURATION_PART_RE)];
    if (!matches.length) return null;
    const leftover = s.replace(DURATION_PART_RE, '').replace(/[,·\s]+|\band\b/gi, '').trim();
    if (leftover) return null;
    return matches
      .map((m) => {
        const unit = DURATION_UNIT_ZH[m[2].toLowerCase()] || m[2];
        return `${m[1]}${unit}`;
      })
      .join(' ');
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
      try {
        root[GLOBAL_KEY].destroy();
      } catch {}
    }

    let config = normalizeConfig(initialPayload?.config);
    let dictionary = normalizeDictionary(initialPayload?.dictionary);
    let bundleHash = String(initialPayload?.bundleHash || '');
    let destroyed = false;
    let applying = false;
    let observer = null;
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
    };

    function normalizeConfig(raw) {
      const src = raw && typeof raw === 'object' ? raw : {};
      const m = src.modules && typeof src.modules === 'object' ? src.modules : {};
      const custom = src.customExact && typeof src.customExact === 'object' ? src.customExact : {};
      return {
        enabled: src.enabled !== false,
        modules: {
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
      return {
        version: String(src.dictionaryVersion || '1.0.0'),
        sections: {
          modelPanel: { ...(sec.modelPanel || {}) },
          effortLabels: { ...(sec.effortLabels || {}) },
          usagePanel: { ...(sec.usagePanel || {}) },
          envSwitcher: { ...(sec.envSwitcher || {}) },
          sidebarMenu: { ...(sec.sidebarMenu || {}) },
          popupsAndDialogs: { ...(sec.popupsAndDialogs || {}) },
        },
        lower: {
          modelPanel: mkLower(sec.modelPanel),
          effortLabels: mkLower(sec.effortLabels),
          usagePanel: mkLower(sec.usagePanel),
          envSwitcher: mkLower(sec.envSwitcher),
          sidebarMenu: mkLower(sec.sidebarMenu),
          popupsAndDialogs: mkLower(sec.popupsAndDialogs),
        },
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

    function lookupExact(trimmed, sectionName) {
      if (Object.prototype.hasOwnProperty.call(config.customExact, trimmed)) {
        return config.customExact[trimmed];
      }
      const low = trimmed.toLowerCase();
      if (customLower[low]) return customLower[low];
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

    function translateTextForScope(trimmed, scope) {
      if (!trimmed || trimmed.length > 260) return null;

      // 1. Custom exact override always wins inside active scopes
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
        // Never translate keyboard shortcut hints like Ctrl+Alt+A / Alt+Shift+P
        if (/^(?:(?:Ctrl|Alt|Shift|Meta|Cmd|Win)\+)+[A-Za-z0-9]+$/i.test(trimmed)) return null;
        return lookupExact(trimmed, 'sidebarMenu') || (config.modules.popupsAndDialogs ? lookupExact(trimmed, 'popupsAndDialogs') : null);
      }

      if (scope === 'popupsAndDialogs') {
        if (!config.modules.popupsAndDialogs) return null;
        if (/^\/[a-z0-9_-]+$/i.test(trimmed)) return null;
        if (/^(?:(?:Ctrl|Alt|Shift|Meta|Cmd|Win)\+)+[A-Za-z0-9]+$/i.test(trimmed)) return null;
        const exact =
          lookupExact(trimmed, 'popupsAndDialogs') ||
          lookupExact(trimmed, 'modelPanel') ||
          lookupExact(trimmed, 'sidebarMenu');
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
        return null;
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
          if (EFFORT_WORD_RE.test(trimmed)) {
            return translateEffortWord(trimmed);
          }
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
          const exact = lookupExact(trimmed, 'modelPanel');
          if (exact) return exact;
        }
        if (config.modules.effortLabels) {
          if (EFFORT_WORD_RE.test(trimmed)) {
            return translateEffortWord(trimmed);
          }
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

      return null;
    }

    function translateAttrValue(raw, attrName, scope) {
      const trimmed = String(raw || '').trim();
      if (!trimmed) return null;

      if (scope === 'triggerLabel' && attrName === 'aria-label') {
        if (!config.modules.triggerLabel) return null;
        let m = TRIGGER_ARIA_RE.exec(trimmed);
        if (m) {
          const cur = translateTextForScope(m[1].trim(), 'triggerLabel') || m[1].trim();
          return `选择模型，当前：${cur}。适用于 /btw 及本轮之后发送的消息`;
        }
        m = TRIGGER_ARIA_SIMPLE_RE.exec(trimmed);
        if (m) {
          const cur = translateTextForScope(m[1].trim(), 'triggerLabel') || m[1].trim();
          return `选择模型，当前：${cur}`;
        }
      }

      if (scope === 'popupsAndDialogs' && attrName === 'aria-label') {
        if (!config.modules.popupsAndDialogs) return null;
        const pm = PERM_ARIA_RE.exec(trimmed);
        if (pm) {
          const modeZh = lookupExact(pm[1].trim(), 'popupsAndDialogs') || pm[1].trim();
          return `智能体权限预设，当前：${modeZh}`;
        }
      }

      return translateTextForScope(trimmed, scope);
    }

    function isIgnoredElement(el) {
      if (!el || el.nodeType !== 1) return true;
      if (IGNORED_TAGS.has(el.tagName)) return true;
      if (typeof el.closest === 'function' && el.closest(IGNORED_ANCESTOR_SEL)) return true;
      return false;
    }

    function recordUntranslated(trimmed, scope) {
      if (!trimmed || trimmed.length < 2 || trimmed.length > 120) return;
      if (!hasEnglishLetters(trimmed) || hasChinese(trimmed)) return;
      if (MODEL_PROPER_NOUN_RE.test(trimmed)) return;
      if (/^[\d\s%.,:/+-]+$/.test(trimmed)) return;
      const key = `${scope}::${trimmed}`;
      const prev = seenUntranslated.get(key);
      if (prev) {
        prev.count += 1;
        prev.lastSeen = Date.now();
      } else {
        if (seenUntranslated.size >= 80) {
          const firstKey = seenUntranslated.keys().next().value;
          if (firstKey) seenUntranslated.delete(firstKey);
        }
        seenUntranslated.set(key, {
          text: trimmed,
          scope,
          count: 1,
          lastSeen: Date.now(),
        });
      }
    }

    function processTextNode(node, scope) {
      if (!node || node.nodeType !== 3 || !node.isConnected) return;
      if (circuitBrokenNodes.has(node)) return;
      const parent = node.parentElement;
      if (!parent || isIgnoredElement(parent)) return;

      const cur = node.nodeValue || '';
      const meta = textMeta.get(node);

      // Already translated and untouched by React
      if (meta && meta.expected === cur) {
        // Re-check in case config/dictionary changed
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

      // Per-node oscillation circuit breaker if overwritten externally too rapidly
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
        recordUntranslated(trimmed, scope);
      }
    }

    function processElementAttrs(el, scope) {
      if (!el || el.nodeType !== 1 || !el.isConnected || isIgnoredElement(el)) return;
      const attrs = ['title', 'aria-label', 'placeholder'];
      let elMap = attrMeta.get(el);
      for (const attr of attrs) {
        if (!el.hasAttribute(attr)) continue;
        const cur = el.getAttribute(attr) || '';
        const rec = elMap && elMap.get(attr);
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
          elMap.set(attr, { original: cur, expected: tr });
          trackedAttrEls.add(el);
          el.setAttribute(attr, tr);
        }
      }
    }

    function translateSubtree(container, scope) {
      if (!container || container.nodeType !== 1 || !container.isConnected) return;
      if (isIgnoredElement(container)) return;

      processElementAttrs(container, scope);
      const walker = document.createTreeWalker(
        container,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
      );
      let n = walker.nextNode();
      while (n) {
        if (n.nodeType === 3) {
          processTextNode(n, scope);
        } else if (n.nodeType === 1) {
          if (!isIgnoredElement(n)) {
            processElementAttrs(n, scope);
          }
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
      if (USAGE_MARKER_RE.test(txt) || /^\s*Usage\b/i.test(txt)) {
        return 'usagePanel';
      }
      if (MODEL_MENU_MARKER_RE.test(txt)) {
        return 'modelPanel';
      }
      if (ENV_MENU_MARKER_RE.test(txt)) {
        return 'envSwitcher';
      }
      if (config.modules.popupsAndDialogs) {
        const role = el.getAttribute('role') || '';
        if (role === 'tooltip') return 'popupsAndDialogs';
        if (role === 'alertdialog' || (role === 'dialog' && !el.querySelector('#ag-cs-settings-sec, #ag-prism-settings-sec, #ag-muzh-plugin-settings') && txt.length < 700)) {
          return 'popupsAndDialogs';
        }
        if (role === 'listbox' || el.getAttribute('data-testid') === 'slash-command-menu') {
          return 'popupsAndDialogs';
        }
        if (POPUP_MENU_MARKER_RE.test(txt)) {
          return 'popupsAndDialogs';
        }
      }
      if (config.modules.sidebarMenu) {
        if (SIDEBAR_MENU_MARKER_RE.test(txt)) {
          return 'sidebarMenu';
        }
        if (
          (el.getAttribute('role') === 'menu' || (el.querySelector && el.querySelector('[role="menu"]'))) &&
          el.querySelector &&
          el.querySelector('[role="menuitem"]')
        ) {
          return 'sidebarMenu';
        }
      }
      // Small info tooltip for model badges (New / Leaving Soon / Notice)
      if (
        (el.getAttribute('role') === 'tooltip' || el.hasAttribute('data-hover-card-popup')) &&
        /\b(?:Orchestrator|Leaving Soon|Leaving on|removed from Antigravity|deprecated|preview|model|quota|limit)\b/i.test(txt)
      ) {
        return config.modules.popupsAndDialogs ? 'popupsAndDialogs' : 'modelPanel';
      }
      return null;
    }

    function collectScopedTargets(rootNode) {
      const targets = [];
      const seen = new Set();
      const add = (el, scope) => {
        if (!el || el.nodeType !== 1 || !el.isConnected || seen.has(el)) return;
        if (isIgnoredElement(el)) return;
        seen.add(el);
        targets.push({ el, scope });
      };

      const base = rootNode && rootNode.nodeType === 1 && rootNode.isConnected ? rootNode : document;

      // 1. Model selector panel(s)
      if (base !== document && base.matches && base.matches('[data-testid="model-selector-panel"]')) {
        add(base, 'modelPanel');
      }
      for (const p of base.querySelectorAll('[data-testid="model-selector-panel"]')) {
        add(p, 'modelPanel');
      }

      // 2. Model selector trigger(s)
      if (base !== document && base.matches && base.matches('[data-testid="model-selector-trigger"]')) {
        add(base, 'triggerLabel');
      }
      for (const t of base.querySelectorAll('[data-testid="model-selector-trigger"]')) {
        add(t, 'triggerLabel');
      }

      // 3. Usage popovers, Base UI portals, hover cards, submenus, tooltips, dialogs, listboxes
      const floatSel = '[data-base-ui-portal], [data-hover-card-popup], [data-floating-ui-portal], [role="menu"], [role="tooltip"], [role="dialog"], [role="alertdialog"], [role="listbox"], [data-testid="slash-command-menu"]';
      if (base !== document && base.matches && base.matches(floatSel)) {
        const sc = classifyPortalContainer(base);
        if (sc) add(base, sc);
      }
      for (const f of base.querySelectorAll(floatSel)) {
        // If this portal directly wraps model-selector-panel, let model-selector-panel handle itself unless it also has usage circle
        if (f.querySelector && f.querySelector('[data-testid="model-selector-panel"]')) {
          continue;
        }
        const sc = classifyPortalContainer(f);
        if (sc) add(f, sc);
      }

      // 4. Environment switcher button ("This Computer")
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

      // 5. Left sidebar section headers ("Projects", "Conversations")
      if (config.modules.sidebarMenu) {
        for (const hdr of base.querySelectorAll('[data-testid="sidebar-split"] [data-testid="section-header"], [data-testid="conversation-list-sidebar"] [data-testid="section-header"]')) {
          add(hdr, 'sidebarMenu');
        }
      }

      // 6. Permissions preset trigger, bottom composer action buttons & home suggested actions
      if (config.modules.popupsAndDialogs) {
        const permSel = '[data-testid="permissions-selector-trigger"], [data-testid="send-button"], [data-testid="revert-button"], [data-testid="media-overflow-menu"], [data-testid="suggested-actions-section"], button[aria-label="Add context"], button[aria-label="Record voice memo"]';
        if (base !== document && base.matches && base.matches(permSel)) {
          add(base, 'popupsAndDialogs');
        }
        for (const el of base.querySelectorAll(permSel)) {
          add(el, 'popupsAndDialogs');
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
      if (!config.enabled) {
        restoreAll();
        return;
      }
      applying = true;
      try {
        const rootsToScan = full || dirtyRoots.size === 0 ? [document] : [...dirtyRoots];
        dirtyRoots.clear();
        dirtyFull = false;

        const applied = new Set();
        for (const r of rootsToScan) {
          const targets = collectScopedTargets(r);
          for (const { el, scope } of targets) {
            if (applied.has(el)) continue;
            applied.add(el);
            translateSubtree(el, scope);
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
          const targets = collectScopedTargets(anchor);
          for (const { el, scope } of targets) {
            if (applied.has(el)) continue;
            applied.add(el);
            translateSubtree(el, scope);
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

    function resolveSyncAnchor(node) {
      if (!node) return null;
      const el = node.nodeType === 3 ? node.parentElement : node;
      if (!el || el.nodeType !== 1 || !el.isConnected) return null;
      if (isIgnoredElement(el)) return null;
      if (typeof el.closest === 'function') {
        const hit = el.closest(SYNC_ANCHOR_SEL);
        if (hit && !isIgnoredElement(hit)) return hit;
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
        const syncAnchors = new Set();
        for (const m of mutations) {
          if (m.type === 'characterData') {
            const a = resolveSyncAnchor(m.target);
            if (a) syncAnchors.add(a);
          } else if (m.type === 'childList') {
            const ta = resolveSyncAnchor(m.target);
            if (ta) syncAnchors.add(ta);
            for (const added of m.addedNodes) {
              if (added.nodeType === 1) {
                const aa = resolveSyncAnchor(added);
                if (aa) syncAnchors.add(aa);
              } else if (added.nodeType === 3 && added.parentElement) {
                const pa = resolveSyncAnchor(added.parentElement);
                if (pa) syncAnchors.add(pa);
              }
            }
          }
        }
        if (syncAnchors.size > 0) {
          // Pre-paint microtask synchronous flush: completes BEFORE the browser paints the frame
          runSyncPrePaintFlush(syncAnchors);
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }

    function onUserInteraction(ev) {
      if (destroyed || !config.enabled) return;
      const t = ev && ev.target;
      if (
        ev.type === 'contextmenu' ||
        (t &&
          typeof t.closest === 'function' &&
          t.closest(
            '[data-testid="model-selector-trigger"], [data-testid="model-selector-panel"], [data-base-ui-portal], [data-ag-muzh-env-btn], [data-testid="sidebar-split"], [data-testid="conversation-kebab"], [data-testid="project-header-actions"], [role="menu"]'
          ))
      ) {
        // Lightweight fallback safety scan for deferred portal mounts (primary translation happens pre-paint in MutationObserver)
        scheduleScan(null, true);
      }
    }

    document.addEventListener('pointerenter', onUserInteraction, true);
    document.addEventListener('click', onUserInteraction, true);
    document.addEventListener('contextmenu', onUserInteraction, true);

    startObserver();
    if (config.enabled) {
      runScan(true);
    }

    const api = {
      version: RUNTIME_VERSION,
      getBundleHash: () => bundleHash,
      getStatus: () => {
        pruneTracked();
        const prismI18n =
          root.__agPrismHostI18n && typeof root.__agPrismHostI18n.getStatus === 'function'
            ? root.__agPrismHostI18n.getStatus()
            : null;
        return {
          version: RUNTIME_VERSION,
          bundleHash,
          enabled: config.enabled,
          modules: { ...config.modules },
          dictionaryVersion: dictionary.version,
          customCount: Object.keys(config.customExact || {}).length,
          stats: { ...stats },
          untranslatedCount: seenUntranslated.size,
          prismCompatible: !prismI18n || !prismI18n.yielded,
          prismI18nStatus: prismI18n
            ? { active: prismI18n.active, yielded: prismI18n.yielded, reason: prismI18n.reason }
            : null,
        };
      },
      getUntranslated: () => {
        return [...seenUntranslated.values()].sort((a, b) => b.lastSeen - a.lastSeen);
      },
      clearUntranslated: () => {
        seenUntranslated.clear();
        return true;
      },
      setConfig: (nextConfig, nextDictionary, nextHash) => {
        if (destroyed) return false;
        restoreAll();
        if (nextConfig) config = normalizeConfig(nextConfig);
        if (nextDictionary) dictionary = normalizeDictionary(nextDictionary);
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
