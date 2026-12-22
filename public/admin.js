// Leadership dashboard for The Granite Standard.
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const root = $('#admin');
let token = sessionStorage.getItem('gs_admin');
let alertCount = 0;
let me = null; // { role, who, name, perms }
const can = (p) => !!me?.perms?.includes(p);
const ROLE_LABEL = { owner: 'Owner', manager: 'Manager', viewer: 'Viewer' };

const fmtDur = (ms) => {
  const s = Math.round((ms || 0) / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}h ${m}m` : m ? `${m}m ${x}s` : `${x}s`;
};
const when = (iso) => iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

async function api(path, { method = 'GET', body, raw } = {}) {
  const res = await fetch(`/api/admin${path}`, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  if (res.status === 401 && path !== '/login') { token = null; me = null; sessionStorage.removeItem('gs_admin'); route(); throw new Error('Session expired'); }
  if (raw) { if (!res.ok) throw new Error('Request failed'); return res; }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
async function download(path, fallbackName) {
  const res = await api(path, { raw: true });
  const blob = await res.blob();
  const name = (res.headers.get('content-disposition') || '').match(/filename="(.+?)"/)?.[1] || fallbackName;
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click(); URL.revokeObjectURL(a.href);
}
function toast(msg) {
  const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: msg });
  document.body.appendChild(t); setTimeout(() => t.remove(), 3000);
}

function frame(tab, inner) {
  root.innerHTML = `
  <header class="admin-top">
    <a class="brand" href="#agents"><span class="brand-name">GRANITE FINANCIAL<small>LEADERSHIP DASHBOARD</small></span></a>
    <nav class="atabs">
      ${[['agents', 'Agents'], ['alerts', 'Delivery alerts'], ['audit', 'Audit trail'], ...(can('manage') ? [['content', 'Course CMS'], ['settings', 'Settings']] : [['password', 'My password']])]
        .map(([k, l]) => `<a href="#${k}" class="${tab === k ? 'on' : ''}">${l}${k === 'alerts' && alertCount ? `<span class="count">${alertCount}</span>` : ''}</a>`).join('')}
    </nav>
    <div class="right"><span class="role-chip" title="${esc(me?.who || '')}">${me?.role === 'owner' ? 'Owner' : `${esc(me?.name || '')} · ${esc(ROLE_LABEL[me?.role] || '')}`}</span><a href="/" target="_blank">View academy</a><button id="out">Sign out</button></div>
  </header>
  <div class="wrap">${inner}</div>`;
  $('#out').onclick = async () => { try { await api('/logout', { method: 'POST' }); } catch {} token = null; me = null; sessionStorage.removeItem('gs_admin'); route(); };
}

function renderLogin() {
  root.innerHTML = `<div class="login"><form class="modal" style="box-shadow:var(--shadow);border:1px solid var(--line)" id="lf">
    <h2>Leadership dashboard</h2><p class="sub">Leadership access only. Agent records, signatures, and the answer key live here.</p>
    <label class="field"><span>Email <span class="mini">(staff accounts — the owner leaves this blank)</span></span><input class="input" type="email" name="email" autocomplete="username"></label>
    <label class="field"><span>Password</span><input class="input" type="password" name="password" autocomplete="current-password" autofocus></label>
    <div class="form-error" hidden></div>
    <button class="btn btn-dark btn-block">Sign in</button></form></div>`;
  $('#lf').onsubmit = async (e) => {
    e.preventDefault();
    const eb = $('.form-error');
    try {
      const r = await api('/login', { method: 'POST', body: { email: e.target.email.value.trim(), password: e.target.password.value } });
      token = r.token; sessionStorage.setItem('gs_admin', token); route();
    } catch (er) { eb.textContent = er.message; eb.hidden = false; }
  };
}

function statusBadge(a) {
  if (a.deliveryStatus === 'sent') return '<span class="badge ok">Complete · report sent</span>';
  if (a.deliveryStatus === 'failed') return '<span class="badge bad">Report failed</span>';
  if (a.awaitingConfirmation) return '<span class="badge warn">Passed · upline confirming</span>';
  if (a.passedAt) return '<span class="badge warn">Passed · awaiting upline</span>';
  if (a.finalAcks) return '<span class="badge">Taking exam</span>';
  if (a.lessonsDone === 10) return '<span class="badge">Final acks</span>';
  return `<span class="badge">Lesson ${Math.min(a.lessonsDone + 1, 10)} of 10</span>`;
}

async function renderAgents() {
  frame('agents', '<p class="mini">Loading…</p>');
  const { agents } = await api('/agents');
  const k = {
    total: agents.length, inCourse: agents.filter((a) => !a.passedAt).length, passed: agents.filter((a) => a.passedAt).length,
    complete: agents.filter((a) => a.deliveryStatus === 'sent').length, review: agents.filter((a) => a.flags).length
  };
  const rows = (list) => list.map((a) => `<tr class="click" data-id="${esc(a.id)}">
      <td><strong>${esc(a.name)}</strong><div class="mini">${esc(a.email)} · ${esc(a.id)}</div></td>
      <td>${esc(a.dateJoined)}</td>
      <td>${statusBadge(a)}</td>
      <td>${a.lessonsDone}/10${a.finalAcks ? ' + 2' : ''}</td>
      <td>${a.attempts ? `${a.attempts} · best ${a.bestScore}/25` : '—'}</td>
      <td>${fmtDur(a.activeMs)} <span class="mini">/ ${fmtDur(a.elapsedMs)}</span></td>
      <td>${a.flags ? `<span class="badge warn">${a.flags} to review</span>` : '<span class="mini">—</span>'}</td>
    </tr>`).join('') || '<tr><td colspan="7" class="mini" style="padding:24px">No agents have registered yet.</td></tr>';
  frame('agents', `
    <div class="kpis">
      <div class="kpi"><b>${k.total}</b><span>Registered agents</span></div>
      <div class="kpi"><b>${k.inCourse}</b><span>In progress</span></div>
      <div class="kpi"><b>${k.passed}</b><span>Passed 25/25</span></div>
      <div class="kpi"><b>${k.complete}</b><span>Onboarding complete</span></div>
      <div class="kpi"><b>${k.review}</b><span>Engagement review suggested</span></div>
    </div>
    <div class="toolbar"><h2>Agents</h2><input class="input" id="q" placeholder="Search name, email, or ID" aria-label="Search agents">
      ${can('export') ? '<button class="btn btn-ghost" id="csv">Export CSV</button><button class="btn btn-ghost" id="jsn">Export JSON</button>' : ''}</div>
    <div class="tbl-wrap"><table class="data"><thead><tr><th>Agent</th><th>Joined</th><th>Status</th><th>Signatures</th><th>Exam</th><th>Active / elapsed</th><th>Review</th></tr></thead><tbody id="tb">${rows(agents)}</tbody></table></div>
    <p class="mini" style="margin-top:10px">Timing figures are review indicators only — never proof of misconduct. Thresholds are configurable under Settings.</p>`);
  $('#q').oninput = (e) => { const v = e.target.value.toLowerCase(); $('#tb').innerHTML = rows(agents.filter((a) => `${a.name} ${a.email} ${a.id}`.toLowerCase().includes(v))); };
  if (can('export')) {
    $('#csv').onclick = () => download('/export.csv', 'granite-standard.csv');
    $('#jsn').onclick = () => download('/export.json', 'granite-standard.json');
  }
  $('#tb').onclick = (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) location.hash = `agent=${tr.dataset.id}`; };
}

async function renderAgent(id) {
  frame('agents', '<p class="mini">Loading…</p>');
  const { agent: a, summary: s, flags, totals: t, lessonTitles } = await api(`/agents/${id}`);
  const lesson = (n) => a.lessons?.[n] || {};
  const deliveries = a.upline?.deliveries || [];
  const checks = a.upline?.verifications || [];
  const reportSent = deliveries.some((d) => d.status === 'sent');
  const unverified = a.upline && a.passedAt && !a.upline.verified && !reportSent;
  frame('agents', `
    <a class="back" href="#agents">← All agents</a>
    <div class="toolbar"><h2>${esc(a.name)}</h2>${statusBadge(s)}
      <button class="btn btn-ghost" id="report">View report</button>
      ${can('act') ? '<button class="btn btn-ghost" id="code">Reset password</button>' : ''}
      ${can('manage') ? '<button class="btn btn-ghost" id="del" style="color:var(--red);border-color:#e7b9bd">Delete agent</button>' : ''}
      ${can('act') && unverified ? '<button class="btn btn-ghost" id="approve">Approve upline &amp; send</button>' : ''}
      ${can('act') && a.upline && a.passedAt ? `<button class="btn btn-dark" id="resend" style="padding:10px 16px">${unverified && s.awaitingConfirmation ? 'Resend confirmation email' : 'Resend upline report'}</button>` : ''}</div>
    <div class="two">
      <div class="card"><h3>Agent</h3><dl class="receipt">
        <dt>Agent ID</dt><dd>${esc(a.id)}</dd><dt>Email</dt><dd>${esc(a.email)}</dd><dt>Phone</dt><dd>${esc(a.phone)}</dd>
        <dt>Date joined</dt><dd>${esc(a.dateJoined)}</dd><dt>Registered</dt><dd>${when(a.createdAt)}</dd><dt>Course version</dt><dd>${esc(a.courseVersion)}</dd></dl></div>
      <div class="card"><h3>Time & engagement</h3><dl class="receipt">
        <dt>Total active</dt><dd>${fmtDur(t.active)}</dd><dt>Total elapsed</dt><dd>${fmtDur(t.elapsed)}</dd>
        <dt>Tab hidden</dt><dd>${fmtDur(t.hidden)}</dd><dt>Idle on page</dt><dd>${fmtDur(t.idle)}</dd></dl>
        ${flags.length ? `<p style="margin-top:10px"><strong>Review suggested</strong></p><ul class="flagl">${flags.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : '<p style="margin-top:10px">No review indicators.</p>'}</div>
    </div>
    <h3 style="margin:20px 0 10px">Lessons & signatures</h3>
    <div class="tbl-wrap"><table class="data"><thead><tr><th>Lesson</th><th>Active</th><th>Elapsed</th><th>Hidden / idle</th><th>Quick advances</th><th>Check</th><th>Initials</th><th>Signature</th><th>Signed (UTC)</th></tr></thead><tbody>
      ${lessonTitles.map((lt) => { const l = lesson(lt.id); return `<tr><td>${lt.id}. ${esc(lt.title)}</td><td>${fmtDur(l.activeMs)}</td><td>${fmtDur(l.elapsedMs)}</td><td>${fmtDur(l.hiddenMs)} / ${fmtDur(l.idleMs)}</td><td>${l.rapidContinues || 0}</td>
        <td>${l.checkPassedAt ? `✓ <span class="mini">${l.checkAttempts} try</span>` : '—'}</td><td>${esc(l.ack?.initials || '—')}</td><td class="sigv" style="font-family:Caveat,cursive;font-size:18px">${esc(l.ack?.signature || '')}</td><td class="mini">${esc(l.ack?.at || '—')}</td></tr>`; }).join('')}
      <tr><td>Operating Standard</td><td colspan="5" class="mini">Full name: ${esc(a.finalAcks?.operating?.fullName || '—')}</td><td>—</td><td style="font-family:Caveat,cursive;font-size:18px">${esc(a.finalAcks?.operating?.signature || '')}</td><td class="mini">${esc(a.finalAcks?.operating?.at || '—')}</td></tr>
      <tr><td>Discord Standard</td><td colspan="5"></td><td>${esc(a.finalAcks?.discord?.initials || '—')}</td><td style="font-family:Caveat,cursive;font-size:18px">${esc(a.finalAcks?.discord?.signature || '')}</td><td class="mini">${esc(a.finalAcks?.discord?.at || '—')}</td></tr>
    </tbody></table></div>
    <div class="two" style="margin-top:18px">
      <div><h3 style="margin:0 0 10px">Exam attempts</h3><div class="tbl-wrap"><table class="data"><thead><tr><th>#</th><th>When</th><th>Score</th><th>Missed</th></tr></thead><tbody>
        ${(a.attempts || []).map((x, i) => `<tr><td>${i + 1}</td><td>${when(x.at)}</td><td>${x.score}/${x.total} ${x.score === x.total ? '<span class="badge ok">Pass</span>' : ''}</td><td class="mini">${x.answers.filter((r) => !r.correct).map((r) => r.id).join(', ') || '—'}</td></tr>`).join('') || '<tr><td colspan="4" class="mini">No attempts yet.</td></tr>'}
      </tbody></table></div></div>
      <div><h3 style="margin:0 0 10px">Upline report delivery</h3><div class="tbl-wrap"><table class="data"><thead><tr><th>When</th><th>To</th><th>Status</th></tr></thead><tbody>
        ${checks.map((v) => `<tr><td>${when(v.at)}<div class="mini">by ${esc(v.by)}</div></td><td>${esc(v.to)}<div class="mini">confirmation link</div></td><td>${v.status === 'sent' ? '<span class="badge">Link sent</span>' : `<span class="badge bad">Failed</span><div class="mini">${esc(v.error)}</div>`}</td></tr>`).join('')}
        ${a.upline?.verifiedAt ? `<tr><td>${when(a.upline.verifiedAt)}</td><td>${esc(a.upline.email)}</td><td><span class="badge ok">${a.upline.verifiedBy === 'email' ? 'Upline confirmed' : `Approved by ${esc(String(a.upline.verifiedBy || '').replace(/^admin:/, ''))}`}</span></td></tr>` : ''}
        ${deliveries.map((d) => `<tr><td>${when(d.at)}<div class="mini">by ${esc(d.by)}</div></td><td>${esc(d.to)}${a.upline?.verified ? ' <span class="badge ok">verified</span>' : ''}${d.copyTo?.length ? `<div class="mini">copy: ${esc(d.copyTo.join(', '))}</div>` : ''}</td><td>${d.status === 'sent' ? '<span class="badge ok">Sent</span>' : `<span class="badge bad">Failed</span><div class="mini">${esc(d.error)}</div>`}</td></tr>`).join('') || '<tr><td colspan="3" class="mini">Not requested yet.</td></tr>'}
      </tbody></table></div>
      ${unverified && s.awaitingConfirmation ? `<p class="mini" style="margin-top:8px">Waiting for ${esc(a.upline.email)} to click the confirmation link. If you know this is the right upline, use <strong>Approve upline &amp; send</strong>.</p>` : ''}</div>
    </div>
    <h3 style="margin:20px 0 10px">Audit trail</h3>
    <div class="tbl-wrap"><table class="data"><thead><tr><th>When (UTC)</th><th>Actor</th><th>Action</th><th>Detail</th></tr></thead><tbody>
      ${(a.audit || []).slice().reverse().map((e) => `<tr><td class="mini">${esc(e.at)}</td><td>${esc(e.actor)}</td><td>${esc(e.action)}</td><td class="mini">${esc(JSON.stringify(e.detail || {}))}</td></tr>`).join('')}
    </tbody></table></div>`);
  $('#report').onclick = async () => {
    const html = await (await api(`/agents/${id}/report`, { raw: true })).text();
    const w = window.open('', '_blank'); w.document.write(html); w.document.close();
  };
  $('#code') && ($('#code').onclick = async () => {
    if (!confirm(`Reset the password for ${a.name}? Their current password stops working and they're signed out everywhere.\n\nTip: agents can also reset it themselves with "Forgot password?" on the sign-in screen.`)) return;
    const r = await api(`/agents/${id}/reset-password`, { method: 'POST' });
    alert(`Temporary password for ${a.name}:\n\n${r.password}\n\nSend it to them privately. They sign in with their email and this password, then must choose their own. It is shown only once.`);
  });
  $('#del') && ($('#del').onclick = async () => {
    const typed = prompt(`Permanently delete ${a.name}?\n\nThis removes their account, lesson signatures, exam attempts and report history. It can't be undone. Export a copy first if you might need it.\n\nType their full name to confirm:  ${a.name}`);
    if (typed === null) return;
    try { await api(`/agents/${id}`, { method: 'DELETE', body: { confirmName: typed.trim() } }); toast(`${a.name} deleted.`); location.hash = 'agents'; }
    catch (er) { toast(er.message); }
  });
  $('#approve') && ($('#approve').onclick = async () => {
    if (!confirm(`Approve ${a.upline.email} as ${a.name}'s upline and send the report now?`)) return;
    try { const r = await api(`/agents/${id}/approve-upline`, { method: 'POST' }); toast(r.delivery.status === 'sent' ? 'Approved and sent.' : `Approved, but sending failed: ${r.delivery.error}`); } catch (er) { toast(er.message); }
    renderAgent(id);
  });
  const rs = $('#resend');
  if (rs) rs.onclick = async () => {
    rs.disabled = true;
    try {
      const r = await api(`/agents/${id}/resend`, { method: 'POST' });
      const x = r.delivery || r.verification;
      toast(x.status === 'sent' ? (r.delivery ? 'Report sent.' : 'Confirmation email sent.') : `Failed: ${x.error}`);
    } catch (er) { toast(er.message); }
    renderAgent(id);
  };
}

