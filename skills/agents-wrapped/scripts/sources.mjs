// agents-wrapped: reads the history each agent leaves on this computer. Read only.
// Every reader hands sessions to the same collector:
//   { agent, id, cwd, parent, start, prompts: [{ ts, text }], answers: [{ ts, text }], replies: [{ ts, text, model, id }], ticks: [ms], skills: { name: n }, spawns }
// answers: what someone typed in a question form instead of picking an option. Agents keep it as the result of a tool.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { inc, typed } from './text.mjs';

const home = os.homedir();
const exists = p => { try { fs.accessSync(p); return true; } catch { return false; } };
const real = p => { try { return fs.realpathSync(p); } catch { return null; } };
const list = v => String(v || '').split(',').map(s => s.trim()).filter(Boolean).map(s => (s === '~' || s.startsWith('~/') ? path.join(home, s.slice(1)) : s));

export const newSession = (agent, id) => ({ agent, id, cwd: null, parent: null, start: 0, prompts: [], answers: [], replies: [], ticks: [], skills: {}, spawns: 0 });

// --sin "work,client": true when a path holds any of those texts. Claude Code writes paths as "-home-me-my-work".
export function skipper(texts) {
  const list = (texts || []).map(t => t.trim().toLowerCase()).filter(Boolean);
  const dashed = list.map(t => t.replace(/[^a-z0-9]/g, '-'));
  return p => { const s = String(p || '').toLowerCase(); return list.some(t => s.includes(t)) || dashed.some(t => s.replace(/[^a-z0-9]/g, '-').includes(t)); };
}

// Sessions that ran in a temporary or hidden state folder belong to a program, not to a chat.
export function machineFolder(cwd) {
  const s = String(cwd || '').replace(/\\/g, '/'), h = home.replace(/\\/g, '/');
  if (/^(?:\/private)?\/(?:tmp|var\/folders|var\/tmp)(?:\/|$)|\/AppData\/Local\/Temp(?:\/|$)/i.test(s)) return true;
  return s.startsWith(h + '/') && /^\/(?:\.cache|\.local\/(?:state|share)|Library\/(?:Caches|Application Support))(?:\/|$)/.test(s.slice(h.length));
}

// skip looks at the path inside dir, so a config folder's own name never hides everything.
function jsonlFiles(dir, since, out = [], skip = () => false, inner = '') {
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    const rel = inner + '/' + e.name;
    if (skip(rel)) continue;
    if (e.isDirectory()) jsonlFiles(p, since, out, skip, rel);
    else if (e.name.endsWith('.jsonl')) { try { if (fs.statSync(p).mtimeMs >= since) out.push(p); } catch {} }
  }
  return out;
}

// Calls onLine(buffer) for each line. onLine returns false to stop reading the file.
async function eachLine(file, onLine) {
  let carry = [];
  const stream = fs.createReadStream(file, { highWaterMark: 1 << 21 });
  for await (const chunk of stream) {
    let start = 0, nl;
    while ((nl = chunk.indexOf(10, start)) !== -1) {
      let line = chunk.subarray(start, nl);
      if (carry.length) { carry.push(line); line = Buffer.concat(carry); carry = []; }
      start = nl + 1;
      if (line.length > 1 && onLine(line) === false) { stream.destroy(); return; }
    }
    if (start < chunk.length) carry.push(Buffer.from(chunk.subarray(start)));
  }
  if (carry.length) onLine(Buffer.concat(carry));
}
const parse = b => { try { return JSON.parse(b.toString('utf8')); } catch { return null; } };

const texts = c => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter(b => b && typeof b.text === 'string' && (!b.type || /text/i.test(b.type))).map(b => b.text).join('\n') : '');

// The options picked are taken off: only what was typed is left.
function written(answer, options) {
  const labels = (Array.isArray(options) ? options : []).map(o => o?.label).filter(Boolean).sort((a, b) => b.length - a.length);
  let t = [answer].flat().join(', ').trim();
  for (let l; (l = labels.find(x => t === x || t.startsWith(x + ', ')));) t = t.slice(l.length).replace(/^,\s*/, '');
  return t;
}
const answered = (S, ts, text) => { if (ts && text) S.answers.push({ ts, text }); };

