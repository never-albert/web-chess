import './styles.css';
import { Chess } from 'chess.js';
import { PIECE_IMAGES, UNICODE_PIECES } from './pieces.js';
import { sound } from './sound.js';
import {
  classifyMove,
  getAIMove,
  analyzePosition,
  formatEval,
  PIECE_VALUES,
} from './engine.js';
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
  bestArrow: null, // { from, to, color }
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
  showBestArrow: true,
};

// DOM refs
const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const arrowOverlay = $('arrow-overlay');
const evalFillBlack = $('eval-fill-black');
const evalLabelTop = $('eval-label-top');
const evalLabelBottom = $('eval-label-bottom');
const promoModal = $('promo-modal');
const promoChoices = $('promo-choices');
const gameoverOverlay = $('gameover-overlay');
const movesListEl = $('moves-list');

// Online manager
const online = new OnlineManager({
  onStatus(kind, text) {
    const dot = $('online-dot');
    dot.className = 'status-dot ' + (kind === 'connected' ? 'connected' : kind === 'error' ? 'error' : 'waiting');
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
    showGameOver('🏳', 'Соперник сдался', `Победа: ${winner}`);
  },
});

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

    if ((state.playerColor === 'w' && !state.flipped) || (state.playerColor === 'b' && state.flipped)) {
      topName.textContent = botLabel;
      topAvatar.textContent = '🤖';
      bottomName.textContent = userLabel;
      bottomAvatar.textContent = state.playerColor === 'w' ? '♔' : '♚';
    } else {
      topName.textContent = userLabel;
      topAvatar.textContent = state.playerColor === 'w' ? '♔' : '♚';
      bottomName.textContent = botLabel;
      bottomAvatar.textContent = '🤖';
    }
  } else if (state.mode === 'local') {
    topName.textContent = topIsWhite ? 'Белые (Игрок 1)' : 'Чёрные (Игрок 2)';
    topAvatar.textContent = topIsWhite ? '♔' : '♚';
    bottomName.textContent = topIsWhite ? 'Чёрные (Игрок 2)' : 'Белые (Игрок 1)';
    bottomAvatar.textContent = topIsWhite ? '♚' : '♔';
  } else {
    const mySide = state.playerColor === 'w' ? 'Белые' : 'Чёрные';
    const oppSide = state.playerColor === 'w' ? 'Чёрные' : 'Белые';
    if ((state.playerColor === 'w' && !state.flipped) || (state.playerColor === 'b' && state.flipped)) {
      topName.textContent = `Соперник (${oppSide})`;
      topAvatar.textContent = '🌐';
      bottomName.textContent = `Вы (${mySide})`;
      bottomAvatar.textContent = state.playerColor === 'w' ? '♔' : '♚';
    } else {
      topName.textContent = `Вы (${mySide})`;
      topAvatar.textContent = state.playerColor === 'w' ? '♔' : '♚';
      bottomName.textContent = `Соперник (${oppSide})`;
      bottomAvatar.textContent = '🌐';
    }
  }
}

function canInteractWithColor(color) {
  if (state.gameOver || state.aiThinking) return false;
  if (state.chess.turn() !== color) return false;
  if (state.mode === 'ai') return color === state.playerColor;
  if (state.mode === 'online') return online.isConnected() && color === state.playerColor;
  return true; // local
}

function squareToCoords(sq) {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  const col = state.flipped ? 7 - fileIdx : fileIdx;
  const row = state.flipped ? 7 - rankIdx : rankIdx;
  return { row, col };
}