async function renderAlerts() {
  const { alerts } = await api('/alerts');
  alertCount = alerts.length;
  frame('alerts', `<div class="toolbar"><h2>Delivery alerts</h2></div>
    <p class="mini" style="margin-top:-6px;margin-bottom:14px">Agents who passed but whose upline email (the report or the confirmation link) failed to send. Their passing result is preserved — resend from the agent record.</p>
    <div class="tbl-wrap"><table class="data"><thead><tr><th>Agent</th><th>Failed at</th><th>Error</th></tr></thead><tbody>
    ${alerts.map((x) => `<tr class="click" data-id="${esc(x.agentId)}"><td><strong>${esc(x.name)}</strong><div class="mini">${esc(x.agentId)}</div></td><td>${when(x.at)}</td><td class="mini">${esc(x.error)}</td></tr>`).join('') || '<tr><td colspan="3" class="mini" style="padding:24px">No failed deliveries. 🎉</td></tr>'}
    </tbody></table></div>`);
  root.querySelector('tbody').onclick = (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) location.hash = `agent=${tr.dataset.id}`; };
}

async function renderAudit() {
  const { entries } = await api('/audit');
  frame('audit', `<div class="toolbar"><h2>Audit trail</h2><span class="mini">Most recent 300 events</span></div>
    <div class="tbl-wrap"><table class="data"><thead><tr><th>When (UTC)</th><th>Actor</th><th>Agent</th><th>Action</th><th>Detail</th></tr></thead><tbody>
    ${entries.map((e) => `<tr><td class="mini">${esc(e.at)}</td><td>${esc(e.actor)}</td><td>${e.agentId ? `<a href="#agent=${esc(e.agentId)}">${esc(e.agentId)}</a>` : '—'}</td><td>${esc(e.action)}</td><td class="mini">${esc(JSON.stringify(e.detail || {}))}</td></tr>`).join('') || '<tr><td colspan="5" class="mini">No events yet.</td></tr>'}
    </tbody></table></div>`);
}