// ---------------------------------------------------------------- Claude Code
const BUILTIN = new Set(('clear compact model config help resume login logout cost status exit quit memory permissions doctor init mcp hooks agents context usage rewind ' +
  'effort fast vim theme terminal-setup ide add-dir export bug feedback release-notes statusline upgrade plugin plugins output-style todos tasks bashes privacy-settings ' +
  'rename stats insights goal loop sandbox btw copy skills remote-control install-github-app plan color keybindings voice diff branch fork desktop mobile workflows reload-plugins reload-skills ' +
  'extra-usage rc rate-limit-options usage-credits version ultrareview schedule remote-env continue settings approved-tools allowed-tools new undo redo').split(' '));
const TALKING = new Set(['goal', 'loop', 'btw', 'plan']); // built in, but what follows is a message

// "/skill do this": counts the skill and returns only what the person wrote after it.
function slash(name, args, skills) {
  const n = name.replace(/^\//, '');
  if (!BUILTIN.has(n)) inc(skills, n);
  else if (!TALKING.has(n)) return null;
  return args.trim() || null;
}

export function claudeDirs(flag) {
  const dirs = flag ? list(flag) : process.env.CLAUDE_CONFIG_DIR ? list(process.env.CLAUDE_CONFIG_DIR) : [path.join(home, '.claude')];
  return [...new Set(dirs.map(d => path.resolve(d)))];
}

const TS = Buffer.from('"timestamp":"');
const has = (b, s) => b.includes(s);

export async function readClaude({ dirs, since, skip, add, seenSession }) {
  const files = new Map();
  for (const d of dirs) for (const f of jsonlFiles(path.join(d, 'projects'), since, [], skip)) { const r = real(f); if (r) files.set(r, f); }
  for (const file of files.values()) {
    if (/[\\/]subagents[\\/]/.test(file) || /^agent-/.test(path.basename(file))) continue;
    const S = newSession('Claude Code', path.basename(file, '.jsonl'));
    const replies = new Map();
    let mine = true;
    await eachLine(file, b => {
      const user = has(b, '"type":"user"'), queued = !user && has(b, '"queued_command"');
      if (!user && !queued && !has(b, '"type":"assistant"')) return;
      if (user && has(b, '"tool_result"')) { // can be huge and only its time matters
        const i = b.lastIndexOf(TS); if (i !== -1) S.ticks.push(Date.parse(b.toString('latin1', i + 13, i + 37)));
        const o = has(b, '"answers":{') ? parse(b) : null, r = o?.toolUseResult; if (!r?.answers || !Array.isArray(r.questions) || o.isSidechain) return;
        for (const [q, a] of Object.entries(r.answers)) answered(S, Date.parse(o.timestamp), written(a, r.questions.find(x => x?.question === q)?.options));
        for (const n of Object.values(r.annotations || {})) answered(S, Date.parse(o.timestamp), String(n?.notes || '').trim());
        return;
      }
      const o = parse(b); if (!o) return;
      if (o.isSidechain) return;
      if (o.entrypoint === 'sdk-cli') { mine = false; return false; } // "claude -p": a script, not a chat. Other SDK sessions stay: apps like T3 Code are used that way
      if (o.cwd) { if (skip(o.cwd) || (!S.cwd && machineFolder(o.cwd))) { mine = false; return false; } S.cwd ||= o.cwd; }
      const ts = Date.parse(o.timestamp); if (!ts) return;
      if (o.type === 'assistant') {
        const m = o.message || {}; if (!m.model || m.model === '<synthetic>') return;
        S.ticks.push(ts);
        for (const c of Array.isArray(m.content) ? m.content : []) {
          if (c.type === 'text' && c.text?.trim()) {
            const id = m.id || o.uuid, r = replies.get(id);
            if (r) { if (!r.text.includes(c.text)) r.text += '\n' + c.text; } else replies.set(id, { ts, text: c.text, model: m.model, id });
          } else if (c.type === 'tool_use') {
            if (c.name === 'Skill' && c.input?.skill) inc(S.skills, String(c.input.skill).replace(/^\//, ''));
            if (c.name === 'Task' || c.name === 'Agent') S.spawns++;
          }
        }
        return;
      }
      let raw;
      if (o.type === 'user') {
        S.ticks.push(ts);
        if (o.isMeta || o.isCompactSummary || o.isVisibleInTranscriptOnly) return;
        if (o.origin?.kind && o.origin.kind !== 'human') return;
        raw = texts(o.message?.content);
        if (!raw && Array.isArray(o.message?.content) && o.message.content.some(c => c?.type === 'image')) raw = '[Image #1]';
      } else { // sent while the agent was still working
        const a = o.attachment; if (a?.type !== 'queued_command' || a.commandMode !== 'prompt' || a.isMeta || o.isMeta) return;
        if (a.origin?.kind && a.origin.kind !== 'human') return;
        raw = texts(a.prompt);
      }
      const cmd = raw.match(/<command-name>\s*(\/?[^<\s]+)\s*<\/command-name>/);
      if (cmd) {
        const t = slash(cmd[1], raw.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1] || '', S.skills);
        if (t) S.prompts.push({ ts, text: t });
        return;
      }
      const t = typed(raw); if (t != null) S.prompts.push({ ts, text: t, queued });
    });
    // A queued message that was also written as a normal one counts once.
    S.prompts = S.prompts.filter(p => !p.queued || !S.prompts.some(q => !q.queued && q.text === p.text && Math.abs(q.ts - p.ts) < 6e5));
    seenSession.add(S.id);
    if (!mine) continue;
    S.replies = [...replies.values()];
    add(S);
  }
  // history.jsonl keeps what was typed long after the chats are deleted.
  const old = new Map();
  for (const d of dirs) {
    const f = path.join(d, 'history.jsonl'); if (!exists(f)) continue;
    await eachLine(f, b => {
      const o = parse(b); if (!o || skip(o.project) || machineFolder(o.project)) return;
      const ts = typeof o.timestamp === 'number' ? o.timestamp : Date.parse(o.timestamp); if (!ts || ts < since) return;
      if (o.sessionId && seenSession.has(o.sessionId)) return;
      const raw = String(o.display || '').trim(); if (!raw || raw.startsWith('!')) return;
      const id = 'history:' + (o.sessionId || o.project || '');
      let S = old.get(id); if (!S) { S = newSession('Claude Code', id); S.onlyTyped = true; S.cwd = o.project || null; old.set(id, S); }
      const cmd = raw.match(/^\/([\w:.-]+)(?:\s+([\s\S]*))?$/);
      const t = cmd ? slash(cmd[1], cmd[2] || '', S.skills) : typed(raw);
      if (t != null) { S.prompts.push({ ts, text: t }); S.ticks.push(ts); }
    });
  }
  for (const S of old.values()) add(S);
}

// ---------------------------------------------------------------- Codex
export const codexDir = () => process.env.CODEX_HOME || path.join(home, '.codex');
const CODEX_LINE = /"type":"(?:session_meta|turn_context|user_message|agent_message|UserMessage|AgentMessage)"|"role":"user"|"name":"(?:spawn_agent|request_user_input)"/;

export async function readCodex({ dir, since, skip, add }) {
  const files = [...jsonlFiles(path.join(dir, 'sessions'), since), ...jsonlFiles(path.join(dir, 'archived_sessions'), since)];
  const done = new Set(), sessions = [];
  for (const file of files) {
    const S = newSession('Codex', path.basename(file, '.jsonl'));
    let meta = null, model = null, mine = true;
    const asked = new Map(); // question forms waiting for their answer
    const last = {}; // some versions write the same message in two kinds of line
    await eachLine(file, b => {
      const head = b.toString('utf8', 0, 700);
      const ts = Date.parse(head.match(/^\{"timestamp":"([^"]+)"/)?.[1] || '');
      if (ts) S.ticks.push(ts);
      if (!CODEX_LINE.test(head) && !(asked.size && head.includes('"function_call_output"'))) return;
      const o = parse(b); if (!o) return;
      const p = o.payload || {};
      const when = ts || Date.parse(o.timestamp);
      if (o.type === 'session_meta') {
        if (meta) return; // a fork carries its parent's header too
        meta = p; S.id = p.id || S.id; S.cwd = p.cwd || null; S.parent = p.forked_from_id || null; S.start = when;
        // Another agent or a script started it: "codex exec", a subagent, an MCP call.
        if ((p.source && typeof p.source === 'object') || p.source === 'exec' || p.source === 'mcp' || (p.thread_source && p.thread_source !== 'user') || skip(p.cwd) || machineFolder(p.cwd) || done.has(S.id)) { mine = false; return false; }
        return;
      }
      if (o.type === 'turn_context') { model = p.model || model; if (skip(p.cwd)) { mine = false; return false; } return; }
      if (o.type === 'response_item') {
        if (p.name === 'spawn_agent') S.spawns++;
        if (p.name === 'request_user_input') asked.set(p.call_id, parse(p.arguments || '')?.questions);
        if (p.type === 'function_call_output') {
          const qs = asked.get(p.call_id); if (!asked.delete(p.call_id)) return;
          for (const [id, a] of Object.entries(parse(String(p.output))?.answers || {})) for (const x of a?.answers || []) answered(S, when, written(x, qs?.find?.(q => q?.id === id)?.options).replace(/^user_note:\s*/, ''));
          return;
        }
        const t = p.role === 'user' ? texts(p.content) : '';
        if (t.trimStart().startsWith('<skill>')) { const n = t.match(/<name>\s*([^<]+?)\s*<\/name>/); if (n) inc(S.skills, n[1]); }
        return;
      }
      if (o.type !== 'event_msg' || !when) return;
      const it = p.type === 'item_completed' ? p.item || {} : p;
      if (it.type === 'user_message' || it.type === 'UserMessage') {
        const raw = it.type === 'UserMessage' ? texts(it.content) : String(p.message || '');
        const image = p.images?.length || p.local_images?.length || (Array.isArray(it.content) && it.content.some(c => c.path || c.image_url));
        const t = typed(raw || (image ? '[Image #1]' : ''));
        if (t == null || (last.pText === t && last.pType !== p.type && when - last.pTs < 5000)) return;
        last.pText = t; last.pType = p.type; last.pTs = when;
        S.prompts.push({ ts: when, text: t });
      } else if (it.type === 'agent_message' || it.type === 'AgentMessage') {
        const t = it.type === 'AgentMessage' ? texts(it.content) : String(p.message || '');
        if (!t.trim() || (last.rText === t && last.rType !== p.type && when - last.rTs < 5000)) return;
        last.rText = t; last.rType = p.type; last.rTs = when;
        S.replies.push({ ts: when, text: t, model, id: null });
      }
    });
    if (!meta || !mine) continue;
    done.add(S.id);
    sessions.push(S);
  }
  // Oldest first: a fork has to come after the chat it copied.
  sessions.sort((x, y) => x.start - y.start).forEach(add);
}

// ---------------------------------------------------------------- OpenCode
// opencode.db, or opencode-<channel>.db when it is not the stable one. --opencode adds others: a backup, or a second installation.
export function opencodeDbs(flag) {
  const dir = path.join(process.env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'opencode');
  let own = []; try { own = fs.readdirSync(dir).filter(f => /^opencode(?:-[\w.-]+)?\.db$/.test(f)).sort().map(f => path.join(dir, f)); } catch {}
  return [...new Set([...own, ...list(flag)].map(f => real(f) || f))];
}

async function openDb(file) {
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(file, { readOnly: true });
    return { all: sql => db.prepare(sql).all(), close: () => db.close() };
  } catch (e) { if (e.code !== 'ERR_UNKNOWN_BUILTIN_MODULE' && !/node:sqlite/.test(e.message)) throw e; }
  try { execFileSync('sqlite3', ['-version'], { stdio: 'ignore' }); } catch { throw new Error('NO_SQLITE'); }
  return { all: sql => JSON.parse(execFileSync('sqlite3', ['-readonly', '-json', file, sql], { maxBuffer: 1 << 30 }).toString() || '[]'), close() {} };
}

// "opencode run" keeps its message between quotes: a script wrote it, not a person in a chat.
const byRun = t => /^\s*"[\s\S]*"\s*$/.test(t);

export async function readOpencode({ files, since, skip, add }) {
  for (const file of files) {
    const db = await openDb(file);
    try {
      const tables = new Set(db.all("select name from sqlite_master where type = 'table'").map(t => t.name));
      if (tables.has('session') && tables.has('part')) readOpencode1(db, { since, skip, add });
      if (tables.has('session_v2') && tables.has('session_message')) readOpencode2(db, tables, { since, skip, add });
    } finally { db.close(); }
  }
}

// The chats of a database that a person wrote in. A child session is a subagent.
function chats(db, table, { since, skip }) {
  return db.all(`select id, parent_id, directory from ${table} where time_updated >= ${Number(since)}`)
    .filter(s => !s.parent_id && !skip(s.directory) && !machineFolder(s.directory))
    .map(s => { const S = newSession('OpenCode', s.id); S.cwd = s.directory; return [S, `'${String(s.id).replace(/'/g, "''")}'`]; });
}

function readOpencode1(db, how) {
  for (const [S, id] of chats(db, 'session', how)) {
    const parts = new Map();
    for (const p of db.all(`select message_id, data from part where session_id = ${id} order by id`)) {
      const d = JSON.parse(p.data); if (!parts.has(p.message_id)) parts.set(p.message_id, []); parts.get(p.message_id).push(d);
    }
    for (const m of db.all(`select id, time_created, data from message where session_id = ${id} order by time_created, id`)) {
      const d = JSON.parse(m.data), ps = parts.get(m.id) || [], ts = d.time?.created || m.time_created;
      S.ticks.push(ts); if (d.time?.completed) S.ticks.push(d.time.completed);
      for (const p of ps) { if (p.time?.start) S.ticks.push(p.time.start); if (p.state?.time?.end) S.ticks.push(p.state.time.end); }
      const text = ps.filter(p => p.type === 'text' && !p.synthetic && !p.ignored).map(p => p.text).join('\n');
      if (d.role === 'user') {
        const t = byRun(text) ? null : typed(text || (ps.some(p => p.type === 'file') ? '[Image #1]' : '')); if (t != null) S.prompts.push({ ts, text: t });
      } else if (d.role === 'assistant' && !d.summary) {
        if (text.trim()) S.replies.push({ ts, text, model: d.modelID, id: m.id });
        for (const p of ps) if (p.type === 'tool') { if (p.tool === 'task') S.spawns++; if (p.tool === 'question') formOpencode(S, p.state?.time?.end || ts, p.state); if (p.tool === 'skill' && p.state?.input?.name) inc(S.skills, p.state.input.name); }
      }
    }
    how.add(S);
  }
}

// The question tool: one list of answers for each question.
function formOpencode(S, ts, state) {
  const all = state?.metadata?.answers; if (!Array.isArray(all)) return;
  all.forEach((a, i) => { for (const x of [a].flat()) answered(S, ts, written(x, state.input?.questions?.[i]?.options)); });
}

// Version 2 has other tables. The pieces of a reply come inside the message or, in newer ones, in session_part.
function readOpencode2(db, tables, how) {
  for (const [S, id] of chats(db, 'session_v2', how)) {
    const parts = new Map();
    if (tables.has('session_part')) for (const p of db.all(`select message_id, data from session_part where session_id = ${id} order by message_id, ordinal`)) {
      if (!parts.has(p.message_id)) parts.set(p.message_id, []); parts.get(p.message_id).push(JSON.parse(p.data));
    }
    for (const m of db.all(`select id, type, time_created, data from session_message where session_id = ${id} and type in ('user', 'assistant') order by seq`)) {
      const d = JSON.parse(m.data), ts = d.time?.created || m.time_created;
      S.ticks.push(ts); if (d.time?.completed) S.ticks.push(d.time.completed);
      if (m.type === 'user') {
        const text = String(d.text || ''), t = byRun(text) ? null : typed(text || (d.files?.length ? '[Image #1]' : '')); if (t != null) S.prompts.push({ ts, text: t });
        continue;
      }
      const ps = [...(Array.isArray(d.content) ? d.content : []), ...(parts.get(m.id) || [])], text = ps.filter(p => p.type === 'text').map(p => p.text).join('\n');
      if (text.trim()) S.replies.push({ ts, text, model: d.model?.id, id: m.id });
      for (const p of ps) {
        if (p.time?.created) S.ticks.push(p.time.created); if (p.time?.completed) S.ticks.push(p.time.completed);
        if (p.type === 'tool') { if (p.name === 'subagent' || p.name === 'task') S.spawns++; if (p.name === 'question') formOpencode(S, p.time?.completed || ts, p.state); const k = p.name === 'skill' && (p.state?.metadata?.name || p.state?.input?.id || p.state?.input?.name); if (k) inc(S.skills, k); }
      }
    }
    how.add(S);
  }
}
