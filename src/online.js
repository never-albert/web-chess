// Lazy-loaded WebRTC P2P multiplayer via PeerJS (keeps startup tiny & Safari 13+ safe)
const ROOM_PREFIX = 'chesspulse-room-';

let PeerCtorPromise = null;
function loadPeer() {
  if (!PeerCtorPromise) {
    PeerCtorPromise = import('peerjs').then((m) => m.default || m.Peer);
  }
  return PeerCtorPromise;
}

function randomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export class OnlineManager {
  constructor({ onStatus, onMove, onReset, onResign, onConnected, onOmniSpawn, onOmniMove, onCodeAction }) {
    this.peer = null;
    this.conn = null;
    this.roomCode = null;
    this.myColor = 'w';
    this.onStatus = onStatus;
    this.onMove = onMove;
    this.onReset = onReset;
    this.onResign = onResign;
    this.onConnected = onConnected;
    this.onOmniSpawn = onOmniSpawn;
    this.onOmniMove = onOmniMove;
    this.onCodeAction = onCodeAction;
  }

  destroy() {
    if (this.conn) {
      try { this.conn.close(); } catch (e) {}
      this.conn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch (e) {}
      this.peer = null;
    }
    this.roomCode = null;
  }

  isConnected() {
    return Boolean(this.conn && this.conn.open);
  }

  createRoom() {
    this.destroy();
    const code = randomCode();
    this.roomCode = code;
    this.myColor = 'w';
    this.onStatus('connecting', `Создание комнаты ${code}...`);

    loadPeer()
      .then((Peer) => {
        if (this.roomCode !== code) return;
        this.peer = new Peer(ROOM_PREFIX + code);

        this.peer.on('open', () => {
          this.onStatus('waiting', `Ожидание соперника... Код: ${code}`);
        });

        this.peer.on('connection', (conn) => {
          if (this.conn && this.conn.open) {
            conn.close();
            return;
          }
          this.conn = conn;
          this._bindConn(conn);
        });

        this.peer.on('error', (err) => {
          this.onStatus('error', `Ошибка подключения: ${(err && (err.type || err.message)) || 'сбой'}`);
        });
      })
      .catch(() => {
        this.onStatus('error', 'Онлайн-режим не поддерживается в этом браузере.');
      });

    return code;
  }

  joinRoom(rawCode) {
    const code = rawCode.trim().toUpperCase();
    if (!code) return;
    this.destroy();
    this.roomCode = code;
    this.myColor = 'b';
    this.onStatus('connecting', `Подключение к комнате ${code}...`);

    loadPeer()
      .then((Peer) => {
        if (this.roomCode !== code) return;
        this.peer = new Peer();

        this.peer.on('open', () => {
          const conn = this.peer.connect(ROOM_PREFIX + code, { reliable: true });
          this.conn = conn;
          this._bindConn(conn);
        });

        this.peer.on('error', (err) => {
          this.onStatus('error', `Не удалось подключиться (${(err && err.type) || 'проверьте код'})`);
        });
      })
      .catch(() => {
        this.onStatus('error', 'Онлайн-режим не поддерживается в этом браузере.');
      });
  }

  _bindConn(conn) {
    conn.on('open', () => {
      this.onStatus(
        'connected',
        `Соперник подключён! Вы играете за ${this.myColor === 'w' ? 'Белых' : 'Чёрных'}.`
      );
      this.onConnected(this.myColor);
    });

    conn.on('data', (data) => {
      if (!data || typeof data !== 'object') return;
      if (data.type === 'move') this.onMove(data.move);
      if (data.type === 'reset') this.onReset();
      if (data.type === 'resign') this.onResign(data.color);
      if (data.type === 'omniSpawn' && this.onOmniSpawn) this.onOmniSpawn(data.square, data.color);
      if (data.type === 'omniMove' && this.onOmniMove) this.onOmniMove(data.from, data.to);
      if (data.type === 'codeAction' && this.onCodeAction) this.onCodeAction(data.payload);
    });

    conn.on('close', () => {
      this.onStatus('error', 'Соперник отключился.');
    });
  }

  sendMove(move) {
    if (this.isConnected()) {
      this.conn.send({ type: 'move', move });
    }
  }

  sendReset() {
    if (this.isConnected()) {
      this.conn.send({ type: 'reset' });
    }
  }

  sendResign(color) {
    if (this.isConnected()) {
      this.conn.send({ type: 'resign', color });
    }
  }

  sendOmniSpawn(square, color) {
    if (this.isConnected()) {
      this.conn.send({ type: 'omniSpawn', square, color });
    }
  }

  sendOmniMove(from, to) {
    if (this.isConnected()) {
      this.conn.send({ type: 'omniMove', from, to });
    }
  }

  sendCodeAction(payload) {
    if (this.isConnected()) {
      this.conn.send({ type: 'codeAction', payload });
    }
  }
}
