// The Granite Standard — agent-facing app (no build step, plain ES module).

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');

const S = {
  token: localStorage.getItem('gs_token'),
  agent: null,
  content: null,
  exam: null, // in-progress exam {questions, idx, answers}
  examResult: null
};

// ---------- API ----------
async function api(path, { method = 'GET', body, keepalive } = {}) {
  const res = await fetch(`/api${path}`, {
    method, keepalive,
    headers: { 'content-type': 'application/json', 'x-gate': localStorage.getItem('gs_gate') || '', ...(S.token ? { authorization: `Bearer ${S.token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({ error: 'Unexpected server response.' }));
  if (res.status === 403 && data.gate) { localStorage.removeItem('gs_gate'); renderGate(); throw Object.assign(new Error(data.error), { status: 403, data }); }
  if (res.status === 401 && S.token && !path.startsWith('/login')) { signOutLocal(); }
  if (!res.ok) throw Object.assign(new Error(data.error || 'Request failed'), { status: res.status, data });
  if (data.agent) S.agent = data.agent;
  return data;
}
function signOutLocal() {
  S.token = null; S.agent = null; S.exam = null; S.examResult = null;
  localStorage.removeItem('gs_token');
}

// ---------- utilities ----------
const fmtDur = (ms) => {
  const s = Math.max(0, Math.round((ms || 0) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}h ${m}m` : m ? `${m}m ${String(sec).padStart(2, '0')}s` : `${sec}s`;
};
const fmtWhen = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}
const icon = {
  check: '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#fff" stroke-width="2.2"><path d="M2.5 6.5l2.3 2.3L9.5 3.8"/></svg>',
  lock: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 015 0v2"/></svg>',
  bigLock: '<svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="#1a3358" stroke-width="1.4"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 015 0v2"/></svg>',
  speaker: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 6h2.5L9 3v10L5.5 10H3z"/><path d="M11.5 5.5a3.5 3.5 0 010 5M13 3.5a6 6 0 010 9"/></svg>',
  clock: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/></svg>'
};
const markSvg = `<svg class="brand-mark" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="8" fill="#0f2340" stroke="rgba(255,255,255,.18)"/><path d="M6 30 L15 17 L19 22 L24 10 L34 30Z" fill="#fff"/><path d="M24 10 L27.5 17 L25 16 L23.5 19 L22 15Z" fill="#b3262f"/><rect x="6" y="32" width="28" height="2" fill="#b3262f"/></svg>`;
const brand = (href = '#/') => `<a class="brand" href="${href}">${markSvg}<span class="brand-name">GRANITE FINANCIAL<small>THE GRANITE STANDARD</small></span></a>`;

// ---------- progress model ----------
const lessonOpen = (n) => n === 1 || !!S.agent?.lessons[n - 1]?.acked;
const lessonDone = (n) => !!S.agent?.lessons[n]?.acked;
const allLessons = () => S.agent?.lessonsDone === 10;
const finalsDone = () => !!(S.agent?.finalAcks.operating && S.agent?.finalAcks.discord);
const delivered = () => S.agent?.upline?.status === 'sent';
function stepsDone() {
  const a = S.agent; if (!a) return 0;
  return a.lessonsDone + (a.finalAcks.operating ? 1 : 0) + (a.finalAcks.discord ? 1 : 0) + (a.passedAt ? 1 : 0) + (delivered() ? 1 : 0);
}
const TOTAL_STEPS = 14;
function nextRoute() {
  for (let i = 1; i <= 10; i++) if (!lessonDone(i)) return `#/lesson/${i}`;
  if (!finalsDone()) return '#/acknowledgments';
  if (!S.agent.passedAt) return '#/exam';
  if (!delivered()) return '#/upline';
  return '#/complete';
}

// ---------- time tracking ----------
// Counts time only while this lesson is on screen: active (visible + recent input),
// idle (visible, no input for idleTimeout), hidden (tab in background). Elapsed = all three.
const tracker = {
  lesson: null, last: 0, lastInput: Date.now(), timer: null, flusher: null,
  base: { activeMs: 0, elapsedMs: 0 },
  d: null,
  reset() { this.d = { activeMs: 0, elapsedMs: 0, hiddenMs: 0, idleMs: 0, rapidContinues: 0, events: [], blocksSeen: undefined }; },
  start(n) {
    this.stop();
    this.lesson = n; this.last = Date.now(); this.lastInput = Date.now(); this.reset();
    const l = S.agent.lessons[n];
    this.base = { activeMs: l.activeMs || 0, elapsedMs: l.elapsedMs || 0 };
    this.event('section_start');
    this.timer = setInterval(() => this.tick(), 1000);
    this.flusher = setInterval(() => this.flush(), 15000);
  },
  tick() {
    const t = Date.now(), dt = Math.min(t - this.last, 5000); // ignore sleeps / throttled timers
    this.last = t;
    if (!this.d) return;
    const idleLimit = (S.content?.tracking?.idleTimeoutSeconds || 60) * 1000;
    this.d.elapsedMs += dt;
    if (document.hidden) this.d.hiddenMs += dt;
    else if (t - this.lastInput > idleLimit) this.d.idleMs += dt;
    else this.d.activeMs += dt;
    const pill = $('#timer-pill');
    if (pill) pill.innerHTML = `${icon.clock} Active <b>${fmtDur(this.base.activeMs + this.d.activeMs)}</b> · Elapsed <b>${fmtDur(this.base.elapsedMs + this.d.elapsedMs)}</b>`;
  },
  event(type, extra = {}) { this.d?.events.push({ type, at: new Date().toISOString(), ...extra }); },
  async flush(keepalive = false) {
    if (!this.lesson || !this.d || !S.token) return;
    const d = this.d;
    if (!d.elapsedMs && !d.events.length && d.blocksSeen === undefined) return;
    this.base.activeMs += d.activeMs; this.base.elapsedMs += d.elapsedMs;
    const lesson = this.lesson;
    this.reset();
    try { await api('/track', { method: 'POST', body: { lesson, ...d }, keepalive }); } catch { /* best effort */ }
  },
  async stop() {
    if (!this.lesson) return;
    clearInterval(this.timer); clearInterval(this.flusher);
    this.tick(); this.event('section_end');
    const p = this.flush(true);
    this.lesson = null;
    await p;
  }
};
['mousemove', 'keydown', 'scroll', 'touchstart', 'click', 'wheel'].forEach((ev) =>
  addEventListener(ev, () => { tracker.lastInput = Date.now(); }, { passive: true }));
document.addEventListener('visibilitychange', () => {
  if (!tracker.lesson) return;
  tracker.tick();
  tracker.event(document.hidden ? 'tab_hidden' : 'tab_visible');
  if (document.hidden) tracker.flush(true);
});
addEventListener('pagehide', () => { if (tracker.lesson) { tracker.tick(); tracker.event('section_end'); tracker.flush(true); } });

// ---------- narration ----------
let speaking = false;
function narrate(text, btn) {
  if (!('speechSynthesis' in window)) { toast('Narration is not supported in this browser.'); return; }
  if (speaking) { speechSynthesis.cancel(); speaking = false; btn?.setAttribute('aria-pressed', 'false'); return; }
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.98;
  u.onend = u.onerror = () => { speaking = false; btn?.setAttribute('aria-pressed', 'false'); };
  speechSynthesis.speak(u);
  speaking = true; btn?.setAttribute('aria-pressed', 'true');
}
function stopNarration() { if (speaking) { speechSynthesis.cancel(); speaking = false; } }

// ---------- landing ----------
function treeline() {
  // Deterministic pine silhouette along the shore.
  let d = '', x = -10, seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  while (x < 1460) {
    const h = 26 + rnd() * 46, w = 10 + rnd() * 9, base = 486 + rnd() * 14;
    d += `M${x.toFixed(1)} ${base} L${(x + w / 2).toFixed(1)} ${(base - h).toFixed(1)} L${(x + w).toFixed(1)} ${base}Z`;
    x += w * (0.45 + rnd() * 0.5);
  }
  return `<path d="${d}"/><rect x="0" y="494" width="1440" height="10"/>`;
}
function renderLanding() {
  const signedIn = !!S.agent;
  app.innerHTML = `
  <div class="landing">
    <section class="hero" id="hero">
      <div class="hero-bg" id="hero-bg"></div>
      <header class="topbar">
        ${brand()}
        ${signedIn ? `<button class="link-btn" data-go="${nextRoute()}">Continue as ${esc(S.agent.firstName)}</button>` : '<button class="link-btn" data-open="login">Sign in</button>'}
      </header>
      <div class="hero-body">
        <span class="eyebrow-light">Granite Financial Agent Academy</span>
        <h1><span>THE GRANITE</span><span>STANDARD</span></h1>
        <p class="tagline">Your results are a reflection of your daily habits.</p>
        <div class="hero-actions">
          <button class="btn btn-red" ${signedIn ? `data-go="${nextRoute()}"` : 'data-open="register"'}>${signedIn ? 'Continue Onboarding' : 'Begin Onboarding'}</button>
          <span class="hero-note">10 short lessons · signed acknowledgments · 25-question assessment</span>
        </div>
      </div>
    </section>
    <section class="how">
      <div class="how-inner">
        <span class="eyebrow">How onboarding works</span>
        <h2>One standard. Completed in order.</h2>
        <p class="lead">Work it top to bottom. Each step unlocks the next, and your progress saves automatically to your account.</p>
        <div class="how-grid">
          <div class="how-card"><h3>Register</h3><p>Create your account with your name, email, phone, and the date you joined.</p></div>
          <div class="how-card"><h3>Read & sign 10 lessons</h3><p>Short blocks, a quick knowledge check, then your initials and e-signature on each lesson.</p></div>
          <div class="how-card"><h3>Acknowledge & pass</h3><p>Sign the Operating Standard and Discord acknowledgments, then score 25/25. Retakes are unlimited.</p></div>
          <div class="how-card"><h3>Report to your upline</h3><p>Enter your upline’s email and your completion report is sent automatically.</p></div>
        </div>
      </div>
    </section>
    <footer class="site-foot"><span>© ${new Date().getFullYear()} Granite Financial. The daily schedule is a recommended framework, not a mandatory work shift.</span><a href="admin.html">Leadership dashboard</a></footer>
  </div>`;
  // Use the real photo if public/img/teton.jpg exists, otherwise the illustration.
  const bg = $('#hero-bg');
  bg.appendChild($('#teton-svg').content.cloneNode(true));
  $('#trees', bg).innerHTML = treeline();
  const img = new Image();
  img.onload = () => {
    $('#hero')?.classList.add('has-photo');
    // Animated loop over the still, unless the visitor prefers less motion or is saving data.
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
    if (calm || !bg.isConnected) return;
    const v = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, autoplay: true, preload: 'auto', className: 'hero-video' });
    v.setAttribute('aria-hidden', 'true');
    v.src = 'img/hero.mp4';
    v.addEventListener('playing', () => v.classList.add('on'), { once: true });
    v.addEventListener('error', () => v.remove(), { once: true });
    bg.appendChild(v);
    v.play?.().catch(() => {});
  };
  img.src = 'img/teton.jpg';
}

// ---------- auth modal ----------
function openAuth(mode = 'register') {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"></div>`;
  document.body.appendChild(back);
  const modal = $('.modal', back);
  const close = () => back.remove();
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  back.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  const draw = (m) => {
    const today = new Date().toISOString().slice(0, 10);
    modal.innerHTML = `
      <h2 id="auth-title">${m === 'register' ? 'Welcome! Let’s get you started.' : m === 'forgot' ? 'Reset your password' : 'Welcome back.'}</h2>
      <p class="sub">${m === 'register' ? 'Create your account — your progress saves automatically and your upline receives your completion report at the end.' : m === 'forgot' ? 'Enter the email you registered with and we’ll send you a link to choose a new password.' : 'Sign in with your email and password.'}</p>
      ${m === 'forgot' ? '' : `<div class="tabs" role="tablist">`}
        <button role="tab" aria-selected="${m === 'register'}" data-m="register">Register</button>
        <button role="tab" aria-selected="${m === 'login'}" data-m="login">Sign in</button>
      ${m === 'forgot' ? '' : '</div>'}
      <form novalidate>
        ${m === 'register' ? `
        <div class="row2">
          <label class="field"><span>First name</span><input class="input" name="firstName" autocomplete="given-name" required></label>
          <label class="field"><span>Last name</span><input class="input" name="lastName" autocomplete="family-name" required></label>
        </div>
        <label class="field"><span>Email</span><input class="input" name="email" type="email" autocomplete="email" required></label>
        <div class="row2">
          <label class="field"><span>Phone</span><input class="input" name="phone" type="tel" autocomplete="tel" required></label>
          <label class="field"><span>Date joined</span><input class="input" name="dateJoined" type="date" value="${today}" max="${today}" required></label>
        </div>
        <div class="row2">
          <label class="field"><span>Password <small class="mini">(8+ characters)</small></span><input class="input" name="password" type="password" autocomplete="new-password" required minlength="8"></label>
          <label class="field"><span>Confirm password</span><input class="input" name="confirm" type="password" autocomplete="new-password" required></label>
        </div>` : m === 'forgot' ? `
        <label class="field"><span>Email</span><input class="input" name="email" type="email" autocomplete="email" required></label>` : `
        <label class="field"><span>Email</span><input class="input" name="email" type="email" autocomplete="email" required></label>
        <label class="field"><span>Password</span><input class="input" name="password" type="password" autocomplete="current-password" required></label>
        <p class="mini" style="margin:-4px 0 12px;text-align:right"><button type="button" class="link-btn" data-m="forgot">Forgot password?</button></p>`}
        <div class="form-error" hidden></div>
        <button class="btn btn-red btn-block" type="submit">${m === 'register' ? 'Get Started' : m === 'forgot' ? 'Send reset link' : 'Sign in'}</button>
        ${m === 'forgot' ? '<p class="mini" style="text-align:center;margin-top:12px"><button type="button" class="link-btn" data-m="login">Back to sign in</button></p>' : ''}
      </form>`;
    modal.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => draw(b.dataset.m));
    const form = $('form', modal);
    $('input', form).focus();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const errBox = $('.form-error', form), btn = $('button[type=submit]', form);
      errBox.hidden = true; btn.disabled = true;
      try {
        const fields = Object.fromEntries(new FormData(form));
        if (m === 'register' && fields.password !== fields.confirm) throw new Error('The two passwords do not match.');
        if (m === 'forgot') {
          const r = await api('/forgot', { method: 'POST', body: { email: fields.email } });
          modal.innerHTML = `
            <h2>Check your email</h2>
            <p class="sub">If <strong>${esc(fields.email)}</strong> is registered, we’ve sent a link to choose a new password. It works for 1 hour — check your spam folder too.</p>
            ${r.testLink ? `<div class="card warn" style="margin-bottom:14px"><p class="mini">Test mode — emails aren’t really sent. <a href="${esc(r.testLink)}" id="tl">Open the reset link</a></p></div>` : ''}
            <button class="btn btn-dark btn-block" id="done">OK</button>`;
          $('#done', modal).onclick = close;
          $('#tl', modal) && ($('#tl', modal).onclick = () => close());
          return;
        }
        const data = await api(m === 'register' ? '/register' : '/login', { method: 'POST', body: fields });
        S.token = data.token; localStorage.setItem('gs_token', data.token);
        close();
        goTo(m === 'register' ? '#/start' : nextRoute());
      } catch (er) { errBox.textContent = er.message; errBox.hidden = false; btn.disabled = false; }
    };
  };
  draw(mode);
}

