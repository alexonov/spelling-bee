// Ranks as a share of the day's points; Queen Bee = as many points as all common words give
const RANKS = {
    'BEGINNER': 0,
    'GOOD START': 0.02,
    'MOVING UP': 0.05,
    'GOOD': 0.08,
    'SOLID': 0.15,
    'NICE': 0.25,
    'GREAT': 0.4,
    'AMAZING': 0.5,
    'GENIUS': 0.7,
    'QUEEN BEE': 1
};

// Calendar day on this device, `offset` days from today: { key: '2026-12-30', number: days since 1970 }
function calendarDay(offset = 0) {
    const now = new Date();
    const utc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + offset));
    return { key: utc.toISOString().slice(0, 10), number: utc.getTime() / 86400000 };
}

const isPangram = word => new Set(word).size === 7;

function wordPoints(word) {
    return (word.length === 4 ? 1 : word.length) + (isPangram(word) ? 7 : 0);
}

class SpellingBee {
    constructor() {
        // Initialize properties
        this.letters = [];
        this.centerLetter = '';
        this.foundWords = new Set();
        this.score = 0;
        this.currentWord = '';
        this.dictionary = new Set();
        this.common = [];
        this.puzzles = [];
        this.answers = [];
        this.total = 0;
        this.day = calendarDay();
        this.theme = localStorage.getItem('theme') || 'light';
        this.stats = this.loadStats();

        // Set theme
        document.documentElement.setAttribute('data-theme', this.theme);

        // DOM elements
        this.cells = document.querySelectorAll('.cell');
        this.currentWordDisplay = document.getElementById('current-word');
        this.scoreDisplay = document.getElementById('current-score');
        this.rankDisplay = document.getElementById('current-rank');
        this.wordsList = document.getElementById('words-list');
        this.mobileWordsList = document.getElementById('mobile-words-list');
        this.mobileOverlay = document.querySelector('.mobile-overlay');
        this.wordsCountDesktop = document.getElementById('words-count-desktop');
        this.wordDropdown = document.querySelector('.word-dropdown');
        this.wordDropdownList = document.querySelector('.word-list');

        // Buttons
        document.getElementById('delete-btn').addEventListener('click', () => this.deleteLetter());
        document.getElementById('shuffle-btn').addEventListener('click', () => this.shuffleLetters());
        document.getElementById('enter-btn').addEventListener('click', () => this.submitWord());
        document.getElementById('share-btn').addEventListener('click', () => this.shareProgress());
        document.getElementById('how-to-play').addEventListener('click', () => this.showRules());
        document.getElementById('words-btn').addEventListener('click', () => this.toggleFoundWords());
        document.getElementById('yesterday-btn').addEventListener('click', () => this.showYesterday());
        document.getElementById('stats-btn').addEventListener('click', () => this.showStats());
        document.querySelector('.close-words').addEventListener('click', () => this.toggleMobileWords());
        document.getElementById('theme-toggle').addEventListener('click', () => this.toggleTheme());

        // Close buttons for modals
        document.querySelectorAll('.close').forEach(closeBtn => {
            closeBtn.addEventListener('click', () => {
                const modal = closeBtn.closest('.modal');
                this.hideModal(modal);
            });
        });

        // Click outside to close modals
        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.hideModal(modal);
                }
            });
        });

        // Close mobile overlay when clicking outside
        this.mobileOverlay.addEventListener('click', (e) => {
            if (e.target === this.mobileOverlay) {
                this.toggleMobileWords();
            }
        });

        // Cell click handlers
        this.cells.forEach(cell => {
            cell.addEventListener('click', () => {
                const letter = cell.textContent;
                if (letter) this.addLetter(letter);
            });
        });

        // Keyboard handlers
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                // A focused game button would also be pressed
                if (e.target.closest('.button-container')) e.preventDefault();
                this.submitWord();
            } else if (e.key === 'Backspace') {
                this.deleteLetter();
            } else if (/^[a-zA-Z]$/.test(e.key)) {
                const letter = e.key.toUpperCase();
                if (this.letters.includes(letter) || letter === this.centerLetter) {
                    this.addLetter(letter);
                }
            }
        });

        // The page can stay open overnight on a phone: start the new day's puzzle
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && calendarDay().key !== this.day.key) location.reload();
        });

        // Initialize game
        this.loadWords().then(() => this.startDay()).catch(error => {
            console.error('Error loading words:', error);
            this.showModalHtml('<p>The word list did not load. Check the connection and open the game again.</p>');
        });
    }

    async loadWords() {
        const load = async file => {
            const response = await fetch(file);
            if (!response.ok) throw new Error(`${file}: ${response.status}`);
            return (await response.text()).split(/\r?\n/).map(w => w.trim().toUpperCase()).filter(Boolean);
        };
        const [all, common, puzzles] = await Promise.all(['enable1.txt', 'common.txt', 'puzzles.txt'].map(load));
        this.dictionary = new Set(all);
        this.common = common;
        this.puzzles = puzzles;
    }

    // Letters (center first) and expected answers of a day
    puzzleOf(day) {
        const letters = this.puzzles[day.number % this.puzzles.length];
        const answers = this.common.filter(w => w.includes(letters[0]) && [...w].every(c => letters.includes(c)));
        return { letters, answers };
    }

    startDay() {
        const { letters, answers } = this.puzzleOf(this.day);
        this.centerLetter = letters[0];
        this.letters = [...letters.slice(1)];
        this.answers = answers;
        this.total = answers.reduce((sum, word) => sum + wordPoints(word), 0);
        this.displayLetters();

        const state = JSON.parse(localStorage.getItem('spellingBeeState') || 'null');
        if (!state) return;
        if (state.puzzle === letters && state.date === this.day.key) {
            [...state.foundWords].sort().forEach(word => {
                this.foundWords.add(word);
                this.score += wordPoints(word);
                this.displayWord(word);
            });
            this.scoreDisplay.textContent = this.score;
            this.updateRank();
        } else if (state.puzzle && state.date !== this.day.key) {
            localStorage.setItem('spellingBeePrevious', JSON.stringify(state));
        }
    }

    toggleMobileWords() {
        this.mobileOverlay.classList.toggle('show');
        document.body.style.overflow = this.mobileOverlay.classList.contains('show') ? 'hidden' : '';
    }

    toggleTheme() {
        this.theme = this.theme === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', this.theme);
        localStorage.setItem('theme', this.theme);
    }

    displayLetters() {
        let letterIndex = 0;

        this.cells.forEach(cell => {
            const position = cell.dataset.position;
            if (position === 'center') {
                cell.textContent = this.centerLetter;
            } else {
                cell.textContent = this.letters[letterIndex++];
            }
        });
    }

    addLetter(letter) {
        this.currentWord += letter;
        this.currentWordDisplay.textContent = this.currentWord;
    }

    deleteLetter() {
        this.currentWord = this.currentWord.slice(0, -1);
        this.currentWordDisplay.textContent = this.currentWord;
    }

    shuffleLetters() {
        this.letters = this.shuffleArray([...this.letters]);
        let letterIndex = 0;

        this.cells.forEach(cell => {
            if (cell.dataset.position !== 'center') {
                cell.textContent = this.letters[letterIndex++];
            }
        });
    }

    shuffleArray(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    }

    submitWord() {
        const word = this.currentWord.toUpperCase();

        const clearAndShowMessage = (message) => {
            this.showMessage(message);
            this.currentWord = '';
            this.currentWordDisplay.textContent = '';
            this.wordDropdown.classList.remove('show');
        };

        if (word.length < 4) {
            clearAndShowMessage('Too short');
            return;
        }

        if (!word.includes(this.centerLetter)) {
            clearAndShowMessage(`Needs the letter ${this.centerLetter}`);
            return;
        }

        if (this.foundWords.has(word)) {
            clearAndShowMessage('Already found');
            return;
        }

        // Check if word only contains valid letters
        const validLetters = new Set([...this.letters, this.centerLetter]);
        if (![...word].every(letter => validLetters.has(letter))) {
            clearAndShowMessage('Letter not in the puzzle');
            return;
        }

        if (!this.dictionary.has(word)) {
            clearAndShowMessage('Not in word list');
            return;
        }

        // Word is valid
        this.foundWords.add(word);
        this.displayWord(word);
        this.updateScore(word);
        this.currentWord = '';
        this.currentWordDisplay.textContent = '';

        this.saveGameState();
    }

    updateScore(word) {
        const previousRank = this.rankDisplay.textContent;
        const points = wordPoints(word);
        this.score += points;
        this.scoreDisplay.textContent = this.score;
        this.updateRank();

        let message = isPangram(word) ? `Pangram! +${points}` : `+${points}`;
        if (!this.answers.includes(word)) message += ' · rare word';
        const rank = this.rankDisplay.textContent;
        if (rank !== previousRank) message += ` · ${rank}!`;
        this.showMessage(message, isPangram(word) || rank !== previousRank);
    }

    rankPoints() {
        return Object.entries(RANKS).map(([rank, share]) => [rank, Math.round(this.total * share)]);
    }

    updateRank() {
        const ranks = this.rankPoints();
        const index = ranks.findLastIndex(([, points]) => this.score >= points);
        const [rank, from] = ranks[index];
        const next = ranks[index + 1];
        // Dots: way to the next rank
        const progress = next ? Math.floor((this.score - from) / (next[1] - from) * 5) : 4;

        this.rankDisplay.textContent = rank;
        document.querySelectorAll('.dot').forEach((dot, i) => dot.classList.toggle('active', i <= progress));
    }

    toggleFoundWords() {
        const dropdown = document.querySelector('.word-dropdown');
        const wordList = document.querySelector('.word-list');

        // Hide any other dropdowns
        this.wordDropdown.classList.remove('show');

        if (!dropdown.classList.contains('show')) {
            // Position dropdown below the word count button
            const wordsBtn = document.getElementById('words-btn');
            const rect = wordsBtn.getBoundingClientRect();
            dropdown.style.position = 'fixed';
            dropdown.style.top = `${rect.bottom + 5}px`;
            dropdown.style.left = `${rect.left}px`;
            dropdown.style.width = `${rect.width}px`;
            dropdown.style.maxHeight = '300px';

            // Update list with found words
            wordList.innerHTML = '';
            const sortedWords = Array.from(this.foundWords).sort();
            sortedWords.forEach(word => {
                const span = document.createElement('span');
                span.textContent = word;
                if (new Set([...word]).size === 7) {
                    span.classList.add('pangram');
                }
                wordList.appendChild(span);
            });

            // Close dropdown when clicking outside
            const closeDropdown = (e) => {
                if (!dropdown.contains(e.target) && e.target !== wordsBtn) {
                    dropdown.classList.remove('show');
                    document.removeEventListener('click', closeDropdown);
                }
            };
            setTimeout(() => document.addEventListener('click', closeDropdown), 0);
        }

        dropdown.classList.toggle('show');
    }

    updateWordDropdown() {
        // Remove word dropdown functionality since we can't efficiently
        // predict possible words with streaming dictionary
        this.wordDropdown.classList.remove('show');
    }

    displayWord(word) {
        const createWordSpan = () => {
            const span = document.createElement('span');
            span.textContent = word;
            if (new Set([...word]).size === 7) {
                span.classList.add('pangram');
            }
            return span;
        };

        // Add to desktop list
        this.wordsList.appendChild(createWordSpan());

        // Add to mobile list
        this.mobileWordsList.appendChild(createWordSpan());

        // Update word counts
        const count = this.foundWords.size;
        document.getElementById('word-count').textContent = count === 1 ? '1 word' : `${count} words`;
        this.wordsCountDesktop.textContent = count;

        // Hide dropdown after word is added
        this.wordDropdown.classList.remove('show');
    }

    // Short note over the letters; never blocks the next tap
    showMessage(message, highlight = false) {
        const toast = document.getElementById('toast');
        toast.textContent = message;
        toast.classList.toggle('highlight', highlight);
        toast.classList.add('show');
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => toast.classList.remove('show'), highlight ? 2500 : 1500);
    }

    showModalHtml(html) {
        document.getElementById('modal-text').innerHTML = html;
        this.showModal(document.getElementById('modal'));
    }

    showModal(modal) {
        modal.style.display = 'block';
        modal.offsetHeight; // Trigger reflow for animation
        modal.classList.add('show');
    }

    hideModal(modal) {
        modal.classList.remove('show');
        setTimeout(() => {
            modal.style.display = 'none';
        }, 300);
    }

    loadStats() {
        const defaultStats = {
            played: 0,
            queenBees: 0,
            currentStreak: 0,
            maxStreak: 0,
            rankDistribution: {
                'BEGINNER': 0,
                'GOOD START': 0,
                'MOVING UP': 0,
                'GOOD': 0,
                'SOLID': 0,
                'NICE': 0,
                'GREAT': 0,
                'AMAZING': 0,
                'GENIUS': 0,
                'QUEEN BEE': 0
            },
            lastPlayed: null,
            lastRank: null
        };

        const savedStats = localStorage.getItem('spellingBeeStats');
        if (!savedStats) return defaultStats;

        const stats = JSON.parse(savedStats);

        // Handle old format stats
        if (!stats.hasOwnProperty('lastRank')) {
            stats.lastRank = null;
            // Convert wins to queenBees if present
            if (stats.hasOwnProperty('wins')) {
                stats.queenBees = stats.wins;
                delete stats.wins;
            }
        }

        // Ensure all properties exist
        return { ...defaultStats, ...stats };
    }

    saveStats() {
        localStorage.setItem('spellingBeeStats', JSON.stringify(this.stats));
    }

    updateStats() {
        const today = this.day.key;
        const currentRank = this.rankDisplay.textContent;

        // Update played count and last played date only if it's a new day
        if (this.stats.lastPlayed !== today) {
            this.stats.played++;
            // Streak = days in a row with at least one word
            this.stats.currentStreak = this.stats.lastPlayed === calendarDay(-1).key ? this.stats.currentStreak + 1 : 1;
            this.stats.maxStreak = Math.max(this.stats.maxStreak, this.stats.currentStreak);
            this.stats.lastPlayed = today;
            this.stats.lastRank = null; // Reset last rank for new day
        }

        // Only update rank distribution if we've reached a higher rank
        if (currentRank !== this.stats.lastRank) {
            const ranks = Object.keys(RANKS);
            const currentRankIndex = ranks.indexOf(currentRank);
            const lastRankIndex = ranks.indexOf(this.stats.lastRank);

            // Only update if we've reached a higher rank
            if (currentRankIndex > lastRankIndex) {
                // Remove the count from the previous rank if it exists
                if (this.stats.lastRank) {
                    this.stats.rankDistribution[this.stats.lastRank]--;
                }
                // Add to the new rank
                this.stats.rankDistribution[currentRank] = (this.stats.rankDistribution[currentRank] || 0) + 1;
                this.stats.lastRank = currentRank;

                if (currentRank === 'QUEEN BEE') {
                    this.stats.queenBees++;
                }
            }
        }

        this.saveStats();
    }

    showStats() {
        const statsModal = document.getElementById('stats-modal');

        // Update stats display
        document.getElementById('stats-played').textContent = this.stats.played;
        document.getElementById('stats-win-rate').textContent =
            this.stats.played > 0
                ? Math.round((this.stats.queenBees / this.stats.played) * 100) + '%'
                : '0%';
        document.getElementById('stats-current-streak').textContent =
            [this.day.key, calendarDay(-1).key].includes(this.stats.lastPlayed) ? this.stats.currentStreak : 0;
        document.getElementById('stats-max-streak').textContent = this.stats.maxStreak;

        // Update rank distribution chart
        const rankChart = document.getElementById('rank-chart');
        rankChart.innerHTML = '';

        const maxCount = Math.max(...Object.values(this.stats.rankDistribution));
        Object.entries(this.stats.rankDistribution).forEach(([rank, count]) => {
            const bar = document.createElement('div');
            bar.className = 'chart-bar';

            const label = document.createElement('div');
            label.className = 'chart-label';
            label.textContent = rank;

            const fill = document.createElement('div');
            fill.className = 'chart-fill';

            const value = document.createElement('div');
            value.className = 'chart-value';
            value.style.width = maxCount > 0 ? `${(count / maxCount) * 100}%` : '0%';

            const number = document.createElement('div');
            number.className = 'chart-number';
            number.textContent = count;

            fill.appendChild(value);
            bar.appendChild(label);
            bar.appendChild(fill);
            bar.appendChild(number);
            rankChart.appendChild(bar);
        });

        this.showModal(statsModal);
    }

    showRules() {
        const current = this.rankDisplay.textContent;
        const rows = this.rankPoints().map(([rank, points]) =>
            `<tr${rank === current ? ' class="current"' : ''}><td>${rank}</td><td>${points}</td></tr>`).join('');
        this.showModalHtml(`
            <h2>How to play</h2>
            <ul>
                <li>Make words of 4 letters or more. Letters can repeat.</li>
                <li>Every word needs the yellow letter.</li>
                <li>4 letters = 1 point. Longer words = 1 point per letter.</li>
                <li>A pangram uses all 7 letters: +7 points. There is at least one.</li>
                <li>Rare words count too, but you do not need them.</li>
            </ul>
            <h3>Points for each rank today</h3>
            <table class="ranks">${rows}</table>`);
    }

    showYesterday() {
        if (!this.puzzles.length) return;
        const day = calendarDay(-1);
        const { letters, answers } = this.puzzleOf(day);
        const saved = JSON.parse(localStorage.getItem('spellingBeePrevious') || 'null');
        const found = new Set(saved && saved.date === day.key && saved.puzzle === letters ? saved.foundWords : []);
        const words = [...new Set([...answers, ...found])].sort();
        const items = words.map(w =>
            `<li class="${found.has(w) ? 'found' : ''} ${isPangram(w) ? 'pangram' : ''}">${w}</li>`).join('');
        this.showModalHtml(`
            <h2>Yesterday</h2>
            <p class="yesterday-letters"><b>${letters[0]}</b> ${[...letters.slice(1)].join(' ')}</p>
            <p>You found ${found.size} of ${words.length} words.</p>
            <ul class="answers">${items}</ul>`);
    }

    shareProgress() {
        const today = new Date().toLocaleDateString();
        const shareText = `Spelling Bee ${today}
Score: ${this.score}
Rank: ${this.rankDisplay.textContent}
Found ${this.foundWords.size} words`;

        if (navigator.share) {
            navigator.share({
                title: 'Spelling Bee Score',
                text: shareText
            }).catch(console.error);
        } else {
            navigator.clipboard.writeText(shareText)
                .then(() => this.showMessage('Score copied to clipboard!'))
                .catch(console.error);
        }
    }

    saveGameState() {
        localStorage.setItem('spellingBeeState', JSON.stringify({
            date: this.day.key,
            puzzle: this.puzzleOf(this.day).letters,
            foundWords: [...this.foundWords]
        }));
        this.updateStats();
    }
}

// Start the game when the page loads
window.addEventListener('DOMContentLoaded', () => {
    new SpellingBee();
});
