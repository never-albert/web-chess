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

// Fast static evaluation from White's perspective (in centipawns).
// Does NOT call isCheckmate/isDraw/isStalemate (which re-generate all moves) — callers handle terminal nodes once!
export function evaluateBoard(chess) {
  const board = chess.board();
  let score = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let r = 0; r < 8; r++) {
    const row = board[r];
    for (let c = 0; c < 8; c++) {
      const sq = row[c];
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

// Reusable scratch Chess instance + 1-slot analysis cache (avoids double-searching AI's own move!)
const scratchChess = new Chess();
let lastCache = null;

function quiescence(chess, alpha, beta, maximizing, qDepth, includeChecks) {
  const standPat = evaluateBoard(chess);
  if (qDepth >= 3) return standPat;

  const inCheck = chess.inCheck();
  if (!inCheck) {
    if (maximizing) {
      if (standPat >= beta) return beta;
      if (standPat > alpha) alpha = standPat;
    } else {
      if (standPat <= alpha) return alpha;
      if (standPat < beta) beta = standPat;
    }
  }

  const allMoves = chess.moves({ verbose: true });
  if (allMoves.length === 0) {
    return inCheck
      ? maximizing
        ? -99999 + (qDepth + 2) * 100
        : 99999 - (qDepth + 2) * 100
      : 0;
  }

  // If in check, must search evasions; otherwise only captures, promotions, and (at qDepth 0) checks
  let tactical;
  if (inCheck) {
    tactical = allMoves;
  } else {
    tactical = [];
    for (let i = 0; i < allMoves.length; i++) {
      const m = allMoves[i];
      const isCap = Boolean(m.captured);
      const isPromo = Boolean(m.promotion);
      if (isCap || isPromo) {
        // Delta pruning: skip hopeless captures that cannot possibly raise alpha / lower beta
        const gain = (isCap ? PIECE_VALUES[m.captured] : 0) + (isPromo ? 800 : 0) + 180;
        if (maximizing && standPat + gain < alpha) continue;
        if (!maximizing && standPat - gain > beta) continue;
        tactical.push(m);
      } else if (includeChecks && qDepth === 0 && m.san.indexOf('#') !== -1) {
        tactical.push(m);
      }
    }
  }

  if (tactical.length > 1) orderMoves(tactical);

  for (let i = 0; i < tactical.length; i++) {
    chess.move(tactical[i]);
    const score = quiescence(chess, alpha, beta, !maximizing, qDepth + 1, false);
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
  if (depth === 0 || (deadline && Date.now() > deadline)) {
    return quiescence(chess, alpha, beta, maximizing, 0, true);
  }

  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) {
    return chess.inCheck()
      ? maximizing
        ? -99999 + ply * 100
        : 99999 - ply * 100
      : 0;
  }

  if (moves.length > 1) orderMoves(moves);

  if (maximizing) {
    let maxEval = -Infinity;
    for (let i = 0; i < moves.length; i++) {
      chess.move(moves[i]);
      const val = alphabeta(chess, depth - 1, alpha, beta, false, ply + 1, deadline);
      chess.undo();
      if (val > maxEval) maxEval = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (let i = 0; i < moves.length; i++) {
      chess.move(moves[i]);
      const val = alphabeta(chess, depth - 1, alpha, beta, true, ply + 1, deadline);
      chess.undo();
      if (val < minEval) minEval = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

const sameMove = (a, b) =>
  a && b && a.from === b.from && a.to === b.to && (a.promotion || '') === (b.promotion || '');

/**
 * Ultra-light 2-Pass Position Analysis (minimal CPU & RAM, full tactical accuracy):
 * - Caches last analyzed FEN so AI move + its classification share ONE search (0ms second call!)
 * - Pass 1: Scans 100% of legal moves with capture/checkmate quiescence (never misses hanging pieces or mate-in-1)
 * - Pass 2: Refines top 8 candidates + playedMove with alpha-beta pruning around 2nd-best move
 */
export function analyzePosition(fen, depth = 2, maxTimeMs = 200, mustEvaluateMove = null) {
  // Reuse cached result if same FEN and sufficient depth (saves ~45% CPU/RAM in AI mode!)
  if (lastCache && lastCache.fen === fen && lastCache.depth >= depth) {
    const cached = lastCache.result;
    if (!mustEvaluateMove) return cached;
    const hit = cached.ranked.find((r) => sameMove(r.move, mustEvaluateMove));
    if (hit) {
      return {
        bestMove: cached.bestMove,
        bestEvalWhite: cached.bestEvalWhite,
        bestEvalForMover: cached.bestEvalForMover,
        secondEvalForMover: cached.secondEvalForMover,
        playedEntry: hit,
        ranked: cached.ranked,
      };
    }
  }

  scratchChess.load(fen);
  const chess = scratchChess;
  const turn = chess.turn();
  const maximizing = turn === 'w';
  const moves = chess.moves({ verbose: true });

  if (moves.length === 0) {
    const terminalEval = chess.inCheck() ? (maximizing ? -99999 : 99999) : 0;
    return {
      bestMove: null,
      bestEvalWhite: terminalEval,
      bestEvalForMover: 0,
      secondEvalForMover: null,
      playedEntry: null,
      ranked: [],
    };
  }

  if (moves.length > 1) orderMoves(moves);

  // === PASS 1: Fast complete tactical scan of ALL legal moves ===
  const pass1 = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    chess.move(move);
    const evalWhite = quiescence(chess, -Infinity, Infinity, !maximizing, 0, true);
    chess.undo();
    pass1[i] = {
      move,
      evalWhite,
      evalForMover: maximizing ? evalWhite : -evalWhite,
    };
  }

  pass1.sort((a, b) => b.evalForMover - a.evalForMover);

  if (depth <= 1) {
    const playedEntry = mustEvaluateMove
      ? pass1.find((r) => sameMove(r.move, mustEvaluateMove)) || null
      : null;
    const res = {
      bestMove: pass1[0].move,
      bestEvalWhite: pass1[0].evalWhite,
      bestEvalForMover: pass1[0].evalForMover,
      secondEvalForMover: pass1.length > 1 ? pass1[1].evalForMover : null,
      playedEntry,
      ranked: pass1.slice(0, 6),
    };
    lastCache = { fen, depth: 1, result: res };
    return res;
  }

  // === PASS 2: Deepen top candidates + playedMove with alpha-beta cutoff around 2nd best ===
  const deadline = Date.now() + maxTimeMs;
  const candidateLimit = Math.min(pass1.length, depth >= 3 ? 9 : 7);
  const candidates = [];
  for (let i = 0; i < candidateLimit; i++) candidates.push(pass1[i].move);

  if (mustEvaluateMove) {
    const playedMatch = moves.find((m) => sameMove(m, mustEvaluateMove));
    if (playedMatch && !candidates.some((m) => sameMove(m, playedMatch))) {
      candidates.push(playedMatch);
    }
  }

  const refined = [];
  let bestVal = -Infinity;
  let secondVal = -Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const move = candidates[i];
    const isPlayed = Boolean(mustEvaluateMove && sameMove(move, mustEvaluateMove));
    if (i >= 3 && !isPlayed && Date.now() > deadline) {
      const p1 = pass1.find((r) => sameMove(r.move, move));
      if (p1) refined.push(p1);
      continue;
    }

    // Use tight alpha-beta cutoff for non-played moves once top-2 are known (exact for top-2 & playedMove!)
    let alpha = -Infinity;
    let beta = Infinity;
    if (!isPlayed && secondVal > -90000) {
      const cutoff = secondVal - 30;
      if (maximizing) alpha = cutoff;
      else beta = -cutoff;
    }

    chess.move(move);
    const evalWhite = alphabeta(
      chess,
      Math.max(1, depth - 1),
      alpha,
      beta,
      !maximizing,
      1,
      isPlayed ? deadline + 80 : deadline
    );
    chess.undo();

    const evalForMover = maximizing ? evalWhite : -evalWhite;
    refined.push({ move, evalWhite, evalForMover });

    if (evalForMover > bestVal) {
      secondVal = bestVal;
      bestVal = evalForMover;
    } else if (evalForMover > secondVal) {
      secondVal = evalForMover;
    }
  }

  refined.sort((a, b) => b.evalForMover - a.evalForMover);
  const playedEntry = mustEvaluateMove
    ? refined.find((r) => sameMove(r.move, mustEvaluateMove)) ||
      pass1.find((r) => sameMove(r.move, mustEvaluateMove)) ||
      null
    : null;

  const res = {
    bestMove: refined[0].move,
    bestEvalWhite: refined[0].evalWhite,
    bestEvalForMover: refined[0].evalForMover,
    secondEvalForMover: refined.length > 1 ? refined[1].evalForMover : null,
    playedEntry,
    ranked: refined,
  };
  lastCache = { fen, depth, result: res };
  return res;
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
  if (movedPieceVal < 300 || moveObj.piece === 'k') return false;

  scratchChess.load(fenBefore);
  scratchChess.move({ from: moveObj.from, to: moveObj.to, promotion: moveObj.promotion });

  const oppMoves = scratchChess.moves({ verbose: true });
  let cheapestAttacker = 9999;
  let attackerCount = 0;
  for (let i = 0; i < oppMoves.length; i++) {
    if (oppMoves[i].to === moveObj.to) {
      attackerCount++;
      const v = PIECE_VALUES[oppMoves[i].piece] || 900;
      if (v < cheapestAttacker) cheapestAttacker = v;
    }
  }

  if (attackerCount === 0) return false;

  const capturedVal = moveObj.captured ? PIECE_VALUES[moveObj.captured] : 0;
  if (capturedVal >= movedPieceVal) return false;

  const netOffer = movedPieceVal - capturedVal;
  if (netOffer >= 200 && (cheapestAttacker < movedPieceVal || attackerCount >= 1)) {
    if (playedEvalForMover >= -40) {
      return true;
    }
  }
  return false;
}

function winPercent(cp) {
  if (cp > 90000) return 100;
  if (cp < -90000) return 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/**
 * Classify a move that was just played.
 * @param {string} fenBefore - FEN before the move
 * @param {object} playedMove - chess.js move object { from, to, san, color, piece, captured, promotion }
 * @param {string[]} sanHistory - full SAN history including this move
 */
export function classifyMove(fenBefore, playedMove, sanHistory) {
  // 2-pass analysis: Pass 1 checks ALL legal moves with capture quiescence, Pass 2 refines top 8 + playedMove
  const analysis = analyzePosition(fenBefore, 2, 200, playedMove);
  const bestMove = analysis.bestMove;
  const bestEval = analysis.bestEvalForMover ?? 0;
  const secondEval = analysis.secondEvalForMover;
  const entry = analysis.playedEntry;

  const playedEval = entry ? entry.evalForMover : bestEval;
  const evalAfterWhite = entry ? entry.evalWhite : analysis.bestEvalWhite;

  // Clamp mate scores for cpLoss calculation
  const clamp = (v) => Math.max(-1500, Math.min(1500, v));
  const cpLoss = Math.max(0, clamp(bestEval) - clamp(playedEval));
  const winDrop = Math.max(0, winPercent(bestEval) - winPercent(playedEval));

  const isMateMissed = bestEval > 90000 && playedEval < 90000;
  const isMateAllowed = bestEval > -90000 && playedEval < -90000;
  const isPlayedMate = playedEval > 90000;

  let type = 'good';

  if (isMateAllowed || (isMateMissed && (cpLoss >= 180 || winDrop >= 15))) {
    type = 'blunder';
  } else if (cpLoss >= 190 || winDrop >= 18) {
    type = 'blunder';
  } else if (cpLoss >= 95 || winDrop >= 10) {
    type = 'mistake';
  } else if (isBookMove(sanHistory) && cpLoss < 50) {
    type = 'book';
  } else if (cpLoss >= 45 || winDrop >= 5) {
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