// ---------- shell ----------
function navItem({ href, label, num, state, active }) {
  const cls = ['nav-item', state, active ? 'active' : ''].join(' ');
  const ic = state === 'locked' ? icon.lock : state === 'done' ? icon.check : '';
  if (state === 'locked') return `<span class="${cls}" aria-disabled="true" title="Complete the previous step first"><span class="nav-icon">${ic}</span>${num ? `<span class="nav-num">${num}</span>` : ''}<span>${esc(label)}</span></span>`;
  return `<a class="${cls}" href="${href}" ${active ? 'aria-current="page"' : ''}><span class="nav-icon">${ic}</span>${num ? `<span class="nav-num">${num}</span>` : ''}<span>${esc(label)}</span></a>`;
}
function shell(route, inner) {
  const a = S.agent;
  const pct = Math.round((stepsDone() / TOTAL_STEPS) * 100);
  const lessonsNav = S.content.lessons.map((l) => navItem({
    href: `#/lesson/${l.id}`, label: l.short || l.title, num: String(l.id).padStart(2, '0'),
    state: lessonDone(l.id) ? 'done' : lessonOpen(l.id) ? '' : 'locked', active: route === `lesson/${l.id}`
  })).join('');
  app.innerHTML = `
  <div class="shell" id="shell">
    <div class="mobile-bar">${brand()}<button id="menu" aria-expanded="false" aria-controls="side">Menu</button></div>
    <aside class="side" id="side" aria-label="Course navigation">
      ${brand()}
      <nav>
        <div class="nav-group"><h4>Get started</h4>${navItem({ href: '#/start', label: 'Start Here', state: a.lessonsDone ? 'done' : '', active: route === 'start' })}</div>
        <div class="nav-group"><h4>The course</h4>${lessonsNav}</div>
        <div class="nav-group"><h4>Before the exam</h4>${navItem({ href: '#/acknowledgments', label: 'Final Acknowledgments', state: finalsDone() ? 'done' : allLessons() ? '' : 'locked', active: route === 'acknowledgments' })}</div>
        <div class="nav-group"><h4>Assessment</h4>${navItem({ href: '#/exam', label: 'The 25-Question Exam', state: a.passedAt ? 'done' : a.examUnlocked ? '' : 'locked', active: route === 'exam' })}</div>
        <div class="nav-group"><h4>Finish</h4>${navItem({ href: '#/upline', label: 'Upline Report', state: delivered() ? 'done' : a.passedAt ? '' : 'locked', active: route === 'upline' || route === 'complete' })}</div>
      </nav>
      <div class="side-foot">
        <div class="who">Logged in as ${esc(a.name)} <button class="link-btn" id="logout">Not you?</button> · <a class="link-btn" href="#/account">Password</a></div>
        <div>Your progress ${stepsDone()}/${TOTAL_STEPS} steps</div>
        <div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
        <div>Complete each step in order. Your progress saves automatically to your account.</div>
        <div class="side-tools">
          <button id="textsize" aria-pressed="${document.documentElement.classList.contains('large')}">Larger text</button>
        </div>
      </div>
    </aside>
    <main class="main" id="main" tabindex="-1"><div class="col">${inner}</div></main>
  </div>`;
  $('#menu').onclick = () => { const s = $('#shell'); s.classList.toggle('nav-open'); $('#menu').setAttribute('aria-expanded', s.classList.contains('nav-open')); };
  $('#side').addEventListener('click', (e) => { if (e.target.closest('a')) $('#shell').classList.remove('nav-open'); });
  $('#logout').onclick = async () => { await tracker.stop(); try { await api('/logout', { method: 'POST' }); } catch {} signOutLocal(); location.hash = '#/'; };
  $('#textsize').onclick = (e) => {
    const on = document.documentElement.classList.toggle('large');
    localStorage.setItem('gs_large', on ? '1' : ''); e.currentTarget.setAttribute('aria-pressed', on);
  };
}
const lockedCard = (title, items) => `
  <div class="card locked-card">
    <div class="lock">${icon.bigLock}</div>
    <h3>${esc(title)}</h3>
    <p>This step unlocks automatically once everything below is complete.</p>
    <ul class="todo">${items.map(([ok, label]) => `<li class="${ok ? 'ok' : ''}"><i>${ok ? icon.check : ''}</i>${esc(label)}</li>`).join('')}</ul>
  </div>`;