function renderArrows() {
  arrowOverlay.innerHTML = '';
  if (!state.bestArrow) return;

  const { from, to, color = '#1baca6' } = state.bestArrow;
  const a = squareToCoords(from);
  const b = squareToCoords(to);
  const x1 = a.col * 100 + 50;
  const y1 = a.row * 100 + 50;
  const x2 = b.col * 100 + 50;
  const y2 = b.row * 100 + 50;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;

  const ux = dx / len;
  const uy = dy / len;
  const ex = x2 - ux * 26;
  const ey = y2 - uy * 26;

  const svgNS = 'http://www.w3.org/2000/svg';
  const defs = document.createElementNS(svgNS, 'defs');
  const marker = document.createElementNS(svgNS, 'marker');
  marker.setAttribute('id', 'arrowhead');
  marker.setAttribute('markerWidth', '4.2');
  marker.setAttribute('markerHeight', '4.2');
  marker.setAttribute('refX', '2.2');
  marker.setAttribute('refY', '2.1');
  marker.setAttribute('orient', 'auto');

  const poly = document.createElementNS(svgNS, 'polygon');
  poly.setAttribute('points', '0 0, 4.2 2.1, 0 4.2');
  poly.setAttribute('fill', color);
  marker.appendChild(poly);
  defs.appendChild(marker);
  arrowOverlay.appendChild(defs);

  const line = document.createElementNS(svgNS, 'line');
  line.setAttribute('x1', x1);
  line.setAttribute('y1', y1);
  line.setAttribute('x2', ex);
  line.setAttribute('y2', ey);
  line.setAttribute('stroke', color);
  line.setAttribute('stroke-width', '15');
  line.setAttribute('stroke-linecap', 'round');
  line.setAttribute('stroke-opacity', '0.78');
  line.setAttribute('marker-end', 'url(#arrowhead)');
  arrowOverlay.appendChild(line);
}

function renderBoard() {
  boardEl.innerHTML = '';
  const board = state.chess.board();
  const inCheck = state.chess.inCheck();
  const turn = state.chess.turn();

  const ranks = state.flipped ? [...RANKS].reverse() : RANKS;
  const files = state.flipped ? [...FILES].reverse() : FILES;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const rank = ranks[r];
      const file = files[c];
      const sqName = file + rank;
      const realR = RANKS.indexOf(rank);
      const realC = FILES.indexOf(file);
      const isLight = (realR + realC) % 2 === 0;

      const sqEl = document.createElement('div');
      sqEl.className = `square ${isLight ? 'light' : 'dark'}`;
      sqEl.dataset.square = sqName;

      if (r === 0 && c === 0) sqEl.dataset.corner = 'tl';
      if (r === 0 && c === 7) sqEl.dataset.corner = 'tr';
      if (r === 7 && c === 0) sqEl.dataset.corner = 'bl';
      if (r === 7 && c === 7) sqEl.dataset.corner = 'br';

      if (state.lastMove?.from === sqName) sqEl.classList.add('last-from');
      if (state.lastMove?.to === sqName) sqEl.classList.add('last-to');
      if (state.selectedSquare === sqName) sqEl.classList.add('selected');

      const piece = board[realR][realC];
      if (inCheck && piece && piece.type === 'k' && piece.color === turn) {
        sqEl.classList.add('in-check');
      }

      // Rank & file coordinates
      if (c === 0) {
        const rk = document.createElement('span');
        rk.className = 'coord-rank';
        rk.textContent = rank;
        sqEl.appendChild(rk);
      }
      if (r === 7) {
        const fl = document.createElement('span');
        fl.className = 'coord-file';
        fl.textContent = file;
        sqEl.appendChild(fl);
      }

      // Piece rendering
      if (piece) {
        const key = piece.color + piece.type.toUpperCase();
        const img = document.createElement('img');
        img.src = PIECE_IMAGES[key];
        img.alt = key;
        img.className = 'piece';
        img.draggable = canInteractWithColor(piece.color);

        img.addEventListener('dragstart', (e) => {
          if (!canInteractWithColor(piece.color)) {
            e.preventDefault();
            return;
          }
          selectSquare(sqName, false);
          e.dataTransfer.setData('text/plain', sqName);
          e.dataTransfer.effectAllowed = 'move';
        });

        sqEl.appendChild(img);
      }

      // Legal move indicator
      if (state.legalTargets.includes(sqName)) {
        const dot = document.createElement('div');
        dot.className = piece ? 'legal-ring' : 'legal-dot';
        sqEl.appendChild(dot);
      }

      // Top-right Move Classification Badge on destination square!
      if (state.lastBadge && state.lastBadge.square === sqName) {
        const badge = document.createElement('div');
        badge.className = `move-badge ${state.lastBadge.type}`;
        badge.textContent = state.lastBadge.symbol;
        const bestHint =
          state.lastBadge.bestMove &&
          ['inaccuracy', 'mistake', 'blunder'].includes(state.lastBadge.type)
            ? ` | Лучший ход: ${state.lastBadge.bestMove.san}`
            : '';
        badge.title = `${state.lastBadge.label} (${state.lastBadge.symbol})${bestHint}`;
        sqEl.appendChild(badge);
      }

      // Click & Drop events
      sqEl.addEventListener('click', () => onSquareClick(sqName));
      sqEl.addEventListener('dragover', (e) => {
        e.preventDefault();
        sqEl.classList.add('drag-over');
      });
      sqEl.addEventListener('dragleave', () => sqEl.classList.remove('drag-over'));
      sqEl.addEventListener('drop', (e) => {
        e.preventDefault();
        sqEl.classList.remove('drag-over');
        const fromSq = e.dataTransfer.getData('text/plain') || state.selectedSquare;
        if (fromSq && fromSq !== sqName) {
          tryUserMove(fromSq, sqName);
        }
      });

      boardEl.appendChild(sqEl);
    }
  }

  renderArrows();
  updateTurnIndicators();
  updateCapturedPieces();
}

