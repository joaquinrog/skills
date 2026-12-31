import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { at, codexEvent, codexItem, codexMeta, reply, user, world } from './fixtures.mjs';

const inWorld = (name, fn) => test(name, async t => { const w = world(); try { await fn(w, t); } finally { w.clean(); } });
const P = '.claude/projects/-home-ale-robot';

inWorld('Claude Code: exact count, without agents, notices or repeats', w => {
  const hello = user(at('03-02', '10:00:00'), 'hola, gracias');
  const lines = [hello, reply(at('03-02', '10:01:00'), 'Ya quedó.'),
    user(at('03-02', '10:05:00'), 'así no, pendejo'), reply(at('03-02', '10:06:00'), 'Tienes razón.'),
    user(at('03-02', '10:06:30'), [{ type: 'tool_result', content: 'gracias gracias' }]),
    user(at('03-02', '10:07:00'), 'aviso', { isMeta: true }), user(at('03-02', '10:07:01'), 'de un subagente', { isSidechain: true }),
    user(at('03-02', '10:07:02'), 'resumen', { isCompactSummary: true }), user(at('03-02', '10:07:03'), 'algo', { origin: { kind: 'task-notification' } }),
    user(at('03-02', '10:07:04'), '[T3 Code: the agent in T3 thread "x" sent this message, not the user.]\nhaz esto'),
    { type: 'attachment', timestamp: at('03-02', '10:08:00'), attachment: { type: 'queued_command', commandMode: 'prompt', prompt: 'y otra cosa', origin: { kind: 'human' } } },
    { type: 'attachment', timestamp: at('03-02', '10:08:01'), attachment: { type: 'queued_command', commandMode: 'prompt', prompt: 'de otro agente', isMeta: true, origin: { kind: 'peer' } } },
    user(at('03-03', '09:00:00'), '<command-name>/ask</command-name><command-args>un plan</command-args>'), user(at('03-03', '09:00:10'), '<command-name>/clear</command-name><command-args></command-args>'),
    '{"broken'];
  w.put(`${P}/s1.jsonl`, lines);
  w.put(`${P}/s2.jsonl`, [hello, reply(at('03-04'), 'copia')]); // resumed in another file
  w.put(`${P}/s1/subagents/agent-1.jsonl`, [user(at('03-02'), 'subagente')]);
  w.put(`${P}/script.jsonl`, [user(at('03-02'), 'claude -p', { entrypoint: 'sdk-cli' })]);
  w.put(`${P}/app.jsonl`, [user(at('03-02', '10:02:00'), 'desde otra app', { entrypoint: 'sdk-ts' })]);
  w.put('.claude/history.jsonl', [
    { display: 'hola, gracias', timestamp: Date.parse(at('03-02', '10:00:00')), project: '/home/ale/robot', sessionId: 's1' },
    { display: 'de un chat ya borrado', timestamp: Date.parse(at('02-01')), project: '/home/ale/robot', sessionId: 'viejo' },
    { display: '/clear ', timestamp: Date.parse(at('02-01', '12:01:00')), project: '/home/ale/robot', sessionId: 'viejo' },
    { display: '!ls', timestamp: Date.parse(at('02-01', '12:02:00')), project: '/home/ale/robot', sessionId: 'viejo' }]);
  const { data, html } = w.run();
  assert.equal(data.totals.messages, 6);
  assert.equal(data.totals.days, 3);
  assert.equal(data.totals.replies, 2);
  assert.equal(data.totals.minutes, 10); // 10:00 to 10:08, plus the lone minutes of the other two days
  assert.deepEqual([data.manners.thanks, data.manners.swears, data.manners.notThat, data.said.done, data.said.right], [1, 1, 1, 1, 1]);
  assert.equal(data.manners.worst.name, 'pendejo');
  assert.deepEqual(data.skills, [{ name: 'ask', count: 1 }]);
  assert.equal(data.typedOnlyDays, 1);
  assert.match(html, /de un chat ya borrado/); // first message, only in the page
  assert.ok(!('first' in data));
});

