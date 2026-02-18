// Strength Allocation Performance Review — MVP (v2)
// Single-page app with in-browser state (localStorage). No auth. No backend.
// Focus: Option 1 — points represent where impact was most visible this cycle.
// New design:
// - Max 5 strengths (max 5 non-zero attributes)
// - Max per skill = 5 points
// - Tiered point budgets by rating: 8/10/12/15/18
// - Meets+ requires ≥1 attribute at 4+
// - Exceeds+ requires ≥2 attributes at 4+
// - Max 2 attributes at 5
// - Managers can view prior cycle allocations (read-only) + delta.

(function(){
  'use strict';
// ---------- Boot + Fatal error handling ----------
function showFatal(err){
  try{
    const msg = (err && (err.stack || err.message)) ? (err.stack || err.message) : String(err || 'Unknown error');
    const content = document.getElementById('content');
    if(content){
      content.innerHTML = `
        <div class="card">
          <div style="font-weight:900; font-size:16px">Something went wrong</div>
          <div class="muted" style="margin-top:8px">
            The app hit a JavaScript error during startup. This is usually caused by a missing or mismatched file upload.
          </div>
          <div class="bootError__code" style="margin-top:12px"><code>${escapeHtml(msg)}</code></div>
          <div class="muted small" style="margin-top:12px">
            GitHub Pages tips:
            <ul style="margin:6px 0 0 18px">
              <li>Ensure <b>index.html</b>, <b>styles.css</b>, <b>app.js</b> are in the same folder GitHub Pages serves.</li>
              <li>Hard refresh (Cmd/Ctrl+Shift+R) to clear cached files.</li>
              <li>Open DevTools → Console for details.</li>
            </ul>
          </div>
        </div>
      `;
    }
    const bootErr = document.getElementById('bootError');
    if(bootErr) bootErr.hidden = false;
  }catch(_e){
    // As a last resort, do nothing.
  }
}

window.addEventListener('error', (e) => {
  if(e && e.error) showFatal(e.error);
});
window.addEventListener('unhandledrejection', (e) => {
  if(e && e.reason) showFatal(e.reason);
});

function bind(sel, evt, fn){
  const el = document.querySelector(sel);
  if(el) el.addEventListener(evt, fn);
  return el;
}

  const STORAGE_KEY = 'hr_strength_allocation_mvp_v2';

  // ---------- Seed data ----------
  function seedState(){
    const attributes = [
      { id: 'analytical', name: 'Analytical Problem Solving',
        desc: 'Diagnoses issues, uses data, applies structured thinking, reaches sound conclusions.',
        examples: [
          'Breaks ambiguous problems into testable hypotheses',
          'Uses data to drive decisions and reduce risk',
          'Synthesizes insights into a clear recommendation'
        ]
      },
      { id: 'execution', name: 'Execution & Reliability',
        desc: 'Delivers outcomes with discipline: prioritizes, plans, follows through, maintains quality.',
        examples: [
          'Ships on time with predictable quality',
          'Proactively surfaces risks and mitigations',
          'Creates clarity through planning and ownership'
        ]
      },
      { id: 'influence', name: 'Communication & Influence',
        desc: 'Communicates clearly and persuades; aligns stakeholders and drives decisions.',
        examples: [
          'Writes crisp updates and proposals',
          'Influences outcomes without authority',
          'Tailors communication to audience and context'
        ]
      },
      { id: 'collaboration', name: 'Collaboration & Team Enablement',
        desc: 'Builds trust and enables others; navigates conflict and improves team effectiveness.',
        examples: [
          'Unblocks others and shares context early',
          'Constructively handles conflict and tradeoffs',
          'Raises the bar via peer support and mentoring'
        ]
      },
      { id: 'customer', name: 'Customer / Client Value',
        desc: 'Understands needs (internal/external) and delivers value; improves customer outcomes.',
        examples: [
          'Turns customer needs into shipped outcomes',
          'Improves satisfaction, adoption, retention, or service quality',
          'Anticipates stakeholder concerns and addresses them'
        ]
      },
      { id: 'adaptability', name: 'Learning Agility & Adaptability',
        desc: 'Learns quickly and adapts under change; responds effectively to new constraints.',
        examples: [
          'Learns new tools/skills and applies them fast',
          'Adjusts plans when requirements shift',
          'Stays effective under uncertainty'
        ]
      },
      { id: 'improvement', name: 'Innovation & Continuous Improvement',
        desc: 'Improves systems and methods; simplifies, automates, and creates better approaches.',
        examples: [
          'Eliminates recurring pain through process improvements',
          'Automates manual work to reduce cycle time',
          'Introduces ideas that materially improve outcomes'
        ]
      },
      { id: 'leadership', name: 'Leadership & Judgment',
        desc: 'Shows ownership and good judgment; coaches others and makes values-based calls.',
        examples: [
          'Makes hard calls with clear rationale',
          'Coaches teammates and sets direction',
          'Balances speed, quality, and risk appropriately'
        ]
      },
    ];

    // Points budgets are tiered and small
    const ratingLevels = [
      { id: 'r1', order: 1, label: 'Does not meet expectations', points: 8,
        desc: 'Performance does not meet role expectations; significant improvement required.'
      },
      { id: 'r2', order: 2, label: 'Meets some expectations', points: 10,
        desc: 'Performance meets some expectations but is inconsistent or missing key requirements.'
      },
      { id: 'r3', order: 3, label: 'Meets expectations', points: 12,
        desc: 'Performance consistently meets role expectations.'
      },
      { id: 'r4', order: 4, label: 'Exceeds expectations', points: 15,
        desc: 'Performance frequently exceeds role expectations and delivers strong impact.'
      },
      { id: 'r5', order: 5, label: 'Significantly exceeds expectations', points: 18,
        desc: 'Consistently exceptional performance; outsized impact and exemplary role model.'
      },
    ];

    const constraints = {
      maxStrengthsNonZero: 5,
      maxPointsPerSkill: 5,
      meetsPlusMinFourCount: 1,
      exceedsPlusMinFourCount: 2,
      maxFiveCount: 2,

      evidenceRequiredTopN: 2,
      evidenceMinPerAttr: 1,

      growthFocusMin: 1,
      growthFocusMax: 2
    };

    const users = {
      currentUser: { id: 'u_mgr', name: 'Alex Manager', role: 'MANAGER' },
      employees: [
        { id: 'u_e1', name: 'Jordan Lee', title: 'Senior Analyst', team: 'Strategy' },
        { id: 'u_e2', name: 'Sam Patel', title: 'Client Lead', team: 'Client Services' },
        { id: 'u_e3', name: 'Taylor Kim', title: 'Product Manager', team: 'Product' },
        { id: 'u_e4', name: 'Morgan Rivera', title: 'Analytics Manager', team: 'Strategy' },
        { id: 'u_e5', name: 'Casey Chen', title: 'Customer Success', team: 'Client Services' },
      ]
    };

    const cycles = {
      current: {
        id: 'c_2026_h1',
        name: 'H1 2026 Performance Cycle (Demo)',
        startDate: '2026-01-01',
        endDate: '2026-06-30'
      },
      previous: {
        id: 'c_2025_h2',
        name: 'H2 2025 Performance Cycle (Demo)',
        startDate: '2025-07-01',
        endDate: '2025-12-31'
      }
    };

    const emptyAlloc = () => Object.fromEntries(attributes.map(a => [a.id, 0]));
    const nowIso = () => new Date().toISOString();

    function prevAllocFor(empId){
      // Seed prior allocations with realistic, not-too-flat distributions.
      const a = emptyAlloc();
      if(empId === 'u_e1'){ a.analytical=5; a.execution=3; a.improvement=2; a.collaboration=2; return a; } // 14
      if(empId === 'u_e2'){ a.customer=5; a.influence=4; a.collaboration=3; a.execution=3; return a; } // 15
      if(empId === 'u_e3'){ a.customer=4; a.influence=3; a.execution=3; a.improvement=2; a.leadership=1; return a; } // 13
      if(empId === 'u_e4'){ a.analytical=5; a.leadership=4; a.execution=3; a.influence=2; a.collaboration=1; return a; } // 15
      if(empId === 'u_e5'){ a.customer=5; a.collaboration=3; a.execution=2; a.adaptability=2; return a; } // 12
      return a;
    }

    function prevRatingFor(empId){
      if(empId === 'u_e1') return 'r3';
      if(empId === 'u_e2') return 'r4';
      if(empId === 'u_e3') return 'r3';
      if(empId === 'u_e4') return 'r4';
      if(empId === 'u_e5') return 'r3';
      return 'r3';
    }

    // Current cycle reviews
    const reviews = {};
    users.employees.forEach(emp => {
      const prevRatingId = prevRatingFor(emp.id);
      const prevRating = ratingLevels.find(r => r.id === prevRatingId);
      const prev = {
        cycleId: cycles.previous.id,
        cycleName: cycles.previous.name,
        ratingLevelId: prevRatingId,
        totalPoints: prevRating ? prevRating.points : 12,
        allocations: prevAllocFor(emp.id),
        submittedAt: '2026-01-07T13:00:00.000Z'
      };

      // default current rating & empty allocation (manager fills out)
      const ratingLevelId = emp.id === 'u_e1' ? 'r4' : 'r3';
      const rating = ratingLevels.find(r => r.id === ratingLevelId);

      reviews[emp.id] = {
        id: 'rev_' + emp.id,
        revieweeId: emp.id,
        reviewerId: users.currentUser.id,
        status: emp.id === 'u_e1' ? 'SUBMITTED' : 'DRAFT',
        ratingLevelId,
        totalPoints: rating ? rating.points : 12,
        allocations: emp.id === 'u_e1'
          ? (function(){ const a=emptyAlloc(); a.analytical=5; a.execution=4; a.improvement=3; a.adaptability=2; a.collaboration=1; return a; })()
          : emptyAlloc(),
        evidence: emp.id === 'u_e1' ? [
          { id: 'ev1', attributeId: 'analytical', title: 'Pricing model refresh',
            situation: 'Pricing assumptions were outdated and teams lacked clarity on margin drivers.',
            actions: 'Built a new model; validated inputs with Finance; presented scenarios and tradeoffs.',
            impact: 'Improved forecast accuracy; enabled leadership decision on pricing strategy.',
            links: '',
            createdAt: nowIso()
          },
          { id: 'ev2', attributeId: 'execution', title: 'Quarterly planning cadence',
            situation: 'Projects frequently slipped due to unclear ownership and dependencies.',
            actions: 'Introduced a planning cadence; clarified owners/dependencies; tracked risks weekly.',
            impact: 'Improved predictability across the quarter; fewer missed deadlines.',
            links: '',
            createdAt: nowIso()
          }
        ] : [],
        growthFocus: emp.id === 'u_e1' ? [
          { attributeId: 'influence', label: 'Communication & Influence', notes: 'Push recommendations earlier with crisper narratives for exec audiences.' }
        ] : [],
        supportNeeded: emp.id === 'u_e1' ? 'More frequent exposure to exec readouts for high-stakes decisions.' : '',
        managerSummary: '',
        submittedAt: emp.id === 'u_e1' ? nowIso() : null,
        calibration: { requests: [] },
        previous: prev
      };
    });

    return { version: 2, cycles, ratingLevels, constraints, attributes, users, reviews };
  }

  function loadState(){
    try{
      const raw = localStorage.getItem(STORAGE_KEY);
      if(!raw) return seedState();
      const parsed = JSON.parse(raw);
      if(!parsed || parsed.version !== 2) return seedState();
      return parsed;
    }catch(e){
      console.warn('Failed to load state, using seed.', e);
      return seedState();
    }
  }

  function saveState(){
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  let state = loadState();

  // ---------- Helpers ----------
  const $ = (sel, root=document) => root.querySelector(sel);
  const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));

  function formatDate(iso){
    if(!iso) return '—';
    const d = new Date(iso);
    if(Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, { year:'numeric', month:'short', day:'2-digit' });
  }

  function showToast(msg){
    const toast = $('#toast');
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { toast.hidden = true; }, 2600);
  }

  function openModal({ title, bodyHtml, footerHtml }){
    $('#modalTitle').textContent = title || 'Modal';
    $('#modalBody').innerHTML = bodyHtml || '';
    $('#modalFooter').innerHTML = footerHtml || '';
    $('#modal').hidden = false;
  }
  function closeModal(){
    $('#modal').hidden = true;
  }

  // Modal close wiring
  bind('#modalBackdrop','click', closeModal);
  bind('#modalClose','click', closeModal);
  document.addEventListener('keydown', (e) => {
    if(e.key === 'Escape' && !$('#modal').hidden) closeModal();
  });

  function setActiveNav(route){
    $$('.nav__item').forEach(a => a.classList.toggle('active', a.dataset.route === route));
  }

  function getEmployee(empId){
    return state.users.employees.find(e => e.id === empId);
  }

  function getReview(empId){
    return state.reviews[empId];
  }

  function getRatingLevel(id){
    return state.ratingLevels.find(r => r.id === id);
  }

  function ratingOrder(id){
    const r = getRatingLevel(id);
    return r ? (r.order || 0) : 0;
  }

  function totalAllocated(allocations){
    return Object.values(allocations || {}).reduce((a,b)=>a+(Number(b)||0),0);
  }

  function nonzeroAttrs(allocations){
    return Object.entries(allocations || {}).filter(([,v]) => (Number(v)||0) > 0);
  }

  function nonzeroCount(allocations){
    return nonzeroAttrs(allocations).length;
  }

  function countAtLeast(allocations, threshold){
    return Object.values(allocations || {}).filter(v => (Number(v)||0) >= threshold).length;
  }

  function countEqual(allocations, value){
    return Object.values(allocations || {}).filter(v => (Number(v)||0) === value).length;
  }

  function topAttributesByPoints(allocations){
    const entries = Object.entries(allocations || {})
      .map(([attrId, pts]) => ({ attrId, pts: Number(pts)||0 }))
      .sort((a,b)=> b.pts - a.pts);

    const topN = state.constraints.evidenceRequiredTopN;
    if(topN <= 0) return [];

    const filtered = entries.filter(e => e.pts > 0);
    if(filtered.length === 0) return [];

    const cutoffIndex = Math.min(topN-1, filtered.length-1);
    const cutoffPts = filtered[cutoffIndex].pts;
    return filtered.filter(e => e.pts >= cutoffPts && e.pts > 0).map(e => e.attrId);
  }

  function attrName(attrId){
    const a = state.attributes.find(x => x.id === attrId);
    return a ? a.name : attrId;
  }

  function escapeHtml(s){
    return String(s ?? '')
      .replaceAll('&','&amp;')
      .replaceAll('<','&lt;')
      .replaceAll('>','&gt;')
      .replaceAll('"','&quot;')
      .replaceAll("'","&#039;");
  }

  function statusBadge(status){
    const map = {
      DRAFT: ['Draft', 'badge'],
      SUBMITTED: ['Submitted', 'badge badge--ok'],
      REVISION_REQUIRED: ['Revision required', 'badge badge--warn'],
      APPROVED: ['Approved', 'badge badge--ok'],
      RELEASED: ['Released', 'badge badge--ok'],
      ACKNOWLEDGED: ['Acknowledged', 'badge badge--ok'],
    };
    const [label, cls] = map[status] || [status, 'badge'];
    return `<span class="${cls}">${escapeHtml(label)}</span>`;
  }

  function download(filename, content, mime='text/plain'){
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 0);
  }

  // ---------- Validation ----------
  function validateReview(rev){
    const issues = [];

    const totalPts = Number(rev.totalPoints)||0;
    const alloc = rev.allocations || {};
    const allocated = totalAllocated(alloc);

    const maxNonZero = state.constraints.maxStrengthsNonZero;
    const maxPerSkill = state.constraints.maxPointsPerSkill;
    const maxFiveCount = state.constraints.maxFiveCount;

    // Allocation sum
    if(allocated !== totalPts){
      issues.push({ level: 'danger', msg: `Allocate exactly ${totalPts} points (currently ${allocated}).` });
    }

    // Max non-zero skills
    const nz = nonzeroCount(alloc);
    if(nz > maxNonZero){
      issues.push({ level: 'danger', msg: `Select at most ${maxNonZero} strengths (currently ${nz}).` });
    }

    // Max per skill
    for(const [attrId, ptsRaw] of Object.entries(alloc)){
      const pts = Number(ptsRaw)||0;
      if(pts < 0) issues.push({ level: 'danger', msg: 'Negative points are not allowed.' });
      if(pts > maxPerSkill){
        issues.push({ level: 'danger', msg: `Max ${maxPerSkill} points per skill (exceeded on "${attrName(attrId)}").` });
      }
    }

    // Max count at 5
    const fives = countEqual(alloc, 5);
    if(fives > maxFiveCount){
      issues.push({ level: 'danger', msg: `At most ${maxFiveCount} skills may be a 5 (currently ${fives}).` });
    }

    // Meets+/Exceeds+ minimum 4+ count
    const rOrder = ratingOrder(rev.ratingLevelId);
    const atLeast4 = countAtLeast(alloc, 4);

    if(rOrder >= 3 && atLeast4 < state.constraints.meetsPlusMinFourCount){
      issues.push({ level: 'danger', msg: `For Meets+ ratings, assign at least ${state.constraints.meetsPlusMinFourCount} skill(s) at 4+.` });
    }
    if(rOrder >= 4 && atLeast4 < state.constraints.exceedsPlusMinFourCount){
      issues.push({ level: 'danger', msg: `For Exceeds+ ratings, assign at least ${state.constraints.exceedsPlusMinFourCount} skill(s) at 4+.` });
    }

    // Evidence for top strengths
    const requiredAttrs = topAttributesByPoints(alloc);
    const byAttrCount = {};
    (rev.evidence||[]).forEach(ev => {
      byAttrCount[ev.attributeId] = (byAttrCount[ev.attributeId]||0) + 1;
    });

    requiredAttrs.forEach(attrId => {
      const have = byAttrCount[attrId] || 0;
      const need = state.constraints.evidenceMinPerAttr;
      if(have < need){
        issues.push({ level: 'danger', msg: `Add at least ${need} evidence item(s) for "${attrName(attrId)}" (top strength).` });
      }
    });

    // Growth focus requirement
    const gf = rev.growthFocus || [];
    if(gf.length < state.constraints.growthFocusMin){
      issues.push({ level: 'danger', msg: `Select at least ${state.constraints.growthFocusMin} growth focus area.` });
    }
    if(gf.length > state.constraints.growthFocusMax){
      issues.push({ level: 'danger', msg: `Limit growth focus to ${state.constraints.growthFocusMax} items.` });
    }

    return issues;
  }

  // ---------- Export CSV ----------
  function exportCsv(){
    const rows = [];
    const header = [
      'cycle_id','cycle_name',
      'review_id','reviewee_id','reviewee_name','team','title',
      'status','rating_label','total_points','allocated_points',
      ...state.attributes.map(a => `attr_${a.id}_points`),
      'top_strengths','growth_focus','submitted_at'
    ];
    rows.push(header);

    state.users.employees.forEach(emp => {
      const rev = getReview(emp.id);
      const rating = getRatingLevel(rev.ratingLevelId);
      const alloc = rev.allocations || {};
      const top = topAttributesByPoints(alloc).map(attrName).join('; ');
      const gf = (rev.growthFocus||[]).map(x => x.label || attrName(x.attributeId)).join('; ');
      const row = [
        state.cycles.current.id,
        state.cycles.current.name,
        rev.id,
        emp.id,
        emp.name,
        emp.team,
        emp.title,
        rev.status,
        rating ? rating.label : '',
        rev.totalPoints || 0,
        totalAllocated(alloc),
        ...state.attributes.map(a => (alloc[a.id] ?? 0)),
        top,
        gf,
        rev.submittedAt || ''
      ];
      rows.push(row);
    });

    const csv = rows.map(r => r.map(cell => {
      const s = String(cell ?? '');
      if(/[,"\n]/.test(s)) return `"${s.replaceAll('"','""')}"`;
      return s;
    }).join(',')).join('\n');

    download('strength-allocation-cycle-export.csv', csv, 'text/csv');
    showToast('Exported CSV.');
  }

  // ---------- Routing ----------
  function parseHash(){
    const raw = (location.hash || '#/my-team').slice(1); // remove '#'
    const qIdx = raw.indexOf('?');
    const pathPart = qIdx >= 0 ? raw.slice(0, qIdx) : raw;
    const queryPart = qIdx >= 0 ? raw.slice(qIdx + 1) : '';
    const path = pathPart.startsWith('/') ? pathPart : '/' + pathPart;
    const seg = path.split('/').filter(Boolean);
    const route = '/' + (seg[0] || 'my-team');
    const param = seg[1] || null;
    const query = new URLSearchParams(queryPart);
    return { route, param, query };
  }

  function setHeader(){
    $('#cycleSubtitle').textContent = `${state.cycles.current.name}`;
    $('#topbarSubtitle').textContent = `${state.cycles.current.startDate} → ${state.cycles.current.endDate}`;
    $('#userName').textContent = state.users.currentUser.name;
  }

  function render(){
    setHeader();
    // Mark successful app boot once the first render completes
    document.documentElement.dataset.appReady = '1';
    window.__APP_BOOT_OK__ = true;
    const { route, param, query } = parseHash();
    setActiveNav(route);

    const content = $('#content');
    if(route === '/my-team'){
      content.innerHTML = viewMyTeam();
      wireMyTeam();
      return;
    }
    if(route === '/my-reviews'){
      content.innerHTML = viewMyReviews();
      wireMyReviews();
      return;
    }
    if(route === '/review'){
      content.innerHTML = viewReview(param, query);
      wireReview(param, query);
      return;
    }
    if(route === '/employee'){
      content.innerHTML = viewEmployee(param);
      wireEmployee(param);
      return;
    }
    if(route === '/calibration'){
      content.innerHTML = viewCalibration();
      wireCalibration();
      return;
    }
    if(route === '/insights'){
      content.innerHTML = viewInsights();
      wireInsights();
      return;
    }
    if(route === '/admin'){
      content.innerHTML = viewAdmin();
      wireAdmin();
      return;
    }

    content.innerHTML = notFound();
  }

  function pageHeader(title, subtitle, rightHtml=''){
    return `
      <div class="pagehead">
        <div>
          <h1>${escapeHtml(title)}</h1>
          <p>${subtitle || ''}</p>
        </div>
        <div class="hstack">${rightHtml || ''}</div>
      </div>
    `;
  }

  // ---------- Views ----------
  function viewMyTeam(){
    const rows = state.users.employees.map(emp => {
      const rev = getReview(emp.id);
      const rating = getRatingLevel(rev.ratingLevelId);
      const alloc = rev.allocations || {};
      const top = topAttributesByPoints(alloc).slice(0,2).map(attrName).join(', ') || '—';

      return `
        <tr>
          <td>
            <div style="font-weight:900">${escapeHtml(emp.name)}</div>
            <div class="muted small">${escapeHtml(emp.title)} • ${escapeHtml(emp.team)}</div>
          </td>
          <td>${statusBadge(rev.status)}</td>
          <td>${escapeHtml(rating ? rating.label : '—')}</td>
          <td><span class="kpiPill"><code>${rev.totalPoints}</code> pts</span></td>
          <td class="muted small">${escapeHtml(top)}</td>
          <td style="text-align:right">
            <div class="hstack" style="justify-content:flex-end">
              <a class="btn btn--primary" href="#/review/${emp.id}?step=1">Open</a>
              <a class="btn" href="#/employee/${emp.id}">Employee view</a>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    const right = `<span class="badge">Max strengths: <span style="font-family:var(--mono)">${state.constraints.maxStrengthsNonZero}</span></span>
                   <span class="badge">Max/skill: <span style="font-family:var(--mono)">${state.constraints.maxPointsPerSkill}</span></span>`;

    return `
      ${pageHeader('My Team', 'Select an overall rating, then allocate a fixed point budget across up to 5 strengths to show where impact was most visible this cycle.', right)}
      <div class="card">
        <table class="table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Status</th>
              <th>Overall rating</th>
              <th>Budget</th>
              <th>Top strengths</th>
              <th></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>

      <div class="card card--flat">
        <div class="help">
          <b>How to use strength points:</b> allocate points to indicate <b>where impact showed up most</b> this cycle.
          A 0 is not a negative rating — it simply means it wasn’t a distinctive signal this period.
        </div>
      </div>
    `;
  }

  function wireMyTeam(){ /* no-op */ }

  function viewMyReviews(){
    const rows = state.users.employees.map(emp => {
      const rev = getReview(emp.id);
      const rating = getRatingLevel(rev.ratingLevelId);
      const issues = validateReview(rev);
      const readiness = issues.length ? `<span class="badge badge--warn">Needs attention</span>` : `<span class="badge badge--ok">Ready</span>`;

      return `
        <tr>
          <td>
            <div style="font-weight:900">${escapeHtml(emp.name)}</div>
            <div class="muted small">${escapeHtml(emp.title)} • ${escapeHtml(emp.team)}</div>
          </td>
          <td>${statusBadge(rev.status)}</td>
          <td>${escapeHtml(rating ? rating.label : '—')}</td>
          <td>${readiness}</td>
          <td style="text-align:right">
            <a class="btn btn--primary" href="#/review/${emp.id}?step=1">Continue</a>
          </td>
        </tr>
      `;
    }).join('');

    return `
      ${pageHeader('My Reviews', 'Your review packet list. Allocate points across up to 5 strengths to make tradeoffs explicit and reduce “amazing at everything.”')}
      <div class="card">
        <table class="table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Status</th>
              <th>Overall rating</th>
              <th>Readiness</th>
              <th></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  function wireMyReviews(){ /* no-op */ }

  function viewReview(empId, query){
    const emp = getEmployee(empId);
    if(!emp) return notFound();
    const rev = getReview(empId);
    const rating = getRatingLevel(rev.ratingLevelId);

    const step = clampInt(Number(query.get('step') || '1'), 1, 4);

    const allocated = totalAllocated(rev.allocations);
    const nz = nonzeroCount(rev.allocations);

    const right = `
      ${statusBadge(rev.status)}
      <span class="badge">Budget: <span style="font-family:var(--mono)">${rev.totalPoints}</span></span>
      <span class="badge">Allocated: <span style="font-family:var(--mono)">${allocated}</span></span>
      <span class="badge">Strengths: <span style="font-family:var(--mono)">${nz}</span>/<span style="font-family:var(--mono)">${state.constraints.maxStrengthsNonZero}</span></span>
    `;

    const issues = validateReview(rev);
    const issuesHtml = issues.length ? `
      <div class="card card--flat">
        <div class="vstack">
          <div style="font-weight:900">What’s left to complete</div>
          <div class="muted small">These items must be resolved before submission.</div>
          ${issues.map(i => `<div class="badge badge--danger">${escapeHtml(i.msg)}</div>`).join('')}
        </div>
      </div>
    ` : `
      <div class="card card--flat">
        <span class="badge badge--ok">Ready to submit</span>
      </div>
    `;

    const stepper = `
      <div class="stepper" role="tablist" aria-label="Review steps">
        <div class="step ${step===1?'active':''}" data-step="1" role="tab"><span class="n">1</span> Overall rating</div>
        <div class="step ${step===2?'active':''}" data-step="2" role="tab"><span class="n">2</span> Allocate strengths</div>
        <div class="step ${step===3?'active':''}" data-step="3" role="tab"><span class="n">3</span> Evidence & growth</div>
        <div class="step ${step===4?'active':''}" data-step="4" role="tab"><span class="n">4</span> Preview & submit</div>
      </div>
    `;

    return `
      ${pageHeader(`Review — ${emp.name}`, `${escapeHtml(emp.title)} • ${escapeHtml(emp.team)}`, right)}
      <div class="card">
        <div class="vstack">
          ${stepper}
          <hr class="hr"/>
          ${step === 1 ? step1Rating(rev) : ''}
          ${step === 2 ? step2Allocate(rev) : ''}
          ${step === 3 ? step3Evidence(rev) : ''}
          ${step === 4 ? step4Preview(rev, emp) : ''}
        </div>
      </div>
      ${issuesHtml}
    `;
  }

  function step1Rating(rev){
    const options = state.ratingLevels
      .sort((a,b)=>a.order-b.order)
      .map(r => `<option value="${r.id}" ${rev.ratingLevelId===r.id?'selected':''}>${escapeHtml(r.label)} (${r.points} pts)</option>`)
      .join('');

    const rating = getRatingLevel(rev.ratingLevelId);

    return `
      <div class="grid2">
        <div class="card card--flat">
          <div style="font-weight:900">Overall rating</div>
          <div class="muted small" style="margin-top:6px">Use your existing rating scale — the point system only adds structure for identifying strengths.</div>
          <div style="margin-top:12px">
            <label class="muted small">Rating</label>
            <select id="ratingSelect">${options}</select>
            <div class="muted small" style="margin-top:10px">${escapeHtml(rating ? rating.desc : '')}</div>
          </div>

          <div class="help" style="margin-top:14px">
            Next, you’ll allocate a fixed budget of <b>${rev.totalPoints}</b> points across up to <b>${state.constraints.maxStrengthsNonZero}</b> strengths.
          </div>
        </div>

        <div class="card card--flat">
          <div class="kpis">
            <div class="kpi">
              <div class="kpi__label">Point budget</div>
              <div class="kpi__value" id="kpiPoints">${rev.totalPoints}</div>
              <div class="kpi__sub">Total points to allocate across strengths.</div>
            </div>
            <div class="kpi">
              <div class="kpi__label">Max per skill</div>
              <div class="kpi__value">${state.constraints.maxPointsPerSkill}</div>
              <div class="kpi__sub">Prevents “one bucket does everything.”</div>
            </div>
            <div class="kpi">
              <div class="kpi__label">Max strengths</div>
              <div class="kpi__value">${state.constraints.maxStrengthsNonZero}</div>
              <div class="kpi__sub">Forces prioritization.</div>
            </div>
            <div class="kpi">
              <div class="kpi__label">Standards</div>
              <div class="kpi__value">4+</div>
              <div class="kpi__sub">Meets+ requires ≥1 at 4+. Exceeds+ requires ≥2 at 4+.</div>
            </div>
          </div>

          ${rev.previous ? `
            <div class="callout" style="margin-top:12px">
              <div style="font-weight:900">Prior cycle context</div>
              <div class="muted small" style="margin-top:6px">${escapeHtml(rev.previous.cycleName)} (read-only)</div>
              <div class="hstack" style="margin-top:10px">
                <span class="badge">Rating: ${escapeHtml(getRatingLevel(rev.previous.ratingLevelId)?.label || '—')}</span>
                <span class="badge">Budget: <span style="font-family:var(--mono)">${rev.previous.totalPoints}</span></span>
              </div>
            </div>
          ` : ''}
        </div>
      </div>

      <div class="hstack" style="justify-content:flex-end; margin-top: 12px">
        <button class="btn btn--primary" id="goStep2" type="button">Next: Allocate strengths →</button>
      </div>
    `;
  }

  function priorSummaryCard(prev){
    if(!prev) return '';
    const alloc = prev.allocations || {};
    const total = prev.totalPoints || 0;

    const top = Object.entries(alloc).map(([k,v]) => ({k, v:Number(v)||0}))
      .filter(x => x.v > 0)
      .sort((a,b)=>b.v-a.v)
      .slice(0,3);

    const bars = state.attributes.map(a => {
      const pts = Number(alloc[a.id]||0);
      const pct = total ? Math.round((pts/total)*100) : 0;
      return `
        <div class="bar" style="grid-template-columns: 160px 1fr 40px">
          <div class="bar__label">${escapeHtml(a.name)}</div>
          <div class="bar__track"><div class="bar__fill" style="width:${pct}%"></div></div>
          <div class="bar__val">${pts}</div>
        </div>
      `;
    }).join('');

    return `
      <div class="card card--flat">
        <div style="font-weight:900">Prior cycle profile</div>
        <div class="muted small" style="margin-top:6px">${escapeHtml(prev.cycleName)} (read-only)</div>
        <div class="hstack" style="margin-top:10px">
          <span class="badge">Rating: ${escapeHtml(getRatingLevel(prev.ratingLevelId)?.label || '—')}</span>
          <span class="badge">Budget: <span style="font-family:var(--mono)">${prev.totalPoints}</span></span>
        </div>
        <div class="muted small" style="margin-top:10px">
          Top signals: ${top.length ? top.map(t => `<b>${escapeHtml(attrName(t.k))}</b> (${t.v})`).join(', ') : '—'}
        </div>
        <div class="barchart" style="margin-top:12px">${bars}</div>
        <div class="hstack" style="justify-content:flex-end; margin-top:10px">
          <button class="btn" id="viewPriorDetails" type="button">View details</button>
        </div>
      </div>
    `;
  }

  function step2Allocate(rev){
    const totalPts = rev.totalPoints;
    const allocated = totalAllocated(rev.allocations);
    const remaining = totalPts - allocated;
    const pct = totalPts ? Math.max(0, Math.min(100, Math.round(allocated/totalPts*100))) : 0;

    const maxPerSkill = state.constraints.maxPointsPerSkill;
    const maxStrengths = state.constraints.maxStrengthsNonZero;

    const rows = state.attributes.map(a => {
      const pts = Number(rev.allocations[a.id]||0);
      const atMax = pts >= maxPerSkill;

      // Disable "+" if it would violate max strengths (when adding from 0) or max fives
      const nz = nonzeroCount(rev.allocations);
      const fives = countEqual(rev.allocations, 5);
      const wouldBecomeNonZero = (pts === 0);
      const wouldBecomeFive = (pts === 4);

      const plusDisabled = (
        atMax ||
        (wouldBecomeNonZero && nz >= maxStrengths) ||
        (wouldBecomeFive && fives >= state.constraints.maxFiveCount)
      );

      return `
        <div class="allocRow" data-attr="${a.id}">
          <div>
            <div class="allocRow__name">
              ${escapeHtml(a.name)}
              <button class="iconbtn infoBtn" title="View definition and examples" data-attr="${a.id}" type="button">i</button>
            </div>
            <div class="muted small">${escapeHtml(a.desc)}</div>
          </div>

          <div class="pill" aria-label="Point stepper">
            <button class="btnMinus" aria-label="Minus" type="button" ${pts<=0?'disabled':''}>−</button>
            <div class="pill__num">${pts}</div>
            <button class="btnPlus" aria-label="Plus" type="button" ${plusDisabled?'disabled':''}>+</button>
          </div>

          <div class="muted small" style="text-align:right">
            ${totalPts ? Math.round(pts/totalPts*100) : 0}%
          </div>
        </div>
      `;
    }).join('');

    const hint = allocationHint(rev);

    return `
      <div class="grid2">
        <div class="vstack">
          <div class="card card--flat">
            <div style="font-weight:900">Allocate strengths</div>
            <div class="muted small" style="margin-top:6px">
              Allocate <b>${totalPts}</b> total points across up to <b>${maxStrengths}</b> strengths.
              Max <b>${maxPerSkill}</b> per skill. At most <b>${state.constraints.maxFiveCount}</b> skills can be a 5.
            </div>

            <div class="kpiRow" style="margin-top:12px">
              <div class="kpiPill">Allocated: <code>${allocated}</code> / <code>${totalPts}</code></div>
              <div class="kpiPill">Remaining: <code>${remaining}</code></div>
              <div class="kpiPill">Strengths used: <code>${nonzeroCount(rev.allocations)}</code> / <code>${maxStrengths}</code></div>
            </div>

            <div class="progress" style="margin-top:12px" aria-label="Allocation progress">
              <div class="progress__bar" style="width:${pct}%"></div>
            </div>

            <div class="help" style="margin-top:12px">
              ${escapeHtml(hint)}
            </div>

            <div class="hstack" style="justify-content:space-between; margin-top:12px">
              <button class="btn" id="clearAlloc" type="button">Clear allocation</button>
              <button class="btn" id="autoFill" type="button">Auto-fill remaining</button>
            </div>
          </div>

          ${priorSummaryCard(rev.previous)}
        </div>

        <div class="vstack">
          ${rows}
        </div>
      </div>

      <div class="hstack" style="justify-content:space-between; margin-top: 14px">
        <button class="btn" id="backStep1" type="button">← Back</button>
        <button class="btn btn--primary" id="goStep3" type="button">Next: Evidence & growth →</button>
      </div>
    `;
  }

  function allocationHint(rev){
    const totalPts = Number(rev.totalPoints)||0;
    const allocated = totalAllocated(rev.allocations);
    const remaining = totalPts - allocated;

    if(remaining > 0) return `Allocate ${remaining} more point(s).`;
    if(remaining < 0) return `Remove ${Math.abs(remaining)} point(s).`;

    // Allocation sum matches, now check structural rules for current rating tier
    const rOrder = ratingOrder(rev.ratingLevelId);
    const atLeast4 = countAtLeast(rev.allocations, 4);
    const fives = countEqual(rev.allocations, 5);
    const nz = nonzeroCount(rev.allocations);

    if(nz > state.constraints.maxStrengthsNonZero) return `Reduce selected strengths to ${state.constraints.maxStrengthsNonZero} or fewer.`;
    if(fives > state.constraints.maxFiveCount) return `Reduce the number of 5s to ${state.constraints.maxFiveCount} or fewer.`;

    if(rOrder >= 4 && atLeast4 < state.constraints.exceedsPlusMinFourCount){
      return `Exceeds+ requires at least ${state.constraints.exceedsPlusMinFourCount} skills at 4+.`;
    }
    if(rOrder >= 3 && atLeast4 < state.constraints.meetsPlusMinFourCount){
      return `Meets+ requires at least ${state.constraints.meetsPlusMinFourCount} skill at 4+.`;
    }
    return 'Allocation looks good.';
  }

  function step3Evidence(rev){
    const requiredAttrs = topAttributesByPoints(rev.allocations);
    const requiredLabels = requiredAttrs.map(attrName);

    const explain = requiredAttrs.length
      ? `Evidence is required for your top strength signals: <b>${escapeHtml(requiredLabels.join(', '))}</b>.`
      : 'Allocate points first to identify top strengths for evidence.';

    const evidenceByAttr = {};
    (rev.evidence||[]).forEach(ev => {
      evidenceByAttr[ev.attributeId] = evidenceByAttr[ev.attributeId] || [];
      evidenceByAttr[ev.attributeId].push(ev);
    });

    const targets = requiredAttrs.length ? requiredAttrs : state.attributes.slice(0,2).map(a=>a.id);

    const evidenceCards = targets.map(attrId => {
      const evs = evidenceByAttr[attrId] || [];

      const list = evs.map((ev, idx) => `
        <div class="card card--flat">
          <div class="hstack" style="justify-content:space-between">
            <div style="font-weight:900">${escapeHtml(ev.title || `Evidence #${idx+1}`)}</div>
            <button class="btn btn--danger btnDelEvidence" type="button" data-evid="${ev.id}">Delete</button>
          </div>
          <div class="muted small" style="margin-top:4px">Added ${escapeHtml(formatDate(ev.createdAt))}</div>

          <div class="grid2" style="margin-top:12px">
            <div>
              <label class="muted small">Situation / context</label>
              <textarea class="eSituation" data-evid="${ev.id}">${escapeHtml(ev.situation||'')}</textarea>
            </div>
            <div>
              <label class="muted small">Actions</label>
              <textarea class="eActions" data-evid="${ev.id}">${escapeHtml(ev.actions||'')}</textarea>
            </div>
          </div>

          <div class="grid2" style="margin-top:12px">
            <div>
              <label class="muted small">Impact (required)</label>
              <textarea class="eImpact" data-evid="${ev.id}">${escapeHtml(ev.impact||'')}</textarea>
            </div>
            <div>
              <label class="muted small">Link (optional)</label>
              <input class="input eLink" data-evid="${ev.id}" value="${escapeHtml(ev.links||'')}" placeholder="https://..." />
            </div>
          </div>
        </div>
      `).join('');

      return `
        <div class="card card--flat">
          <div class="hstack" style="justify-content:space-between">
            <div>
              <div style="font-weight:900">${escapeHtml(attrName(attrId))}</div>
              <div class="muted small">${escapeHtml(state.attributes.find(a=>a.id===attrId)?.desc || '')}</div>
            </div>
            <button class="btn btn--primary btnAddEvidence" type="button" data-attr="${attrId}">+ Add evidence</button>
          </div>
          <div class="muted small" style="margin-top:10px">
            Keep it tight: <b>Situation → Actions → Impact</b>. One or two examples is enough.
          </div>
          <div class="vstack" style="margin-top:10px">
            ${list || `<div class="muted small">No evidence yet.</div>`}
          </div>
        </div>
      `;
    }).join('');

    // Growth focus
    const gf = rev.growthFocus || [];
    const gfIds = new Set(gf.map(x => x.attributeId).filter(Boolean));
    const chips = state.attributes.map(a => {
      const active = gfIds.has(a.id);
      return `<button class="chip ${active?'chip--active':''}" data-gf="${a.id}" type="button">${escapeHtml(a.name)}</button>`;
    }).join('');

    const gfList = gf.map((g, idx) => `
      <tr>
        <td style="font-weight:800">${escapeHtml(g.label || attrName(g.attributeId))}</td>
        <td><input class="input gfNotes" data-gfidx="${idx}" value="${escapeHtml(g.notes||'')}" placeholder="Optional notes"/></td>
        <td style="text-align:right"><button class="btn btn--danger btnRemoveGf" type="button" data-gfidx="${idx}">Remove</button></td>
      </tr>
    `).join('');

    return `
      <div class="help">${explain}</div>

      <div class="vstack" style="margin-top:12px">
        ${evidenceCards}
      </div>

      <div class="card card--flat">
        <div style="font-weight:900">Growth focus (required)</div>
        <div class="muted small" style="margin-top:6px">Pick <b>1–2</b> areas that would most increase impact next cycle.</div>
        <div class="chips" id="gfChips" style="margin-top:12px">${chips}</div>

        <div class="muted small" style="margin-top:12px">Selected:</div>
        <table class="table" style="margin-top:10px">
          <thead>
            <tr><th>Area</th><th>Notes</th><th></th></tr>
          </thead>
          <tbody>
            ${gfList || `<tr><td colspan="3" class="muted small">None selected yet.</td></tr>`}
          </tbody>
        </table>

        <div style="margin-top:12px">
          <label class="muted small">Support needed (optional)</label>
          <textarea id="supportNeeded">${escapeHtml(rev.supportNeeded||'')}</textarea>
        </div>
      </div>

      <div class="hstack" style="justify-content:space-between; margin-top: 14px">
        <button class="btn" id="backStep2" type="button">← Back</button>
        <button class="btn btn--primary" id="goStep4" type="button">Next: Preview & submit →</button>
      </div>
    `;
  }

  function step4Preview(rev, emp){
    const rating = getRatingLevel(rev.ratingLevelId);
    const totalPts = rev.totalPoints;
    const alloc = rev.allocations || {};
    const top = topAttributesByPoints(alloc);

    const bars = state.attributes.map(a => {
      const pts = Number(alloc[a.id]||0);
      const pct = totalPts ? Math.round(pts/totalPts*100) : 0;
      return `
        <div class="bar">
          <div class="bar__label">${escapeHtml(a.name)}</div>
          <div class="bar__track"><div class="bar__fill" style="width:${pct}%"></div></div>
          <div class="bar__val">${pts}</div>
        </div>
      `;
    }).join('');

    const requiredAttrs = topAttributesByPoints(alloc);
    const evidenceSummary = (rev.evidence||[])
      .filter(ev => requiredAttrs.includes(ev.attributeId))
      .map(ev => `
        <div class="card card--flat">
          <div style="font-weight:900">${escapeHtml(attrName(ev.attributeId))}: ${escapeHtml(ev.title||'Evidence')}</div>
          <div class="muted small" style="margin-top:8px"><b>Impact:</b> ${escapeHtml(ev.impact||'')}</div>
        </div>
      `).join('');

    const gf = (rev.growthFocus||[]).map(g => `• ${escapeHtml(g.label || attrName(g.attributeId))}${g.notes ? ` — <span class="muted small">${escapeHtml(g.notes)}</span>`:''}`).join('<br/>');

    const issues = validateReview(rev);
    const canSubmit = issues.length === 0;

    const deltaHtml = rev.previous ? buildDeltaTable(rev.previous.allocations, alloc) : '';

    return `
      <div class="grid2">
        <div class="vstack">
          <div class="card card--flat">
            <div style="font-weight:900">Review summary</div>
            <div class="muted small" style="margin-top:10px">Employee</div>
            <div style="font-weight:900">${escapeHtml(emp.name)} — ${escapeHtml(emp.title)} • ${escapeHtml(emp.team)}</div>

            <div class="muted small" style="margin-top:10px">Overall rating</div>
            <div style="font-weight:900">${escapeHtml(rating ? rating.label : '—')}</div>

            <div class="muted small" style="margin-top:10px">Top strengths (by allocation)</div>
            <div>${top.length ? escapeHtml(top.map(attrName).join(', ')) : '—'}</div>

            <div style="margin-top:14px">
              <label class="muted small">Manager narrative (optional)</label>
              <textarea id="managerSummary" placeholder="Optional narrative tying impact together.">${escapeHtml(rev.managerSummary||'')}</textarea>
              <div class="muted small" style="margin-top:6px">
                Tip: keep it short — the strength allocation + evidence carry most of the meaning.
              </div>
            </div>
          </div>

          <div class="card card--flat">
            <div style="font-weight:900">Growth focus</div>
            <div class="muted small" style="margin-top:8px">${gf || '—'}</div>
            ${rev.supportNeeded ? `<div class="muted small" style="margin-top:10px"><b>Support needed:</b> ${escapeHtml(rev.supportNeeded)}</div>` : ''}
          </div>

          ${rev.previous ? `
            <div class="card card--flat">
              <div style="font-weight:900">Change since last cycle</div>
              <div class="muted small" style="margin-top:6px">${escapeHtml(rev.previous.cycleName)} → ${escapeHtml(state.cycles.current.name)}</div>
              ${deltaHtml}
            </div>
          ` : ''}
        </div>

        <div class="card card--flat">
          <div style="font-weight:900">Strength profile</div>
          <div class="muted small" style="margin-top:6px">“Where impact was most visible this cycle.”</div>
          <div class="barchart">${bars}</div>

          <div class="hr"></div>
          <div style="font-weight:900">Evidence (top strengths)</div>
          <div class="vstack" style="margin-top:10px">
            ${evidenceSummary || `<div class="muted small">No evidence yet.</div>`}
          </div>
        </div>
      </div>

      <div class="hstack" style="justify-content:space-between; margin-top: 14px">
        <button class="btn" id="backStep3" type="button">← Back</button>
        <div class="hstack">
          <button class="btn" id="saveDraft" type="button">Save</button>
          <button class="btn btn--primary" id="submitReview" type="button" ${canSubmit ? '' : 'disabled'}>Submit review</button>
        </div>
      </div>

      ${!canSubmit ? `
        <div class="help" style="margin-top:12px">
          Submission is disabled until all requirements are met (allocation, standards, evidence, and growth focus).
        </div>
      `:''}
    `;
  }

  
  function buildAllocTable(alloc){
    const rows = state.attributes.map(a => {
      const v = Number((alloc||{})[a.id]||0);
      return `
        <tr>
          <td style="font-weight:800">${escapeHtml(a.name)}</td>
          <td style="font-family:var(--mono)">${v}</td>
        </tr>
      `;
    }).join('');

    return `
      <table class="table" style="margin-top:10px">
        <thead><tr><th>Skill</th><th>Points</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

function buildDeltaTable(prevAlloc, curAlloc){
    const rows = state.attributes.map(a => {
      const p = Number((prevAlloc||{})[a.id]||0);
      const c = Number((curAlloc||{})[a.id]||0);
      const d = c - p;
      const sign = d > 0 ? '+' : '';
      const badge = d === 0 ? '' : (d > 0 ? '<span class="badge badge--ok">Up</span>' : '<span class="badge badge--warn">Down</span>');
      return `
        <tr>
          <td style="font-weight:800">${escapeHtml(a.name)}</td>
          <td style="font-family:var(--mono)">${p}</td>
          <td style="font-family:var(--mono)">${c}</td>
          <td style="font-family:var(--mono)">${sign}${d}</td>
          <td style="text-align:right">${badge}</td>
        </tr>
      `;
    }).join('');

    return `
      <table class="table" style="margin-top:10px">
        <thead><tr><th>Skill</th><th>Prior</th><th>Current</th><th>Δ</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  function wireReview(empId, query){
    const emp = getEmployee(empId);
    if(!emp) return;
    const rev = getReview(empId);
    const step = clampInt(Number(query.get('step') || '1'), 1, 4);

    // Stepper navigation
    $$('.step').forEach(s => {
      s.addEventListener('click', () => {
        const st = s.getAttribute('data-step');
        location.hash = `#/review/${empId}?step=${st}`;
      });
    });

    // Step 1
    const ratingSelect = $('#ratingSelect');
    if(ratingSelect){
      ratingSelect.addEventListener('change', () => {
        rev.ratingLevelId = ratingSelect.value;
        const r = getRatingLevel(rev.ratingLevelId);
        rev.totalPoints = r ? r.points : 0;

        // Clamp per-skill to max and normalize sum down if needed
        clampAllocationToConstraints(rev);
        saveState();
        showToast('Rating updated. Point budget recalculated.');
        render();
      });

      $('#goStep2').addEventListener('click', () => location.hash = `#/review/${empId}?step=2`);
    }

    // Step 2
    const back1 = $('#backStep1');
    if(back1) back1.addEventListener('click', () => location.hash = `#/review/${empId}?step=1`);

    const go3 = $('#goStep3');
    if(go3) go3.addEventListener('click', () => location.hash = `#/review/${empId}?step=3`);

    const clearAlloc = $('#clearAlloc');
    if(clearAlloc){
      clearAlloc.addEventListener('click', () => {
        rev.allocations = Object.fromEntries(state.attributes.map(a => [a.id, 0]));
        saveState();
        render();
        showToast('Allocation cleared.');
      });
    }

    const autoFill = $('#autoFill');
    if(autoFill){
      autoFill.addEventListener('click', () => {
        autoFillRemaining(rev);
        saveState();
        render();
        showToast('Remaining points allocated.');
      });
    }

    const priorBtn = $('#viewPriorDetails');
    if(priorBtn){
      priorBtn.addEventListener('click', () => {
        const prev = rev.previous;
        if(!prev) return;
        const body = `
          <div class="vstack">
            <div class="help">
              <b>${escapeHtml(prev.cycleName)}</b><br/>
              Rating: <b>${escapeHtml(getRatingLevel(prev.ratingLevelId)?.label || '—')}</b> • Budget: <b>${prev.totalPoints}</b>
            </div>
            ${buildAllocTable(prev.allocations)}
            <div class="muted small">Tip: Use this as context, not as a template. Your current allocation should reflect this cycle.</div>
          </div>
        `;
        openModal({ title: 'Prior cycle — details', bodyHtml: body, footerHtml: `<button class="btn btn--primary" id="mOk" type="button">Done</button>` });
        $('#mOk').addEventListener('click', closeModal);
      });
    }

    $$('.allocRow').forEach(row => {
      const attrId = row.getAttribute('data-attr');
      const minus = $('.btnMinus', row);
      const plus = $('.btnPlus', row);

      if(minus) minus.addEventListener('click', () => adjustPoints(empId, attrId, -1));
      if(plus) plus.addEventListener('click', () => adjustPoints(empId, attrId, +1));
    });

    $$('.infoBtn').forEach(btn => {
      btn.addEventListener('click', () => {
        const attrId = btn.getAttribute('data-attr');
        const a = state.attributes.find(x => x.id === attrId);
        if(!a) return;
        const body = `
          <div class="vstack">
            <div class="help">
              <b>${escapeHtml(a.name)}</b><br/>
              ${escapeHtml(a.desc)}
            </div>
            <div>
              <div class="muted small" style="font-weight:900; margin-top:10px">Example signals</div>
              <ul style="margin:8px 0 0 18px; color: #1f2937">
                ${a.examples.map(ex => `<li>${escapeHtml(ex)}</li>`).join('')}
              </ul>
            </div>
          </div>
        `;
        openModal({ title: a.name, bodyHtml: body, footerHtml: `<button class="btn btn--primary" id="mOk" type="button">Done</button>` });
        $('#mOk').addEventListener('click', closeModal);
      });
    });

    // Step 3 evidence + growth
    const back2 = $('#backStep2');
    if(back2) back2.addEventListener('click', () => location.hash = `#/review/${empId}?step=2`);

    const go4 = $('#goStep4');
    if(go4) go4.addEventListener('click', () => location.hash = `#/review/${empId}?step=4`);

    $$('.btnAddEvidence').forEach(btn => {
      btn.addEventListener('click', () => {
        const attrId = btn.getAttribute('data-attr');
        addEvidence(empId, attrId);
        saveState();
        render();
        showToast('Evidence added.');
      });
    });

    // Delete evidence buttons were created with class mismatch in template; handle by attribute selector
    $$('button[data-evid]').forEach(btn => {
      if(btn.textContent.trim() !== 'Delete') return;
      btn.addEventListener('click', () => {
        const evid = btn.getAttribute('data-evid');
        const idx = (rev.evidence||[]).findIndex(e => e.id === evid);
        if(idx >= 0){
          rev.evidence.splice(idx, 1);
          saveState();
          render();
          showToast('Evidence removed.');
        }
      });
    });

    $$('.eSituation').forEach(t => t.addEventListener('input', () => updateEvidenceField(empId, t.dataset.evid, 'situation', t.value)));
    $$('.eActions').forEach(t => t.addEventListener('input', () => updateEvidenceField(empId, t.dataset.evid, 'actions', t.value)));
    $$('.eImpact').forEach(t => t.addEventListener('input', () => updateEvidenceField(empId, t.dataset.evid, 'impact', t.value)));
    $$('.eLink').forEach(i => i.addEventListener('input', () => updateEvidenceField(empId, i.dataset.evid, 'links', i.value)));

    const supportNeeded = $('#supportNeeded');
    if(supportNeeded){
      supportNeeded.addEventListener('input', () => {
        rev.supportNeeded = supportNeeded.value;
        saveState();
      });
    }

    $$('.chip').forEach(ch => {
      ch.addEventListener('click', () => {
        const attrId = ch.getAttribute('data-gf');
        toggleGrowthFocus(empId, attrId);
        saveState();
        render();
      });
    });

    $$('.gfNotes').forEach(inp => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.dataset.gfidx);
        if(!rev.growthFocus || !rev.growthFocus[idx]) return;
        rev.growthFocus[idx].notes = inp.value;
        saveState();
      });
    });

    $$('.btnRemoveGf').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.gfidx);
        if(rev.growthFocus && rev.growthFocus[idx]){
          rev.growthFocus.splice(idx, 1);
          saveState();
          render();
        }
      });
    });

    // Step 4
    const back3 = $('#backStep3');
    if(back3) back3.addEventListener('click', () => location.hash = `#/review/${empId}?step=3`);

    const managerSummary = $('#managerSummary');
    if(managerSummary){
      managerSummary.addEventListener('input', () => {
        rev.managerSummary = managerSummary.value;
        saveState();
      });
    }

    const saveDraftBtn = $('#saveDraft');
    if(saveDraftBtn){
      saveDraftBtn.addEventListener('click', () => {
        saveState();
        showToast('Saved.');
      });
    }

    const submitReviewBtn = $('#submitReview');
    if(submitReviewBtn){
      submitReviewBtn.addEventListener('click', () => {
        const issues = validateReview(rev);
        if(issues.length){
          showToast('Please resolve requirements before submitting.');
          return;
        }
        rev.status = 'SUBMITTED';
        rev.submittedAt = new Date().toISOString();
        saveState();
        showToast('Review submitted.');
        location.hash = '#/my-team';
      });
    }
  }

  // ---------- Allocation logic ----------
  function clampAllocationToConstraints(rev){
    const maxPerSkill = state.constraints.maxPointsPerSkill;
    const maxStrengths = state.constraints.maxStrengthsNonZero;
    const maxFiveCount = state.constraints.maxFiveCount;

    // clamp each
    for(const a of state.attributes){
      const cur = Number(rev.allocations[a.id]||0);
      rev.allocations[a.id] = clampInt(cur, 0, maxPerSkill);
    }

    // enforce max 2 fives by clamping extras down to 4 (on smallest 5s doesn't matter)
    let fives = countEqual(rev.allocations, 5);
    if(fives > maxFiveCount){
      const fiveAttrs = Object.entries(rev.allocations).filter(([,v]) => Number(v)===5).map(([k]) => k);
      // drop extras to 4 starting from end
      for(let i = maxFiveCount; i < fiveAttrs.length; i++){
        rev.allocations[fiveAttrs[i]] = 4;
      }
    }

    // enforce max strengths (drop lowest non-zero to 0 until within limit)
    while(nonzeroCount(rev.allocations) > maxStrengths){
      const nonz = Object.entries(rev.allocations)
        .map(([k,v]) => ({k, v:Number(v)||0}))
        .filter(x => x.v > 0)
        .sort((a,b)=> a.v - b.v); // smallest first
      if(!nonz.length) break;
      rev.allocations[nonz[0].k] = 0;
    }

    normalizeDownToTotal(rev);
  }

  function normalizeDownToTotal(rev){
    const totalPts = Number(rev.totalPoints)||0;
    const alloc = rev.allocations || {};
    let allocated = totalAllocated(alloc);
    if(allocated <= totalPts) return;

    // Reduce from largest allocations first
    const attrs = Object.entries(alloc).map(([attrId, pts]) => ({attrId, pts:Number(pts)||0}))
      .sort((a,b)=>b.pts - a.pts);

    let extra = allocated - totalPts;
    for(const a of attrs){
      if(extra <= 0) break;
      const canReduce = Math.min(a.pts, extra);
      if(canReduce > 0){
        alloc[a.attrId] = a.pts - canReduce;
        extra -= canReduce;
        a.pts = alloc[a.attrId];
      }
    }
  }

  function adjustPoints(empId, attrId, delta){
    const rev = getReview(empId);
    const totalPts = Number(rev.totalPoints)||0;
    const maxPerSkill = state.constraints.maxPointsPerSkill;
    const maxStrengths = state.constraints.maxStrengthsNonZero;

    const alloc = rev.allocations;
    const cur = Number(alloc[attrId]||0);
    let next = cur + delta;

    // clamp to [0,maxPerSkill]
    next = clampInt(next, 0, maxPerSkill);

    // enforce max strengths when turning on a new skill
    if(delta > 0 && cur === 0 && next > 0 && nonzeroCount(alloc) >= maxStrengths){
      showToast(`Max ${maxStrengths} strengths. Reduce another to 0 first.`);
      return;
    }

    // enforce max 2 fives when trying to reach 5
    if(delta > 0 && cur === 4 && next === 5 && countEqual(alloc, 5) >= state.constraints.maxFiveCount){
      showToast(`Max ${state.constraints.maxFiveCount} skills can be a 5.`);
      return;
    }

    // If increasing and budget is full, steal from another skill (largest first).
    const allocated = totalAllocated(alloc);
    if(delta > 0 && allocated >= totalPts){
      const others = Object.entries(alloc)
        .map(([k,v]) => ({k, v:Number(v)||0}))
        .filter(x => x.k !== attrId && x.v > 0)
        .sort((a,b)=> b.v - a.v);

      if(!others.length){
        showToast('No points available to reassign (reduce another skill first).');
        return;
      }
      // remove one from the largest other (if it becomes 0, it frees a strength slot)
      alloc[others[0].k] = others[0].v - 1;
    }

    alloc[attrId] = next;

    // hard clamps
    clampAllocationToConstraints(rev);

    saveState();
    render();
  }

  function autoFillRemaining(rev){
    // Distribute remaining points into existing non-zero skills first, then into new skills (up to maxStrengths),
    // preferring currently highest skills, without violating cap 5 or max 2 fives.
    const maxPerSkill = state.constraints.maxPointsPerSkill;
    const maxStrengths = state.constraints.maxStrengthsNonZero;

    const alloc = rev.allocations;
    const totalPts = Number(rev.totalPoints)||0;

    let remaining = totalPts - totalAllocated(alloc);
    if(remaining <= 0) return;

    // Candidate list: first non-zero skills, then zero skills.
    const ranked = Object.entries(alloc)
      .map(([k,v]) => ({k, v:Number(v)||0}))
      .sort((a,b)=> b.v - a.v);

    // Try to fill up existing strengths
    for(const item of ranked){
      if(remaining <= 0) break;
      if(item.v <= 0) continue;

      while(remaining > 0 && alloc[item.k] < maxPerSkill){
        // enforce max 2 fives
        if(alloc[item.k] === 4 && countEqual(alloc, 5) >= state.constraints.maxFiveCount) break;
        alloc[item.k] += 1;
        remaining -= 1;
      }
    }

    // Then add new strengths if allowed
    for(const item of ranked){
      if(remaining <= 0) break;
      if(alloc[item.k] > 0) continue;
      if(nonzeroCount(alloc) >= maxStrengths) break;

      // add at least 1 point
      alloc[item.k] = 1;
      remaining -= 1;

      // then optionally top it up to 3 before moving on (keeps allocations from being too thin)
      while(remaining > 0 && alloc[item.k] < Math.min(3, maxPerSkill)){
        alloc[item.k] += 1;
        remaining -= 1;
      }
    }
  }

  // ---------- Evidence + Growth focus ----------
  function addEvidence(empId, attrId){
    const rev = getReview(empId);
    const id = 'ev_' + Math.random().toString(36).slice(2,9);
    rev.evidence = rev.evidence || [];
    rev.evidence.unshift({
      id,
      attributeId: attrId,
      title: '',
      situation: '',
      actions: '',
      impact: '',
      links: '',
      createdAt: new Date().toISOString()
    });
  }

  function updateEvidenceField(empId, evidId, field, value){
    const rev = getReview(empId);
    const ev = (rev.evidence||[]).find(e => e.id === evidId);
    if(!ev) return;
    ev[field] = value;
    saveState();
  }

  function toggleGrowthFocus(empId, attrId){
    const rev = getReview(empId);
    rev.growthFocus = rev.growthFocus || [];
    const idx = rev.growthFocus.findIndex(g => g.attributeId === attrId);
    if(idx >= 0){
      rev.growthFocus.splice(idx, 1);
      return;
    }
    if(rev.growthFocus.length >= state.constraints.growthFocusMax){
      showToast(`Limit growth focus to ${state.constraints.growthFocusMax} items.`);
      return;
    }
    rev.growthFocus.push({ attributeId: attrId, label: attrName(attrId), notes: '' });
  }

  // ---------- Employee view ----------
  function viewEmployee(empId){
    const emp = getEmployee(empId);
    if(!emp) return notFound();

    const rev = getReview(empId);
    const rating = getRatingLevel(rev.ratingLevelId);
    const totalPts = rev.totalPoints;
    const alloc = rev.allocations || {};

    const bars = state.attributes.map(a => {
      const pts = Number(alloc[a.id]||0);
      const pct = totalPts ? Math.round(pts/totalPts*100) : 0;
      return `
        <div class="bar">
          <div class="bar__label">${escapeHtml(a.name)}</div>
          <div class="bar__track"><div class="bar__fill" style="width:${pct}%"></div></div>
          <div class="bar__val">${pts}</div>
        </div>
      `;
    }).join('');

    const top = topAttributesByPoints(alloc).map(attrName).join(', ') || '—';
    const gf = (rev.growthFocus||[]).map(g => `<li><b>${escapeHtml(g.label || attrName(g.attributeId))}</b>${g.notes ? ` — <span class="muted small">${escapeHtml(g.notes)}</span>` : ''}</li>`).join('');

    const evidence = (rev.evidence||[]).map(ev => `
      <div class="card card--flat">
        <div style="font-weight:900">${escapeHtml(attrName(ev.attributeId))}: ${escapeHtml(ev.title||'Evidence')}</div>
        <div class="muted small" style="margin-top:8px"><b>Impact:</b> ${escapeHtml(ev.impact||'')}</div>
        ${ev.links ? `<div class="muted small" style="margin-top:6px"><b>Link:</b> ${escapeHtml(ev.links)}</div>` : ''}
      </div>
    `).join('');

    const right = `<div class="hstack">${statusBadge(rev.status)}</div>`;

    return `
      ${pageHeader(`Employee View — ${emp.name}`, 'This is what an employee would see after release. Points show where impact was most visible this cycle.', right)}
      <div class="grid2">
        <div class="card">
          <div style="font-weight:900">Overall rating</div>
          <div style="margin-top:8px; font-weight:900">${escapeHtml(rating ? rating.label : '—')}</div>
          <div class="muted small" style="margin-top:6px">${escapeHtml(rating ? rating.desc : '')}</div>

          <hr class="hr"/>
          <div style="font-weight:900">Top strengths</div>
          <div style="margin-top:8px">${escapeHtml(top)}</div>

          <hr class="hr"/>
          <div style="font-weight:900">Growth focus</div>
          ${gf ? `<ul style="margin:8px 0 0 18px">${gf}</ul>` : `<div class="muted small" style="margin-top:8px">—</div>`}
          ${rev.supportNeeded ? `<div class="muted small" style="margin-top:10px"><b>Support needed:</b> ${escapeHtml(rev.supportNeeded)}</div>` : ''}
        </div>

        <div class="card">
          <div style="font-weight:900">Strength profile</div>
          <div class="muted small" style="margin-top:6px">“Where impact was most visible this cycle.”</div>
          <div class="barchart">${bars}</div>
        </div>
      </div>

      <div class="card">
        <div style="font-weight:900">Evidence</div>
        <div class="vstack" style="margin-top:10px">
          ${evidence || `<div class="muted small">No evidence available yet.</div>`}
        </div>
      </div>

      <div class="hstack" style="justify-content:flex-end">
        <a class="btn" href="#/my-team">Back to My Team</a>
      </div>
    `;
  }

  function wireEmployee(){ /* no-op */ }

  // ---------- Calibration ----------
  function viewCalibration(){
    const rows = state.users.employees.map(emp => {
      const rev = getReview(emp.id);
      const rating = getRatingLevel(rev.ratingLevelId);
      const alloc = rev.allocations || {};
      const top2 = topAttributesByPoints(alloc).slice(0,2).map(attrName).join(', ') || '—';

      const missingEvidenceFlag = (() => {
        const req = topAttributesByPoints(alloc);
        if(!req.length) return '';
        const byAttr = {};
        (rev.evidence||[]).forEach(ev => byAttr[ev.attributeId] = (byAttr[ev.attributeId]||0)+1);
        return req.some(a => (byAttr[a]||0) < state.constraints.evidenceMinPerAttr) ? 'Missing evidence' : '';
      })();

      const issues = validateReview(rev);
      const incomplete = issues.length ? 'Incomplete requirements' : '';

      const flags = [missingEvidenceFlag, incomplete].filter(Boolean).map(f => `<span class="badge badge--warn">${escapeHtml(f)}</span>`).join(' ');

      return `
        <tr>
          <td>
            <div style="font-weight:900">${escapeHtml(emp.name)}</div>
            <div class="muted small">${escapeHtml(emp.team)} • ${escapeHtml(emp.title)}</div>
          </td>
          <td>${statusBadge(rev.status)}</td>
          <td>${escapeHtml(rating ? rating.label : '—')}</td>
          <td class="muted small">${escapeHtml(top2)}</td>
          <td>${flags || '<span class="muted small">—</span>'}</td>
          <td style="text-align:right">
            <button class="btn btn--primary btnRequestChange" type="button" data-emp="${emp.id}">Request change</button>
          </td>
        </tr>
      `;
    }).join('');

    return `
      ${pageHeader('Calibration', 'Lightweight calibration view. Calibration can request changes (it does not edit the manager review directly).')}
      <div class="card">
        <table class="table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Status</th>
              <th>Rating</th>
              <th>Top strengths</th>
              <th>Flags</th>
              <th></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  function wireCalibration(){
    $$('.btnRequestChange').forEach(btn => {
      btn.addEventListener('click', () => {
        const empId = btn.getAttribute('data-emp');
        const emp = getEmployee(empId);
        const rev = getReview(empId);
        const current = getRatingLevel(rev.ratingLevelId);

        const options = state.ratingLevels
          .sort((a,b)=>a.order-b.order)
          .map(r => `<option value="${r.id}" ${rev.ratingLevelId===r.id?'selected':''}>${escapeHtml(r.label)} (${r.points})</option>`)
          .join('');

        const body = `
          <div class="vstack">
            <div class="help">
              Request a change for <b>${escapeHtml(emp.name)}</b>. This creates a calibration request and sets the review to <b>Revision required</b>.
            </div>
            <div>
              <label class="muted small">Proposed rating</label>
              <select id="calProposed">${options}</select>
            </div>
            <div>
              <label class="muted small">Rationale</label>
              <textarea id="calRationale" placeholder="Explain why you’re requesting a change (short, specific)."></textarea>
            </div>
            <div class="muted small">Current: ${escapeHtml(current ? current.label : '—')}</div>
          </div>
        `;

        const footer = `
          <button class="btn" id="calCancel" type="button">Cancel</button>
          <button class="btn btn--primary" id="calSubmit" type="button">Submit request</button>
        `;

        openModal({ title: 'Calibration request', bodyHtml: body, footerHtml: footer });

        $('#calCancel').addEventListener('click', closeModal);
        $('#calSubmit').addEventListener('click', () => {
          const proposedId = $('#calProposed').value;
          const rationale = $('#calRationale').value.trim();
          if(!rationale){
            showToast('Please add a rationale.');
            return;
          }

          rev.calibration = rev.calibration || { requests: [] };
          rev.calibration.requests.unshift({
            id: 'cr_' + Math.random().toString(36).slice(2,9),
            createdAt: new Date().toISOString(),
            proposedRatingLevelId: proposedId,
            rationale
          });

          rev.status = 'REVISION_REQUIRED';
          saveState();
          closeModal();
          render();
          showToast('Calibration request submitted.');
        });
      });
    });
  }

  // ---------- Insights (Executive dashboard) ----------
  function viewInsights(){
    const teams = Array.from(new Set(state.users.employees.map(e => e.team))).sort();
    const teamOptions = ['All teams', ...teams].map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');

    const groupOptions = `
      <option value="ALL">All employees</option>
      <option value="EXCEEDS_PLUS">Exceeds+ only</option>
      <option value="MEETS_PLUS">Meets+ only</option>
      <option value="SUBMITTED">Submitted reviews</option>
    `;

    return `
      ${pageHeader('Org Insights', 'Executive view of strength capital, coverage, and gaps. Uses the point allocations (small scale, max 5 strengths per person) to surface capability clusters and missing coverage.')}
      <div class="card">
        <div class="hstack" style="justify-content:space-between">
          <div class="hstack">
            <div style="min-width:220px">
              <label class="muted small">Population</label>
              <select id="insGroup">${groupOptions}</select>
            </div>
            <div style="min-width:220px">
              <label class="muted small">Team</label>
              <select id="insTeam">${teamOptions}</select>
            </div>
          </div>
          <div class="muted small">Tip: click an attribute row to drill into employee detail.</div>
        </div>
      </div>

      <div id="insDashboard"></div>
    `;
  }

  function wireInsights(){
    const groupSel = $('#insGroup');
    const teamSel = $('#insTeam');

    function rerender(){
      const group = groupSel.value;
      const team = teamSel.value;
      $('#insDashboard').innerHTML = insightsDashboardHtml({ group, team });
      wireInsightsDrill();
    }

    groupSel.addEventListener('change', rerender);
    teamSel.addEventListener('change', rerender);

    rerender();
  }

  function filterEmployees({ group, team }){
    let emps = state.users.employees.slice();

    if(team && team !== 'All teams'){
      emps = emps.filter(e => e.team === team);
    }

    if(group === 'SUBMITTED'){
      emps = emps.filter(e => getReview(e.id).status === 'SUBMITTED');
    }else if(group === 'EXCEEDS_PLUS'){
      emps = emps.filter(e => ratingOrder(getReview(e.id).ratingLevelId) >= 4);
    }else if(group === 'MEETS_PLUS'){
      emps = emps.filter(e => ratingOrder(getReview(e.id).ratingLevelId) >= 3);
    }

    return emps;
  }

  function insightsDashboardHtml({ group, team }){
    const emps = filterEmployees({ group, team });
    const n = emps.length || 1;

    const totals = Object.fromEntries(state.attributes.map(a => [a.id, 0]));
    const coverage = Object.fromEntries(state.attributes.map(a => [a.id, 0]));
    const elite = Object.fromEntries(state.attributes.map(a => [a.id, 0]));
    let totalCapital = 0;
    let submittedCount = 0;
    let completeAllocCount = 0;

    emps.forEach(e => {
      const rev = getReview(e.id);
      if(rev.status === 'SUBMITTED') submittedCount += 1;

      const alloc = rev.allocations || {};
      const allocated = totalAllocated(alloc);
      if(allocated === rev.totalPoints) completeAllocCount += 1;

      totalCapital += rev.totalPoints;

      state.attributes.forEach(a => {
        const v = Number(alloc[a.id]||0);
        totals[a.id] += v;
        if(v > 0) coverage[a.id] += 1;
        if(v === 5) elite[a.id] += 1;
      });
    });

    const share = Object.fromEntries(state.attributes.map(a => [a.id, totalCapital ? totals[a.id] / totalCapital : 0]));
    const baseline = 1 / state.attributes.length; // 12.5%
    const hhi = Object.values(share).reduce((s,x)=>s + x*x, 0); // concentration index 0..1

    const completionRate = Math.round((completeAllocCount / n) * 100);
    const submittedRate = Math.round((submittedCount / n) * 100);

    // Gap & cluster detection (simple thresholds)
    const GAP_T = 0.035;     // 3.5%
    const CLUSTER_T = 0.045; // 4.5%

    const sortedByShare = state.attributes
      .map(a => ({ id: a.id, name: a.name, share: share[a.id], delta: share[a.id] - baseline }))
      .sort((a,b)=> a.share - b.share);

    const gaps = sortedByShare.filter(x => x.delta < -GAP_T).slice(0,3);
    const clusters = sortedByShare.slice().sort((a,b)=> b.share - a.share).filter(x => x.delta > CLUSTER_T).slice(0,3);

    const topGap = gaps[0]?.name || '—';
    const topCluster = clusters[0]?.name || '—';

    const kpis = `
      <div class="kpis">
        <div class="kpi">
          <div class="kpi__label">People in view</div>
          <div class="kpi__value">${emps.length}</div>
          <div class="kpi__sub">Filters applied to the current dashboard view.</div>
        </div>
        <div class="kpi">
          <div class="kpi__label">Strength capital</div>
          <div class="kpi__value">${totalCapital}</div>
          <div class="kpi__sub">Sum of point budgets across this population.</div>
        </div>
        <div class="kpi">
          <div class="kpi__label">Allocation complete</div>
          <div class="kpi__value">${completionRate}%</div>
          <div class="kpi__sub">Share of reviews where allocated points match budget.</div>
        </div>
        <div class="kpi">
          <div class="kpi__label">Concentration index</div>
          <div class="kpi__value">${hhi.toFixed(2)}</div>
          <div class="kpi__sub">Higher means strengths are clustered into fewer skills.</div>
        </div>
      </div>

      <div class="card card--flat" style="margin-top:12px">
        <div class="hstack" style="justify-content:space-between">
          <div>
            <div style="font-weight:900">Quick read</div>
            <div class="muted small" style="margin-top:6px">Relative to an even baseline of ${(baseline*100).toFixed(1)}% across skills.</div>
          </div>
          <div class="hstack">
            <span class="badge badge--warn">Top gap: ${escapeHtml(topGap)}</span>
            <span class="badge badge--ok">Top cluster: ${escapeHtml(topCluster)}</span>
          </div>
        </div>
      </div>
    `;

    const capitalBars = state.attributes.map(a => {
      const pct = Math.round((share[a.id] || 0) * 100);
      const val = totals[a.id];
      return `
        <div class="bar attrRow" data-attr="${a.id}" style="cursor:pointer">
          <div class="bar__label">${escapeHtml(a.name)}</div>
          <div class="bar__track"><div class="bar__fill" style="width:${pct}%"></div></div>
          <div class="bar__val">${val}</div>
        </div>
      `;
    }).join('');

    const coverageBars = state.attributes.map(a => {
      const cov = coverage[a.id] / n;
      const pct = Math.round(cov * 100);
      const label = `${pct}%`;
      return `
        <div class="bar attrRow" data-attr="${a.id}" style="cursor:pointer">
          <div class="bar__label">${escapeHtml(a.name)}</div>
          <div class="bar__track"><div class="bar__fill" style="width:${pct}%"></div></div>
          <div class="bar__val">${label}</div>
        </div>
      `;
    }).join('');

    const eliteBars = state.attributes.map(a => {
      const pct = Math.round((elite[a.id] / n) * 100);
      return `
        <div class="bar attrRow" data-attr="${a.id}" style="cursor:pointer">
          <div class="bar__label">${escapeHtml(a.name)}</div>
          <div class="bar__track"><div class="bar__fill" style="width:${pct}%"></div></div>
          <div class="bar__val">${pct}%</div>
        </div>
      `;
    }).join('');

    const gapRows = sortedByShare.map(x => {
      const pct = Math.round(x.share*100);
      const d = x.delta;
      const sign = d > 0 ? '+' : '';
      let badge = '';
      if(d < -GAP_T) badge = '<span class="badge badge--warn">Gap</span>';
      else if(d > CLUSTER_T) badge = '<span class="badge badge--ok">Cluster</span>';
      return `
        <tr class="attrRow" data-attr="${x.id}" style="cursor:pointer">
          <td style="font-weight:900">${escapeHtml(x.name)}</td>
          <td style="font-family:var(--mono)">${pct}%</td>
          <td style="font-family:var(--mono)">${sign}${(d*100).toFixed(1)}%</td>
          <td style="text-align:right">${badge || '<span class="muted small">—</span>'}</td>
        </tr>
      `;
    }).join('');

    const byTeam = computeTeamHeatmap({ group });

    return `
      ${kpis}

      <div class="grid2" style="margin-top:14px">
        <div class="card">
          <div style="font-weight:900">Strength capital by skill</div>
          <div class="muted small" style="margin-top:6px">Total points allocated to each skill (higher performers contribute more capital via larger budgets).</div>
          <div class="barchart">${capitalBars}</div>
        </div>

        <div class="card">
          <div style="font-weight:900">Coverage (who selected the skill)</div>
          <div class="muted small" style="margin-top:6px">% of people who allocated >0 to the skill (max 5 strengths per person).</div>
          <div class="barchart">${coverageBars}</div>

          <div class="hr"></div>
          <div style="font-weight:900">Elite density (5s)</div>
          <div class="muted small" style="margin-top:6px">% of people who assigned a 5 to the skill (max 2 skills may be 5).</div>
          <div class="barchart">${eliteBars}</div>
        </div>
      </div>

      <div class="card" style="margin-top:14px">
        <div class="hstack" style="justify-content:space-between">
          <div>
            <div style="font-weight:900">Skill gaps & clusters</div>
            <div class="muted small" style="margin-top:6px">Compare each skill’s capital share to the even baseline of ${(baseline*100).toFixed(1)}%.</div>
          </div>
          <div class="muted small">Click a row to drill down.</div>
        </div>

        <table class="table" style="margin-top:12px">
          <thead><tr><th>Skill</th><th>Capital share</th><th>Δ vs baseline</th><th></th></tr></thead>
          <tbody>${gapRows}</tbody>
        </table>
      </div>

      ${byTeam.html}
    `;
  }

  function computeTeamHeatmap({ group }){
    // Uses all teams; uses same group filter but ignores team filter to compare across teams.
    const teams = Array.from(new Set(state.users.employees.map(e => e.team))).sort();
    const attrs = state.attributes.map(a => a.id);

    // Gather totals by team
    const teamTotals = Object.fromEntries(teams.map(t => [t, Object.fromEntries(attrs.map(a => [a, 0]))]));
    const teamCapital = Object.fromEntries(teams.map(t => [t, 0]));
    const teamCounts = Object.fromEntries(teams.map(t => [t, 0]));

    const emps = filterEmployees({ group, team: 'All teams' });
    emps.forEach(e => {
      const rev = getReview(e.id);
      const t = e.team;
      teamCounts[t] += 1;
      teamCapital[t] += rev.totalPoints;
      const alloc = rev.allocations || {};
      attrs.forEach(a => {
        teamTotals[t][a] += Number(alloc[a]||0);
      });
    });

    // Convert to shares and compute max share to scale heatmap
    const teamShares = {};
    let maxShare = 0;
    teams.forEach(t => {
      teamShares[t] = {};
      attrs.forEach(a => {
        const s = teamCapital[t] ? teamTotals[t][a] / teamCapital[t] : 0;
        teamShares[t][a] = s;
        if(s > maxShare) maxShare = s;
      });
    });
    maxShare = maxShare || 1;

    const header = `<tr><th>Team</th>${state.attributes.map(a => `<th>${escapeHtml(a.name)}</th>`).join('')}</tr>`;

    const rows = teams.map(t => {
      const cells = attrs.map(a => {
        const s = teamShares[t][a];
        const intensity = s / maxShare; // 0..1
        const bg = `rgba(37, 99, 235, ${0.08 + intensity*0.22})`;
        const pct = Math.round(s*100);
        return `<td style="background:${bg}; font-family:var(--mono)">${pct}%</td>`;
      }).join('');
      return `<tr><td style="font-weight:900">${escapeHtml(t)} <span class="muted small">(${teamCounts[t]||0})</span></td>${cells}</tr>`;
    }).join('');

    const html = `
      <div class="card" style="margin-top:14px">
        <div style="font-weight:900">Team capability heatmap</div>
        <div class="muted small" style="margin-top:6px">Shows each team’s capital share by skill (percentage of that team’s total strength capital).</div>
        <table class="table" style="margin-top:12px">${header}${rows}</table>
        <div class="muted small" style="margin-top:10px">Darker cells indicate higher concentration of strength capital.</div>
      </div>
    `;
    return { html };
  }

  function wireInsightsDrill(){
    $$('.attrRow').forEach(row => {
      row.addEventListener('click', () => {
        const attrId = row.getAttribute('data-attr');
        if(!attrId) return;
        openAttrDrill(attrId);
      });
    });
  }

  function openAttrDrill(attrId){
    const a = state.attributes.find(x => x.id === attrId);
    const { group, team } = (function(){
      const g = $('#insGroup') ? $('#insGroup').value : 'ALL';
      const t = $('#insTeam') ? $('#insTeam').value : 'All teams';
      return { group: g, team: t };
    })();

    const emps = filterEmployees({ group, team });
    const rows = emps.map(e => {
      const rev = getReview(e.id);
      const pts = Number(rev.allocations[attrId]||0);
      const share = rev.totalPoints ? Math.round((pts/rev.totalPoints)*100) : 0;
      return {
        name: e.name,
        team: e.team,
        title: e.title,
        rating: getRatingLevel(rev.ratingLevelId)?.label || '—',
        status: rev.status,
        pts,
        share
      };
    }).sort((x,y)=> y.pts - x.pts || y.share - x.share);

    const body = `
      <div class="vstack">
        <div class="help">
          <b>${escapeHtml(a ? a.name : attrId)}</b><br/>
          ${escapeHtml(a ? a.desc : '')}
        </div>
        <table class="table">
          <thead><tr><th>Employee</th><th>Team</th><th>Rating</th><th>Status</th><th>Points</th><th>Share</th></tr></thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td style="font-weight:900">${escapeHtml(r.name)}</td>
                <td class="muted small">${escapeHtml(r.team)} • ${escapeHtml(r.title)}</td>
                <td>${escapeHtml(r.rating)}</td>
                <td>${statusBadge(r.status)}</td>
                <td style="font-family:var(--mono)">${r.pts}</td>
                <td style="font-family:var(--mono)">${r.share}%</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    openModal({ title: 'Skill detail', bodyHtml: body, footerHtml: `<button class="btn btn--primary" id="mOk" type="button">Done</button>` });
    $('#mOk').addEventListener('click', closeModal);
  }

  // ---------- Admin ----------
  function viewAdmin(){
    const levelRows = state.ratingLevels
      .sort((a,b)=>a.order-b.order)
      .map(r => `
        <tr>
          <td style="font-weight:900">${escapeHtml(r.label)}</td>
          <td style="width:140px"><input class="input ratingPoints" data-rid="${r.id}" type="number" min="0" max="30" value="${r.points}"/></td>
          <td class="muted small">${escapeHtml(r.desc)}</td>
        </tr>
      `).join('');

    const c = state.constraints;

    return `
      ${pageHeader('Admin', 'Prototype settings. In a real enterprise system, these settings would be saved per cycle template and change-controlled.')}
      <div class="grid2">
        <div class="card">
          <div style="font-weight:900">Rating → point budgets</div>
          <div class="muted small" style="margin-top:6px">Small budgets keep the UX lightweight and make org-level totals readable.</div>
          <table class="table" style="margin-top:12px">
            <thead><tr><th>Rating</th><th>Points</th><th>Description</th></tr></thead>
            <tbody>${levelRows}</tbody>
          </table>
        </div>

        <div class="card">
          <div style="font-weight:900">Strength constraints</div>
          <div class="grid2" style="margin-top:12px">
            <div>
              <label class="muted small">Max strengths (non-zero)</label>
              <input class="input" id="maxStrengths" type="number" min="1" max="8" value="${c.maxStrengthsNonZero}"/>
            </div>
            <div>
              <label class="muted small">Max points per skill</label>
              <input class="input" id="maxPerSkill" type="number" min="1" max="10" value="${c.maxPointsPerSkill}"/>
            </div>
          </div>

          <div class="grid2" style="margin-top:12px">
            <div>
              <label class="muted small">Meets+ requires # of skills at 4+</label>
              <input class="input" id="meetsMin4" type="number" min="0" max="8" value="${c.meetsPlusMinFourCount}"/>
            </div>
            <div>
              <label class="muted small">Exceeds+ requires # of skills at 4+</label>
              <input class="input" id="exceedsMin4" type="number" min="0" max="8" value="${c.exceedsPlusMinFourCount}"/>
            </div>
          </div>

          <div class="grid2" style="margin-top:12px">
            <div>
              <label class="muted small">Max number of 5s</label>
              <input class="input" id="maxFives" type="number" min="0" max="8" value="${c.maxFiveCount}"/>
            </div>
            <div>
              <label class="muted small">Evidence required for top N strengths</label>
              <input class="input" id="eTopN" type="number" min="0" max="8" value="${c.evidenceRequiredTopN}"/>
            </div>
          </div>

          <div class="grid2" style="margin-top:12px">
            <div>
              <label class="muted small">Min evidence items per required skill</label>
              <input class="input" id="eMin" type="number" min="0" max="5" value="${c.evidenceMinPerAttr}"/>
            </div>
            <div>
              <label class="muted small">Growth focus max items</label>
              <input class="input" id="gfMax" type="number" min="1" max="4" value="${c.growthFocusMax}"/>
            </div>
          </div>

          <div class="hstack" style="justify-content:flex-end; margin-top:12px">
            <button class="btn btn--primary" id="saveAdmin" type="button">Save changes</button>
          </div>

          <div class="help" style="margin-top:12px">
            Recommended production defaults: max strengths 5, max per skill 5, Meets+ ≥1 at 4+, Exceeds+ ≥2 at 4+, max 2 fives.
          </div>
        </div>
      </div>
    `;
  }

  function wireAdmin(){
    $$('.ratingPoints').forEach(inp => {
      inp.addEventListener('input', () => {
        const rid = inp.dataset.rid;
        const lvl = state.ratingLevels.find(r => r.id === rid);
        if(!lvl) return;
        const v = Number(inp.value);
        if(!Number.isFinite(v)) return;
        lvl.points = Math.max(0, Math.round(v));
      });
    });

    $('#saveAdmin').addEventListener('click', () => {
      const c = state.constraints;

      c.maxStrengthsNonZero = clampInt(Number($('#maxStrengths').value), 1, 8);
      c.maxPointsPerSkill = clampInt(Number($('#maxPerSkill').value), 1, 10);
      c.meetsPlusMinFourCount = clampInt(Number($('#meetsMin4').value), 0, 8);
      c.exceedsPlusMinFourCount = clampInt(Number($('#exceedsMin4').value), 0, 8);
      c.maxFiveCount = clampInt(Number($('#maxFives').value), 0, 8);
      c.evidenceRequiredTopN = clampInt(Number($('#eTopN').value), 0, 8);
      c.evidenceMinPerAttr = clampInt(Number($('#eMin').value), 0, 5);
      c.growthFocusMax = clampInt(Number($('#gfMax').value), 1, 4);

      // Update each review budget from rating and clamp allocations
      state.users.employees.forEach(emp => {
        const rev = getReview(emp.id);
        const rating = getRatingLevel(rev.ratingLevelId);
        if(rating){
          rev.totalPoints = rating.points;
          clampAllocationToConstraints(rev);
        }
      });

      saveState();
      showToast('Admin settings saved.');
      render();
    });
  }

  // ---------- Not found ----------
  function notFound(){
    return `
      ${pageHeader('Not found', 'This route does not exist.')}
      <div class="card">
        <a class="btn btn--primary" href="#/my-team">Go to My Team</a>
      </div>
    `;
  }

  // ---------- Utils ----------
  function clamp(n, min, max){ return Math.max(min, Math.min(max, Number(n)||0)); }
  function clampInt(n, min, max){ return Math.max(min, Math.min(max, Math.round(Number(n)||0))); }

  // ---------- Global buttons ----------
  bind('#btnReset','click', () => {
    openModal({
      title: 'Reset demo data',
      bodyHtml: `<div class="help">This resets the prototype to the original demo state and clears local changes.</div>`,
      footerHtml: `<button class="btn" id="rCancel" type="button">Cancel</button><button class="btn btn--danger" id="rOk" type="button">Reset</button>`
    });
    $('#rCancel').addEventListener('click', closeModal);
    $('#rOk').addEventListener('click', () => {
      state = seedState();
      saveState();
      closeModal();
      render();
      showToast('Demo reset.');
    });
  });

  bind('#btnExport','click', exportCsv);

  // ---------- Router ----------
  window.addEventListener('hashchange', () => { try{ render(); } catch(err){ showFatal(err); } });

  // Initial render
  try{ render(); window.__APP_BOOT_OK__ = true; document.documentElement.dataset.appReady = '1'; } catch(err){ showFatal(err); }

})();