// ---------- start page ----------
function renderStart() {
  const a = S.agent;
  const items = [
    ['Register', true, 'Done'],
    ['Read Lessons 1–10, pass each knowledge check, and sign each one', allLessons(), `${a.lessonsDone}/10 signed`],
    ['Sign the Operating Standard and Discord acknowledgments', finalsDone(), `${(a.finalAcks.operating ? 1 : 0) + (a.finalAcks.discord ? 1 : 0)}/2`],
    ['Unlock and pass the 25-question exam with 25/25', !!a.passedAt, a.attempts.length ? `${a.attempts.length} attempt${a.attempts.length > 1 ? 's' : ''}` : 'Locked'],
    ['Enter and confirm your upline’s email', !!a.upline, ''],
    ['Your completion report is emailed to your upline', delivered(), a.upline?.status === 'failed' || a.upline?.confirmationStatus === 'failed' ? 'Retry needed' : a.upline?.awaitingConfirmation ? 'Waiting for your upline to confirm' : '']
  ];
  const firstOpen = items.findIndex((i) => !i[1]);
  shell('start', `
    <div class="step-eyebrow">Get started · Overview</div>
    <h1 class="page-title">Welcome to the Team, ${esc(a.firstName)}.</h1>
    <p class="page-sub">This academy walks you through the Granite Financial Daily Operating Standard. Work it in order — each step unlocks the next.</p>
    <div class="card"><h3>How this works</h3><p>Ten short lessons, shown one block at a time. Each ends with a quick knowledge check and your initials and e-signature. Then you sign two final acknowledgments, pass the 25-question assessment, and your results go to your upline.</p></div>
    <div class="card"><h3>What this is — and isn’t</h3><p>As an independent 1099 agent you choose your schedule. The structure in this course is recommended, not required. Signing and passing acknowledge that you received and understand the standard; they do not impose working hours or amend your agreement.</p></div>
    <div class="card"><h3>Your order of operations</h3>
      <ol class="order" style="margin-top:8px">${items.map(([label, ok, note], i) => `<li class="${ok ? 'ok' : i === firstOpen ? 'now' : ''}"><b>${esc(label)}</b><em>${esc(note)}</em></li>`).join('')}</ol>
    </div>
    <div class="card warn"><h3>Stuck on something?</h3><p>Message your upline right away. Urgent carrier, compliance, or policyholder matters always go to the designated support channel.</p></div>
    <button class="btn btn-dark btn-block" data-go="${nextRoute()}">${a.lessonsDone ? 'Continue where you left off' : 'Continue to Lesson 1'}</button>`);
}