inWorld('Codex: both kinds of line, once; no exec, subagents or archived copies', w => {
  const main = [codexMeta(at('05-01', '10:00:00'), { id: 'main' }), { timestamp: at('05-01', '10:00:01'), type: 'turn_context', payload: { cwd: '/home/ale/tesis', model: 'gpt-5.6-sol' } },
    { timestamp: at('05-01', '10:00:02'), type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '# AGENTS.md instructions' }] } },
    codexEvent(at('05-01', '10:00:03'), 'user_message', 'hola'), codexItem(at('05-01', '10:00:03'), 'UserMessage', 'hola'),
    codexItem(at('05-01', '10:02:00'), 'UserMessage', 'sigue'), codexEvent(at('05-01', '10:03:00'), 'agent_message', 'Listo.')];
  w.put('.codex/sessions/2026/05/01/rollout-main.jsonl', main);
  w.put('.codex/archived_sessions/rollout-main.jsonl', main);
  w.put('.codex/sessions/2026/05/01/exec.jsonl', [codexMeta(at('05-01'), { source: 'exec' }), codexEvent(at('05-01'), 'user_message', 'encargo')]);
  w.put('.codex/sessions/2026/05/01/sub.jsonl', [codexMeta(at('05-01'), { source: { subagent: 'review' } }), codexEvent(at('05-01'), 'user_message', 'encargo')]);
  w.put('.codex/sessions/2026/05/01/fork.jsonl', [codexMeta(at('05-01', '11:00:00'), { id: 'fork', forked_from_id: 'main' }), codexEvent(at('05-01', '11:00:01'), 'user_message', 'hola'), codexEvent(at('05-01', '11:05:00'), 'user_message', 'por otro lado')]);
  const { data } = w.run();
  assert.equal(data.totals.messages, 3);
  assert.equal(data.said.done, 1);
  assert.equal(data.models[0].name, 'GPT-5.6 Sol');
});

// What is typed in a question form counts for the manners, never as a message. The options picked are not his words.
const OPT = [{ label: 'Sí, gracias (Recomendado)' }, { label: 'No' }];
inWorld('Question forms: what was typed counts, the options picked do not', async (w, t) => {
  const form = (time, answers, more = {}) => user(at('03-02', time), [{ type: 'tool_result', content: 'Your questions have been answered' }],
    { toolUseResult: { questions: Object.keys(answers).map(question => ({ question, options: OPT })), answers, ...more } });
  const lines = [user(at('03-02', '10:00:00'), 'hola'), form('10:01:00', { a: 'Sí, gracias (Recomendado)', b: 'pendejo' }), form('10:02:00', { a: 'No, no mames, gracias' }),
    form('10:03:00', { a: 'No' }, { annotations: { a: { notes: 'por favor' } } }), form('10:04:00', { a: 'pendejo' }, { questions: undefined }), form('10:05:00', { a: 'gracias' }, {})];
  lines.at(-1).isSidechain = true;
  w.put(`${P}/s1.jsonl`, lines); w.put(`${P}/s2.jsonl`, [...lines, user(at('03-02', '11:00:00'), 'sigo')]); // resumed in another file
  const call = (id, type, more) => ({ timestamp: at('05-01', '10:01:00'), type: 'response_item', payload: { type, call_id: id, ...more } });
  w.put('.codex/sessions/2026/05/01/rollout-main.jsonl', [codexMeta(at('05-01', '10:00:00'), { id: 'main' }), codexEvent(at('05-01', '10:00:03'), 'user_message', 'hola'),
    call('c1', 'function_call', { name: 'request_user_input', arguments: JSON.stringify({ questions: [{ id: 'q', options: OPT }] }) }),
    call('c1', 'function_call_output', { output: JSON.stringify({ answers: { q: { answers: ['Sí, gracias (Recomendado)', 'user_note: gracias, pendejo'] } } }) }),
    call('c2', 'function_call_output', { output: JSON.stringify({ answers: { q: { answers: ['gracias'] } } }) })]); // of another tool
  const { data } = w.run();
  assert.deepEqual([data.totals.messages, data.manners.thanks, data.manners.please, data.manners.swears], [3, 2, 1, 3]);
  assert.deepEqual(data.problems, []);
  const file = await opencode(w); if (!file) return t.diagnostic('without node:sqlite, OpenCode is not checked');
  const db = new (await import('node:sqlite')).DatabaseSync(file);
  db.prepare('insert into part values(?,?,?,?)').run('p9', '2', 'a', JSON.stringify({ type: 'tool', tool: 'question', state: { input: { questions: [{ options: OPT }, { options: OPT }] }, metadata: { answers: [['No'], ['gracias, pendejo']] } } })); db.close();
  const all = w.run('--sin', 'acme').data;
  assert.deepEqual([all.totals.messages, all.manners.thanks, all.manners.swears], [4, 4, 4]); // the "thanks" of that chat, and the form
});