function selectSquare(sqName, reRender = true) {
  const piece = state.chess.get(sqName);
  if (!piece || !canInteractWithColor(piece.color)) {
    state.selectedSquare = null;
    state.legalTargets = [];
  } else {
    state.selectedSquare = sqName;
    const moves = state.chess.moves({ square: sqName, verbose: true });
    state.legalTargets = [...new Set(moves.map((m) => m.to))];
  }
  if (reRender) renderBoard();
}

function onSquareClick(sqName) {
  if (state.selectedSquare && state.legalTargets.includes(sqName)) {
    tryUserMove(state.selectedSquare, sqName);
    return;
  }
  if (state.selectedSquare === sqName) {
    state.selectedSquare = null;
    state.legalTargets = [];
    renderBoard();
    return;
  }
  selectSquare(sqName, true);
}

function tryUserMove(from, to) {
  const piece = state.chess.get(from);
  if (!piece || !canInteractWithColor(piece.color)) return;

  // Check if promotion is needed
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
      applyMove(move, { broadcast: true, triggerAI: true });
    });
    promoChoices.appendChild(btn);
  }
  promoModal.classList.remove('hidden');
}

function applyMove(moveInput, { broadcast = true, triggerAI = true } = {}) {
  const fenBefore = state.chess.fen();
  let move;
  try {
    move = state.chess.move(moveInput);
  } catch {
    return;
  }
  if (!move) return;

  state.selectedSquare = null;
  state.legalTargets = [];
  state.lastMove = { from: move.from, to: move.to };
  state.bestArrow = null;

  // Immediate sound feedback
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

  // Broadcast to online opponent immediately
  if (broadcast && state.mode === 'online') {
    online.sendMove({ from: move.from, to: move.to, promotion: move.promotion });
  }

  // Render immediately so piece movement feels instant
  state.lastBadge = null;
  renderBoard();

  // Run move quality analysis asynchronously on next frame so UI never stutters
  const sanHistory = state.chess.history();
  setTimeout(() => {
    const result = classifyMove(fenBefore, move, sanHistory);
    state.lastBadge = {
      square: move.to,
      ...result,
    };
    state.evalWhite = result.evalWhite;
    state.stats[result.type] = (state.stats[result.type] || 0) + 1;

    if (move.color === 'w') state.accWhite.push(result.accuracy);
    else state.accBlack.push(result.accuracy);

    state.moveLog.push({
      san: move.san,
      color: move.color,
      from: move.from,
      to: move.to,
      classification: result,
    });

    // Special sound for brilliant or blunder
    if (result.type === 'brilliant') sound.playBrilliant();
    else if (result.type === 'blunder') sound.playBlunder();

    // Auto-show best move arrow on mistake or blunder if enabled
    if (
      state.showBestArrow &&
      ['mistake', 'blunder'].includes(result.type) &&
      result.bestMove &&
      (result.bestMove.from !== move.from || result.bestMove.to !== move.to)
    ) {
      state.bestArrow = {
        from: result.bestMove.from,
        to: result.bestMove.to,
        color: '#96bc4b',
      };
    }

    updateEvalBar(result.evalWhite);
    updateFeedbackBanner(move, result);
    updateStatsUI();
    renderMoveHistory();
    renderBoard();

    // Check game end
    if (checkGameOver()) return;

    // Trigger AI move if needed
    if (triggerAI && state.mode === 'ai' && state.chess.turn() !== state.playerColor) {
      scheduleAIMove();
    }
  }, 20);
}

