// Granite Financial — The Granite Standard agent academy.
// Cloudflare Worker: serves the static site from /public and the JSON API below.
// Storage: one KV namespace bound as DB.

import { DEFAULT_CONTENT, DEFAULT_SETTINGS } from './content.js';

const SESSION_TTL = 60 * 60 * 24 * 30; // 30 days
const ADMIN_TTL = 60 * 60 * 12; // 12 hours
const LESSON_COUNT = 10;

// ---------- helpers ----------
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
  });
const err = (status, message, extra = {}) => json({ error: message, ...extra }, status);
const now = () => new Date().toISOString();
const rid = (bytes = 16) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
const clean = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const normEmail = (e) => clean(e, 254).toLowerCase();

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
async function body(req) {
  try { return await req.json(); } catch { return {}; }
}
const fmtDur = (ms) => {
  const s = Math.round((ms || 0) / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}h ${m}m ${sec}s` : m ? `${m}m ${sec}s` : `${sec}s`;
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- storage ----------
async function getContent(env) {
  return (await env.DB.get('content', 'json')) || DEFAULT_CONTENT;
}
async function getSettings(env) {
  return { ...DEFAULT_SETTINGS, ...((await env.DB.get('settings', 'json')) || {}) };
}
const getAgent = (env, id) => env.DB.get(`agent:${id}`, 'json');
const putAgent = (env, a) => env.DB.put(`agent:${a.id}`, JSON.stringify(a));

async function audit(env, actor, action, detail = {}, agent = null) {
  const entry = { at: now(), actor, action, detail };
  if (agent) {
    agent.audit = agent.audit || [];
    agent.audit.push(entry);
    if (agent.audit.length > 500) agent.audit = agent.audit.slice(-500);
  }
  await env.DB.put(`audit:${entry.at}:${rid(4)}`, JSON.stringify({ ...entry, agentId: agent?.id || null }), {
    expirationTtl: 60 * 60 * 24 * 365 * 3
  });
}

async function sessionAgent(req, env) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const id = await env.DB.get(`sess:${await sha256(token)}`);
  return id ? getAgent(env, id) : null;
}
async function isAdmin(req, env) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return false;
  return !!(await env.DB.get(`adm:${await sha256(token)}`));
}
async function newSession(env, agentId) {
  const token = rid(24);
  await env.DB.put(`sess:${await sha256(token)}`, agentId, { expirationTtl: SESSION_TTL });
  return token;
}

// ---------- progress / gating ----------
function lessonState(agent, n) {
  return agent.lessons?.[n] || {};
}
function lessonsDone(agent) {
  let c = 0;
  for (let i = 1; i <= LESSON_COUNT; i++) if (lessonState(agent, i).ack) c++;
  return c;
}
const allLessonsDone = (a) => lessonsDone(a) === LESSON_COUNT;
const finalAcksDone = (a) => !!(a.finalAcks?.operating && a.finalAcks?.discord);
const examUnlocked = (a) => allLessonsDone(a) && finalAcksDone(a);

function publicAgent(a) {
  const lessons = {};
  for (let i = 1; i <= LESSON_COUNT; i++) {
    const l = lessonState(a, i);
    lessons[i] = {
      checkPassed: !!l.checkPassedAt,
      blocksSeen: l.blocksSeen || 0,
      acked: !!l.ack,
      ackAt: l.ack?.at || null,
      activeMs: l.activeMs || 0,
      elapsedMs: l.elapsedMs || 0
    };
  }
  const lastDelivery = a.upline?.deliveries?.slice(-1)[0] || null;
  return {
    id: a.id, name: a.name, firstName: a.firstName, email: a.email, phone: a.phone, dateJoined: a.dateJoined,
    lessons,
    lessonsDone: lessonsDone(a),
    finalAcks: { operating: a.finalAcks?.operating?.at || null, discord: a.finalAcks?.discord?.at || null },
    examUnlocked: examUnlocked(a),
    attempts: (a.attempts || []).map((t) => ({ at: t.at, score: t.score, total: t.total })),
    passedAt: a.passedAt || null,
    upline: a.upline ? { email: a.upline.email, name: a.upline.name || null, verified: !!a.upline.verified, status: lastDelivery?.status || null, lastError: lastDelivery?.status === 'sent' ? null : lastDelivery?.error || null } : null,
    completedAt: a.completedAt || null
  };
}

// ---------- reports ----------
function engagementFlags(agent, settings) {
  const flags = [];
  for (let i = 1; i <= LESSON_COUNT; i++) {
    const l = lessonState(agent, i);
    if (!l.ack) continue;
    if ((l.activeMs || 0) < settings.minActiveSecondsPerLesson * 1000)
      flags.push(`Lesson ${i}: brief active time (${fmtDur(l.activeMs)})`);
    if ((l.rapidContinues || 0) >= 3) flags.push(`Lesson ${i}: repeated rapid navigation (${l.rapidContinues} quick advances)`);
  }
  return flags;
}
function totals(agent) {
  let active = 0, elapsed = 0, hidden = 0, idle = 0;
  for (let i = 1; i <= LESSON_COUNT; i++) {
    const l = lessonState(agent, i);
    active += l.activeMs || 0; elapsed += l.elapsedMs || 0; hidden += l.hiddenMs || 0; idle += l.idleMs || 0;
  }
  return { active, elapsed, hidden, idle, inactive: hidden + idle };
}
const fmtET = (iso) => iso ? new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' }) + ' ET' : '—';

function buildReport(agent, content, settings, origin) {
  const t = totals(agent);
  const flags = engagementFlags(agent, settings);
  const attempts = agent.attempts || [];
  const passing = attempts.find((x) => x.score === x.total);
  const row = (k, v) => `<tr><td style="padding:10px 14px;border:1px solid #dfe5ee;background:#f4f7fb;font-weight:600;width:200px;vertical-align:top">${esc(k)}</td><td style="padding:10px 14px;border:1px solid #dfe5ee">${v}</td></tr>`;
  const lessonRows = content.lessons.map((ls) => {
    const l = lessonState(agent, ls.id);
    return `Lesson ${ls.id} — ${esc(ls.title)}: ${fmtDur(l.activeMs)} active / ${fmtDur(l.elapsedMs)} elapsed`;
  }).join('<br>');
  const sigRows = [
    ...content.lessons.map((ls) => {
      const a = lessonState(agent, ls.id).ack;
      return `L${ls.id}: ${a ? `${esc(a.initials)} · ${esc(a.signature)} · ${fmtET(a.at)}` : 'missing'}`;
    }),
    `Operating Standard: ${agent.finalAcks?.operating ? `${esc(agent.finalAcks.operating.fullName)} · ${fmtET(agent.finalAcks.operating.at)}` : 'missing'}`,
    `Discord Standard: ${agent.finalAcks?.discord ? `${esc(agent.finalAcks.discord.initials)} · ${fmtET(agent.finalAcks.discord.at)}` : 'missing'}`
  ].join('<br>');
  const prev = attempts.map((x, i) => `#${i + 1}: ${x.score}/${x.total}`).join(', ');
  const completion = passing?.at || agent.passedAt;
  const html = `<!doctype html><html><body style="margin:0;background:#eef2f7;font-family:Arial,Helvetica,sans-serif;color:#13233d">
<div style="max-width:720px;margin:0 auto;padding:28px 16px">
<div style="background:#0f2340;color:#fff;padding:22px 26px;border-top:4px solid #b3262f">
<div style="font-size:12px;letter-spacing:2px;opacity:.75">GRANITE FINANCIAL</div>
<div style="font-size:22px;font-weight:700;margin-top:4px">The Granite Standard — Completion Report</div></div>
<div style="background:#fff;padding:22px 26px">
<table style="border-collapse:collapse;width:100%;font-size:14px">
${row('Agent', `${esc(agent.name)}<br>${esc(agent.email)}<br>Agent ID: ${esc(agent.id)}`)}
${row('Upline', `${esc(agent.upline?.name || '—')} &lt;${esc(agent.upline?.email || '')}&gt; ${agent.upline?.verified ? '(verified directory match)' : '(agent-entered, confirmed twice)'}`)}
${row('Course version / completion', `${esc(content.version)} / ${fmtET(completion)} · ${esc(completion || '')} UTC`)}
${row('Assessment', `25/25 — PASS; ${attempts.length} attempt${attempts.length === 1 ? '' : 's'}; previous scores: ${esc(prev)}`)}
${row('Signed acknowledgments', `<span style="font-size:13px">${sigRows}</span>`)}
${row('Time in each lesson', `<span style="font-size:13px">${lessonRows}</span>`)}
${row('Totals', `Total active ${fmtDur(t.active)}; total elapsed ${fmtDur(t.elapsed)}; inactive ${fmtDur(t.inactive)} (tab hidden ${fmtDur(t.hidden)}, idle ${fmtDur(t.idle)})`)}
${row('Engagement review', flags.length ? `Review suggested:<br>${flags.map(esc).join('<br>')}` : 'No review indicators.')}
${row('Report access', `<a href="${origin}/admin.html#agent=${esc(agent.id)}" style="color:#1d4f91">Open the secure admin record</a> (admin sign-in required)`)}
</table>
<p style="font-size:12px;color:#5b6b82;margin-top:18px">Timing figures are review indicators, not proof of comprehension or of misconduct. Signatures and quiz scores document acknowledgment and demonstrated knowledge; they do not impose working hours or amend any agreement.</p>
</div></div></body></html>`;
  const text = `The Granite Standard — Completion Report\nAgent: ${agent.name} <${agent.email}> (${agent.id})\nUpline: ${agent.upline?.email}\nCourse version: ${content.version}\nAssessment: 25/25 PASS, ${attempts.length} attempt(s): ${prev}\nTotal active ${fmtDur(t.active)}, elapsed ${fmtDur(t.elapsed)}, inactive ${fmtDur(t.inactive)}\nEngagement review: ${flags.length ? flags.join('; ') : 'none'}\nAdmin record: ${origin}/admin.html#agent=${agent.id}`;
  return { subject: `Granite Financial — The Granite Standard Completion: ${agent.name}`, html, text };
}

