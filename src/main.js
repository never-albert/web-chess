import './styles.css';
import { Chess } from 'chess.js';
import { PIECE_IMAGES } from './pieces.js';
import { ICONS, getBadgeHtml } from './icons.js';
import { LESSONS, getPracticePieceMoves } from './lessons.js';
import { sound } from './sound.js';
import { coach } from './coach.js';
import { PIECE_VALUES, formatEval } from './constants.js';
import EngineWorker from './engine.worker.js?worker';
import { OnlineManager } from './online.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

// Application State
const state = {
  chess: new Chess(),
  mode: 'ai', // 'ai' | 'local' | 'online'
  aiLevel: 2,
  playerColor: 'w',
  flipped: false,
  selectedSquare: null,
  legalTargets: [],
  lastMove: null, // { from, to }
  lastBadge: null, // { square, ...classification }
  moveLog: [], // [{ san, color, from, to, classification }]
  stats: {
    brilliant: 0,
    great: 0,
    best: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  },
  accWhite: [],
  accBlack: [],
  evalWhite: 0,
  aiThinking: false,
  gameOver: false,
  pendingPromo: null, // { from, to }
  gameGen: 0,
  omniPieces: [], // [{ square, color }] — special "2027" pieces that can move anywhere
  nukeMovesLeft: null, // countdown for secret code 2030
  lessonIdx: 0,
  lessonStep: 0,
  lessonSolved: false,
  lessonsDone: loadLessonsDone(),
  practicePiece: null, // { type, color, square } for Lichess-style star lessons
  practiceStars: [], // ['a8', 'h8', ...]
  practiceTotalStars: 0,
  practiceObstacles: [], // [{ type, color, square }]
  gameCoachEnabled: true,
  isFullscreen: false,
  sandboxBoard: {}, // { e4: 'wQ', d5: 'star', f6: 'candy', ... }
  sandboxTool: 'move', // 'move' | 'erase' | pieceKey
  sandboxLegal: true,
  sandboxBot: false,
  sandboxTurn: 'w',
  sandboxInitialized: false,
};

function loadLessonsDone() {
  try {
    const raw = localStorage.getItem('chesspulse_lessons_done');
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function saveLessonsDone() {
  try {
    localStorage.setItem('chesspulse_lessons_done', JSON.stringify(state.lessonsDone));
  } catch (e) {}
}

function getOmniAt(sq) {
  for (let i = 0; i < state.omniPieces.length; i++) {
    if (state.omniPieces[i].square === sq) return state.omniPieces[i];
  }
  return null;
}

function removeOmniAt(sq) {
  for (let i = state.omniPieces.length - 1; i >= 0; i--) {
    if (state.omniPieces[i].square === sq) {
      state.omniPieces.splice(i, 1);
      return true;
    }
  }
  return false;
}

function findSpawnSquare(color) {
  const preferred =
    color === 'w'
      ? ['e3', 'd3', 'c3', 'f3', 'd4', 'e4', 'b3', 'g3', 'a3', 'h3', 'e2', 'd2', 'c4', 'f4']
      : ['e6', 'd6', 'c6', 'f6', 'd5', 'e5', 'b6', 'g6', 'a6', 'h6', 'e7', 'd7', 'c5', 'f5'];
  for (let i = 0; i < preferred.length; i++) {
    const sq = preferred[i];
    if (!state.chess.get(sq) && !getOmniAt(sq)) return sq;
  }
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = FILES[f] + RANKS[r];
      if (!state.chess.get(sq) && !getOmniAt(sq)) return sq;
    }
  }
  return null;
}

function setChessTurn(chess, targetColor) {
  const parts = chess.fen().split(' ');
  parts[1] = targetColor;
  parts[3] = '-';
  try {
    chess.load(parts.join(' '));
    return true;
  } catch (e) {
    return false;
  }
}

function flipChessTurn(chess, moverColor) {
  const parts = chess.fen().split(' ');
  parts[1] = moverColor === 'w' ? 'b' : 'w';
  parts[3] = '-';
  parts[4] = String((parseInt(parts[4], 10) || 0) + 1);
  if (moverColor === 'b') {
    parts[5] = String((parseInt(parts[5], 10) || 1) + 1);
  }
  try {
    chess.load(parts.join(' '));
  } catch (e) {
    // Fallback if FEN validation rejects an unusual check state
  }
}

function applyQueensSpawn(wSq, bSq) {
  if (wSq && !state.chess.get(wSq) && !getOmniAt(wSq)) {
    state.chess.put({ type: 'q', color: 'w' }, wSq);
  }
  if (bSq && !state.chess.get(bSq) && !getOmniAt(bSq)) {
    state.chess.put({ type: 'q', color: 'b' }, bSq);
  }
  sound.playBrilliant();
  renderBoard(true);
}

function armNuke(movesUntilImpact) {
  state.nukeMovesLeft = movesUntilImpact;
  sound.playCheck();
  const msgEl = $('secret-code-msg');
  if (msgEl) {
    msgEl.textContent = 'Ядерная ракета запущена! Удар в течение 6 ходов...';
  }
}

function tickNukeCountdown() {
  if (state.nukeMovesLeft === null || state.gameOver) return false;
  state.nukeMovesLeft--;
  if (state.nukeMovesLeft <= 0) {
    triggerNukeExplosion();
    return true;
  }
  return false;
}

function triggerNukeExplosion() {
  state.nukeMovesLeft = null;
  state.gameGen++;
  const strikeGen = state.gameGen;
  state.gameOver = true;
  state.aiThinking = false;
  state.selectedSquare = null;
  state.legalTargets = [];

  const overlay = $('nuke-overlay');
  if (overlay) {
    overlay.classList.remove('hidden', 'active');
    void overlay.offsetWidth;
    overlay.classList.add('active');
  }

  // Phase 1: Incoming missile whistle
  sound.playMissileIncoming();

  // Phase 2: Impact at 630ms -> explosion sound + board shake + wipe all pieces + mushroom cloud
  setTimeout(() => {
    if (strikeGen !== state.gameGen) return;
    state.omniPieces = [];
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        state.chess.remove(FILES[f] + RANKS[r]);
      }
    }
    state.lastBadge = null;
    state.lastMove = null;
    renderBoard(true);

    const wrap = $('board-wrap');
    if (wrap) {
      wrap.classList.remove('nuke-hit');
      void wrap.offsetWidth;
      wrap.classList.add('nuke-hit');
    }
    sound.playExplosion();
  }, 630);

  // Phase 3: Show draw modal after mushroom cloud blooms
  setTimeout(() => {
    if (strikeGen !== state.gameGen) return;
    showGameOver(ICONS.nuke, 'Ядерный удар!', 'Поле уничтожено — ничья');
  }, 2150);
}

function applyStealTurn(targetColor) {
  state.gameGen++;
  state.aiThinking = false;
  state.selectedSquare = null;
  state.legalTargets = [];
  const ok = setChessTurn(state.chess, targetColor);
  if (!ok) return false;
  sound.playCheck();
  renderBoard(true);
  return true;
}

// Lazy off-main-thread Web Worker (not spawned until first move/AI turn -> saves RAM!)
let engineWorker = null;
let workerFailed = false;
let workerJobId = 0;

function ensureEngineWorker() {
  if (engineWorker || workerFailed || typeof Worker === 'undefined') return engineWorker;
  try {
    engineWorker = new EngineWorker();
    engineWorker.onmessage = function (e) {
      const msg = e.data;
      if (!msg || msg.gen !== state.gameGen) return;
      if (msg.cmd === 'classified') {
        handleMoveClassified(msg.moveIdx, msg.move, msg.result);
      } else if (msg.cmd === 'aiMove') {
        state.aiThinking = false;
        if (msg.sandbox) {
          if (state.mode === 'sandbox' && state.sandboxBot && msg.move) {
            applySandboxMove(msg.move.from, msg.move.to, false, msg.move.promotion);
          }
        } else if (!state.gameOver && state.mode === 'ai' && msg.move) {
          applyMove(msg.move, { broadcast: false, triggerAI: false });
        }
      }
    };
    engineWorker.onerror = function () {
      engineWorker = null;
      workerFailed = true;
    };
  } catch (err) {
    engineWorker = null;
    workerFailed = true;
  }
  return engineWorker;
}

// DOM refs
const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const evalFillBlack = $('eval-fill-black');
const evalLabelTop = $('eval-label-top');
const evalLabelBottom = $('eval-label-bottom');
const promoModal = $('promo-modal');
const promoChoices = $('promo-choices');
const gameoverOverlay = $('gameover-overlay');
const movesListEl = $('moves-list');

// Persistent 64-square DOM pool (avoids recreating 64 nodes on every tap — fast on iPad Mini 4)
const squareCells = [];

function initBoardDOM() {
  boardEl.innerHTML = '';
  squareCells.length = 0;

  for (let i = 0; i < 64; i++) {
    const r = Math.floor(i / 8);
    const c = i % 8;

    const sqEl = document.createElement('div');
    sqEl.className = 'square';
    if (r === 0 && c === 0) sqEl.dataset.corner = 'tl';
    if (r === 0 && c === 7) sqEl.dataset.corner = 'tr';
    if (r === 7 && c === 0) sqEl.dataset.corner = 'bl';
    if (r === 7 && c === 7) sqEl.dataset.corner = 'br';

    const rankEl = document.createElement('span');
    rankEl.className = 'coord-rank';
    const fileEl = document.createElement('span');
    fileEl.className = 'coord-file';

    const imgEl = document.createElement('img');
    imgEl.className = 'piece hidden';
    imgEl.draggable = false;

    const legalEl = document.createElement('div');
    legalEl.className = 'hidden';

    const badgeEl = document.createElement('div');
    badgeEl.className = 'move-badge hidden';

    sqEl.appendChild(rankEl);
    sqEl.appendChild(fileEl);
    sqEl.appendChild(imgEl);
    sqEl.appendChild(legalEl);
    sqEl.appendChild(badgeEl);

    sqEl.addEventListener('click', () => onSquareClick(sqEl.dataset.square));
    sqEl.addEventListener('dragstart', (e) => {
      const sqName = sqEl.dataset.square;
      if (state.mode === 'sandbox') {
        if (state.sandboxTool !== 'move' || !state.sandboxBoard[sqName] || state.aiThinking) {
          e.preventDefault();
          return;
        }
        selectSquare(sqName, false);
        e.dataTransfer.setData('text/plain', sqName);
        e.dataTransfer.effectAllowed = 'move';
        return;
      }
      if (state.mode === 'lessons' && state.practicePiece) {
        if (state.practicePiece.square !== sqName || state.lessonSolved) {
          e.preventDefault();
          return;
        }
        selectSquare(sqName, false);
        e.dataTransfer.setData('text/plain', sqName);
        e.dataTransfer.effectAllowed = 'move';
        return;
      }
      const omni = getOmniAt(sqName);
      const piece = omni || state.chess.get(sqName);
      if (!piece || !canInteractWithColor(piece.color)) {
        e.preventDefault();
        return;
      }
      selectSquare(sqName, false);
      e.dataTransfer.setData('text/plain', sqName);
      e.dataTransfer.effectAllowed = 'move';
    });
    sqEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      sqEl.classList.add('drag-over');
    });
    sqEl.addEventListener('dragleave', () => sqEl.classList.remove('drag-over'));
    sqEl.addEventListener('drop', (e) => {
      e.preventDefault();
      sqEl.classList.remove('drag-over');
      const fromSq = e.dataTransfer.getData('text/plain') || state.selectedSquare;
      const toSq = sqEl.dataset.square;
      if (fromSq && fromSq !== toSq) {
        tryUserMove(fromSq, toSq);
      }
    });

    boardEl.appendChild(sqEl);
    squareCells.push({
      sqEl,
      rankEl,
      fileEl,
      imgEl,
      legalEl,
      badgeEl,
      lastPieceKey: '',
      lastBadgeKey: '',
    });
  }
}

