#!/usr/bin/env node
/**
 * Antigravity UI Static String Extractor (Offline Dev Tool)
 * Read-only fetches the live frontend bundle (main.js) from Antigravity's local server,
 * extracts React JSX UI string literals (children, label, title, description, placeholder, aria-label, etc.),
 * filters out code/CSS/SVG/identifier noise, and diffs against data/dictionary.zh-CN.json.
 * Zero modification to app.asar or any Antigravity file.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const https = require('node:https');
const http = require('node:http');

const ROOT = path.resolve(__dirname, '..');
const DICT_PATH = path.join(ROOT, 'data', 'dictionary.zh-CN.json');

function discoverCdpPort() {
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const portFile = path.join(appData, 'Antigravity', 'DevToolsActivePort');
  const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
  return Number(lines[0]);
}

async function discoverMainBundleUrl() {
  const port = discoverCdpPort();
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const pages = targets.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl && !/devtools|launchpad|^data:|^about:/i.test(t.url || ''));
  for (const page of pages) {
    try {
      const ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((r, rej) => {
        ws.addEventListener('open', r, { once: true });
        ws.addEventListener('error', rej, { once: true });
      });
      let nid = 1;
      const send = (method, params = {}) => new Promise((resolve, reject) => {
        const id = nid++;
        const onMsg = (ev) => {
          const d = JSON.parse(ev.data);
          if (d.id === id) { ws.removeEventListener('message', onMsg); if (d.error) reject(d.error); else resolve(d.result); }
        };
        ws.addEventListener('message', onMsg);
        ws.send(JSON.stringify({ id, method, params }));
      });
      const res = await send('Runtime.evaluate', {
        expression: `([...document.scripts].map(s => s.src).find(u => u && u.indexOf('main.js') !== -1) || '')`,
        returnByValue: true,
      });
      ws.close();
      const url = res?.result?.value;
      if (url) return url;
    } catch {}
  }
  throw new Error('未在任何 Antigravity 窗口中定位到 main.js');
}

function downloadText(urlStr) {
  return new Promise((resolve, reject) => {
    const mod = urlStr.startsWith('https:') ? https : http;
    mod.get(urlStr, { rejectUnauthorized: false }, (res) => {
      if (res.statusCode >= 400) {
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    }).on('error', reject);
  });
}

function unescapeJsString(raw, quote) {
  try {
    if (quote === '"') return JSON.parse(`"${raw}"`);
    return JSON.parse(`"${raw.replace(/\\'/g, "'").replace(/(?<!\\)"/g, '\\"')}"`);
  } catch {
    return null;
  }
}

const CSS_TOKEN_RE = /^(?:(?:sm|md|lg|xl|2xl|hover|focus|active|disabled|dark|group-hover|peer|data-\[[^\]]+\]|aria-\[[^\]]+\]):)?(?:flex|grid|block|inline|hidden|relative|absolute|fixed|sticky|inset|top|right|bottom|left|w-|h-|min-w-|max-w-|min-h-|max-h-|p-|px-|py-|pt-|pb-|pl-|pr-|m-|mx-|my-|mt-|mb-|ml-|mr-|gap-|space-|text-|font-|leading-|tracking-|bg-|border|rounded|shadow|opacity-|z-|overflow|cursor-|select-|pointer-events-|transition|duration-|ease-|animate-|scale-|translate-|rotate-|items-|justify-|self-|shrink|grow|basis-|col-|row-|fill-|stroke-|ring-|outline-|truncate|whitespace-|break-|line-clamp-|sr-only|aspect-|object-|divide-|accent-|caret-|scroll-|snap-|touch-|will-change-|backdrop-|filter|blur|brightness|contrast|grayscale|hue-|invert|saturate|sepia)/;
const SVG_PATH_RE = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/;
const MODEL_NOUN_RE = /^(?:Gemini|Claude|GPT|DeepSeek|Qwen|Llama|OpenAI|Anthropic|Google|Antigravity|GitHub|Bilibili|Chrome|Firefox|Safari|Edge|Windows|macOS|Linux|VS Code|Cursor|Codex|MCP|JSON|YAML|HTML|CSS|SVG|PNG|JPG|PDF|CSV|URL|URI|HTTP|HTTPS|API|SDK|CLI|CDP|DOM|XSS|OOM|LCP|CWV|ARIA|UTC|GMT|RGB|HSL|HEX)\b/i;

function isLikelyUiEnglish(s) {
  if (!s) return false;
  const t = s.trim();
  if (t.length < 2 || t.length > 220 || /[\n\r\t]/.test(t)) return false;
  if (!/[A-Za-z]{2,}/.test(t) || /[\u4e00-\u9fa5]/.test(t)) return false;
  if (/^(?:https?:\/\/|file:\/\/|data:|blob:|mailto:|ws:\/\/|wss:\/\/|\/[a-z0-9_/-]+|\.{1,2}\/|[a-z0-9_-]+\/[a-z0-9_.-]+)$/i.test(t)) return false;
  if (/^#[0-9a-fA-F]{3,8}$/.test(t) || /^rgb[a]?\(|^hsl[a]?\(|^var\(|^calc\(|^color-mix\(|^linear-gradient\(|^cubic-bezier\(/i.test(t)) return false;
  if ((SVG_PATH_RE.test(t) && /\d/.test(t)) || /[{}[\];=<>`$\\]/.test(t) || /--[a-z0-9-]+/.test(t)) return false;
  const words = t.split(/\s+/);
  if (words.length >= 2 && words.filter((w) => CSS_TOKEN_RE.test(w)).length >= Math.ceil(words.length * 0.45)) return false;
  if (words.length === 1 && CSS_TOKEN_RE.test(words[0])) return false;
  if (words.length === 1) {
    if (/^[a-z]+[A-Z]|_|^[a-z0-9-]+-[a-z0-9-]+$|^[a-z]+\.[a-z]+/i.test(t)) return false;
    if (/^[A-Z0-9_]{3,}$/.test(t) && !/^(?:OK|AI|UI|ID|URL|MCP|NEW|PRO|MAX|OFF|PDF|PNG|CSV|ALL)$/.test(t)) return false;
    if (!/^[A-Z][a-z]{2,}(?:\.{3}|…|:|\?|!)?$/.test(t)) return false;
  } else {
    if (!/^[A-Z0-9"'@(]/.test(t)) return false;
    if (words.some((w) => /^[a-z]+_[a-z]+/.test(w) || /^[a-z]{2,}[A-Z][a-z]+[A-Z]/.test(w))) return false;
  }
  if (/^(?:(?:Ctrl|Alt|Shift|Meta|Cmd|Win|Opt)\+)+[A-Za-z0-9]+$/i.test(t)) return false;
  if (words.length <= 3 && MODEL_NOUN_RE.test(t) && !/\b(?:model|models|quota|credits|plan|upgrade|browser|settings|plugins|account|feedback|help|terms|privacy)\b/i.test(t)) {
    return false;
  }
  return true;
}

function loadExistingDictLower() {
  const raw = JSON.parse(fs.readFileSync(DICT_PATH, 'utf8'));
  const lower = new Set();
  for (const sec of Object.values(raw.sections || {})) {
    if (!sec || typeof sec !== 'object') continue;
    for (const k of Object.keys(sec)) {
      lower.add(k.trim().toLowerCase());
    }
  }
  return lower;
}

function extractFromBundle(code) {
  const candidates = new Map();
  const add = (str, kind) => {
    if (!isLikelyUiEnglish(str)) return;
    const t = str.trim();
    const prev = candidates.get(t);
    if (prev) {
      prev.count += 1;
      prev.kinds.add(kind);
    } else {
      candidates.set(t, { text: t, count: 1, kinds: new Set([kind]) });
    }
  };

  const propRe = /\b(children|label|title|description|placeholder|heading|subtitle|tooltip|emptyText|emptyMessage|confirmText|cancelText|confirmLabel|cancelLabel|buttonText|buttonLabel|header|caption|hint|helpText|summary|statusText)\s*:\s*(["'])((?:\\.|(?!\2).){2,220})\2/g;
  let m;
  while ((m = propRe.exec(code)) !== null) {
    const val = unescapeJsString(m[3], m[2]);
    if (val) add(val, m[1]);
  }

  const quotedPropRe = /(["'])(aria-label|aria-description|data-tooltip)\1\s*:\s*(["'])((?:\\.|(?!\3).){2,220})\3/g;
  while ((m = quotedPropRe.exec(code)) !== null) {
    const val = unescapeJsString(m[4], m[3]);
    if (val) add(val, m[2]);
  }

  return candidates;
}

(async () => {
  const outArg = process.argv[2] || '';
  const url = await discoverMainBundleUrl();
  const code = await downloadText(url);

  const existing = loadExistingDictLower();
  const candidates = extractFromBundle(code);

  const covered = [];
  const missing = [];
  for (const item of candidates.values()) {
    const entry = { text: item.text, count: item.count, kinds: [...item.kinds] };
    if (existing.has(item.text.toLowerCase())) covered.push(entry);
    else missing.push(entry);
  }

  missing.sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));
  covered.sort((a, b) => b.count - a.count);

  const report = {
    generatedAt: new Date().toISOString(),
    bundleSizeBytes: code.length,
    existingDictCount: existing.size,
    totalCandidates: candidates.size,
    coveredCount: covered.length,
    missingCount: missing.length,
    coveragePct: candidates.size ? Number(((covered.length / candidates.size) * 100).toFixed(1)) : 100,
    missing,
  };

  if (outArg) {
    fs.mkdirSync(path.dirname(outArg), { recursive: true });
    fs.writeFileSync(outArg, JSON.stringify(report, null, 2), 'utf8');
  }

  console.log(JSON.stringify({
    bundleMB: Number((code.length / 1024 / 1024).toFixed(2)),
    existingDictCount: report.existingDictCount,
    totalCandidates: report.totalCandidates,
    coveredCount: report.coveredCount,
    missingCount: report.missingCount,
    coveragePct: report.coveragePct + '%',
  }, null, 2));
})().catch((e) => {
  console.error('Error:', e.message);
  process.exit(1);
});
