import { GAME_VERSION, CATEGORIES, DIFFICULTIES, BOSS_SENTENCES } from './categories.js?v=1.0.4';
import { audio } from './audio.js?v=1.0.4';

const $ = (id) => document.getElementById(id);

const BEST_TIME_KEY = 'bobit_wordflash_best_time';
const PENALTY_POINTS = 50;

const screens = {
    menu: $('screen-menu'),
    play: $('screen-play'),
    gameover: $('screen-gameover')
};

function showScreen(name) {
    Object.entries(screens).forEach(([k, el]) => {
        el.hidden = k !== name;
    });
}

// ==========================================
// STATE
// ==========================================
const selectedCategoryIds = new Set(CATEGORIES.map(c => c.id));
let selectedDifficultyId = 'normal';

let score = 0;
let streak = 0;
let bestStreak = 0;
let correctCount = 0;
let roundNumber = 0;
let isBossRound = false;
let currentSpokenText = '';
let reactionTimes = [];
let missedWords = []; // { word, category, value, type }

// Global Bomb Fuse state
let activeDiff = DIFFICULTIES[1];
let fuseRemaining = 14;
let survivedSec = 0;
let gameActive = false;
let lastTickMs = 0;

let currentTarget = null; // { word, value, type, categoryName }
let currentChoices = [];
let roundStartMs = 0;
let roundLocked = false;
let rafId = null;