function scheduleAIMove() {
  state.aiThinking = true;
  setTimeout(() => {
    if (state.gameOver || state.mode !== 'ai') {
      state.aiThinking = false;
      return;
    }
    const aiMove = getAIMove(state.chess.fen(), state.aiLevel);
    state.aiThinking = false;
    if (aiMove) {
      applyMove(
        { from: aiMove.from, to: aiMove.to, promotion: aiMove.promotion },
        { broadcast: false, triggerAI: false }
      );
    }
  }, 280);
}

function updateEvalBar(evalWhite) {
  // Convert centipawns to White win percentage (sigmoid)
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
  const btnBest = $('btn-show-best');

  card.className = `panel-card eval-feedback ${result.type}`;
  badge.className = `feedback-badge ${result.type}`;
  badge.textContent = result.symbol;

  const side = move.color === 'w' ? 'Белые' : 'Чёрные';
  title.textContent = `${result.label}: ${move.san} (${side})`;

  let detail = result.desc;
  if (
    result.bestMove &&
    ['inaccuracy', 'mistake', 'blunder'].includes(result.type) &&
    result.bestMove.san !== move.san
  ) {
    detail += ` Лучший ход был ${result.bestMove.san}.`;
  }
  desc.textContent = detail;

  if (result.bestMove && result.bestMove.san !== move.san) {
    extra.classList.remove('hidden');
    delta.textContent = `Оценка: ${formatEval(result.evalWhite)}`;
    btnBest.onclick = () => {
      state.bestArrow = {
        from: result.bestMove.from,
        to: result.bestMove.to,
        color: '#96bc4b',
      };
      renderArrows();
    };
  } else {
    extra.classList.remove('hidden');
    delta.textContent = `Оценка: ${formatEval(result.evalWhite)} • Точность хода ${result.accuracy}%`;
    btnBest.onclick = () => {
      state.bestArrow = { from: move.from, to: move.to, color: result.color };
      renderArrows();
    };
  }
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

function renderMoveHistory() {
  if (state.moveLog.length === 0) {
    movesListEl.innerHTML = '<div class="empty-moves">Ходов пока нет</div>';
    return;
  }
  movesListEl.innerHTML = '';
  for (let i = 0; i < state.moveLog.length; i += 2) {
    const row = document.createElement('div');
    row.className = 'move-row';

    const num = document.createElement('span');
    num.className = 'move-num';
    num.textContent = `${Math.floor(i / 2) + 1}.`;
    row.appendChild(num);

    for (let j = 0; j < 2; j++) {
      const entry = state.moveLog[i + j];
      const cell = document.createElement('div');
      cell.className = 'move-cell';
      if (entry) {
        if (i + j === state.moveLog.length - 1) cell.classList.add('latest');
        const mini = document.createElement('span');
        mini.className = `mini-badge ${entry.classification.type}`;
        mini.textContent = entry.classification.symbol;
        mini.title = entry.classification.label;

        const san = document.createElement('span');
        san.textContent = entry.san;

        cell.appendChild(mini);
        cell.appendChild(san);
      }
      row.appendChild(cell);
    }
    movesListEl.appendChild(row);
  }
  movesListEl.scrollTop = movesListEl.scrollHeight;
}

function updateTurnIndicators() {
  const turn = state.chess.turn();
  const topIsWhite = state.flipped;
  $('top-turn').classList.toggle('active', !state.gameOver && ((topIsWhite && turn === 'w') || (!topIsWhite && turn === 'b')));
  $('bottom-turn').classList.toggle('active', !state.gameOver && ((topIsWhite && turn === 'b') || (!topIsWhite && turn === 'w')));
}

function updateCapturedPieces() {
  const initial = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const countW = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const countB = { p: 0, n: 0, b: 0, r: 0, q: 0 };

  for (const row of state.chess.board()) {
    for (const sq of row) {
      if (!sq || sq.type === 'k') continue;
      if (sq.color === 'w') countW[sq.type]++;
      else countB[sq.type]++;
    }
  }

  const capturedByWhite = []; // black pieces missing
  const capturedByBlack = []; // white pieces missing
  let matWhite = 0;
  let matBlack = 0;

  for (const p of ['q', 'r', 'b', 'n', 'p']) {
    matWhite += countW[p] * (PIECE_VALUES[p] / 100);
    matBlack += countB[p] * (PIECE_VALUES[p] / 100);
    const missB = Math.max(0, initial[p] - countB[p]);
    const missW = Math.max(0, initial[p] - countW[p]);
    for (let i = 0; i < missB; i++) capturedByWhite.push(UNICODE_PIECES['b' + p.toUpperCase()]);
    for (let i = 0; i < missW; i++) capturedByBlack.push(UNICODE_PIECES['w' + p.toUpperCase()]);
  }

  const diff = Math.round(matWhite - matBlack);
  const whiteHtml = capturedByWhite.join('') + (diff > 0 ? `<span class="mat-diff">+${diff}</span>` : '');
  const blackHtml = capturedByBlack.join('') + (diff < 0 ? `<span class="mat-diff">+${-diff}</span>` : '');

  const topIsWhite = state.flipped;
  $('top-captured').innerHTML = topIsWhite ? whiteHtml : blackHtml;
  $('bottom-captured').innerHTML = topIsWhite ? blackHtml : whiteHtml;
}

function checkGameOver() {
  if (state.chess.isCheckmate()) {
    const winner = state.chess.turn() === 'w' ? 'Победа чёрных!' : 'Победа белых!';
    showGameOver('🏆', 'Мат!', winner);
    return true;
  }
  if (state.chess.isStalemate()) {
    showGameOver('🤝', 'Пат', 'Ничья — нет возможных ходов');
    return true;
  }
  if (state.chess.isThreefoldRepetition()) {
    showGameOver('🤝', 'Ничья', 'Троекратное повторение позиции');
    return true;
  }
  if (state.chess.isInsufficientMaterial()) {
    showGameOver('🤝', 'Ничья', 'Недостаточно фигур для мата');
    return true;
  }
  if (state.chess.isDraw()) {
    showGameOver('🤝', 'Ничья', 'Правило 50 ходов');
    return true;
  }
  return false;
}

function showGameOver(icon, title, subtitle) {
  state.gameOver = true;
  $('gameover-icon').textContent = icon;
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
  state.chess.reset();
  state.selectedSquare = null;
  state.legalTargets = [];
  state.lastMove = null;
  state.lastBadge = null;
  state.bestArrow = null;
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
  $('feedback-badge').textContent = '♟';
  $('feedback-title').textContent = 'Новая партия';
  $('feedback-desc').textContent =
    'Сделайте ход — справа сверху от фигуры сразу появится значок оценки (!!, !, ★, ?!, ?, ??).';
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

// === Event Listeners ===
document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.mode = btn.dataset.mode;

    $('ai-settings').classList.toggle('hidden', state.mode !== 'ai');
    $('online-settings').classList.toggle('hidden', state.mode !== 'online');

    if (state.mode !== 'online') {
      online.destroy();
    }
    resetGame(false);
  });
});

