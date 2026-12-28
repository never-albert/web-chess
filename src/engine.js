import { Chess } from 'chess.js';

// Piece values in centipawns
export const PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-Square Tables (from White's perspective, rank 8 -> rank 1)
const PST = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
    5, 5, 10, 27, 27, 10, 5, 5,
    0, 0, 0, 24, 24, 0, 0, 0,
    5, -5, -10, 0, 0, -10, -5, 5,
    5, 10, 10, -20, -20, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  r: [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 0, 5, 5, 0, 0, 0,
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20,
    20, 30, 10, 0, 0, 10, 30, 20,
  ],
};

// Common opening lines (SAN sequences) for "Book" move detection
const OPENING_BOOK = [
  'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7',
  'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3',
  'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5',
  'e4 e5 Nf3 Nc6 d4 exd4 Nxd4',
  'e4 e5 Nc3 Nf6 f4 d5',
  'e4 e5 f4 exf4 Nf3',
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
  'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4',
  'e4 c5 Nf3 e6 d4 cxd4 Nxd4',
  'e4 e6 d4 d5 Nc3 Nf6 Bg5',
  'e4 e6 d4 d5 Nd2',
  'e4 c6 d4 d5 Nc3 dxe4 Nxe4',
  'e4 d5 exd5 Qxd5 Nc3 Qa5',
  'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7',
  'd4 d5 c4 c6 Nf3 Nf6 Nc3',
  'd4 d5 c4 dxc4 Nf3 Nf6',
  'd4 d5 Bf4 Nf6 e3 c5 c3',
  'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6',
  'd4 Nf6 c4 e6 Nc3 Bb4',
  'd4 Nf6 c4 e6 Nf3 b6',
  'c4 e5 Nc3 Nf6 Nf3 Nc6',
  'Nf3 d5 g3 Nf6 Bg2',
];

const BOOK_PREFIXES = new Set();
for (const line of OPENING_BOOK) {
  const moves = line.split(' ');
  for (let i = 1; i <= moves.length; i++) {
    BOOK_PREFIXES.add(moves.slice(0, i).join(' '));
  }
}

export function isBookMove(sanHistory) {
  if (sanHistory.length === 0 || sanHistory.length > 10) return false;
  return BOOK_PREFIXES.has(sanHistory.join(' '));
}

// Static evaluation from White's perspective (in centipawns)
export function evaluateBoard(chess) {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      const val = PIECE_VALUES[sq.type];
      const idx = sq.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
      const pstVal = PST[sq.type][idx];

      if (sq.color === 'w') {
        score += val + pstVal;
        if (sq.type === 'b') whiteBishops++;
      } else {
        score -= val + pstVal;
        if (sq.type === 'b') blackBishops++;
      }
    }
  }

  // Bishop pair bonus
  if (whiteBishops >= 2) score += 30;
  if (blackBishops >= 2) score -= 30;

  return score;
}

// Pure material balance from White's perspective
export function getMaterialBalance(chess) {
  const board = chess.board();
  let mat = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq || sq.type === 'k') continue;
      mat += sq.color === 'w' ? PIECE_VALUES[sq.type] : -PIECE_VALUES[sq.type];
    }
  }
  return mat;
}

function orderMoves(moves) {
  return moves.sort((a, b) => {
    let sa = 0;
    let sb = 0;
    if (a.captured) sa += 10 * PIECE_VALUES[a.captured] - PIECE_VALUES[a.piece];
    if (b.captured) sb += 10 * PIECE_VALUES[b.captured] - PIECE_VALUES[b.piece];
    if (a.promotion) sa += PIECE_VALUES[a.promotion];
    if (b.promotion) sb += PIECE_VALUES[b.promotion];
    if (a.san.includes('+')) sa += 40;
    if (b.san.includes('+')) sb += 40;
    return sb - sa;
  });
}

