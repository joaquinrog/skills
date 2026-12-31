import test from 'node:test';
import assert from 'node:assert/strict';
import { plain, scorePerson, scoreReply, typed } from '../scripts/text.mjs';
import { defaultYear, prettyModel } from '../scripts/stats.mjs';
import { machineFolder, skipper } from '../scripts/sources.mjs';
import os from 'node:os';

const swears = t => Object.values(scorePerson(t).swears).reduce((a, b) => a + b, 0);

test('gracias: only when it thanks', () => {
  for (const t of ['gracias', 'Muchas GRACIAS!', 'gracias a ti', 'gracias por la ayuda', 'thank you', 'thanks, bro', 'thx']) assert.equal(scorePerson(t).thanks, 1, t);
  for (const t of ['funciona gracias a la API', 'gracias al sensor', 'un correo para dar las gracias', 'pon «gracias» en el botón', 'thanks to the cache', 'el archivo de ty']) assert.equal(scorePerson(t).thanks, 0, t);
  assert.equal(scorePerson('gracias, gracias').thanks, 2);
});

test('swears in Spanish and English, grouped by root', () => {
  for (const t of ['pendejo', 'qué pendejada', 'a la verga', 'mierda', 'puta madre', 'cabrón', 'chingada', 'chinga tu madre', 'alv', 'no mames', 'nmms', 'fucking', 'shit', 'wtf']) assert.equal(swears(t), 1, t);
  for (const t of ['wey, ya', 'un chingo de archivos', 'hay chingos', 'put the file here', 'la computadora', 'el año pasado', 'reputación', 'cabrá en la caja', '`shit.py`', 'https://x.com/fuck']) assert.equal(swears(t), 0, t);
  assert.deepEqual(scorePerson('pendejo, qué pendejada, verga').swears, { pendejo: 2, verga: 1 });
});

test('manners, corrections and praise', () => {
  const s = scorePerson('Por favor, perdón, así no. Perfecto, please');
  assert.deepEqual([s.please, s.sorry, s.notThat, s.praise], [2, 1, 1, 1]);
});

test('plain keeps ñ', () => assert.equal(plain('ÁÉ añó COÑO qué'), 'ae año coño que'));

test('"ya quedó" only as a claim', () => {
  for (const t of ['Ya quedó.', 'Quedó listo el botón', 'Listo: abre la página', '**Listo.** Mira', 'Done.', 'All set!', "It's done", 'Ya está lista.']) assert.equal(scoreReply(t).done, true, t);
  for (const t of ['La lista de tareas', 'Aún no quedó listo', 'Todavía no ya quedó', "when it's done I will", 'El botón «ya quedó» sigue', 'Dime cuando esté']) assert.equal(scoreReply(t).done, false, t);
});

test('"tienes razón"', () => {
  for (const t of ['Tienes razón, lo cambio', 'Tienes toda la razón', "You're absolutely right!", 'You’re right']) assert.equal(scoreReply(t).right, true, t);
  for (const t of ['no tienes razón', 'the right side']) assert.equal(scoreReply(t).right, false, t);
});

test('in a very long message only the beginning is the person', () => {
  const log = 'línea del registro. '.repeat(150) + 'Gracias, bye. ¿Quién es? wtf';
  const s = scorePerson('Pinche error, porfa revisa: ' + log);
  assert.deepEqual([s.please, s.thanks, s.question, Object.keys(s.swears).length], [1, 0, 0, 0]); assert.ok(s.words > 450);
  assert.equal(scorePerson('Porfa. ' + 'Te cuento cómo va. '.repeat(60) + 'Gracias.').thanks, 1); // long, but typed
});

test('T3 Code moves a chat to another agent: only what the person wrote', () => {
  assert.equal(typed('Context handoff (full_thread_summary):\nProvider context handoff. Thread: x.\nUser message:\nviejo\n\nUser message:\n¿Cómo va?'), '¿Cómo va?');
  assert.equal(typed('Context handoff (full_thread_summary):\nProvider context handoff.'), null);
});

test('typed drops what nobody typed', () => {
  for (const t of ['<task-notification>x</task-notification>', '<local-command-stdout>x</local-command-stdout>', '[Request interrupted by user]', 'This session is being continued from', 'Ultrathink: [T3 Code: the agent in T3 thread "x" sent this message, not the user.] hazlo', 'Continue where you left off. Your last turn was cut short, so a command may not have finished', '[T3 Code: the agent in T3 thread "x" sent this message, not the user.] haz algo', '<system-reminder>x</system-reminder>', '']) assert.equal(typed(t), null, t);
  assert.equal(typed('<system-reminder>x</system-reminder>\nhola'), 'hola');
  assert.equal(typed('mira <pasted_content id="1">fuck</pasted_content id="1">'), 'mira');
  assert.equal(typed('[Image #1]'), '');
  assert.equal(typed('<div> no se ve'), '<div> no se ve');
});

test('year: January still belongs to the one that ended', () => {
  assert.equal(defaultYear(new Date(2027, 0, 1)), 2026);
  assert.equal(defaultYear(new Date(2027, 0, 31, 23)), 2026);
  assert.equal(defaultYear(new Date(2027, 1, 1)), 2027);
  assert.equal(defaultYear(new Date(2026, 11, 31)), 2026);
});

test('model names', () => {
  assert.equal(prettyModel('claude-opus-5-6'), 'Opus 5.6');
  assert.equal(prettyModel('claude-3-5-sonnet-20241022'), 'Sonnet 3.5');
  assert.equal(prettyModel('gpt-5.6-sol'), 'GPT-5.6 Sol');
});

test('--sin and program folders', () => {
  const skip = skipper(['mi trabajo', 'ACME']);
  assert.ok(skip('/home/ale/acme/web')); assert.ok(skip('/home/ale/mi trabajo')); assert.ok(skip('-home-ale-mi-trabajo')); assert.ok(!skip('/home/ale/robot'));
  assert.ok(!skipper(['', ' '])('/home/ale'));
  assert.ok(machineFolder('/tmp/x')); assert.ok(machineFolder('C:\\Users\\ale\\AppData\\Local\\Temp\\x')); assert.ok(machineFolder(os.homedir() + '/.cache/x'));
  assert.ok(!machineFolder(os.homedir() + '/tmp-robot')); assert.ok(!machineFolder(os.homedir()));
});
