// 25 Interactive Chess Lessons (Lichess / Chess.com style)
// Lessons 1–6: Practice on an almost-empty board collecting golden SVG stars!
// Lessons 7–25: Minimal-piece positions for special rules, defense, checkmates, and tactics.

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function sqToRC(sq) {
  return { r: RANKS.indexOf(sq[1]), c: FILES.indexOf(sq[0]) };
}

function rcToSq(r, c) {
  if (r < 0 || r > 7 || c < 0 || c > 7) return null;
  return FILES[c] + RANKS[r];
}

// Pure legal move generator for a single piece on an almost-empty practice board (zero chess.js king requirements!)
export function getPracticePieceMoves(pieceType, fromSq, obstacles, stars) {
  const { r, c } = sqToRC(fromSq);
  const obsSet = obstacles || [];
  const starSet = stars || [];
  const hasObs = (sq) => obsSet.indexOf(sq) !== -1;
  const hasStar = (sq) => starSet.indexOf(sq) !== -1;
  const out = [];

  const slide = (dirs) => {
    for (let d = 0; d < dirs.length; d++) {
      const dr = dirs[d][0];
      const dc = dirs[d][1];
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
        const sq = rcToSq(nr, nc);
        if (hasObs(sq)) break;
        out.push(sq);
        if (hasStar(sq)) break; // land on star to collect it
        nr += dr;
        nc += dc;
      }
    }
  };

  if (pieceType === 'r') {
    slide([[-1, 0], [1, 0], [0, -1], [0, 1]]);
  } else if (pieceType === 'b') {
    slide([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
  } else if (pieceType === 'q') {
    slide([[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]);
  } else if (pieceType === 'n') {
    const jumps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    for (let i = 0; i < jumps.length; i++) {
      const sq = rcToSq(r + jumps[i][0], c + jumps[i][1]);
      if (sq && !hasObs(sq)) out.push(sq);
    }
  } else if (pieceType === 'k') {
    const steps = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    for (let i = 0; i < steps.length; i++) {
      const sq = rcToSq(r + steps[i][0], c + steps[i][1]);
      if (sq && !hasObs(sq)) out.push(sq);
    }
  } else if (pieceType === 'p') {
    // White pawn: 1 step forward (2 from rank 2) + diagonal capture onto stars!
    const f1 = rcToSq(r - 1, c);
    if (f1 && !hasObs(f1)) {
      out.push(f1);
      if (r === 6 && !hasStar(f1)) {
        const f2 = rcToSq(r - 2, c);
        if (f2 && !hasObs(f2)) out.push(f2);
      }
    }
    const dl = rcToSq(r - 1, c - 1);
    const dr = rcToSq(r - 1, c + 1);
    if (dl && hasStar(dl)) out.push(dl);
    if (dr && hasStar(dr)) out.push(dr);
  }

  return out;
}

export const LESSONS = [
  // === РАЗДЕЛ 1: ПРАКТИКА ФИГУР НА ПУСТОМ ПОЛЕ (1–6, как на Lichess / Chess.com) ===
  {
    id: 1,
    type: 'stars',
    category: 'Фигуры',
    title: 'Ладья',
    desc: 'Ладья ходит по прямой — вверх, вниз, влево и вправо на любое расстояние. Собери все 4 звезды на доске!',
    piece: { type: 'r', color: 'w', square: 'a1' },
    stars: ['a8', 'h8', 'h1', 'd1'],
    obstacles: [],
  },
  {
    id: 2,
    type: 'stars',
    category: 'Фигуры',
    title: 'Слон',
    desc: 'Слон ходит только по диагоналям своего цвета. Проведи слона по диагоналям и собери все 4 звезды!',
    piece: { type: 'b', color: 'w', square: 'c1' },
    stars: ['a3', 'f8', 'h6', 'd2'],
    obstacles: [],
  },
  {
    id: 3,
    type: 'stars',
    category: 'Фигуры',
    title: 'Ферзь',
    desc: 'Ферзь объединяет силу ладьи и слона — ходит по прямым и диагоналям. Собери все 5 звёзд на поле!',
    piece: { type: 'q', color: 'w', square: 'd1' },
    stars: ['d8', 'h4', 'a4', 'e8', 'h1'],
    obstacles: [],
  },
  {
    id: 4,
    type: 'stars',
    category: 'Фигуры',
    title: 'Конь',
    desc: 'Конь ходит буквой «Г» и умеет перепрыгивать через другие фигуры. Перепрыгни препятствия и собери все 4 звезды!',
    piece: { type: 'n', color: 'w', square: 'b1' },
    stars: ['c3', 'e4', 'd6', 'f5'],
    obstacles: [
      { type: 'p', color: 'w', square: 'b2' },
      { type: 'p', color: 'w', square: 'c2' },
      { type: 'p', color: 'w', square: 'd3' },
      { type: 'p', color: 'w', square: 'd4' },
    ],
  },
  {
    id: 5,
    type: 'stars',
    category: 'Фигуры',
    title: 'Пешка',
    desc: 'Пешка ходит вперёд (с начальной клетки можно на 2 клетки), а бьёт по диагонали вперёд. Собери все 4 звезды!',
    piece: { type: 'p', color: 'w', square: 'e2' },
    stars: ['e4', 'd5', 'e6', 'f7'],
    obstacles: [],
  },
  {
    id: 6,
    type: 'stars',
    category: 'Фигуры',
    title: 'Король',
    desc: 'Король ходит на одну клетку в любую сторону. Пройдись королём по полю и собери все 4 звезды!',
    piece: { type: 'k', color: 'w', square: 'e4' },
    stars: ['d5', 'e6', 'f5', 'f4'],
    obstacles: [],
  },

  // === РАЗДЕЛ 2: ОСОБЫЕ ПРАВИЛА (7–10, почти пустая доска) ===
  {
    id: 7,
    category: 'Правила',
    title: 'Короткая рокировка',
    desc: 'Рокировка прячет короля и выводит ладью в игру за один ход. Перемести короля на две клетки вправо (на g1).',
    fen: '4k3/8/8/8/8/8/8/4K2R w K - 0 1',
    steps: [{ accepted: ['e1g1'] }],
  },
  {
    id: 8,
    category: 'Правила',
    title: 'Превращение пешки',
    desc: 'Когда пешка доходит до последней горизонтали, она превращается в любую фигуру. Доведи пешку до e8 и выбери ферзя.',
    fen: '7k/4P3/8/8/8/8/8/4K3 w - - 0 1',
    steps: [{ accepted: ['e7e8q'] }],
  },
  {
    id: 9,
    category: 'Правила',
    title: 'Взятие на проходе',
    desc: 'Чёрная пешка только что прыгнула с d7 на d5 мимо твоей пешки на e5. Возьми её «на проходе» ходом e5 на d6.',
    fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1',
    steps: [{ accepted: ['e5d6'] }],
  },
  {
    id: 10,
    category: 'Правила',
    title: 'Объявление шаха',
    desc: 'Шах — это нападение на вражеского короля. Объяви безопасный шах чёрному королю слоном с клетки b5.',
    fen: '4k3/8/8/8/2B5/8/8/4K3 w - - 0 1',
    steps: [{ accepted: ['c4b5', 'c4f7'] }],
  },

  // === РАЗДЕЛ 3: ЗАЩИТА ОТ ШАХА И МАТА (11–15) ===
  {
    id: 11,
    category: 'Защита',
    title: 'Уйти королём от шаха',
    desc: 'Белому королю объявлен шах от чёрной ладьи. Уведи короля на безопасную клетку (вперёд на 2-ю линию).',
    fen: '4k3/8/8/8/8/8/8/r3K3 w - - 0 1',
    steps: [{ accepted: ['e1d2', 'e1e2', 'e1f2'] }],
  },
  {
    id: 12,
    category: 'Защита',
    title: 'Закрыться от шаха',
    desc: 'Королю шах по вертикали «e», а убежать мешают пешки. Закрой короля слоном на e2.',
    fen: '4r1k1/8/8/8/8/3B4/3P1P2/4K3 w - - 0 1',
    steps: [{ accepted: ['d3e2'] }],
  },
  {
    id: 13,
    category: 'Защита',
    title: 'Съесть атакующую фигуру',
    desc: 'Лучшая защита от шаха — забрать атакующую фигуру. Съешь чёрную ладью на e4 конём.',
    fen: '6k1/8/8/8/4r3/2N5/8/4K3 w - - 0 1',
    steps: [{ accepted: ['c3e4'] }],
  },
  {
    id: 14,
    category: 'Защита',
    title: 'Защита от детского мата',
    desc: 'Белые грозят поставить детский мат ферзём на f7 (Qxf7#). Играя за чёрных, защитись ходом g6, Qe7 или Qf6.',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
    steps: [{ accepted: ['g7g6', 'd8e7', 'd8f6'] }],
  },
  {
    id: 15,
    category: 'Защита',
    title: 'Форточка от мата по 1-й линии',
    desc: 'Чёрная ладья грозит спуститься на d1 и поставить мат в углу. Сделай «форточку» пешкой h2 на h3 (или g3).',
    fen: '3r2k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1',
    steps: [{ accepted: ['h2h3', 'g2g3', 'g1f1'] }],
  },

  // === РАЗДЕЛ 4: КАК СТАВИТЬ МАТ (16–20) ===
  {
    id: 16,
    category: 'Мат',
    title: 'Мат по 8-й горизонтали',
    desc: 'Чёрный король заперт за собственными пешками. Спусти ладью на последнюю горизонталь и поставь мат!',
    fen: '6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1',
    steps: [{ accepted: ['d1d8'] }],
  },
  {
    id: 17,
    category: 'Мат',
    title: 'Мат ферзём вплотную',
    desc: 'Твой король на f6 защищает поле g7. Поставь ферзя на g7 вплотную к чёрному королю — это мат!',
    fen: '6k1/8/5K2/8/8/8/6Q1/8 w - - 0 1',
    steps: [{ accepted: ['g2g7'] }],
  },
  {
    id: 18,
    category: 'Мат',
    title: 'Детский мат',
    desc: 'Слон на c4 защищает поле f7. Забери ферзём пешку f7 и поставь классический детский мат!',
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    steps: [{ accepted: ['h5f7'] }],
  },
  {
    id: 19,
    category: 'Мат',
    title: 'Спёртый мат конём',
    desc: 'Чёрный король на h8 окружён своими же фигурами. Поставь красивый спёртый мат конём на f7!',
    fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
    steps: [{ accepted: ['g5f7'] }],
  },
  {
    id: 20,
    category: 'Мат',
    title: 'Линейный мат двумя ладьями',
    desc: 'Ладья на g7 уже отрезала короля по 7-й линии. Выведи вторую ладью на h8 для линейного мата!',
    fen: '4k3/6R1/8/8/8/8/8/4K2R w - - 0 1',
    steps: [{ accepted: ['h1h8'] }],
  },

  // === РАЗДЕЛ 5: ТАКТИКА (21–25) ===
  {
    id: 21,
    category: 'Тактика',
    title: 'Коневая вилка',
    desc: 'Вилка — нападение одной фигурой сразу на две цели. Прыгни конём на c7, чтобы дать шах королю и напасть на ферзя!',
    fen: '4k3/8/8/1N1q4/8/8/8/4K3 w - - 0 1',
    steps: [{ accepted: ['b5c7'] }],
  },
  {
    id: 22,
    category: 'Тактика',
    title: 'Связка слоном',
    desc: 'Связка не даёт вражеской фигуре уйти, потому что за ней стоит король. Свяжи чёрного ферзя на e6 слоном с поля c4.',
    fen: '6k1/8/4q3/8/8/3B4/8/6K1 w - - 0 1',
    steps: [{ accepted: ['d3c4'] }],
  },
  {
    id: 23,
    category: 'Тактика',
    title: 'Двойной удар ферзём',
    desc: 'Ферзь может одновременно дать шах королю и напасть на ладью на a8. Поставь ферзя на e4!',
    fen: 'r3k3/8/8/8/8/8/4Q3/4K3 w - - 0 1',
    steps: [{ accepted: ['e2e4'] }],
  },
  {
    id: 24,
    category: 'Тактика',
    title: 'Сквозной удар (рентген)',
    desc: 'Объяви шах королю на e7 ладьёй — король отойдёт, и ты бесплатно заберёшь чёрную ладью за ним!',
    fen: '8/4k2r/8/8/8/8/8/R3K3 w - - 0 1',
    steps: [{ accepted: ['a1a7'] }],
  },
  {
    id: 25,
    category: 'Тактика',
    title: 'Бриллиантовая жертва ферзя',
    desc: 'Комбинация в 2 хода! Сначала пожертвуй ферзя на f7 с шахом (Qxf7+) — слон связывает ладью, а затем поставь мат ладьёй на d8!',
    fen: '5rk1/5ppp/8/8/2B5/5Q2/8/3R2K1 w - - 0 1',
    steps: [
      { accepted: ['f3f7'], reply: 'f8f7' },
      { accepted: ['d1d8'] },
    ],
  },
];
