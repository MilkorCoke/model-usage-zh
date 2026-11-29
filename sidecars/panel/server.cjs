#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

const PLUGIN_ID = 'model-usage-zh';
const SIDECAR_DIR = __dirname;
const PLUGIN_ROOT = path.resolve(SIDECAR_DIR, '..', '..');
const DATA_ASSET_DIR = path.join(PLUGIN_ROOT, 'data');
const RUNTIME_SCRIPT_PATH = path.join(PLUGIN_ROOT, 'runtime', 'dom-localizer.js');
const SETTINGS_UI_SCRIPT_PATH = path.join(PLUGIN_ROOT, 'runtime', 'plugin-settings-ui.js');
const BUILTIN_DICT_PATH = path.join(DATA_ASSET_DIR, 'dictionary.zh-CN.json');
const DEFAULT_CONFIG_PATH = path.join(DATA_ASSET_DIR, 'config.default.json');
const PLUGIN_JSON_PATH = path.join(PLUGIN_ROOT, 'plugin.json');
const UI_HTML_PATH = path.join(SIDECAR_DIR, 'ui.html');

const BIND_HOST = '127.0.0.1';
const DEFAULT_PORT = 8192;
const BRIDGE_BINDING_NAME = '__agMuzhBridgeSend';

const SYNCABLE_REL_FILES = [
  'plugin.json',
  'README.md',
  'assets/logo.svg',
  'data/dictionary.zh-CN.json',
  'data/config.default.json',
  'runtime/dom-localizer.js',
  'runtime/plugin-settings-ui.js',
  'skills/model-usage-zh/SKILL.md',
  'sidecars/panel/sidecar.json',
  'sidecars/panel/ui.html',
  'sidecars/panel/server.cjs',
];

function resolveAppDataDir() {
  const envDir = (process.env.ANTIGRAVITY_APP_DATA_DIR || '').trim();
  if (envDir) return envDir;
  return path.join(os.homedir(), '.gemini', 'antigravity');
}

function resolveSidecarDataDir() {
  const dir = path.join(resolveAppDataDir(), 'sidecar_data', PLUGIN_ID);
  try {
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  } catch {
    const fallback = path.join(os.tmpdir(), 'gemini', 'antigravity', 'sidecar_data', PLUGIN_ID);
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

function resolvePortFileCandidates() {
  const candidates = [];
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    candidates.push(path.join(appData, 'Antigravity', 'DevToolsActivePort'));
  } else if (process.platform === 'darwin') {
    candidates.push(path.join(os.homedir(), 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'));
  } else {
    const xdg = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
    candidates.push(path.join(xdg, 'Antigravity', 'DevToolsActivePort'));
  }
  candidates.push(path.join(resolveAppDataDir(), 'DevToolsActivePort'));
  return [...new Set(candidates)];
}

function discoverCdpPort() {
  for (const filePath of resolvePortFileCandidates()) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const port = Number.parseInt(lines[0] || '', 10);
      if (Number.isFinite(port) && port > 0 && port < 65536) {
        return { port, portFile: filePath, browserPath: lines[1] || '' };
      }
    } catch {}
  }
  return { port: null, portFile: resolvePortFileCandidates()[0] || '', browserPath: '' };
}

function isEligibleTarget(target) {
  if (!target || target.type !== 'page' || !target.webSocketDebuggerUrl) return false;
  const url = String(target.url || '').trim();
  const title = String(target.title || '').trim();
  if (!url) return false;
  const lowUrl = url.toLowerCase();
  if (
    lowUrl.startsWith('devtools://') ||
    lowUrl.startsWith('data:') ||
    lowUrl.startsWith('about:') ||
    lowUrl.startsWith('chrome:') ||
    lowUrl.startsWith('chrome-extension:') ||
    lowUrl.startsWith('edge:') ||
    lowUrl.startsWith('blob:') ||
    lowUrl.startsWith('plugin:')
  ) {
    return false;
  }
  if (/^(?:untitled|launchpad)$/i.test(title) || /\/launchpad(?:\.html)?(?:[?#]|$)/i.test(lowUrl)) {
    return false;
  }
  if (lowUrl.startsWith('vscode-file://') || lowUrl.startsWith('app://')) return true;
  if (lowUrl.startsWith('file://')) {
    return /workbench|antigravity/i.test(lowUrl) || /\bantigravity\b/i.test(title);
  }
  const m = /^(https?):\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(\/[^?#]*)?(?:[?#]|$)/i.exec(url);
  if (!m) return false;
  const pathname = (m[3] || '/').toLowerCase();
  if (/^\/(?:viewer(?:\/|$)|sandbox(?:\/|$)|stream(?:\/|$)|api(?:\/|$))/.test(pathname)) {
    return false;
  }
  if (/\bantigravity\b/i.test(title)) return true;
  if (m[1].toLowerCase() === 'https' && (!title || /^127\.0\.0\.1(?::\d+)?/.test(title))) return true;
  return false;
}

function readJsonSafe(filePath, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeFileAtomicSync(filePath, content) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, content, 'utf8');
  try {
    fs.renameSync(tmp, filePath);
  } catch {
    fs.copyFileSync(tmp, filePath);
    try { fs.unlinkSync(tmp); } catch {}
  }
}

function writeJsonAtomicSync(filePath, obj) {
  writeFileAtomicSync(filePath, `${JSON.stringify(obj, null, 2)}\n`);
}

function sha256Text(text) {
  return crypto.createHash('sha256').update(String(text || ''), 'utf8').digest('hex');
}

function sha256FileSafe(filePath) {
  try {
    return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
  } catch {
    return null;
  }
}

function isHostPluginEnabled(pluginId, rawCfg) {
  if (!rawCfg || typeof rawCfg !== 'object') return true;
  if (rawCfg.plugins && typeof rawCfg.plugins === 'object' && !Array.isArray(rawCfg.plugins)) {
    const entry = rawCfg.plugins[pluginId];
    if (entry && typeof entry === 'object' && entry.enabled === false) return false;
  }
  const disabledList =
    rawCfg.disabledPlugins ||
    rawCfg.disabled_plugins ||
    rawCfg.plugins?.disabled ||
    rawCfg.customizations?.disabledPlugins ||
    null;
  if (Array.isArray(disabledList)) {
    return !disabledList.some((item) => {
      const s = String(item || '').trim().toLowerCase();
      return s === pluginId || s.endsWith(`/${pluginId}`) || s.endsWith(`\\${pluginId}`);
    });
  }
  if (disabledList && typeof disabledList === 'object') {
    if (disabledList[pluginId] === true) return false;
  }
  return true;
}

function isPluginEnabledInHostConfig() {
  const cfgPath = path.join(os.homedir(), '.gemini', 'config', 'config.json');
  const raw = readJsonSafe(cfgPath, null);
  return isHostPluginEnabled(PLUGIN_ID, raw);
}

const KNOWN_I18N_PLUGIN_IDS = new Set([
  'obsidian-prism',
  'antigravity-zh',
  'antigravity-i18n',
  'antigravity-chinese',
  'agy-zh',
  'agy-i18n',
]);
const I18N_PLUGIN_ID_RE = /(?:^|[-_])(?:i18n|zh[-_]?cn|chinese|l10n|zh)$/i;

function detectConflictingHostPlugins() {
  const results = [];
  const pluginsDir = path.join(os.homedir(), '.gemini', 'config', 'plugins');
  const cfgPath = path.join(os.homedir(), '.gemini', 'config', 'config.json');
  const rawCfg = readJsonSafe(cfgPath, null);

  let dirs = [];
  try {
    dirs = fs.readdirSync(pluginsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return results;
  }

  for (const dirName of dirs) {
    if (dirName === PLUGIN_ID) continue;
    const manifestPath = path.join(pluginsDir, dirName, 'plugin.json');
    const manifest = readJsonSafe(manifestPath, null);
    const id = String(manifest?.name || dirName).trim();
    if (id === PLUGIN_ID) continue;
    const displayName = String(manifest?.displayName || manifest?.name || dirName).trim();
    const isKnown = KNOWN_I18N_PLUGIN_IDS.has(id.toLowerCase()) || KNOWN_I18N_PLUGIN_IDS.has(dirName.toLowerCase());
    // Only match explicit i18n plugin IDs/names — NEVER scan description text (avoids false positives on CoT/UI plugins that merely mention "汉化" compatibility)
    const hasIdHint = I18N_PLUGIN_ID_RE.test(id) || I18N_PLUGIN_ID_RE.test(dirName);
    if (!isKnown && !hasIdHint) continue;
    const enabled = isHostPluginEnabled(dirName, rawCfg) && isHostPluginEnabled(id, rawCfg);
    results.push({
      id: dirName,
      displayName,
      version: String(manifest?.version || ''),
      enabled,
      reason: isKnown ? '内置界面汉化功能' : '检测到汉化/i18n 插件 ID 特征',
    });
  }
  return results;
}

function readRequestBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function execFileAsync(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 15000, windowsHide: true, ...opts }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        code: err ? err.code || 1 : 0,
        stdout: String(stdout || '').trim(),
        stderr: String(stderr || '').trim(),
        error: err ? err.message : '',
      });
    });
  });
}