// ---------- lesson blocks ----------
function blockHtml(b) {
  switch (b.type) {
    case 'text': return `<div class="prose">${b.html}</div>`;
    case 'motto': return `<p class="motto">${esc(b.text)}</p>`;
    case 'callout': return `<div class="card ${b.tone === 'red' ? 'red' : ''}"><h3>${esc(b.title)}</h3>${b.html}</div>`;
    case 'steps': return `<ol class="steps">${b.items.map((s) => `<li><strong>${esc(s.title)}</strong><span>${s.html}</span></li>`).join('')}</ol>`;
    case 'schedule': return `<div class="card"><h3>${esc(b.title || 'Suggested times (Eastern)')}</h3><table class="sched">${b.rows.map((r) => `<tr><td>${esc(r.time)}</td><td>${r.html}</td></tr>`).join('')}</table></div>`;
    case 'table': return `<div class="card"><h3>${esc(b.title || '')}</h3><table class="sched"><thead><tr>${b.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    case 'split': return `<div class="split">${b.items.map((s) => `<div class="card"><h3>${esc(s.title)}</h3><p>${s.html}</p></div>`).join('')}</div>`;
    case 'link': return `<div class="card"><h3>${esc(b.title)}</h3><p>${b.html}</p><a class="btn btn-outline" href="${esc(b.href)}" target="_blank" rel="noopener">${esc(b.label || 'Open')}</a></div>`;
    case 'toolkit': return `<div class="card"><h3>${esc(b.title)}</h3><p>${b.html}</p>
      <div class="mock" role="img" aria-label="Guided visual: on the UniTrust Toolkit homepage, the Quick links panel contains Daily Training">
        <div class="mock-bar"><i></i><i></i><i></i><span>myunitrust.com/insurance_toolkit</span></div>
        <div class="mock-body"><div class="mock-main"><div></div><div></div><div></div><div></div><div></div></div>
          <div class="mock-side"><b>Quick links</b><p>Carrier Resources</p><p class="hit">🎓 Daily Training</p><p>Production Tracker</p></div></div>
      </div>
      <div class="mock-steps"><span>1 · Sign in</span><span>2 · Open the homepage</span><span>3 · Find Quick links</span><span>4 · Select Daily Training</span></div>
      <a class="btn btn-outline" href="${esc(b.href)}" target="_blank" rel="noopener">${esc(b.label || 'Open')}</a></div>`;
    default: return '';
  }
}

function renderLesson(n) {
  const lesson = S.content.lessons[n - 1];
  const st = S.agent.lessons[n];
  const total = lesson.blocks.length;
  let shown = st.acked ? total : Math.min(total, Math.max(1, st.blocksSeen || 0));
  let lastReveal = Date.now();
  const nextLabel = n < 10 ? `Continue to Lesson ${n + 1}` : 'Continue to Final Acknowledgments';
  const nextHref = n < 10 ? `#/lesson/${n + 1}` : '#/acknowledgments';

  shell(`lesson/${n}`, `
    <div class="step-eyebrow">The course · Lesson ${n} of 10</div>
    <h1 class="page-title">${esc(lesson.title)}.</h1>
    <div class="page-head-row">
      <p class="page-sub">${esc(lesson.summary || '')}</p>
      <span class="pill" id="timer-pill">${icon.clock} Active <b>—</b></span>
      <button class="pill pill-btn" id="listen" aria-pressed="false">${icon.speaker} Listen</button>
    </div>
    <div id="blocks">${lesson.blocks.slice(0, shown).map(blockHtml).join('')}</div>
    <div id="after"></div>`);

  tracker.start(n);
  tracker.d.blocksSeen = shown;
  tracker.tick();
  $('#listen').onclick = (e) => narrate($('#blocks').innerText, e.currentTarget);

  const after = $('#after');
  const drawAfter = () => {
    if (shown < total) {
      after.innerHTML = `<div class="qbar"><span>Section ${shown} of ${total}</span><div class="progress"><i style="width:${(shown / total) * 100}%"></i></div></div>
        <button class="btn btn-dark btn-block" id="cont">Continue</button>`;
      $('#cont').onclick = () => {
        const rapidMs = (S.content.tracking?.rapidContinueSeconds ?? 3) * 1000;
        if (Date.now() - lastReveal < rapidMs) tracker.d.rapidContinues++;
        tracker.event('block_continue', { block: shown });
        stopNarration(); $('#listen')?.setAttribute('aria-pressed', 'false');
        const wrap = document.createElement('div');
        wrap.className = 'block';
        wrap.innerHTML = blockHtml(lesson.blocks[shown]);
        $('#blocks').appendChild(wrap);
        shown++; tracker.d.blocksSeen = shown; lastReveal = Date.now();
        drawAfter();
        wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      return;
    }
    // Knowledge check
    const ck = lesson.check;
    const checkHtml = st.checkPassed
      ? `<div class="card ok check-card"><h3><span class="tag navy">Knowledge check</span> Passed</h3><p>${esc(ck.prompt)}</p></div>`
      : `<div class="card check-card block" id="check"><h3><span class="tag">Knowledge check</span></h3>
          <p class="q-prompt">${esc(ck.prompt)}</p>
          <div role="radiogroup" aria-label="${esc(ck.prompt)}">${ck.options.map((o, i) => [o, i]).sort(() => Math.random() - 0.5).map(([o, i]) => `<label class="opt"><input type="radio" name="kc" value="${i}"><span>${esc(o)}</span></label>`).join('')}</div>
          <div id="kc-fb"></div>
          <button class="btn btn-dark btn-block" id="kc-go" disabled style="margin-top:6px">Check answer</button></div>`;
    after.innerHTML = checkHtml + `<div id="ack"></div>`;
    if (!st.checkPassed) {
      const box = $('#check');
      box.addEventListener('change', () => {
        box.querySelectorAll('.opt').forEach((o) => o.classList.toggle('sel', o.querySelector('input').checked));
        $('#kc-go').disabled = false;
      });
      $('#kc-go').onclick = async () => {
        const choice = Number(box.querySelector('input:checked')?.value);
        $('#kc-go').disabled = true;
        try {
          const r = await api('/check', { method: 'POST', body: { lesson: n, choice } });
          tracker.event(r.correct ? 'check_passed' : 'check_missed');
          if (r.correct) {
            st.checkPassed = true;
            $('#kc-fb').innerHTML = `<div class="feedback good">Correct. ${esc(r.explain)}</div>`;
            box.querySelectorAll('input').forEach((i) => i.disabled = true);
            $('#kc-go').remove();
            drawAck();
          } else {
            $('#kc-fb').innerHTML = `<div class="feedback bad">Not quite. ${esc(r.explain)} Try again.</div>`;
          }
        } catch (er) { toast(er.message); $('#kc-go').disabled = false; }
      };
    } else drawAck();
  };

  const drawAck = () => {
    const ack = $('#ack');
    if (st.acked) {
      ack.innerHTML = `<div class="card ok"><h3>Lesson ${n} acknowledged</h3><p>Signed ${esc(fmtWhen(st.ackAt))}. Your initials, signature, timestamp, and reading time are on file.</p></div>
        <button class="btn btn-dark btn-block" data-go="${nextHref}">${nextLabel}</button>`;
      return;
    }
    ack.innerHTML = `
      <form class="card ack-card block" id="ackf" novalidate>
        <h3>Required digital acknowledgment — Lesson ${n}: ${esc(lesson.title)}</h3>
        <label class="ack-statement"><input type="checkbox" name="checked"> <span>I have reviewed and understand this section.</span></label>
        <div class="ack-grid">
          <label class="field"><span>Agent initials</span><input class="input" name="initials" maxlength="4" autocomplete="off" style="text-transform:uppercase"></label>
          <label class="field"><span>Electronic signature (type your full name)</span><input class="input sig" name="signature" autocomplete="off" placeholder="${esc(S.agent.name)}"></label>
        </div>
        <p class="stamp">Date/time: recorded automatically when you submit.</p>
        <div class="form-error" hidden></div>
        <button class="btn btn-dark btn-block" type="submit">Sign &amp; submit acknowledgment</button>
      </form>`;
    ack.querySelector('.block').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    $('#ackf').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.currentTarget, eb = $('.form-error', f), btn = $('button', f);
      eb.hidden = true; btn.disabled = true;
      try {
        tracker.tick(); tracker.event('acknowledged');
        await tracker.flush();
        await api('/ack', { method: 'POST', body: { lesson: n, initials: f.initials.value, signature: f.signature.value, checked: f.checked.checked } });
        toast(`Lesson ${n} signed.`);
        render();
      } catch (er) { eb.textContent = er.message; eb.hidden = false; btn.disabled = false; }
    };
  };
  drawAfter();
}

// ---------- final acknowledgments ----------
function renderFinals() {
  const a = S.agent;
  const head = `<div class="step-eyebrow">Before the exam · Final acknowledgments</div>
    <h1 class="page-title">Final Acknowledgments.</h1>
    <p class="page-sub">Two signatures, in order. The assessment unlocks only after both are saved.</p>`;
  if (!allLessons()) {
    shell('acknowledgments', head + lockedCard('Finish the course first', S.content.lessons.map((l) => [lessonDone(l.id), `Lesson ${l.id}: ${l.title}`])));
    return;
  }
  const fa = S.content.finalAcks;
  const signed = (title, at, extra) => `<div class="card ok"><h3>${esc(title)} — signed</h3><p>${esc(extra)} · ${esc(fmtWhen(at))}</p></div>`;
  let html = head;
  html += a.finalAcks.operating ? signed(fa.operating.title, a.finalAcks.operating, 'Full name and e-signature on file') : `
    <form class="card ack-card" id="op" novalidate>
      <h3>1 · ${esc(fa.operating.title)}</h3>
      <div class="ack-text">“${esc(fa.operating.text)}”</div>
      <label class="ack-statement"><input type="checkbox" name="checked"> <span>I have read the statement above and acknowledge it.</span></label>
      <div class="row2">
        <label class="field"><span>Agent full name</span><input class="input" name="fullName" value="${esc(a.name)}" autocomplete="name"></label>
        <label class="field"><span>Signature (type your full name)</span><input class="input sig" name="signature" autocomplete="off"></label>
      </div>
      <p class="stamp">Date/time: recorded automatically when you submit.</p>
      <div class="form-error" hidden></div>
      <button class="btn btn-dark btn-block" type="submit">Sign Operating Standard acknowledgment</button>
    </form>`;
  if (a.finalAcks.operating) {
    html += a.finalAcks.discord ? signed(fa.discord.title, a.finalAcks.discord, 'Initials and e-signature on file') : `
    <form class="card ack-card" id="dc" novalidate>
      <h3>2 · ${esc(fa.discord.title)}</h3>
      <div class="ack-text">“${esc(fa.discord.text)}”</div>
      <label class="ack-statement"><input type="checkbox" name="checked"> <span>I have read the statement above and acknowledge it.</span></label>
      <div class="ack-grid">
        <label class="field"><span>Agent initials</span><input class="input" name="initials" maxlength="4" style="text-transform:uppercase" autocomplete="off"></label>
        <label class="field"><span>Signature (type your full name)</span><input class="input sig" name="signature" autocomplete="off"></label>
      </div>
      <p class="stamp">Date/time: recorded automatically when you submit.</p>
      <div class="form-error" hidden></div>
      <button class="btn btn-dark btn-block" type="submit">Sign Discord acknowledgment</button>
    </form>`;
  } else {
    html += `<div class="card" style="opacity:.6"><h3>2 · ${esc(fa.discord.title)}</h3><p>Unlocks after you sign the Operating Standard acknowledgment.</p></div>`;
  }
  if (finalsDone()) html += `<div class="card ok"><h3>The assessment is unlocked</h3><p>25 questions, one at a time. You need 25/25 — retakes are unlimited.</p></div><button class="btn btn-dark btn-block" data-go="#/exam">Continue to the Exam</button>`;
  shell('acknowledgments', html);
  const wire = (id, type) => {
    const f = $(`#${id}`); if (!f) return;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const eb = $('.form-error', f), btn = $('button', f);
      eb.hidden = true; btn.disabled = true;
      try {
        const body = { type, checked: f.checked.checked, signature: f.signature.value };
        if (type === 'operating') body.fullName = f.fullName.value; else body.initials = f.initials.value;
        await api('/final-ack', { method: 'POST', body });
        render();
      } catch (er) { eb.textContent = er.message; eb.hidden = false; btn.disabled = false; }
    };
  };
  wire('op', 'operating'); wire('dc', 'discord');
}