// Online manager
const online = new OnlineManager({
  onStatus(kind, text) {
    const dot = $('online-dot');
    dot.className =
      'status-dot ' +
      (kind === 'connected' ? 'connected' : kind === 'error' ? 'error' : 'waiting');
    $('online-status').textContent = text;
  },
  onConnected(myColor) {
    state.playerColor = myColor;
    state.flipped = myColor === 'b';
    resetGame(false);
    updatePlayerLabels();
  },
  onMove(moveObj) {
    applyMove(moveObj, { broadcast: false, triggerAI: false });
  },
  onReset() {
    resetGame(false);
  },
  onResign(color) {
    const winner = color === 'w' ? 'Чёрные' : 'Белые';
    showGameOver(ICONS.flag, 'Соперник сдался', `Победа: ${winner}`);
  },
  onOmniSpawn(square, color) {
    if (!getOmniAt(square)) {
      state.omniPieces.push({ square, color });
      sound.playBrilliant();
      renderBoard(false);
    }
  },
  onOmniMove(from, to) {
    applyOmniMove(from, to, { broadcast: false, triggerAI: false });
  },
  onCodeAction(payload) {
    if (!payload) return;
    if (payload.code === '2028') {
      applyQueensSpawn(payload.wSq, payload.bSq);
    } else if (payload.code === '1111') {
      applyStealTurn(payload.targetColor);
    } else if (payload.code === '2030' && typeof payload.movesUntilImpact === 'number') {
      armNuke(payload.movesUntilImpact);
    }
  },
});

function initStaticIcons() {
  const brandIcon = $('brand-icon');
  if (brandIcon) brandIcon.innerHTML = ICONS.knight;
  $('btn-sound').innerHTML = ICONS.soundOn;
  $('btn-flip').innerHTML = ICONS.flip;
  const btnFs = $('btn-fullscreen');
  if (btnFs) btnFs.innerHTML = ICONS.expand;
  const btnExitFs = $('btn-exit-fullscreen');
  if (btnExitFs) btnExitFs.innerHTML = ICONS.compress;
  const btnGameCoach = $('btn-game-coach');
  if (btnGameCoach) btnGameCoach.innerHTML = ICONS.coach;

  const coachAv = $('coach-avatar');
  if (coachAv) coachAv.innerHTML = ICONS.coach;
  const coachRep = $('btn-coach-replay');
  if (coachRep) coachRep.innerHTML = ICONS.replay;
  const coachV = $('btn-coach-voice');
  if (coachV) coachV.innerHTML = ICONS.soundOn;

  coach.onSpeakingChange = (isSpeaking) => {
    const box = $('coach-box');
    const sub = $('coach-sub');
    if (box) box.classList.toggle('speaking', isSpeaking);
    if (sub) {
      sub.textContent = !coach.enabled
        ? 'Голос выключен'
        : isSpeaking
          ? 'Говорит...'
          : 'Голосовые комментарии';
    }
  };

  document.querySelectorAll('[data-ico]').forEach((el) => {
    const key = el.getAttribute('data-ico');
    if (ICONS[key]) el.innerHTML = ICONS[key];
  });
  document.querySelectorAll('[data-badge-ico]').forEach((el) => {
    const key = el.getAttribute('data-badge-ico');
    el.innerHTML = getBadgeHtml(key, '');
  });
}

function updatePlayerLabels() {
  const topIsWhite = state.flipped;
  const topName = $('top-name');
  const bottomName = $('bottom-name');
  const topAvatar = $('top-avatar');
  const bottomAvatar = $('bottom-avatar');

  if (state.mode === 'ai') {
    const lvlNames = { 1: 'Новичок', 2: 'Средний', 3: 'Сильный' };
    const botLabel = `Бот (${lvlNames[state.aiLevel]})`;
    const userLabel = `Вы (${state.playerColor === 'w' ? 'Белые' : 'Чёрные'})`;

    if (
      (state.playerColor === 'w' && !state.flipped) ||
      (state.playerColor === 'b' && state.flipped)
    ) {
      topName.textContent = botLabel;
      topAvatar.innerHTML = ICONS.bot;
      bottomName.textContent = userLabel;
      bottomAvatar.innerHTML = state.playerColor === 'w' ? ICONS.kingWhite : ICONS.kingBlack;
    } else {
      topName.textContent = userLabel;
      topAvatar.innerHTML = state.playerColor === 'w' ? ICONS.kingWhite : ICONS.kingBlack;
      bottomName.textContent = botLabel;
      bottomAvatar.innerHTML = ICONS.bot;
    }
  } else if (state.mode === 'local') {
    topName.textContent = topIsWhite ? 'Белые (Игрок 1)' : 'Чёрные (Игрок 2)';
    topAvatar.innerHTML = topIsWhite ? ICONS.kingWhite : ICONS.kingBlack;
    bottomName.textContent = topIsWhite ? 'Чёрные (Игрок 2)' : 'Белые (Игрок 1)';
    bottomAvatar.innerHTML = topIsWhite ? ICONS.kingBlack : ICONS.kingWhite;
  } else if (state.mode === 'sandbox') {
    topName.textContent = state.sandboxBot ? 'Песочница • Бот вкл.' : 'Песочница';
    topAvatar.innerHTML = state.sandboxBot ? ICONS.bot : ICONS.sandbox;
    bottomName.textContent = state.sandboxLegal
      ? 'Режим: Legal (по правилам)'
      : 'Режим: Свободный (куда угодно)';
    bottomAvatar.innerHTML = ICONS.hand;
  } else if (state.mode === 'lessons') {
    const lesson = LESSONS[state.lessonIdx];
    topName.textContent = `Урок ${lesson.id} из ${LESSONS.length}`;
    topAvatar.innerHTML = ICONS.bookOpen;
    if (lesson.type === 'stars') {
      const collected = state.practiceTotalStars - state.practiceStars.length;
      bottomName.textContent = `Собрано звёзд: ${collected} / ${state.practiceTotalStars}`;
      bottomAvatar.innerHTML = ICONS.kingWhite;
    } else {
      const side = state.chess.turn() === 'w' ? 'Белые' : 'Чёрные';
      bottomName.textContent = `Ваш ход (${side})`;
      bottomAvatar.innerHTML = state.chess.turn() === 'w' ? ICONS.kingWhite : ICONS.kingBlack;
    }
  } else {
    const mySide = state.playerColor === 'w' ? 'Белые' : 'Чёрные';
    const oppSide = state.playerColor === 'w' ? 'Чёрные' : 'Белые';
    if (
      (state.playerColor === 'w' && !state.flipped) ||
      (state.playerColor === 'b' && state.flipped)
    ) {
      topName.textContent = `Соперник (${oppSide})`;
      topAvatar.innerHTML = ICONS.globe;
      bottomName.textContent = `Вы (${mySide})`;
      bottomAvatar.innerHTML = state.playerColor === 'w' ? ICONS.kingWhite : ICONS.kingBlack;
    } else {
      topName.textContent = `Вы (${mySide})`;
      topAvatar.innerHTML = state.playerColor === 'w' ? ICONS.kingWhite : ICONS.kingBlack;
      bottomName.textContent = `Соперник (${oppSide})`;
      bottomAvatar.innerHTML = ICONS.globe;
    }
  }
}

function canInteractWithColor(color) {
  if (state.gameOver || state.aiThinking) return false;
  if (state.chess.turn() !== color) return false;
  if (state.mode === 'lessons') return !state.lessonSolved && color === state.playerColor;
  if (state.mode === 'ai') return color === state.playerColor;
  if (state.mode === 'online') return online.isConnected() && color === state.playerColor;
  return true; // local
}

// Cache last board orientation & captured HTML to skip redundant DOM writes on taps/quiet moves
let lastBoardFlipped = null;
let lastTopCapHtml = '';
let lastBotCapHtml = '';

