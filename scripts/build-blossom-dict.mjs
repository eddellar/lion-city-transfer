#!/usr/bin/env node
/**
 * Builds the offline Word-Blossom (辩论社 · 词林飞花令) dictionary & O-Level/STEM
 * theme-extension bundle for Lion City Transfer Student (public/data/blossom-dict.json).
 *
 * Separate from curriculum packs so validate-schema.mjs remains 100% untouched.
 * Zero external network calls.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const LION_DATA_DIR = path.join(ROOT_DIR, 'public', 'data');
const LEX_DATA_DIR = 'D:/learning-hub/apps/lexistar-cn-junior/public/data';

const VALID_TWO_LETTER = new Set([
  'am', 'an', 'as', 'at', 'ax', 'be', 'by', 'do', 'go', 'he', 'hi', 'if',
  'in', 'is', 'it', 'me', 'my', 'no', 'of', 'oh', 'ok', 'on', 'or', 'ox',
  'so', 'to', 'up', 'us', 'we',
]);

const JUNK_WORDS = new Set([
  'aaa', 'abb', 'abc', 'aba', 'etc', 'eg', 'ie', 'vs', 'mr', 'mrs', 'ms',
  'dr', 'st', 'rd', 'nd', 'th', 'ii', 'iii', 'iv', 'vi', 'vii', 'viii',
  'ix', 'xi', 'xii', 'cm', 'mm', 'km', 'kg', 'mg', 'ml', 'hz', 'khz',
  'mhz', 'gb', 'mb', 'kb', 'tb', 'pdf', 'url', 'www', 'http', 'https',
  'html', 'css', 'json', 'xml', 'sql', 'api', 'cpu', 'gpu', 'ram', 'rom',
  'usb', 'led', 'lcd', 'dvd', 'atm', 'diy', 'faq', 'vip', 'ufo', 'ceo',
  'bbc', 'cnn', 'usa', 'uk', 'sg', 'cn', 'un', 'eu', 'who', 'ngo', 'gpa',
  'psle', 'seab', 'moe', 'mrt', 'hdb', 'co', 'sox', 'nox', 'hcl', 'nacl',
  'hno', 'koh', 'naoh', 'ph', 'mol', 'dm', 'pa', 'kpa', 'kj', 'kw', 'kwh',
  'emf', 'ac', 'dc', 'pm', 'bc', 'ad', 'est', 'gmt', 'utc', 'jan', 'feb',
  'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
  'mon', 'tue', 'tues', 'wed', 'thu', 'thur', 'fri', 'sat', 'sun',
]);

const LION_THEME_EXTRAS = {
  environment: [
    'earth', 'nature', 'green', 'clean', 'tree', 'forest', 'jungle', 'plant', 'leaf', 'flower',
    'river', 'ocean', 'sea', 'lake', 'rain', 'wind', 'sun', 'solar', 'cloud', 'storm', 'flood',
    'drought', 'climate', 'weather', 'heat', 'warming', 'air', 'water', 'soil', 'sand', 'rock',
    'mountain', 'island', 'coast', 'coral', 'reef', 'animal', 'wildlife', 'bird', 'fish', 'whale',
    'turtle', 'tiger', 'panda', 'species', 'habitat', 'ecology', 'ecosystem', 'carbon', 'oxygen',
    'fuel', 'coal', 'oil', 'gas', 'smoke', 'smog', 'waste', 'trash', 'rubbish', 'litter', 'plastic',
    'recycle', 'reuse', 'reduce', 'save', 'protect', 'conserve', 'pollute', 'pollution', 'energy',
    'power', 'renewable', 'sustainable', 'organic', 'garden', 'park', 'farm', 'crop', 'harvest',
  ],
  digital_ai: [
    'tech', 'technology', 'digital', 'smart', 'computer', 'laptop', 'tablet', 'phone', 'mobile',
    'screen', 'keyboard', 'mouse', 'chip', 'sensor', 'robot', 'drone', 'machine', 'engine', 'laser',
    'internet', 'web', 'website', 'network', 'wifi', 'online', 'offline', 'virtual', 'cyber', 'cloud',
    'data', 'code', 'coding', 'program', 'software', 'hardware', 'app', 'algorithm', 'model', 'system',
    'server', 'file', 'link', 'email', 'message', 'chat', 'video', 'audio', 'photo', 'camera', 'media',
    'search', 'click', 'scroll', 'type', 'save', 'download', 'upload', 'update', 'hack', 'hacker',
    'privacy', 'password', 'security', 'account', 'user', 'platform', 'device', 'gadget', 'battery',
    'signal', 'satellite', 'future', 'modern', 'innovate', 'innovation', 'invent', 'invention', 'auto',
  ],
  ageing_health: [
    'health', 'healthy', 'body', 'mind', 'brain', 'heart', 'lung', 'blood', 'bone', 'muscle', 'skin',
    'eye', 'ear', 'tooth', 'sleep', 'rest', 'diet', 'food', 'fruit', 'vegetable', 'water', 'vitamin',
    'protein', 'sugar', 'salt', 'fat', 'fit', 'fitness', 'sport', 'exercise', 'walk', 'run', 'swim',
    'yoga', 'doctor', 'nurse', 'dentist', 'surgeon', 'patient', 'hospital', 'clinic', 'ward', 'care',
    'medicine', 'drug', 'pill', 'vaccine', 'cure', 'heal', 'treat', 'treatment', 'therapy', 'checkup',
    'ill', 'sick', 'disease', 'virus', 'germ', 'fever', 'cough', 'cold', 'flu', 'pain', 'ache', 'stress',
    'elderly', 'senior', 'older', 'age', 'ageing', 'aging', 'retire', 'pension', 'family', 'grandpa',
    'grandma', 'support', 'wheelchair', 'welfare', 'lifespan', 'longevity', 'mental', 'wellbeing',
  ],
  education_resilience: [
    'school', 'class', 'classroom', 'student', 'pupil', 'teacher', 'tutor', 'mentor', 'coach', 'exam',
    'test', 'quiz', 'grade', 'score', 'mark', 'study', 'learn', 'read', 'write', 'think', 'solve',
    'book', 'textbook', 'notebook', 'library', 'desk', 'pen', 'pencil', 'paper', 'lesson', 'course',
    'subject', 'homework', 'project', 'essay', 'debate', 'speech', 'club', 'team', 'goal', 'dream',
    'plan', 'habit', 'skill', 'talent', 'effort', 'focus', 'practice', 'practise', 'review', 'revise',
    'brave', 'courage', 'grit', 'hope', 'hopeful', 'strong', 'calm', 'patient', 'proud', 'fail',
    'failure', 'mistake', 'try', 'retry', 'grow', 'growth', 'improve', 'progress', 'succeed', 'success',
    'win', 'prize', 'award', 'medal', 'leader', 'trust', 'support', 'inspire', 'motivate', 'resilient',
  ],
  civic_community: [
    'city', 'town', 'village', 'nation', 'country', 'state', 'public', 'citizen', 'people', 'resident',
    'neighbour', 'neighbor', 'community', 'society', 'group', 'club', 'union', 'council', 'leader',
    'mayor', 'minister', 'government', 'law', 'rule', 'policy', 'tax', 'vote', 'election', 'court',
    'judge', 'police', 'officer', 'safety', 'peace', 'order', 'right', 'duty', 'fair', 'equal',
    'justice', 'freedom', 'respect', 'trust', 'honest', 'kind', 'share', 'help', 'serve', 'service',
    'volunteer', 'charity', 'donate', 'donation', 'fund', 'welfare', 'housing', 'park', 'library',
    'transport', 'bus', 'train', 'metro', 'road', 'bridge', 'market', 'shop', 'bank', 'work', 'job',
    'trade', 'economy', 'price', 'budget', 'news', 'press', 'report', 'forum', 'voice', 'harmony',
  ],
  heritage_society: [
    'culture', 'tradition', 'custom', 'heritage', 'history', 'past', 'ancient', 'classic', 'legacy',
    'story', 'legend', 'myth', 'fable', 'poem', 'poetry', 'song', 'music', 'opera', 'dance', 'drama',
    'art', 'artist', 'paint', 'painting', 'craft', 'pottery', 'silk', 'jade', 'bronze', 'ink', 'brush',
    'festival', 'holiday', 'feast', 'parade', 'lantern', 'dragon', 'lion', 'mooncake', 'firework',
    'temple', 'mosque', 'church', 'palace', 'castle', 'museum', 'gallery', 'monument', 'statue', 'relic',
    'family', 'ancestor', 'root', 'roots', 'language', 'dialect', 'accent', 'script', 'food', 'cuisine',
    'dish', 'spice', 'tea', 'recipe', 'dress', 'costume', 'festival', 'ritual', 'ceremony', 'wedding',
    'empire', 'dynasty', 'king', 'queen', 'emperor', 'scholar', 'memory', 'identity', 'pride', 'preserve',
  ],
  narrative_general: [
    'story', 'tale', 'plot', 'scene', 'chapter', 'hero', 'villain', 'friend', 'stranger', 'voice',
    'whisper', 'shout', 'laugh', 'smile', 'frown', 'sigh', 'tear', 'tears', 'cry', 'gasp', 'blink',
    'stare', 'glance', 'gaze', 'step', 'rush', 'dash', 'creep', 'freeze', 'tremble', 'shiver', 'sweat',
    'shadow', 'light', 'glow', 'spark', 'flash', 'flame', 'smoke', 'mist', 'fog', 'rain', 'storm',
    'thunder', 'wind', 'breeze', 'dawn', 'dusk', 'sunset', 'twilight', 'midnight', 'silence', 'echo',
    'bright', 'dark', 'dim', 'pale', 'vivid', 'crisp', 'cold', 'warm', 'fierce', 'gentle', 'quiet',
    'sudden', 'sharp', 'swift', 'heavy', 'hollow', 'bitter', 'sweet', 'happy', 'sad', 'angry', 'calm',
    'scared', 'afraid', 'nervous', 'anxious', 'proud', 'lonely', 'guilty', 'curious', 'eager', 'brave',
  ],
  stem_math: [
    'math', 'maths', 'number', 'digit', 'zero', 'one', 'two', 'three', 'four', 'five', 'ten', 'hundred',
    'plus', 'minus', 'sum', 'total', 'product', 'quotient', 'factor', 'multiple', 'prime', 'even', 'odd',
    'whole', 'integer', 'fraction', 'decimal', 'percent', 'percentage', 'ratio', 'rate', 'scale', 'index',
    'power', 'root', 'square', 'cube', 'algebra', 'term', 'linear', 'quadratic', 'equation', 'formula',
    'function', 'graph', 'axis', 'origin', 'slope', 'gradient', 'curve', 'line', 'point', 'plane',
    'angle', 'degree', 'radian', 'sine', 'cosine', 'tangent', 'triangle', 'circle', 'radius', 'diameter',
    'chord', 'arc', 'sector', 'polygon', 'rectangle', 'rhombus', 'prism', 'cylinder', 'cone', 'sphere',
    'length', 'width', 'height', 'base', 'area', 'surface', 'volume', 'perimeter', 'vector', 'matrix',
    'mean', 'median', 'mode', 'range', 'chance', 'probability', 'sample', 'data', 'set', 'limit', 'proof',
  ],
  stem_physics: [
    'physics', 'force', 'mass', 'weight', 'gravity', 'motion', 'speed', 'velocity', 'distance', 'time',
    'work', 'energy', 'power', 'heat', 'thermal', 'kelvin', 'celsius', 'joule', 'watt', 'newton',
    'pascal', 'hertz', 'volt', 'ampere', 'ohm', 'coulomb', 'tesla', 'metre', 'meter', 'second', 'gram',
    'wave', 'crest', 'trough', 'pitch', 'loudness', 'echo', 'sound', 'light', 'ray', 'beam', 'shadow',
    'mirror', 'lens', 'focus', 'image', 'prism', 'colour', 'color', 'spectrum', 'laser', 'radio', 'radar',
    'charge', 'current', 'voltage', 'circuit', 'wire', 'cell', 'battery', 'switch', 'lamp', 'bulb',
    'resistor', 'fuse', 'earth', 'magnet', 'pole', 'field', 'coil', 'motor', 'generator', 'transformer',
    'solid', 'liquid', 'gas', 'plasma', 'density', 'pressure', 'vacuum', 'friction', 'moment', 'pivot',
    'lever', 'pulley', 'spring', 'pendulum', 'orbit', 'planet', 'atom', 'nucleus', 'proton', 'neutron',
    'electron', 'alpha', 'beta', 'gamma', 'decay', 'fission', 'fusion', 'state', 'melt', 'boil', 'freeze',
  ],
  stem_chem: [
    'chemistry', 'chemical', 'atom', 'ion', 'cation', 'anion', 'proton', 'neutron', 'electron', 'shell',
    'orbit', 'element', 'symbol', 'period', 'group', 'metal', 'alloy', 'steel', 'brass', 'bronze', 'iron',
    'copper', 'zinc', 'silver', 'gold', 'sodium', 'potassium', 'calcium', 'magnesium', 'aluminium',
    'aluminum', 'carbon', 'silicon', 'nitrogen', 'oxygen', 'sulfur', 'sulphur', 'chlorine', 'bromine',
    'iodine', 'fluorine', 'hydrogen', 'helium', 'neon', 'argon', 'acid', 'alkali', 'base', 'salt', 'oxide',
    'water', 'steam', 'ice', 'gas', 'liquid', 'solid', 'vapour', 'vapor', 'solution', 'solvent', 'solute',
    'mixture', 'pure', 'impure', 'compound', 'molecule', 'bond', 'ionic', 'covalent', 'metallic', 'lattice',
    'mole', 'mass', 'formula', 'equation', 'react', 'reaction', 'rate', 'catalyst', 'enzyme', 'redox',
    'rust', 'burn', 'flame', 'smoke', 'ash', 'fuel', 'crude', 'oil', 'alkane', 'alkene', 'alcohol',
    'ester', 'polymer', 'plastic', 'filter', 'distil', 'distill', 'crystal', 'pulp', 'smell', 'colour',
  ],
  stem_lab_cmd: [
    'lab', 'experiment', 'test', 'trial', 'sample', 'result', 'data', 'table', 'graph', 'chart', 'plot',
    'label', 'scale', 'unit', 'error', 'fair', 'control', 'variable', 'constant', 'method', 'step',
    'safety', 'goggles', 'gloves', 'apron', 'flame', 'burner', 'beaker', 'flask', 'tube', 'pipette',
    'burette', 'funnel', 'filter', 'dish', 'basin', 'tongs', 'clamp', 'stand', 'tripod', 'gauze', 'mat',
    'balance', 'scale', 'ruler', 'timer', 'stopwatch', 'thermometer', 'ammeter', 'voltmeter', 'magnet',
    'state', 'name', 'list', 'give', 'define', 'describe', 'explain', 'compare', 'contrast', 'predict',
    'suggest', 'deduce', 'infer', 'calculate', 'compute', 'find', 'solve', 'show', 'prove', 'verify',
    'sketch', 'draw', 'plot', 'measure', 'record', 'observe', 'check', 'repeat', 'average', 'estimate',
    'outline', 'evaluate', 'discuss', 'justify', 'identify', 'classify', 'determine', 'hence', 'conclude',
  ],
};

const EVERYDAY_EXTRA_WORDS = [
  'apple', 'banana', 'orange', 'pear', 'peach', 'grape', 'melon', 'mango', 'lemon', 'cherry',
  'bread', 'rice', 'noodle', 'cake', 'egg', 'milk', 'tea', 'coffee', 'juice', 'pizza', 'soup', 'salad',
  'cat', 'dog', 'bird', 'fish', 'horse', 'cow', 'pig', 'sheep', 'goat', 'duck', 'chicken', 'rabbit',
  'tiger', 'lion', 'bear', 'panda', 'wolf', 'fox', 'deer', 'monkey', 'elephant', 'zebra', 'giraffe',
  'red', 'yellow', 'blue', 'green', 'purple', 'pink', 'brown', 'black', 'white', 'grey', 'gray', 'gold',
  'home', 'house', 'room', 'door', 'window', 'table', 'chair', 'bed', 'clock', 'lamp', 'key', 'bag',
  'shirt', 'coat', 'dress', 'hat', 'shoe', 'shoes', 'sock', 'socks', 'watch', 'ring', 'umbrella',
  'car', 'bus', 'train', 'bike', 'ship', 'boat', 'plane', 'road', 'street', 'station', 'airport',
  'father', 'mother', 'dad', 'mom', 'mum', 'brother', 'sister', 'son', 'daughter', 'baby', 'child',
  'happy', 'sad', 'angry', 'tired', 'hungry', 'thirsty', 'big', 'small', 'tall', 'short', 'long', 'fast',
  'slow', 'new', 'old', 'young', 'good', 'bad', 'nice', 'fine', 'great', 'cool', 'easy', 'hard', 'free',
  'eat', 'drink', 'sleep', 'wake', 'walk', 'run', 'jump', 'sit', 'stand', 'look', 'see', 'hear', 'say',
  'tell', 'ask', 'talk', 'speak', 'read', 'write', 'play', 'work', 'make', 'take', 'give', 'get', 'go',
  'come', 'know', 'think', 'feel', 'want', 'need', 'like', 'love', 'hate', 'help', 'open', 'close',
  'start', 'stop', 'begin', 'end', 'find', 'lose', 'win', 'buy', 'sell', 'pay', 'send', 'bring', 'carry',
  'hold', 'keep', 'turn', 'move', 'live', 'grow', 'fly', 'swim', 'drive', 'ride', 'climb', 'fall', 'rise',
];

const EXTRA_IRREGULAR_STEMS = {
  children: 'child',
  men: 'man',
  women: 'woman',
  feet: 'foot',
  teeth: 'tooth',
  geese: 'goose',
  mice: 'mouse',
  people: 'person',
  oxen: 'ox',
  knives: 'knife',
  wives: 'wife',
  lives: 'life',
  leaves: 'leaf',
  wolves: 'wolf',
  halves: 'half',
  shelves: 'shelf',
  thieves: 'thief',
  better: 'good',
  best: 'good',
  worse: 'bad',
  worst: 'bad',
  farther: 'far',
  farthest: 'far',
  further: 'far',
  furthest: 'far',
  less: 'little',
  least: 'little',
  more: 'much',
  most: 'much',
  am: 'be',
  is: 'be',
  are: 'be',
  was: 'be',
  were: 'be',
  been: 'be',
  being: 'be',
  has: 'have',
  had: 'have',
  having: 'have',
  does: 'do',
  did: 'do',
  done: 'do',
  goes: 'go',
  went: 'go',
  gone: 'go',
};

function isCleanWord(w) {
  if (!/^[a-z]{2,22}$/.test(w)) return false;
  if (w.length === 2) return VALID_TWO_LETTER.has(w);
  if (JUNK_WORDS.has(w)) return false;
  if (!/[aeiouy]/.test(w)) return false;
  return true;
}

function main() {
  const words = new Set();
  const freq = new Map();
  const irregularStems = { ...EXTRA_IRREGULAR_STEMS };

  const addTrusted = (raw) => {
    const s = String(raw || '').toLowerCase().trim();
    if (isCleanWord(s)) words.add(s);
  };

  const addObserved = (raw) => {
    const s = String(raw || '').toLowerCase().trim();
    if (!isCleanWord(s)) return;
    freq.set(s, (freq.get(s) || 0) + 1);
  };

  const extractFromText = (txt) => {
    for (const m of String(txt || '').matchAll(/\b[A-Za-z]{2,22}\b/g)) {
      const tok = m[0];
      if (/^[A-Z]/.test(tok) && (m.index ?? 0) > 0) continue;
      if (/^[A-Z]{2,}$/.test(tok)) continue;
      addObserved(tok);
    }
  };

  // 1. Lion City Transfer own 8 packs + uk-us variants
  for (const f of [
    'p0-bridge.json', 'p0-core.json', 'p1-distinction.json', 'p2-polish.json',
    'stem-math.json', 'stem-physics.json', 'stem-chem.json', 'stem-lab.json',
  ]) {
    const p = path.join(LION_DATA_DIR, f);
    if (!fs.existsSync(p)) continue;
    for (const it of JSON.parse(fs.readFileSync(p, 'utf8'))) {
      for (const part of String(it.headword || '').split(/[\s-]+/)) addTrusted(part);
      (it.word_family || []).forEach((x) => addTrusted(String(x).split(/\s+/)[0]));
      (it.confusable_distractors || []).forEach((c) => addTrusted(c.word));
      (it.collocations || []).forEach(extractFromText);
      extractFromText(it.en_definition);
      extractFromText(it.olevel_cloze?.sentence);
    }
  }
  const lionVarPath = path.join(LION_DATA_DIR, 'uk-us-variants.json');
  if (fs.existsSync(lionVarPath)) {
    const v = JSON.parse(fs.readFileSync(lionVarPath, 'utf8'));
    for (const [a, b] of [...Object.entries(v.usToUk || {}), ...Object.entries(v.ukToUs || {})]) {
      addTrusted(a);
      addTrusted(b);
    }
  }

  // 2. LexiStar CN Junior basic/junior corpus (so everyday words like apple/school/weather are covered)
  if (fs.existsSync(LEX_DATA_DIR)) {
    for (const f of ['tier0-primary.json', 'tier1-grade7.json', 'tier2-grade8.json', 'tier3-grade9.json', 'tier4-phrases.json']) {
      const p = path.join(LEX_DATA_DIR, f);
      if (!fs.existsSync(p)) continue;
      for (const it of JSON.parse(fs.readFileSync(p, 'utf8'))) {
        for (const part of String(it.headword || '').split(/[\s-]+/)) addTrusted(part);
        if (it.word_forms) {
          for (const [k, v] of Object.entries(it.word_forms)) {
            if (Array.isArray(v)) {
              v.forEach((x) => addTrusted(String(x).split(/\s+/)[0]));
            } else {
              const form = String(v || '').toLowerCase().trim();
              addTrusted(form);
              const base = String(it.headword || '').toLowerCase().trim();
              if (
                ['plural', 'past', 'pp', 'ing', 'comparative', 'superlative'].includes(k) &&
                isCleanWord(form) &&
                isCleanWord(base) &&
                form !== base
              ) {
                irregularStems[form] = base;
              }
            }
          }
        }
        (it.confusables || []).forEach((c) => addTrusted(c.word));
        extractFromText(it.cloze?.sentence);
      }
    }

    const ivPath = path.join(LEX_DATA_DIR, 'irregular-verbs.json');
    if (fs.existsSync(ivPath)) {
      for (const iv of JSON.parse(fs.readFileSync(ivPath, 'utf8'))) {
        const base = String(iv.base || '').toLowerCase().trim();
        addTrusted(base);
        for (const raw of [iv.past, iv.pp]) {
          for (const part of String(raw || '').split('/')) {
            const p = part.toLowerCase().trim();
            addTrusted(p);
            if (isCleanWord(p) && isCleanWord(base) && p !== base) {
              irregularStems[p] = base;
            }
          }
        }
      }
    }
  }

  // 3. Curated everyday + O-Level/STEM theme extras
  for (const w of EVERYDAY_EXTRA_WORDS) addTrusted(w);
  const normalizedThemeExtras = {};
  for (const [themeId, list] of Object.entries(LION_THEME_EXTRAS)) {
    const cleanSet = new Set();
    for (const w of list) {
      const s = w.toLowerCase().trim();
      if (isCleanWord(s)) {
        cleanSet.add(s);
        words.add(s);
      }
    }
    normalizedThemeExtras[themeId] = Array.from(cleanSet).sort();
  }

  for (const [w, count] of freq.entries()) {
    if (count >= 2) words.add(w);
  }
  for (const [k, v] of Object.entries(irregularStems)) {
    if (isCleanWord(k)) words.add(k);
    if (isCleanWord(v)) words.add(v);
  }

  const sortedWords = Array.from(words).sort();
  const payload = {
    version: 1,
    wordCount: sortedWords.length,
    words: sortedWords.join(' '),
    irregularStems,
    themeExtras: normalizedThemeExtras,
  };

  const jsonStr = JSON.stringify(payload);
  const outPath = path.join(LION_DATA_DIR, 'blossom-dict.json');
  fs.writeFileSync(outPath, jsonStr, 'utf8');

  console.log(
    `[build-blossom-dict:lion-city-transfer] OK: ${sortedWords.length} words, ` +
    `${Object.keys(irregularStems).length} irregular stems, ` +
    `${Object.keys(normalizedThemeExtras).length} theme packs, ` +
    `size ${(Buffer.byteLength(jsonStr) / 1024).toFixed(1)} KB`,
  );
}

main();
