# The Granite Standard — Granite Financial Agent Academy

The agent onboarding module from the *Granite Financial Integrated Agent Academy Website Build Specification*.
It's laid out like the Vault Academy portal (dark sidebar of steps, one focused column, numbered steps, action cards)
in Granite's navy / white / red branding, and it follows the spec's mandatory order:

1. **Register**: name, email, phone, date joined. The agent gets a 6-digit access code so they can resume on any device.
2. **Lessons 1–10, in order.** Each lesson shows one short block at a time with **Continue**, then a knowledge check, then initials, an "I have reviewed and understand" checkbox and an e-signature. The server records the date and time.
3. **Final acknowledgments**: the Operating Standard, then the separate Discord acknowledgment.
4. **25-question exam** (unlocks only after all 12 signatures): one question at a time, randomized order, **25/25 required**, unlimited retakes. Missed questions explain the standard and link back to the lesson. Grading happens on the server, and the answer key never reaches the browser.
5. **Upline email**: asked for only after passing. The agent enters it twice, gives consent, and can be checked against an optional approved upline directory.
6. **Automatic upline report** in the spec's template: per-lesson active/elapsed time, totals, signatures, attempts and engagement review notes. If sending fails, the agent sees a **Retry** and leadership gets an **alert**. The passing result is always kept.

Also included: active / elapsed / tab-hidden / idle time tracking per lesson (shown to the agent), optional **narration** (browser text-to-speech),
a larger-text toggle, mobile layout, and a **leadership dashboard** at `/admin.html`. The dashboard has agents, progress, signatures, attempt history,
delivery status with resend, CSV/JSON exports, an audit trail, a **course CMS** (edit lessons, acknowledgments, exam and answer key; publishing creates a new course version)
and settings (upline directory, review thresholds).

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
