#!/usr/bin/env node
// agents-wrapped: your year with your AI agents, from the history already on this computer.
// Adapted from claude-wrapped, by Nate Herk (MIT). Nothing is uploaded.
//
//   node wrapped.mjs [--year 2026] [--name Ale] [--sin "trabajo,cliente"] [--chat <zip or folder>...] [--claude <dir,dir>] [--opencode <db,db>] [--out <dir>] [--no-open]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';
import { claudeDirs, codexDir, opencodeDbs, readClaude, readCodex, readOpencode, skipper } from './sources.mjs';
import { readChats } from './chat-export.mjs';
import { collector, defaultYear, summarize } from './stats.mjs';

const log = (...a) => process.stderr.write(a.join(' ') + '\n');
if (Number(process.versions.node.split('.')[0]) < 18) { log(`Tienes Node ${process.versions.node} y hace falta el 18 o uno más nuevo.`); process.exit(3); }
process.removeAllListeners('warning'); // node:sqlite prints an "experimental" notice
process.on('warning', () => {});

const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const argv = process.argv.slice(2);
const all = name => argv.flatMap((a, i) => (a === '--' + name && argv[i + 1] && !argv[i + 1].startsWith('--') ? [argv[i + 1]] : a.startsWith(`--${name}=`) ? [a.slice(name.length + 3)] : []));
// --chat a.zip b.zip --chat c.zip
const chats = argv.flatMap((a, i) => { if (a.startsWith('--chat=')) return [a.slice(7)]; if (a !== '--chat') return []; const end = argv.findIndex((b, j) => j > i && b.startsWith('--')); return argv.slice(i + 1, end === -1 ? undefined : end); });
const arg = name => all(name).at(-1);

const year = arg('year') ? Number(arg('year')) : defaultYear(new Date());
if (!Number.isInteger(year) || year < 2000 || year > 2100) { log('--year lleva un año, por ejemplo: --year 2026'); process.exit(2); }
const outDir = path.resolve(arg('out') || path.join(os.homedir(), 'agents-wrapped'));
const since = new Date(year, 0, 1).getTime();
const skip = skipper(all('sin').flatMap(s => s.split(',')));
const c = collector(year);

const claude = claudeDirs(arg('claude')), codex = codexDir(), dbs = opencodeDbs(arg('opencode'));
const problems = [];
async function read(name, job) {
  const before = c.A.prompts;
  try { await job(); } catch (e) {
    problems.push(e.message === 'NO_SQLITE' ? 'OpenCode: para leerlo hace falta Node 22.13 o más nuevo, o el programa sqlite3. Lo dejé fuera.' : `${name}: no lo pude leer (${e.message}). Lo dejé fuera.`);
  }
  log(`  ${name}: ${(c.A.prompts - before).toLocaleString('es-MX')} mensajes tuyos`);
}

log(`Tu ${year} con tus agentes. Esto puede tardar un minuto.`);
await read('Claude Code', () => readClaude({ dirs: claude, since, skip, add: c.add, seenSession: new Set() }));
await read('Codex', () => readCodex({ dir: codex, since, skip, add: c.add }));
await read('OpenCode', () => readOpencode({ files: dbs, since, skip, add: c.add }));
for (const input of chats) await read(path.basename(input), async () => readChats({ input, add: c.add }));
for (const p of problems) log('  ' + p);

if (!c.A.prompts) {
  log(`\nNo encontré mensajes tuyos de ${year}. Busqué en ${[...claude, codex, path.join('~', '.local', 'share', 'opencode')].join(', ')}.`);
  log(`Si usas ChatGPT o claude.ai, descarga tus datos desde su configuración y agrega --chat "<el zip>". Si buscas otro año: --year ${year - 1}.`);
  process.exit(2);
}

function yourName() {
  const given = arg('name'); if (given) return given;
  let n = ''; try { n = execFileSync('git', ['config', '--global', 'user.name'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().split(/\s+/)[0]; } catch {}
  if (!n) try { n = os.userInfo().username; } catch {}
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : '';
}

const data = summarize(c, yourName().slice(0, 24));
fs.mkdirSync(outDir, { recursive: true });
const page = path.join(outDir, `agents-wrapped-${year}.html`);
const font = fs.readFileSync(path.join(ASSETS, 'archivo.woff2')).toString('base64');
fs.writeFileSync(page, fs.readFileSync(path.join(ASSETS, 'template.html'), 'utf8')
  .replace('/*__DATA__*/null', () => JSON.stringify(data).replace(/</g, '\\u003c'))
  .replace('__FONT__', () => font));
// The agent reads this file, so it carries totals only: no messages, projects or paths.
const { first, heat, ...totals } = data;
fs.writeFileSync(path.join(outDir, `agents-wrapped-${year}.json`), JSON.stringify({ ...totals, problems }, null, 2));

const t = data.totals;
log(`\nListo: ${t.messages.toLocaleString('es-MX')} mensajes en ${t.days} ${t.days === 1 ? 'día' : 'días'}.`);
console.log(page);

if (!argv.includes('--no-open')) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', page]] : process.platform === 'darwin' ? ['open', [page]] : ['xdg-open', [page]];
  try { spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => log('Ábrela tú en el navegador.')).unref(); } catch {}
}