function quiescence(chess, alpha, beta, maximizing, qDepth, deadline) {
  if (chess.isCheckmate()) {
    return maximizing ? -99999 + (qDepth + 2) * 100 : 99999 - (qDepth + 2) * 100;
  }
  const standPat = evaluateBoard(chess);
  if (qDepth >= 2 || (deadline && performance.now() > deadline)) return standPat;

  if (maximizing) {
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
  } else {
    if (standPat <= alpha) return alpha;
    if (standPat < beta) beta = standPat;
  }

  const allMoves = chess.moves({ verbose: true });
  const tactical = orderMoves(
    allMoves.filter(
      (m) => m.captured || m.promotion || (qDepth === 0 && (m.san.includes('+') || m.san.includes('#')))
    )
  );

  for (const move of tactical) {
    chess.move(move);
    const score = quiescence(chess, alpha, beta, !maximizing, qDepth + 1, deadline);
    chess.undo();

    if (maximizing) {
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    } else {
      if (score <= alpha) return alpha;
      if (score < beta) beta = score;
    }
  }
  return maximizing ? alpha : beta;
}

function alphabeta(chess, depth, alpha, beta, maximizing, ply, deadline) {
  if (chess.isCheckmate()) {
    return maximizing ? -99999 + ply * 100 : 99999 - ply * 100;
  }
  if (chess.isDraw() || chess.isStalemate()) return 0;
  if (depth === 0 || (deadline && performance.now() > deadline)) {
    return quiescence(chess, alpha, beta, maximizing, 0, deadline);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));
  if (maximizing) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = alphabeta(chess, depth - 1, alpha, beta, false, ply + 1, deadline);
      chess.undo();
      if (val > maxEval) maxEval = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = alphabeta(chess, depth - 1, alpha, beta, true, ply + 1, deadline);
      chess.undo();
      if (val < minEval) minEval = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

// Fast root analysis with alpha-beta pruning & time budget (tablet-friendly)
export function analyzePosition(fen, depth = 2, maxTimeMs = 160, mustEvaluateMove = null) {
  const chess = new Chess(fen);
  const turn = chess.turn();
  const maximizing = turn === 'w';
  const moves = orderMoves(chess.moves({ verbose: true }));
  const deadline = performance.now() + maxTimeMs;

  if (moves.length === 0) {
    return {
      bestMove: null,
      bestEvalWhite: evaluateBoard(chess),
      bestEvalForMover: 0,
      secondEvalForMover: null,
      playedEntry: null,
      ranked: [],
    };
  }

  // Evaluate the played move first (exact score) if requested
  let playedEntry = null;
  const sameMove = (a, b) =>
    a && b && a.from === b.from && a.to === b.to && (a.promotion || '') === (b.promotion || '');

  if (mustEvaluateMove) {
    const match = moves.find((m) => sameMove(m, mustEvaluateMove));
    if (match) {
      chess.move(match);
      const evalWhite = alphabeta(chess, Math.max(0, depth - 1), -Infinity, Infinity, !maximizing, 1, deadline + 60);
      chess.undo();
      playedEntry = {
        move: match,
        evalWhite,
        evalForMover: maximizing ? evalWhite : -evalWhite,
      };
    }
  }

  // Track top-2 moves using alpha-beta window around secondBest so losing moves prune instantly
  let best = playedEntry;
  let secondBest = null;
  const ranked = playedEntry ? [playedEntry] : [];

  for (const move of moves) {
    if (playedEntry && sameMove(move, playedEntry.move)) continue;
    if (performance.now() > deadline && best) break;

    chess.move(move);
    // Prune anything clearly worse than secondBest (gives exact scores for top 2!)
    let alpha = -Infinity;
    let beta = Infinity;
    const cutoff = secondBest ? secondBest.evalForMover - 25 : -Infinity;
    if (cutoff > -Infinity) {
      if (maximizing) alpha = cutoff;
      else beta = -cutoff;
    }

    const evalWhite = alphabeta(chess, Math.max(0, depth - 1), alpha, beta, !maximizing, 1, deadline);
    chess.undo();

    const evalForMover = maximizing ? evalWhite : -evalWhite;
    const item = { move, evalWhite, evalForMover };
    ranked.push(item);

    if (!best || evalForMover > best.evalForMover) {
      secondBest = best;
      best = item;
    } else if (!secondBest || evalForMover > secondBest.evalForMover) {
      secondBest = item;
    }
  }

  ranked.sort((a, b) => b.evalForMover - a.evalForMover);
  return {
    bestMove: best ? best.move : ranked[0].move,
    bestEvalWhite: best ? best.evalWhite : ranked[0].evalWhite,
    bestEvalForMover: best ? best.evalForMover : ranked[0].evalForMover,
    secondEvalForMover: secondBest ? secondBest.evalForMover : null,
    playedEntry,
    ranked,
  };
}

