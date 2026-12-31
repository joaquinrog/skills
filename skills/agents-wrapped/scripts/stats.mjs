// agents-wrapped: turns sessions into the numbers of the page. Every number is counted, none is estimated.
import { dayKey, inc, scorePerson, scoreReply, wordCount } from './text.mjs';

export const GAP_MS = 10 * 60 * 1000; // more than 10 minutes with nothing happening does not count as time

export const defaultYear = now => (now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());

export function prettyModel(id) {
  if (!id) return null;
  let s = String(id).split('/').pop().replace(/\[.*\]$/, '').replace(/-\d{8}$/, '').replace(/-(?:latest|free)$/, '');
  const cap = w => w.charAt(0).toUpperCase() + w.slice(1);
  let m = s.match(/^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?$/); if (m) return `${cap(m[1])} ${m[2]}${m[3] ? '.' + m[3] : ''}`;
  m = s.match(/^claude-(\d+)(?:-(\d))?-([a-z]+)$/); if (m) return `${cap(m[3])} ${m[1]}${m[2] ? '.' + m[2] : ''}`;
  m = s.match(/^gpt-(\d[\w.]*)(?:-(.+))?$/); if (m) return `GPT-${m[1]}${m[2] ? ' ' + m[2].split('-').map(cap).join(' ') : ''}`;
  return s;
}

export function collector(year) {
  const from = new Date(year, 0, 1).getTime(), to = new Date(year + 1, 0, 1).getTime();
  const inYear = ts => ts >= from && ts < to;
  const minutes = new Uint8Array(367 * 1440);
  const seenPrompt = new Set(), seenReply = new Set(), said = new Map(); // said: session id -> what was typed there
  const A = {
    prompts: 0, words: 0, replies: 0, replyWords: 0, sessions: 0, lengths: [], spawns: 0, questions: 0,
    thanks: 0, please: 0, sorry: 0, notThat: 0, praise: 0, swears: {}, forms: {}, done: 0, doneExact: 0, right: 0,
    hours: new Array(24).fill(0), days: {}, agents: {}, models: {}, skills: {}, projects: new Set(), first: null, typedOnlyDays: new Set(), chatDays: new Set(),
  };

  const tone = s => {
    for (const f of ['thanks', 'please', 'sorry', 'notThat', 'praise']) A[f] += s[f];
    for (const [w, n] of Object.entries(s.swears)) inc(A.swears, w, n);
    for (const [w, f] of Object.entries(s.forms)) for (const [k, n] of Object.entries(f)) inc((A.forms[w] ||= {}), k, n);
  };

  function add(S) {
    const before = said.get(S.parent);
    const mine = [];
    said.set(S.id, new Set(S.prompts.map(p => p.text)));
    for (const p of S.prompts) {
      if (!inYear(p.ts)) continue;
      const key = `${S.agent}|${Math.floor(p.ts / 1000)}|${p.text.slice(0, 300)}`;
      if (seenPrompt.has(key)) continue;
      seenPrompt.add(key);
      if (before && S.start && p.ts - S.start < 5000 && before.has(p.text)) continue; // copied by a fork
      mine.push(p);
    }
    if (!mine.length) return; // nobody wrote here: it was a job, not a chat
    A.sessions++;
    A.spawns += S.spawns;
    inc(A.agents, S.agent, mine.length);
    if (S.cwd) A.projects.add(S.cwd);
    for (const [k, n] of Object.entries(S.skills)) inc(A.skills, k, n);
    for (const p of mine) {
      const d = new Date(p.ts), k = dayKey(d), s = scorePerson(p.text);
      A.prompts++; A.words += s.words; A.questions += s.question;
      tone(s);
      A.hours[d.getHours()]++; inc(A.days, k);
      (S.onlyTyped ? A.typedOnlyDays : A.chatDays).add(k);
      if (p.text && (!A.first || p.ts < A.first.ts)) A.first = { ts: p.ts, text: p.text };
    }
    for (const p of S.answers) { // typed in a question form: it counts for the manners, not as a message
      const key = `${S.agent}|${Math.floor(p.ts / 1000)}|${p.text.slice(0, 300)}`;
      if (!inYear(p.ts) || seenPrompt.has(key)) continue;
      seenPrompt.add(key); tone(scorePerson(p.text));
    }
    for (const r of S.replies) {
      if (!inYear(r.ts)) continue;
      const key = r.id || `${S.agent}|${Math.floor(r.ts / 1000)}|${r.text.slice(0, 300)}`;
      if (seenReply.has(key)) continue;
      seenReply.add(key);
      const s = scoreReply(r.text);
      A.replies++; A.replyWords += s.words; A.done += s.done; A.doneExact += s.doneExact; A.right += s.right;
      const m = prettyModel(r.model); if (m) inc(A.models, m);
    }
    const ticks = S.ticks.filter(t => t && inYear(t)).sort((a, b) => a - b);
    let active = 0;
    for (let i = 0; i < ticks.length; i++) {
      minutes[Math.floor((ticks[i] - from) / 60000)] = 1;
      if (i && ticks[i] - ticks[i - 1] <= GAP_MS) {
        active += ticks[i] - ticks[i - 1];
        for (let m = Math.floor((ticks[i - 1] - from) / 60000), e = Math.floor((ticks[i] - from) / 60000); m <= e; m++) minutes[m] = 1;
      }
    }
    if (!S.onlyTyped) A.lengths.push(active / 60000);
  }

  return { A, add, year, from, minutes };
}