function renderBoard(boardChanged = true) {
  const isSandbox = state.mode === 'sandbox';
  const isStarPractice = state.mode === 'lessons' && Boolean(state.practicePiece);
  const rawBoard = isSandbox || isStarPractice ? null : state.chess._board;
  const fallbackBoard = isSandbox || isStarPractice || rawBoard ? null : state.chess.board();
  const inCheck = isSandbox || isStarPractice ? false : state.chess.inCheck();
  const turn = isSandbox ? state.sandboxTurn : isStarPractice ? 'w' : state.chess.turn();
  const legalTargets = state.legalTargets;

  const flipChanged = lastBoardFlipped !== state.flipped;
  lastBoardFlipped = state.flipped;

  for (let i = 0; i < 64; i++) {
    const r = i >> 3;
    const c = i & 7;
    const realR = state.flipped ? 7 - r : r;
    const realC = state.flipped ? 7 - c : c;
    const rank = RANKS[realR];
    const file = FILES[realC];
    const sqName = file + rank;
    const isLight = ((realR + realC) & 1) === 0;
    const cell = squareCells[i];

    // Only update static square coords & dataset when board orientation changes (saves 192 DOM writes/tap)
    if (flipChanged) {
      cell.sqEl.dataset.square = sqName;
      cell.rankEl.textContent = c === 0 ? rank : '';
      cell.fileEl.textContent = r === 7 ? file : '';
    }

    let piece = null;
    let omni = null;
    let isStarSq = false;
    let pieceKey = '';

    if (isSandbox) {
      pieceKey = state.sandboxBoard[sqName] || '';
      isStarSq = pieceKey === 'star' || pieceKey === 'candy';
      if (pieceKey && !isStarSq) {
        piece = { color: pieceKey[0], type: pieceKey[1].toLowerCase() };
      }
    } else if (isStarPractice) {
      if (state.practicePiece.square === sqName) {
        piece = state.practicePiece;
        pieceKey = piece.color + piece.type.toUpperCase();
      } else {
        for (let k = 0; k < state.practiceObstacles.length; k++) {
          if (state.practiceObstacles[k].square === sqName) {
            piece = state.practiceObstacles[k];
            pieceKey = piece.color + piece.type.toUpperCase();
            break;
          }
        }
        if (!piece && state.practiceStars.indexOf(sqName) !== -1) {
          isStarSq = true;
          pieceKey = 'star';
        }
      }
    } else {
      piece = rawBoard ? rawBoard[(realR << 4) | realC] : fallbackBoard[realR][realC];
      omni = state.omniPieces.length ? getOmniAt(sqName) : null;
      pieceKey = omni
        ? omni.color + 'X'
        : piece
          ? piece.color + piece.type.toUpperCase()
          : '';
    }

    const activePiece = omni || piece;
    const isCheckKing = Boolean(
      !isSandbox && !isStarPractice && inCheck && piece && piece.type === 'k' && piece.color === turn
    );

    let cls = isLight ? 'square light' : 'square dark';
    if (state.lastMove?.from === sqName) cls += ' last-from';
    if (state.lastMove?.to === sqName) cls += ' last-to';
    if (state.selectedSquare === sqName) cls += ' selected';
    if (isCheckKing) cls += ' in-check';
    if (cell.sqEl.className !== cls) cell.sqEl.className = cls;

    const canDrag = isSandbox
      ? Boolean(state.sandboxTool === 'move' && pieceKey && !state.aiThinking)
      : isStarPractice
        ? Boolean(!state.lessonSolved && state.practicePiece.square === sqName)
        : Boolean(activePiece && canInteractWithColor(activePiece.color));
    if (cell.sqEl.draggable !== canDrag) cell.sqEl.draggable = canDrag;

    // Piece or star image (only update src when changed)
    if (pieceKey !== cell.lastPieceKey) {
      cell.lastPieceKey = pieceKey;
      if (pieceKey) {
        cell.imgEl.src = PIECE_IMAGES[pieceKey];
        cell.imgEl.alt = pieceKey;
        cell.imgEl.className = isStarSq ? 'piece star-piece' : 'piece';
      } else {
        cell.imgEl.className = 'piece hidden';
      }
    }

    // Legal move indicator (avoid allocating a Set on every render)
    if (legalTargets.length > 0 && legalTargets.indexOf(sqName) !== -1) {
      const targetCls = activePiece || isStarSq ? 'legal-ring' : 'legal-dot';
      if (cell.legalEl.className !== targetCls) cell.legalEl.className = targetCls;
    } else if (cell.legalEl.className !== 'hidden') {
      cell.legalEl.className = 'hidden';
    }

    // Top-right Move Classification Badge on destination square (shown ONLY after move is made!)
    if (state.lastBadge && state.lastBadge.square === sqName) {
      const badgeKey = `${state.moveLog.length}-${state.lastBadge.type}-${sqName}`;
      if (cell.lastBadgeKey !== badgeKey) {
        cell.lastBadgeKey = badgeKey;
        cell.badgeEl.className = `move-badge ${state.lastBadge.type}`;
        cell.badgeEl.innerHTML = getBadgeHtml(state.lastBadge.type, state.lastBadge.symbol);
        cell.badgeEl.title = state.lastBadge.label;
      }
    } else if (cell.lastBadgeKey !== '') {
      cell.lastBadgeKey = '';
      cell.badgeEl.className = 'move-badge hidden';
    }
  }

  if (boardChanged) {
    updateTurnIndicators();
    updateCapturedPieces();
  }
}

function selectSquare(sqName, reRender = true) {
  if (state.mode === 'sandbox') {
    const item = state.sandboxBoard[sqName];
    if (!item || state.sandboxTool !== 'move' || state.aiThinking) {
      state.selectedSquare = null;
      state.legalTargets = [];
    } else if (!state.sandboxLegal) {
      state.selectedSquare = sqName;
      state.legalTargets = []; // Free mode: can move to any square without cluttering 63 dots
    } else {
      state.selectedSquare = sqName;
      state.legalTargets = getSandboxLegalTargets(sqName);
    }
    if (reRender) renderBoard(false);
    return;
  }

  if (state.mode === 'lessons' && state.practicePiece) {
    if (state.lessonSolved || state.practicePiece.square !== sqName) {
      state.selectedSquare = null;
      state.legalTargets = [];
    } else {
      state.selectedSquare = sqName;
      const obsSquares = state.practiceObstacles.map((o) => o.square);
      state.legalTargets = getPracticePieceMoves(
        state.practicePiece.type,
        sqName,
        obsSquares,
        state.practiceStars
      );
    }
    if (reRender) renderBoard(false);
    return;
  }

  const omni = getOmniAt(sqName);
  if (omni && canInteractWithColor(omni.color)) {
    state.selectedSquare = sqName;
    const targets = [];
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sq = FILES[f] + RANKS[r];
        if (sq === sqName) continue;
        const p = state.chess.get(sq);
        const o = getOmniAt(sq);
        if ((p && p.color === omni.color) || (o && o.color === omni.color)) continue;
        targets.push(sq);
      }
    }
    state.legalTargets = targets;
    if (reRender) renderBoard(false);
    return;
  }

  const piece = state.chess.get(sqName);
  if (!piece || !canInteractWithColor(piece.color)) {
    state.selectedSquare = null;
    state.legalTargets = [];
  } else {
    state.selectedSquare = sqName;
    const moves = state.chess.moves({ square: sqName, verbose: true });
    const seen = [];
    for (let i = 0; i < moves.length; i++) {
      const dest = moves[i].to;
      const o = getOmniAt(dest);
      if (o && o.color === piece.color) continue;
      if (seen.indexOf(dest) === -1) seen.push(dest);
    }
    state.legalTargets = seen;
  }
  if (reRender) renderBoard(false);
}

function onSquareClick(sqName) {
  if (state.mode === 'sandbox') {
    handleSandboxClick(sqName);
    return;
  }
  if (state.selectedSquare && state.legalTargets.includes(sqName)) {
    tryUserMove(state.selectedSquare, sqName);
    return;
  }
  if (state.selectedSquare === sqName) {
    state.selectedSquare = null;
    state.legalTargets = [];
    renderBoard(false);
    return;
  }
  selectSquare(sqName, true);
}

function tryUserMove(from, to) {
  if (state.mode === 'sandbox') {
    handleSandboxDrop(from, to);
    return;
  }
  if (state.mode === 'lessons') {
    handleLessonMove(from, to);
    return;
  }

  const omni = getOmniAt(from);
  if (omni && canInteractWithColor(omni.color)) {
    const p = state.chess.get(to);
    const o = getOmniAt(to);
    if ((p && p.color === omni.color) || (o && o.color === omni.color)) return;
    applyOmniMove(from, to, { broadcast: true, triggerAI: true });
    return;
  }

  const piece = state.chess.get(from);
  if (!piece || !canInteractWithColor(piece.color)) return;

  const legal = state.chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
  if (legal.length === 0) {
    state.selectedSquare = null;
    state.legalTargets = [];
    renderBoard();
    return;
  }

  if (legal.some((m) => m.promotion)) {
    openPromotionModal(from, to, piece.color);
    return;
  }

  applyMove({ from, to }, { broadcast: true, triggerAI: true });
}

function openPromotionModal(from, to, color) {
  state.pendingPromo = { from, to };
  promoChoices.innerHTML = '';
  for (const p of ['q', 'r', 'b', 'n']) {
    const btn = document.createElement('button');
    btn.className = 'promo-choice';
    const img = document.createElement('img');
    img.src = PIECE_IMAGES[color + p.toUpperCase()];
    btn.appendChild(img);
    btn.addEventListener('click', () => {
      promoModal.classList.add('hidden');
      const move = { from, to, promotion: p };
      state.pendingPromo = null;
      if (state.mode === 'lessons') {
        checkLessonMove(move);
      } else {
        applyMove(move, { broadcast: true, triggerAI: true });
      }
    });
    promoChoices.appendChild(btn);
  }
  promoModal.classList.remove('hidden');
}

function applyOmniMove(from, to, { broadcast = true, triggerAI = true } = {}) {
  const omni = getOmniAt(from);
  if (!omni) return;

  const color = omni.color;
  const targetPiece = state.chess.get(to);
  const capturedOmni = removeOmniAt(to);
  const capturedKing = Boolean(targetPiece && targetPiece.type === 'k');

  if (targetPiece && !capturedKing) {
    state.chess.remove(to);
  }
  omni.square = to;

  state.selectedSquare = null;
  state.legalTargets = [];
  state.lastMove = { from, to };

  if (broadcast && state.mode === 'online') {
    online.sendOmniMove(from, to);
  }

  const san = targetPiece || capturedOmni ? `2027×${to}` : `2027→${to}`;
  const moveIdx = state.moveLog.length;
  const entry = {
    san,
    color,
    from,
    to,
    type: 'brilliant',
    symbol: '!!',
    label: 'Фигура 2027',
    evalWhite: color === 'w' ? 900 : -900,
    analyzed: true,
  };
  state.moveLog.push(entry);
  state.stats.brilliant = (state.stats.brilliant || 0) + 1;
  state.lastBadge = {
    square: to,
    type: 'brilliant',
    symbol: '!!',
    label: 'Фигура 2027',
  };

  appendMoveHistory(entry, moveIdx);
  updateStatsUI();

  if (capturedKing) {
    state.chess.remove(to);
    sound.playGameOver();
    renderBoard(true);
    const winner = color === 'w' ? 'Победа белых!' : 'Победа чёрных!';
    showGameOver(ICONS.trophy, 'Победа 2027!', winner);
    return;
  }

  flipChessTurn(state.chess, color);
  if (targetPiece || capturedOmni) sound.playCapture();
  else sound.playMove();
  sound.playBrilliant();

  updateFeedbackBanner(
    { san, color },
    {
      type: 'brilliant',
      symbol: '!!',
      label: 'Фигура 2027',
      desc: 'Особая фигура переместилась в любую выбранную точку доски.',
      evalWhite: entry.evalWhite,
      accuracy: 100,
    }
  );
  updateEvalBar(entry.evalWhite);
  renderBoard(true);

  if (tickNukeCountdown()) return;
  if (checkGameOver()) return;
  if (triggerAI && state.mode === 'ai' && state.chess.turn() !== state.playerColor) {
    scheduleAIMove();
  }
}