// Pick AI move based on difficulty level (1 = beginner, 2 = medium, 3 = strong)
export function getAIMove(fen, level = 2) {
  const depth = level === 1 ? 1 : level === 2 ? 2 : 3;
  const budget = level === 1 ? 80 : level === 2 ? 180 : 280;
  const analysis = analyzePosition(fen, depth, budget);
  if (!analysis.ranked.length) return null;

  if (level === 1) {
    const pool = analysis.ranked.slice(0, Math.min(5, analysis.ranked.length));
    const idx = Math.random() < 0.45 ? 0 : Math.floor(Math.random() * pool.length);
    return pool[idx].move;
  }
  if (level === 2) {
    const pool = analysis.ranked.slice(0, Math.min(2, analysis.ranked.length));
    if (pool.length > 1 && pool[0].evalForMover - pool[1].evalForMover < 80 && Math.random() < 0.35) {
      return pool[1].move;
    }
    return pool[0].move;
  }
  return analysis.bestMove;
}

// Classification definitions (Chess.com style in Russian)
export const CLASSIFICATIONS = {
  brilliant: {
    key: 'brilliant',
    symbol: '!!',
    label: 'Бриллиантовый',
    color: '#1baca6',
    desc: 'Невероятная жертва или блестящий тактический ход!',
  },
  great: {
    key: 'great',
    symbol: '!',
    label: 'Отличный',
    color: '#5c8bb0',
    desc: 'Единственный сильный ход в критической позиции.',
  },
  best: {
    key: 'best',
    symbol: '★',
    label: 'Лучший',
    color: '#96bc4b',
    desc: 'Сильнейший ход по оценке движка.',
  },
  good: {
    key: 'good',
    symbol: '✓',
    label: 'Хороший',
    color: '#81b64c',
    desc: 'Надёжный, нормальный ход без серьёзных потерь.',
  },
  book: {
    key: 'book',
    symbol: '📖',
    label: 'Книжный',
    color: '#a88865',
    desc: 'Классический теоретический ход дебюта.',
  },
  inaccuracy: {
    key: 'inaccuracy',
    symbol: '?!',
    label: 'Неточность',
    color: '#f7c631',
    desc: 'Небольшая потеря преимущества. Был ход посильнее.',
  },
  mistake: {
    key: 'mistake',
    symbol: '?',
    label: 'Ошибка',
    color: '#e58f2a',
    desc: 'Существенное ухудшение позиции.',
  },
  blunder: {
    key: 'blunder',
    symbol: '??',
    label: 'Зевок',
    color: '#ca3431',
    desc: 'Грубая ошибка! Потеря материала или угроза мата.',
  },
};

// Check if the played move is a genuine material sacrifice (leaves a valuable piece capturable at a loss)
function isSacrificeMove(fenBefore, moveObj, playedEvalForMover) {
  const movedPieceVal = PIECE_VALUES[moveObj.piece] || 0;
  if (movedPieceVal < 300 || moveObj.piece === 'k') return false; // only N, B, R, Q sacrifices

  const after = new Chess(fenBefore);
  after.move({ from: moveObj.from, to: moveObj.to, promotion: moveObj.promotion });

  // If it's immediate checkmate, check if it sacrificed a piece by moving onto an attacked square
  const oppMoves = after.moves({ verbose: true });
  const capturesOnDest = oppMoves.filter((m) => m.to === moveObj.to);

  if (capturesOnDest.length === 0) return false;

  // Was the capture itself a trade of equal/greater value? If we captured a Queen with a Rook, that's a win, not a sac
  const capturedVal = moveObj.captured ? PIECE_VALUES[moveObj.captured] : 0;
  if (capturedVal >= movedPieceVal) return false;

  // Opponent can capture our piece with a cheaper piece or for free, yet our eval stays >= -30cp
  const cheapestAttacker = Math.min(...capturesOnDest.map((m) => PIECE_VALUES[m.piece] || 900));
  const netOffer = movedPieceVal - capturedVal;

  // Either opponent captures with a cheaper piece, OR square isn't adequately defended
  if (netOffer >= 200 && (cheapestAttacker < movedPieceVal || capturesOnDest.length >= 1)) {
    // Check if our position after the sacrifice is still strong / winning or equal
    if (playedEvalForMover >= -40) {
      return true;
    }
  }
  return false;
}