const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([name, count]) => ({ name, count }));
export const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);

// The type is a game, but the reason under it is a counted number.
export function personality(A, days) {
  const n = Math.max(1, A.prompts), hoursIn = (a, b) => { let s = 0; for (let h = a; h !== b; h = (h + 1) % 24) s += A.hours[h]; return s; };
  const swears = Object.values(A.swears).reduce((a, b) => a + b, 0), nice = A.thanks + A.please;
  const sorted = [...A.lengths].sort((a, b) => a - b), median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  const night = hoursIn(21, 4), early = hoursIn(5, 9), agents = top(A.agents, 9), skills = Object.values(A.skills).reduce((a, b) => a + b, 0);
  const s = (k, one, many) => (k === 1 ? one : many);
  if (A.prompts < 20) return { key: 'inicio', name: 'Primer capítulo', line: 'Apenas se están conociendo.', why: `Llevas ${A.prompts} ${s(A.prompts, 'mensaje', 'mensajes')}. El próximo Wrapped ya va a tener chisme.`, second: null };
  const all = [
    { key: 'mecha', name: 'Mecha corta', score: swears / n / 0.02 * (swears > nice ? 1 : 0.4) * (swears >= 5 ? 1 : 0), line: 'Pides las cosas una vez. A la segunda, ya no tan bonito.', why: `${swears} groserías contra ${nice} «gracias» y «por favor».` },
    { key: 'abuelita', name: 'Modales de abuelita', score: nice / n / 0.12 * (nice >= 5 ? 1 : 0), line: 'Si las máquinas se rebelan, a ti te perdonan.', why: `${nice} veces dijiste «gracias» o «por favor».` },
    { key: 'buho', name: 'Búho con internet', score: night / n / 0.35, line: 'Tus mejores ideas llegan cuando ya deberías estar durmiendo.', why: `${pct(night, A.prompts)}% de tus mensajes salió entre las 9 de la noche y las 4 de la mañana.` },
    { key: 'gallo', name: 'Gallo de rancho', score: early / n / 0.25, line: 'Abres el agente antes que los ojos.', why: `${pct(early, A.prompts)}% de tus mensajes salió entre las 5 y las 9 de la mañana.` },
    { key: 'jefe', name: 'Jefatura total', score: A.spawns / Math.max(1, A.sessions) / 2 * (A.spawns >= 5 ? 1 : 0), line: 'Tus agentes también tienen agentes.', why: `Tus agentes les pasaron trabajo a otros ${A.spawns} veces.` },
    { key: 'maraton', name: 'Maratón', score: median / 75, line: '«Nomás una cosita rápida», dijiste.', why: `La mitad de tus sesiones pasó de ${Math.floor(median)} minutos.` },
    { key: 'relampago', name: 'Toco y me voy', score: A.lengths.length / Math.max(1, days) / 5 * (median < 10 ? 1 : 0.3), line: 'Entras, pides y te vas.', why: `Abriste ${A.sessions} sesiones en ${days} ${s(days, 'día', 'días')}.` },
    { key: 'cancha', name: 'Relación abierta', score: agents.length >= 2 ? (1 - agents[0].count / n) / 0.35 : 0, line: 'Ningún agente te tiene en exclusiva.', why: `Repartiste tus mensajes entre ${agents.length} agentes.` },
    { key: 'navaja', name: 'Navaja suiza', score: skills / Math.max(1, A.sessions) / 0.8 * (skills >= 5 ? 1 : 0), line: 'Para todo tienes una skill.', why: `Tus skills se usaron ${skills} veces.` },
    { key: 'maestra', name: 'Otra vez, desde el principio', score: A.notThat / n / 0.06 * (A.notThat >= 5 ? 1 : 0), line: 'A ti no te entregan cualquier cosa.', why: `${A.notThat} veces dijiste «así no», «no funciona» o algo parecido.` },
    { key: 'pregunta', name: 'Signo de pregunta', score: A.questions / n / 0.55, line: 'Primero preguntas y luego preguntas otra cosa.', why: `${pct(A.questions, A.prompts)}% de tus mensajes traía una pregunta.` },
  ].sort((a, b) => b.score - a.score);
  const { score, ...best } = all[0];
  return { ...best, second: all[1].score > 0 ? all[1].name : null };
}

