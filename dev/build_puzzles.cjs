// Makes common.txt (the words a player is expected to know) and puzzles.txt (one line per day, center letter first).
// Run in an empty folder outside the repo:
//   npm i wordlist-english naughty-words && NODE_PATH=node_modules node <repo>/dev/build_puzzles.cjs
const fs = require('fs'), path = require('path');
const repo = path.join(__dirname, '..');
const MAX_LEVEL = 40;            // SCOWL level: 10 = most common words, 70 = rare ones
const MIN_WORDS = 20, MAX_WORDS = 60;

const allowed = new Set(fs.readFileSync(path.join(repo, 'enable1.txt'), 'utf8').split(/\r?\n/).map(w => w.trim()));
const rude = new Set(require('naughty-words/en.json').map(w => w.toLowerCase()));
const lists = require('wordlist-english');
const letters = w => [...new Set(w)].sort().join('');

const common = new Set();
for (const [key, words] of Object.entries(lists)) {
    const [, area, level] = key.match(/^(english|american)\/(\d+)$/) || [];
    if (!area || +level > MAX_LEVEL) continue;
    for (const w of words) {
        if (/^[a-z]{4,}$/.test(w) && new Set(w).size <= 7 && allowed.has(w) && !rude.has(w)) common.add(w);
    }
}

// Fixed random numbers, so a rebuild gives the same order
let seed = 20261230;
const random = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const shuffle = a => {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
};

const words = [...common].sort();
const sets = [...new Set(words.filter(w => new Set(w).size === 7).map(letters))].filter(s => !s.includes('s')).sort();
const puzzles = [];
for (const set of sets) {
    const fits = words.filter(w => [...w].every(c => set.includes(c)));
    const centers = [...set].filter(c => {
        const n = fits.filter(w => w.includes(c)).length;
        return n >= MIN_WORDS && n <= MAX_WORDS;
    });
    if (!centers.length) continue;
    const center = shuffle(centers)[0];
    puzzles.push(center + shuffle([...set].filter(c => c !== center)).join(''));
}
fs.writeFileSync(path.join(repo, 'common.txt'), words.join('\n') + '\n');
fs.writeFileSync(path.join(repo, 'puzzles.txt'), shuffle(puzzles).join('\n') + '\n');
console.log(`${words.length} common words, ${puzzles.length} puzzles`);