// ---------- exam ----------
function renderExam() {
  const a = S.agent;
  const head = `<div class="step-eyebrow">Assessment · The Granite Standard exam</div><h1 class="page-title">The 25-Question Exam.</h1>`;
  if (!a.examUnlocked) {
    shell('exam', head + `<p class="page-sub">The exam appears only after every reading, section signature, and final acknowledgment is saved.</p>` +
      lockedCard('The exam is locked', [[allLessons(), `All 10 lesson acknowledgments (${a.lessonsDone}/10)`], [!!a.finalAcks.operating, 'Operating Standard acknowledgment'], [!!a.finalAcks.discord, 'Discord acknowledgment']]));
    return;
  }
  if (S.examResult) return renderExamResult(head);
  if (S.exam) return renderQuestion(head);
  const attempts = a.attempts.length ? `<div class="card"><h3>Your attempts</h3><p class="attempts" style="margin-top:6px">${a.attempts.map((t, i) => `<span>#${i + 1} · ${t.score}/${t.total}</span>`).join('')}</p></div>` : '';
  shell('exam', head + `
    <p class="page-sub">Show what you know. One question at a time.</p>
    ${a.passedAt ? `<div class="card ok"><h3>You passed — 25/25</h3><p>Passed ${esc(fmtWhen(a.passedAt))}. Your passing result is saved.</p></div>` : ''}
    <div class="card"><h3>How it works</h3><p>${S.content.examCount} questions in random order — scenarios, multiple choice, select-all, and true/false. For select-all, choose every correct answer and nothing extra.</p></div>
    <div class="card"><h3>Required score: ${S.content.examCount}/${S.content.examCount}</h3><p>Retakes are unlimited. If you miss any, you’ll see the correct standard explained and a link back to the lesson.</p></div>
    <div class="card"><h3>What passing means</h3><p>Passing acknowledges understanding of the standard — not agreement to work fixed hours.</p></div>
    ${attempts}
    ${a.passedAt ? `<button class="btn btn-dark btn-block" data-go="#/upline">Continue to Upline Report</button>` : `<button class="btn btn-dark btn-block" id="begin">${a.attempts.length ? 'Retake the exam' : 'Begin the exam'}</button>`}`);
  $('#begin') && ($('#begin').onclick = async (e) => {
    e.currentTarget.disabled = true;
    try {
      const { questions } = await api('/exam');
      S.exam = { questions, idx: 0, answers: {} };
      render();
    } catch (er) { toast(er.message); e.currentTarget.disabled = false; }
  });
}
function renderQuestion(head) {
  const ex = S.exam, q = ex.questions[ex.idx], total = ex.questions.length;
  const chosen = ex.answers[q.id] || [];
  const multi = q.kind === 'multi';
  const last = ex.idx === total - 1;
  const answered = Object.keys(ex.answers).filter((k) => ex.answers[k].length).length;
  shell('exam', head + `
    <div class="qbar"><span>Question ${ex.idx + 1} of ${total}</span><div class="progress"><i style="width:${((ex.idx + 1) / total) * 100}%"></i></div><span>${answered} answered</span></div>
    <div class="card block" style="padding:22px">
      <span class="tag ${multi ? '' : 'navy'}">${esc(q.tag)}</span>
      <p class="q-prompt" id="qp">${esc(q.prompt)}</p>
      <div role="${multi ? 'group' : 'radiogroup'}" aria-labelledby="qp" id="opts">
        ${q.options.map((o, i) => `<label class="opt ${chosen.includes(o.key) ? 'sel' : ''}"><input type="${multi ? 'checkbox' : 'radio'}" name="q" value="${esc(o.key)}" ${chosen.includes(o.key) ? 'checked' : ''}><span class="k">${String.fromCharCode(65 + i)}.</span><span>${esc(o.text)}</span></label>`).join('')}
      </div>
      <div class="qnav">
        <button class="btn btn-ghost" id="prev" ${ex.idx === 0 ? 'disabled' : ''}>Back</button>
        <button class="btn btn-dark" id="next" ${chosen.length ? '' : 'disabled'}>${last ? 'Submit exam' : 'Next question'}</button>
      </div>
    </div>
    <p class="stamp" style="text-align:center">Feedback appears after you submit all ${total} questions.</p>`);
  $('#opts').addEventListener('change', () => {
    const vals = [...document.querySelectorAll('#opts input:checked')].map((i) => i.value);
    ex.answers[q.id] = vals;
    document.querySelectorAll('#opts .opt').forEach((o) => o.classList.toggle('sel', o.querySelector('input').checked));
    $('#next').disabled = !vals.length;
  });
  $('#prev').onclick = () => { ex.idx--; render(); };
  $('#next').onclick = async (e) => {
    if (!last) { ex.idx++; render(); return; }
    const missing = ex.questions.findIndex((x) => !(ex.answers[x.id] || []).length);
    if (missing >= 0) { ex.idx = missing; toast('Answer every question before submitting.'); render(); return; }
    e.currentTarget.disabled = true;
    try {
      S.examResult = await api('/exam/submit', { method: 'POST', body: { answers: ex.answers } });
      S.exam = null;
      render();
      scrollTo(0, 0);
    } catch (er) { toast(er.message); e.currentTarget.disabled = false; }
  };
}
function renderExamResult(head) {
  const r = S.examResult;
  const body = r.passed ? `
    <div class="card ok" style="text-align:center;padding:30px"><span class="tag navy">Attempt ${r.attemptNumber}</span>
      <div class="score">${r.score}<small>/${r.total}</small></div><h3>Passed. Well done.</h3>
      <p>Your passing result is saved. Last step: send your completion report to your upline.</p></div>
    <button class="btn btn-dark btn-block" data-go="#/upline">Continue to Upline Report</button>` : `
    <div class="card" style="text-align:center;padding:30px"><span class="tag">Attempt ${r.attemptNumber}</span>
      <div class="score">${r.score}<small>/${r.total}</small></div><h3>Almost there — 25/25 is required.</h3>
      <p>Review the standards below, revisit the lessons, then retake. Retakes are unlimited.</p></div>
    ${r.missed.map((m) => `<div class="card missed"><p class="q-prompt">${esc(m.prompt)}</p><p><strong>The standard:</strong> ${esc(m.explain)}</p>
      ${m.lessons.map((l) => `<a class="btn btn-outline" href="#/lesson/${l.id}">Review Lesson ${l.id}: ${esc(l.title)}</a>`).join('')}</div>`).join('')}
    <button class="btn btn-dark btn-block" id="retake">Retake the exam</button>`;
  shell('exam', head + body);
  $('#retake') && ($('#retake').onclick = () => { S.examResult = null; render(); });
}