function applyMove(moveInput, { broadcast = true, triggerAI = true } = {}) {
  const fenBefore = state.chess.fen();
  let move;
  try {
    move = state.chess.move(moveInput);
  } catch (err) {
    return;
  }
  if (!move) return;

  // If a normal piece captured an enemy 2027 piece on move.to, remove it
  removeOmniAt(move.to);

  state.selectedSquare = null;
  state.legalTargets = [];
  state.lastMove = { from: move.from, to: move.to };

  if (state.chess.isCheckmate() || state.chess.isDraw()) {
    sound.playGameOver();
  } else if (state.chess.inCheck()) {
    sound.playCheck();
  } else if (move.san.startsWith('O-O')) {
    sound.playCastle();
  } else if (move.captured) {
    sound.playCapture();
  } else {
    sound.playMove();
  }

  if (broadcast && state.mode === 'online') {
    online.sendMove({ from: move.from, to: move.to, promotion: move.promotion });
  }

  // Record move immediately in log & UI so the next move is NEVER blocked!
  const moveIdx = state.moveLog.length;
  const entry = {
    san: move.san,
    color: move.color,
    from: move.from,
    to: move.to,
    type: null,
    symbol: '·',
    label: 'Анализ...',
    evalWhite: state.evalWhite,
    analyzed: false,
  };
  state.moveLog.push(entry);
  state.lastBadge = null;

  appendMoveHistory(entry, moveIdx);
  renderBoard(true);

  if (tickNukeCountdown()) return;
  const isOver = checkGameOver();

  // Kick off move analysis in Web Worker (non-blocking!)
  const sanHistory = state.chess.history();
  const gen = state.gameGen;
  const plainMove = {
    from: move.from,
    to: move.to,
    san: move.san,
    color: move.color,
    piece: move.piece,
    captured: move.captured,
    promotion: move.promotion,
  };

  const worker = ensureEngineWorker();
  if (worker) {
    worker.postMessage({
      cmd: 'classify',
      id: ++workerJobId,
      gen,
      moveIdx,
      fenBefore,
      move: plainMove,
      sanHistory,
    });
  } else {
    import('./engine.js').then((eng) => {
      if (gen !== state.gameGen) return;
      const result = eng.classifyMove(fenBefore, plainMove, sanHistory);
      handleMoveClassified(moveIdx, plainMove, result);
    });
  }

  // Trigger AI move immediately in parallel (queued right behind classification in worker)
  if (!isOver && triggerAI && state.mode === 'ai' && state.chess.turn() !== state.playerColor) {
    scheduleAIMove();
  }
}

function handleMoveClassified(moveIdx, move, result) {
  const entry = state.moveLog[moveIdx];
  if (!entry || entry.analyzed) return;

  entry.type = result.type;
  entry.symbol = result.symbol;
  entry.label = result.label;
  entry.evalWhite = result.evalWhite;
  entry.analyzed = true;

  state.stats[result.type] = (state.stats[result.type] || 0) + 1;
  if (move.color === 'w') state.accWhite.push(result.accuracy);
  else state.accBlack.push(result.accuracy);

  // Patch this move's badge in the history list in-place
  updateMoveHistoryBadge(moveIdx, entry);
  updateStatsUI();

  // Only update board badge, eval bar & banner if this is still the latest move
  if (moveIdx === state.moveLog.length - 1) {
    state.lastBadge = {
      square: move.to,
      ...result,
    };
    state.evalWhite = result.evalWhite;
    if (result.type === 'brilliant') sound.playBrilliant();
    else if (result.type === 'blunder') sound.playBlunder();

    updateEvalBar(result.evalWhite);
    updateFeedbackBanner(move, result);
    renderBoard(false);
    coachReactToMove(move, result);
  }
}

const COACH_REACTIONS = {
  blunder: [
    'Ой! Это зевок! Будь внимательнее с защитой фигур.',
    'Упс, серьёзный зевок! Соперник может этим воспользоваться.',
    'Зевок! Проверяй, какие фигуры остались под боем.',
  ],
  brilliant: [
    'Бриллиантовый ход! Просто гениальная тактика!',
    'Вау, бриллиантовый ход! Красивейшая жертва!',
    'Невероятно! Бриллиантовый ход уровня гроссмейстера!',
  ],
  great: [
    'Отличный ход! Ты нашёл единственно верное решение!',
    'Блестяще! Очень сильный и точный ход.',
  ],
  best: [
    'Лучший ход! Именно так бы сыграл движок.',
    'Точно в цель — это лучший ход в позиции!',
    'Отличная точность, сильнейший ход!',
  ],
};

function coachReactToMove(move, result) {
  if (!state.gameCoachEnabled || state.mode === 'lessons' || state.gameOver) return;
  // In AI/online mode, comment on the player's own moves so the coach doesn't talk over the bot
  if ((state.mode === 'ai' || state.mode === 'online') && move.color !== state.playerColor) return;

  const lines = COACH_REACTIONS[result.type];
  if (!lines || !lines.length) return;
  const line = lines[Math.floor(Math.random() * lines.length)];
  coach.speak(line);
}

function scheduleAIMove() {
  state.aiThinking = true;
  const fen = state.chess.fen();
  const level = state.aiLevel;
  const gen = state.gameGen;

  const worker = ensureEngineWorker();
  if (worker) {
    setTimeout(() => {
      if (gen !== state.gameGen || state.gameOver || state.mode !== 'ai') {
        state.aiThinking = false;
        return;
      }
      worker.postMessage({
        cmd: 'ai',
        id: ++workerJobId,
        gen,
        fen,
        level,
      });
    }, 180);
  } else {
    setTimeout(() => {
      if (gen !== state.gameGen || state.gameOver || state.mode !== 'ai') {
        state.aiThinking = false;
        return;
      }
      import('./engine.js').then((eng) => {
        if (gen !== state.gameGen || state.gameOver || state.mode !== 'ai') {
          state.aiThinking = false;
          return;
        }
        const aiMove = eng.getAIMove(fen, level);
        state.aiThinking = false;
        if (aiMove) {
          applyMove(
            { from: aiMove.from, to: aiMove.to, promotion: aiMove.promotion },
            { broadcast: false, triggerAI: false }
          );
        }
      });
    }, 200);
  }
}

function updateEvalBar(evalWhite) {
  let whitePct = 50;
  if (Math.abs(evalWhite) > 90000) {
    whitePct = evalWhite > 0 ? 97 : 3;
  } else {
    const clamped = Math.max(-1000, Math.min(1000, evalWhite));
    whitePct = 50 + 46 * (2 / (1 + Math.exp(-0.004 * clamped)) - 1);
  }

  const blackHeight = state.flipped ? whitePct : 100 - whitePct;
  evalFillBlack.style.height = `${blackHeight.toFixed(1)}%`;

  const text = formatEval(evalWhite);
  if (evalWhite >= 0) {
    evalLabelBottom.textContent = state.flipped ? '' : text;
    evalLabelTop.textContent = state.flipped ? text : '';
  } else {
    evalLabelTop.textContent = state.flipped ? '' : text;
    evalLabelBottom.textContent = state.flipped ? text : '';
  }
}

function updateFeedbackBanner(move, result) {
  const card = $('eval-feedback');
  const badge = $('feedback-badge');
  const title = $('feedback-title');
  const desc = $('feedback-desc');
  const extra = $('feedback-extra');
  const delta = $('feedback-delta');

  card.className = `panel-card eval-feedback ${result.type}`;
  badge.className = `feedback-badge ${result.type}`;
  badge.innerHTML = getBadgeHtml(result.type, result.symbol);

  const side = move.color === 'w' ? 'Белые' : 'Чёрные';
  title.textContent = `${result.label}: ${move.san} (${side})`;
  desc.textContent = result.desc;

  extra.classList.remove('hidden');
  delta.textContent = `Оценка: ${formatEval(result.evalWhite)} • Точность хода: ${result.accuracy}%`;
}

function updateStatsUI() {
  for (const [k, v] of Object.entries(state.stats)) {
    const el = $('stat-' + k);
    if (el) el.textContent = v;
  }

  const avg = (arr) =>
    arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) + '%' : '—';

  const topIsWhite = state.flipped;
  $('top-accuracy').textContent = `Точность: ${avg(topIsWhite ? state.accWhite : state.accBlack)}`;
  $('bottom-accuracy').textContent = `Точность: ${avg(topIsWhite ? state.accBlack : state.accWhite)}`;
}

function createMoveCell(entry, isLatest) {
  const cell = document.createElement('div');
  cell.className = isLatest ? 'move-cell latest' : 'move-cell';
  if (entry) {
    const mini = document.createElement('span');
    mini.className = entry.type ? `mini-badge ${entry.type}` : 'mini-badge';
    mini.innerHTML = getBadgeHtml(entry.type, entry.symbol);
    mini.title = entry.label || '';

    const san = document.createElement('span');
    san.textContent = entry.san;

    cell.appendChild(mini);
    cell.appendChild(san);
  }
  return cell;
}

function updateMoveHistoryBadge(moveIdx, entry) {
  const rowIdx = Math.floor(moveIdx / 2);
  const colIdx = (moveIdx % 2) + 1; // 1 = white, 2 = black
  const row = movesListEl.children[rowIdx];
  if (!row || !row.children[colIdx]) return;
  const badge = row.children[colIdx].querySelector('.mini-badge');
  if (badge) {
    badge.className = entry.type ? `mini-badge ${entry.type}` : 'mini-badge';
    badge.innerHTML = getBadgeHtml(entry.type, entry.symbol);
    badge.title = entry.label;
  }
}