async function renderContent() {
  const { content, isDefault } = await api('/content');
  let section = 'lessons';
  const sections = { lessons: 'Lessons 1–10', finalAcks: 'Final acknowledgments', exam: 'Exam & answer key', links: 'Links' };
  const draw = () => {
    frame('content', `
      <div class="toolbar"><h2>Course CMS</h2><span class="badge">Version ${esc(content.version)}${isDefault ? ' · default' : ''}</span>
        <button class="btn btn-ghost" id="reset">Reset to default</button><button class="btn btn-dark" id="save" style="padding:10px 16px">Publish changes</button></div>
      <p class="mini" style="margin:-6px 0 14px">Publishing creates a new course version. Signatures already on file keep the version they were signed under. The answer key is visible only here — it is never sent to agents.</p>
      <div class="tabs" style="max-width:640px">${Object.entries(sections).map(([k, l]) => `<button data-s="${k}" aria-selected="${k === section}">${l}</button>`).join('')}</div>
      ${section === 'exam' ? `<div class="tbl-wrap" style="margin-bottom:14px"><table class="data"><thead><tr><th>Question</th><th>Type</th><th>Answer</th><th>Remediation lesson</th></tr></thead><tbody>
        ${content.exam.map((q) => `<tr><td>${esc(q.id)}</td><td>${esc(q.tag)}</td><td><strong>${esc(q.answer.join(' / '))}</strong></td><td>Lesson${q.lesson.length > 1 ? 's' : ''} ${esc(q.lesson.join(', '))}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <textarea class="code" id="ed" spellcheck="false" aria-label="${esc(sections[section])} JSON">${esc(JSON.stringify(content[section], null, 2))}</textarea>
      <div class="form-error" id="ce" hidden></div>
      <p class="mini">Block types: text, motto, callout (tone: red), steps, schedule, table, split, link, toolkit. Each lesson needs a knowledge check (answer = index of the correct option). Exam answers list option letters; select-all questions list every correct letter.</p>`);
    root.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => { if (stash()) { section = b.dataset.s; draw(); } });
    $('#save').onclick = async () => {
      if (!stash()) return;
      try { const r = await api('/content', { method: 'PUT', body: { content } }); content.version = r.version; toast(`Published version ${r.version}`); draw(); }
      catch (er) { $('#ce').textContent = er.message; $('#ce').hidden = false; }
    };
    $('#reset').onclick = async () => { if (confirm('Discard all CMS edits and restore the default course content?')) { await api('/content', { method: 'DELETE' }); toast('Restored defaults'); renderContent(); } };
  };
  const stash = () => {
    try { content[section] = JSON.parse($('#ed').value); return true; }
    catch (er) { $('#ce').textContent = `JSON error: ${er.message}`; $('#ce').hidden = false; return false; }
  };
  draw();
}

async function renderSettings() {
  const { settings: s, envPasscode } = await api('/settings');
  frame('settings', `
    <div class="toolbar"><h2>Settings</h2></div>
    <form id="sf">
    <div class="card"><h3>Site passcode</h3><p>Agents enter this before they can see anything, the same way leaders hand out a passcode today. Changing it signs everyone out of the passcode screen; they enter the new one once.</p>
      <input class="input" name="pass" value="${esc(s.sitePasscode || '')}" autocomplete="off" style="max-width:320px;margin-top:10px" placeholder="${envPasscode ? 'Using the SITE_PASSCODE secret' : 'No passcode — the academy is open'}"></div>
    <div class="card"><h3>Send a copy of every completion report to</h3><p>One email per line. These addresses receive every upline report as a hidden copy (BCC), e.g. the business owner.</p>
      <textarea class="code" name="copy" style="min-height:80px;margin-top:10px">${esc((s.reportCopyTo || []).join('\n'))}</textarea></div>
    <div class="two">
      <div class="card"><h3>Upline verification</h3><p>Makes sure an agent’s results only go to their real upline.</p>
        <div class="radio-list">
          ${[['email', '<strong>Confirm by email</strong> (recommended). Uplines in the directory below get the report at once. Anyone else first gets a link to confirm they are the agent’s upline; the report goes out when they click it.'],
             ['directory', '<strong>Directory only.</strong> Agents can only send results to an address in the directory below.'],
             ['none', '<strong>No check.</strong> Send to whatever address the agent types twice.']]
            .map(([v, l]) => `<label><input type="radio" name="ver" value="${v}" ${s.uplineVerification === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}
        </div>
        <h3 style="margin-top:18px">Approved upline directory</h3><p>One per line: <code>Name, email</code>. A match counts as verified.</p>
        <textarea class="code" name="dir" style="min-height:160px;margin-top:10px">${esc(s.uplineDirectory.map((u) => `${u.name}, ${u.email}`).join('\n'))}</textarea></div>
      <div class="card"><h3>Engagement review thresholds</h3><p>These only flag records for a human to review. They never block an agent or prove anything.</p>
        <label class="field" style="margin-top:12px"><span>Flag a lesson with less active time than (seconds)</span><input class="input" type="number" min="0" name="minA" value="${s.minActiveSecondsPerLesson}"></label>
        <label class="field"><span>Count a “quick advance” when Continue is pressed within (seconds)</span><input class="input" type="number" min="0" name="rapid" value="${s.rapidContinueSeconds}"></label>
        <label class="field"><span>Treat the page as idle after no input for (seconds)</span><input class="input" type="number" min="15" name="idle" value="${s.idleTimeoutSeconds}"></label></div>
    </div>
    <button class="btn btn-dark btn-block" style="max-width:280px">Save settings</button></form>
    <div class="card" style="margin-top:22px" id="staff"><h3>Staff accounts</h3>
      <p>Give managers their own login instead of sharing the owner password. <strong>Managers</strong> can view agents, resend reports, approve uplines, reset agent passwords and export. <strong>Viewers</strong> can only look at agents, alerts and the audit trail. Only the owner sees the Course CMS, the answer key, Settings and this list.</p>
      <div id="staffList" class="mini" style="margin-top:12px">Loading…</div>
      <form class="staff-add" id="addStaff">
        <label class="field"><span>Name</span><input class="input" name="name" autocomplete="off"></label>
        <label class="field"><span>Email</span><input class="input" name="email" type="email" autocomplete="off"></label>
        <label class="field"><span>Role</span><select class="input" name="role"><option value="manager">Manager</option><option value="viewer">Viewer</option></select></label>
        <button class="btn btn-dark" style="padding:12px 18px">Add</button>
      </form><div class="form-error" id="se" hidden></div></div>`);
  const showPw = (name, pw) => alert(`Temporary password for ${name}:\n\n${pw}\n\nShare it with them privately (not by group chat). They sign in with their email and this password, then change it under "My password". It is shown only once.`);
  const drawStaff = async () => {
    const { staff } = await api('/staff');
    $('#staffList').innerHTML = staff.length ? `<div class="tbl-wrap"><table class="data"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Added</th><th></th></tr></thead><tbody>
      ${staff.map((x) => `<tr data-e="${esc(x.email)}" data-n="${esc(x.name)}"><td>${esc(x.name)}${x.mustChange ? ' <span class="badge">temp password</span>' : ''}</td><td>${esc(x.email)}</td>
        <td><select class="input role" style="padding:6px 8px"><option value="manager" ${x.role === 'manager' ? 'selected' : ''}>Manager</option><option value="viewer" ${x.role === 'viewer' ? 'selected' : ''}>Viewer</option></select></td>
        <td class="mini">${when(x.createdAt)}</td><td style="white-space:nowrap"><button class="btn btn-ghost pw" style="padding:6px 10px">Reset password</button> <button class="btn btn-ghost rm" style="padding:6px 10px">Remove</button></td></tr>`).join('')}
      </tbody></table></div>` : 'No staff accounts yet. Only the owner can sign in.';
    root.querySelectorAll('#staffList tr[data-e]').forEach((tr) => {
      const e = encodeURIComponent(tr.dataset.e), n = tr.dataset.n;
      tr.querySelector('.role').onchange = async (ev) => { await api(`/staff/${e}`, { method: 'PUT', body: { role: ev.target.value } }); toast(`${n} is now a ${ev.target.value}.`); };
      tr.querySelector('.pw').onclick = async () => { if (confirm(`Reset ${n}'s password? Their current password stops working.`)) { const r = await api(`/staff/${e}/reset`, { method: 'POST' }); showPw(n, r.password); drawStaff(); } };
      tr.querySelector('.rm').onclick = async () => { if (confirm(`Remove ${n}'s access? They are signed out immediately.`)) { await api(`/staff/${e}`, { method: 'DELETE' }); toast(`${n} removed.`); drawStaff(); } };
    });
  };
  drawStaff();
  $('#addStaff').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, se = $('#se'); se.hidden = true;
    try { const r = await api('/staff', { method: 'POST', body: { name: f.name.value, email: f.email.value, role: f.role.value } }); showPw(f.name.value, r.password); f.reset(); drawStaff(); }
    catch (er) { se.textContent = er.message; se.hidden = false; }
  };
  $('#sf').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const dir = f.dir.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.lastIndexOf(','); return { name: l.slice(0, i).trim(), email: l.slice(i + 1).trim() }; });
    await api('/settings', { method: 'PUT', body: { settings: { sitePasscode: f.pass.value.trim(), reportCopyTo: f.copy.value.split(/[\n,]/).map((x) => x.trim()).filter(Boolean), uplineDirectory: dir, uplineVerification: f.ver.value, minActiveSecondsPerLesson: f.minA.value, rapidContinueSeconds: f.rapid.value, idleTimeoutSeconds: f.idle.value } } });
    toast('Settings saved'); renderSettings();
  };
}

