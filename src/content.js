// Default course content for The Granite Standard.
// Lesson copy is taken from the Granite Financial Daily Operating Standard
// (supplied November 13, 2026). Admins can override all of this from the
// admin CMS; the override is stored in KV and bumps the course version.

const DISCORD = 'https://discord.gg/ky3gV8Y8ZC';
const TOOLKIT = 'https://myunitrust.com/insurance_toolkit';

export const DEFAULT_CONTENT = {
  version: '2026.12.21-1',
  links: { discord: DISCORD, toolkit: TOOLKIT },
  lessons: [
    {
      id: 1,
      short: 'Welcome & Culture',
      title: 'Welcome, Culture & Leadership Support',
      kicker: 'Lesson 1 of 10',
      summary: 'What the Granite Standard is, and what it is not.',
      blocks: [
        { type: 'text', html: '<p>Welcome to Granite Financial. Success in this business requires consistency, discipline, accountability, and a willingness to put in the work. The daily operating framework is recommended for agents who want to build momentum and productive habits.</p>' },
        { type: 'text', html: '<p>As an independent 1099 agent, you manage your own schedule and business activities. The structure described here is <strong>recommended, not required</strong>.</p>' },
        { type: 'text', html: '<p>Additional individualized mentorship from leadership and top producers is voluntary and discretionary. Leaders prioritize agents who demonstrate preparation, consistent effort, training participation, initiative, and engagement. If you choose not to follow the recommended structure or demonstrate consistent effort, you should not expect additional personal coaching or mentorship.</p>' },
        { type: 'callout', title: 'Essential support never goes away', html: '<p>Essential carrier, compliance, policyholder, and administrative support remains accessible through designated channels, regardless of optional working hours or participation. This guide does not change an existing independent-contractor agreement.</p>' },
        { type: 'motto', text: "The schedule is your choice. Additional mentorship is leadership's choice." }
      ],
      check: {
        prompt: 'Under the Granite Standard, the daily schedule is best described as…',
        options: ['A required shift every agent must work', 'A recommended structure that you choose whether to follow', 'Only for agents who are already top producers'],
        answer: 1,
        explain: 'You are an independent 1099 agent. The structure is recommended, not required — you manage your own schedule.'
      }
    },
    {
      id: 2,
      short: 'Morning Routine',
      title: 'Morning Routine',
      kicker: 'Lesson 2 of 10',
      summary: 'Arrive at the workstation energized, focused, and ready to produce.',
      blocks: [
        { type: 'text', html: '<p>Agents following the recommended <strong>8:00 AM Eastern</strong> dialing start can prepare approximately two hours beforehand. The goal is to arrive at the workstation energized, focused, and ready to produce.</p>' },
        { type: 'steps', items: [
          { title: 'Wake up early', html: 'Wake up approximately two hours before the suggested dialing block.' },
          { title: 'Move', html: 'Exercise, go to the gym, or take a walk.' },
          { title: 'Get ready', html: 'Eat breakfast, get ready, and eliminate distractions.' },
          { title: 'Focus', html: 'Prepare mentally for a focused production period.' }
        ] }
      ],
      check: {
        prompt: 'If you follow the suggested 8:00 AM ET dialing start, about how early does the routine suggest waking up?',
        options: ['About 15 minutes before', 'About two hours before', 'Right at 8:00 AM'],
        answer: 1,
        explain: 'The routine suggests waking approximately two hours before the dialing block so you can move, eat, get ready, and focus.'
      }
    },
    {
      id: 3,
      short: 'Setup & Discord Check-In',
      title: 'Morning Setup & Discord Check-In',
      kicker: 'Lesson 3 of 10',
      summary: 'Get your workstation and your head in place before the first dial.',
      blocks: [
        { type: 'schedule', rows: [
          { time: '7:40 AM ET', html: '<strong>Suggested workstation setup.</strong> Be seated, organize lead packs, sign in to the UniTrust Toolkit and necessary systems, and check phone, internet, and equipment.' },
          { time: '7:55 AM ET', html: '<strong>Suggested Discord check-in.</strong> Agents who choose to participate can join team co-working, use their camera, engage with peers, and prepare for the dialing block.' }
        ] },
        { type: 'link', title: 'Discord invitation', html: 'Join the team server for co-working and check-ins.', href: DISCORD, label: 'Join the Discord' },
        { type: 'motto', text: 'Prepare before production.' }
      ],
      check: {
        prompt: 'What is the suggested time for the optional Discord check-in?',
        options: ['7:40 AM ET', '7:55 AM ET', '11:00 AM ET'],
        answer: 1,
        explain: '7:40 AM ET is workstation setup; 7:55 AM ET is the suggested Discord check-in, right before the 8:00 AM dialing block.'
      }
    },
    {
      id: 4,
      short: 'Dialing Time & Questions',
      title: 'Money-Making Dialing Time & Question Priority',
      kicker: 'Lesson 4 of 10',
      summary: 'Protect the block that pays you — and know what can interrupt it.',
      blocks: [
        { type: 'text', html: '<p><strong>8:00–11:00 AM ET</strong> is the recommended prospecting block. This is time for calling leads, booking appointments, and building the business. Agents choose their own hours; this is a suggested focus practice.</p>' },
        { type: 'callout', title: 'During dialing', html: '<p>Questions directly related to an active call or immediate dialing situation may be raised in Discord. General questions, training questions, and nonurgent discussions should be saved until <strong>after both the dialing block and the 11:00 AM training session</strong>.</p>' },
        { type: 'callout', tone: 'red', title: 'Urgent exception', html: '<p>Urgent carrier, compliance, or policyholder matters must be directed promptly to the appropriate designated support channel. Leaders are also protecting production time and may not respond immediately to nonurgent questions.</p>' },
        { type: 'steps', items: [
          { title: 'Cut the noise', html: 'Eliminate unnecessary distractions and unrelated conversations.' },
          { title: 'Stay off the feed', html: 'Avoid social media, unnecessary breaks, and nonessential administrative work.' },
          { title: 'Dial', html: 'Focus on making calls, working leads, and booking appointments.' }
        ] },
        { type: 'motto', text: 'This is your money-making time. Protect it at all costs.' }
      ],
      check: {
        prompt: 'It is 9:30 AM and you have a general, nonurgent training question. When should you raise it?',
        options: ['Right away, in Discord', 'After the dialing block and the 11:00 AM training session', 'Never — training questions are not allowed'],
        answer: 1,
        explain: 'Only questions tied to an active call belong in the dialing block. Save general and training questions for after dialing and the 11 AM training.'
      }
    },
    {
      id: 5,
      short: 'Daily Training',
      title: 'Daily Training & Development',
      kicker: 'Lesson 5 of 10',
      summary: 'One hour a day, 11 AM Eastern, Monday through Saturday.',
      blocks: [
        { type: 'text', html: '<p>UniTrust and Forza provide training opportunities generally lasting about one hour, beginning at <strong>11:00 AM Eastern, Monday through Saturday</strong>. Attendance is encouraged for agents seeking to improve, but is not a mandatory shift.</p>' },
        { type: 'table', title: 'Training schedule (Eastern time)', head: ['Day / time', 'Training'], rows: [
          ['Monday · 11 AM ET', 'UniTrust'], ['Tuesday · 11 AM ET', 'Forza'], ['Wednesday · 11 AM ET', 'UniTrust'],
          ['Thursday · 11 AM ET', 'Forza'], ['Friday · 11 AM ET', 'UniTrust'], ['Saturday · 11 AM ET', 'UniTrust']
        ] },
        { type: 'text', html: '<p>For participating agents: keep cameras on when appropriate, remain muted when not speaking, take notes, and review available materials if a session is missed.</p>' },
        { type: 'toolkit', title: 'Finding Daily Training in the UniTrust Toolkit', html: 'Sign in, open the homepage, find <strong>Quick links</strong>, then select <strong>Daily Training</strong>.', href: TOOLKIT, label: 'Open the UniTrust Toolkit' }
      ],
      check: {
        prompt: 'Which statement about the 11 AM training is accurate?',
        options: ['It is a mandatory shift', 'It is encouraged for agents who want to improve, but not mandatory', 'It only happens on Fridays'],
        answer: 1,
        explain: 'Training runs Monday–Saturday at 11 AM ET. Attendance is encouraged, not a mandatory shift.'
      }
    },
    {
      id: 6,
      short: 'Post-Training Productivity',
      title: 'Post-Training Productivity',
      kicker: 'Lesson 6 of 10',
      summary: 'Take stock after training and decide your next move.',
      blocks: [
        { type: 'text', html: '<p>After training, evaluate your appointments booked. <strong>Ten appointments</strong> is a suggested productivity benchmark, not a required quota or an earnings guarantee.</p>' },
        { type: 'split', items: [
          { title: 'If 10 appointments are booked', html: 'Consider a 1–2 hour break, depending on when your first appointment begins, to eat, recharge, and prepare.' },
          { title: 'If fewer than 10 are booked', html: 'Consider continuing to dial and set appointments until you reach your personal goal.' }
        ] }
      ],
      check: {
        prompt: 'Ten appointments after training is…',
        options: ['A required daily quota', 'A suggested productivity benchmark', 'An earnings guarantee'],
        answer: 1,
        explain: 'Ten appointments is a suggested benchmark — not a quota and not a guarantee of earnings.'
      }
    },
    {
      id: 7,
      short: 'Afternoon Appointments',
      title: 'Afternoon Appointment Block',
      kicker: 'Lesson 7 of 10',
      summary: 'Run appointments — and never let a no-show waste the hour.',
      blocks: [
        { type: 'text', html: '<p><strong>2:00–7:00 PM ET</strong> is the recommended appointment window. Focus on running appointments, presenting appropriate solutions, following the sales process, closing business, and following up.</p>' },
        { type: 'callout', title: 'When a prospect no-shows', html: '<p>Pick up your lead pack, resume outreach, and attempt to generate an on-the-spot appointment rather than letting productive time go to waste.</p>' }
      ],
      check: {
        prompt: 'What is the afternoon block focused on?',
        options: ['Social media and admin catch-up', 'Running appointments, presenting solutions, closing, and following up', 'Waiting for leadership to assign work'],
        answer: 1,
        explain: 'The 2–7 PM ET window is for running appointments, presenting appropriate solutions, closing business, and following up.'
      }
    },
    {
      id: 8,
      short: 'Discord Standard',
      title: 'Discord & Team Communication Standard',
      kicker: 'Lesson 8 of 10',
      summary: 'Where the team talks — and what to expect if you are not there.',
      blocks: [
        { type: 'text', html: "<p>Discord is Granite Financial's primary platform for team communication, collaboration, training, and access to optional leadership mentorship. Agents determine their own working hours and whether to participate.</p>" },
        { type: 'text', html: '<p>Agents seeking real-time communication and additional personalized guidance are strongly encouraged to participate in Discord during their chosen working hours. If you are not active on Discord while working, you should not expect immediate responses or personalized assistance from leadership through other channels.</p>' },
        { type: 'callout', title: 'Coaching vs. essential support', html: '<p>Leaders prioritize discretionary one-on-one coaching for engaged, accessible, prepared agents who demonstrate initiative and consistent effort. Essential carrier, compliance, policyholder-related, and administrative assistance remains available through appropriate designated channels regardless of Discord participation.</p>' },
        { type: 'link', title: 'Join the team Discord', html: 'Primary platform for team communication and live collaboration.', href: DISCORD, label: 'Join the Discord' },
        { type: 'motto', text: 'You choose when you work. Leadership chooses when and how to provide additional personal mentorship.' }
      ],
      check: {
        prompt: 'You are working but not active on Discord. What should you expect?',
        options: ['Instant personalized coaching by text', 'No immediate personalized responses — but essential support remains available through designated channels', 'Loss of all carrier and compliance support'],
        answer: 1,
        explain: 'Discord is the primary team platform. Without it, do not expect immediate personalized help — but essential support is always available through designated channels.'
      }
    },
    {
      id: 9,
      short: 'Mentorship Boundaries',
      title: 'Leadership Mentorship & Support Boundaries',
      kicker: 'Lesson 9 of 10',
      summary: 'How leaders spend limited mentoring time.',
      blocks: [
        { type: 'text', html: '<p>Leadership and top producers choose how to allocate limited voluntary individual mentoring time. Agents who prepare, use available training, show initiative, and demonstrate consistent effort are prioritized for additional coaching.</p>' },
        { type: 'text', html: '<p>An agent who chooses not to follow the recommended structure or demonstrate consistent effort should not expect additional individualized mentorship. This does not remove access to essential carrier, compliance, policyholder, or administrative support through designated channels.</p>' },
        { type: 'callout', title: 'Your agreement is unchanged', html: "<p>Optional participation, camera use, and the recommended schedule are not conditions for essential support and do not change the agent's independent-contractor agreement.</p>" }
      ],
      check: {
        prompt: 'Does skipping optional participation (camera, schedule, Discord) cut off essential support?',
        options: ['Yes, essential support ends', 'No — essential support remains available through designated channels', 'Only compliance support ends'],
        answer: 1,
        explain: 'Optional participation affects discretionary mentorship priority only. Essential carrier, compliance, policyholder, and administrative support remain available.'
      }
    },
    {
      id: 10,
      short: 'Accountability & Momentum',
      title: 'Personal Accountability & Momentum',
      kicker: 'Lesson 10 of 10',
      summary: 'Nobody else can make the calls for you.',
      blocks: [
        { type: 'text', html: '<p>As an independent agent, you are responsible for your own schedule, production, development, and business decisions. Nobody else can make the calls, prepare the leads, or build momentum for you.</p>' },
        { type: 'steps', items: [
          { title: 'Produce', html: 'You create income opportunities by producing business.' },
          { title: 'Learn', html: 'You improve by learning and applying feedback.' },
          { title: 'Repeat', html: 'You build momentum through consistent action.' },
          { title: 'Respect', html: "You demonstrate respect for leadership's time by making an effort yourself." }
        ] },
        { type: 'motto', text: 'Do the small things right. Show up consistently. Stay disciplined.' }
      ],
      check: {
        prompt: 'Who is responsible for building your momentum?',
        options: ['Your upline', 'You', 'The carrier'],
        answer: 1,
        explain: 'As an independent agent you own your schedule, production, and development. Nobody else can make the calls for you.'
      }
    }
  ],
  finalAcks: {
    operating: {
      title: 'Operating Standard acknowledgment',
      text: 'I acknowledge that I received and reviewed the Granite Financial Daily Operating Standard, had the opportunity to ask questions, and understand the recommended schedule, training opportunities, resources, and leadership support standard. I independently choose my work schedule and business activities. Optional one-on-one mentoring is not guaranteed and may be prioritized for agents demonstrating initiative, preparation, and consistent effort. Essential carrier, compliance, policyholder-related, and administrative support remains accessible through appropriate channels. My initials, quiz completion, and signature acknowledge receipt and understanding; they do not impose specified working hours or amend my existing agreements.'
    },
    discord: {
      title: 'Discord acknowledgment',
      text: 'I reviewed the Granite Financial Discord & Leadership Communication Standard. Discord participation is voluntary. Not participating may limit access to timely, discretionary personal coaching; essential carrier, compliance, policyholder-related, and administrative support remains available through designated channels. This acknowledgment does not impose fixed hours or amend my independent-contractor agreement.'
    }
  },
  // Exam: answer keys live here and are only ever sent to the admin CMS.
  exam: [
    { id: 'Q01', kind: 'single', tag: 'Scenario', lesson: [4], prompt: 'During the suggested 8–11 AM dialing block, you have a nonurgent question about commission statements. What should you do?',
      options: { A: 'Interrupt a top producer immediately', B: 'Stop dialing until someone answers', C: 'Save it until after dialing and the 11 AM training', D: 'Post repeatedly in Discord' }, answer: ['C'],
      explain: 'Nonurgent questions wait until after both the dialing block and the 11:00 AM training session.' },
    { id: 'Q02', kind: 'single', tag: 'Scenario', lesson: [4], prompt: 'During an active prospect call, you need immediate help with a question related to that call. What is appropriate?',
      options: { A: 'Raise the active-call question in Discord', B: 'Wait until the following week', C: 'Post client private data publicly', D: 'Cancel the call' }, answer: ['A'],
      explain: 'Questions directly related to an active call or immediate dialing situation may be raised in Discord.' },
    { id: 'Q03', kind: 'single', tag: 'Scenario', lesson: [4], prompt: 'A policyholder issue requires urgent attention during dialing hours. What should you do?',
      options: { A: 'Ignore it until after training', B: 'Promptly contact the designated support channel', C: 'Ask only in a general chat', D: 'Wait for optional mentoring' }, answer: ['B'],
      explain: 'Urgent carrier, compliance, or policyholder matters go promptly to the appropriate designated support channel.' },
    { id: 'Q04', kind: 'single', tag: 'Scenario', lesson: [8], prompt: 'An agent chooses not to join Discord but expects instant personalized coaching by text. Which response fits the standard?',
      options: { A: 'Instant coaching is guaranteed', B: 'Discord participation is mandatory', C: 'Additional personalized coaching is discretionary and Discord is the primary team platform', D: 'Essential support is terminated' }, answer: ['C'],
      explain: 'Discord is the primary team platform and personalized coaching is discretionary. Participation is voluntary and essential support continues.' },
    { id: 'Q05', kind: 'single', tag: 'Scenario', lesson: [1, 8, 9], prompt: 'An agent skips optional training but needs urgent compliance assistance. What happens?',
      options: { A: 'Compliance support is unavailable', B: 'Only a top producer may help', C: 'The agent must first complete 10 appointments', D: 'Use the appropriate essential compliance support channel' }, answer: ['D'],
      explain: 'Essential compliance support remains available through designated channels regardless of optional participation.' },
    { id: 'Q06', kind: 'single', tag: 'Scenario', lesson: [6], prompt: 'You finish training with six appointments booked. What is a suggested next step?',
      options: { A: 'Consider more dialing to reach your goal', B: 'End the day automatically', C: 'Ask leadership to book the rest', D: 'Treat six as a disciplinary violation' }, answer: ['A'],
      explain: 'With fewer than 10 booked, consider continuing to dial until you reach your personal goal. Ten is a benchmark, not a quota.' },
    { id: 'Q07', kind: 'single', tag: 'Scenario', lesson: [6], prompt: 'You have ten appointments booked after training. Which option is described?',
      options: { A: 'A mandatory two-hour break', B: 'Consider a 1–2 hour break depending on appointment timing', C: 'Cancel afternoon appointments', D: 'A guaranteed income bonus' }, answer: ['B'],
      explain: 'With 10 booked, consider a 1–2 hour break depending on when your first appointment begins.' },
    { id: 'Q08', kind: 'single', tag: 'Scenario', lesson: [7], prompt: 'A 3 PM prospect does not show up. What is the recommended response?',
      options: { A: 'Wait silently until 7 PM', B: 'End your appointments for the week', C: 'Resume lead outreach and try for an on-the-spot appointment', D: 'Ask another agent to do your dialing' }, answer: ['C'],
      explain: 'On a no-show, pick up your lead pack, resume outreach, and try to generate an on-the-spot appointment.' },
    { id: 'Q09', kind: 'single', tag: 'Scenario', lesson: [1, 9], prompt: 'An agent wants additional one-on-one mentorship but has made little effort to prepare or train. What does the standard say?',
      options: { A: 'Mentorship is guaranteed regardless of effort', B: 'Additional mentorship is discretionary and prioritized for initiative and effort', C: 'All essential support ends', D: 'Following fixed hours is legally mandatory' }, answer: ['B'],
      explain: 'Additional mentorship is voluntary and discretionary, prioritized for preparation, initiative, and consistent effort.' },
    { id: 'Q10', kind: 'single', tag: 'Scenario', lesson: [1, 9], prompt: 'An agent prefers to work different hours than the suggested schedule. Which statement is accurate?',
      options: { A: 'They may choose their own hours as an independent agent', B: 'They are prohibited from writing business', C: 'They lose essential carrier assistance', D: 'They must work 8 AM–7 PM' }, answer: ['A'],
      explain: 'Independent 1099 agents choose their own schedule; the structure is recommended, not required.' },
    { id: 'Q11', kind: 'single', tag: 'Scenario', lesson: [5], prompt: 'An agent misses an 11 AM training session. What is the encouraged response?',
      options: { A: 'Ignore future training', B: 'Demand a private replacement session', C: 'Review available training materials and stay informed', D: 'Lose access to policyholder support' }, answer: ['C'],
      explain: 'If a session is missed, review available materials.' },
    { id: 'Q12', kind: 'single', tag: 'Scenario', lesson: [3], prompt: 'You are about to dial but your internet and phone are untested. What best follows the recommended morning setup?',
      options: { A: 'Start without checking anything', B: 'Use the setup period to check systems, leads, and equipment', C: 'Ask leadership to manage your leads', D: 'Wait until after appointments' }, answer: ['B'],
      explain: 'The 7:40 AM setup is for organizing lead packs, signing in, and checking phone, internet, and equipment.' },
    { id: 'Q13', kind: 'single', tag: 'Multiple choice', lesson: [4], prompt: 'What is the suggested start time for the morning dialing block?',
      options: { A: '7:40 AM ET', B: '7:55 AM ET', C: '8:00 AM ET', D: '11:00 AM ET' }, answer: ['C'],
      explain: 'The recommended prospecting block runs 8:00–11:00 AM ET.' },
    { id: 'Q14', kind: 'single', tag: 'Multiple choice', lesson: [3], prompt: 'When is the suggested workstation preparation time?',
      options: { A: '7:40 AM ET', B: '8:30 AM ET', C: '11:00 AM ET', D: '2:00 PM ET' }, answer: ['A'],
      explain: 'Suggested workstation setup is at 7:40 AM ET.' },
    { id: 'Q15', kind: 'single', tag: 'Multiple choice', lesson: [5], prompt: 'Which days feature Forza training at 11 AM ET?',
      options: { A: 'Monday and Friday', B: 'Tuesday and Thursday', C: 'Wednesday and Saturday', D: 'Friday and Saturday' }, answer: ['B'],
      explain: 'Forza trains Tuesday and Thursday; UniTrust trains Monday, Wednesday, Friday, and Saturday.' },
    { id: 'Q16', kind: 'single', tag: 'Multiple choice', lesson: [5], prompt: 'Where is the UniTrust Daily Training shortcut found after signing in?',
      options: { A: 'My Agency', B: 'Production Tracker', C: 'Quick links', D: 'Carrier Resources' }, answer: ['C'],
      explain: 'Sign in to the UniTrust Toolkit, open the homepage, find Quick links, then select Daily Training.' },
    { id: 'Q17', kind: 'single', tag: 'Multiple choice', lesson: [7], prompt: 'Which is the suggested afternoon appointment window?',
      options: { A: '8–11 AM ET', B: '11 AM–noon ET', C: 'Noon–2 PM ET', D: '2–7 PM ET' }, answer: ['D'],
      explain: 'The recommended appointment window is 2:00–7:00 PM ET.' },
    { id: 'Q18', kind: 'multi', tag: 'Select all', lesson: [4], prompt: 'Which actions help protect a chosen dialing block? Select all that apply.',
      options: { A: 'Focus on leads and booking appointments', B: 'Avoid unrelated social media', C: 'Hold nonurgent general questions until after dialing and training', D: 'Use the block for unnecessary admin work' }, answer: ['A', 'B', 'C'],
      explain: 'Protect the block by focusing on calls, avoiding social media and nonessential admin work, and holding nonurgent questions.' },
    { id: 'Q19', kind: 'multi', tag: 'Select all', lesson: [2, 3], prompt: 'Which activities fit the recommended morning preparation? Select all that apply.',
      options: { A: 'Organize lead packs', B: 'Check phone and internet', C: 'Log into necessary tools', D: 'Wait until calls begin to locate leads' }, answer: ['A', 'B', 'C'],
      explain: 'Morning setup includes organizing lead packs, signing in to tools, and checking phone, internet, and equipment — before dialing begins.' },
    { id: 'Q20', kind: 'multi', tag: 'Select all', lesson: [5], prompt: 'Which are appropriate ways to engage in voluntary training? Select all that apply.',
      options: { A: 'Take notes', B: 'Stay muted when not speaking', C: 'Review available materials if you miss a session', D: 'Assume every missed session guarantees private coaching' }, answer: ['A', 'B', 'C'],
      explain: 'Take notes, stay muted when not speaking, keep cameras on when appropriate, and review materials if you miss a session.' },
    { id: 'Q21', kind: 'multi', tag: 'Select all', lesson: [1, 9], prompt: 'Which factors can leadership consider when prioritizing discretionary one-on-one mentorship? Select all that apply.',
      options: { A: 'Preparation', B: 'Consistent effort', C: 'Initiative and engagement', D: 'Mandatory compliance with a fixed employee shift' }, answer: ['A', 'B', 'C'],
      explain: 'Leaders prioritize preparation, consistent effort, training participation, initiative, and engagement. There is no fixed employee shift.' },
    { id: 'Q22', kind: 'multi', tag: 'Select all', lesson: [8], prompt: 'Which types of essential support remain available through designated channels regardless of optional Discord participation? Select all that apply.',
      options: { A: 'Carrier and compliance support', B: 'Policyholder-related support', C: 'Administrative support', D: 'Guaranteed immediate personalized mentorship' }, answer: ['A', 'B', 'C'],
      explain: 'Carrier, compliance, policyholder-related, and administrative support remain available. Personalized mentorship is discretionary.' },
    { id: 'Q23', kind: 'single', tag: 'True/false', lesson: [1], prompt: 'The Granite Financial daily schedule is a recommended framework, not a mandatory work shift.',
      options: { A: 'True', B: 'False' }, answer: ['A'],
      explain: 'The structure is recommended, not required.' },
    { id: 'Q24', kind: 'single', tag: 'True/false', lesson: [4], prompt: 'General, nonurgent training questions should be raised during the suggested dialing block instead of waiting until after the block and 11 AM training.',
      options: { A: 'True', B: 'False' }, answer: ['B'],
      explain: 'Nonurgent and training questions wait until after both the dialing block and the 11 AM training.' },
    { id: 'Q25', kind: 'single', tag: 'True/false', lesson: [8], prompt: 'An agent who does not participate in Discord still has access to essential carrier, compliance, policyholder-related, and administrative support through designated channels.',
      options: { A: 'True', B: 'False' }, answer: ['A'],
      explain: 'Essential support remains available regardless of Discord participation.' }
  ]
};

export const DEFAULT_SETTINGS = {
  // Site passcode agents enter before anything else. Empty = use the SITE_PASSCODE secret (or no gate).
  sitePasscode: '',
  // Approved upline directory. A match counts as verified and the report goes out at once.
  uplineDirectory: [],
  // How an upline email that is NOT in the directory is verified before results are sent:
  //   'email'     — the upline gets a confirmation link; the report goes out once they confirm (default)
  //   'directory' — only directory addresses are accepted
  //   'none'      — send straight away (agent typed the address twice)
  uplineVerification: 'email',
  // Every completion report is also sent (BCC) to these addresses, e.g. the business owner.
  reportCopyTo: [],
  // Engagement review thresholds (review indicators only, never proof of anything).
  minActiveSecondsPerLesson: 45,
  rapidContinueSeconds: 3,
  idleTimeoutSeconds: 60
};