// Incremental DOM append (avoids rebuilding the entire history list on every move)
function appendMoveHistory(entry, idx) {
  const prevLatest = movesListEl.querySelector('.move-cell.latest');
  if (prevLatest) prevLatest.classList.remove('latest');

  if (idx === 0) {
    movesListEl.innerHTML = '';
  }

  if (idx % 2 === 0) {
    const row = document.createElement('div');
    row.className = 'move-row';
    const num = document.createElement('span');
    num.className = 'move-num';
    num.textContent = `${Math.floor(idx / 2) + 1}.`;
    row.appendChild(num);
    row.appendChild(createMoveCell(entry, true));
    row.appendChild(createMoveCell(null, false));
    movesListEl.appendChild(row);
  } else {
    const lastRow = movesListEl.lastElementChild;
    if (lastRow && lastRow.children.length >= 3) {
      lastRow.replaceChild(createMoveCell(entry, true), lastRow.children[2]);
    }
  }
  movesListEl.scrollTop = movesListEl.scrollHeight;
}

function renderMoveHistory() {
  if (state.moveLog.length === 0) {
    movesListEl.innerHTML = '<div class="empty-moves">Ходов пока нет</div>';
    return;
  }
  const frag = document.createDocumentFragment();
  for (let i = 0; i < state.moveLog.length; i += 2) {
    const row = document.createElement('div');
    row.className = 'move-row';

    const num = document.createElement('span');
    num.className = 'move-num';
    num.textContent = `${Math.floor(i / 2) + 1}.`;
    row.appendChild(num);

    for (let j = 0; j < 2; j++) {
      const entry = state.moveLog[i + j];
      row.appendChild(createMoveCell(entry, Boolean(entry && i + j === state.moveLog.length - 1)));
    }
    frag.appendChild(row);
  }
  movesListEl.innerHTML = '';
  movesListEl.appendChild(frag);
  movesListEl.scrollTop = movesListEl.scrollHeight;
}

function updateTurnIndicators() {
  const turn = state.chess.turn();
  const topIsWhite = state.flipped;
  $('top-turn').classList.toggle(
    'active',
    !state.gameOver && ((topIsWhite && turn === 'w') || (!topIsWhite && turn === 'b'))
  );
  $('bottom-turn').classList.toggle(
    'active',
    !state.gameOver && ((topIsWhite && turn === 'b') || (!topIsWhite && turn === 'w'))
  );
}

function updateCapturedPieces() {
  const initial = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const countW = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const countB = { p: 0, n: 0, b: 0, r: 0, q: 0 };

  const raw = state.chess._board;
  if (raw && raw.length === 128) {
    for (let r = 0; r < 8; r++) {
      const rowBase = r << 4;
      for (let c = 0; c < 8; c++) {
        const sq = raw[rowBase | c];
        if (!sq || sq.type === 'k') continue;
        if (sq.color === 'w') countW[sq.type]++;
        else countB[sq.type]++;
      }
    }
  } else {
    for (const row of state.chess.board()) {
      for (const sq of row) {
        if (!sq || sq.type === 'k') continue;
        if (sq.color === 'w') countW[sq.type]++;
        else countB[sq.type]++;
      }
    }
  }

  const capturedByWhite = [];
  const capturedByBlack = [];
  let matWhite = 0;
  let matBlack = 0;

  for (const p of ['q', 'r', 'b', 'n', 'p']) {
    matWhite += countW[p] * (PIECE_VALUES[p] / 100);
    matBlack += countB[p] * (PIECE_VALUES[p] / 100);
    const missB = Math.max(0, initial[p] - countB[p]);
    const missW = Math.max(0, initial[p] - countW[p]);
    const bKey = 'b' + p.toUpperCase();
    const wKey = 'w' + p.toUpperCase();
    for (let i = 0; i < missB; i++) {
      capturedByWhite.push(`<img class="cap-piece" src="${PIECE_IMAGES[bKey]}" alt="" />`);
    }
    for (let i = 0; i < missW; i++) {
      capturedByBlack.push(`<img class="cap-piece" src="${PIECE_IMAGES[wKey]}" alt="" />`);
    }
  }

  const diff = Math.round(matWhite - matBlack);
  const whiteHtml =
    capturedByWhite.join('') + (diff > 0 ? `<span class="mat-diff">+${diff}</span>` : '');
  const blackHtml =
    capturedByBlack.join('') + (diff < 0 ? `<span class="mat-diff">+${-diff}</span>` : '');

  const topIsWhite = state.flipped;
  const topHtml = topIsWhite ? whiteHtml : blackHtml;
  const botHtml = topIsWhite ? blackHtml : whiteHtml;

  // Skip innerHTML DOM reparsing if captured pieces did not change
  if (topHtml !== lastTopCapHtml) {
    lastTopCapHtml = topHtml;
    $('top-captured').innerHTML = topHtml;
  }
  if (botHtml !== lastBotCapHtml) {
    lastBotCapHtml = botHtml;
    $('bottom-captured').innerHTML = botHtml;
  }
}

function checkGameOver() {
  if (state.chess.isCheckmate()) {
    const winner = state.chess.turn() === 'w' ? 'Победа чёрных!' : 'Победа белых!';
    showGameOver(ICONS.trophy, 'Мат!', winner);
    return true;
  }
  if (state.chess.isStalemate()) {
    showGameOver(ICONS.draw, 'Пат', 'Ничья — нет возможных ходов');
    return true;
  }
  if (state.chess.isThreefoldRepetition()) {
    showGameOver(ICONS.draw, 'Ничья', 'Троекратное повторение позиции');
    return true;
  }
  if (state.chess.isInsufficientMaterial()) {
    showGameOver(ICONS.draw, 'Ничья', 'Недостаточно фигур для мата');
    return true;
  }
  if (state.chess.isDraw()) {
    showGameOver(ICONS.draw, 'Ничья', 'Правило 50 ходов');
    return true;
  }
  return false;
}

function showGameOver(iconHtml, title, subtitle) {
  state.gameOver = true;
  $('gameover-icon').innerHTML = iconHtml;
  $('gameover-title').textContent = title;
  $('gameover-subtitle').textContent = subtitle;

  const avg = (arr) =>
    arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) + '%' : '—';

  $('gameover-stats').innerHTML = `
    <div>Белые: <b>${avg(state.accWhite)}</b></div>
    <div>Чёрные: <b>${avg(state.accBlack)}</b></div>
    <div>Бриллианты: <b>${state.stats.brilliant}</b></div>
    <div>Зевки: <b>${state.stats.blunder}</b></div>
  `;
  gameoverOverlay.classList.remove('hidden');
  updateTurnIndicators();
}

function resetGame(broadcast = true) {
  state.gameGen++;
  state.chess.reset();
  state.practicePiece = null;
  state.practiceStars = [];
  state.practiceTotalStars = 0;
  state.practiceObstacles = [];
  state.omniPieces = [];
  state.nukeMovesLeft = null;
  const wrap = $('board-wrap');
  if (wrap) wrap.classList.remove('nuke-hit');
  const overlay = $('nuke-overlay');
  if (overlay) overlay.classList.add('hidden'), overlay.classList.remove('active');
  const codeMsg = $('secret-code-msg');
  if (codeMsg) codeMsg.textContent = '';
  state.selectedSquare = null;
  state.legalTargets = [];
  state.lastMove = null;
  state.lastBadge = null;
  state.moveLog = [];
  state.accWhite = [];
  state.accBlack = [];
  state.evalWhite = 0;
  state.aiThinking = false;
  state.gameOver = false;
  for (const k of Object.keys(state.stats)) state.stats[k] = 0;

  gameoverOverlay.classList.add('hidden');
  promoModal.classList.add('hidden');

  if (state.mode === 'ai') {
    state.flipped = state.playerColor === 'b';
  }

  $('eval-feedback').className = 'panel-card eval-feedback';
  $('feedback-badge').className = 'feedback-badge neutral';
  $('feedback-badge').innerHTML = ICONS.pawn;
  $('feedback-title').textContent = 'Новая партия';
  $('feedback-desc').textContent =
    'Сделайте ход — справа сверху от фигуры сразу появится значок оценки (!!, !, ?!, ?, ?? и др.).';
  $('feedback-extra').classList.add('hidden');

  updateEvalBar(0);
  updateStatsUI();
  renderMoveHistory();
  updatePlayerLabels();
  renderBoard();

  if (broadcast && state.mode === 'online') {
    online.sendReset();
  }

  if (state.mode === 'ai' && state.playerColor === 'b') {
    scheduleAIMove();
  }
}

function coachSay(text) {
  const bubble = $('coach-bubble');
  if (bubble) bubble.textContent = text;
  coach.speak(text);
}

// === Lessons Mode Logic ===
function renderLessonsList() {
  const listEl = $('lessons-list');
  const progEl = $('lesson-progress');
  if (!listEl) return;

  if (progEl) {
    progEl.textContent = `Пройдено: ${state.lessonsDone.length} / ${LESSONS.length}`;
  }

  const frag = document.createDocumentFragment();
  for (let i = 0; i < LESSONS.length; i++) {
    const l = LESSONS[i];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = i === state.lessonIdx ? 'lesson-item active' : 'lesson-item';
    const isDone = state.lessonsDone.indexOf(l.id) !== -1;

    btn.innerHTML =
      `<span class="lesson-item-left"><span class="lesson-num">${l.id}.</span><span class="lesson-name">${l.title}</span></span>` +
      (isDone
        ? `<span class="lesson-done-ico" title="Пройдено">${ICONS.check}</span>`
        : `<span class="lesson-tag">${l.category}</span>`);

    btn.addEventListener('click', () => loadLesson(i));
    frag.appendChild(btn);
  }
  listEl.innerHTML = '';
  listEl.appendChild(frag);

  // Keep active lesson visible inside scroll list (Safari 12 safe scrollTop)
  const activeBtn = listEl.children[state.lessonIdx];
  if (activeBtn) {
    const top = activeBtn.offsetTop - listEl.offsetTop;
    const bottom = top + activeBtn.offsetHeight;
    if (top < listEl.scrollTop) {
      listEl.scrollTop = Math.max(0, top - 8);
    } else if (bottom > listEl.scrollTop + listEl.clientHeight) {
      listEl.scrollTop = bottom - listEl.clientHeight + 8;
    }
  }
}