async function opencode(w) {
  let sqlite; try { sqlite = await import('node:sqlite'); } catch { return null; }
  const file = path.join(w.root, '.local/share/opencode/opencode.db'); fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new sqlite.DatabaseSync(file), T = Date.parse(at('06-01'));
  db.exec('create table session(id text, parent_id text, directory text, time_updated int); create table message(id text, session_id text, time_created int, data text); create table part(id text, message_id text, session_id text, data text)');
  const say = (sid, id, role, text, more = {}) => { db.prepare('insert into message values(?,?,?,?)').run(id, sid, T, JSON.stringify({ role, time: { created: T }, modelID: 'glm-5', ...more })); db.prepare('insert into part values(?,?,?,?)').run('p' + id, id, sid, JSON.stringify({ type: 'text', text })); };
  for (const [id, parent, dir] of [['a', null, '/home/ale/web'], ['b', 'a', '/home/ale/web'], ['c', null, '/home/ale/acme']]) db.prepare('insert into session values(?,?,?,?)').run(id, parent, dir, T);
  say('a', '1', 'user', 'thanks'); say('a', '2', 'assistant', 'Done.'); say('b', '3', 'user', 'subagente'); say('c', '4', 'user', 'trabajo'); say('a', '5', 'assistant', 'Done.', { summary: true });
  db.close(); return file;
}
inWorld('OpenCode: only its own messages, and the database does not change', async (w, t) => {
  const file = await opencode(w); if (!file) return t.skip('this Node has no node:sqlite');
  const hash = () => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), before = hash();
  const { data } = w.run('--sin', 'acme');
  assert.deepEqual([data.totals.messages, data.manners.thanks, data.said.done], [1, 1, 1]);
  assert.equal(hash(), before);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['opencode.db']);
});

// Version 2: other tables. "apart" keeps the pieces of a reply in session_part, like the newest ones.
async function opencode2(w, file, apart, rows) {
  const sqlite = await import('node:sqlite'), f = path.join(w.root, file), T = Date.parse(at('07-01')); fs.mkdirSync(path.dirname(f), { recursive: true });
  const db = new sqlite.DatabaseSync(f); let n = 0;
  db.exec('create table session_v2(id text, parent_id text, directory text, time_updated int); create table session_message(id text, session_id text, type text, seq int, time_created int, data text)');
  if (apart) db.exec('create table session_part(message_id text, session_id text, ordinal int, type text, data text)');
  for (const [id, parent] of [['x', null], ['y', 'x']]) db.prepare('insert into session_v2 values(?,?,?,?)').run(id, parent, '/home/ale/web', T);
  for (const [sid, type, text, tool] of rows) {
    const id = `${file}${++n}`, ps = [{ type: 'text', text }, ...(tool ? [{ type: 'tool', name: tool, state: { input: { id: 'ask' } }, time: { created: T + n * 1000, completed: T + n * 1000 + 500 } }] : [])];
    db.prepare('insert into session_message values(?,?,?,?,?,?)').run(id, sid, type, n, T + n * 1000, JSON.stringify({ time: { created: T + n * 1000 }, ...(type === 'assistant' ? { model: { id: 'glm-5' }, content: apart ? [] : ps } : { text }) }));
    if (apart && type === 'assistant') ps.forEach((d, i) => db.prepare('insert into session_part values(?,?,?,?,?)').run(id, sid, i, d.type, JSON.stringify(d)));
  }
  db.close(); return f;
}
const CHAT2 = [['x', 'user', 'gracias'], ['x', 'synthetic', 'aviso'], ['x', 'assistant', 'Ya quedó.', 'skill'], ['x', 'assistant', 'Sigo.', 'subagent'], ['y', 'user', 'del agente'], ['x', 'user', '"Responde solo: OK"']];

inWorld('OpenCode 2: both ways of keeping a reply, without subagents, notices or "opencode run"', async (w, t) => {
  if (!(await opencode(w))) return t.skip('this Node has no node:sqlite');
  await opencode2(w, '.local/share/opencode/opencode-next.db', false, CHAT2);
  const more = await opencode2(w, 'respaldo/opencode.db', true, CHAT2.map(r => [r[0], r[1], r[2] + ' otra', r[3]]));
  const here = w.run('--sin', 'acme').data, both = w.run('--sin', 'acme', '--opencode', more).data;
  assert.deepEqual([here.totals.messages, here.manners.thanks, here.said.doneExact, here.skills], [2, 2, 1, [{ name: 'ask', count: 1 }]]);
  assert.deepEqual([both.totals.messages, both.manners.thanks, both.said.doneExact, both.skills], [4, 3, 2, [{ name: 'ask', count: 2 }]]);
  assert.deepEqual(both.problems, []);
});

