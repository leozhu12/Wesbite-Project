# The Granite Standard — Granite Financial Agent Academy

The agent onboarding module from the *Granite Financial Integrated Agent Academy Website Build Specification*.
It's laid out like the Vault Academy portal (dark sidebar of steps, one focused column, numbered steps, action cards)
in Granite's navy / white / red branding, and it follows the spec's mandatory order:

1. **Register**: name, email, phone, date joined and a password (8+ characters), so they can resume on any device. **Forgot password?** emails a 1-hour reset link; leadership can also issue a temporary password that the agent must replace at next sign-in. Wrong passwords are limited to 10 per 15 minutes.
2. **Lessons 1–10, in order.** Each lesson shows one short block at a time with **Continue**, then a knowledge check, then initials, an "I have reviewed and understand" checkbox and an e-signature. The server records the date and time.
3. **Final acknowledgments**: the Operating Standard, then the separate Discord acknowledgment.
4. **25-question exam** (unlocks only after all 12 signatures): one question at a time, randomized order, **25/25 required**, unlimited retakes. Missed questions explain the standard and link back to the lesson. Grading happens on the server, and the answer key never reaches the browser.
5. **Upline email**: asked for only after passing. The agent enters it twice and gives consent. The upline is then verified (see *Upline verification* below) so results can't be routed to an arbitrary address.
6. **Automatic upline report** in the spec's template: per-lesson active/elapsed time, totals, signatures, attempts and engagement review notes. If sending fails, the agent sees a **Retry** and leadership gets an **alert**. The passing result is always kept.

Also included: active / elapsed / tab-hidden / idle time tracking per lesson (shown to the agent), optional **narration** (browser text-to-speech),
a larger-text toggle, mobile layout, and a **leadership dashboard** at `/admin.html`. The dashboard has agents, progress, signatures, attempt history,
delivery status with resend, CSV/JSON exports, an audit trail, a **course CMS** (edit lessons, acknowledgments, exam and answer key; publishing creates a new course version)
settings (site passcode, report copies, upline verification and directory, review thresholds) and **staff accounts with roles**.

## Stack
A Cloudflare Worker (`src/worker.js`) serves the static site in `public/` and a JSON API. Data lives in one KV namespace.
Email goes through [Resend](https://resend.com). There is no build step.

## Run locally
```bash
npm install
cp .dev.vars.example .dev.vars   # ADMIN_PASSWORD=change-me, MAIL_MODE=log (emails are logged, not sent)
npm run dev                      # http://localhost:8787  ·  admin: /admin.html
```

## Deploy
```bash
npx wrangler kv namespace create DB      # paste the id into wrangler.jsonc
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put RESEND_API_KEY
# set MAIL_FROM in wrangler.jsonc, e.g. "Granite Financial <academy@yourdomain.com>"
npm run deploy
```
**Or deploy from GitHub (Cloudflare Workers Builds):** Workers & Pages → Create → Connect GitHub → this repo.
Project name `granite-standard`, build command empty, deploy command `npx wrangler deploy`, production branch `main`.
Every push to `main` then rebuilds the site. Add `ADMIN_PASSWORD`, `RESEND_API_KEY` (and optionally `SITE_PASSCODE`)
under the Worker's **Settings → Variables and secrets** as type *Secret*. If builds fail within seconds, check
**Settings → Builds → API token** points at a valid token.
This project doesn't use preview builds: under **Settings → Builds → Previews Base**, keep *Builds for Preview branches* off
and set the **Preview command** to `echo skipped` (the default `npx wrangler preview` fails without a `previews` config).
The secret must be named exactly `SITE_PASSCODE` (not `SITE_PASSWORD`).

To mount it inside the main Granite Financial site, add a Worker route (e.g. `granitefinancial.com/academy/*`) or link to it from the main navigation.

## Site passcode

Like the Vault Academy cover screen, nothing loads until a visitor enters the
passcode their leader gave them. Set it either way:

- **Dashboard:** Leadership dashboard → Settings → *Site passcode* (takes effect
  immediately; changing it sends everyone back to the passcode screen once).
- **Secret:** `npx wrangler secret put SITE_PASSCODE` (used when the dashboard
  field is blank).

Leave both empty to turn the cover off. Wrong guesses are rate-limited
(10 per 15 minutes per visitor). The leadership dashboard has its own password
and is not behind the passcode. Local dev uses `granite` (see `.dev.vars.example`).

## Leadership roles
- **Owner**: signs in with the `ADMIN_PASSWORD` secret (email field left blank). Sees everything, including the Course CMS / answer key and Settings, and manages staff.
- **Owner** can also permanently delete an agent (dashboard → agent → Delete agent, type their name to confirm); the audit trail records it.
- **Manager**: own email + password. Agent records, resend reports, approve uplines, reset agent passwords, exports.
- **Viewer**: own email + password. Read-only: agents, delivery alerts, audit trail.

The owner adds staff under **Settings → Staff accounts**; each gets a one-time temporary password and changes it under **My password**.
Role changes and removals apply immediately. Staff passwords are stored as PBKDF2 hashes. Sign-in allows 10 wrong passwords per 15 minutes per visitor.
Only the owner sees which answer letters an agent picked (with right/wrong, those would reveal the key).

## Upline verification
Set under **Settings → Upline verification**:
- **Confirm by email** (default): an upline in the approved directory gets the report at once. Anyone else first gets an email with a
  link to confirm they're the agent's upline; the report is sent when they confirm (link valid 7 days, single use; opening the link
  only shows a button, so mail-app link scanners can't confirm by themselves). The agent can resend or change the address, and a
  manager or the owner can **Approve upline & send** from the agent's record.
- **Directory only**: only addresses in the directory are accepted.
- **No check**: send to the address the agent typed twice.

With `MAIL_MODE=log` (local testing) nothing is emailed, so the agent's screen offers a test-only button to play the upline's part.

## Who gets the emails
- Each agent's **upline** gets that agent's completion report automatically.
- **The business owner (your client)** can get a hidden copy (BCC) of every report. Add their address in the dashboard under **Settings → Send a copy of every completion report to**. You can change it any time without redeploying.
- `MAIL_FROM` is the sender address. It must be on a domain verified in your Resend account.

## Landing photo
The hero uses an illustrated Grand Teton range by default. Add a licensed photo at **`public/img/teton.jpg`** and it replaces the illustration automatically.

## Notes for review
- The spec's answer-key table skips **Q14**. It's set to **A (7:40 AM ET)**, which matches Lesson 3.
- The 10 per-lesson knowledge checks are new practice questions written for the "embedded knowledge checks" requirement. Edit them in the CMS.
- Per the spec's compliance note, IMO/carrier compliance and counsel should review the language before launch.
