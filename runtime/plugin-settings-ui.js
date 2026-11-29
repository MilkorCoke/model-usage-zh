/**
 * Model & Usage ZH — Native Customizations Plugin Detail Settings UI
 * Automatically mounts inside /customizations/plugins/model-usage-zh
 * Provides Save, One-Click Reset, Granular Toggles, Custom Dictionary/Capture, Repair & Update.
 */
(function (root) {
  'use strict';

  const UI_GLOBAL_KEY = '__agModelUsageZhUi';
  const PANEL_ID = 'ag-muzh-plugin-settings';
  const STYLE_ID = 'ag-muzh-plugin-settings-style';
  const TARGET_PATH_RE = /\/customizations\/plugins\/model-usage-zh(?:\/|$)/i;

  const CSS_TEXT = `
#${PANEL_ID} {
  margin: 14px 0 22px;
  border: 1px solid var(--border, rgba(255,255,255,0.12));
  border-radius: 14px;
  background: color-mix(in srgb, var(--card, #181a22) 92%, transparent);
  color: var(--foreground, #eef1f7);
  overflow: hidden;
  font-size: 13px;
  line-height: 1.5;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.14);
}
#${PANEL_ID} * { box-sizing: border-box; }
#${PANEL_ID} .muzh-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--border, rgba(255,255,255,0.08));
  background: color-mix(in srgb, var(--primary, #6366f1) 7%, transparent);
}
#${PANEL_ID} .muzh-head-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
#${PANEL_ID} .muzh-badge-icon {
  width: 30px; height: 30px; border-radius: 9px;
  background: linear-gradient(135deg, #6366f1, #8b5cf6 55%, #06b6d4);
  color: #fff; font-weight: 700; font-size: 14px;
  display: grid; place-items: center; flex-shrink: 0;
}
#${PANEL_ID} .muzh-title { font-size: 14px; font-weight: 600; margin: 0; color: var(--foreground, #eef1f7); }
#${PANEL_ID} .muzh-sub { font-size: 11.5px; color: var(--muted-foreground, #939bb0); }
#${PANEL_ID} .muzh-pill {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 3px 10px; border-radius: 999px; font-size: 11.5px; font-weight: 600;
  border: 1px solid var(--border, rgba(255,255,255,0.1));
}
#${PANEL_ID} .muzh-pill[data-tone="ok"] { color: #10b981; background: rgba(16,185,129,0.14); border-color: rgba(16,185,129,0.28); }
#${PANEL_ID} .muzh-pill[data-tone="warn"] { color: #f59e0b; background: rgba(245,158,11,0.14); border-color: rgba(245,158,11,0.28); }
#${PANEL_ID} .muzh-pill[data-tone="dirty"] { color: #818cf8; background: rgba(99,102,241,0.16); border-color: rgba(99,102,241,0.38); }
#${PANEL_ID} .muzh-pill[data-tone="fail"] { color: #ef4444; background: rgba(239,68,68,0.14); border-color: rgba(239,68,68,0.28); }

#${PANEL_ID} .muzh-tabs {
  display: flex; gap: 4px; padding: 8px 14px 0;
  border-bottom: 1px solid var(--border, rgba(255,255,255,0.08));
}
#${PANEL_ID} .muzh-tab {
  appearance: none; border: 0; background: transparent;
  color: var(--muted-foreground, #939bb0);
  padding: 7px 12px 9px; font-size: 12.5px; font-weight: 600;
  cursor: pointer; border-bottom: 2px solid transparent;
  transition: color 0.14s ease, border-color 0.14s ease;
}
#${PANEL_ID} .muzh-tab:hover { color: var(--foreground, #eef1f7); }
#${PANEL_ID} .muzh-tab[aria-selected="true"] {
  color: var(--foreground, #eef1f7);
  border-bottom-color: var(--primary, #6366f1);
}

#${PANEL_ID} .muzh-body { padding: 14px 16px; }
#${PANEL_ID} .muzh-pane { display: none; }
#${PANEL_ID} .muzh-pane.is-active { display: block; }

#${PANEL_ID} .muzh-row {
  display: flex; align-items: center; justify-content: space-between;
  gap: 14px; padding: 10px 0;
  border-top: 1px solid var(--border, rgba(255,255,255,0.07));
}
#${PANEL_ID} .muzh-row:first-child { border-top: 0; padding-top: 2px; }
#${PANEL_ID} .muzh-row-title { font-weight: 600; font-size: 13px; color: var(--foreground, #eef1f7); }
#${PANEL_ID} .muzh-row-desc { font-size: 12px; color: var(--muted-foreground, #939bb0); margin-top: 2px; }

#${PANEL_ID} .muzh-switch {
  position: relative; width: 42px; height: 23px; flex-shrink: 0; display: inline-block;
}
#${PANEL_ID} .muzh-switch input { opacity: 0; width: 0; height: 0; }
#${PANEL_ID} .muzh-slider {
  position: absolute; inset: 0; border-radius: 999px; cursor: pointer;
  background: rgba(148, 163, 184, 0.34); transition: background 0.16s ease;
}
#${PANEL_ID} .muzh-slider::before {
  content: ""; position: absolute; left: 3px; top: 3px; width: 17px; height: 17px;
  border-radius: 50%; background: #fff; transition: transform 0.16s ease;
  box-shadow: 0 1px 3px rgba(0,0,0,0.32);
}
#${PANEL_ID} .muzh-switch input:checked + .muzh-slider { background: var(--primary, #6366f1); }
#${PANEL_ID} .muzh-switch input:checked + .muzh-slider::before { transform: translateX(19px); }

#${PANEL_ID} .muzh-footer {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: 10px; padding: 12px 16px;
  border-top: 1px solid var(--border, rgba(255,255,255,0.08));
  background: color-mix(in srgb, var(--background, #0f1117) 40%, transparent);
}
#${PANEL_ID} .muzh-btn-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
#${PANEL_ID} .muzh-btn {
  appearance: none; height: 31px; padding: 0 13px; border-radius: 8px;
  border: 1px solid var(--border, rgba(255,255,255,0.14));
  background: color-mix(in srgb, var(--foreground, #fff) 6%, transparent);
  color: var(--foreground, #eef1f7);
  font-size: 12.5px; font-weight: 600; cursor: pointer;
  transition: opacity 0.14s ease, background 0.14s ease, transform 0.08s ease;
}
#${PANEL_ID} .muzh-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--foreground, #fff) 11%, transparent); }
#${PANEL_ID} .muzh-btn:active:not(:disabled) { transform: scale(0.98); }
#${PANEL_ID} .muzh-btn:disabled { opacity: 0.45; cursor: not-allowed; }
#${PANEL_ID} .muzh-btn[data-variant="primary"] {
  background: var(--primary, #6366f1); border-color: transparent; color: #fff;
}
#${PANEL_ID} .muzh-btn[data-variant="primary"]:hover:not(:disabled) { opacity: 0.92; }
#${PANEL_ID} .muzh-btn[data-variant="danger"] {
  color: #ef4444; background: rgba(239,68,68,0.12); border-color: rgba(239,68,68,0.28);
}
#${PANEL_ID} .muzh-btn[data-size="sm"] { height: 26px; padding: 0 9px; font-size: 11.5px; }

#${PANEL_ID} .muzh-input {
  width: 100%; height: 32px; padding: 0 10px; border-radius: 8px;
  border: 1px solid var(--border, rgba(255,255,255,0.14));
  background: color-mix(in srgb, var(--background, #0f1117) 72%, var(--card, #181a22));
  color: var(--foreground, #eef1f7); font-size: 12.5px; outline: none;
}
#${PANEL_ID} .muzh-input:focus { border-color: var(--primary, #6366f1); }
#${PANEL_ID} .muzh-grid-3 { display: grid; grid-template-columns: 1fr 1fr auto; gap: 8px; margin-bottom: 10px; }
#${PANEL_ID} .muzh-field { margin-bottom: 10px; }
#${PANEL_ID} .muzh-field label { display: block; font-size: 12px; color: var(--muted-foreground, #939bb0); margin-bottom: 4px; }
#${PANEL_ID} .muzh-list-item {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 8px 10px; border-radius: 8px; margin-bottom: 6px;
  background: color-mix(in srgb, var(--foreground, #fff) 4%, transparent);
  border: 1px solid var(--border, rgba(255,255,255,0.06));
}
#${PANEL_ID} .muzh-mono { font-family: ui-monospace, Consolas, monospace; font-size: 12px; }
#${PANEL_ID} .muzh-msg { font-size: 12px; color: var(--muted-foreground, #939bb0); }
#${PANEL_ID} .muzh-msg[data-tone="ok"] { color: #10b981; }
#${PANEL_ID} .muzh-msg[data-tone="err"] { color: #ef4444; }
#${PANEL_ID} .muzh-select {
  height: 30px; padding: 0 10px; border-radius: 8px;
  border: 1px solid var(--border, rgba(255,255,255,0.14));
  background: color-mix(in srgb, var(--background, #0f1117) 75%, var(--card, #181a22));
  color: var(--foreground, #eef1f7); font-size: 12px; font-weight: 600; outline: none; cursor: pointer;
}
#${PANEL_ID} .muzh-alert {
  padding: 9px 12px; border-radius: 9px; margin-bottom: 10px; font-size: 12px; line-height: 1.5;
  border: 1px solid rgba(16,185,129,0.28); background: rgba(16,185,129,0.1); color: #34d399;
}
#${PANEL_ID} .muzh-alert[data-tone="warn"] {
  border-color: rgba(245,158,11,0.35); background: rgba(245,158,11,0.12); color: #fbbf24;
}
#${PANEL_ID} .muzh-section-head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  font-size: 12.5px; font-weight: 600; color: var(--muted-foreground, #939bb0);
  margin: 10px 0 8px;
}
#${PANEL_ID} .muzh-section-head:first-child { margin-top: 0; }
`;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function createSettingsUiController(initialPayload) {
    if (root[UI_GLOBAL_KEY] && typeof root[UI_GLOBAL_KEY].destroy === 'function') {
      try { root[UI_GLOBAL_KEY].destroy(); } catch {}
    }

    let destroyed = false;
    let savedConfig = cloneConfig(initialPayload?.config);
    let draftConfig = cloneConfig(initialPayload?.config);
    let pluginMeta = initialPayload?.pluginMeta || { id: 'model-usage-zh', version: '1.1.0' };
    let activeTab = 'config';
    let mountTimer = 0;
    let routeObserver = null;
    if (!(root.__agMuzhPendingReqs instanceof Map)) {
      root.__agMuzhPendingReqs = new Map();
    }
    const pendingReqs = root.__agMuzhPendingReqs;
    let reqSeq = 1;
    let statusMsg = { text: '修改配置后点击右侧「保存配置」生效', tone: '' };
    let conflictInfo = null;
    let diagData = null;
    let dictData = { customExact: {}, untranslated: [] };
    let backupsData = [];
    let updateInfoText = '每次更新或重置前都会自动备份快照，支持随时回滚。';

    function cloneConfig(raw) {
      const s = raw && typeof raw === 'object' ? raw : {};
      const m = s.modules && typeof s.modules === 'object' ? s.modules : {};
      const u = s.update && typeof s.update === 'object' ? s.update : {};
      return {
        enabled: s.enabled !== false,
        conflictPolicy: ['smart', 'full', 'yieldAll'].includes(s.conflictPolicy) ? s.conflictPolicy : 'smart',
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
        update: {
          sourceDir: String(u.sourceDir || ''),
          remoteDictionaryUrl: String(u.remoteDictionaryUrl || ''),
        },
        customExact: s.customExact && typeof s.customExact === 'object' ? { ...s.customExact } : {},
      };
    }

    function isDirty() {
      return JSON.stringify({
        enabled: draftConfig.enabled,
        conflictPolicy: draftConfig.conflictPolicy,
        modules: draftConfig.modules,
        update: draftConfig.update,
      }) !== JSON.stringify({
        enabled: savedConfig.enabled,
        conflictPolicy: savedConfig.conflictPolicy,
        modules: savedConfig.modules,
        update: savedConfig.update,
      });
    }

    root.__agMuzhBridgeResolve = function (resp) {
      if (!resp || !resp.reqId) return;
      const p = pendingReqs.get(resp.reqId);
      if (!p) return;
      pendingReqs.delete(resp.reqId);
      clearTimeout(p.timer);
      if (resp.ok) p.resolve(resp.data);
      else p.reject(new Error(resp.error || 'Bridge error'));
    };

    function callBridge(action, payload = {}, timeoutMs = 12000) {
      return new Promise((resolve, reject) => {
        if (typeof root.__agMuzhBridgeSend !== 'function') {
          reject(new Error('与插件后台通道未就绪，请稍候或重载窗口'));
          return;
        }
        const reqId = `muzh_${Date.now()}_${reqSeq++}`;
        const timer = setTimeout(() => {
          pendingReqs.delete(reqId);
          reject(new Error(`操作超时 (${action})`));
        }, timeoutMs);
        pendingReqs.set(reqId, { resolve, reject, timer });
        try {
          root.__agMuzhBridgeSend(JSON.stringify({ reqId, action, payload }));
        } catch (err) {
          clearTimeout(timer);
          pendingReqs.delete(reqId);
          reject(err);
        }
      });
    }

    function ensureStyle() {
      if (document.getElementById(STYLE_ID)) return;
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = CSS_TEXT;
      (document.head || document.documentElement).appendChild(st);
    }

    function isOnPluginDetailPage() {
      return TARGET_PATH_RE.test(location.pathname || '');
    }

    function findMountAnchor() {
      // Locate the main content wrapper inside /customizations/plugins/model-usage-zh
      const h1 = [...document.querySelectorAll('h1')].find((el) =>
        /模型与用量汉化|model-usage-zh|Model & Usage ZH/i.test(el.textContent || '') &&
        el.className &&
        /text-xl|font-medium/.test(el.className)
      );
      if (h1) {
        const pageWrap = h1.closest('div.max-w-4xl, div[class*="max-w-"]') || h1.parentElement?.parentElement?.parentElement;
        if (pageWrap) {
          const inner = pageWrap.firstElementChild;
          if (inner && inner.tagName === 'DIV') return inner;
          return pageWrap;
        }
      }
      const fallback = document.querySelector('div.max-w-4xl > div');
      return fallback || null;
    }

    function setFooterMsg(text, tone = '') {
      statusMsg = { text, tone };
      const el = document.querySelector(`#${PANEL_ID} [data-role="footer-msg"]`);
      if (el) {
        el.textContent = text;
        el.setAttribute('data-tone', tone);
      }
    }

    function refreshDirtyBadge() {
      const panel = document.getElementById(PANEL_ID);
      if (!panel) return;
      const dirty = isDirty();
      const pill = panel.querySelector('[data-role="state-pill"]');
      if (pill) {
        if (dirty) {
          pill.setAttribute('data-tone', 'dirty');
          pill.textContent = '● 有未保存修改';
        } else if (savedConfig.enabled) {
          pill.setAttribute('data-tone', 'ok');
          pill.textContent = '● 汉化已启用';
        } else {
          pill.setAttribute('data-tone', 'warn');
          pill.textContent = '● 已暂停（原英文）';
        }
      }
      const saveBtn = panel.querySelector('[data-action="save-config"]');
      if (saveBtn) {
        saveBtn.textContent = dirty ? '保存配置 *' : '保存配置';
      }
    }

    function bindPanelEvents(panel) {
      // Tab switching
      panel.querySelectorAll('[data-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeTab = btn.getAttribute('data-tab') || 'config';
          panel.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
          panel.querySelectorAll('[data-pane]').forEach((p) => {
            p.classList.toggle('is-active', p.getAttribute('data-pane') === activeTab);
          });
          if (activeTab === 'dict') void loadDictTab();
          if (activeTab === 'repair') void loadDiagTab();
          if (activeTab === 'update') void loadBackupsTab();
        });
      });

      // Switch inputs -> update draftConfig
      const bindSwitch = (key, isTop = false) => {
        const input = panel.querySelector(`[data-cfg="${key}"]`);
        if (!input) return;
        input.addEventListener('change', () => {
          if (isTop) draftConfig.enabled = input.checked;
          else draftConfig.modules[key] = input.checked;
          refreshDirtyBadge();
          setFooterMsg('配置已更改，点击「保存配置」即可保存并生效', '');
        });
      };
      bindSwitch('enabled', true);
      bindSwitch('effortLabels', false);

      const cpSel = panel.querySelector('[data-cfg="conflictPolicy"]');
      if (cpSel) {
        cpSel.addEventListener('change', () => {
          draftConfig.conflictPolicy = cpSel.value || 'smart';
          refreshDirtyBadge();
          setFooterMsg('冲突策略已更改，点击「保存配置」即可保存并生效', '');
        });
      }

      // Update inputs -> update draftConfig
      const srcIn = panel.querySelector('[data-cfg="sourceDir"]');
      if (srcIn) {
        srcIn.addEventListener('input', () => {
          draftConfig.update.sourceDir = srcIn.value;
          refreshDirtyBadge();
        });
      }
      const urlIn = panel.querySelector('[data-cfg="remoteDictionaryUrl"]');
      if (urlIn) {
        urlIn.addEventListener('input', () => {
          draftConfig.update.remoteDictionaryUrl = urlIn.value;
          refreshDirtyBadge();
        });
      }

      // Save Config
      panel.querySelector('[data-action="save-config"]')?.addEventListener('click', async () => {
        setFooterMsg('正在保存配置并同步到当前窗口...', '');
        try {
          const st = await callBridge('saveConfig', {
            enabled: draftConfig.enabled,
            conflictPolicy: draftConfig.conflictPolicy,
            modules: {
              fullUi: true,
              modelPanel: true,
              usagePanel: true,
              triggerLabel: true,
              envSwitcher: true,
              sidebarMenu: true,
              popupsAndDialogs: true,
              effortLabels: draftConfig.modules.effortLabels,
            },
            update: { ...draftConfig.update },
          });
          savedConfig = cloneConfig(st.config);
          draftConfig = cloneConfig(st.config);
          if (st.conflict) conflictInfo = st.conflict;
          syncInputsFromDraft(panel);
          renderConflictBanner(panel);
          refreshDirtyBadge();
          setFooterMsg(savedConfig.enabled ? '✓ 配置已保存并实时生效' : '✓ 配置已保存，界面已无损还原英文', 'ok');
        } catch (err) {
          setFooterMsg('保存失败：' + err.message, 'err');
        }
      });

      // One-Click Reset
      panel.querySelector('[data-action="reset-config"]')?.addEventListener('click', async () => {
        setFooterMsg('正在备份并一键重置为默认配置...', '');
        try {
          const res = await callBridge('resetConfig', { keepCustomDict: false });
          savedConfig = cloneConfig(res.status.config);
          draftConfig = cloneConfig(res.status.config);
          backupsData = res.backups || [];
          syncInputsFromDraft(panel);
          refreshDirtyBadge();
          if (activeTab === 'dict') void loadDictTab();
          if (activeTab === 'update') renderBackups(panel);
          setFooterMsg('✓ 已一键重置为默认配置（已自动创建备份快照）', 'ok');
        } catch (err) {
          setFooterMsg('重置失败：' + err.message, 'err');
        }
      });

      // Quick Reinject Repair
      panel.querySelector('[data-action="quick-repair"]')?.addEventListener('click', async () => {
        setFooterMsg('正在清理残留并强制重注汉化引擎...', '');
        try {
          const res = await callBridge('repair', { mode: 'reinject' });
          diagData = res.diagnostics;
          if (activeTab === 'repair') renderDiagnostics(panel);
          setFooterMsg('✓ 修复完成，当前窗口已重新注入并扫描', 'ok');
        } catch (err) {
          setFooterMsg('修复失败：' + err.message, 'err');
        }
      });

      // Dictionary actions
      panel.querySelector('[data-action="reload-dict"]')?.addEventListener('click', () => void loadDictTab());
      panel.querySelector('[data-action="clear-untrans"]')?.addEventListener('click', async () => {
        await callBridge('clearUntranslated');
        dictData.untranslated = [];
        renderDictLists(panel);
        setFooterMsg('✓ 已清空未汉化抓词记录', 'ok');
      });
      panel.querySelector('[data-action="add-custom"]')?.addEventListener('click', async () => {
        const kEl = panel.querySelector('[data-role="custom-key"]');
        const vEl = panel.querySelector('[data-role="custom-val"]');
        const key = (kEl?.value || '').trim();
        const value = (vEl?.value || '').trim();
        if (!key || !value) {
          setFooterMsg('请先填写英文原文和中文译文', 'err');
          return;
        }
        try {
          const res = await callBridge('updateCustomDict', { action: 'set', key, value });
          if (kEl) kEl.value = '';
          if (vEl) vEl.value = '';
          dictData.customExact = res.customExact || {};
          dictData.untranslated = res.untranslated || [];
          savedConfig.customExact = { ...dictData.customExact };
          draftConfig.customExact = { ...dictData.customExact };
          renderDictLists(panel);
          setFooterMsg(`✓ 已添加词条「${key} → ${value}」并立即生效`, 'ok');
        } catch (err) {
          setFooterMsg('添加失败：' + err.message, 'err');
        }
      });

      // Repair tab actions
      panel.querySelector('[data-action="run-diag"]')?.addEventListener('click', () => void loadDiagTab());
      panel.querySelector('[data-action="repair-reinject"]')?.addEventListener('click', async () => {
        const res = await callBridge('repair', { mode: 'reinject' });
        diagData = res.diagnostics;
        renderDiagnostics(panel);
        setFooterMsg('✓ 已完成强制重注修复', 'ok');
      });
      panel.querySelector('[data-action="repair-clear-custom"]')?.addEventListener('click', async () => {
        const res = await callBridge('repair', { mode: 'reset-custom-dict' });
        diagData = res.diagnostics;
        savedConfig = cloneConfig(res.status.config);
        draftConfig = cloneConfig(res.status.config);
        renderDiagnostics(panel);
        setFooterMsg('✓ 已清空自定义词典（自动备份）并重新注入', 'ok');
      });

      // Update tab actions
      panel.querySelector('[data-action="check-local"]')?.addEventListener('click', async () => {
        updateInfoText = '正在检查本地更新源...';
        renderUpdateText(panel);
        try {
          const res = await callBridge('checkUpdate', { mode: 'local', sourceDir: draftConfig.update.sourceDir });
          updateInfoText = !res.ok
            ? `检查失败：${res.error}`
            : res.hasUpdate
              ? `发现更新：v${res.installedVersion} → v${res.availableVersion}（变更 ${res.changedFiles.length} 个文件：${res.changedFiles.join(', ')}）`
              : `已是最新 (v${res.installedVersion})，所有文件哈希一致。`;
          renderUpdateText(panel);
        } catch (err) {
          updateInfoText = '检查失败：' + err.message;
          renderUpdateText(panel);
        }
      });

      panel.querySelector('[data-action="apply-local"]')?.addEventListener('click', async () => {
        updateInfoText = '正在创建备份并同步更新...';
        renderUpdateText(panel);
        try {
          const res = await callBridge('applyUpdate', { mode: 'local', sourceDir: draftConfig.update.sourceDir });
          savedConfig = cloneConfig(res.status.config);
          draftConfig = cloneConfig(res.status.config);
          backupsData = res.backups || [];
          updateInfoText = `✓ 更新成功！快照 ${res.backup?.id || ''}，同步 ${res.updatedFiles?.length || 0} 个文件。${res.serverChanged ? '后台正在热重启...' : ''}`;
          renderUpdateText(panel);
          renderBackups(panel);
          setFooterMsg('✓ 插件更新已应用并热重载', 'ok');
        } catch (err) {
          updateInfoText = '更新失败：' + err.message;
          renderUpdateText(panel);
        }
      });

      panel.querySelector('[data-action="apply-remote"]')?.addEventListener('click', async () => {
        updateInfoText = '正在拉取远程词典并热更新...';
        renderUpdateText(panel);
        try {
          const res = await callBridge('applyUpdate', {
            mode: 'remote-dict',
            remoteDictionaryUrl: draftConfig.update.remoteDictionaryUrl,
          });
          backupsData = res.backups || [];
          updateInfoText = `✓ 远程词典热更新成功！已备份快照 ${res.backup?.id || ''}`;
          renderUpdateText(panel);
          renderBackups(panel);
          setFooterMsg('✓ 远程词典已更新生效', 'ok');
        } catch (err) {
          updateInfoText = '远程更新失败：' + err.message;
          renderUpdateText(panel);
        }
      });

      panel.querySelector('[data-action="reload-backups"]')?.addEventListener('click', () => void loadBackupsTab());
    }

    function syncInputsFromDraft(panel) {
      const setChk = (k, v) => {
        const el = panel.querySelector(`[data-cfg="${k}"]`);
        if (el) el.checked = Boolean(v);
      };
      setChk('enabled', draftConfig.enabled);
      setChk('effortLabels', draftConfig.modules.effortLabels);
      const cpSel = panel.querySelector('[data-cfg="conflictPolicy"]');
      if (cpSel) cpSel.value = draftConfig.conflictPolicy || 'smart';
      const srcIn = panel.querySelector('[data-cfg="sourceDir"]');
      if (srcIn && document.activeElement !== srcIn) srcIn.value = draftConfig.update.sourceDir || '';
      const urlIn = panel.querySelector('[data-cfg="remoteDictionaryUrl"]');
      if (urlIn && document.activeElement !== urlIn) urlIn.value = draftConfig.update.remoteDictionaryUrl || '';
    }

    function renderConflictBanner(panel) {
      const box = panel.querySelector('[data-role="conflict-banner"]');
      if (!box) return;
      const c = conflictInfo;
      if (!c) {
        box.setAttribute('data-tone', 'ok');
        box.textContent = '✓ 未检测到其他汉化插件，当前全界面零闪烁汉化运行中';
        return;
      }
      box.setAttribute('data-tone', c.hasConflict ? 'warn' : 'ok');
      box.textContent = (c.hasConflict ? '⚠ ' : '✓ ') + (c.summary || '运行正常');
    }

    function renderUpdateText(panel) {
      const el = panel.querySelector('[data-role="update-msg"]');
      if (el) el.textContent = updateInfoText;
    }

    async function loadDictTab() {
      const panel = document.getElementById(PANEL_ID);
      if (!panel) return;
      try {
        dictData = await callBridge('getDictionary');
        renderDictLists(panel);
      } catch (err) {
        setFooterMsg('加载词典失败：' + err.message, 'err');
      }
    }

    function renderDictLists(panel) {
      const uBox = panel.querySelector('[data-role="untrans-list"]');
      const cBox = panel.querySelector('[data-role="custom-list"]');
      if (uBox) {
        const list = dictData.untranslated || [];
        uBox.innerHTML = list.length
          ? list.map((it) => `
            <div class="muzh-list-item">
              <div><div class="muzh-mono">${esc(it.text)}</div><div class="muzh-sub">页面: ${esc(it.route || '/')} · 控件: ${esc(it.role || 'text')} · ${it.count} 次</div></div>
              <button type="button" class="muzh-btn" data-size="sm" data-variant="primary" data-fill="${esc(it.text)}">填入翻译</button>
            </div>`).join('')
          : '<div class="muzh-sub">暂无未汉化的系统英文词条 🎉（浏览各页面或弹窗时会自动检测系统 UI 漏网英文）</div>';
        uBox.querySelectorAll('[data-fill]').forEach((b) => {
          b.addEventListener('click', () => {
            const kIn = panel.querySelector('[data-role="custom-key"]');
            const vIn = panel.querySelector('[data-role="custom-val"]');
            if (kIn) kIn.value = b.getAttribute('data-fill') || '';
            if (vIn) vIn.focus();
          });
        });
      }
      if (cBox) {
        const entries = Object.entries(dictData.customExact || {});
        cBox.innerHTML = entries.length
          ? entries.map(([k, v]) => `
            <div class="muzh-list-item">
              <div><span class="muzh-mono">${esc(k)}</span> <span class="muzh-sub">→</span> <strong>${esc(v)}</strong></div>
              <button type="button" class="muzh-btn" data-size="sm" data-variant="danger" data-del="${esc(k)}">删除</button>
            </div>`).join('')
          : '<div class="muzh-sub">尚未添加自定义词条</div>';
        cBox.querySelectorAll('[data-del]').forEach((b) => {
          b.addEventListener('click', async () => {
            const key = b.getAttribute('data-del') || '';
            const res = await callBridge('updateCustomDict', { action: 'delete', key });
            dictData.customExact = res.customExact || {};
            savedConfig.customExact = { ...dictData.customExact };
            draftConfig.customExact = { ...dictData.customExact };
            renderDictLists(panel);
            setFooterMsg(`✓ 已删除自定义词条「${key}」`, 'ok');
          });
        });
      }
    }

    async function loadDiagTab() {
      const panel = document.getElementById(PANEL_ID);
      if (!panel) return;
      const box = panel.querySelector('[data-role="diag-list"]');
      if (box) box.innerHTML = '<div class="muzh-sub">正在执行 6 项健康体检...</div>';
      try {
        diagData = await callBridge('diagnose');
        renderDiagnostics(panel);
      } catch (err) {
        if (box) box.innerHTML = `<div class="muzh-sub">体检失败：${esc(err.message)}</div>`;
      }
    }

    function renderDiagnostics(panel) {
      const box = panel.querySelector('[data-role="diag-list"]');
      if (!box || !diagData) return;
      box.innerHTML = (diagData.checks || []).map((c) => `
        <div class="muzh-list-item">
          <div><div class="muzh-row-title">${esc(c.title)}</div><div class="muzh-row-desc">${esc(c.detail)}</div></div>
          <span class="muzh-pill" data-tone="${esc(c.status)}">${c.status === 'ok' ? '正常' : c.status === 'warn' ? '注意' : '异常'}</span>
        </div>`).join('');
    }

    async function loadBackupsTab() {
      const panel = document.getElementById(PANEL_ID);
      if (!panel) return;
      try {
        const res = await callBridge('listBackups');
        backupsData = res.backups || [];
        renderBackups(panel);
      } catch {}
    }

    function renderBackups(panel) {
      const box = panel.querySelector('[data-role="backup-list"]');
      if (!box) return;
      if (!backupsData.length) {
        box.innerHTML = '<div class="muzh-sub">暂无备份快照</div>';
        return;
      }
      box.innerHTML = backupsData.map((b) => `
        <div class="muzh-list-item">
          <div>
            <div class="muzh-mono">${esc(b.id)}</div>
            <div class="muzh-sub">v${esc(b.pluginVersion)} · ${esc(b.reason)} · ${esc((b.createdAt || '').slice(0, 19).replace('T', ' '))}</div>
          </div>
          <button type="button" class="muzh-btn" data-size="sm" data-rb="${esc(b.id)}">一键回滚</button>
        </div>`).join('');
      box.querySelectorAll('[data-rb]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const backupId = btn.getAttribute('data-rb');
          setFooterMsg('正在回滚备份快照...', '');
          try {
            const res = await callBridge('rollbackBackup', { backupId });
            savedConfig = cloneConfig(res.status.config);
            draftConfig = cloneConfig(res.status.config);
            syncInputsFromDraft(panel);
            refreshDirtyBadge();
            setFooterMsg('✓ 已成功回滚快照并重新生效', 'ok');
          } catch (err) {
            setFooterMsg('回滚失败：' + err.message, 'err');
          }
        });
      });
    }

    function buildPanelElement() {
      const el = document.createElement('section');
      el.id = PANEL_ID;
      el.setAttribute('data-ag-no-i18n', '1');
      el.setAttribute('data-ag-muzh-ignore', '1');
      el.setAttribute('data-ag-owned', '1');
      el.innerHTML = `
        <div class="muzh-head">
          <div class="muzh-head-left">
            <div class="muzh-badge-icon">中</div>
            <div>
              <div class="muzh-title">模型与用量汉化 · 插件配置中心</div>
              <div class="muzh-sub">v${esc(pluginMeta.version || '1.1.0')} · 调整配置后点击「保存配置」生效，或随时「一键重置」</div>
            </div>
          </div>
          <span class="muzh-pill" data-role="state-pill" data-tone="ok">● 汉化已启用</span>
        </div>

        <div class="muzh-tabs" role="tablist">
          <button type="button" class="muzh-tab" data-tab="config" aria-selected="${activeTab === 'config'}">配置开关</button>
          <button type="button" class="muzh-tab" data-tab="dict" aria-selected="${activeTab === 'dict'}">词典与抓词</button>
          <button type="button" class="muzh-tab" data-tab="repair" aria-selected="${activeTab === 'repair'}">体检与修复</button>
          <button type="button" class="muzh-tab" data-tab="update" aria-selected="${activeTab === 'update'}">更新与回滚</button>
        </div>

        <div class="muzh-body">
          <div class="muzh-pane ${activeTab === 'config' ? 'is-active' : ''}" data-pane="config">
            <div class="muzh-alert" data-role="conflict-banner" data-tone="ok">✓ 正在检测第三方汉化插件状态...</div>
            <div class="muzh-row">
              <div>
                <div class="muzh-row-title">启用全界面汉化（总开关）</div>
                <div class="muzh-row-desc">全程零闪烁汉化 Antigravity 顶栏、侧边栏、首页、设置、自定义页、模型/用量菜单与弹窗；关闭并保存后立刻无损还原英文</div>
              </div>
              <label class="muzh-switch"><input type="checkbox" data-cfg="enabled" /><span class="muzh-slider"></span></label>
            </div>
            <div class="muzh-row">
              <div>
                <div class="muzh-row-title">汉化推理等级词条</div>
                <div class="muzh-row-desc">开启时将 High / Medium / Low / Auto 显示为 高 / 中 / 低 / 自动；关闭则保留英文等级词条（其余界面仍保持中文）</div>
              </div>
              <label class="muzh-switch"><input type="checkbox" data-cfg="effortLabels" /><span class="muzh-slider"></span></label>
            </div>
            <div class="muzh-row">
              <div>
                <div class="muzh-row-title">第三方汉化冲突策略</div>
                <div class="muzh-row-desc">检测到其他汉化插件（如 Obsidian Prism）启用时，智能让路可避免打架闪烁，并专注补全对方未汉化的模型/用量区域</div>
              </div>
              <select class="muzh-select" data-cfg="conflictPolicy">
                <option value="smart">智能让路（推荐）</option>
                <option value="full">强制全接管</option>
                <option value="yieldAll">遇冲突暂停</option>
              </select>
            </div>
          </div>

          <div class="muzh-pane ${activeTab === 'dict' ? 'is-active' : ''}" data-pane="dict">
            <div class="muzh-section-head">
              <span>自动捕获的未汉化英文词条</span>
              <div class="muzh-btn-row">
                <button type="button" class="muzh-btn" data-size="sm" data-action="reload-dict">刷新抓词</button>
                <button type="button" class="muzh-btn" data-size="sm" data-action="clear-untrans">清空记录</button>
              </div>
            </div>
            <div data-role="untrans-list" style="margin-bottom:12px;"></div>

            <div class="muzh-section-head"><span>添加自定义中文覆盖</span></div>
            <div class="muzh-grid-3">
              <input class="muzh-input" data-role="custom-key" placeholder="英文原文（如 Fast mode）" />
              <input class="muzh-input" data-role="custom-val" placeholder="中文译文（如 快速模式）" />
              <button type="button" class="muzh-btn" data-variant="primary" data-action="add-custom">添加并生效</button>
            </div>
            <div data-role="custom-list"></div>
          </div>

          <div class="muzh-pane ${activeTab === 'repair' ? 'is-active' : ''}" data-pane="repair">
            <div class="muzh-section-head">
              <span>运行环境与兼容性体检</span>
              <button type="button" class="muzh-btn" data-size="sm" data-variant="primary" data-action="run-diag">重新体检</button>
            </div>
            <div data-role="diag-list" style="margin-bottom:12px;"></div>
            <div class="muzh-btn-row">
              <button type="button" class="muzh-btn" data-variant="primary" data-action="repair-reinject">强制清理并重新注入</button>
              <button type="button" class="muzh-btn" data-variant="danger" data-action="repair-clear-custom">清空自定义词典（自动备份）</button>
            </div>
          </div>

          <div class="muzh-pane ${activeTab === 'update' ? 'is-active' : ''}" data-pane="update">
            <div class="muzh-field">
              <label>本地源码目录（含 plugin.json）</label>
              <input class="muzh-input muzh-mono" data-cfg="sourceDir" placeholder="例如：/path/to/model-usage-zh" />
            </div>
            <div class="muzh-field">
              <label>远程词典 JSON 地址（可选，需 HTTPS）</label>
              <input class="muzh-input muzh-mono" data-cfg="remoteDictionaryUrl" placeholder="https://example.com/dictionary.zh-CN.json" />
            </div>
            <div class="muzh-btn-row" style="margin-bottom:8px;">
              <button type="button" class="muzh-btn" data-action="check-local">检查本地更新</button>
              <button type="button" class="muzh-btn" data-variant="primary" data-action="apply-local">应用本地更新</button>
              <button type="button" class="muzh-btn" data-action="apply-remote">拉取远程词典</button>
            </div>
            <div class="muzh-sub" data-role="update-msg" style="margin-bottom:12px;">${esc(updateInfoText)}</div>

            <div class="muzh-section-head">
              <span>备份快照与一键回滚</span>
              <button type="button" class="muzh-btn" data-size="sm" data-action="reload-backups">刷新快照</button>
            </div>
            <div data-role="backup-list"></div>
          </div>
        </div>

        <div class="muzh-footer">
          <div class="muzh-msg" data-role="footer-msg" data-tone="${esc(statusMsg.tone)}">${esc(statusMsg.text)}</div>
          <div class="muzh-btn-row">
            <button type="button" class="muzh-btn" data-action="quick-repair">一键修复</button>
            <button type="button" class="muzh-btn" data-variant="danger" data-action="reset-config">一键重置</button>
            <button type="button" class="muzh-btn" data-variant="primary" data-action="save-config">保存配置</button>
          </div>
        </div>
      `;
      syncInputsFromDraft(el);
      bindPanelEvents(el);
      return el;
    }

    function syncMount() {
      if (destroyed) return;
      const existing = document.getElementById(PANEL_ID);
      if (!isOnPluginDetailPage()) {
        if (existing) existing.remove();
        return;
      }
      if (existing && existing.isConnected) {
        refreshDirtyBadge();
        return;
      }
      const anchor = findMountAnchor();
      if (!anchor) return;
      ensureStyle();
      const panel = buildPanelElement();
      // Insert right after the top header block (first child) so it sits prominently above README
      const firstBlock = anchor.firstElementChild;
      if (firstBlock && firstBlock.nextSibling) {
        anchor.insertBefore(panel, firstBlock.nextSibling);
      } else {
        anchor.appendChild(panel);
      }
      refreshDirtyBadge();
      // Pull fresh state from sidecar backend on mount
      void callBridge('getStatus')
        .then((st) => {
          if (destroyed || !panel.isConnected || !st?.config) return;
          if (st.conflict) conflictInfo = st.conflict;
          if (!isDirty()) {
            savedConfig = cloneConfig(st.config);
            draftConfig = cloneConfig(st.config);
            syncInputsFromDraft(panel);
          }
          renderConflictBanner(panel);
          refreshDirtyBadge();
        })
        .catch(() => {});
    }

    function scheduleMount() {
      if (destroyed || mountTimer) return;
      mountTimer = setTimeout(() => {
        mountTimer = 0;
        syncMount();
      }, 120);
    }

    // Hook SPA navigation + lightweight DOM observer
    const onPop = () => scheduleMount();
    window.addEventListener('popstate', onPop);
    const origPush = history.pushState;
    const origReplace = history.replaceState;
    history.pushState = function () {
      const r = origPush.apply(this, arguments);
      scheduleMount();
      return r;
    };
    history.replaceState = function () {
      const r = origReplace.apply(this, arguments);
      scheduleMount();
      return r;
    };

    if (document.body) {
      routeObserver = new MutationObserver(() => {
        if (isOnPluginDetailPage() && !document.getElementById(PANEL_ID)) {
          scheduleMount();
        } else if (!isOnPluginDetailPage() && document.getElementById(PANEL_ID)) {
          document.getElementById(PANEL_ID)?.remove();
        }
      });
      routeObserver.observe(document.body, { childList: true, subtree: true });
    }

    syncMount();

    const api = {
      syncConfig: (nextCfg, nextMeta) => {
        if (nextMeta) pluginMeta = nextMeta;
        if (nextCfg) {
          const dirty = isDirty();
          savedConfig = cloneConfig(nextCfg);
          if (!dirty) {
            draftConfig = cloneConfig(nextCfg);
            const panel = document.getElementById(PANEL_ID);
            if (panel) syncInputsFromDraft(panel);
          }
          refreshDirtyBadge();
        }
      },
      destroy: () => {
        if (destroyed) return;
        destroyed = true;
        if (mountTimer) { clearTimeout(mountTimer); mountTimer = 0; }
        window.removeEventListener('popstate', onPop);
        if (history.pushState !== origPush) history.pushState = origPush;
        if (history.replaceState !== origReplace) history.replaceState = origReplace;
        if (routeObserver) { try { routeObserver.disconnect(); } catch {} routeObserver = null; }
        document.getElementById(PANEL_ID)?.remove();
        document.getElementById(STYLE_ID)?.remove();
        if (root[UI_GLOBAL_KEY] === api) delete root[UI_GLOBAL_KEY];
      },
    };

    root[UI_GLOBAL_KEY] = api;
    return api;
  }

  root.__agModelUsageZhUiFactory = createSettingsUiController;
})(typeof globalThis !== 'undefined' ? globalThis : window);