inWorld('OpenCode without node:sqlite: uses the sqlite3 program, or says so and goes on', async (w, t) => {
  if (process.platform === 'win32' || !(await opencode(w))) return t.skip('needs a shell and node:sqlite to prepare the test');
  w.put(`${P}/s.jsonl`, [user(at('03-02'), 'uno')]);
  const bin = path.join(w.root, 'bin'); fs.mkdirSync(bin);
  w.run.env = { NODE_OPTIONS: '--no-experimental-sqlite', PATH: bin };
  const alone = w.run().data;
  assert.equal(alone.totals.messages, 1); assert.match(alone.problems[0], /OpenCode/);
  // A stand-in that answers like "sqlite3 -readonly -json file sql".
  fs.writeFileSync(path.join(bin, 'sqlite3'), `#!${process.execPath} --experimental-sqlite\nconst a = process.argv.slice(2); if (a[0] === '-version') process.exit(0);\nif (a[0] !== '-readonly' || a[1] !== '-json') process.exit(1);\nconst { DatabaseSync } = require('node:sqlite'); const r = new DatabaseSync(a[2], { readOnly: true }).prepare(a[3]).all(); if (r.length) console.log(JSON.stringify(r));\n`.replace(' --experimental-sqlite', ''), { mode: 0o755 });
  fs.renameSync(path.join(bin, 'sqlite3'), path.join(bin, 'sqlite3.cjs'));
  fs.writeFileSync(path.join(bin, 'sqlite3'), `#!/bin/sh\nNODE_OPTIONS= exec '${process.execPath}' '${path.join(bin, 'sqlite3.cjs')}' "$@"\n`, { mode: 0o755 });
  const both = w.run().data;
  assert.equal(both.totals.messages, 3); assert.deepEqual(both.problems, []);
});

inWorld('--sin leaves projects out, in every agent', w => {
  w.put('.claude/projects/-home-ale-acme/s.jsonl', [user(at('03-02'), 'trabajo', { cwd: '/home/ale/acme' })]);
  w.put(`${P}/s.jsonl`, [user(at('03-02'), 'mío')]);
  w.put(`${P}/mixed.jsonl`, [user(at('03-05'), 'trabajo', { cwd: '/home/ale/ACME/x' })]);
  w.put('.claude/history.jsonl', [{ display: 'trabajo', timestamp: Date.parse(at('01-05')), project: '/home/ale/acme', sessionId: 'z' }]);
  w.put('.codex/sessions/a.jsonl', [codexMeta(at('03-02'), { cwd: '/home/ale/acme' }), codexEvent(at('03-02'), 'user_message', 'trabajo')]);
  assert.equal(w.run().data.totals.messages, 5);
  assert.equal(w.run('--sin', 'acme,otro').data.totals.messages, 1);
});

inWorld('several Claude Code folders, and a shared one counts once', w => {
  w.put(`${P}/s.jsonl`, [user(at('03-02'), 'uno')]);
  w.put('acme-config/projects/-home-ale-x/t.jsonl', [user(at('03-02', '13:00:00'), 'dos')]);
  fs.mkdirSync(path.join(w.root, 'espejo')); try { fs.symlinkSync(path.join(w.root, '.claude/projects'), path.join(w.root, 'espejo/projects'), 'junction'); } catch {}
  const dirs = ['.claude', 'acme-config', 'espejo'].map(d => path.join(w.root, d)).join(',');
  assert.equal(w.run('--claude', dirs, '--sin', 'acme').data.totals.messages, 2); // the folder's own name does not hide it
  w.run.env = { CLAUDE_CONFIG_DIR: path.join(w.root, 'acme-config') };
  assert.equal(w.run().data.totals.messages, 1);
});

inWorld('nothing at all: says where it looked and what to do', w => {
  const r = w.run();
  assert.equal(r.code, 2);
  assert.match(r.err, /No encontré mensajes tuyos de 2026/); assert.match(r.err, /--chat/);
});

inWorld('--year separates one year from the next', w => {
  w.put(`${P}/s.jsonl`, [user(new Date(2025, 11, 31, 23, 59, 30).toISOString(), 'viejo'), user(new Date(2026, 0, 1, 0, 0, 30).toISOString(), 'nuevo'), user(at('01-01', '08:00:00'), 'nuevo otra vez')]);
  assert.equal(w.run().data.totals.messages, 2);
  assert.equal(w.run('--year', '2025').data.totals.messages, 1);
});

