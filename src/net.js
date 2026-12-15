import { Peer } from 'peerjs';

// Salas con amigos por WebRTC (PeerJS). El anfitrión reparte los mensajes a todos.
const PREFIX = 'rayones-sala-';
// Para pruebas locales se puede definir window.RAYONES_PEER = {host, port, path}
const opts = () => (typeof window !== 'undefined' && window.RAYONES_PEER) || undefined;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export class Net {
  constructor() {
    this.peer = null; this.conns = new Map(); this.hostConn = null;
    this.host = false; this.id = null; this.code = null;
    this.players = []; // [{id,name,car}]
    this.handlers = {};
  }
  on(t, fn) { this.handlers[t] = fn; }
  emit(t, d) { this.handlers[t] && this.handlers[t](d); }
  get active() { return !!this.peer && !this.peer.destroyed; }

  create(name, car) {
    return new Promise((res, rej) => {
      const code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
      const peer = this.peer = new Peer(PREFIX + code, opts());
      const to = setTimeout(() => rej(new Error('No se pudo conectar al servidor de salas.')), 12000);
      peer.on('open', (id) => {
        clearTimeout(to);
        this.host = true; this.id = id; this.code = code;
        this.players = [{ id, name, car }];
        this.emit('lobby', this.players);
        res(code);
      });
      peer.on('connection', (conn) => {
        conn.on('data', (d) => this.hostReceive(d, conn));
        conn.on('close', () => this.drop(conn.peer));
        conn.on('error', () => this.drop(conn.peer));
      });
      peer.on('error', (e) => { clearTimeout(to); if (e.type === 'unavailable-id') { this.leave(); this.create(name, car).then(res, rej); } else { rej(e); this.emit('error', e); } });
    });
  }

  join(code, name, car) {
    return new Promise((res, rej) => {
      code = code.trim().toUpperCase();
      const peer = this.peer = new Peer(opts());
      const to = setTimeout(() => rej(new Error('No encontré esa sala. Revisa el código.')), 12000);
      peer.on('open', (id) => {
        this.id = id; this.host = false; this.code = code;
        const conn = this.hostConn = peer.connect(PREFIX + code, { reliable: true });
        conn.on('open', () => { clearTimeout(to); conn.send({ t: 'hello', name, car }); res(code); });
        conn.on('data', (d) => this.receive(d));
        conn.on('close', () => this.emit('closed'));
        conn.on('error', () => this.emit('closed'));
      });
      peer.on('error', (e) => { clearTimeout(to); rej(e.type === 'peer-unavailable' ? new Error('No encontré esa sala. Revisa el código.') : e); });
    });
  }

  hostReceive(d, conn) {
    if (d.t === 'hello') {
      if (this.players.length >= 4) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return; }
      this.conns.set(conn.peer, conn);
      this.players.push({ id: conn.peer, name: String(d.name).slice(0, 14), car: d.car });
      this.broadcast({ t: 'lobby', players: this.players });
      this.emit('lobby', this.players);
      return;
    }
    if (d.t === 'car') { const p = this.players.find(x => x.id === conn.peer); if (p) { p.car = d.car; this.broadcast({ t: 'lobby', players: this.players }); this.emit('lobby', this.players); } return; }
    d.from = conn.peer;
    // reenviar a los demás
    for (const [id, c] of this.conns) if (id !== conn.peer && c.open) c.send(d);
    this.receive(d);
  }
  receive(d) {
    if (d.t === 'lobby') { this.players = d.players; this.emit('lobby', this.players); return; }
    if (d.t === 'full') { this.emit('full'); return; }
    this.emit(d.t, d);
  }
  drop(id) {
    this.conns.delete(id);
    this.players = this.players.filter(p => p.id !== id);
    this.broadcast({ t: 'lobby', players: this.players });
    this.emit('lobby', this.players);
    this.broadcast({ t: 'left', from: id });
    this.emit('left', { from: id });
  }
  broadcast(d) { for (const c of this.conns.values()) if (c.open) c.send(d); }
  send(d) {
    d.from = this.id;
    if (this.host) this.broadcast(d);
    else if (this.hostConn && this.hostConn.open) this.hostConn.send(d);
  }
  leave() {
    try { this.peer && this.peer.destroy(); } catch {}
    this.peer = null; this.conns.clear(); this.hostConn = null; this.players = []; this.host = false; this.code = null;
  }
}