async function sendEmail(env, to, report, copyTo = []) {
  if (env.MAIL_MODE === 'log') {
    console.log('[MAIL_MODE=log] would send to', to, 'bcc', copyTo, report.subject);
    return { ok: true, id: `log-${rid(6)}`, provider: 'log' };
  }
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) {
    return { ok: false, error: 'Email provider is not configured (set RESEND_API_KEY and MAIL_FROM).' };
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.MAIL_FROM, to: [to], subject: report.subject, html: report.html, text: report.text,
        ...(copyTo.length ? { bcc: copyTo } : {})
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: `Provider error ${res.status}: ${data.message || data.name || 'unknown'}` };
    return { ok: true, id: data.id, provider: 'resend' };
  } catch (e) {
    return { ok: false, error: `Network error: ${e.message}` };
  }
}

async function deliver(env, agent, origin, actor) {
  const content = await getContent(env);
  const settings = await getSettings(env);
  const report = buildReport(agent, content, settings, origin);
  const copyTo = [...new Set([...(settings.reportCopyTo || []), ...(env.MAIL_BCC ? [env.MAIL_BCC] : [])].map(normEmail).filter((e) => emailOk(e) && e !== agent.upline.email))];
  const result = await sendEmail(env, agent.upline.email, report, copyTo);
  const d = { at: now(), to: agent.upline.email, copyTo, status: result.ok ? 'sent' : 'failed', error: result.error || null, providerId: result.id || null, by: actor };
  agent.upline.deliveries = agent.upline.deliveries || [];
  agent.upline.deliveries.push(d);
  if (result.ok && !agent.completedAt) agent.completedAt = d.at;
  if (!result.ok) {
    await env.DB.put(`alert:${agent.id}`, JSON.stringify({ agentId: agent.id, name: agent.name, at: d.at, error: d.error }));
  } else {
    await env.DB.delete(`alert:${agent.id}`);
  }
  await audit(env, actor, result.ok ? 'upline_report_sent' : 'upline_report_failed', { to: d.to, error: d.error }, agent);
  return d;
}