function loadLesson(idx) {
  const safeIdx = Math.max(0, Math.min(LESSONS.length - 1, idx));
  state.lessonIdx = safeIdx;
  state.lessonStep = 0;
  state.lessonSolved = false;
  state.gameGen++;
  state.gameOver = false;
  state.aiThinking = false;
  state.selectedSquare = null;
  state.legalTargets = [];
  state.lastMove = null;
  state.lastBadge = null;
  state.omniPieces = [];
  state.nukeMovesLeft = null;

  const lesson = LESSONS[safeIdx];
  if (lesson.type === 'stars') {
    state.practicePiece = {
      type: lesson.piece.type,
      color: lesson.piece.color,
      square: lesson.piece.square,
    };
    state.practiceStars = lesson.stars.slice();
    state.practiceTotalStars = lesson.stars.length;
    state.practiceObstacles = (lesson.obstacles || []).map((o) => ({
      type: o.type,
      color: o.color,
      square: o.square,
    }));
    state.playerColor = 'w';
    state.flipped = false;
    // Pre-select the piece immediately so the learner sees its legal moves right away (like Lichess!)
    selectSquare(state.practicePiece.square, false);
  } else {
    state.practicePiece = null;
    state.practiceStars = [];
    state.practiceTotalStars = 0;
    state.practiceObstacles = [];
    state.chess.load(lesson.fen);
    state.playerColor = state.chess.turn();
    state.flipped = state.playerColor === 'b';
  }

  gameoverOverlay.classList.add('hidden');
  promoModal.classList.add('hidden');

  $('lesson-cat').textContent = lesson.category;
  $('lesson-title').textContent = `Урок ${lesson.id}. ${lesson.title}`;
  $('lesson-desc').textContent = lesson.desc;

  const statusEl = $('lesson-status');
  statusEl.className = 'lesson-status hidden';
  statusEl.textContent = '';

  const nextBtn = $('btn-lesson-next');
  if (nextBtn) {
    nextBtn.textContent = safeIdx < LESSONS.length - 1 ? 'Следующий урок' : 'К первому уроку';
  }

  updateEvalBar(0);
  updatePlayerLabels();
  renderLessonsList();
  renderBoard(true);

  coachSay(`Урок ${lesson.id}: ${lesson.title}. ${lesson.desc}`);
}

function handleLessonMove(from, to) {
  if (state.practicePiece) {
    if (state.lessonSolved || state.practicePiece.square !== from) return;
    const obsSquares = state.practiceObstacles.map((o) => o.square);
    const legal = getPracticePieceMoves(
      state.practicePiece.type,
      from,
      obsSquares,
      state.practiceStars
    );
    if (legal.indexOf(to) === -1) {
      state.selectedSquare = null;
      state.legalTargets = [];
      renderBoard(false);
      return;
    }

    state.practicePiece.square = to;
    state.lastMove = { from, to };
    state.selectedSquare = null;
    state.legalTargets = [];

    const starIdx = state.practiceStars.indexOf(to);
    const statusEl = $('lesson-status');
    if (starIdx !== -1) {
      state.practiceStars.splice(starIdx, 1);
      sound.playBrilliant();
      state.lastBadge = {
        square: to,
        type: 'best',
        symbol: '★',
        label: 'Звезда собрана!',
      };
    } else {
      sound.playMove();
      state.lastBadge = null;
    }

    const lesson = LESSONS[state.lessonIdx];
    const collected = state.practiceTotalStars - state.practiceStars.length;
    updatePlayerLabels();

    if (state.practiceStars.length === 0) {
      state.lessonSolved = true;
      if (state.lessonsDone.indexOf(lesson.id) === -1) {
        state.lessonsDone.push(lesson.id);
        saveLessonsDone();
      }
      statusEl.className = 'lesson-status ok';
      statusEl.textContent = 'Все звёзды собраны! Урок пройден.';
      coachSay(`Браво! Все звёзды собраны, урок «${lesson.title}» пройден! Нажимай «Следующий урок».`);
      renderLessonsList();
    } else {
      statusEl.className = 'lesson-status ok';
      statusEl.textContent = `Собрано звёзд: ${collected} из ${state.practiceTotalStars}`;
      if (starIdx !== -1) {
        const left = state.practiceStars.length;
        coachSay(
          left === 1
            ? 'Отлично! Осталась последняя звезда!'
            : `Молодец! Звезда собрана, осталось ещё ${left}.`
        );
      }
      // Auto-select piece after moving so the player can tap the next star seamlessly!
      selectSquare(to, false);
    }

    renderBoard(false);
    return;
  }

  const piece = state.chess.get(from);
  if (!piece || !canInteractWithColor(piece.color)) return;
  const legal = state.chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
  if (legal.length === 0) {
    state.selectedSquare = null;
    state.legalTargets = [];
    renderBoard(false);
    return;
  }
  if (legal.some((m) => m.promotion)) {
    openPromotionModal(from, to, piece.color);
    return;
  }
  checkLessonMove({ from, to });
}

function checkLessonMove(moveInput) {
  const lesson = LESSONS[state.lessonIdx];
  const step = lesson.steps[state.lessonStep];
  if (!step) return;

  const uci = moveInput.from + moveInput.to + (moveInput.promotion || '');
  const isCorrect = step.accepted.indexOf(uci) !== -1;

  state.selectedSquare = null;
  state.legalTargets = [];

  const statusEl = $('lesson-status');

  if (!isCorrect) {
    sound.playBlunder();
    statusEl.className = 'lesson-status err';
    statusEl.textContent = 'Не тот ход — прочитай задание и попробуй ещё раз!';
    coachSay('Не совсем так. Посмотри внимательнее на позицию и попробуй другой ход!');
    renderBoard(false);
    return;
  }

  const move = state.chess.move(moveInput);
  if (!move) return;
  state.lastMove = { from: move.from, to: move.to };
  state.lastBadge = {
    square: move.to,
    type: lesson.id === 25 && state.lessonStep === 0 ? 'brilliant' : 'best',
    symbol: lesson.id === 25 && state.lessonStep === 0 ? '!!' : '★',
    label: 'Верный ход!',
  };

  if (move.captured) sound.playCapture();
  else sound.playMove();
  sound.playBrilliant();

  state.lessonStep++;
  renderBoard(true);

  if (step.reply && state.lessonStep < lesson.steps.length) {
    statusEl.className = 'lesson-status ok';
    statusEl.textContent = 'Отлично! Продолжай комбинацию...';
    coachSay('Бриллиантовый ход! Соперник отвечает — теперь завершай комбинацию матом!');
    const curGen = state.gameGen;
    setTimeout(() => {
      if (curGen !== state.gameGen || state.mode !== 'lessons') return;
      const rFrom = step.reply.slice(0, 2);
      const rTo = step.reply.slice(2, 4);
      const rPromo = step.reply[4];
      const replyMove = state.chess.move({ from: rFrom, to: rTo, promotion: rPromo });
      if (replyMove) {
        state.lastMove = { from: replyMove.from, to: replyMove.to };
        state.lastBadge = null;
        if (replyMove.captured) sound.playCapture();
        else sound.playMove();
        renderBoard(true);
      }
    }, 450);
  } else {
    state.lessonSolved = true;
    if (state.lessonsDone.indexOf(lesson.id) === -1) {
      state.lessonsDone.push(lesson.id);
      saveLessonsDone();
    }
    statusEl.className = 'lesson-status ok';
    statusEl.textContent = 'Урок пройден! Отличная работа.';
    coachSay(`Отлично! Урок «${lesson.title}» пройден! Можешь переходить к следующему.`);
    renderLessonsList();
  }
}

// === Sandbox Mode Logic ===
const sandboxChess = new Chess();

function initSandboxPalettes() {
  const fill = (containerId, items) => {
    const el = $(containerId);
    if (!el) return;
    el.innerHTML = '';
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pal-btn';
      btn.dataset.tool = item.key;
      btn.title = item.label;
      btn.innerHTML =
        `<img src="${PIECE_IMAGES[item.key]}" alt="${item.label}" />` +
        (item.showText ? `<span>${item.label}</span>` : '');
      btn.addEventListener('click', () => setSandboxTool(item.key));
      el.appendChild(btn);
    }
  };

  fill('sandbox-palette-w', [
    { key: 'wK', label: 'Белый король' },
    { key: 'wQ', label: 'Белый ферзь' },
    { key: 'wR', label: 'Белая ладья' },
    { key: 'wB', label: 'Белый слон' },
    { key: 'wN', label: 'Белый конь' },
    { key: 'wP', label: 'Белая пешка' },
  ]);
  fill('sandbox-palette-b', [
    { key: 'bK', label: 'Чёрный король' },
    { key: 'bQ', label: 'Чёрный ферзь' },
    { key: 'bR', label: 'Чёрная ладья' },
    { key: 'bB', label: 'Чёрный слон' },
    { key: 'bN', label: 'Чёрный конь' },
    { key: 'bP', label: 'Чёрная пешка' },
  ]);
  fill('sandbox-palette-s', [
    { key: 'star', label: 'Звезда', showText: true },
    { key: 'candy', label: 'Конфета', showText: true },
  ]);

  document.querySelectorAll('#sandbox-tools-row .tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => setSandboxTool(btn.dataset.tool));
  });
}

function setSandboxTool(tool) {
  state.sandboxTool = tool;
  state.selectedSquare = null;
  state.legalTargets = [];
  document.querySelectorAll('#sandbox-panel [data-tool]').forEach((el) => {
    el.classList.toggle('active', el.dataset.tool === tool);
  });
  renderBoard(false);
}

function setSandboxStandardPosition() {
  state.sandboxBoard = {
    a8: 'bR', b8: 'bN', c8: 'bB', d8: 'bQ', e8: 'bK', f8: 'bB', g8: 'bN', h8: 'bR',
    a7: 'bP', b7: 'bP', c7: 'bP', d7: 'bP', e7: 'bP', f7: 'bP', g7: 'bP', h7: 'bP',
    a2: 'wP', b2: 'wP', c2: 'wP', d2: 'wP', e2: 'wP', f2: 'wP', g2: 'wP', h2: 'wP',
    a1: 'wR', b1: 'wN', c1: 'wB', d1: 'wQ', e1: 'wK', f1: 'wB', g1: 'wN', h1: 'wR',
  };
  state.sandboxTurn = 'w';
  state.selectedSquare = null;
  state.legalTargets = [];
  state.lastMove = null;
  state.lastBadge = null;
  state.aiThinking = false;
  state.gameGen++;
  renderBoard(false);
}

function clearSandboxBoard() {
  state.sandboxBoard = {};
  state.sandboxTurn = 'w';
  state.selectedSquare = null;
  state.legalTargets = [];
  state.lastMove = null;
  state.lastBadge = null;
  state.aiThinking = false;
  state.gameGen++;
  renderBoard(false);
}

