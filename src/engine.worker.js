import { classifyMove, getAIMove } from './engine.js';

self.onmessage = function (e) {
  const msg = e.data;
  if (!msg || !msg.cmd) return;

  if (msg.cmd === 'classify') {
    const result = classifyMove(msg.fenBefore, msg.move, msg.sanHistory);
    self.postMessage({
      cmd: 'classified',
      id: msg.id,
      gen: msg.gen,
      moveIdx: msg.moveIdx,
      move: msg.move,
      result,
    });
  } else if (msg.cmd === 'ai') {
    const aiMove = getAIMove(msg.fen, msg.level);
    self.postMessage({
      cmd: 'aiMove',
      id: msg.id,
      gen: msg.gen,
      sandbox: Boolean(msg.sandbox),
      move: aiMove
        ? { from: aiMove.from, to: aiMove.to, promotion: aiMove.promotion }
        : null,
    });
  }
};