/**
 * Classify a move that was just played.
 * @param {string} fenBefore - FEN before the move
 * @param {object} playedMove - chess.js move object { from, to, san, color, piece, captured, promotion }
 * @param {string[]} sanHistory - full SAN history including this move
 */
export function classifyMove(fenBefore, playedMove, sanHistory) {
  // Fast pruned analysis with 140ms budget (smooth on iPad Mini 4)
  const analysis = analyzePosition(fenBefore, 2, 140, playedMove);
  const bestMove = analysis.bestMove;
  const bestEval = analysis.bestEvalForMover ?? 0;
  const secondEval = analysis.secondEvalForMover;
  const entry = analysis.playedEntry;

  const playedEval = entry ? entry.evalForMover : bestEval;
  const evalAfterWhite = entry ? entry.evalWhite : analysis.bestEvalWhite;

  // Clamp mate scores for cpLoss calculation
  const clamp = (v) => Math.max(-1500, Math.min(1500, v));
  const cpLoss = Math.max(0, clamp(bestEval) - clamp(playedEval));

  const isMateMissed = bestEval > 90000 && playedEval < 90000;
  const isMateAllowed = bestEval > -90000 && playedEval < -90000;
  const isPlayedMate = playedEval > 90000;

  let type = 'good';

  if (isBookMove(sanHistory) && cpLoss < 60) {
    type = 'book';
  } else if (isMateAllowed || (isMateMissed && cpLoss > 200)) {
    type = 'blunder';
  } else if (cpLoss >= 230) {
    type = 'blunder';
  } else if (cpLoss >= 115) {
    type = 'mistake';
  } else if (cpLoss >= 55) {
    type = 'inaccuracy';
  } else {
    // Strong move! Check Brilliant -> Great -> Best -> Good
    const isBest =
      bestMove &&
      bestMove.from === playedMove.from &&
      bestMove.to === playedMove.to &&
      (bestMove.promotion || '') === (playedMove.promotion || '');

    const sacrifice = isSacrificeMove(fenBefore, playedMove, playedEval);
    const onlyGoodMove =
      secondEval !== null &&
      clamp(bestEval) - clamp(secondEval) >= 150 &&
      cpLoss <= 25;

    if (sacrifice && cpLoss <= 45 && (playedEval >= -40 || isPlayedMate)) {
      type = 'brilliant';
    } else if (onlyGoodMove && analysis.ranked.length > 1) {
      type = 'great';
    } else if (isBest || cpLoss <= 15) {
      type = 'best';
    } else {
      type = 'good';
    }
  }

  const meta = CLASSIFICATIONS[type];
  const accuracy = Math.max(
    0,
    Math.min(100, Math.round(103.1668 * Math.exp(-0.004354 * cpLoss) - 3.1669))
  );

  return {
    type,
    ...meta,
    cpLoss,
    accuracy,
    evalWhite: evalAfterWhite,
    bestMove: bestMove
      ? { from: bestMove.from, to: bestMove.to, san: bestMove.san }
      : null,
  };
}

export function formatEval(evalWhite) {
  if (Math.abs(evalWhite) > 90000) {
    const sign = evalWhite > 0 ? '+' : '-';
    const plies = Math.max(1, Math.round((99999 - Math.abs(evalWhite)) / 100));
    const movesToMate = Math.max(1, Math.ceil(plies / 2));
    return `${sign}M${movesToMate}`;
  }
  const pawns = evalWhite / 100;
  const sign = pawns > 0 ? '+' : '';
  return `${sign}${pawns.toFixed(1)}`;
}