function sandboxBoardToFen(turnColor) {
  let wKings = 0;
  let bKings = 0;
  const rows = [];
  for (let r = 0; r < 8; r++) {
    let rowStr = '';
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const sq = FILES[c] + RANKS[r];
      const key = state.sandboxBoard[sq];
      if (!key || key === 'star' || key === 'candy') {
        empty++;
      } else {
        if (empty > 0) {
          rowStr += empty;
          empty = 0;
        }
        const ch = key[0] === 'w' ? key[1].toUpperCase() : key[1].toLowerCase();
        if (key === 'wK') wKings++;
        if (key === 'bK') bKings++;
        rowStr += ch;
      }
    }
    if (empty > 0) rowStr += empty;
    rows.push(rowStr);
  }
  if (wKings !== 1 || bKings !== 1) return null;
  return `${rows.join('/')} ${turnColor} - - 0 1`;
}

function getCustomSandboxPieceMoves(pieceKey, fromSq) {
  if (!pieceKey || pieceKey === 'star' || pieceKey === 'candy') return [];
  const color = pieceKey[0];
  const type = pieceKey[1].toLowerCase();
  const r = RANKS.indexOf(fromSq[1]);
  const c = FILES.indexOf(fromSq[0]);
  const out = [];

  const isFriendly = (sq) => {
    const k = state.sandboxBoard[sq];
    return Boolean(k && k !== 'star' && k !== 'candy' && k[0] === color);
  };
  const isOccupied = (sq) => Boolean(state.sandboxBoard[sq]);

  const slide = (dirs) => {
    for (let d = 0; d < dirs.length; d++) {
      let nr = r + dirs[d][0];
      let nc = c + dirs[d][1];
      while (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
        const sq = FILES[nc] + RANKS[nr];
        if (isFriendly(sq)) break;
        out.push(sq);
        if (isOccupied(sq)) break;
        nr += dirs[d][0];
        nc += dirs[d][1];
      }
    }
  };

  if (type === 'r') slide([[-1, 0], [1, 0], [0, -1], [0, 1]]);
  else if (type === 'b') slide([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
  else if (type === 'q') slide([[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]);
  else if (type === 'n') {
    const j = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    for (let i = 0; i < j.length; i++) {
      const nr = r + j[i][0];
      const nc = c + j[i][1];
      if (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
        const sq = FILES[nc] + RANKS[nr];
        if (!isFriendly(sq)) out.push(sq);
      }
    }
  } else if (type === 'k') {
    const s = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    for (let i = 0; i < s.length; i++) {
      const nr = r + s[i][0];
      const nc = c + s[i][1];
      if (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
        const sq = FILES[nc] + RANKS[nr];
        if (!isFriendly(sq)) out.push(sq);
      }
    }
  } else if (type === 'p') {
    const dir = color === 'w' ? -1 : 1;
    const startRank = color === 'w' ? 6 : 1;
    const nr1 = r + dir;
    if (nr1 >= 0 && nr1 <= 7) {
      const f1 = FILES[c] + RANKS[nr1];
      if (!isOccupied(f1)) {
        out.push(f1);
        const nr2 = r + dir * 2;
        if (r === startRank && nr2 >= 0 && nr2 <= 7) {
          const f2 = FILES[c] + RANKS[nr2];
          if (!isOccupied(f2)) out.push(f2);
        }
      }
      for (const dc of [-1, 1]) {
        const nc = c + dc;
        if (nc >= 0 && nc <= 7) {
          const capSq = FILES[nc] + RANKS[nr1];
          if (isOccupied(capSq) && !isFriendly(capSq)) out.push(capSq);
        }
      }
    }
  }
  return out;
}

function getSandboxLegalTargets(sqName) {
  const key = state.sandboxBoard[sqName];
  if (!key || key === 'star' || key === 'candy') return [];
  const color = key[0];
  const fen = sandboxBoardToFen(color);
  if (fen) {
    try {
      sandboxChess.load(fen);
      const moves = sandboxChess.moves({ square: sqName, verbose: true });
      const res = [];
      for (let i = 0; i < moves.length; i++) {
        if (res.indexOf(moves[i].to) === -1) res.push(moves[i].to);
      }
      return res;
    } catch (e) {}
  }
  return getCustomSandboxPieceMoves(key, sqName);
}

function handleSandboxClick(sqName) {
  if (state.aiThinking) return;

  if (state.sandboxTool === 'erase') {
    if (state.sandboxBoard[sqName]) {
      delete state.sandboxBoard[sqName];
      sound.playMove();
      renderBoard(false);
    }
    return;
  }

  if (state.sandboxTool !== 'move') {
    if (state.sandboxBoard[sqName] === state.sandboxTool) {
      delete state.sandboxBoard[sqName];
      sound.playMove();
    } else {
      state.sandboxBoard[sqName] = state.sandboxTool;
      if (state.sandboxTool === 'star' || state.sandboxTool === 'candy') sound.playBrilliant();
      else sound.playMove();
    }
    renderBoard(false);
    return;
  }

  // Move tool
  if (state.selectedSquare && state.selectedSquare !== sqName) {
    if (!state.sandboxLegal) {
      applySandboxMove(state.selectedSquare, sqName, true);
      return;
    }
    if (state.legalTargets.indexOf(sqName) !== -1) {
      applySandboxMove(state.selectedSquare, sqName, true);
      return;
    }
  }

  if (state.selectedSquare === sqName) {
    state.selectedSquare = null;
    state.legalTargets = [];
    renderBoard(false);
    return;
  }

  selectSquare(sqName, true);
}

function handleSandboxDrop(from, to) {
  if (state.sandboxTool !== 'move' || state.aiThinking || !state.sandboxBoard[from]) return;
  if (!state.sandboxLegal) {
    applySandboxMove(from, to, true);
    return;
  }
  const legal = getSandboxLegalTargets(from);
  if (legal.indexOf(to) !== -1) {
    applySandboxMove(from, to, true);
  } else {
    state.selectedSquare = null;
    state.legalTargets = [];
    renderBoard(false);
  }
}

function applySandboxMove(from, to, triggerBot, promotion) {
  const moved = state.sandboxBoard[from];
  if (!moved) return;
  const target = state.sandboxBoard[to];

  delete state.sandboxBoard[from];
  let finalKey = moved;
  if (moved === 'wP' && to[1] === '8') finalKey = 'w' + (promotion ? promotion.toUpperCase() : 'Q');
  if (moved === 'bP' && to[1] === '1') finalKey = 'b' + (promotion ? promotion.toUpperCase() : 'Q');
  state.sandboxBoard[to] = finalKey;

  state.selectedSquare = null;
  state.legalTargets = [];
  state.lastMove = { from, to };
  state.lastBadge = null;

  if (target === 'star' || target === 'candy') {
    sound.playBrilliant();
  } else if (target) {
    sound.playCapture();
  } else {
    sound.playMove();
  }

  const movedColor = moved === 'star' || moved === 'candy' ? 'w' : moved[0];
  const oppColor = movedColor === 'w' ? 'b' : 'w';
  state.sandboxTurn = oppColor;
  renderBoard(false);

  if (triggerBot && state.sandboxBot) {
    scheduleSandboxBotMove(oppColor);
  }
}

function scheduleSandboxBotMove(botColor) {
  state.aiThinking = true;
  const gen = state.gameGen;
  const fen = sandboxBoardToFen(botColor);
  const worker = fen ? ensureEngineWorker() : null;

  if (fen && worker) {
    setTimeout(() => {
      if (gen !== state.gameGen || state.mode !== 'sandbox' || !state.sandboxBot) {
        state.aiThinking = false;
        return;
      }
      worker.postMessage({
        cmd: 'ai',
        id: ++workerJobId,
        gen,
        fen,
        level: state.aiLevel,
        sandbox: true,
      });
    }, 240);
    return;
  }

  // Fallback smart move for custom boards (without both kings)
  setTimeout(() => {
    state.aiThinking = false;
    if (gen !== state.gameGen || state.mode !== 'sandbox' || !state.sandboxBot) return;

    const candidates = [];
    const squares = Object.keys(state.sandboxBoard);
    for (let i = 0; i < squares.length; i++) {
      const sq = squares[i];
      const key = state.sandboxBoard[sq];
      if (!key || key === 'star' || key === 'candy' || key[0] !== botColor) continue;
      const targets = getCustomSandboxPieceMoves(key, sq);
      for (let j = 0; j < targets.length; j++) {
        const dst = targets[j];
        const t = state.sandboxBoard[dst];
        let score = Math.random() * 15;
        if (t === 'star' || t === 'candy') score += 450;
        else if (t) score += (PIECE_VALUES[t[1].toLowerCase()] || 100) + 100;
        candidates.push({ from: sq, to: dst, score });
      }
    }
    if (!candidates.length) return;
    candidates.sort((a, b) => b.score - a.score);
    applySandboxMove(candidates[0].from, candidates[0].to, false);
  }, 260);
}

// === Event Listeners ===
function switchMode(newMode) {
  if (!newMode) return;
  document.querySelectorAll('.mode-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === newMode);
  });
  state.mode = newMode;

  const isLessons = state.mode === 'lessons';
  const isSandbox = state.mode === 'sandbox';
  const isSpecialMode = isLessons || isSandbox;

  $('ai-settings').classList.toggle('hidden', state.mode !== 'ai');
  $('online-settings').classList.toggle('hidden', state.mode !== 'online');
  $('lessons-panel').classList.toggle('hidden', !isLessons);
  $('sandbox-panel').classList.toggle('hidden', !isSandbox);
  $('eval-feedback').classList.toggle('hidden', isSpecialMode);
  document.querySelector('.stats-card').classList.toggle('hidden', isSpecialMode);
  document.querySelector('.history-card').classList.toggle('hidden', isSpecialMode);

  if (state.mode !== 'online') {
    online.destroy();
  }
  if (isLessons) {
    loadLesson(state.lessonIdx);
  } else if (isSandbox) {
    coach.stop();
    if (!state.sandboxInitialized) {
      state.sandboxInitialized = true;
      setSandboxStandardPosition();
    } else {
      state.selectedSquare = null;
      state.legalTargets = [];
      renderBoard(false);
    }
    updatePlayerLabels();
  } else {
    coach.stop();
    resetGame(false);
  }
}

let lastModeTouchAt = 0;
const modeTabsEl = $('mode-tabs');
if (modeTabsEl) {
  modeTabsEl.addEventListener(
    'touchend',
    (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.mode-btn') : null;
      if (!btn) return;
      e.preventDefault();
      lastModeTouchAt = Date.now();
      switchMode(btn.dataset.mode);
    },
    { passive: false }
  );
  modeTabsEl.addEventListener('click', (e) => {
    if (Date.now() - lastModeTouchAt < 450) return;
    const btn = e.target && e.target.closest ? e.target.closest('.mode-btn') : null;
    if (!btn) return;
    switchMode(btn.dataset.mode);
  });
}

$('ai-level').addEventListener('change', (e) => {
  state.aiLevel = Number(e.target.value);
  updatePlayerLabels();
});

$('player-color').addEventListener('change', (e) => {
  state.playerColor = e.target.value;
  resetGame(false);
});

$('btn-new').addEventListener('click', () => {
  if (state.mode === 'lessons') loadLesson(state.lessonIdx);
  else if (state.mode === 'sandbox') setSandboxStandardPosition();
  else resetGame(true);
});

$('chk-sandbox-bot').addEventListener('change', (e) => {
  state.sandboxBot = e.target.checked;
  updatePlayerLabels();
});

$('chk-sandbox-legal').addEventListener('change', (e) => {
  state.sandboxLegal = e.target.checked;
  state.selectedSquare = null;
  state.legalTargets = [];
  updatePlayerLabels();
  renderBoard(false);
});

$('btn-sandbox-start').addEventListener('click', () => setSandboxStandardPosition());
$('btn-sandbox-clear').addEventListener('click', () => clearSandboxBoard());
$('btn-lesson-retry').addEventListener('click', () => loadLesson(state.lessonIdx));
$('btn-lesson-next').addEventListener('click', () => {
  const next = (state.lessonIdx + 1) % LESSONS.length;
  loadLesson(next);
});

$('btn-coach-replay').addEventListener('click', () => {
  coach.replay();
});

$('btn-coach-voice').addEventListener('click', (e) => {
  coach.enabled = !coach.enabled;
  e.currentTarget.innerHTML = coach.enabled ? ICONS.soundOn : ICONS.soundOff;
  const sub = $('coach-sub');
  if (!coach.enabled) {
    coach.stop();
    if (sub) sub.textContent = 'Голос выключен';
  } else {
    if (sub) sub.textContent = 'Голосовые комментарии';
    coach.replay();
  }
});
$('btn-gameover-new').addEventListener('click', () => resetGame(true));
$('btn-gameover-close').addEventListener('click', () => gameoverOverlay.classList.add('hidden'));

$('btn-flip').addEventListener('click', () => {
  state.flipped = !state.flipped;
  updatePlayerLabels();
  updateStatsUI();
  updateEvalBar(state.evalWhite);
  renderBoard();
});

$('btn-sound').addEventListener('click', (e) => {
  sound.enabled = !sound.enabled;
  e.currentTarget.innerHTML = sound.enabled ? ICONS.soundOn : ICONS.soundOff;
});

$('btn-game-coach').addEventListener('click', (e) => {
  state.gameCoachEnabled = !state.gameCoachEnabled;
  e.currentTarget.classList.toggle('active-ico', state.gameCoachEnabled);
  if (!state.gameCoachEnabled) {
    coach.stop();
  } else {
    coach.speak('Тренер на связи! Буду комментировать лучшие ходы и зевки.');
  }
});

// Fullscreen board mode (CSS viewport fit for iPad Mini / iOS 12 + optional native fullscreen on desktop)
function updateFullscreenBoardSize() {
  const section = document.querySelector('.board-section');
  if (!section) return;
  if (!state.isFullscreen) {
    section.style.maxWidth = '';
    return;
  }
  const vw = window.innerWidth || 768;
  const vh = window.innerHeight || 768;
  // Reserve ~128px vertically for top/bottom player bars + padding, +38px width for eval bar
  const maxByHeight = Math.max(260, vh - 128) + 38;
  const maxByWidth = Math.max(260, vw - 20);
  section.style.maxWidth = Math.floor(Math.min(maxByHeight, maxByWidth)) + 'px';
}

function setBoardFullscreen(enable) {
  state.isFullscreen = Boolean(enable);
  document.body.classList.toggle('board-fullscreen', state.isFullscreen);
  updateFullscreenBoardSize();

  try {
    if (state.isFullscreen) {
      const el = document.documentElement;
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    } else if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  } catch (e) {}
}

$('btn-fullscreen').addEventListener('click', () => setBoardFullscreen(!state.isFullscreen));
$('btn-exit-fullscreen').addEventListener('click', () => setBoardFullscreen(false));

window.addEventListener('resize', updateFullscreenBoardSize);
window.addEventListener('orientationchange', () => setTimeout(updateFullscreenBoardSize, 150));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.isFullscreen) {
    setBoardFullscreen(false);
  }
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && state.isFullscreen) {
    state.isFullscreen = false;
    document.body.classList.remove('board-fullscreen');
    updateFullscreenBoardSize();
  }
});

