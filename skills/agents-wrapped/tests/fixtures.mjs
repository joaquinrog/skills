// Invented histories for the tests. Nobody wrote any of this.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'wrapped.mjs');
export const at = (day, time = '12:00:00') => new Date(`2026-${day}T${time}`).toISOString();

export function world() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agents-wrapped-'));
  const put = (file, lines) => { const p = path.join(root, file); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, lines.map(l => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n'); return p; };
  const run = (...args) => {
    const env = { ...process.env, HOME: root, USERPROFILE: root, XDG_DATA_HOME: path.join(root, '.local/share') };
    delete env.CLAUDE_CONFIG_DIR; delete env.CODEX_HOME;
    if (run.env) Object.assign(env, run.env);
    const r = spawnSync(process.execPath, [SCRIPT, '--no-open', '--name', 'Ale', '--out', path.join(root, 'out'), ...(args.includes('--year') ? [] : ['--year', '2026']), ...args], { env, encoding: 'utf8' });
    const json = path.join(root, 'out', `agents-wrapped-${args[args.indexOf('--year') + 1] === '2025' ? 2025 : 2026}.json`);
    return { code: r.status, err: r.stderr, out: r.stdout.trim(), data: r.status === 0 ? JSON.parse(fs.readFileSync(json, 'utf8')) : null, html: r.status === 0 ? fs.readFileSync(r.stdout.trim(), 'utf8') : '' };
  };
  return { root, put, run, clean: () => fs.rmSync(root, { recursive: true, force: true }) };
}

let n = 0;
export const user = (ts, content, more = {}) => ({ type: 'user', uuid: `u${++n}`, timestamp: ts, cwd: '/home/ale/robot', entrypoint: 'cli', message: { role: 'user', content }, ...more });
export const reply = (ts, text, more = {}) => ({ type: 'assistant', uuid: `a${++n}`, timestamp: ts, cwd: '/home/ale/robot', entrypoint: 'cli', message: { id: `m${n}`, role: 'assistant', model: 'claude-opus-5-6', content: [{ type: 'text', text }] }, ...more });
export const codexMeta = (ts, more = {}) => ({ timestamp: ts, type: 'session_meta', payload: { id: `c${++n}`, cwd: '/home/ale/tesis', source: 'cli', thread_source: 'user', ...more } });
export const codexEvent = (ts, type, message) => ({ timestamp: ts, type: 'event_msg', payload: { type, message } });
export const codexItem = (ts, type, text) => ({ timestamp: ts, type: 'event_msg', payload: { type: 'item_completed', thread_id: 't', turn_id: 'x', item: { type, id: 'i', content: [{ type: 'text', text }] } } });