class CdpSession {
  constructor(ws, target) {
    this.ws = ws;
    this.target = target;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
    this.onClose = null;

    ws.addEventListener('message', (evt) => {
      let msg;
      try {
        msg = JSON.parse(evt.data);
      } catch {
        return;
      }
      if (msg.method) {
        const list = this.listeners.get(msg.method);
        if (list) {
          for (const cb of list) {
            try { cb(msg.params); } catch {}
          }
        }
        return;
      }
      const p = msg.id && this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    });

    const handleClose = (reason) => {
      if (this.closed) return;
      this.closed = true;
      for (const p of this.pending.values()) {
        clearTimeout(p.timer);
        p.reject(new Error(reason || 'CDP closed'));
      }
      this.pending.clear();
      if (this.onClose) {
        try { this.onClose(); } catch {}
      }
    };
    ws.addEventListener('close', () => handleClose('CDP socket closed'));
    ws.addEventListener('error', () => handleClose('CDP socket error'));
  }

  static connect(target, timeoutMs = 3000) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(target.webSocketDebuggerUrl);
      const timer = setTimeout(() => {
        try { ws.close(); } catch {}
        reject(new Error('CDP connect timeout'));
      }, timeoutMs);
      if (timer.unref) timer.unref();
      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve(new CdpSession(ws, target));
      }, { once: true });
      ws.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new Error('CDP connect error'));
      }, { once: true });
    });
  }

  on(method, cb) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(cb);
  }

  send(method, params = {}, timeoutMs = 5000) {
    if (this.closed) return Promise.reject(new Error('CDP closed'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP ${method} timeout`));
      }, timeoutMs);
      if (timer.unref) timer.unref();
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  async evalJson(expression, timeoutMs = 5000) {
    const res = await this.send(
      'Runtime.evaluate',
      { expression, awaitPromise: false, returnByValue: true },
      timeoutMs
    );
    if (res && res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || 'Runtime.evaluate exception');
    }
    return res?.result?.value;
  }

  close() {
    if (this.closed) return;
    try { this.ws.close(); } catch {}
  }
}

class ModelUsageZhServer {
  constructor() {
    this.dataDir = resolveSidecarDataDir();
    this.configPath = path.join(this.dataDir, 'config.json');
    this.backupsDir = path.join(this.dataDir, 'backups');
    fs.mkdirSync(this.backupsDir, { recursive: true });

    const envPort = Number.parseInt(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT || '', 10);
    this.port = Number.isFinite(envPort) && envPort > 0 ? envPort : DEFAULT_PORT;
    this.token =
      process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN ??
      process.env.ANTIGRAVITY_SIDECAR_AUTH_TOKEN ??
      process.env.ANTIGRAVITY_SIDECAR_WEB_TOKEN ??
      '';

    this.logs = [];
    this.sessions = new Map(); // targetId -> { session, target, lastStatus, lastInjectedHash, lastError }
    this.cdpInfo = { port: null, portFile: '', lastCheckedAt: 0, error: '' };
    this.config = this.loadConfig();
    this.syncTimer = null;
    this.syncRunning = false;
    this.shuttingDown = false;
    this.server = null;
  }

  log(level, message) {
    const line = { ts: new Date().toISOString(), level, message: String(message || '') };
    this.logs.push(line);
    if (this.logs.length > 120) this.logs.shift();
  }

  readPluginMeta() {
    return readJsonSafe(PLUGIN_JSON_PATH, { name: PLUGIN_ID, displayName: '模型与用量汉化', version: '1.0.0' });
  }

  readDefaultConfig() {
    const raw = readJsonSafe(DEFAULT_CONFIG_PATH, {});
    return {
      enabled: raw.enabled !== false,
      modules: {
        modelPanel: raw.modules?.modelPanel !== false,
        effortLabels: raw.modules?.effortLabels !== false,
        usagePanel: raw.modules?.usagePanel !== false,
        triggerLabel: raw.modules?.triggerLabel !== false,
        envSwitcher: raw.modules?.envSwitcher !== false,
        sidebarMenu: raw.modules?.sidebarMenu !== false,
        popupsAndDialogs: raw.modules?.popupsAndDialogs !== false,
      },
      update: {
        sourceDir: String(raw.update?.sourceDir || ''),
        remoteDictionaryUrl: String(raw.update?.remoteDictionaryUrl || ''),
      },
      customExact: raw.customExact && typeof raw.customExact === 'object' ? { ...raw.customExact } : {},
      pollIntervalMs: Number.isFinite(raw.pollIntervalMs) ? raw.pollIntervalMs : 3000,
    };
  }

  normalizeConfig(raw) {
    const def = this.readDefaultConfig();
    const src = raw && typeof raw === 'object' ? raw : {};
    const m = src.modules && typeof src.modules === 'object' ? src.modules : {};
    const u = src.update && typeof src.update === 'object' ? src.update : {};
    const customExact = {};
    if (src.customExact && typeof src.customExact === 'object') {
      for (const [k, v] of Object.entries(src.customExact)) {
        const key = String(k || '').trim();
        const val = String(v || '').trim();
        if (key && val) customExact[key] = val;
      }
    }
    const cp = ['smart', 'full', 'yieldAll'].includes(src.conflictPolicy)
      ? src.conflictPolicy
      : (['smart', 'full', 'yieldAll'].includes(def.conflictPolicy) ? def.conflictPolicy : 'smart');
    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : def.enabled,
      conflictPolicy: cp,
      modules: {
        fullUi: typeof m.fullUi === 'boolean' ? m.fullUi : (def.modules.fullUi !== false),
        modelPanel: typeof m.modelPanel === 'boolean' ? m.modelPanel : def.modules.modelPanel,
        effortLabels: typeof m.effortLabels === 'boolean' ? m.effortLabels : def.modules.effortLabels,
        usagePanel: typeof m.usagePanel === 'boolean' ? m.usagePanel : def.modules.usagePanel,
        triggerLabel: typeof m.triggerLabel === 'boolean' ? m.triggerLabel : def.modules.triggerLabel,
        envSwitcher: typeof m.envSwitcher === 'boolean' ? m.envSwitcher : def.modules.envSwitcher,
        sidebarMenu: typeof m.sidebarMenu === 'boolean' ? m.sidebarMenu : def.modules.sidebarMenu,
        popupsAndDialogs: typeof m.popupsAndDialogs === 'boolean' ? m.popupsAndDialogs : def.modules.popupsAndDialogs,
      },
      update: {
        sourceDir: typeof u.sourceDir === 'string' ? u.sourceDir.trim() : def.update.sourceDir,
        remoteDictionaryUrl: typeof u.remoteDictionaryUrl === 'string' ? u.remoteDictionaryUrl.trim() : def.update.remoteDictionaryUrl,
      },
      customExact,
      pollIntervalMs: Number.isFinite(src.pollIntervalMs) && src.pollIntervalMs >= 1000 ? src.pollIntervalMs : def.pollIntervalMs,
    };
  }

  loadConfig() {
    const existing = readJsonSafe(this.configPath, null);
    const cfg = this.normalizeConfig(existing);
    if (!existing) {
      try { writeJsonAtomicSync(this.configPath, cfg); } catch {}
    }
    return cfg;
  }

  saveConfig(nextConfig) {
    this.config = this.normalizeConfig(nextConfig);
    writeJsonAtomicSync(this.configPath, this.config);
    return this.config;
  }

  loadDictionary() {
    const dict = readJsonSafe(BUILTIN_DICT_PATH, null);
    if (!dict || typeof dict !== 'object' || !dict.sections) {
      throw new Error('内置词典文件缺失或格式无效 (data/dictionary.zh-CN.json)');
    }
    return dict;
  }

  buildRuntimeBundle() {
    const runtimeSrc = fs.readFileSync(RUNTIME_SCRIPT_PATH, 'utf8');
    const settingsUiSrc = fs.existsSync(SETTINGS_UI_SCRIPT_PATH)
      ? fs.readFileSync(SETTINGS_UI_SCRIPT_PATH, 'utf8')
      : '';
    const dictionary = this.loadDictionary();
    const pluginMeta = this.readPluginMeta();
    const hostConflicts = detectConflictingHostPlugins();
    const bundleHash = sha256Text(
      `${runtimeSrc}\n::${settingsUiSrc}\n::${JSON.stringify(dictionary)}\n::${JSON.stringify(this.config)}\n::${JSON.stringify(hostConflicts)}\n::${pluginMeta.version || ''}`
    ).slice(0, 16);
    const payload = {
      config: this.config,
      dictionary,
      hostConflicts,
      bundleHash,
      pluginMeta: {
        id: PLUGIN_ID,
        name: pluginMeta.displayName || pluginMeta.name || PLUGIN_ID,
        version: pluginMeta.version || '2.0.0',
      },
    };
    const expr = `(() => {
      ${runtimeSrc}
      ${settingsUiSrc}
      if (typeof window.__agModelUsageZhFactory !== 'function') {
        return { error: 'factory missing' };
      }
      const inst = window.__agModelUsageZhFactory(${JSON.stringify(payload)});
      if (typeof window.__agModelUsageZhUiFactory === 'function') {
        try { window.__agModelUsageZhUiFactory(${JSON.stringify(payload)}); } catch {}
      }
      return inst ? inst.getStatus() : null;
    })()`;
    return { bundleHash, payload, expr, dictionary, hostConflicts };
  }

  async ensurePreloadScript(entry, expr, bundleHash) {
    if (!entry || !entry.session || entry.session.closed) return;
    if (entry.preloadHash === bundleHash && entry.preloadScriptId) return;
    try {
      if (entry.preloadScriptId) {
        await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry.preloadScriptId }, 2000).catch(() => {});
        entry.preloadScriptId = '';
      }
      const res = await entry.session.send('Page.addScriptToEvaluateOnNewDocument', { source: expr }, 2500);
      if (res && res.identifier) {
        entry.preloadScriptId = res.identifier;
        entry.preloadHash = bundleHash;
      }
    } catch {}
  }

  async injectIntoSession(entry, force = false) {
    if (!entry || !entry.session || entry.session.closed) return null;
    const { bundleHash, payload, expr } = this.buildRuntimeBundle();

    // Always keep document-start preload script up to date for zero-flicker reload/navigation
    void this.ensurePreloadScript(entry, expr, bundleHash);

    if (!force) {
      try {
        const curStatus = await entry.session.evalJson(
          `window.__agModelUsageZh && typeof window.__agModelUsageZh.getStatus === 'function' ? window.__agModelUsageZh.getStatus() : null`
        );
        if (curStatus && curStatus.bundleHash === bundleHash) {
          entry.lastStatus = curStatus;
          entry.lastInjectedHash = bundleHash;
          entry.lastError = '';
          return curStatus;
        }
        if (curStatus && curStatus.version === payload.pluginMeta.version && typeof curStatus.enabled === 'boolean') {
          const hasUi = await entry.session.evalJson(`Boolean(window.__agModelUsageZhUi)`).catch(() => false);
          if (hasUi) {
            const updated = await entry.session.evalJson(
              `window.__agModelUsageZh.setConfig(${JSON.stringify(payload.config)}, ${JSON.stringify(payload.dictionary)}, ${JSON.stringify(bundleHash)}, ${JSON.stringify(payload.hostConflicts)})`
            );
            await entry.session.evalJson(
              `window.__agModelUsageZhUi?.syncConfig?.(${JSON.stringify(payload.config)}, ${JSON.stringify(payload.pluginMeta)}, ${JSON.stringify(updated?.conflict || null)})`
            ).catch(() => {});
            if (updated && updated.bundleHash === bundleHash) {
              entry.lastStatus = updated;
              entry.lastInjectedHash = bundleHash;
              entry.lastError = '';
              return updated;
            }
          }
        }
      } catch {}
    }

    const status = await entry.session.evalJson(expr, 6000);
    entry.lastStatus = status;
    entry.lastInjectedHash = bundleHash;
    entry.lastError = '';
    return status;
  }

  async teardownAllPages() {
    const tasks = [];
    for (const entry of this.sessions.values()) {
      if (entry.session && !entry.session.closed) {
        tasks.push(
          entry.session
            .evalJson(
              `(() => { try { window.__agModelUsageZhUi?.destroy?.(); } catch {} try { window.__agModelUsageZh?.destroy?.(); } catch {} return true; })()`,
              2000
            )
            .catch(() => false)
        );
      }
    }
    await Promise.all(tasks);
  }

  async handleBridgeAction(action, payload = {}) {
    if (action === 'getStatus') {
      return this.buildStatusPayload();
    }
    if (action === 'saveConfig') {
      const merged = {
        ...this.config,
        ...(payload || {}),
        modules: { ...this.config.modules, ...(payload?.modules || {}) },
        update: { ...this.config.update, ...(payload?.update || {}) },
        customExact: payload?.customExact !== undefined ? payload.customExact : this.config.customExact,
      };
      this.saveConfig(merged);
      await this.pushConfigToAll(false);
      this.log('info', `通过插件页保存配置 (enabled=${this.config.enabled})`);
      return this.buildStatusPayload();
    }
    if (action === 'resetConfig') {
      this.createBackupSnapshot('before-reset-config');
      const def = this.readDefaultConfig();
      const next = payload?.keepCustomDict
        ? { ...def, customExact: { ...this.config.customExact } }
        : def;
      this.saveConfig(next);
      await this.pushConfigToAll(false);
      this.log('info', payload?.keepCustomDict ? '已一键重置开关配置（保留自定义词典）' : '已一键重置全部配置与自定义词典');
      return { ok: true, status: this.buildStatusPayload(), backups: this.listBackups() };
    }
    if (action === 'getDictionary') {
      return {
        dictionary: this.loadDictionary(),
        customExact: this.config.customExact,
        untranslated: await this.collectUntranslated(),
      };
    }
    if (action === 'updateCustomDict') {
      const nextCustom = { ...this.config.customExact };
      if (payload?.action === 'set' && payload.key && payload.value) {
        nextCustom[String(payload.key).trim()] = String(payload.value).trim();
      } else if (payload?.action === 'delete' && payload.key) {
        delete nextCustom[String(payload.key).trim()];
      } else if (payload?.action === 'merge' && payload.entries && typeof payload.entries === 'object') {
        for (const [k, v] of Object.entries(payload.entries)) {
          const kk = String(k || '').trim();
          const vv = String(v || '').trim();
          if (kk && vv) nextCustom[kk] = vv;
        }
      }
      this.saveConfig({ ...this.config, customExact: nextCustom });
      await this.pushConfigToAll(false);
      this.log('info', `自定义词典已更新（共 ${Object.keys(this.config.customExact).length} 条）`);
      return {
        ok: true,
        customExact: this.config.customExact,
        untranslated: await this.collectUntranslated(),
        status: this.buildStatusPayload(),
      };
    }
    if (action === 'clearUntranslated') {
      for (const entry of this.sessions.values()) {
        if (!entry.session || entry.session.closed) continue;
        await entry.session.evalJson(`window.__agModelUsageZh?.clearUntranslated?.()`).catch(() => {});
      }
      return { ok: true, untranslated: [] };
    }
    if (action === 'diagnose') {
      return await this.runDiagnostics();
    }
    if (action === 'repair') {
      const mode = payload?.mode || 'reinject';
      if (mode === 'reset-config') {
        this.createBackupSnapshot('before-reset-config');
        this.saveConfig(this.readDefaultConfig());
        await this.pushConfigToAll(false);
      } else if (mode === 'reset-custom-dict') {
        this.createBackupSnapshot('before-reset-custom-dict');
        this.saveConfig({ ...this.config, customExact: {} });
        await this.pushConfigToAll(false);
      } else {
        // Re-inject localization runtime cleanly without unmounting the settings UI if active
        for (const entry of this.sessions.values()) {
          if (entry.session && !entry.session.closed) {
            await entry.session.evalJson(`window.__agModelUsageZh?.destroy?.()`).catch(() => {});
          }
        }
        await this.pushConfigToAll(true);
      }
      this.log('info', `通过插件页执行修复 (${mode})`);
      return { ok: true, mode, diagnostics: await this.runDiagnostics(), status: this.buildStatusPayload() };
    }
    if (action === 'checkUpdate') {
      if (payload?.sourceDir !== undefined || payload?.remoteDictionaryUrl !== undefined) {
        this.saveConfig({
          ...this.config,
          update: {
            sourceDir: payload.sourceDir !== undefined ? String(payload.sourceDir).trim() : this.config.update.sourceDir,
            remoteDictionaryUrl:
              payload.remoteDictionaryUrl !== undefined
                ? String(payload.remoteDictionaryUrl).trim()
                : this.config.update.remoteDictionaryUrl,
          },
        });
      }
      return await this.checkUpdate(payload?.mode || 'local');
    }
    if (action === 'applyUpdate') {
      if (payload?.sourceDir !== undefined || payload?.remoteDictionaryUrl !== undefined) {
        this.saveConfig({
          ...this.config,
          update: {
            sourceDir: payload.sourceDir !== undefined ? String(payload.sourceDir).trim() : this.config.update.sourceDir,
            remoteDictionaryUrl:
              payload.remoteDictionaryUrl !== undefined
                ? String(payload.remoteDictionaryUrl).trim()
                : this.config.update.remoteDictionaryUrl,
          },
        });
      }
      const res = await this.applyUpdate({ mode: payload?.mode || 'local', gitPull: Boolean(payload?.gitPull) });
      return { ...res, status: this.buildStatusPayload(), backups: this.listBackups() };
    }
    if (action === 'listBackups') {
      return { backups: this.listBackups() };
    }
    if (action === 'rollbackBackup') {
      const res = await this.rollbackBackup(payload?.backupId);
      return { ...res, status: this.buildStatusPayload(), backups: this.listBackups() };
    }
    throw new Error(`未知操作: ${action}`);
  }

  attachSessionBridge(entry) {
    const { session } = entry;
    session.on('Runtime.bindingCalled', (params) => {
      if (!params || params.name !== BRIDGE_BINDING_NAME) return;
      let req;
      try {
        req = JSON.parse(params.payload || '{}');
      } catch {
        return;
      }
      const reqId = String(req.reqId || '');
      if (!reqId) return;
      void this.handleBridgeAction(req.action, req.payload)
        .then((data) => {
          if (session.closed) return;
          return session.evalJson(
            `window.__agMuzhBridgeResolve && window.__agMuzhBridgeResolve(${JSON.stringify({ reqId, ok: true, data })})`
          );
        })
        .catch((err) => {
          if (session.closed) return;
          return session.evalJson(
            `window.__agMuzhBridgeResolve && window.__agMuzhBridgeResolve(${JSON.stringify({
              reqId,
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            })})`
          );
        })
        .catch(() => {});
    });
  }

  async syncPages(forceReinject = false) {
    if (this.syncRunning || this.shuttingDown) return;
    this.syncRunning = true;
    try {
      if (!isPluginEnabledInHostConfig()) {
        await this.teardownAllPages();
        return;
      }

      const disc = discoverCdpPort();
      this.cdpInfo.port = disc.port;
      this.cdpInfo.portFile = disc.portFile;
      this.cdpInfo.lastCheckedAt = Date.now();
      if (!disc.port) {
        this.cdpInfo.error = '未找到 Antigravity DevToolsActivePort 文件';
        return;
      }

      let rawTargets;
      try {
        const res = await fetch(`http://127.0.0.1:${disc.port}/json/list`, {
          signal: AbortSignal.timeout(2500),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        rawTargets = await res.json();
        this.cdpInfo.error = '';
      } catch (err) {
        this.cdpInfo.error = `无法连接 CDP 端口 ${disc.port}: ${err.message}`;
        return;
      }

      const eligible = Array.isArray(rawTargets) ? rawTargets.filter(isEligibleTarget) : [];
      const activeIds = new Set(eligible.map((t) => t.id));

      for (const [id, entry] of this.sessions.entries()) {
        if (!activeIds.has(id) || entry.session.closed) {
          entry.session.close();
          this.sessions.delete(id);
        }
      }

      for (const target of eligible) {
        let entry = this.sessions.get(target.id);
        if (!entry || entry.session.closed) {
          try {
            const session = await CdpSession.connect(target, 3000);
            entry = {
              session,
              target,
              lastStatus: null,
              lastInjectedHash: '',
              lastError: '',
            };
            session.onClose = () => {
              if (this.sessions.get(target.id) === entry) {
                this.sessions.delete(target.id);
              }
            };
            this.sessions.set(target.id, entry);
            this.attachSessionBridge(entry);
            try {
              await session.send('Runtime.enable', {}, 2500);
              await session.send('Runtime.addBinding', { name: BRIDGE_BINDING_NAME }, 2500);
            } catch {}
            try {
              await session.send('Page.enable', {}, 2500);
              session.on('Page.loadEventFired', () => {
                setTimeout(() => {
                  void session.send('Runtime.addBinding', { name: BRIDGE_BINDING_NAME }, 2500).catch(() => {});
                  void this.injectIntoSession(entry, true).catch(() => {});
                }, 250);
              });
            } catch {}
            this.log('info', `已连接窗口: ${target.title || target.id}`);
          } catch (err) {
            this.log('warn', `连接窗口失败 (${target.id}): ${err.message}`);
            continue;
          }
        } else {
          entry.target = target;
        }

        try {
          await this.injectIntoSession(entry, forceReinject);
        } catch (err) {
          entry.lastError = err.message;
          this.log('error', `注入失败 (${target.title || target.id}): ${err.message}`);
        }
      }
    } finally {
      this.syncRunning = false;
    }
  }

  async pushConfigToAll(forceReinject = false) {
    await this.syncPages(forceReinject);
    const results = [];
    for (const entry of this.sessions.values()) {
      try {
        const st = await this.injectIntoSession(entry, forceReinject);
        results.push({ id: entry.target.id, title: entry.target.title, ok: true, status: st });
      } catch (err) {
        entry.lastError = err.message;
        results.push({ id: entry.target.id, title: entry.target.title, ok: false, error: err.message });
      }
    }
    return results;
  }

  async collectUntranslated() {
    const merged = new Map();
    for (const entry of this.sessions.values()) {
      if (!entry.session || entry.session.closed) continue;
      try {
        const list = await entry.session.evalJson(
          `window.__agModelUsageZh && window.__agModelUsageZh.getUntranslated ? window.__agModelUsageZh.getUntranslated() : []`
        );
        if (Array.isArray(list)) {
          for (const item of list) {
            const key = `${item.scope}::${item.text}`;
            const prev = merged.get(key);
            if (!prev || item.lastSeen > prev.lastSeen) {
              merged.set(key, {
                text: item.text,
                scope: item.scope,
                route: item.route || '/',
                role: item.role || 'text',
                count: (prev ? prev.count : 0) + (item.count || 1),
                lastSeen: item.lastSeen || Date.now(),
              });
            }
          }
        }
      } catch {}
    }
    return [...merged.values()].sort((a, b) => b.lastSeen - a.lastSeen);
  }

  async runDiagnostics() {
    const checks = [];
    const disc = discoverCdpPort();
    checks.push({
      id: 'port-file',
      title: 'DevToolsActivePort 发现',
      status: disc.port ? 'ok' : 'fail',
      detail: disc.port ? `已定位端口 ${disc.port} (${disc.portFile})` : `未找到端口文件 (${disc.portFile})`,
    });

    await this.syncPages(false);

    const targetCount = this.sessions.size;
    checks.push({
      id: 'cdp-targets',
      title: 'Antigravity 主窗口连接',
      status: targetCount > 0 ? 'ok' : 'fail',
      detail: targetCount > 0
        ? `已挂载 ${targetCount} 个主窗口`
        : (this.cdpInfo.error || '未发现可挂载的 Antigravity 页面窗口'),
    });

    let runtimeOk = 0;
    let prismCompatible = true;
    let prismNote = '未检测到 Obsidian Prism 或与其完全兼容';
    let expectedHash = '';
    try {
      expectedHash = this.buildRuntimeBundle().bundleHash;
    } catch {}

    for (const entry of this.sessions.values()) {
      try {
        const st = await entry.session.evalJson(
          `window.__agModelUsageZh && window.__agModelUsageZh.getStatus ? window.__agModelUsageZh.getStatus() : null`
        );
        entry.lastStatus = st;
        if (st && st.bundleHash === expectedHash) runtimeOk += 1;
        if (st && st.prismCompatible === false) {
          prismCompatible = false;
          prismNote = `检测到 Obsidian Prism host-i18n 已退让 (reason=${st.prismI18nStatus?.reason || 'unknown'})`;
        } else if (st && st.prismI18nStatus) {
          prismNote = `Obsidian Prism host-i18n 正常运行中 (active=${st.prismI18nStatus.active}, yielded=${st.prismI18nStatus.yielded})`;
        }
      } catch {}
    }

    checks.push({
      id: 'runtime-hash',
      title: '运行时脚本注入与哈希校验',
      status: targetCount > 0 && runtimeOk === targetCount ? 'ok' : targetCount > 0 ? 'warn' : 'fail',
      detail: targetCount > 0
        ? `${runtimeOk}/${targetCount} 个窗口运行最新脚本 (hash: ${expectedHash})`
        : '无已连接窗口',
    });

    let dictOk = false;
    let dictCount = 0;
    let dictVer = '';
    try {
      const dict = this.loadDictionary();
      dictVer = dict.dictionaryVersion || '1.0.0';
      for (const sec of Object.values(dict.sections || {})) {
        if (sec && typeof sec === 'object') dictCount += Object.keys(sec).length;
      }
      dictOk = dictCount > 0;
    } catch (err) {
      dictVer = err.message;
    }
    checks.push({
      id: 'dictionary',
      title: '内置与自定义词典完整性',
      status: dictOk ? 'ok' : 'fail',
      detail: dictOk
        ? `内置词典 v${dictVer}（${dictCount} 条精确规则 + 动态正则），自定义覆盖 ${Object.keys(this.config.customExact || {}).length} 条`
        : `词典异常: ${dictVer}`,
    });

    const hostConflicts = detectConflictingHostPlugins();
    const enabledConflicts = hostConflicts.filter((p) => p.enabled);
    checks.push({
      id: 'i18n-conflict',
      title: '第三方汉化插件冲突与智能让路',
      status: enabledConflicts.length > 0 && this.config.conflictPolicy === 'full' ? 'warn' : 'ok',
      detail: enabledConflicts.length > 0
        ? `检测到已启用的其他汉化插件：${enabledConflicts.map((p) => p.displayName || p.id).join('、')}（当前策略：${this.config.conflictPolicy === 'smart' ? '智能让路协同' : this.config.conflictPolicy === 'yieldAll' ? '遇冲突暂停' : '强制全接管'}）`
        : (hostConflicts.length > 0
          ? `已安装但未启用的其他汉化插件：${hostConflicts.map((p) => p.displayName || p.id).join('、')}；当前全界面零闪烁汉化独占运行`
          : '未检测到其他汉化插件，当前全界面零闪烁汉化独占运行'),
    });

    checks.push({
      id: 'prism-compat',
      title: 'Obsidian Prism 共存与反向还原防护',
      status: prismCompatible ? 'ok' : 'warn',
      detail: prismNote,
    });

    const srcDir = this.config.update.sourceDir;
    const srcExists = Boolean(srcDir && fs.existsSync(path.join(srcDir, 'plugin.json')));
    checks.push({
      id: 'update-source',
      title: '本地更新源状态',
      status: srcExists ? 'ok' : 'warn',
      detail: srcExists
        ? `本地源可用: ${srcDir}`
        : (srcDir ? `本地源不存在或缺少 plugin.json: ${srcDir}` : '尚未配置本地更新源路径'),
    });

    return {
      checkedAt: new Date().toISOString(),
      overall: checks.some((c) => c.status === 'fail') ? 'fail' : checks.some((c) => c.status === 'warn') ? 'warn' : 'ok',
      checks,
    };
  }

  createBackupSnapshot(reason = 'manual') {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const id = `${stamp}_${reason.replace(/[^a-z0-9_-]/gi, '')}`;
    const snapDir = path.join(this.backupsDir, id);
    fs.mkdirSync(snapDir, { recursive: true });

    const files = [];
    for (const rel of SYNCABLE_REL_FILES) {
      const src = path.join(PLUGIN_ROOT, rel);
      if (!fs.existsSync(src)) continue;
      const dst = path.join(snapDir, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
      files.push(rel);
    }
    if (fs.existsSync(this.configPath)) {
      fs.copyFileSync(this.configPath, path.join(snapDir, 'user-config.json'));
    }

    const meta = {
      id,
      reason,
      createdAt: new Date().toISOString(),
      pluginVersion: this.readPluginMeta().version || '1.0.0',
      files,
    };
    writeJsonAtomicSync(path.join(snapDir, 'snapshot.json'), meta);

    // Keep latest 15 backups
    const all = this.listBackups();
    if (all.length > 15) {
      for (const old of all.slice(15)) {
        try { fs.rmSync(path.join(this.backupsDir, old.id), { recursive: true, force: true }); } catch {}
      }
    }
    return meta;
  }

  listBackups() {
    try {
      const entries = fs.readdirSync(this.backupsDir, { withFileTypes: true }).filter((d) => d.isDirectory());
      const out = [];
      for (const d of entries) {
        const meta = readJsonSafe(path.join(this.backupsDir, d.name, 'snapshot.json'), null);
        if (meta) out.push(meta);
      }
      return out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    } catch {
      return [];
    }
  }

  async rollbackBackup(backupId) {
    if (!backupId || /[\\/]|\.\./.test(backupId)) {
      throw new Error('无效的备份 ID');
    }
    const snapDir = path.join(this.backupsDir, backupId);
    const meta = readJsonSafe(path.join(snapDir, 'snapshot.json'), null);
    if (!meta) throw new Error('找不到指定备份快照');

    let serverChanged = false;
    for (const rel of meta.files || []) {
      if (!SYNCABLE_REL_FILES.includes(rel)) continue;
      const src = path.join(snapDir, rel);
      if (!fs.existsSync(src)) continue;
      const dst = path.join(PLUGIN_ROOT, rel);
      if (rel === 'sidecars/panel/server.cjs' && sha256FileSafe(src) !== sha256FileSafe(dst)) {
        serverChanged = true;
      }
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
    }

    const savedCfg = readJsonSafe(path.join(snapDir, 'user-config.json'), null);
    if (savedCfg) {
      this.saveConfig(savedCfg);
    }

    this.log('info', `已回滚至备份快照: ${backupId}`);
    await this.pushConfigToAll(true);
    if (serverChanged) this.scheduleGracefulRestart();
    return { ok: true, backupId, serverChanged };
  }

  async checkUpdate(mode = 'local') {
    const installedMeta = this.readPluginMeta();
    const installedDict = this.loadDictionary();

    if (mode === 'remote-dict') {
      const url = (this.config.update.remoteDictionaryUrl || '').trim();
      if (!url || !/^https:\/\//i.test(url)) {
        return { ok: false, mode, error: '请先填写合法的 HTTPS 远程词典 JSON 地址' };
      }
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) return { ok: false, mode, error: `远程请求失败: HTTP ${res.status}` };
      const remoteDict = await res.json();
      if (!remoteDict || typeof remoteDict !== 'object' || !remoteDict.sections) {
        return { ok: false, mode, error: '远程 JSON 缺少有效 sections 结构' };
      }
      const localHash = sha256Text(JSON.stringify(installedDict));
      const remoteHash = sha256Text(JSON.stringify(remoteDict));
      return {
        ok: true,
        mode,
        hasUpdate: localHash !== remoteHash,
        installedVersion: installedDict.dictionaryVersion || '1.0.0',
        availableVersion: remoteDict.dictionaryVersion || 'unknown',
        changedFiles: localHash !== remoteHash ? ['data/dictionary.zh-CN.json'] : [],
      };
    }

    const srcDir = (this.config.update.sourceDir || '').trim();
    if (!srcDir || !fs.existsSync(srcDir)) {
      return { ok: false, mode: 'local', error: `本地源目录不存在: ${srcDir || '(未配置)'}` };
    }
    const srcMeta = readJsonSafe(path.join(srcDir, 'plugin.json'), null);
    if (!srcMeta) {
      return { ok: false, mode: 'local', error: '本地源目录缺少有效的 plugin.json' };
    }

    const changedFiles = [];
    for (const rel of SYNCABLE_REL_FILES) {
      const sPath = path.join(srcDir, rel);
      if (!fs.existsSync(sPath)) continue;
      const dPath = path.join(PLUGIN_ROOT, rel);
      if (sha256FileSafe(sPath) !== sha256FileSafe(dPath)) {
        changedFiles.push(rel);
      }
    }

    let gitInfo = null;
    if (fs.existsSync(path.join(srcDir, '.git'))) {
      const branchRes = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: srcDir });
      const revRes = await execFileAsync('git', ['rev-parse', '--short', 'HEAD'], { cwd: srcDir });
      const remoteRes = await execFileAsync('git', ['remote', 'get-url', 'origin'], { cwd: srcDir });
      gitInfo = {
        branch: branchRes.ok ? branchRes.stdout : '',
        commit: revRes.ok ? revRes.stdout : '',
        hasRemote: remoteRes.ok && Boolean(remoteRes.stdout),
      };
    }

    return {
      ok: true,
      mode: 'local',
      hasUpdate: changedFiles.length > 0 || srcMeta.version !== installedMeta.version,
      installedVersion: installedMeta.version || '1.0.0',
      availableVersion: srcMeta.version || '1.0.0',
      changedFiles,
      gitInfo,
    };
  }

  async applyUpdate({ mode = 'local', gitPull = false } = {}) {
    if (mode === 'remote-dict') {
      const url = (this.config.update.remoteDictionaryUrl || '').trim();
      if (!url || !/^https:\/\//i.test(url)) {
        throw new Error('请先配置合法的 HTTPS 远程词典 URL');
      }
      const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (!res.ok) throw new Error(`下载失败: HTTP ${res.status}`);
      const remoteDict = await res.json();
      if (!remoteDict || typeof remoteDict !== 'object' || !remoteDict.sections) {
        throw new Error('远程词典格式校验失败：缺少 sections 字段');
      }
      const backup = this.createBackupSnapshot('before-remote-dict');
      writeJsonAtomicSync(BUILTIN_DICT_PATH, remoteDict);
      this.log('info', `已应用远程词典更新 v${remoteDict.dictionaryVersion || 'unknown'}`);
      await this.pushConfigToAll(true);
      return { ok: true, mode, backup, updatedFiles: ['data/dictionary.zh-CN.json'], serverChanged: false };
    }

    const srcDir = (this.config.update.sourceDir || '').trim();
    if (!srcDir || !fs.existsSync(path.join(srcDir, 'plugin.json'))) {
      throw new Error('本地源目录不存在或缺少 plugin.json');
    }

    let gitPullOutput = '';
    if (gitPull && fs.existsSync(path.join(srcDir, '.git'))) {
      const pullRes = await execFileAsync('git', ['pull', '--ff-only'], { cwd: srcDir });
      if (!pullRes.ok) {
        throw new Error(`git pull 失败: ${pullRes.stderr || pullRes.error}`);
      }
      gitPullOutput = pullRes.stdout;
    }

    const backup = this.createBackupSnapshot('before-local-update');
    const updatedFiles = [];
    let serverChanged = false;

    for (const rel of SYNCABLE_REL_FILES) {
      const src = path.join(srcDir, rel);
      if (!fs.existsSync(src)) continue;
      const dst = path.join(PLUGIN_ROOT, rel);
      if (sha256FileSafe(src) === sha256FileSafe(dst)) continue;
      if (rel.endsWith('.json')) {
        // Validate JSON before copying
        JSON.parse(fs.readFileSync(src, 'utf8'));
      }
      if (rel === 'sidecars/panel/server.cjs') serverChanged = true;
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
      updatedFiles.push(rel);
    }

    this.log('info', `本地同步更新完成，共更新 ${updatedFiles.length} 个文件`);
    await this.pushConfigToAll(true);
    if (serverChanged) this.scheduleGracefulRestart();
    return { ok: true, mode: 'local', backup, updatedFiles, gitPullOutput, serverChanged };
  }

  scheduleGracefulRestart() {
    setTimeout(() => {
      this.log('info', '检测到服务端文件更新，正在重启侧栏守护进程...');
      try { this.server?.close(); } catch {}
      process.exit(0);
    }, 600);
  }

  validateToken(req, urlObj) {
    if (!this.token) return true;
    const hdr = typeof req.headers['x-sidecar-token'] === 'string' ? req.headers['x-sidecar-token'].trim() : '';
    const q = (urlObj.searchParams.get('token') || '').trim();
    return hdr === this.token || q === this.token;
  }

  buildStatusPayload() {
    const meta = this.readPluginMeta();
    let dictMeta = { dictionaryVersion: '1.0.0', updatedAt: '' };
    try {
      const d = this.loadDictionary();
      dictMeta = { dictionaryVersion: d.dictionaryVersion || '1.0.0', updatedAt: d.updatedAt || '' };
    } catch {}

    let bundleHash = '';
    try {
      bundleHash = this.buildRuntimeBundle().bundleHash;
    } catch {}

    const targets = [];
    let totalTranslatedNodes = 0;
    let totalTranslatedAttrs = 0;
    let totalUntranslated = 0;
    let prismCompatible = true;
    let activeConflict = null;
    const hostConflicts = detectConflictingHostPlugins();

    for (const entry of this.sessions.values()) {
      const st = entry.lastStatus || null;
      if (st?.stats) {
        totalTranslatedNodes += st.stats.translatedNodes || 0;
        totalTranslatedAttrs += st.stats.translatedAttrs || 0;
      }
      if (st?.untranslatedCount) totalUntranslated += st.untranslatedCount;
      if (st && st.prismCompatible === false) prismCompatible = false;
      if (st?.conflict && (!activeConflict || st.conflict.hasConflict)) {
        activeConflict = st.conflict;
      }
      targets.push({
        id: entry.target.id,
        title: entry.target.title || 'Antigravity',
        injected: Boolean(st),
        hashMatch: Boolean(st && st.bundleHash === bundleHash),
        effectiveMode: st?.effectiveMode || 'full',
        translatedNodes: st?.stats?.translatedNodes || 0,
        translatedAttrs: st?.stats?.translatedAttrs || 0,
        untranslatedCount: st?.untranslatedCount || 0,
        lastError: entry.lastError || '',
      });
    }

    const enabledHostConflicts = hostConflicts.filter((p) => p.enabled);
    const conflict = activeConflict || {
      hasConflict: enabledHostConflicts.length > 0,
      conflictPolicy: this.config.conflictPolicy || 'smart',
      effectiveMode: !this.config.enabled
        ? 'disabled'
        : enabledHostConflicts.length > 0 && (this.config.conflictPolicy || 'smart') === 'yieldAll'
          ? 'yielded'
          : enabledHostConflicts.length > 0 && (this.config.conflictPolicy || 'smart') === 'smart'
            ? 'scoped'
            : 'full',
      detectedPlugins: enabledHostConflicts,
      runtimeSignals: [],
      names: enabledHostConflicts.map((p) => p.displayName || p.id),
      summary: enabledHostConflicts.length > 0
        ? `检测到 ${enabledHostConflicts.map((p) => p.displayName || p.id).join('、')}，将按「${this.config.conflictPolicy || 'smart'}」策略协同处理`
        : '未检测到其他汉化插件，当前全界面零闪烁汉化运行中',
    };

    return {
      plugin: {
        id: PLUGIN_ID,
        name: meta.displayName || meta.name || PLUGIN_ID,
        version: meta.version || '2.0.0',
        rootDir: PLUGIN_ROOT,
      },
      dictionary: dictMeta,
      bundleHash,
      config: this.config,
      conflict,
      hostConflicts,
      cdp: {
        port: this.cdpInfo.port,
        portFile: this.cdpInfo.portFile,
        error: this.cdpInfo.error,
        connectedCount: targets.length,
        targets,
      },
      summary: {
        translatedNodes: totalTranslatedNodes,
        translatedAttrs: totalTranslatedAttrs,
        untranslatedCount: totalUntranslated,
        prismCompatible,
        effectiveMode: conflict.effectiveMode,
      },
      backupsCount: this.listBackups().length,
      logs: this.logs.slice(-25),
    };
  }

  async handleRequest(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Sidecar-Token');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const urlObj = new URL(req.url || '/', `http://${BIND_HOST}:${this.port}`);
    const pathname = urlObj.pathname;

    if (req.method === 'GET' && (pathname === '/' || pathname === '/ui.html')) {
      const rawHtml = fs.readFileSync(UI_HTML_PATH, 'utf8');
      const reqToken =
        (urlObj.searchParams.get('token') || '').trim() ||
        (typeof req.headers['x-sidecar-token'] === 'string' ? req.headers['x-sidecar-token'].trim() : '') ||
        this.token;
      const bootScript = `<script>window.__MUZH_BOOT__=${JSON.stringify({
        token: reqToken,
        pluginVersion: this.readPluginMeta().version || '1.0.0',
      })};</script>`;
      const html = rawHtml.includes('</head>')
        ? rawHtml.replace('</head>', `${bootScript}\n</head>`)
        : `${bootScript}\n${rawHtml}`;
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(html);
      return;
    }

    if (req.method !== 'GET' && !this.validateToken(req, urlObj)) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/status') {
      await this.syncPages(false);
      sendJson(res, 200, this.buildStatusPayload());
      return;
    }

    if (req.method === 'POST' && pathname === '/api/config') {
      const body = JSON.parse((await readRequestBody(req)) || '{}');
      const merged = {
        ...this.config,
        ...body,
        modules: { ...this.config.modules, ...(body.modules || {}) },
        update: { ...this.config.update, ...(body.update || {}) },
        customExact: body.customExact !== undefined ? body.customExact : this.config.customExact,
      };
      this.saveConfig(merged);
      await this.pushConfigToAll(false);
      this.log('info', `已更新配置 (enabled=${this.config.enabled})`);
      sendJson(res, 200, this.buildStatusPayload());
      return;
    }

    if (req.method === 'GET' && pathname === '/api/dictionary') {
      const dict = this.loadDictionary();
      const untranslated = await this.collectUntranslated();
      sendJson(res, 200, {
        dictionary: dict,
        customExact: this.config.customExact,
        untranslated,
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/dictionary/custom') {
      const body = JSON.parse((await readRequestBody(req)) || '{}');
      const nextCustom = { ...this.config.customExact };
      if (body.action === 'set' && body.key && body.value) {
        nextCustom[String(body.key).trim()] = String(body.value).trim();
      } else if (body.action === 'delete' && body.key) {
        delete nextCustom[String(body.key).trim()];
      } else if (body.action === 'replace' && body.entries && typeof body.entries === 'object') {
        for (const k of Object.keys(nextCustom)) delete nextCustom[k];
        for (const [k, v] of Object.entries(body.entries)) {
          const kk = String(k || '').trim();
          const vv = String(v || '').trim();
          if (kk && vv) nextCustom[kk] = vv;
        }
      } else if (body.action === 'merge' && body.entries && typeof body.entries === 'object') {
        for (const [k, v] of Object.entries(body.entries)) {
          const kk = String(k || '').trim();
          const vv = String(v || '').trim();
          if (kk && vv) nextCustom[kk] = vv;
        }
      }
      this.saveConfig({ ...this.config, customExact: nextCustom });
      await this.pushConfigToAll(false);
      this.log('info', `自定义词典已更新（共 ${Object.keys(this.config.customExact).length} 条）`);
      sendJson(res, 200, {
        ok: true,
        customExact: this.config.customExact,
        untranslated: await this.collectUntranslated(),
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/untranslated/clear') {
      for (const entry of this.sessions.values()) {
        if (!entry.session || entry.session.closed) continue;
        await entry.session.evalJson(`window.__agModelUsageZh?.clearUntranslated?.()`).catch(() => {});
      }
      sendJson(res, 200, { ok: true, untranslated: [] });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/diagnose') {
      const report = await this.runDiagnostics();
      sendJson(res, 200, report);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/repair') {
      const body = JSON.parse((await readRequestBody(req)) || '{}');
      const mode = body.mode || 'reinject';
      if (mode === 'reset-config') {
        this.createBackupSnapshot('before-reset-config');
        this.saveConfig(this.readDefaultConfig());
        await this.pushConfigToAll(true);
        this.log('info', '已重置为默认配置并重新注入');
      } else if (mode === 'reset-custom-dict') {
        this.createBackupSnapshot('before-reset-custom-dict');
        this.saveConfig({ ...this.config, customExact: {} });
        await this.pushConfigToAll(true);
        this.log('info', '已清空自定义词典（已自动备份）并重新注入');
      } else {
        await this.teardownAllPages();
        await this.pushConfigToAll(true);
        this.log('info', '已执行强制清理并重新注入汉化引擎');
      }
      const diag = await this.runDiagnostics();
      sendJson(res, 200, { ok: true, mode, diagnostics: diag, status: this.buildStatusPayload() });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/update/check') {
      const body = JSON.parse((await readRequestBody(req)) || '{}');
      if (body.sourceDir !== undefined || body.remoteDictionaryUrl !== undefined) {
        this.saveConfig({
          ...this.config,
          update: {
            sourceDir: body.sourceDir !== undefined ? String(body.sourceDir).trim() : this.config.update.sourceDir,
            remoteDictionaryUrl:
              body.remoteDictionaryUrl !== undefined
                ? String(body.remoteDictionaryUrl).trim()
                : this.config.update.remoteDictionaryUrl,
          },
        });
      }
      const result = await this.checkUpdate(body.mode || 'local');
      sendJson(res, 200, result);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/update/apply') {
      const body = JSON.parse((await readRequestBody(req)) || '{}');
      const result = await this.applyUpdate({
        mode: body.mode || 'local',
        gitPull: Boolean(body.gitPull),
      });
      sendJson(res, 200, { ...result, status: this.buildStatusPayload(), backups: this.listBackups() });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/update/backups') {
      sendJson(res, 200, { backups: this.listBackups() });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/update/rollback') {
      const body = JSON.parse((await readRequestBody(req)) || '{}');
      const result = await this.rollbackBackup(body.backupId);
      sendJson(res, 200, { ...result, status: this.buildStatusPayload(), backups: this.listBackups() });
      return;
    }

    sendJson(res, 404, { error: 'Not Found' });
  }

  start() {
    return new Promise((resolve, reject) => {
      const srv = http.createServer((req, res) => {
        this.handleRequest(req, res).catch((err) => {
          this.log('error', `HTTP ${req.method} ${req.url}: ${err.message}`);
          if (!res.headersSent) {
            sendJson(res, 500, { error: err.message || String(err) });
          }
        });
      });

      srv.on('error', reject);
      srv.listen(this.port, BIND_HOST, () => {
        this.server = srv;
        const addr = srv.address();
        if (addr && typeof addr === 'object') this.port = addr.port;
        try {
          writeJsonAtomicSync(path.join(PLUGIN_ROOT, 'runtime_server.json'), {
            host: BIND_HOST,
            port: this.port,
            token: this.token || null,
            pid: process.pid,
            startedAt: new Date().toISOString(),
          });
        } catch {}

        this.log('info', `Sidecar 启动成功: http://${BIND_HOST}:${this.port} (pid=${process.pid})`);
        void this.syncPages(false);
        this.syncTimer = setInterval(() => {
          void this.syncPages(false);
        }, this.config.pollIntervalMs || 3000);
        if (this.syncTimer.unref) this.syncTimer.unref();
        resolve(srv);
      });
    });
  }

  async shutdown(signal) {
    if (this.shuttingDown) return;
    this.shuttingDown = true;
    this.log('info', `收到退出信号 ${signal}，正在无损还原宿主页面文本...`);
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
    try {
      await Promise.race([
        this.teardownAllPages(),
        new Promise((r) => setTimeout(r, 1500)),
      ]);
    } catch {}
    for (const entry of this.sessions.values()) {
      try { entry.session.close(); } catch {}
    }
    this.sessions.clear();
    try { this.server?.close(); } catch {}
    process.exit(0);
  }
}

if (require.main === module) {
  const app = new ModelUsageZhServer();
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => {
      void app.shutdown(sig);
    });
  }
  app.start().catch((err) => {
    console.error(`[${PLUGIN_ID}] Failed to start sidecar:`, err);
    process.exit(1);
  });
}

module.exports = { ModelUsageZhServer };
