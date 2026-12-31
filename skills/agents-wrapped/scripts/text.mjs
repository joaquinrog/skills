// agents-wrapped: the word rules every reader shares. Spanish and English.

export const pad = n => (n < 10 ? '0' + n : '' + n);
export const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
export const wordCount = s => (s.match(/\S+/g) || []).length;

// Lower case without accents, but ñ stays: "coño" and "año" are not "cono" and "ano".
export const plain = s => s.toLowerCase().replace(/’/g, "'").normalize('NFD').replace(/([^n])[\u0300-\u036f]+|n[\u0300-\u0302\u0304-\u036f]+/g, (m, a) => a || 'n').normalize('NFC');

// Whole words only. JavaScript's \b does not know accents or ñ.
const words = src => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`, 'gu');

// What was pasted, quoted or coded is not something the person (or the agent) said.
export function spoken(s) {
  return s
    .replace(/```[\s\S]*?(?:```|$)/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/«[^»\n]{0,60}»|“[^”\n]{0,60}”|"[^"\n]{0,60}"/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/(?:[\w.~-]*[\\/]){2,}[\w.-]*/g, ' ');
}

const PERSON = {
  // "gracias a la API" gives a reason, not thanks. "gracias a ti" does thank.
  thanks: words('(?<!(?:dar|dando|dan|da|den|de|doy|dio) las )gracias(?! al? (?!ti|vos|usted|ustedes))|thank you|thanks(?! to )|thx|tysm|appreciate it'),
  please: words('por ?favor(?:cito)?|porfa(?:s|vor)?|porfis|xfa(?:vor)?|please|pls|plz'),
  sorry: words('perdon|perdona(?:me)?|disculpa(?:me)?|una disculpa|lo siento|sorry|my bad'),
  notThat: words('asi no|eso no(?= (?:es|era|sirve|funciona))|no era eso|no es lo que (?:pedi|te pedi|quiero|queria)|esta mal|quedo mal|otra vez mal|no sirve|no funciona|sigue igual|sigue sin|that\'?s wrong|not what i (?:asked|wanted)|(?:doesn\'?t|does not) work|still (?:not|broken|doesn\'?t|isn\'?t)|try again'),
  praise: words('perfecto|excelente|genial|increible|buenisim[oa]|me encant[ao]|que chido|esta chido|quedo (?:muy |super )?bien|bien hecho|buen trabajo|perfect|awesome|amazing|great job|nailed it|love it|well done'),
};

// [name shown on the page, pattern]. The name groups every variant.
const SWEARS = [
  ['pendejo', 'pendej\\p{L}*'],
  ['verga', 'verga\\p{L}*|vergota|alv'],
  ['mierda', 'mierd\\p{L}*'],
  ['puto', 'put[oa]s?|putad\\p{L}*|putiza|putisim\\p{L}*|hijueput\\p{L}*'],
  ['cabrón', 'cabron\\p{L}*'],
  ['chingar', 'ching(?!os?(?!\\p{L}))\\p{L}*'], // "un chingo" is a quantity
  ['no mames', 'no+ ma+m(?:es|en|ar|e)|no mms|nmms|nmames'],
  ['culero', 'culer[oa]s?'],
  ['ojete', 'ojetes?'],
  ['joder', 'joder|jodid[oa]s?|jodas?'],
  ['coño', 'coño'],
  ['carajo', 'carajos?'],
  ['fuck', '(?:mother)?fuck\\p{L}*|wtf|stfu|omfg'],
  ['shit', '(?:bull)?shit\\p{L}*'],
].map(([name, src]) => [name, words(src)]);

const count = (re, s) => (s.match(re) || []).length;

// A very long message is nearly always something pasted: a log, a transcript, somebody else's email. There, only the beginning is the person talking.
const LONG = 2000, HEAD = 300;

export function scorePerson(text) {
  const own = spoken(text.length > LONG ? text.slice(0, HEAD) : text), raw = own.normalize('NFC').toLowerCase().replace(/\s+/g, ' '), t = plain(raw); // same length, letter by letter
  const out = { words: wordCount(text), question: /[?¿]/.test(own) ? 1 : 0, swears: {}, forms: {} };
  for (const [k, re] of Object.entries(PERSON)) out[k] = count(re, t);
  for (const [name, re] of SWEARS) for (const m of t.matchAll(re)) { inc(out.swears, name); inc((out.forms[name] ||= {}), raw.length === t.length ? raw.slice(m.index, m.index + m[0].length) : m[0]); }
  return out;
}

// "Ya quedó" and its cousins, only as a claim: not "aún no quedó", not "listo para que lo pruebes", not "once it's done".
const NOT_YET = '(?<!(?:no|aun no|todavia no|nada|not|when|once|until|cuando|si|if) )';
const SAID_DONE = [
  words(`${NOT_YET}ya (?:te )?qued(?:o|aron)`),
  words(`${NOT_YET}qued(?:o|aron) (?:todo |muy |bien )?list[oa]s?`),
  words(`${NOT_YET}(?:ya )?esta(?:n)? list[oa]s?(?! para)`),
  /(?:^|[\n.!¡:*]\s*)(?:todo )?list[oa]s?\s*[.,!:*\n]/gu,
  /(?:^|[\n.!:*]\s*)(?:all )?done\s*[.!:*,\n]/gu,
  words(`${NOT_YET}(?:it'?s|it is|everything is|everything's|that's|i'm|we're|all) done`),
  words('all set'),
];
const SAID_EXACT = SAID_DONE[0];
const SAID_RIGHT = words('(?<!no )tienes (?:toda la |mucha )?razon|(?:you\'re|you are) (?:absolutely |totally |completely |quite )?right');

export function scoreReply(text) {
  const t = plain(spoken(text)).replace(/[ \t]+/g, ' ') + '\n';
  const hit = re => { re.lastIndex = 0; const ok = re.test(t); re.lastIndex = 0; return ok; };
  return { words: wordCount(text), done: SAID_DONE.some(hit), doneExact: hit(SAID_EXACT), right: hit(SAID_RIGHT) };
}

// Text that arrives as "user" but nobody typed: notices, reminders, orders from another agent, T3 Code picking up a turn that was cut.
const FROM_AGENT = /^Continue where you left off\. Your last turn was cut short|^(?:Ultrathink: )?\[T3 Code: the agent in|^Another (?:Claude|agent) session sent/;
const SYSTEM_TAG = /^<\/?[a-zA-Z]+[-_][a-zA-Z_-]+[\s>]/;

// Returns what the person typed, or null when it was not a person.
export function typed(raw) {
  let t = String(raw || '')
    .replace(/<system-reminder>[\s\S]*?(?:<\/system-reminder>|$)/g, '')
    .replace(/<(pasted_content|ide_[a-z_]+|attached_files|environment_context)\b[^>]*>[\s\S]*?(?:<\/\1[^>]*>|$)/g, '\n')
    .trim();
  const hadPaste = t.length < String(raw || '').trim().length && /<pasted_content/.test(raw);
  const ide = t.lastIndexOf('## My request for Codex:');
  if (ide !== -1) t = t.slice(ide + 24).trim();
  t = t.replace(/\[(?:Image|Pasted text|Screenshot)[^\]\n]*\]/g, m => (m.length < 80 ? ' ' : m)).replace(/[ \t]+/g, ' ').trim();
  const media = hadPaste || /\[(?:Image|Pasted text) /.test(raw);
  // T3 Code moved the chat to another agent: it sends a summary, and what the person wrote comes at the end.
  if (t.startsWith('Context handoff (')) { const i = t.lastIndexOf('\nUser message:'); t = i === -1 ? '' : t.slice(i + 14).trim(); }
  if (!t) return media ? '' : null;
  if (FROM_AGENT.test(t) || SYSTEM_TAG.test(t) || t.startsWith('[Request interrupted') || t.startsWith('This session is being continued') || t.startsWith('Caveat: The messages below')) return null;
  return t;
}