// ---------- upline ----------
function renderUpline() {
  const a = S.agent;
  const head = `<div class="step-eyebrow">Finish · Upline report</div><h1 class="page-title">Send Your Results.</h1>`;
  if (!a.passedAt) { shell('upline', head + `<p class="page-sub">Your upline’s email is requested after you pass the exam.</p>` + lockedCard('Pass the exam first', [[a.examUnlocked, 'Exam unlocked'], [false, 'Score 25/25']])); return; }
  if (delivered()) { location.hash = '#/complete'; return; }
  if (a.upline?.status === 'failed') {
    shell('upline', head + `
      <p class="page-sub">Your passing result is saved — nothing is lost.</p>
      <div class="card red" role="alert"><h3>We couldn’t send your report yet</h3><p>Recipient: <strong>${esc(a.upline.email)}</strong></p><p>${esc(a.upline.lastError || 'Delivery failed.')}</p><p>Leadership has been alerted automatically. You can retry now.</p></div>
      <button class="btn btn-dark btn-block" id="retry">Retry sending</button>`);
    $('#retry').onclick = async (e) => {
      e.currentTarget.disabled = true; e.currentTarget.innerHTML = '<span class="spinner"></span> Sending…';
      try { const r = await api('/upline/retry', { method: 'POST' }); toast(r.delivery.status === 'sent' ? 'Report sent.' : 'Still failing — leadership has been alerted.'); } catch (er) { toast(er.message); }
      render();
    };
    return;
  }
  if (a.upline?.awaitingConfirmation && !S.changeUpline) {
    const failed = a.upline.confirmationStatus === 'failed';
    shell('upline', head + `
      <p class="page-sub">Your passing result is saved — nothing is lost.</p>
      ${failed
        ? `<div class="card red" role="alert"><h3>We couldn’t email your upline yet</h3><p>Recipient: <strong>${esc(a.upline.email)}</strong></p><p>${esc(a.upline.confirmationError || 'Sending failed.')}</p><p>Leadership has been alerted automatically. You can try again now.</p></div>`
        : `<div class="card"><h3>Waiting for your upline to confirm</h3><p>We emailed <strong>${esc(a.upline.email)}</strong> a link to confirm they’re your upline. As soon as they click it, your completion report is sent to them automatically — you don’t need to stay on this page.</p><p class="mini">This check makes sure your personal results only go to your real upline. Sent ${esc(fmtWhen(a.upline.confirmationSentAt))}.</p></div>`}
      ${S.testLink && !failed ? `<div class="card warn"><h3>Test mode</h3><p>Emails aren’t really sent right now, so you can play the upline’s part here.</p><button class="btn btn-ghost" id="simulate">Act as the upline: confirm and send the report</button></div>` : ''}
      <div class="btn-row">
        <button class="btn btn-dark" id="resend">${failed ? 'Try again' : 'Resend the email'}</button>
        ${failed ? '' : '<button class="btn btn-ghost" id="check">I’ve confirmed — check again</button>'}
        <button class="btn btn-ghost" id="change">Use a different email</button>
      </div>`);
    $('#resend').onclick = async (e) => {
      e.currentTarget.disabled = true; e.currentTarget.innerHTML = '<span class="spinner"></span> Sending…';
      try { const r = await api('/upline/retry', { method: 'POST' }); S.agent = r.agent; S.testLink = r.verification?.testLink || S.testLink; toast(r.delivery?.status === 'sent' ? 'Report sent.' : r.verification?.status === 'sent' ? 'Email sent to your upline.' : 'Still failing — leadership has been alerted.'); } catch (er) { toast(er.message); }
      render();
    };
    $('#check') && ($('#check').onclick = async () => { S.agent = (await api('/me')).agent; if (!delivered()) toast('Not confirmed yet. Ask your upline to check their inbox (and spam folder).'); render(); });
    $('#change').onclick = () => { S.changeUpline = true; render(); };
    $('#simulate') && ($('#simulate').onclick = async () => {
      await fetch(S.testLink, { method: 'POST', body: new URLSearchParams({ t: new URL(S.testLink, location.href).searchParams.get('t') }) });
      S.testLink = null; await api('/me'); toast('Your upline confirmed — report sent.'); render();
    });
    return;
  }
  shell('upline', head + `
    <p class="page-sub">You passed. Enter your upline’s email — your completion report is sent automatically.</p>
    <div class="card"><h3>What your upline receives</h3><p>Your name, email, and agent ID; course version and completion time; your exam result and attempt history; all 12 signed acknowledgments with timestamps; and active / elapsed time for each lesson. Your answers and the answer key are never emailed.</p></div>
    <form class="card ack-card" id="up" novalidate>
      <h3>Upline email address</h3>
      <label class="field" style="margin-top:10px"><span>Upline email</span><input class="input" name="email" type="email" autocomplete="off"></label>
      <div id="dir" class="stamp"></div>
      <label class="field"><span>Confirm upline email</span><input class="input" name="confirm" type="email" autocomplete="off"></label>
      <div id="recipient" class="ack-text" hidden></div>
      <label class="ack-statement"><input type="checkbox" name="consent"> <span>I consent to sending my training results to the recipient shown above.</span></label>
      <div class="form-error" hidden></div>
      <button class="btn btn-dark btn-block" type="submit">Send my results</button>
    </form>`);
  const f = $('#up');
  let match = null;
  const showRecipient = () => {
    const e = f.email.value.trim(), c = f.confirm.value.trim();
    const box = $('#recipient');
    if (e && c && e.toLowerCase() === c.toLowerCase()) { box.hidden = false; box.innerHTML = `Recipient: <strong>${esc(match?.name ? `${match.name} <${e}>` : e)}</strong>${match ? ' · verified in the approved upline directory' : ''}`; }
    else box.hidden = true;
  };
  f.email.addEventListener('change', async () => {
    match = null; $('#dir').textContent = '';
    try {
      const r = await api('/upline/lookup', { method: 'POST', body: { email: f.email.value } });
      match = r.match;
      $('#dir').textContent = r.match ? `✓ Matches ${r.match.name} in the approved upline directory.`
        : r.mode === 'directory' ? 'Not found in the approved upline directory — check the address with your upline.'
        : r.mode === 'email' ? 'We’ll email this address a link to confirm they’re your upline, then send your report.' : '';
    } catch {}
    showRecipient();
  });
  f.confirm.addEventListener('input', showRecipient);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const eb = $('.form-error', f), btn = $('button', f);
    eb.hidden = true; btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Sending…';
    try {
      const r = await api('/upline', { method: 'POST', body: { email: f.email.value, confirm: f.confirm.value, consent: f.consent.checked } });
      S.agent = r.agent; S.changeUpline = false; S.testLink = r.verification?.testLink || null;
      if (r.delivery?.status === 'sent') toast('Report sent to your upline.');
      else if (r.verification?.status === 'sent') toast('Confirmation email sent to your upline.');
      render();
    } catch (er) { eb.textContent = er.message; eb.hidden = false; btn.disabled = false; btn.textContent = 'Send my results'; }
  };
}
function renderComplete() {
  const a = S.agent;
  if (!delivered()) { location.hash = nextRoute(); return; }
  shell('complete', `
    <div class="step-eyebrow">Finish · Onboarding complete</div>
    <h1 class="page-title">You Hold the Granite Standard.</h1>
    <p class="page-sub">Onboarding is complete and your report is with your upline.</p>
    <div class="card ok"><h3>Report delivered</h3><p>Sent to <strong>${esc(a.upline.email)}</strong>. Passed ${esc(fmtWhen(a.passedAt))} after ${a.attempts.length} attempt${a.attempts.length > 1 ? 's' : ''}.</p></div>
    <p class="motto">Do the small things right. Show up consistently. Stay disciplined.</p>
    <div class="card"><h3>Tomorrow morning</h3>
      <table class="sched" style="margin-top:6px">
        <tr><td>7:40 AM ET</td><td>Workstation setup — lead packs, UniTrust Toolkit, phone and internet.</td></tr>
        <tr><td>7:55 AM ET</td><td>Optional Discord check-in.</td></tr>
        <tr><td>8–11 AM ET</td><td>Money-making dialing time. Protect it.</td></tr>
        <tr><td>11 AM ET</td><td>Daily training (Mon–Sat).</td></tr>
        <tr><td>2–7 PM ET</td><td>Appointment block.</td></tr>
      </table></div>
    <a class="btn btn-dark btn-block" href="${esc(S.content.links.discord)}" target="_blank" rel="noopener">Join the team Discord</a>`);
}