$('ai-level').addEventListener('change', (e) => {
  state.aiLevel = Number(e.target.value);
  updatePlayerLabels();
});

$('player-color').addEventListener('change', (e) => {
  state.playerColor = e.target.value;
  resetGame(false);
});

$('btn-new').addEventListener('click', () => resetGame(true));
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
  e.target.textContent = sound.enabled ? '🔊' : '🔇';
});

$('chk-best-arrow').addEventListener('change', (e) => {
  state.showBestArrow = e.target.checked;
  if (!state.showBestArrow) {
    state.bestArrow = null;
    renderArrows();
  }
});

$('btn-undo').addEventListener('click', () => {
  if (state.mode === 'online' || state.aiThinking || state.moveLog.length === 0) return;
  const steps = state.mode === 'ai' && state.moveLog.length >= 2 ? 2 : 1;
  for (let i = 0; i < steps; i++) {
    const undone = state.chess.undo();
    if (!undone) break;
    const popped = state.moveLog.pop();
    if (popped) {
      state.stats[popped.classification.type] = Math.max(
        0,
        (state.stats[popped.classification.type] || 1) - 1
      );
      if (popped.color === 'w') state.accWhite.pop();
      else state.accBlack.pop();
    }
  }
  state.gameOver = false;
  gameoverOverlay.classList.add('hidden');
  const prev = state.moveLog[state.moveLog.length - 1];
  state.lastMove = prev ? { from: prev.from, to: prev.to } : null;
  state.lastBadge = prev ? { square: prev.to, ...prev.classification } : null;
  state.bestArrow = null;
  state.evalWhite = prev ? prev.classification.evalWhite : 0;
  updateEvalBar(state.evalWhite);
  updateStatsUI();
  renderMoveHistory();
  renderBoard();
});