$('btn-undo').addEventListener('click', () => {
  if (state.mode === 'online' || state.aiThinking || state.moveLog.length === 0) return;
  state.gameGen++;
  const steps = state.mode === 'ai' && state.moveLog.length >= 2 ? 2 : 1;
  for (let i = 0; i < steps; i++) {
    const undone = state.chess.undo();
    if (!undone) break;
    const popped = state.moveLog.pop();
    if (popped && popped.analyzed) {
      state.stats[popped.type] = Math.max(0, (state.stats[popped.type] || 1) - 1);
      if (popped.color === 'w') state.accWhite.pop();
      else state.accBlack.pop();
    }
  }
  state.gameOver = false;
  gameoverOverlay.classList.add('hidden');
  const prev = state.moveLog[state.moveLog.length - 1];
  state.lastMove = prev ? { from: prev.from, to: prev.to } : null;
  state.lastBadge =
    prev && prev.analyzed
      ? { square: prev.to, type: prev.type, symbol: prev.symbol, label: prev.label }
      : null;
  state.evalWhite = prev ? prev.evalWhite : 0;
  updateEvalBar(state.evalWhite);
  updateStatsUI();
  renderMoveHistory();
  renderBoard();
});

$('btn-resign').addEventListener('click', () => {
  if (state.gameOver) return;
  const loserColor = state.mode === 'local' ? state.chess.turn() : state.playerColor;
  if (state.mode === 'online') online.sendResign(loserColor);
  const winner = loserColor === 'w' ? 'Чёрные' : 'Белые';
  showGameOver(ICONS.flag, 'Сдача партии', `Победа: ${winner}`);
});

// Online room handlers
$('btn-create-room').addEventListener('click', () => {
  const code = online.createRoom();
  const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
  $('room-code-display').value = url;
  $('room-code-box').classList.remove('hidden');
});

$('btn-copy-link').addEventListener('click', async () => {
  const input = $('room-code-display');
  try {
    await navigator.clipboard.writeText(input.value);
    $('btn-copy-link').textContent = 'Скопировано!';
    setTimeout(() => ($('btn-copy-link').textContent = 'Копировать'), 1800);
  } catch {
    input.select();
    document.execCommand('copy');
  }
});

$('btn-join-room').addEventListener('click', () => {
  const val = $('join-room-input').value.trim();
  const match = val.match(/[?&]room=([A-Za-z0-9]+)/i);
  const code = match ? match[1] : val;
  online.joinRoom(code);
});

// Secret code bar (2027 -> spawns an Omni-Piece that moves anywhere!)
const secretForm = $('secret-code-form');
if (secretForm) {
  secretForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('secret-code-input');
    const msgEl = $('secret-code-msg');
    const val = (input.value || '').trim();
    input.value = '';

    if (val === '2027') {
      if (state.gameOver) return;
      const color = state.mode === 'local' ? state.chess.turn() : state.playerColor;
      const sq = findSpawnSquare(color);
      if (!sq) {
        msgEl.textContent = 'На доске нет свободных клеток';
        return;
      }
      state.omniPieces.push({ square: sq, color });
      if (state.mode === 'online') {
        online.sendOmniSpawn(sq, color);
      }
      sound.playBrilliant();
      renderBoard(false);
      msgEl.textContent = `Фигура 2027 появилась на ${sq} — ходит куда угодно!`;
    } else if (val === '2028') {
      if (state.gameOver) return;
      const wSq = findSpawnSquare('w');
      if (wSq) state.chess.put({ type: 'q', color: 'w' }, wSq);
      const bSq = findSpawnSquare('b');
      if (bSq) state.chess.put({ type: 'q', color: 'b' }, bSq);
      if (!wSq && !bSq) {
        msgEl.textContent = 'На доске нет свободных клеток';
        return;
      }
      if (state.mode === 'online') {
        online.sendCodeAction({ code: '2028', wSq, bSq });
      }
      sound.playBrilliant();
      renderBoard(true);
      msgEl.textContent = `Обе команды получили по ферзю (${wSq || '—'} и ${bSq || '—'})!`;
    } else if (val === '1111') {
      if (state.gameOver) return;
      const currentTurn = state.chess.turn();
      const targetColor =
        state.mode === 'local' ? (currentTurn === 'w' ? 'b' : 'w') : state.playerColor;
      if (state.mode !== 'local' && currentTurn === targetColor) {
        msgEl.textContent = 'Сейчас уже ваш ход!';
        return;
      }
      const ok = applyStealTurn(targetColor);
      if (!ok) {
        msgEl.textContent = 'Нельзя перехватить ход при шахе';
        return;
      }
      if (state.mode === 'online') {
        online.sendCodeAction({ code: '1111', targetColor });
      }
      msgEl.textContent = `Ход перехвачен! Сейчас ходят ${targetColor === 'w' ? 'Белые' : 'Чёрные'}.`;
    } else if (val === '2030') {
      if (state.gameOver) return;
      if (state.nukeMovesLeft !== null) {
        msgEl.textContent = 'Ракета уже в полёте!';
        return;
      }
      const movesUntilImpact = Math.floor(Math.random() * 6) + 1;
      armNuke(movesUntilImpact);
      if (state.mode === 'online') {
        online.sendCodeAction({ code: '2030', movesUntilImpact });
      }
    } else if (val) {
      msgEl.textContent = 'Неверный код';
      setTimeout(() => {
        if (msgEl.textContent === 'Неверный код') msgEl.textContent = '';
      }, 2000);
    }
  });
}

// Initialize icons, sandbox palette, persistent board DOM, and start
initStaticIcons();
initSandboxPalettes();
initBoardDOM();
const urlParams = new URLSearchParams(window.location.search);
const roomParam = urlParams.get('room');
if (roomParam) {
  document.querySelector('[data-mode="online"]').click();
  $('join-room-input').value = roomParam;
  online.joinRoom(roomParam);
} else {
  resetGame(false);
}