// ---------- router ----------
// ---------- passwords ----------
function passwordForm({ withCurrent, button }) {
  return `
      ${withCurrent ? '<label class="field"><span>Current password</span><input class="input" type="password" name="current" autocomplete="current-password"></label>' : ''}
      <label class="field"><span>New password <small class="mini">(8+ characters)</small></span><input class="input" type="password" name="password" autocomplete="new-password" minlength="8"></label>
      <label class="field"><span>Confirm new password</span><input class="input" type="password" name="confirm" autocomplete="new-password"></label>
      <div class="form-error" hidden></div>
      <button class="btn btn-dark btn-block" type="submit">${button}</button>`;
}
const goTo = (target) => { if (location.hash === target) render(); else location.hash = target; };
function bindPasswordForm(f, send, after) {
  f.onsubmit = async (e) => {
    e.preventDefault();
    const eb = $('.form-error', f), btn = $('button[type=submit]', f);
    eb.hidden = true;
    const v = Object.fromEntries(new FormData(f));
    if (v.password !== v.confirm) { eb.textContent = 'The two passwords do not match.'; eb.hidden = false; return; }
    btn.disabled = true;
    try {
      const data = await send(v);
      S.token = data.token; localStorage.setItem('gs_token', data.token); // save the new session before anything else loads
      after();
    } catch (er) { eb.textContent = er.message; eb.hidden = false; btn.disabled = false; }
  };
}
function renderAccount(forced) {
  const head = `<div class="step-eyebrow">${forced ? 'One quick step' : 'Your account'}</div><h1 class="page-title">${forced ? 'Choose Your Password.' : 'Change Your Password.'}</h1>`;
  shell('account', head + `
    <p class="page-sub">${forced
      ? 'Sign-in now uses a password instead of an access code (or you were given a temporary one). Choose a password you’ll use from now on — your progress is safe.'
      : 'Changing your password signs you out on your other devices.'}</p>
    <form class="card ack-card" id="pw" novalidate style="max-width:520px">${passwordForm({ withCurrent: !forced, button: forced ? 'Save password and continue' : 'Change password' })}</form>`);
  bindPasswordForm($('#pw'), (v) => api('/password', { method: 'POST', body: v }),
    () => { toast('Password saved.'); goTo(forced ? nextRoute() : '#/start'); });
}
function renderReset(token) {
  app.innerHTML = `
    <div class="gate"><div class="gate-bg"></div>
      <form class="gate-card" id="rs" novalidate style="text-align:left">
        <h1 style="text-align:center">Choose a new password</h1>
        <p class="sub" style="text-align:center">You’ll be signed in right after.</p>
        ${passwordForm({ withCurrent: false, button: 'Save new password' })}
      </form></div>`;
  bindPasswordForm($('#rs'), (v) => api('/reset', { method: 'POST', body: { token, ...v } }),
    () => { toast('Password saved — you’re signed in.'); goTo(nextRoute()); });
}