$('btn-hint').addEventListener('click', () => {
  if (state.gameOver || state.aiThinking) return;
  const analysis = analyzePosition(state.chess.fen(), 2);
  if (analysis.bestMove) {
    state.bestArrow = {
      from: analysis.bestMove.from,
      to: analysis.bestMove.to,
      color: '#1baca6',
    };
    renderArrows();
  }
});

$('btn-resign').addEventListener('click', () => {
  if (state.gameOver) return;
  const loserColor = state.mode === 'local' ? state.chess.turn() : state.playerColor;
  if (state.mode === 'online') online.sendResign(loserColor);
  const winner = loserColor === 'w' ? 'Чёрные' : 'Белые';
  showGameOver('🏳', 'Сдача партии', `Победа: ${winner}`);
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
  // Allow pasting full URL or just code
  const match = val.match(/[?&]room=([A-Za-z0-9]+)/i);
  const code = match ? match[1] : val;
  online.joinRoom(code);
});

// Auto-join if ?room=CODE is in URL
const urlParams = new URLSearchParams(window.location.search);
const roomParam = urlParams.get('room');
if (roomParam) {
  document.querySelector('[data-mode="online"]').click();
  $('join-room-input').value = roomParam;
  online.joinRoom(roomParam);
} else {
  resetGame(false);
}
