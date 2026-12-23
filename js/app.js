// ============================================================================
// Cadence Clinical · Podium Source — Sponsor-Facing USDM / DDF Hub Controller
// ============================================================================

(function () {
  'use strict';

  const ACTIVATE_URL = 'https://sitepulse-ssu.netlify.app';
  const COMPLIANCE_URL = 'https://podium-compliance.netlify.app';

  const SSU_GATES = [
    { key: 'centralImaging', category: 'Vendor / Imaging', name: 'BICR Imaging Manual Receipt & Site Scanner Phantom Qualification' },
    { key: 'coldChainMinus80', category: 'Pharmacy / IP', name: '-80°C Freezer Calibration Certificate & Temperature Excursion Logger' },
    { key: 'unblindedPharmacist', category: 'Pharmacy / IP', name: 'Dedicated Unblinded Pharmacist Delegation & Blinding Plan' },
    { key: 'specialtyBiopsyLab', category: 'Central Lab', name: 'Central Pathology / Biomarker Tissue & Slide Kit Readiness' },
    { key: 'ecoaProDevices', category: 'Clinical Systems', name: 'ePRO / eCOA Patient Device Provisioning & Site Certification' },
    { key: 'companionDiagnostic', category: 'Diagnostics / CDx', name: 'Investigational Assay / CDx IRB Approval & Lab Portal Access' }
  ];

  const state = {
    mode: 'local',
    user: null,
    studies: [],
    activeStudyId: null,
    activeView: 'vault',
    usdmSubTab: 'estimands', // 'estimands' | 'soa' | 'ib' | 'design'
    stagedUpload: null,
    copilotMsgs: []
  };

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function showToast(msg, type) {
    const box = document.getElementById('toast-box');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast-item' + (type ? ' ' + type : '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 4200);
  }

  function openModal(html) {
    const bd = document.getElementById('modal-backdrop');
    const dlg = document.getElementById('modal-dialog');
    if (!bd || !dlg) return;
    dlg.innerHTML = html;
    bd.classList.remove('hidden');
  }
  function closeModal() { document.getElementById('modal-backdrop')?.classList.add('hidden'); }

  function canEdit() {
    return state.user && state.user.role !== 'read_only';
  }

  function getActiveStudy() {
    return state.studies.find((s) => s.id === state.activeStudyId) || state.studies[0] || null;
  }

  function toBase64UrlUtf8(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeBase64UrlUtf8(encoded) {
    const b64 = String(encoded || '').replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const bin = atob(b64 + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder('utf-8').decode(bytes));
  }

  window.PS_API.onBusyChange(({ active, label }) => {
    document.getElementById('busy-bar')?.classList.toggle('hidden', !active);
    document.getElementById('busy-pill')?.classList.toggle('hidden', !active);
    if (label) document.getElementById('busy-label').textContent = label;
  });

  // --------------------------------------------------------------------------
  // Boot & Auth
  // --------------------------------------------------------------------------
  async function boot() {
    document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'modal-backdrop') closeModal();
    });

    const sp = new URLSearchParams(window.location.search);
    const ssoToken = sp.get('sso');
    const ingestBp = sp.get('ingestBlueprint');
    if (ingestBp) {
      try { sessionStorage.setItem('podium_source_pending_bp', ingestBp); } catch (e) {}
    }

    const initRes = await window.PS_API.init();
    state.mode = initRes.mode;

    if (ssoToken && state.mode === 'netlify') {
      try {
        const u = await window.PS_API.exchangeSso(ssoToken);
        window.history.replaceState({}, '', window.location.pathname);
        await enterWorkspace(u);
        return;
      } catch (e) {
        showToast(e.message || 'SSO link expired — please sign in.', 'error');
      }
    }

    if (initRes.user) {
      await enterWorkspace(initRes.user);
    } else if (initRes.needsSetup) {
      renderSetupCard();
    } else {
      renderLoginCard();
    }
  }

  function renderLoginCard() {
    const card = document.getElementById('auth-card');
    const isLocal = state.mode === 'local';
    card.innerHTML = `
      <h2 style="margin:0 0 6px;font-size:22px;font-weight:800;">Sign In to Podium Source</h2>
      <p style="margin:0 0 18px;color:var(--text-secondary);font-size:13.5px;">Access your company's controlled Protocol &amp; IB Vault and digitized USDM Study Repository.</p>
      <form id="login-form" class="form-grid" style="grid-template-columns:1fr;">
        <div class="form-group">
          <label class="form-label">Work Email</label>
          <input id="li-email" type="email" class="form-input" required placeholder="name@sponsor.com" />
        </div>
        <div class="form-group">
          <label class="form-label">Password</label>
          <input id="li-pw" type="password" class="form-input" required placeholder="••••••••" />
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;padding:12px;">Sign In to Study Repository &rarr;</button>
      </form>
      ${isLocal ? `
        <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border-light);">
          <div class="form-label" style="margin-bottom:8px;">Instant Local Demo Accounts (Multi-Sponsor Scoped):</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm" data-demo="admin@cadenceclinical.com" data-pw="admin123">Cadence Admin (All Studies)</button>
            <button type="button" class="btn btn-secondary btn-sm" data-demo="s.chen@apexbiotherapeutics.com" data-pw="demo1234">Apex Sponsor (ONC-301 Only)</button>
            <button type="button" class="btn btn-secondary btn-sm" data-demo="m.sterling@biohorizon.io" data-pw="demo1234">BioHorizon Sponsor (IMM-204 Only)</button>
          </div>
        </div>
      ` : ''}
    `;

    card.querySelector('#login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const u = await window.PS_API.login(card.querySelector('#li-email').value.trim(), card.querySelector('#li-pw').value);
        await enterWorkspace(u);
      } catch (err) { showToast(err.message, 'error'); }
    });
    card.querySelectorAll('[data-demo]').forEach((b) => {
      b.addEventListener('click', async () => {
        const u = await window.PS_API.login(b.dataset.demo, b.dataset.pw);
        await enterWorkspace(u);
      });
    });
  }

  function renderSetupCard() {
    const card = document.getElementById('auth-card');
    card.innerHTML = `
      <h2 style="margin:0 0 6px;font-size:22px;font-weight:800;">Initialize Podium Source</h2>
      <p style="margin:0 0 18px;color:var(--text-secondary);font-size:13.5px;">Create primary administrator credentials (or launch directly via Cadence Admin SSO).</p>
      <form id="su-form" class="form-grid">
        <div class="form-group"><label class="form-label">First Name</label><input id="su-f" class="form-input" required /></div>
        <div class="form-group"><label class="form-label">Last Name</label><input id="su-l" class="form-input" required /></div>
        <div class="form-group full"><label class="form-label">Email</label><input id="su-e" type="email" class="form-input" required /></div>
        <div class="form-group full"><label class="form-label">Password (8+ chars)</label><input id="su-p" type="password" minlength="8" class="form-input" required /></div>
        <div class="form-group full"><button type="submit" class="btn btn-primary" style="width:100%;padding:12px;">Initialize Repository &rarr;</button></div>
      </form>
    `;
    card.querySelector('#su-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const u = await window.PS_API.setupAdmin({
          firstName: card.querySelector('#su-f').value.trim(),
          lastName: card.querySelector('#su-l').value.trim(),
          email: card.querySelector('#su-e').value.trim(),
          password: card.querySelector('#su-p').value,
          organization: 'Cadence Clinical'
        });
        await enterWorkspace(u);
      } catch (err) { showToast(err.message, 'error'); }
    });
  }

  async function enterWorkspace(user) {
    state.user = user;
    document.getElementById('auth-gate')?.classList.add('hidden');
    document.getElementById('app-shell')?.classList.remove('hidden');
    document.getElementById('mode-badge').textContent = state.mode === 'netlify' ? 'USDM CLOUD' : 'LOCAL DEMO';

    let list = await window.PS_API.loadStudies(user);
    if (list.length === 0 && user.role === 'admin' && window.PS_SAMPLES) {
      await window.PS_API.seedStudies(window.PS_SAMPLES.getSampleSdrStudies());
      list = await window.PS_API.loadStudies(user);
    }
    // Auto-clean any legacy title polluted by the old pre-PDF.js extractor
    for (const s of list) {
      if (typeof s.title === 'string' && /^not extractable:/i.test(s.title.trim())) {
        s.title = 'Drop Protocol PDF or Word (.docx) below to digitize CDISC USDM v3.0 definitions';
      }
    }
    state.studies = list;
    state.activeStudyId = list[0]?.id || null;

    // Check if Podium Protocol pushed a locked protocol blueprint (?ingestBlueprint=...)
    const pendingBp = sessionStorage.getItem('podium_source_pending_bp');
    if (pendingBp) {
      sessionStorage.removeItem('podium_source_pending_bp');
      try {
        window.history.replaceState({}, '', window.location.pathname);
        const bp = decodeBase64UrlUtf8(pendingBp);
        await ingestProtocolBlueprintPacket(bp);
      } catch (e) { /* ignore */ }
    }

    document.getElementById('user-avatar').textContent = ((user.firstName || 'U')[0] + (user.lastName || '')[0]).toUpperCase();
    document.getElementById('user-name').textContent = `${user.firstName} ${user.lastName}`;
    document.getElementById('user-org').textContent = user.organization || 'Authorized User';

    bindShell();
    renderSelector();
    renderTopbar();
    renderView();
  }

  async function ingestProtocolBlueprintPacket(bp) {
    const code = String(bp.code || 'NEW-101').trim();
    let target = state.studies.find((s) => s.code.toLowerCase() === code.toLowerCase());
    const today = new Date().toISOString().slice(0, 10);

    if (!target) {
      target = {
        id: 'sdr-' + code.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now().toString(36),
        code,
        studyName: bp.studyName || code,
        title: bp.title || code,
        sponsor: bp.sponsor || state.user?.organization || 'Sponsor',
        cro: bp.cro || '',
        phase: bp.phase || 'Phase II',
        therapeuticArea: bp.therapeuticArea || 'Clinical',
        indication: bp.indication || '',
        interventionalModel: 'Parallel Assignment',
        blinding: 'Per Protocol',
        randomizationRatio: '1:1',
        stratificationFactors: [],
        sampleSizeN: Number(bp.sampleSizeN) || 200,
        targetSites: Number(bp.targetSites) || 35,
        plannedCountries: bp.plannedCountries || ['United States'],
        targetLpiDate: bp.targetLpiDate || '',
        originMode: 'Published from Podium Protocol',
        activeProtocolVersion: 'Protocol v1.0 (Filed from Podium Protocol)',
        activeIbVersion: 'Pending IB Upload',
        usdmStatus: 'USDM v3.0 Protocol Digitized',
        sourceDocuments: [],
        objectivesAndEstimands: [
          {
            id: 'oe-bp-1',
            level: 'Primary',
            objective: `To evaluate clinical efficacy measured by ${bp.primaryEndpoint || 'primary endpoint'}.`,
            endpoint: bp.primaryEndpoint || 'Primary Endpoint',
            estimandPopulation: `Intent-to-Treat (N=${bp.sampleSizeN || 200})`,
            intercurrentEventStrategy: 'Treatment policy',
            summaryMeasure: 'Primary treatment effect estimate'
          }
        ],
        arms: [{ name: 'Investigational Arm', type: 'Experimental', regimen: 'Per locked protocol' }],
        epochs: ['Screening', 'Treatment', 'Follow-Up'],
        soa: bp.soa || { visits: [], rows: [] },
        biomedicalConcepts: [],
        eligibility: bp.eligibility || { inclusion: [], exclusion: [] },
        ibIntelligence: {
          ibVersion: 'Upload Investigator\'s Brochure in Vault to populate RSI',
          mechanismAndPkSummary: '',
          ipStorageAndPreparation: '',
          prohibitedConMedsFromDdi: [],
          icfCoreRiskSummary: '',
          rsiExpectedSars: []
        },
        operationalRequirements: bp.operationalRequirements || {},
        amendmentDiff: { comparedVersions: 'Initial Filing', summary: 'v1.0 Baseline established.', structuredDiffs: [], downstreamImpacts: [] }
      };
      state.studies.unshift(target);
    }

    target.sourceDocuments = target.sourceDocuments || [];
    target.sourceDocuments.unshift({
      id: 'sdoc-' + Date.now().toString(36),
      docCategory: 'Protocol',
      versionLabel: 'Protocol v1.0 (Locked Blueprint)',
      fileName: `${code}_Locked_Protocol_Blueprint.json`,
      sourceOrigin: 'Podium Protocol 1-Click File',
      uploadedAt: today,
      active: true,
      notes: 'Filed directly from Podium Protocol upon final QC.'
    });
    target.activeProtocolVersion = 'Protocol v1.0 (Locked Blueprint)';
    state.activeStudyId = target.id;
    await window.PS_API.saveStudy(target);
    showToast(`Filed ${code} from Podium Protocol into Podium Source SDR!`);
  }

  let _bound = false;
  function bindShell() {
    if (_bound) return;
    _bound = true;

    document.querySelectorAll('.sidebar-nav .nav-btn[data-view]').forEach((b) => {
      b.addEventListener('click', () => {
        state.activeView = b.dataset.view;
        document.querySelectorAll('.sidebar-nav .nav-btn[data-view]').forEach((x) => x.classList.toggle('active', x.dataset.view === state.activeView));
        renderView();
      });
    });

    document.getElementById('sdr-selector')?.addEventListener('change', (e) => {
      state.activeStudyId = e.target.value;
      state.stagedUpload = null;
      renderSelector();
      renderTopbar();
      renderView();
    });

    document.getElementById('btn-new-sdr')?.addEventListener('click', openNewStudySdrModal);
    document.getElementById('btn-support')?.addEventListener('click', openSupportModal);
    document.getElementById('btn-logout')?.addEventListener('click', async () => {
      await window.PS_API.logout();
      document.getElementById('app-shell')?.classList.add('hidden');
      document.getElementById('auth-gate')?.classList.remove('hidden');
      renderLoginCard();
    });
  }

  function renderSelector() {
    const sel = document.getElementById('sdr-selector');
    const meta = document.getElementById('sdr-meta');
    if (!sel) return;
    sel.innerHTML = state.studies.map((s) => `<option value="${esc(s.id)}" ${s.id === state.activeStudyId ? 'selected' : ''}>${esc(s.code)} · ${esc(s.studyName || s.indication)}</option>`).join('');
    const st = getActiveStudy();
    if (meta && st) {
      meta.innerHTML = `${esc(st.phase)} &middot; ${esc(st.sponsor)}<br/><span style="color:var(--mint-300);">${esc(st.originMode || '')}</span>`;
    }
  }

  function renderTopbar() {
    const top = document.getElementById('sdr-topbar');
    const st = getActiveStudy();
    if (!top || !st) return;

    top.innerHTML = `
      <div class="topbar-flex">
        <div style="flex:1;min-width:260px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
            <span class="code-pill">${esc(st.code)}</span>
            <span class="badge badge-mint">${esc(st.usdmStatus || 'USDM v3.0')}</span>
            <span style="font-size:12px;color:var(--text-muted);font-weight:600;">Sponsor: ${esc(st.sponsor)} &middot; ${esc(st.phase)} &middot; N=${esc(st.sampleSizeN)}</span>
          </div>
          <div style="font-size:16px;font-weight:800;">${esc(st.studyName ? st.studyName + ' — ' : '')}${esc(st.title)}</div>
        </div>

        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <div class="source-chip active">📄 ${esc(st.activeProtocolVersion || 'Protocol v1.0')}</div>
          <div class="source-chip ${/pending/i.test(st.activeIbVersion || '') ? '' : 'active'}">📘 ${esc(st.activeIbVersion || 'IB')}</div>
          <button id="top-export-usdm" class="btn btn-secondary btn-sm">⬇ USDM v3 JSON</button>
          <button id="top-push-activate" class="btn btn-cobalt btn-sm">🚀 Feed Podium Activate &rarr;</button>
        </div>
      </div>
    `;

    top.querySelector('#top-export-usdm')?.addEventListener('click', () => exportUsdmJson(st));
    top.querySelector('#top-push-activate')?.addEventListener('click', () => pushToPodiumActivate(st));
  }

  function renderView() {
    const root = document.getElementById('view-root');
    const st = getActiveStudy();
    if (!root) return;
    if (!st) {
      root.innerHTML = `<div class="card"><h3>No Study Repository Assigned</h3><p>Click <strong>+ New Study</strong> in the left sidebar to upload an in-house Protocol &amp; Investigator's Brochure.</p></div>`;
      return;
    }

    if (state.activeView === 'vault') renderVaultView(root, st);
    else if (state.activeView === 'usdm') renderUsdmExplorerView(root, st);
    else if (state.activeView === 'diff') renderDiffView(root, st);
    else if (state.activeView === 'exports') renderExportsView(root, st);
    else if (state.activeView === 'copilot') renderCopilotView(root, st);
  }

  // ==========================================================================
  // VIEW 1: CONTROLLED SOURCE DOCUMENT VAULT (PROTOCOL + IB + AMENDMENTS)
  // ==========================================================================
  function renderVaultView(root, st) {
    const docs = st.sourceDocuments || [];

    root.innerHTML = `
      <div class="hero-row">
        <div>
          <h1>📁 Controlled Source Document Vault</h1>
          <p>Vault your authoritative <strong>Protocol</strong> (whether written in-house or published from <em>Podium Protocol</em>), <strong>Amendments</strong>, and <strong>Investigator's Brochure (IB)</strong> — and digitize them into your <strong>CDISC USDM v3.0</strong> Study Repository.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button id="btn-import-pp-json" class="btn btn-secondary">📥 Import from Podium Protocol (.json)</button>
          <button id="btn-go-usdm" class="btn btn-primary">Inspect Digitized USDM Graph &rarr;</button>
        </div>
      </div>

      ${canEdit() ? `
        <div class="card">
          <h3 class="card-title">Upload In-House Protocol, Protocol Amendment, or Investigator's Brochure (IB)</h3>
          <p class="card-sub">Supports Word (<code>.docx</code>), PDF (<code>.pdf</code>), or text files — extracts structure in-browser and digitizes into CDISC USDM v3.0 + IB Reference Safety Information.</p>
          <div id="vault-dropzone" class="dropzone">
            <input id="vault-file-input" type="file" accept=".docx,.pdf,.txt,.md,.json" class="hidden" />
            <div style="font-size:22px;margin-bottom:4px;">🗄️</div>
            <div style="font-weight:800;font-size:14.5px;">Drop Finalized Protocol or Investigator's Brochure Here — or Click to Select File</div>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">Sponsor wrote the protocol in-house? Drop it right here to feed every downstream module.</div>
          </div>

          ${state.stagedUpload ? `
            <div style="margin-top:14px;padding:14px 16px;background:var(--mint-100);border:1px solid var(--teal-600);border-radius:12px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                <div style="flex:1;min-width:240px;">
                  <strong>Selected: ${esc(state.stagedUpload.fileName)}</strong>
                  <span style="font-size:12px;color:var(--text-secondary);">
                    (${Math.round(state.stagedUpload.fileSize / 1024).toLocaleString()} KB${state.stagedUpload.pageCount ? ` &middot; ${state.stagedUpload.pageCount} PDF pages` : ''} &middot; ${
                      state.stagedUpload.isImageOnlyScan
                        ? `📸 Scanned PDF — ${(state.stagedUpload.pageImages || []).length} high-res pages prepared for Claude Opus 5.5 Vision`
                        : `✓ ${state.stagedUpload.extractedChars.toLocaleString()} readable chars decoded`
                    })
                  </span>
                  ${state.stagedUpload.previewSnippet ? `
                    <div style="margin-top:6px;font-size:11.5px;color:#334155;background:rgba(255,255,255,0.72);padding:6px 10px;border-radius:8px;border:1px solid rgba(13,148,136,0.22);line-height:1.45;">
                      <strong>Decoded Text Preview:</strong> ${esc(state.stagedUpload.previewSnippet)}&hellip;
                    </div>
                  ` : ''}
                </div>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  <select id="staged-doc-cat" class="form-select" style="width:auto;padding:6px 10px;font-size:12.5px;">
                    <option value="Protocol">Protocol (Original / Locked)</option>
                    <option value="Investigator's Brochure (IB)" ${/ib|brochure/i.test(state.stagedUpload.fileName) ? 'selected' : ''}>Investigator's Brochure (IB)</option>
                    <option value="Protocol Amendment" ${/amend/i.test(state.stagedUpload.fileName) ? 'selected' : ''}>Protocol Amendment</option>
                  </select>
                  <input id="staged-ver-label" class="form-input" style="width:190px;padding:6px 10px;font-size:12.5px;" value="${/ib|brochure/i.test(state.stagedUpload.fileName) ? 'IB Edition 5.0' : 'Protocol v1.0'}" />
                  <button id="btn-file-and-digitize" class="btn btn-primary btn-sm">✨ File to Vault &amp; Digitize USDM</button>
                </div>
              </div>
            </div>
          ` : ''}
        </div>
      ` : ''}

      <!-- Controlled Source Document Manifest -->
      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">Authoritative Source Documents for ${esc(st.code)} (${docs.length})</h3>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Document Type</th>
                <th>Version &amp; File Name</th>
                <th>Intake Path</th>
                <th>Filed Date</th>
                <th>Scope &amp; Downstream Feed Notes</th>
              </tr>
            </thead>
            <tbody>
              ${docs.map((d) => `
                <tr>
                  <td><span class="badge ${d.active ? 'badge-mint' : 'badge-warn'}">${d.active ? '● ACTIVE SOURCE' : 'SUPERSEDED'}</span></td>
                  <td><strong>${esc(d.docCategory)}</strong></td>
                  <td>
                    <div style="font-weight:700;">${esc(d.versionLabel)}</div>
                    <div style="font-size:11.5px;color:var(--text-muted);"><code>${esc(d.fileName)}</code></div>
                  </td>
                  <td><span class="badge badge-blue">${esc(d.sourceOrigin)}</span></td>
                  <td style="white-space:nowrap;">${esc(d.uploadedAt)}</td>
                  <td style="font-size:12px;color:var(--text-secondary);">${esc(d.notes || '')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    root.querySelector('#btn-go-usdm')?.addEventListener('click', () => {
      state.activeView = 'usdm';
      document.querySelectorAll('.sidebar-nav .nav-btn[data-view]').forEach((x) => x.classList.toggle('active', x.dataset.view === 'usdm'));
      renderView();
    });

      const dz = root.querySelector('#vault-dropzone');
    const fi = root.querySelector('#vault-file-input');
    if (dz && fi) {
      dz.addEventListener('click', () => fi.click());
      dz.addEventListener('dragover', (e) => e.preventDefault());
      dz.addEventListener('drop', async (e) => {
        e.preventDefault();
        if (e.dataTransfer.files?.[0]) {
          try {
            state.stagedUpload = await window.PS_DOC.extractFileContent(e.dataTransfer.files[0]);
            renderVaultView(root, st);
          } catch (err) {
            showToast(err.message || 'Could not read document.', 'error');
          }
        }
      });
      fi.addEventListener('change', async () => {
        if (fi.files?.[0]) {
          try {
            state.stagedUpload = await window.PS_DOC.extractFileContent(fi.files[0]);
            renderVaultView(root, st);
          } catch (err) {
            showToast(err.message || 'Could not read document.', 'error');
          }
        }
      });
    }

    root.querySelector('#btn-file-and-digitize')?.addEventListener('click', async () => {
      const cat = root.querySelector('#staged-doc-cat').value;
      const ver = root.querySelector('#staged-ver-label').value.trim() || cat;
      const up = state.stagedUpload;
      if (!up) return;

      // Run Claude Opus 5.5 USDM Digitizer when on Netlify!
      const aiRes = await window.PS_API.runAiSourceMode('digitize_usdm', {
        studyCode: st.code,
        documentCategory: cat,
        versionLabel: ver,
        extractedText: up.excerpt,
        isImageOnlyScan: Boolean(up.isImageOnlyScan),
        pageImages: Array.isArray(up.pageImages) ? up.pageImages : []
      });

      if (aiRes.aiPowered && aiRes.result && aiRes.result.unreadableReason && !aiRes.result.title) {
        showToast(`Could not extract clinical definitions: ${aiRes.result.unreadableReason}`, 'error');
        return;
      }

      st.sourceDocuments = st.sourceDocuments || [];
      st.sourceDocuments.forEach((d) => { if (d.docCategory === cat || (cat.includes('Amendment') && d.docCategory === 'Protocol')) d.active = false; });
      const extractSummary = up.isImageOnlyScan
        ? `Decoded via PDF.js + Claude Opus 5.5 Vision (${up.pageCount || 1} pages scanned).`
        : `Decoded via PDF.js (${up.pageCount ? up.pageCount + ' pages · ' : ''}${up.extractedChars.toLocaleString()} readable chars extracted).`;
      st.sourceDocuments.unshift({
        id: 'sdoc-' + Date.now().toString(36),
        docCategory: cat,
        versionLabel: ver,
        fileName: up.fileName,
        sourceOrigin: 'Direct Sponsor Upload',
        uploadedAt: new Date().toISOString().slice(0, 10),
        active: true,
        notes: extractSummary
      });

      if (cat.includes('IB')) st.activeIbVersion = ver;
      else st.activeProtocolVersion = ver;

      if (aiRes.aiPowered && aiRes.result) {
        const r = aiRes.result;
        if (r.studyName && (!st.studyName || st.studyName === st.code)) st.studyName = r.studyName;
        if (r.title && !/^not extractable/i.test(String(r.title))) st.title = r.title;
        if (r.sponsor) st.sponsor = r.sponsor;
        if (r.phase) st.phase = r.phase;
        if (r.therapeuticArea) st.therapeuticArea = r.therapeuticArea;
        if (r.indication) st.indication = r.indication;
        if (r.interventionalModel) st.interventionalModel = r.interventionalModel;
        if (r.blinding) st.blinding = r.blinding;
        if (r.randomizationRatio) st.randomizationRatio = r.randomizationRatio;
        if (Array.isArray(r.stratificationFactors) && r.stratificationFactors.length) st.stratificationFactors = r.stratificationFactors;
        if (r.sampleSizeN) st.sampleSizeN = Number(r.sampleSizeN) || st.sampleSizeN;
        if (r.targetSites) st.targetSites = Number(r.targetSites) || st.targetSites;
        if (Array.isArray(r.plannedCountries) && r.plannedCountries.length) st.plannedCountries = r.plannedCountries;
        if (Array.isArray(r.objectivesAndEstimands) && r.objectivesAndEstimands.length) st.objectivesAndEstimands = r.objectivesAndEstimands;
        if (Array.isArray(r.arms) && r.arms.length) st.arms = r.arms;
        if (Array.isArray(r.epochs) && r.epochs.length) st.epochs = r.epochs;
        if (r.eligibility && (Array.isArray(r.eligibility.inclusion) || Array.isArray(r.eligibility.exclusion))) {
          st.eligibility = {
            inclusion: Array.isArray(r.eligibility.inclusion) ? r.eligibility.inclusion : ((st.eligibility && st.eligibility.inclusion) || []),
            exclusion: Array.isArray(r.eligibility.exclusion) ? r.eligibility.exclusion : ((st.eligibility && st.eligibility.exclusion) || []),
          };
        }
        if (r.soa && Array.isArray(r.soa.visits) && r.soa.visits.length && Array.isArray(r.soa.rows) && r.soa.rows.length) {
          st.soa = r.soa;
        }
        if (Array.isArray(r.biomedicalConcepts) && r.biomedicalConcepts.length) st.biomedicalConcepts = r.biomedicalConcepts;
        if (r.ibIntelligence && (cat.includes('IB') || !st.ibIntelligence || !st.ibIntelligence.mechanismAndPkSummary)) {
          st.ibIntelligence = r.ibIntelligence;
        }
        st.usdmStatus = cat.includes('IB') ? 'USDM v3.0 + IB RSI Digitized' : 'USDM v3.0 Protocol Digitized';
      } else {
        st.usdmStatus = 'Source Filed in Vault';
      }

      state.stagedUpload = null;
      await window.PS_API.saveStudy(st);
      renderSelector();
      renderTopbar();
      showToast(aiRes.aiPowered ? `Filed ${ver} & digitized into CDISC USDM v3.0!` : `Filed ${ver} into Controlled Source Vault!`);
      renderVaultView(root, st);
    });

    root.querySelector('#btn-import-pp-json')?.addEventListener('click', () => {
      openModal(`
        <h3 style="margin:0 0 8px;">📥 Import Canonical Blueprint from Podium Protocol</h3>
        <p style="font-size:13px;color:var(--text-secondary);margin:0 0 12px;">Paste or upload a <code>_Podium_Blueprint.json</code> exported from Podium Protocol:</p>
        <input type="file" id="pp-bp-file" accept=".json" class="form-input" style="margin-bottom:10px;" />
        <textarea id="pp-bp-txt" class="form-textarea" placeholder='{"schema":"cadence.podium.blueprint.v1", ...}'></textarea>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
          <button class="btn btn-secondary" id="pp-bp-cancel">Cancel</button>
          <button class="btn btn-primary" id="pp-bp-go">File into Podium Source &rarr;</button>
        </div>
      `);
      document.getElementById('pp-bp-cancel')?.addEventListener('click', closeModal);
      document.getElementById('pp-bp-file')?.addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (f) document.getElementById('pp-bp-txt').value = await f.text();
      });
      document.getElementById('pp-bp-go')?.addEventListener('click', async () => {
        try {
          const parsed = JSON.parse(document.getElementById('pp-bp-txt').value.trim());
          closeModal();
          await ingestProtocolBlueprintPacket(parsed);
          renderSelector();
          renderTopbar();
          renderView();
        } catch (err) {
          showToast('Invalid Blueprint JSON.', 'error');
        }
      });
    });
  }

  // ==========================================================================
  // VIEW 2: USDM / DDF STUDY DEFINITIONS EXPLORER (+ IB RSI INTELLIGENCE)
  // ==========================================================================
  function renderUsdmExplorerView(root, st) {
    const ib = st.ibIntelligence || {};
    const soa = st.soa || { visits: [], rows: [] };

    root.innerHTML = `
      <div class="hero-row">
        <div>
          <h1>🧬 TransCelerate DDF / CDISC USDM v3.0 Study Definitions Explorer</h1>
          <p>Sponsor-visible, inspection-ready view of the digitized study graph driving EDC/eCRF builds, SAPs, Informed Consent Forms, and Site Activation.</p>
        </div>
        <button id="btn-usdm-export" class="btn btn-primary">⬇ Download CDISC USDM v3.0 JSON</button>
      </div>

      <div class="pill-tabs">
        <button class="pill-tab ${state.usdmSubTab === 'estimands' ? 'active' : ''}" data-utab="estimands">🎯 Objectives, Endpoints &amp; ICH E9(R1) Estimands</button>
        <button class="pill-tab ${state.usdmSubTab === 'soa' ? 'active' : ''}" data-utab="soa">📅 USDM Schedule × SDTM / eCRF Domains</button>
        <button class="pill-tab ${state.usdmSubTab === 'ib' ? 'active' : ''}" data-utab="ib">📘 Investigator's Brochure (IB) &amp; RSI Safety</button>
        <button class="pill-tab ${state.usdmSubTab === 'design' ? 'active' : ''}" data-utab="design">🧪 Arms, Epochs &amp; Eligibility</button>
      </div>

      ${state.usdmSubTab === 'estimands' ? `
        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">USDM Objectives, Endpoints &amp; ICH E9(R1) Estimand Framework (Feeds SAP &amp; CSR)</h3>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Level</th>
                  <th>USDM Study Objective</th>
                  <th>Endpoint Measure</th>
                  <th>Target Population</th>
                  <th>Intercurrent Event Strategy</th>
                  <th>Summary Measure</th>
                </tr>
              </thead>
              <tbody>
                ${(st.objectivesAndEstimands || []).map((o) => `
                  <tr>
                    <td><span class="badge ${o.level === 'Primary' ? 'badge-mint' : 'badge-blue'}">${esc(o.level)}</span></td>
                    <td><strong>${esc(o.objective)}</strong></td>
                    <td>${esc(o.endpoint)}</td>
                    <td>${esc(o.estimandPopulation)}</td>
                    <td style="font-size:12px;">${esc(o.intercurrentEventStrategy)}</td>
                    <td style="font-size:12px;">${esc(o.summaryMeasure)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}

      ${state.usdmSubTab === 'soa' ? `
        <div class="card">
          <h3 class="card-title" style="margin-bottom:4px;">USDM ScheduleTimelines × SDTM Domains × eCRF Form OIDs</h3>
          <p class="card-sub">Directly feeds automated Medidata Rave / Veeva Vault EDC eCRF matrix builds.</p>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>USDM Activity</th>
                  <th>CDISC SDTM</th>
                  <th>eCRF Form OID</th>
                  ${(soa.visits || []).map((v) => `<th style="text-align:center;">${esc(v.label)}<br/><span style="font-size:10px;color:var(--mint-300);font-weight:500;">${esc(v.window)}</span></th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${(soa.rows || []).map((r) => `
                  <tr>
                    <td><strong>${esc(r.proc)}</strong></td>
                    <td><code>${esc(r.sdtmDomain || 'CLIN')}</code></td>
                    <td><code>${esc(r.formOid || 'FRM_GEN')}</code></td>
                    ${(soa.visits || []).map((_, idx) => `<td style="text-align:center;font-weight:800;color:var(--teal-700);">${esc((r.cells && r.cells[idx]) || '—')}</td>`).join('')}
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:10px;">CDISC Biomedical Concepts (${(st.biomedicalConcepts || []).length})</h3>
          <div class="table-scroll">
            <table class="data-table">
              <thead><tr><th>NCIt / CDISC Code</th><th>Domain</th><th>Biomedical Concept Name</th><th>Modality / Specimen</th></tr></thead>
              <tbody>
                ${(st.biomedicalConcepts || []).map((bc) => `
                  <tr>
                    <td><code>${esc(bc.code)}</code></td>
                    <td><strong>${esc(bc.domain)}</strong></td>
                    <td>${esc(bc.name)}</td>
                    <td>${esc(bc.specimenOrModality)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}

      ${state.usdmSubTab === 'ib' ? `
        <div class="card card-dark">
          <div style="font-size:11px;font-weight:800;letter-spacing:0.12em;color:var(--mint-300);margin-bottom:4px;">EXTRACTED FROM ${esc(ib.ibVersion || st.activeIbVersion)}</div>
          <div style="font-size:14px;line-height:1.6;"><strong>Mechanism, PK &amp; Metabolism:</strong> ${esc(ib.mechanismAndPkSummary || 'Upload IB in Source Vault to extract.')}</div>
          <div style="font-size:13.5px;line-height:1.6;margin-top:8px;color:rgba(255,255,255,0.88);"><strong>Pharmacy Storage &amp; Preparation:</strong> ${esc(ib.ipStorageAndPreparation || '—')}</div>
        </div>

        <div class="grid-2">
          <div class="card">
            <h3 class="card-title">Master Informed Consent Form (ICF) Risk Language</h3>
            <p class="card-sub">Derived from Investigator's Brochure Human Safety Profile — prevents IRB/EC risk-section stipulations.</p>
            <div style="padding:12px 14px;background:var(--bg-subtle);border-radius:10px;border:1px solid var(--border-light);font-size:13px;line-height:1.6;">
              ${esc(ib.icfCoreRiskSummary || 'Pending IB digitization.')}
            </div>
          </div>

          <div class="card">
            <h3 class="card-title">IB CYP / Transporter DDI — Prohibited ConMeds</h3>
            <p class="card-sub">Feeds Protocol Exclusion Criteria, eCRF CM edit checks, and Investigator Pocket Cards.</p>
            <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.6;">
              ${(ib.prohibitedConMedsFromDdi || []).map((cm) => `<li style="margin-bottom:6px;">${esc(cm)}</li>`).join('') || '<li>None extracted yet.</li>'}
            </ul>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:4px;">Reference Safety Information (RSI) — Expected Serious Adverse Reactions</h3>
          <p class="card-sub">Authoritative expectedness table for SUSAR determination, Safety Management Plans, and DSMB Charters.</p>
          <div class="table-scroll">
            <table class="data-table">
              <thead><tr><th>System Organ Class (MedDRA SOC)</th><th>Preferred Term</th><th>Expected Incidence</th><th>Protocol Dose-Modification / Stopping Rule</th></tr></thead>
              <tbody>
                ${(ib.rsiExpectedSars || []).map((r) => `
                  <tr>
                    <td>${esc(r.soc)}</td>
                    <td><strong>${esc(r.preferredTerm)}</strong></td>
                    <td><span class="badge badge-warn">${esc(r.expectedRate)}</span></td>
                    <td>${esc(r.managementRule)}</td>
                  </tr>
                `).join('') || '<tr><td colspan="4">Upload IB to populate RSI table.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}

      ${state.usdmSubTab === 'design' ? `
        <div class="grid-2">
          <div class="card">
            <h3 class="card-title" style="margin-bottom:10px;">Study Arms (${(st.arms || []).length}) &amp; Epochs</h3>
            ${(st.arms || []).map((a) => `
              <div style="padding:10px 12px;background:var(--bg-subtle);border:1px solid var(--border-light);border-radius:10px;margin-bottom:8px;">
                <strong>${esc(a.name)}</strong> <span class="badge badge-blue">${esc(a.type)}</span>
                <div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">${esc(a.regimen)}</div>
              </div>
            `).join('')}
            <div style="margin-top:12px;font-size:12.5px;"><strong>Study Epochs:</strong> ${(st.epochs || []).map(esc).join(' &rarr; ')}</div>
            <div style="margin-top:6px;font-size:12.5px;"><strong>Stratification:</strong> ${(st.stratificationFactors || []).map(esc).join(' · ') || 'None'}</div>
          </div>

          <div class="card">
            <h3 class="card-title" style="margin-bottom:10px;">Structured USDM Eligibility Criteria</h3>
            <div style="font-weight:700;color:var(--teal-700);font-size:12px;text-transform:uppercase;margin-bottom:4px;">Inclusion Criteria</div>
            <ul style="margin:0 0 12px;padding-left:18px;font-size:12.5px;">
              ${((st.eligibility && st.eligibility.inclusion) || []).map((i) => `<li style="margin-bottom:4px;">${esc(i)}</li>`).join('')}
            </ul>
            <div style="font-weight:700;color:var(--danger-600);font-size:12px;text-transform:uppercase;margin-bottom:4px;">Exclusion Criteria</div>
            <ul style="margin:0;padding-left:18px;font-size:12.5px;">
              ${((st.eligibility && st.eligibility.exclusion) || []).map((x) => `<li style="margin-bottom:4px;">${esc(x)}</li>`).join('')}
            </ul>
          </div>
        </div>
      ` : ''}
    `;

    root.querySelectorAll('[data-utab]').forEach((b) => {
      b.addEventListener('click', () => { state.usdmSubTab = b.dataset.utab; renderUsdmExplorerView(root, st); });
    });
    root.querySelector('#btn-usdm-export')?.addEventListener('click', () => exportUsdmJson(st));
  }

  // ==========================================================================
  // VIEW 3: AMENDMENT & IB VERSION DIFF ANALYZER
  // ==========================================================================
  function renderDiffView(root, st) {
    const df = st.amendmentDiff || { comparedVersions: '', summary: '', structuredDiffs: [], downstreamImpacts: [] };

    root.innerHTML = `
      <div class="hero-row">
        <div>
          <h1>🔄 Protocol Amendment &amp; IB Update Ripple-Effect Analyzer</h1>
          <p>Compare structured USDM versions when a Protocol Amendment or new Investigator's Brochure Edition arrives — automatically pinpointing every downstream eCRF, ICF, SAP, Manual, and SSU impact.</p>
        </div>
        ${canEdit() ? `<button id="btn-run-diff-modal" class="btn btn-primary">⚡ Analyze New Amendment / IB Change</button>` : ''}
      </div>

      <div class="card card-dark">
        <div style="font-size:11px;font-weight:800;letter-spacing:0.12em;color:var(--mint-300);margin-bottom:4px;">COMPARING: ${esc(df.comparedVersions || 'Active Versions')}</div>
        <div style="font-size:14.5px;line-height:1.6;">${esc(df.summary || 'Upload an Amendment or IB update to compute structured USDM diffs.')}</div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">Structured USDM Field Diffs (${(df.structuredDiffs || []).length})</h3>
          ${(df.structuredDiffs || []).map((d) => `
            <div style="padding:12px 14px;background:var(--bg-subtle);border:1px solid var(--border-light);border-radius:10px;margin-bottom:10px;">
              <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
                <strong>${esc(d.domain)}</strong>
                <span class="badge badge-blue">${esc(d.changeType)}</span>
              </div>
              <div style="font-size:12px;color:var(--danger-600);"><strong>Before:</strong> ${esc(d.before)}</div>
              <div style="font-size:12.5px;color:var(--teal-700);font-weight:600;margin-top:4px;"><strong>After:</strong> ${esc(d.after)}</div>
            </div>
          `).join('')}
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;">Downstream System &amp; Document Ripple-Effects (${(df.downstreamImpacts || []).length})</h3>
          ${(df.downstreamImpacts || []).map((imp) => `
            <div style="padding:12px 14px;border-left:4px solid ${imp.severity === 'high' ? 'var(--danger-600)' : 'var(--warn-600)'};background:var(--bg-subtle);border-radius:10px;margin-bottom:10px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <strong>${esc(imp.targetSystem)}</strong>
                <span class="badge ${imp.severity === 'high' ? 'badge-high' : 'badge-warn'}">${esc(String(imp.severity).toUpperCase())} IMPACT</span>
              </div>
              <div style="font-size:13px;">${esc(imp.actionRequired)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    root.querySelector('#btn-run-diff-modal')?.addEventListener('click', () => {
      openModal(`
        <h3 style="margin:0 0 8px;">⚡ Analyze Protocol Amendment or IB Revision</h3>
        <p style="font-size:13px;color:var(--text-secondary);margin:0 0 12px;">Upload a revised Protocol / IB (<code>.pdf</code>, <code>.docx</code>, <code>.txt</code>) or paste the Summary of Changes below:</p>
        <div class="form-group" style="margin-bottom:10px;">
          <label class="form-label">Version Comparison Label</label>
          <input id="df-lbl" class="form-input" value="${esc(st.activeProtocolVersion)} vs. Amendment" />
        </div>
        <div class="form-group" style="margin-bottom:10px;">
          <label class="form-label">Upload Amendment or Revised IB (.pdf / .docx) — Optional</label>
          <input type="file" id="df-file" accept=".pdf,.docx,.txt,.md" class="form-input" />
        </div>
        <div class="form-group">
          <label class="form-label">Amendment / IB Summary of Changes Text</label>
          <textarea id="df-txt" class="form-textarea" placeholder="Paste summary of changes or upload a PDF/Word file above..."></textarea>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
          <button class="btn btn-secondary" id="df-cancel">Cancel</button>
          <button class="btn btn-primary" id="df-run">Run Claude Opus 5.5 Impact Analysis &rarr;</button>
        </div>
      `);
      let diffImages = [];
      document.getElementById('df-file')?.addEventListener('change', async (ev) => {
        const f = ev.target.files && ev.target.files[0];
        if (!f) return;
        try {
          const ex = await window.PS_DOC.extractFileContent(f);
          diffImages = ex.pageImages || [];
          const ta = document.getElementById('df-txt');
          if (ta) {
            ta.value = ex.isImageOnlyScan
              ? `[Scanned PDF: ${ex.fileName} (${ex.pageCount || 1} pages rendered for Claude Opus 5.5 Vision)]`
              : ex.excerpt.slice(0, 35000);
          }
        } catch (err) {
          showToast(err.message || 'Could not extract file.', 'error');
        }
      });
      document.getElementById('df-cancel')?.addEventListener('click', closeModal);
      document.getElementById('df-run')?.addEventListener('click', async () => {
        const lbl = document.getElementById('df-lbl').value.trim();
        const txt = document.getElementById('df-txt').value.trim();
        closeModal();
        const res = await window.PS_API.runAiSourceMode('amendment_diff', {
          currentUsdm: st,
          comparisonLabel: lbl,
          newChangesText: txt,
          pageImages: diffImages
        });
        if (res.aiPowered && res.result) {
          st.amendmentDiff = { comparedVersions: lbl, ...res.result };
          await window.PS_API.saveStudy(st);
          showToast('Claude Opus 5.5 Amendment Impact Diff updated!');
          renderDiffView(root, st);
        } else {
          showToast(res.reason || 'Diff requires Netlify AI Gateway.', 'error');
        }
      });
    });
  }

  // ==========================================================================
  // VIEW 4: DOWNSTREAM CONNECTORS & DDF / USDM EXPORTS
  // ==========================================================================
  function renderExportsView(root, st) {
    root.innerHTML = `
      <div class="hero-row">
        <div>
          <h1>🔌 Downstream Connectors &amp; TransCelerate DDF Exports</h1>
          <p>Pull directly from <strong>${esc(st.code)}</strong>'s digitized Protocol + IB Study Repository to feed SSU execution, EDC/eCRF builds, Biostats SAPs, Master ICFs, and trial registries.</p>
        </div>
      </div>

      <div class="connector-grid">
        <div class="connector-card featured">
          <div>
            <span class="badge badge-mint" style="margin-bottom:8px;">CADENCE SUITE NATIVE &middot; ICH E8(R1) / E6(R3)</span>
            <h3 class="card-title">⚖️ Feed Protocol + IB to Podium Compliance</h3>
            <p style="font-size:13px;color:var(--text-secondary);margin:6px 0 0;">
              Sends your digitized <strong>CDISC USDM v3.0</strong> Estimands, Arms, and <strong>IB Reference Safety Information (RSI)</strong> directly into <strong>Podium Compliance</strong> to calibrate Critical-to-Quality (CtQ) factors, TransCelerate RACT, QTLs, KRIs, and Risk-Proportionate Plan Directives.
            </p>
          </div>
          <button id="exp-push-compliance" class="btn btn-primary">⚖️ Launch &amp; Sync Podium Compliance &rarr;</button>
        </div>

        <div class="connector-card featured">
          <div>
            <span class="badge badge-mint" style="margin-bottom:8px;">CADENCE SUITE NATIVE</span>
            <h3 class="card-title">🚀 Feed Study &amp; Gates to Podium Activate</h3>
            <p style="font-size:13px;color:var(--text-secondary);margin:6px 0 0;">
              Pushes study metadata, country footprint, target LPI, and all Protocol + IB-derived site readiness gates (e.g., <code>-80°C</code> freezer, BICR phantom, CDx, eCOA) directly into <strong>Podium Activate</strong>.
            </p>
          </div>
          <button id="exp-push-activate" class="btn btn-cobalt">🚀 Launch &amp; Sync Podium Activate &rarr;</button>
        </div>

        <div class="connector-card">
          <div>
            <span class="badge badge-blue" style="margin-bottom:8px;">TRANSCELERATE DDF / CDISC USDM v3.0</span>
            <h3 class="card-title">🧬 Standard USDM v3.0 SDR Payload (<code>.usdm.json</code>)</h3>
            <p style="font-size:13px;color:var(--text-secondary);margin:6px 0 0;">
              Machine-readable Unified Study Definitions Model JSON graph containing StudyIdentifiers, Arms, Epochs, Estimands, Encounters, BiomedicalConcepts, and IB RSI for enterprise SDR ingestion.
            </p>
          </div>
          <button id="exp-usdm-json" class="btn btn-primary">⬇ Download CDISC USDM v3.0 JSON</button>
        </div>

        <div class="connector-card">
          <div>
            <span class="badge badge-blue" style="margin-bottom:8px;">DATA MANAGEMENT / EDC</span>
            <h3 class="card-title">📋 EDC / eCRF Visit &amp; Form Matrix (<code>.csv</code>)</h3>
            <p style="font-size:13px;color:var(--text-secondary);margin:6px 0 0;">
              Auto-generated eCRF build specification mapping every USDM Visit &times; Form OID &times; CDISC SDTM Domain (<code>DM, VS, EG, LB, TU, RS, PC, EX, QS</code>) for Medidata Rave or Veeva EDC.
            </p>
          </div>
          <button id="exp-ecrf-csv" class="btn btn-secondary">⬇ Export eCRF Build Spec (.csv)</button>
        </div>

        <div class="connector-card">
          <div>
            <span class="badge badge-blue" style="margin-bottom:8px;">BIOSTATISTICS</span>
            <h3 class="card-title">📊 Statistical Analysis Plan (SAP) Shell (<code>.doc</code>)</h3>
            <p style="font-size:13px;color:var(--text-secondary);margin:6px 0 0;">
              Pre-populated ICH E9(R1) SAP shell containing Study Design, Randomization/Stratification, Analysis Populations, and the full Estimand table pulled from USDM.
            </p>
          </div>
          <button id="exp-sap-doc" class="btn btn-secondary">⬇ Export SAP &amp; Estimand Shell (.doc)</button>
        </div>

        <div class="connector-card">
          <div>
            <span class="badge badge-blue" style="margin-bottom:8px;">CLINICAL OPS &amp; REGULATORY</span>
            <h3 class="card-title">📄 Master ICF Risk Insert &amp; ClinicalTrials.gov Pack (<code>.doc</code>)</h3>
            <p style="font-size:13px;color:var(--text-secondary);margin:6px 0 0;">
              Combines IB-derived patient risk language + patient visit schedule for your Master ICF alongside structured ClinicalTrials.gov PRS registration fields.
            </p>
          </div>
          <button id="exp-icf-prs-doc" class="btn btn-secondary">⬇ Export ICF Risks &amp; PRS Pack (.doc)</button>
        </div>
      </div>
    `;

    root.querySelector('#exp-push-compliance')?.addEventListener('click', () => pushToPodiumCompliance(st));
    root.querySelector('#exp-push-activate')?.addEventListener('click', () => pushToPodiumActivate(st));
    root.querySelector('#exp-usdm-json')?.addEventListener('click', () => exportUsdmJson(st));
    root.querySelector('#exp-ecrf-csv')?.addEventListener('click', () => exportEcrfCsv(st));
    root.querySelector('#exp-sap-doc')?.addEventListener('click', () => exportSapShellDoc(st));
    root.querySelector('#exp-icf-prs-doc')?.addEventListener('click', () => exportIcfAndPrsDoc(st));
  }

  function buildUsdmV3Payload(st) {
    return {
      usdmVersion: '3.0.0',
      systemName: 'Cadence Clinical Podium Source SDR',
      exportedAt: new Date().toISOString(),
      study: {
        id: st.id,
        name: st.code,
        officialTitle: st.title,
        acronym: st.studyName || '',
        versions: [
          {
            versionIdentifier: st.activeProtocolVersion || '1.0',
            ibVersionIdentifier: st.activeIbVersion || '',
            studyPhase: st.phase,
            sponsor: st.sponsor,
            studyDesigns: [
              {
                interventionalModel: st.interventionalModel,
                blindingSchema: st.blinding,
                randomizationQuotient: st.randomizationRatio,
                targetEnrollment: st.sampleSizeN,
                plannedSites: st.targetSites,
                plannedCountries: st.plannedCountries,
                studyArms: st.arms || [],
                studyEpochs: st.epochs || [],
                objectivesAndEstimands: st.objectivesAndEstimands || [],
                eligibilityCriteria: st.eligibility || {},
                scheduleTimelines: st.soa || {},
                biomedicalConcepts: st.biomedicalConcepts || [],
                investigatorBrochureReferenceSafetyInfo: st.ibIntelligence || {}
              }
            ]
          }
        ]
      }
    };
  }

  function exportUsdmJson(st) {
    const json = JSON.stringify(buildUsdmV3Payload(st), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${st.code}_CDISC_USDM_v3.usdm.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${st.code}_CDISC_USDM_v3.usdm.json!`);
  }

  function exportEcrfCsv(st) {
    const soa = st.soa || { visits: [], rows: [] };
    const headers = ['Study_Code', 'Form_OID', 'SDTM_Domain', 'Assessment_Form_Name', ...(soa.visits || []).map((v) => `${v.label} (${v.window})`)];
    const lines = [headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(',')];
    (soa.rows || []).forEach((r) => {
      const cols = [st.code, r.formOid || 'FRM_GEN', r.sdtmDomain || 'CLIN', r.proc, ...(soa.visits || []).map((_, idx) => (r.cells && r.cells[idx]) || '')];
      lines.push(cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','));
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${st.code}_eCRF_Visit_Form_Spec.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${st.code}_eCRF_Visit_Form_Spec.csv!`);
  }

  function exportSapShellDoc(st) {
    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8"><title>${esc(st.code)} SAP Shell</title>
      <style>body{font-family:Calibri,Arial,sans-serif;color:#0F1B2D;}h1{color:#0F1B2D;border-bottom:2pt solid #17937B;}h2{color:#17937B;}table{border-collapse:collapse;width:100%;}th{background:#0F1B2D;color:#fff;padding:6pt;border:1pt solid #cbd5e1;text-align:left;}td{padding:6pt;border:1pt solid #cbd5e1;vertical-align:top;}</style>
      </head><body>
      <p style="color:#17937B;font-weight:bold;">AUTO-GENERATED FROM PODIUM SOURCE CDISC USDM v3.0 REPOSITORY</p>
      <h1>Statistical Analysis Plan (SAP) Shell — ${esc(st.code)} (${esc(st.studyName || '')})</h1>
      <p><strong>Official Title:</strong> ${esc(st.title)}</p>
      <p><strong>Design &amp; Blinding:</strong> ${esc(st.interventionalModel)} &middot; ${esc(st.blinding)} &middot; Ratio: ${esc(st.randomizationRatio)} &middot; Planned N = ${esc(st.sampleSizeN)}</p>
      <p><strong>Stratification Factors:</strong> ${(st.stratificationFactors || []).map(esc).join('; ') || 'Per protocol'}</p>
      <h2>1. ICH E9(R1) Estimand Framework</h2>
      <table>
        <thead><tr><th>Level</th><th>Objective</th><th>Endpoint</th><th>Population</th><th>Intercurrent Events</th><th>Summary Measure</th></tr></thead>
        <tbody>
          ${(st.objectivesAndEstimands || []).map((o) => `<tr><td>${esc(o.level)}</td><td>${esc(o.objective)}</td><td>${esc(o.endpoint)}</td><td>${esc(o.estimandPopulation)}</td><td>${esc(o.intercurrentEventStrategy)}</td><td>${esc(o.summaryMeasure)}</td></tr>`).join('')}
        </tbody>
      </table>
      </body></html>
    `;
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${st.code}_SAP_Estimand_Shell.doc`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${st.code}_SAP_Estimand_Shell.doc!`);
  }

  function exportIcfAndPrsDoc(st) {
    const ib = st.ibIntelligence || {};
    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8"><title>${esc(st.code)} Master ICF &amp; PRS Pack</title>
      <style>body{font-family:Calibri,Arial,sans-serif;color:#0F1B2D;}h1{border-bottom:2pt solid #17937B;}h2{color:#17937B;}table{border-collapse:collapse;width:100%;}th{background:#0F1B2D;color:#fff;padding:6pt;border:1pt solid #cbd5e1;text-align:left;}td{padding:6pt;border:1pt solid #cbd5e1;}</style>
      </head><body>
      <p style="color:#17937B;font-weight:bold;">PODIUM SOURCE (${esc(st.activeProtocolVersion)} + ${esc(st.activeIbVersion)})</p>
      <h1>${esc(st.code)}: Master ICF Risk Insert &amp; ClinicalTrials.gov PRS Registration Pack</h1>
      <h2>Part A — Master Informed Consent Form (ICF) Risk &amp; Discomforts Section (Derived from IB)</h2>
      <p>${esc(ib.icfCoreRiskSummary || '')}</p>
      <h2>Part B — ClinicalTrials.gov PRS Structured Registration Module</h2>
      <table>
        <tr><th>Brief / Official Title</th><td>${esc(st.title)}</td></tr>
        <tr><th>Lead Sponsor</th><td>${esc(st.sponsor)}</td></tr>
        <tr><th>Study Phase &amp; Model</th><td>${esc(st.phase)} &middot; ${esc(st.interventionalModel)} &middot; ${esc(st.blinding)}</td></tr>
        <tr><th>Target Enrollment</th><td>N = ${esc(st.sampleSizeN)} (${esc(st.targetSites)} sites)</td></tr>
        <tr><th>Arms</th><td>${(st.arms || []).map((a) => `${esc(a.name)}: ${esc(a.regimen)}`).join('<br/>')}</td></tr>
        <tr><th>Primary Outcome(s)</th><td>${(st.objectivesAndEstimands || []).filter((o) => o.level === 'Primary').map((o) => esc(o.endpoint)).join('; ')}</td></tr>
      </table>
      </body></html>
    `;
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${st.code}_Master_ICF_and_CTgov_PRS_Pack.doc`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${st.code}_Master_ICF_and_CTgov_PRS_Pack.doc!`);
  }

  function pushToPodiumActivate(st) {
    const ops = st.operationalRequirements || {};
    const customGates = SSU_GATES.filter((g) => Boolean(ops[g.key])).map((g) => ({ key: g.key, category: g.category, name: g.name }));
    const packet = {
      schema: 'cadence.podium.blueprint.v1',
      sourceApp: 'Podium Source SDR',
      code: st.code,
      studyName: st.studyName || st.code,
      title: st.title,
      phase: st.phase,
      therapeuticArea: st.therapeuticArea || 'Clinical',
      indication: st.indication,
      sponsor: st.sponsor,
      cro: st.cro || '',
      targetSites: Number(st.targetSites) || 40,
      plannedCountries: st.plannedCountries || ['United States'],
      targetLpiDate: st.targetLpiDate || '',
      sampleSizeN: Number(st.sampleSizeN) || 200,
      primaryEndpoint: (st.objectivesAndEstimands && st.objectivesAndEstimands[0]?.endpoint) || '',
      ssuCustomChecklistItems: customGates
    };
    const encoded = toBase64UrlUtf8(packet);
    const launchUrl = window.PS_API.decorateSuiteUrl(`${ACTIVATE_URL}/?blueprint=${encodeURIComponent(encoded)}`);
    window.open(launchUrl, '_blank', 'noopener');
    showToast('Launching Podium Activate via Single Sign-On pre-loaded from Podium Source SDR!');
  }

  function pushToPodiumCompliance(st) {
    const usdmPacket = buildUsdmV3Payload(st);
    const encoded = toBase64UrlUtf8(usdmPacket);
    const launchUrl = window.PS_API.decorateSuiteUrl(`${COMPLIANCE_URL}/?ingestUsdm=${encodeURIComponent(encoded)}`);
    window.open(launchUrl, '_blank', 'noopener');
    showToast('Launching Podium Compliance via Single Sign-On pre-loaded with USDM v3.0 + IB RSI!');
  }

  // ==========================================================================
  // VIEW 5: USDM & IB AI CO-PILOT + MODALS
  // ==========================================================================
  function renderCopilotView(root, st) {
    root.innerHTML = `
      <div class="hero-row">
        <div>
          <h1>✨ Podium Source USDM &amp; IB AI Analyst (Claude Opus 5.5)</h1>
          <p>Query across <strong>${esc(st.code)}</strong>'s Protocol USDM definitions and Investigator's Brochure Reference Safety Information.</p>
        </div>
      </div>
      <div class="card">
        <div id="ps-chat-box" style="min-height:280px;max-height:420px;overflow-y:auto;margin-bottom:14px;display:flex;flex-direction:column;gap:10px;">
          ${state.copilotMsgs.length ? state.copilotMsgs.map((m) => `
            <div style="align-self:${m.role === 'user' ? 'flex-end' : 'flex-start'};background:${m.role === 'user' ? 'var(--navy-900)' : 'var(--bg-subtle)'};color:${m.role === 'user' ? '#fff' : 'var(--text-primary)'};padding:11px 15px;border-radius:12px;max-width:82%;">${esc(m.text).replace(/\n/g, '<br/>')}</div>
          `).join('') : `<div style="padding:12px;background:var(--bg-subtle);border-radius:10px;">Ask me anything about <strong>${esc(st.code)}</strong> — e.g., <em>"Generate prohibited concomitant medication edit-check rules from the IB"</em> or <em>"Summarize which visits require central lab kits."</em></div>`}
        </div>
        <form id="ps-chat-form" style="display:flex;gap:8px;">
          <input id="ps-chat-inp" class="form-input" placeholder="Ask about USDM endpoints, eCRF forms, IB RSI expectedness, or pharmacy rules..." required />
          <button type="submit" class="btn btn-primary">Ask Claude &rarr;</button>
        </form>
      </div>
    `;

    root.querySelector('#ps-chat-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = root.querySelector('#ps-chat-inp').value.trim();
      if (!q) return;
      state.copilotMsgs.push({ role: 'user', text: q });
      const bot = { role: 'assistant', text: '' };
      state.copilotMsgs.push(bot);
      renderCopilotView(root, st);
      await window.PS_API.askSourceCoPilot({
        question: q,
        studyContext: st,
        onDelta: (d) => {
          bot.text += d;
          const b = root.querySelector('#ps-chat-box');
          if (b && b.lastElementChild) b.lastElementChild.innerHTML = esc(bot.text).replace(/\n/g, '<br/>');
        }
      });
    });
  }

  function openNewStudySdrModal() {
    openModal(`
      <h3 style="margin:0 0 8px;">+ Create New Study Repository (In-House Protocol + IB)</h3>
      <p style="font-size:13px;color:var(--text-secondary);margin:0 0 14px;">Create a controlled SDR container for a study whose Protocol &amp; IB were written in-house.</p>
      <form id="new-sdr-form" class="form-grid">
        <div class="form-group"><label class="form-label">Study / Protocol Code *</label><input id="ns-code" class="form-input" required placeholder="e.g., CARD-210" /></div>
        <div class="form-group"><label class="form-label">Study Acronym</label><input id="ns-name" class="form-input" placeholder="e.g., PULSE-HF" /></div>
        <div class="form-group"><label class="form-label">Phase</label><select id="ns-phase" class="form-select"><option>Phase I</option><option selected>Phase II</option><option>Phase III</option><option>Phase IV</option></select></div>
        <div class="form-group"><label class="form-label">Sponsor Organization *</label><input id="ns-spon" class="form-input" required value="${esc(state.user?.organization || '')}" /></div>
        <div class="form-group full"><label class="form-label">Official Study Title *</label><input id="ns-title" class="form-input" required /></div>
        <div class="form-group"><label class="form-label">Target Enrollment (N)</label><input id="ns-n" type="number" class="form-input" value="200" /></div>
        <div class="form-group"><label class="form-label">Planned Sites</label><input id="ns-sites" type="number" class="form-input" value="40" /></div>
        <div class="form-group full" style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="btn btn-secondary" id="ns-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">Create SDR &amp; Upload Docs &rarr;</button>
        </div>
      </form>
    `);
    document.getElementById('ns-cancel')?.addEventListener('click', closeModal);
    document.getElementById('new-sdr-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = document.getElementById('ns-code').value.trim().toUpperCase();
      const sdr = {
        id: 'sdr-' + code.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now().toString(36),
        code,
        studyName: document.getElementById('ns-name').value.trim(),
        title: document.getElementById('ns-title').value.trim(),
        sponsor: document.getElementById('ns-spon').value.trim(),
        phase: document.getElementById('ns-phase').value,
        therapeuticArea: 'Clinical',
        indication: '',
        interventionalModel: 'Parallel Assignment',
        blinding: 'Double-Blind',
        randomizationRatio: '1:1',
        sampleSizeN: Number(document.getElementById('ns-n').value) || 200,
        targetSites: Number(document.getElementById('ns-sites').value) || 40,
        plannedCountries: ['United States'],
        originMode: 'In-House Protocol + IB Upload',
        activeProtocolVersion: 'Pending Protocol Upload',
        activeIbVersion: 'Pending IB Upload',
        usdmStatus: 'Awaiting Source Upload',
        sourceDocuments: [],
        objectivesAndEstimands: [],
        arms: [],
        epochs: ['Screening', 'Treatment', 'Follow-Up'],
        soa: { visits: [], rows: [] },
        biomedicalConcepts: [],
        eligibility: { inclusion: [], exclusion: [] },
        ibIntelligence: { ibVersion: '', rsiExpectedSars: [], prohibitedConMedsFromDdi: [] },
        operationalRequirements: { centralImaging: false, coldChainMinus80: false, unblindedPharmacist: false, specialtyBiopsyLab: false, ecoaProDevices: true, companionDiagnostic: false },
        amendmentDiff: { comparedVersions: '', summary: '', structuredDiffs: [], downstreamImpacts: [] }
      };
      state.studies.unshift(sdr);
      state.activeStudyId = sdr.id;
      state.activeView = 'vault';
      closeModal();
      await window.PS_API.saveStudy(sdr);
      renderSelector();
      renderTopbar();
      renderView();
      showToast(`Created SDR workspace for ${code} — drop your Protocol & IB below!`);
    });
  }

  function openSupportModal() {
    const u = state.user || {};
    openModal(`
      <h3 style="margin:0 0 8px;">💬 Message Cadence Clinical</h3>
      <form id="ps-sup-form" class="form-grid" style="grid-template-columns:1fr;">
        <div class="form-group"><label class="form-label">Subject</label><input id="pss-s" class="form-input" required placeholder="USDM export or IB digitization question" /></div>
        <div class="form-group"><label class="form-label">Message</label><textarea id="pss-b" class="form-textarea" required></textarea></div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="btn btn-secondary" id="pss-c">Cancel</button>
          <button type="submit" class="btn btn-primary">Send Message &rarr;</button>
        </div>
      </form>
    `);
    document.getElementById('pss-c')?.addEventListener('click', closeModal);
    document.getElementById('ps-sup-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await window.PS_API.sendSupportMessage({
          email: u.email || 'user@sponsor.com',
          name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || 'User',
          organization: u.organization || '',
          subject: document.getElementById('pss-s').value.trim(),
          body: document.getElementById('pss-b').value.trim()
        });
        closeModal();
        showToast('Message sent to Cadence Clinical!');
      } catch (err) { showToast(err.message, 'error'); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