// ---------- agent API ----------
// ---------- site passcode gate ----------
// The passcode leaders hand out. Set in the dashboard (Settings) or with the SITE_PASSCODE secret.
// When neither is set, the academy is open.
async function gatePasscode(env) {
  const s = await getSettings(env);
  return s.sitePasscode || env.SITE_PASSCODE || '';
}
const gateToken = (passcode) => sha256(`granite-gate:${passcode}`);
async function gateOk(req, env) {
  const pass = await gatePasscode(env);
  if (!pass) return true;
  return safeEqual(req.headers.get('x-gate') || '', await gateToken(pass));
}

async function handleApi(req, env, url) {
  const path = url.pathname.replace(/^\/api/, '');
  const method = req.method;
  const origin = env.PUBLIC_ORIGIN || url.origin;

  if (path === '/gate' && method === 'POST') {
    const pass = await gatePasscode(env);
    if (!pass) return json({ token: '' });
    const ip = req.headers.get('cf-connecting-ip') || 'local';
    const key = `gatefail:${await sha256(ip)}`;
    const fails = Number(await env.DB.get(key)) || 0;
    if (fails >= 10) return err(429, 'Too many attempts. Wait 15 minutes and try again.');
    const b = await body(req);
    if (!safeEqual(await sha256(String(b.passcode || '').trim()), await sha256(pass))) {
      await env.DB.put(key, String(fails + 1), { expirationTtl: 900 });
      return err(401, 'That passcode is not correct. Check with your leader.');
    }
    return json({ token: await gateToken(pass) });
  }
  if (!(await gateOk(req, env))) return err(403, 'Enter the passcode from your leader to continue.', { gate: true });

  if (path === '/content' && method === 'GET') {
    const c = await getContent(env);
    const s = await getSettings(env);
    return json({
      version: c.version, links: c.links, finalAcks: c.finalAcks,
      lessons: c.lessons, // knowledge checks are practice, not the assessment
      examCount: c.exam.length,
      tracking: { idleTimeoutSeconds: s.idleTimeoutSeconds, rapidContinueSeconds: s.rapidContinueSeconds }
    });
  }

  if (path === '/register' && method === 'POST') {
    const b = await body(req);
    const firstName = clean(b.firstName, 60), lastName = clean(b.lastName, 60);
    const email = normEmail(b.email), phone = clean(b.phone, 30), dateJoined = clean(b.dateJoined, 10);
    if (!firstName || !lastName) return err(400, 'Enter your first and last name.');
    if (!emailOk(email)) return err(400, 'Enter a valid email address.');
    if (phone.replace(/\D/g, '').length < 10) return err(400, 'Enter a valid phone number.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateJoined)) return err(400, 'Enter the date you joined.');
    if (await env.DB.get(`email:${email}`)) return err(409, 'That email is already registered. Sign in with your access code instead.');
    const id = `GF-${rid(4).toUpperCase()}`;
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    const content = await getContent(env);
    const agent = {
      id, firstName, lastName, name: `${firstName} ${lastName}`, email, phone, dateJoined,
      codeHash: await sha256(`${id}:${code}`), createdAt: now(), courseVersion: content.version,
      lessons: {}, finalAcks: {}, attempts: [], audit: []
    };
    await audit(env, id, 'registered', { email }, agent);
    await putAgent(env, agent);
    await env.DB.put(`email:${email}`, id);
    const token = await newSession(env, id);
    return json({ token, accessCode: code, agent: publicAgent(agent) });
  }

  if (path === '/login' && method === 'POST') {
    const b = await body(req);
    const email = normEmail(b.email), code = clean(b.code, 6);
    const id = await env.DB.get(`email:${email}`);
    const agent = id && (await getAgent(env, id));
    if (!agent || !safeEqual(agent.codeHash, await sha256(`${agent.id}:${code}`))) return err(401, 'Email or access code is incorrect.');
    await audit(env, agent.id, 'signed_in', {}, agent);
    await putAgent(env, agent);
    return json({ token: await newSession(env, agent.id), agent: publicAgent(agent) });
  }

  // Everything below needs a signed-in agent.
  const agent = await sessionAgent(req, env);
  if (!agent) return err(401, 'Please sign in.');

  if (path === '/logout' && method === 'POST') {
    const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    await env.DB.delete(`sess:${await sha256(token)}`);
    return json({ ok: true });
  }

  if (path === '/me' && method === 'GET') return json({ agent: publicAgent(agent) });

  const canOpenLesson = (n) => n === 1 || !!lessonState(agent, n - 1).ack;

  // Time tracking: client sends deltas since its last flush.
  if (path === '/track' && method === 'POST') {
    const b = await body(req);
    const n = Number(b.lesson);
    if (!(n >= 1 && n <= LESSON_COUNT) || !canOpenLesson(n)) return err(400, 'Invalid lesson.');
    const cap = (v) => Math.max(0, Math.min(Number(v) || 0, 5 * 60 * 1000)); // cap a single flush at 5 min
    agent.lessons[n] = agent.lessons[n] || {};
    const l = agent.lessons[n];
    l.firstOpenedAt = l.firstOpenedAt || now();
    l.lastSeenAt = now();
    l.activeMs = (l.activeMs || 0) + cap(b.activeMs);
    l.elapsedMs = (l.elapsedMs || 0) + cap(b.elapsedMs);
    l.hiddenMs = (l.hiddenMs || 0) + cap(b.hiddenMs);
    l.idleMs = (l.idleMs || 0) + cap(b.idleMs);
    l.rapidContinues = (l.rapidContinues || 0) + Math.min(Number(b.rapidContinues) || 0, 50);
    if (Number.isInteger(b.blocksSeen)) l.blocksSeen = Math.max(l.blocksSeen || 0, Math.min(b.blocksSeen, 100));
    l.events = l.events || [];
    for (const e of (Array.isArray(b.events) ? b.events.slice(0, 40) : [])) {
      l.events.push({ type: clean(e.type, 40), at: clean(e.at, 30), block: Number.isInteger(e.block) ? e.block : undefined });
    }
    if (l.events.length > 400) l.events = l.events.slice(-400);
    await putAgent(env, agent);
    return json({ ok: true });
  }

  if (path === '/check' && method === 'POST') {
    const b = await body(req);
    const n = Number(b.lesson);
    if (!(n >= 1 && n <= LESSON_COUNT) || !canOpenLesson(n)) return err(400, 'Invalid lesson.');
    const content = await getContent(env);
    const lesson = content.lessons.find((x) => x.id === n);
    agent.lessons[n] = agent.lessons[n] || {};
    const l = agent.lessons[n];
    l.checkAttempts = (l.checkAttempts || 0) + 1;
    const correct = Number(b.choice) === lesson.check.answer;
    if (correct && !l.checkPassedAt) l.checkPassedAt = now();
    await putAgent(env, agent);
    return json({ correct, explain: lesson.check.explain });
  }

  if (path === '/ack' && method === 'POST') {
    const b = await body(req);
    const n = Number(b.lesson);
    if (!(n >= 1 && n <= LESSON_COUNT) || !canOpenLesson(n)) return err(400, 'Complete the previous lesson first.');
    const content = await getContent(env);
    const lesson = content.lessons.find((x) => x.id === n);
    const l = (agent.lessons[n] = agent.lessons[n] || {});
    if (!l.checkPassedAt) return err(400, 'Answer the knowledge check first.');
    if ((l.blocksSeen || 0) < lesson.blocks.length) return err(400, 'Read every section of this lesson first.');
    const initials = clean(b.initials, 5).toUpperCase(), signature = clean(b.signature, 120);
    if (!/^[A-Z]{2,4}$/.test(initials)) return err(400, 'Enter your initials (2–4 letters).');
    if (signature.length < 3) return err(400, 'Type your full name as your electronic signature.');
    if (b.checked !== true) return err(400, 'Check the box to confirm you reviewed this section.');
    if (l.ack) return json({ ok: true, agent: publicAgent(agent) });
    l.ack = {
      initials, signature, checked: true, statement: 'I have reviewed and understand this section.',
      at: now(), courseVersion: content.version, sectionId: `lesson-${n}`,
      activeMsAtAck: l.activeMs || 0, elapsedMsAtAck: l.elapsedMs || 0,
      userAgent: clean(req.headers.get('user-agent'), 200)
    };
    await audit(env, agent.id, 'lesson_acknowledged', { lesson: n, initials }, agent);
    await putAgent(env, agent);
    return json({ ok: true, agent: publicAgent(agent) });
  }

  if (path === '/final-ack' && method === 'POST') {
    if (!allLessonsDone(agent)) return err(403, 'Finish and sign all 10 lessons first.');
    const b = await body(req);
    const content = await getContent(env);
    const signature = clean(b.signature, 120);
    if (b.checked !== true) return err(400, 'Check the box to confirm.');
    if (signature.length < 3) return err(400, 'Type your full name as your electronic signature.');
    if (b.type === 'operating') {
      const fullName = clean(b.fullName, 120);
      if (fullName.length < 3) return err(400, 'Enter your full name.');
      if (!agent.finalAcks.operating) {
        agent.finalAcks.operating = { fullName, signature, at: now(), courseVersion: content.version, text: content.finalAcks.operating.text };
        await audit(env, agent.id, 'operating_standard_acknowledged', {}, agent);
      }
    } else if (b.type === 'discord') {
      if (!agent.finalAcks.operating) return err(400, 'Sign the Operating Standard acknowledgment first.');
      const initials = clean(b.initials, 5).toUpperCase();
      if (!/^[A-Z]{2,4}$/.test(initials)) return err(400, 'Enter your initials (2–4 letters).');
      if (!agent.finalAcks.discord) {
        agent.finalAcks.discord = { initials, signature, at: now(), courseVersion: content.version, text: content.finalAcks.discord.text };
        await audit(env, agent.id, 'discord_standard_acknowledged', {}, agent);
      }
    } else return err(400, 'Unknown acknowledgment.');
    await putAgent(env, agent);
    return json({ ok: true, agent: publicAgent(agent) });
  }

  if (path === '/exam' && method === 'GET') {
    if (!examUnlocked(agent)) return err(403, 'The assessment unlocks after all lesson signatures and both final acknowledgments.');
    const content = await getContent(env);
    const questions = shuffle(content.exam).map((q) => ({
      id: q.id, kind: q.kind, tag: q.tag, prompt: q.prompt,
      // keep True/False in order; shuffle other options
      options: (q.kind === 'single' && Object.keys(q.options).length === 2 ? Object.entries(q.options) : shuffle(Object.entries(q.options)))
        .map(([key, text]) => ({ key, text }))
    }));
    await audit(env, agent.id, 'exam_started', {}, agent);
    await putAgent(env, agent);
    return json({ questions });
  }

  if (path === '/exam/submit' && method === 'POST') {
    if (!examUnlocked(agent)) return err(403, 'The assessment is locked.');
    const b = await body(req);
    const answers = b.answers && typeof b.answers === 'object' ? b.answers : {};
    const content = await getContent(env);
    const results = content.exam.map((q) => {
      const given = Array.isArray(answers[q.id]) ? [...new Set(answers[q.id].map(String))].sort() : [];
      const correct = given.length === q.answer.length && [...q.answer].sort().every((k, i) => k === given[i]);
      return { id: q.id, given, correct };
    });
    const score = results.filter((r) => r.correct).length;
    const attempt = { at: now(), score, total: content.exam.length, courseVersion: content.version, answers: results };
    agent.attempts.push(attempt);
    const passed = score === content.exam.length;
    if (passed && !agent.passedAt) agent.passedAt = attempt.at;
    await audit(env, agent.id, 'exam_submitted', { score, total: attempt.total }, agent);
    await putAgent(env, agent);
    const lessonTitle = (n) => content.lessons.find((l) => l.id === n)?.title || '';
    return json({
      score, total: attempt.total, passed, attemptNumber: agent.attempts.length,
      // Remediation: explain the standard and link the lesson. Never reveal the letter key.
      missed: results.filter((r) => !r.correct).map((r) => {
        const q = content.exam.find((x) => x.id === r.id);
        return { id: q.id, prompt: q.prompt, explain: q.explain, lessons: q.lesson.map((n) => ({ id: n, title: lessonTitle(n) })) };
      }),
      agent: publicAgent(agent)
    });
  }

  if (path === '/upline/lookup' && method === 'POST') {
    const b = await body(req);
    const settings = await getSettings(env);
    const email = normEmail(b.email);
    const match = settings.uplineDirectory.find((u) => normEmail(u.email) === email);
    return json({ match: match ? { name: match.name, email: match.email } : null, requireDirectory: settings.requireDirectory });
  }

  if (path === '/upline' && method === 'POST') {
    if (!agent.passedAt) return err(403, 'Pass the assessment first.');
    const b = await body(req);
    const email = normEmail(b.email), confirm = normEmail(b.confirm);
    if (!emailOk(email)) return err(400, 'Enter a valid upline email address.');
    if (email !== confirm) return err(400, 'The two email addresses do not match.');
    if (email === agent.email) return err(400, 'Enter your upline’s email, not your own.');
    if (b.consent !== true) return err(400, 'Confirm that you consent to sending your results.');
    const settings = await getSettings(env);
    const match = settings.uplineDirectory.find((u) => normEmail(u.email) === email);
    if (settings.requireDirectory && !match) return err(400, 'That email is not in the approved upline directory. Check with your upline for the right address.');
    if (agent.upline?.deliveries?.some((d) => d.status === 'sent')) return err(409, 'Your results were already delivered.');
    agent.upline = { ...(agent.upline || {}), email, name: match?.name || clean(b.name, 120) || null, verified: !!match, consentAt: now(), deliveries: agent.upline?.deliveries || [] };
    await audit(env, agent.id, 'upline_entered', { email, verified: !!match }, agent);
    const d = await deliver(env, agent, origin, agent.id);
    await putAgent(env, agent);
    return json({ delivery: { status: d.status, error: d.error, to: d.to }, agent: publicAgent(agent) });
  }

  if (path === '/upline/retry' && method === 'POST') {
    if (!agent.passedAt || !agent.upline) return err(400, 'Nothing to retry.');
    if (agent.upline.deliveries?.some((d) => d.status === 'sent')) return json({ delivery: { status: 'sent' }, agent: publicAgent(agent) });
    const d = await deliver(env, agent, origin, agent.id);
    await putAgent(env, agent);
    return json({ delivery: { status: d.status, error: d.error, to: d.to }, agent: publicAgent(agent) });
  }

  return err(404, 'Not found');
}

// ---------- admin API ----------
async function listAgents(env) {
  const ids = [];
  let cursor;
  do {
    const page = await env.DB.list({ prefix: 'agent:', cursor });
    ids.push(...page.keys.map((k) => k.name.slice(6)));
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  const agents = await Promise.all(ids.map((id) => getAgent(env, id)));
  return agents.filter(Boolean).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}
function adminSummary(a, settings) {
  const t = totals(a);
  const last = a.upline?.deliveries?.slice(-1)[0];
  return {
    id: a.id, name: a.name, email: a.email, phone: a.phone, dateJoined: a.dateJoined, createdAt: a.createdAt,
    lessonsDone: lessonsDone(a), finalAcks: finalAcksDone(a), attempts: (a.attempts || []).length,
    bestScore: Math.max(0, ...(a.attempts || []).map((x) => x.score)), passedAt: a.passedAt || null,
    uplineEmail: a.upline?.email || null, uplineVerified: !!a.upline?.verified, deliveryStatus: last?.status || null,
    completedAt: a.completedAt || null, activeMs: t.active, elapsedMs: t.elapsed, inactiveMs: t.inactive,
    flags: engagementFlags(a, settings).length
  };
}
const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s;
};

async function handleAdmin(req, env, url) {
  const path = url.pathname.replace(/^\/api\/admin/, '');
  const method = req.method;
  const origin = env.PUBLIC_ORIGIN || url.origin;

  if (path === '/login' && method === 'POST') {
    const b = await body(req);
    if (!env.ADMIN_PASSWORD) return err(500, 'ADMIN_PASSWORD is not configured on the server.');
    if (!safeEqual(await sha256(String(b.password || '')), await sha256(env.ADMIN_PASSWORD))) {
      await audit(env, 'admin', 'admin_login_failed');
      return err(401, 'Incorrect password.');
    }
    const token = rid(24);
    await env.DB.put(`adm:${await sha256(token)}`, '1', { expirationTtl: ADMIN_TTL });
    await audit(env, 'admin', 'admin_login');
    return json({ token });
  }
  if (!(await isAdmin(req, env))) return err(401, 'Admin sign-in required.');

  const settings = await getSettings(env);

  if (path === '/agents' && method === 'GET') {
    const agents = await listAgents(env);
    return json({ agents: agents.map((a) => adminSummary(a, settings)) });
  }
  let m = path.match(/^\/agents\/([\w-]+)$/);
  if (m && method === 'GET') {
    const a = await getAgent(env, m[1]);
    if (!a) return err(404, 'Agent not found');
    const content = await getContent(env);
    const { codeHash, ...safe } = a;
    return json({ agent: safe, summary: adminSummary(a, settings), flags: engagementFlags(a, settings), totals: totals(a), lessonTitles: content.lessons.map((l) => ({ id: l.id, title: l.title })) });
  }
  m = path.match(/^\/agents\/([\w-]+)\/resend$/);
  if (m && method === 'POST') {
    const a = await getAgent(env, m[1]);
    if (!a?.upline || !a.passedAt) return err(400, 'This agent has no passing result with an upline yet.');
    const d = await deliver(env, a, origin, 'admin');
    await putAgent(env, a);
    return json({ delivery: d });
  }
  m = path.match(/^\/agents\/([\w-]+)\/report$/);
  if (m && method === 'GET') {
    const a = await getAgent(env, m[1]);
    if (!a) return err(404, 'Agent not found');
    const r = buildReport(a, await getContent(env), settings, origin);
    return new Response(r.html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }
  m = path.match(/^\/agents\/([\w-]+)\/reset-code$/);
  if (m && method === 'POST') {
    const a = await getAgent(env, m[1]);
    if (!a) return err(404, 'Agent not found');
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    a.codeHash = await sha256(`${a.id}:${code}`);
    await audit(env, 'admin', 'access_code_reset', {}, a);
    await putAgent(env, a);
    return json({ accessCode: code });
  }

  if (path === '/alerts' && method === 'GET') {
    const page = await env.DB.list({ prefix: 'alert:' });
    const alerts = await Promise.all(page.keys.map((k) => env.DB.get(k.name, 'json')));
    return json({ alerts: alerts.filter(Boolean) });
  }

  if (path === '/audit' && method === 'GET') {
    const page = await env.DB.list({ prefix: 'audit:' });
    const keys = page.keys.slice(-300).reverse();
    const entries = await Promise.all(keys.map((k) => env.DB.get(k.name, 'json')));
    return json({ entries: entries.filter(Boolean) });
  }

  if (path === '/export.csv' && method === 'GET') {
    const agents = await listAgents(env);
    const head = ['Agent ID', 'Name', 'Email', 'Phone', 'Date joined', 'Registered', 'Lessons signed', 'Final acks', 'Attempts', 'Best score', 'Passed at', 'Upline email', 'Upline verified', 'Delivery status', 'Completed at', 'Active (min)', 'Elapsed (min)', 'Inactive (min)', 'Review flags',
      ...Array.from({ length: LESSON_COUNT }, (_, i) => [`L${i + 1} active (s)`, `L${i + 1} elapsed (s)`, `L${i + 1} signed at`]).flat()];
    const rows = agents.map((a) => {
      const s = adminSummary(a, settings);
      return [s.id, s.name, s.email, s.phone, s.dateJoined, s.createdAt, s.lessonsDone, s.finalAcks ? 'yes' : 'no', s.attempts, s.bestScore, s.passedAt, s.uplineEmail, s.uplineVerified ? 'yes' : 'no', s.deliveryStatus, s.completedAt,
        (s.activeMs / 60000).toFixed(1), (s.elapsedMs / 60000).toFixed(1), (s.inactiveMs / 60000).toFixed(1), s.flags,
        ...Array.from({ length: LESSON_COUNT }, (_, i) => { const l = lessonState(a, i + 1); return [Math.round((l.activeMs || 0) / 1000), Math.round((l.elapsedMs || 0) / 1000), l.ack?.at || '']; }).flat()];
    });
    await audit(env, 'admin', 'export_csv', { count: rows.length });
    return new Response([head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n'), {
      headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="granite-standard-${now().slice(0, 10)}.csv"` }
    });
  }
  if (path === '/export.json' && method === 'GET') {
    const agents = (await listAgents(env)).map(({ codeHash, ...a }) => a);
    await audit(env, 'admin', 'export_json', { count: agents.length });
    return new Response(JSON.stringify({ exportedAt: now(), agents }, null, 2), {
      headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="granite-standard-${now().slice(0, 10)}.json"` }
    });
  }

  if (path === '/content' && method === 'GET') return json({ content: await getContent(env), isDefault: !(await env.DB.get('content')) });
  if (path === '/content' && method === 'PUT') {
    const b = await body(req);
    const c = b.content;
    const problem = validateContent(c);
    if (problem) return err(400, problem);
    const prev = await getContent(env);
    c.version = `${now().slice(0, 10).replace(/-/g, '.')}-${rid(2)}`;
    await env.DB.put('content', JSON.stringify(c));
    await env.DB.put(`content-history:${now()}`, JSON.stringify(prev));
    await audit(env, 'admin', 'content_updated', { from: prev.version, to: c.version });
    return json({ ok: true, version: c.version });
  }
  if (path === '/content' && method === 'DELETE') {
    await env.DB.delete('content');
    await audit(env, 'admin', 'content_reset_to_default');
    return json({ ok: true });
  }

  if (path === '/settings' && method === 'GET') return json({ settings, envPasscode: !!env.SITE_PASSCODE });
  if (path === '/settings' && method === 'PUT') {
    const b = await body(req);
    const s = b.settings || {};
    const dir = Array.isArray(s.uplineDirectory) ? s.uplineDirectory.map((u) => ({ name: clean(u.name, 120), email: normEmail(u.email) })).filter((u) => emailOk(u.email)) : [];
    const next = {
      uplineDirectory: dir, requireDirectory: !!s.requireDirectory,
      sitePasscode: clean(s.sitePasscode, 64),
      reportCopyTo: (Array.isArray(s.reportCopyTo) ? s.reportCopyTo : []).map(normEmail).filter(emailOk).slice(0, 10),
      minActiveSecondsPerLesson: Math.max(0, Math.min(3600, Number(s.minActiveSecondsPerLesson) || 0)),
      rapidContinueSeconds: Math.max(0, Math.min(60, Number(s.rapidContinueSeconds) || 0)),
      idleTimeoutSeconds: Math.max(15, Math.min(900, Number(s.idleTimeoutSeconds) || 60))
    };
    await env.DB.put('settings', JSON.stringify(next));
    await audit(env, 'admin', 'settings_updated', { directorySize: dir.length, requireDirectory: next.requireDirectory, passcodeChanged: next.sitePasscode !== settings.sitePasscode });
    return json({ settings: next });
  }

  return err(404, 'Not found');
}

function validateContent(c) {
  if (!c || typeof c !== 'object') return 'Content must be an object.';
  if (!Array.isArray(c.lessons) || c.lessons.length !== LESSON_COUNT) return `Content must have exactly ${LESSON_COUNT} lessons.`;
  for (const [i, l] of c.lessons.entries()) {
    if (l.id !== i + 1) return `Lesson ${i + 1} must have id ${i + 1}.`;
    if (!l.title || !Array.isArray(l.blocks) || !l.blocks.length) return `Lesson ${i + 1} needs a title and at least one block.`;
    if (!l.check || !Array.isArray(l.check.options) || !(l.check.answer >= 0 && l.check.answer < l.check.options.length)) return `Lesson ${i + 1} has an invalid knowledge check.`;
  }
  if (!c.finalAcks?.operating?.text || !c.finalAcks?.discord?.text) return 'Both final acknowledgment texts are required.';
  if (!Array.isArray(c.exam) || !c.exam.length) return 'The exam needs questions.';
  const ids = new Set();
  for (const q of c.exam) {
    if (!q.id || ids.has(q.id)) return `Duplicate or missing question id: ${q.id}`;
    ids.add(q.id);
    if (!q.prompt || !q.options || !Array.isArray(q.answer) || !q.answer.length) return `Question ${q.id} is incomplete.`;
    if (!q.answer.every((k) => k in q.options)) return `Question ${q.id} has an answer that is not one of its options.`;
    if (!Array.isArray(q.lesson)) return `Question ${q.id} needs a remediation lesson list.`;
  }
  return null;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/admin/')) return handleAdmin(req, env, url);
    if (url.pathname.startsWith('/api/')) {
      try { return await handleApi(req, env, url); } catch (e) { console.error(e); return err(500, 'Something went wrong. Please try again.'); }
    }
    return env.ASSETS.fetch(req);
  }
};