export function summarize(c, name) {
  const { A, year, minutes, from } = c;
  const keys = Object.keys(A.days).sort();
  let streak = 0, run = 0, prev = null, streakEnd = null;
  for (const k of keys) {
    const d = new Date(k + 'T12:00:00');
    run = prev && Math.round((d - prev) / 864e5) === 1 ? run + 1 : 1;
    if (run > streak) { streak = run; streakEnd = k; }
    prev = d;
  }
  let total = 0; const byDay = {};
  for (let i = 0; i < minutes.length; i++) if (minutes[i]) { total++; inc(byDay, dayKey(new Date(from + i * 60000))); }
  const big = keys.reduce((b, k) => (!b || A.days[k] > A.days[b] ? k : b), null);
  const swears = Object.values(A.swears).reduce((a, b) => a + b, 0), root = top(A.swears, 1)[0];
  // Counted by family (pendejo, pendejada...), shown with the form used most.
  const worst = root ? { name: top(A.forms[root.name], 1)[0].name, count: root.count, variants: Object.keys(A.forms[root.name]).length > 1 } : null;
  const agents = top(A.agents, 5).map(a => ({ ...a, pct: pct(a.count, A.prompts) }));
  const named = Object.values(A.models).reduce((a, b) => a + b, 0);
  const peak = A.hours.indexOf(Math.max(...A.hours));
  return {
    version: 1, year, name,
    totals: { messages: A.prompts, words: A.words, replies: A.replies, minutes: total, hours: Math.round(total / 60), days: keys.length, streak, streakEnd, sessions: A.sessions, firstDay: keys[0] || null, lastDay: keys.at(-1) || null },
    typedOnlyDays: [...A.typedOnlyDays].filter(d => !A.chatDays.has(d)).length,
    agents, models: top(A.models, 4).map(m => ({ ...m, pct: pct(m.count, named) })),
    manners: { thanks: A.thanks, swears, worst, please: A.please, sorry: A.sorry, notThat: A.notThat, praise: A.praise },
    said: { done: A.done, doneExact: A.doneExact, right: A.right },
    clock: { hours: A.hours, peak },
    heat: A.days,
    bigDay: big ? { date: big, messages: A.days[big], minutes: byDay[big] || 0 } : null,
    skills: top(A.skills, 5),
    personality: personality(A, keys.length),
    first: A.first ? { date: dayKey(new Date(A.first.ts)), text: A.first.text.replace(/\s+/g, ' ').slice(0, 170) } : null,
  };
}