async function render() {
  stopNarration();
  const hash = location.hash.replace(/^#\/?/, '');
  const [route, param] = hash.split('/');
  if (tracker.lesson && !(route === 'lesson' && Number(param) === tracker.lesson)) await tracker.stop();
  if (route === 'reset') { renderReset(param); return; }
  if (!route) { renderLanding(); return; }
  if (!S.agent) { location.hash = '#/'; renderLanding(); openAuth('login'); return; }
  if (S.agent.needsPassword) { renderAccount(true); return; }
  if (route !== 'exam') { S.exam = null; S.examResult = null; }
  switch (route) {
    case 'start': renderStart(); break;
    case 'lesson': {
      const n = Number(param);
      if (!(n >= 1 && n <= 10) || !lessonOpen(n)) { location.hash = nextRoute(); return; }
      renderLesson(n); break;
    }
    case 'acknowledgments': renderFinals(); break;
    case 'exam': renderExam(); break;
    case 'upline': renderUpline(); break;
    case 'complete': renderComplete(); break;
    case 'account': renderAccount(false); break;
    default: location.hash = '#/';
  }
  $('#main')?.focus({ preventScroll: true });
  if (route !== 'exam' || !S.exam) scrollTo(0, 0);
}

document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  if (go) { e.preventDefault(); location.hash = go.dataset.go; return; }
  const open = e.target.closest('[data-open]');
  if (open) { e.preventDefault(); openAuth(open.dataset.open); }
});
addEventListener('hashchange', render);

// ---------- passcode gate ----------
function renderGate() {
  app.innerHTML = `
  <div class="gate">
    <div class="gate-bg" aria-hidden="true"></div>
    <form class="gate-card" id="gate" novalidate>
      ${markSvg}
      <h1>Granite Financial</h1>
      <p>Enter the passcode from your leader to continue.</p>
      <label class="sr-only" for="gate-pass">Passcode</label>
      <input class="input" id="gate-pass" name="passcode" type="password" placeholder="Passcode" autocomplete="off" autofocus>
      <div class="form-error" hidden></div>
      <button class="btn btn-dark btn-block" type="submit">Continue</button>
    </form>
  </div>`;
  const f = $('#gate');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const eb = $('.form-error', f), btn = $('button', f);
    eb.hidden = true; btn.disabled = true;
    try {
      const r = await fetch('/api/gate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passcode: f.passcode.value }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Something went wrong.');
      localStorage.setItem('gs_gate', d.token);
      boot();
    } catch (er) { eb.textContent = er.message; eb.hidden = false; btn.disabled = false; f.passcode.select(); }
  };
}

async function boot() {
  if (localStorage.getItem('gs_large')) document.documentElement.classList.add('large');
  try {
    S.content = await api('/content');
    if (S.token) { try { await api('/me'); } catch (e) { if (e.data?.gate) return; signOutLocal(); } }
  } catch (e) {
    if (e.data?.gate) return; // passcode screen is showing
    app.innerHTML = '<div class="center-load">The academy is temporarily unavailable. Please refresh in a moment.</div>';
    return;
  }
  render();
}
boot();