function renderPassword() {
  frame('password', `<div class="toolbar"><h2>My password</h2></div>
    <form class="card" id="pf" style="max-width:460px">
      <p>Signed in as <strong>${esc(me.who)}</strong> (${esc(ROLE_LABEL[me.role])}).</p>
      <label class="field" style="margin-top:12px"><span>Current password</span><input class="input" type="password" name="cur" autocomplete="current-password"></label>
      <label class="field"><span>New password (at least 10 characters)</span><input class="input" type="password" name="next" autocomplete="new-password"></label>
      <div class="form-error" hidden></div>
      <button class="btn btn-dark btn-block">Change password</button></form>`);
  $('#pf').onsubmit = async (e) => {
    e.preventDefault();
    const eb = $('.form-error');
    try { await api('/password', { method: 'POST', body: { current: e.target.cur.value, next: e.target.next.value } }); e.target.reset(); toast('Password changed.'); eb.hidden = true; }
    catch (er) { eb.textContent = er.message; eb.hidden = false; }
  };
}

async function route() {
  if (!token) return renderLogin();
  if (!me) { try { me = await api('/me'); } catch { return; } }
  const h = location.hash.slice(1);
  try {
    if (!h.startsWith('alerts')) api('/alerts').then((r) => { alertCount = r.alerts.length; const t = root.querySelector('.atabs a[href="#alerts"]'); if (t && alertCount) t.innerHTML = `Delivery alerts<span class="count">${alertCount}</span>`; }).catch(() => {});
    if (h.startsWith('agent=')) return await renderAgent(h.slice(6));
    if (h === 'alerts') return await renderAlerts();
    if (h === 'audit') return await renderAudit();
    if (h === 'content' && can('manage')) return await renderContent();
    if (h === 'settings' && can('manage')) return await renderSettings();
    if (h === 'password' && me.role !== 'owner') return renderPassword();
    return await renderAgents();
  } catch (er) { if (token) frame('agents', `<div class="form-error">${esc(er.message)}</div>`); }
}
addEventListener('hashchange', route);
route();
