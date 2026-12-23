// ============================================================================
// Cadence Clinical · Podium Source — Unified Cloud & Local Demo API Client
// ============================================================================

window.PS_API = (function () {
  const LS_USERS = 'podium_source_users_v1';
  const LS_SESSION = 'podium_source_session_v1';
  const LS_STUDIES = 'podium_source_sdr_v1';
  const CADENCE_ADMIN_URL = 'https://cadenceclinical-admin.netlify.app';

  let mode = 'detecting';
  let peerSsoToken = '';
  const _busy = new Map();
  let _seq = 0;
  const _listeners = new Set();

  function emitBusy() {
    const vals = Array.from(_busy.values());
    _listeners.forEach((fn) => { try { fn({ active: vals.length > 0, label: vals[vals.length - 1] || '' }); } catch (e) {} });
  }
  function beginBusy(label) { const id = ++_seq; _busy.set(id, label || 'Working...'); emitBusy(); return id; }
  function updateBusy(id, label) { if (_busy.has(id)) { _busy.set(id, label); emitBusy(); } }
  function endBusy(id) { if (_busy.delete(id)) emitBusy(); }
  function onBusyChange(fn) { _listeners.add(fn); return () => _listeners.delete(fn); }

  function defaultLocalUsers() {
    return [
      {
        id: 'usr-ps-admin',
        email: 'admin@cadenceclinical.com',
        password: 'admin123',
        firstName: 'David',
        lastName: 'Nader',
        role: 'admin',
        organization: 'Cadence Clinical',
        active: true,
        allowedStudyIds: null
      },
      {
        id: 'usr-ps-apex',
        email: 's.chen@apexbiotherapeutics.com',
        password: 'demo1234',
        firstName: 'Sarah',
        lastName: 'Chen',
        role: 'sponsor_lead',
        organization: 'Apex BioTherapeutics',
        active: true,
        allowedStudyIds: ['sdr-onc-301']
      },
      {
        id: 'usr-ps-bhz',
        email: 'm.sterling@biohorizon.io',
        password: 'demo1234',
        firstName: 'Dr. Marcus',
        lastName: 'Sterling',
        role: 'sponsor_lead',
        organization: 'BioHorizon Immunology',
        active: true,
        allowedStudyIds: ['sdr-imm-204']
      }
    ];
  }

  function readLS(k, fn) {
    try { const r = localStorage.getItem(k); if (r) return JSON.parse(r); } catch (e) {}
    const v = fn();
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
    return v;
  }
  function writeLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  async function apiFetch(path, opts) {
    const o = opts || {};
    const bId = o.silent ? null : beginBusy(o.busyLabel || 'Syncing USDM repository...');
    try {
      const resp = await fetch(path, {
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        method: o.method || 'GET',
        body: o.body
      });
      const txt = await resp.text();
      let data = {};
      try { data = txt ? JSON.parse(txt) : {}; } catch (e) { data = { error: txt.slice(0, 180) }; }
      if (!resp.ok) throw new Error(data.error || `Request failed (${resp.status})`);
      return data;
    } finally {
      if (bId !== null) endBusy(bId);
    }
  }

  function decorateSuiteUrl(rawUrl) {
    if (!peerSsoToken || !rawUrl) return rawUrl;
    try {
      const u = new URL(rawUrl);
      if (/\.netlify\.app$/i.test(u.hostname) && !u.searchParams.has('sso')) {
        u.searchParams.set('sso', peerSsoToken);
        return u.toString();
      }
    } catch (e) {}
    return rawUrl;
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('click', (e) => {
      if (!peerSsoToken || !e.target || !e.target.closest) return;
      const a = e.target.closest('a[href]');
      if (!a) return;
      const href = a.getAttribute('href') || '';
      if (/^https:\/\/(podium-[a-z0-9-]+|sitepulse-ssu)\.netlify\.app/i.test(href)) {
        a.href = decorateSuiteUrl(href);
      }
    }, true);
  }

  async function init() {
    if (window.location.protocol !== 'file:') {
      try {
        const resp = await fetch('/api/auth/me', { credentials: 'same-origin' });
        if (resp.ok && (resp.headers.get('content-type') || '').includes('application/json')) {
          const data = await resp.json();
          mode = 'netlify';
          if (data.peerSsoToken) peerSsoToken = data.peerSsoToken;
          return { mode: 'netlify', ...data };
        }
      } catch (e) {}
    }
    mode = 'local';
    const users = readLS(LS_USERS, defaultLocalUsers);
    const sid = localStorage.getItem(LS_SESSION);
    const u = sid ? users.find((x) => x.id === sid && x.active) : null;
    return { mode: 'local', user: u || null, needsSetup: users.length === 0 };
  }

  function getMode() { return mode; }

  async function setupAdmin(payload) {
    if (mode === 'netlify') {
      const res = await apiFetch('/api/auth/setup', { method: 'POST', body: JSON.stringify(payload) });
      if (res.peerSsoToken) peerSsoToken = res.peerSsoToken;
      return res.user;
    }
    const users = readLS(LS_USERS, defaultLocalUsers);
    const u = { id: 'usr-' + Date.now(), ...payload, role: 'admin', active: true, allowedStudyIds: null };
    users.push(u);
    writeLS(LS_USERS, users);
    localStorage.setItem(LS_SESSION, u.id);
    return u;
  }

  async function login(email, password) {
    if (mode === 'netlify') {
      const res = await apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      if (res.peerSsoToken) peerSsoToken = res.peerSsoToken;
      return res.user;
    }
    const users = readLS(LS_USERS, defaultLocalUsers);
    const u = users.find((x) => x.email.toLowerCase() === String(email || '').trim().toLowerCase() && x.password === password);
    if (!u) throw new Error('Invalid email or password.');
    localStorage.setItem(LS_SESSION, u.id);
    return u;
  }

  async function exchangeSso(ssoToken) {
    if (mode === 'netlify') {
      const res = await apiFetch('/api/auth/sso-exchange', { method: 'POST', body: JSON.stringify({ ssoToken }), busyLabel: 'Signing in via Cadence SSO...' });
      if (res.peerSsoToken) peerSsoToken = res.peerSsoToken;
      return res.user;
    }
    throw new Error('Local mode');
  }

  async function logout() {
    peerSsoToken = '';
    if (mode === 'netlify') return apiFetch('/api/auth/logout', { method: 'POST', body: '{}' });
    localStorage.removeItem(LS_SESSION);
  }

  async function loadStudies(user) {
    const samples = window.PS_SAMPLES ? window.PS_SAMPLES.getSampleSdrStudies() : [];
    if (mode === 'netlify') {
      const res = await apiFetch('/api/studies', { busyLabel: 'Loading Study Definitions Repository...' });
      const current = Array.isArray(res.studies) ? res.studies : [];
      if (current.length === 0 && samples.length > 0) {
        try {
          await apiFetch('/api/studies?insertOnly=1', { method: 'POST', body: JSON.stringify({ studies: samples }), silent: true });
          const after = await apiFetch('/api/studies', { silent: true });
          if (Array.isArray(after.studies) && after.studies.length > 0) return after.studies;
        } catch (e) {}
      } else {
        const crdSample = samples.find((s) => s.code === 'CRD-405');
        if (crdSample && !current.some((s) => String(s.code || '').toUpperCase() === 'CRD-405')) {
          try {
            await apiFetch('/api/studies?insertOnly=1', { method: 'POST', body: JSON.stringify({ studies: [crdSample] }), silent: true });
            const refreshed = await apiFetch('/api/studies', { silent: true });
            if (Array.isArray(refreshed.studies)) return refreshed.studies;
          } catch (e) {}
        }
      }
      return current;
    }
    const all = readLS(LS_STUDIES, () => samples);
    if (!all.some((s) => s.code === 'CRD-405')) {
      const crd = samples.find((s) => s.code === 'CRD-405');
      if (crd) { all.push(crd); writeLS(LS_STUDIES, all); }
    }
    if (!user || user.role === 'admin') return all;
    return all.filter((s) => {
      if (Array.isArray(user.allowedStudyIds) && user.allowedStudyIds.length > 0) {
        const up = user.allowedStudyIds.map((x) => String(x).toUpperCase());
        return up.includes(String(s.id).toUpperCase()) || up.includes(String(s.code).toUpperCase());
      }
      return !user.organization || s.sponsor.toLowerCase() === user.organization.toLowerCase();
    });
  }

  async function seedStudies(studies) {
    if (mode === 'netlify') return apiFetch('/api/studies', { method: 'POST', body: JSON.stringify({ studies }) });
    writeLS(LS_STUDIES, studies);
    return { ok: true };
  }

  async function saveStudy(study) {
    if (mode === 'netlify') {
      const res = await apiFetch(`/api/studies/${encodeURIComponent(study.id)}`, { method: 'PUT', body: JSON.stringify(study), busyLabel: 'Saving USDM Study Graph...' });
      // Refresh peerSsoToken silently so any newly authored study code is immediately authorized for cross-module handoffs
      fetch('/api/auth/me', { credentials: 'same-origin' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (d && d.peerSsoToken) peerSsoToken = d.peerSsoToken; })
        .catch(() => {});
      return res;
    }
    const all = readLS(LS_STUDIES, () => window.PS_SAMPLES ? window.PS_SAMPLES.getSampleSdrStudies() : []);
    const idx = all.findIndex((x) => x.id === study.id);
    if (idx >= 0) all[idx] = study; else all.unshift(study);
    writeLS(LS_STUDIES, all);
    return { ok: true };
  }

  async function runAiSourceMode(modeType, payload, onStatus) {
    if (mode !== 'netlify') {
      return { aiPowered: false, reason: 'Local preview mode — deploy Podium Source to Netlify to run live Claude Opus 5.5 USDM digitization & diffing.' };
    }
    const busyId = beginBusy('Claude Opus 5.5 is digitizing USDM definitions...');
    try {
      const resp = await fetch('/api/ai/source', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: modeType, payload })
      });
      if (!resp.ok) return { aiPowered: false, reason: (await resp.text()).slice(0, 180) };
      const reader = resp.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      let out = null;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split('\n\n');
        buf = parts.pop() || '';
        for (const p of parts) {
          const line = p.trim();
          if (!line.startsWith('data:')) continue;
          try {
            const evt = JSON.parse(line.slice(5).trim());
            if (evt.type === 'status' && evt.message) {
              updateBusy(busyId, evt.message);
              if (onStatus) onStatus(evt.message);
            } else if (evt.type === 'result') {
              out = { aiPowered: true, result: evt.result };
            } else if (evt.type === 'fallback') {
              out = { aiPowered: false, reason: evt.reason };
            }
          } catch (e) {}
        }
      }
      return out || { aiPowered: false, reason: 'Stream ended early.' };
    } finally {
      endBusy(busyId);
    }
  }

  async function askSourceCoPilot({ question, studyContext, onDelta }) {
    if (mode !== 'netlify') {
      if (onDelta) onDelta('Deploy **Podium Source** to Netlify to query **Claude Opus 5.5** live across your USDM Study Graph and Investigator\'s Brochure Reference Safety Information!');
      return;
    }
    const bId = beginBusy('Claude Opus 5.5 USDM Analyst is thinking...');
    try {
      const resp = await fetch('/api/ai/source', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'ask', payload: { question, studyContext } })
      });
      const reader = resp.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split('\n\n');
        buf = parts.pop() || '';
        for (const p of parts) {
          const line = p.trim();
          if (!line.startsWith('data:')) continue;
          const evt = JSON.parse(line.slice(5).trim());
          if (evt.type === 'delta' && evt.text && onDelta) onDelta(evt.text);
        }
      }
    } finally {
      endBusy(bId);
    }
  }

  async function sendSupportMessage(payload) {
    const resp = await fetch(`${CADENCE_ADMIN_URL}/api/public/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, sourceApp: 'Podium Source' })
    });
    if (!resp.ok) throw new Error('Could not send support message.');
    return resp.json();
  }

  return {
    init,
    getMode,
    getPeerSsoToken: () => peerSsoToken,
    onBusyChange,
    beginBusy,
    endBusy,
    setupAdmin,
    login,
    exchangeSso,
    logout,
    loadStudies,
    seedStudies,
    saveStudy,
    decorateSuiteUrl,
    runAiSourceMode,
    askSourceCoPilot,
    sendSupportMessage
  };
})();