const node = (role, text, ts, more = {}) => ({ id: role + ts, message: { id: role + ts, author: { role }, create_time: Date.parse(ts) / 1000, content: { content_type: 'text', parts: [text] }, metadata: role === 'assistant' ? { model_slug: 'gpt-5-6' } : {}, ...more } });
const chatgpt = (id, ...nodes) => ({ id, title: 'x', create_time: Date.parse(at('07-01')) / 1000, mapping: { root: { id: 'root', message: null }, ...Object.fromEntries(nodes.map((n, i) => ['n' + i, n])) } });
const convA = chatgpt('a', node('system', '', at('07-01')), node('user', 'gracias', at('07-01', '10:00:00')), node('assistant', "You're absolutely right", at('07-01', '10:01:00')),
  node('user', 'instrucciones', at('07-01', '10:02:00'), { content: { content_type: 'user_editable_context' } }), node('tool', 'x', at('07-01', '10:03:00')), node('assistant', 'pensando', at('07-01', '10:03:30'), { recipient: 'python' }));
const convB = chatgpt('b', node('user', 'otra', at('07-02')));

function zip(files) { // small zip writer, deflate
  const local = [], central = []; let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const nm = Buffer.from(name), raw = Buffer.from(text), z = zlib.deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(nm.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42);
    local.push(h, nm, z); central.push(c, nm); off += 30 + nm.length + z.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22), n = Object.keys(files).length;
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(n, 8); e.writeUInt16LE(n, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...local, cd, e]);
}

inWorld('ChatGPT export: split files, in a folder and in a zip', w => {
  w.put('chat/conversations-000.json', [JSON.stringify([convA])]); w.put('chat/conversations-001.json', [JSON.stringify([convB])]);
  const r = w.run('--chat', path.join(w.root, 'chat'));
  assert.deepEqual([r.data.totals.messages, r.data.manners.thanks, r.data.said.right, r.data.agents[0].name], [2, 1, 1, 'ChatGPT']);
  const z = path.join(w.root, 'chatgpt.zip'); fs.writeFileSync(z, zip({ 'conversations-000.json': JSON.stringify([convA]), 'conversations-001.json': JSON.stringify([convB]), 'user.json': '{}' }));
  assert.equal(w.run('--chat', z).data.totals.messages, 2);
  // Any file name, next to files that are not chats, and several zips after one --chat.
  const other = path.join(w.root, 'parte 1.zip'), more = path.join(w.root, 'parte 2.zip');
  fs.writeFileSync(other, zip({ 'index.html': '<p>', 'user.json': '{"id":1}', 'feedback.json': '[{"id":1}]', 'mis chats.json': JSON.stringify([convA]) }));
  fs.writeFileSync(more, zip({ 'x/lo-que-sea.json': JSON.stringify([convB, convA]) }));
  const both = w.run('--chat', other, more, '--sin', 'nada').data;
  assert.equal(both.totals.messages, 2); assert.equal(both.agents[0].count, 2);
  fs.writeFileSync(path.join(w.root, 'otro.zip'), zip({ 'user.json': '{}' }));
  assert.match(w.run('--chat', path.join(w.root, 'otro.zip')).err, /no trae conversaciones/);
});

inWorld('claude.ai export, next to Claude Code; a bad one does not stop the rest', w => {
  w.put(`${P}/s.jsonl`, [user(at('03-02'), 'uno')]);
  w.put('ai/conversations.json', [JSON.stringify([{ uuid: 'c', chat_messages: [{ uuid: '1', sender: 'human', text: 'por favor', created_at: at('04-01') }, { uuid: '2', sender: 'assistant', content: [{ type: 'text', text: 'Ya quedó' }], created_at: at('04-01', '12:01:00') }] }])]);
  const r = w.run('--chat', path.join(w.root, 'ai'), '--chat', path.join(w.root, 'no-existe.zip'));
  assert.deepEqual([r.data.totals.messages, r.data.manners.please, r.data.said.done, r.data.problems.length], [2, 1, 1, 1]);
});

inWorld('the page asks nothing of the internet and cannot be broken by a message', w => {
  w.put(`${P}/s.jsonl`, [user(at('03-02'), '</script><script>alert(1)</script> $& $1')]);
  const { html } = w.run();
  assert.ok(!html.includes('</script><script>alert')); assert.ok(html.includes('$& $1'));
  assert.deepEqual([...html.matchAll(/https?:\/\/[^"' )]+/g)].map(m => m[0]).filter(u => u !== 'http://www.w3.org/2000/svg'), []);
  assert.match(html, /default-src 'none'/); assert.ok(!html.includes('__FONT__'));
});