// ==========================================
// MENU SETUP
// ==========================================
function renderMenu() {
    document.querySelectorAll('[data-version]').forEach(el => {
        el.textContent = GAME_VERSION;
    });

    const catGrid = $('menu-categories');
    catGrid.innerHTML = '';
    for (const cat of CATEGORIES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pill-btn' + (selectedCategoryIds.has(cat.id) ? ' active' : '');
        btn.innerHTML = `<span>${cat.icon}</span><span>${cat.name}</span>`;
        btn.addEventListener('click', () => {
            if (selectedCategoryIds.has(cat.id)) {
                if (selectedCategoryIds.size > 1) {
                    selectedCategoryIds.delete(cat.id);
                    btn.classList.remove('active');
                }
            } else {
                selectedCategoryIds.add(cat.id);
                btn.classList.add('active');
            }
        });
        catGrid.appendChild(btn);
    }

    const diffRow = $('menu-difficulties');
    diffRow.innerHTML = '';
    for (const diff of DIFFICULTIES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pill-btn' + (diff.id === selectedDifficultyId ? ' active' : '');
        btn.textContent = `${diff.label} (${diff.maxFuse}s)`;
        btn.addEventListener('click', () => {
            selectedDifficultyId = diff.id;
            diffRow.querySelectorAll('.pill-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
        diffRow.appendChild(btn);
    }

    const bestTime = Number(localStorage.getItem(BEST_TIME_KEY) || 0);
    $('menu-best-score').textContent = bestTime > 0 ? `Best Survival: ${bestTime.toFixed(1)}s` : '';
}

// ==========================================
// GAMEPLAY LOOP (GLOBAL BURNING FUSE)
// ==========================================
function startGame() {
    audio.unlock();
    activeDiff = DIFFICULTIES.find(d => d.id === selectedDifficultyId) || DIFFICULTIES[1];
    fuseRemaining = activeDiff.maxFuse;
    survivedSec = 0;
    score = 0;
    streak = 0;
    bestStreak = 0;
    correctCount = 0;
    roundNumber = 0;
    isBossRound = false;
    reactionTimes = [];
    missedWords = [];
    roundLocked = false;
    gameActive = true;

    showScreen('play');
    updateHud();
    nextRound();

    lastTickMs = performance.now();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(tickGlobalFuse);
}

function getActiveCategories() {
    return CATEGORIES.filter(c => selectedCategoryIds.has(c.id));
}

function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function nextRound() {
    if (!gameActive) return;

    roundLocked = false;
    roundNumber++;
    $('play-feedback').textContent = '';
    $('play-feedback').className = 'feedback-banner';

    const activeCats = getActiveCategories();
    const catTag = $('play-category-tag');
    const wordEl = $('play-word');

    // Every 10th round is a Fill-in-the-Blank Sentence Boss Round!
    isBossRound = roundNumber % 10 === 0;
    roundStartMs = performance.now();

    if (isBossRound) {
        const eligibleBosses = BOSS_SENTENCES.filter(b => selectedCategoryIds.has(b.categoryId));
        const pool = eligibleBosses.length > 0 ? eligibleBosses : BOSS_SENTENCES;
        const boss = pool[Math.floor(Math.random() * pool.length)];
        const cat = CATEGORIES.find(c => c.id === boss.categoryId) || activeCats[0];
        const targetItem = cat.items.find(i => i.word === boss.answer) || cat.items[0];
        const distractors = shuffle(cat.items.filter(i => i.word !== targetItem.word)).slice(0, 5);
        const picked = shuffle([targetItem, ...distractors]);

        currentTarget = {
            ...targetItem,
            type: cat.type,
            categoryName: cat.name
        };
        currentChoices = picked.map(item => ({ ...item, type: cat.type }));

        catTag.textContent = `👑 BOSS ROUND ${roundNumber} • +${activeDiff.bossGainSec}s Fuse`;
        catTag.className = 'cat-tag cat-tag--boss';
        wordEl.textContent = boss.sentence;
        wordEl.className = 'prompt-word prompt-word--boss';
        currentSpokenText = boss.sentence.replace('_____', 'blank');

        renderTiles(currentChoices);
        audio.playBossIntro();
        setTimeout(() => {
            if (gameActive && !roundLocked && isBossRound) audio.speak(currentSpokenText);
        }, 320);
    } else {
        const cat = activeCats[Math.floor(Math.random() * activeCats.length)];
        const tileCount = streak >= 8 ? 6 : 4;

        const shuffled = shuffle(cat.items);
        const picked = shuffled.slice(0, Math.min(tileCount, shuffled.length));
        const targetItem = picked[Math.floor(Math.random() * picked.length)];

        currentTarget = {
            ...targetItem,
            type: cat.type,
            categoryName: cat.name
        };
        currentChoices = picked.map(item => ({
            ...item,
            type: cat.type
        }));

        catTag.textContent = `${cat.icon} ${cat.name}`;
        catTag.className = 'cat-tag';
        wordEl.textContent = currentTarget.word;
        wordEl.className = 'prompt-word';
        currentSpokenText = currentTarget.word;

        renderTiles(currentChoices);
        audio.speak(currentSpokenText);
    }
}

function renderTiles(choices) {
    const grid = $('tiles-grid');
    grid.innerHTML = '';
    grid.className = choices.length > 4 ? 'tiles-grid tiles-grid--6' : 'tiles-grid tiles-grid--4';

    choices.forEach((item, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tile';
        btn.dataset.word = item.word;

        if (item.type === 'color') {
            btn.classList.add('tile--color');
            btn.style.background = item.value;
            if (item.value === '#f8fafc') {
                btn.style.borderColor = '#94a3b8';
            }
            btn.innerHTML = `<span class="tile-key">${idx + 1}</span>`;
        } else if (item.type === 'number') {
            btn.classList.add('tile--number');
            btn.innerHTML = `<span class="tile-key">${idx + 1}</span><span class="tile-num">${item.value}</span>`;
        } else {
            btn.classList.add('tile--emoji');
            btn.innerHTML = `<span class="tile-key">${idx + 1}</span><span class="tile-emoji">${item.value}</span>`;
        }

        btn.addEventListener('click', () => handleChoice(item, btn));
        grid.appendChild(btn);
    });
}

function tickGlobalFuse(now) {
    if (!gameActive) return;

    const dt = Math.min(0.1, (now - lastTickMs) / 1000);
    lastTickMs = now;

    survivedSec += dt;
    // Fuse burns gradually faster the longer you survive (up to 2.2x)
    const burnRate = Math.min(2.2, 1 + survivedSec * 0.015);
    fuseRemaining = Math.max(0, fuseRemaining - dt * burnRate);

    const ratio = Math.max(0, Math.min(1, fuseRemaining / activeDiff.maxFuse));
    const bar = $('timer-bar-fill');
    bar.style.width = `${(ratio * 100).toFixed(1)}%`;

    const bombEl = $('bomb-icon');
    if (ratio > 0.5) {
        bar.style.background = 'linear-gradient(90deg, #16a34a, #22c55e)';
        bombEl.classList.remove('bomb-icon--danger');
    } else if (ratio > 0.25) {
        bar.style.background = 'linear-gradient(90deg, #d97706, #f59e0b)';
        bombEl.classList.remove('bomb-icon--danger');
    } else {
        bar.style.background = 'linear-gradient(90deg, #b91c1c, #ef4444)';
        bombEl.classList.add('bomb-icon--danger');
    }

    $('hud-survived').textContent = `${survivedSec.toFixed(1)}s`;
    $('hud-fuse-sec').textContent = `${fuseRemaining.toFixed(1)}s`;

    if (fuseRemaining <= 0) {
        explodeBomb();
        return;
    }

    rafId = requestAnimationFrame(tickGlobalFuse);
}

function handleChoice(item, btnEl) {
    if (!gameActive || roundLocked) return;
    roundLocked = true;

    const reactionMs = Math.max(50, Math.round(performance.now() - roundStartMs));

    if (item.word === currentTarget.word) {
        streak++;
        if (streak > bestStreak) bestStreak = streak;
        correctCount++;
        reactionTimes.push(reactionMs);

        const gainSec = isBossRound ? activeDiff.bossGainSec : activeDiff.gainSec;
        fuseRemaining = Math.min(activeDiff.maxFuse, fuseRemaining + gainSec);

        const speedBonus = Math.max(0, Math.round(Math.max(0, 2000 - reactionMs) / 20));
        const streakBonus = Math.min(streak * 10, 100);
        const bossBonus = isBossRound ? 300 : 0;
        const gained = 100 + speedBonus + streakBonus + bossBonus;
        score += gained;

        btnEl.classList.add('tile--correct');
        if (isBossRound) {
            audio.playBossWin();
            $('play-feedback').textContent = `👑 BOSS DEFEATED! +${gainSec.toFixed(1)}s Fuse • +${gained} pts`;
        } else {
            audio.playCorrect(streak);
            $('play-feedback').textContent = `⚡ ${reactionMs} ms • +${gainSec.toFixed(1)}s Fuse`;
        }
        $('play-feedback').className = 'feedback-banner feedback--good';
        updateHud();

        setTimeout(() => {
            if (gameActive) nextRound();
        }, isBossRound ? 750 : 380);
    } else {
        // Wrong pick: burn fuse penalty + screen shake!
        score = Math.max(0, score - PENALTY_POINTS);
        streak = 0;
        fuseRemaining = Math.max(0, fuseRemaining - activeDiff.penaltySec);

        triggerScreenShake();
        audio.playPenalty();
        btnEl.classList.add('tile--wrong');

        // Highlight the right answer so the player learns the word
        const correctBtn = $('tiles-grid').querySelector(`[data-word="${CSS.escape(currentTarget.word)}"]`);
        if (correctBtn) {
            correctBtn.classList.add('tile--reveal');
        }

        if (!missedWords.some(m => m.word === currentTarget.word)) {
            missedWords.push({ ...currentTarget });
        }

        $('play-feedback').textContent = `✖ Wrong! -${activeDiff.penaltySec.toFixed(1)}s Fuse`;
        $('play-feedback').className = 'feedback-banner feedback--bad';
        updateHud();

        if (fuseRemaining <= 0) {
            explodeBomb();
            return;
        }

        setTimeout(() => {
            if (gameActive) nextRound();
        }, 780);
    }
}

function triggerScreenShake() {
    const el = screens.play;
    el.classList.remove('screen--shake');
    void el.offsetWidth;
    el.classList.add('screen--shake');
}

function explodeBomb() {
    if (!gameActive) return;
    gameActive = false;
    roundLocked = true;
    if (rafId) cancelAnimationFrame(rafId);

    triggerScreenShake();
    audio.playBoom();
    $('bomb-icon').textContent = '💥';

    const boomOverlay = $('boom-overlay');
    boomOverlay.hidden = false;

    setTimeout(() => {
        boomOverlay.hidden = true;
        $('bomb-icon').textContent = '💣';
        endGame();
    }, 1350);
}

function updateHud() {
    $('hud-score').textContent = String(score);
    $('hud-streak').textContent = `🔥 ${streak}`;
    $('hud-survived').textContent = `${survivedSec.toFixed(1)}s`;
    $('hud-fuse-sec').textContent = `${fuseRemaining.toFixed(1)}s`;
}

function endGame() {
    const prevBest = Number(localStorage.getItem(BEST_TIME_KEY) || 0);
    if (survivedSec > prevBest) {
        localStorage.setItem(BEST_TIME_KEY, survivedSec.toFixed(1));
    }
    const bestTime = Math.max(survivedSec, prevBest);

    $('go-survived-title').textContent = `${survivedSec.toFixed(1)}s`;
    $('go-survived').textContent = `${survivedSec.toFixed(1)}s`;
    $('go-best-time').textContent = `${bestTime.toFixed(1)}s`;
    $('go-score').textContent = String(score);
    $('go-correct').textContent = String(correctCount);
    $('go-streak').textContent = String(bestStreak);

    if (reactionTimes.length > 0) {
        const avg = Math.round(reactionTimes.reduce((a, b) => a + b, 0) / reactionTimes.length);
        $('go-avg').textContent = `${avg} ms`;
    } else {
        $('go-avg').textContent = '--';
    }

    const reviewWrap = $('go-review-wrap');
    const reviewList = $('go-review-list');
    reviewList.innerHTML = '';
    if (missedWords.length > 0) {
        reviewWrap.hidden = false;
        for (const m of missedWords) {
            const chip = document.createElement('div');
            chip.className = 'review-chip';
            if (m.type === 'color') {
                chip.innerHTML = `<span class="color-dot" style="background:${m.value}"></span><span>${m.word}</span>`;
            } else {
                chip.innerHTML = `<span>${m.value}</span><span>${m.word}</span>`;
            }
            chip.addEventListener('click', () => audio.speak(m.word));
            reviewList.appendChild(chip);
        }
    } else {
        reviewWrap.hidden = true;
    }

    showScreen('gameover');
}

// ==========================================
// EVENTS & KEYBOARD SHORTCUTS
// ==========================================
$('btn-start').addEventListener('click', startGame);
$('btn-play-again').addEventListener('click', startGame);
$('btn-back-menu').addEventListener('click', () => {
    renderMenu();
    showScreen('menu');
});
$('btn-quit').addEventListener('click', () => {
    gameActive = false;
    if (rafId) cancelAnimationFrame(rafId);
    renderMenu();
    showScreen('menu');
});

$('btn-repeat-word').addEventListener('click', () => {
    if (currentSpokenText) audio.speak(currentSpokenText);
});

function syncAudioButtons() {
    $('btn-toggle-voice').textContent = audio.voiceEnabled ? '🗣️ Voice: On' : '🗣️ Voice: Off';
    $('btn-toggle-sfx').textContent = audio.sfxEnabled ? '🔊 SFX: On' : '🔇 SFX: Off';
}

$('btn-toggle-voice').addEventListener('click', () => {
    audio.voiceEnabled = !audio.voiceEnabled;
    syncAudioButtons();
});

$('btn-toggle-sfx').addEventListener('click', () => {
    audio.sfxEnabled = !audio.sfxEnabled;
    syncAudioButtons();
});

window.addEventListener('keydown', (e) => {
    if (screens.play.hidden || roundLocked || !gameActive) return;
    const idx = Number(e.key) - 1;
    if (idx >= 0 && idx < currentChoices.length) {
        const btn = $('tiles-grid').children[idx];
        if (btn) handleChoice(currentChoices[idx], btn);
    } else if (e.code === 'Space') {
        e.preventDefault();
        if (currentSpokenText) audio.speak(currentSpokenText);
    }
});

renderMenu();
syncAudioButtons();
showScreen('menu');
