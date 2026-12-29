/**
 * Who talks to whom when a world is shared straight between browsers. Guests talk to the host. A guest who can't reach
 * the host directly goes through a friend who can. Nothing here knows about WebRTC: a wire carries the packets.
 */
export type Packet =
  | { k: 'host' }
  /** "I can reach the host, so you can go through me." */
  | { k: 'near'; host: string }
  | { k: 'msg'; d: string }
  | { k: 'to'; to: string; d: string }
  | { k: 'from'; from: string; d: string }
  /** Someone who was going through me has gone, or the host is putting them out. */
  | { k: 'gone'; peer: string }
  | { k: 'bye' };
export interface Wire { send(to: string, p: Packet): void }

/** The host's side. Each guest is reached directly, or through the friend it wrote by way of. */
export class HostRoutes {
  private peers = new Set<string>();
  private via = new Map<string, string>();
  private wire: Wire;
  private deliver: (guest: string, d: string) => void;
  private gone: (guest: string) => void;
  constructor(wire: Wire, deliver: (guest: string, d: string) => void, gone: (guest: string) => void) { this.wire = wire; this.deliver = deliver; this.gone = gone; }
  join(peer: string) { this.peers.add(peer); this.wire.send(peer, { k: 'host' }); }
  leave(peer: string) {
    this.peers.delete(peer);
    for (const [guest, through] of [...this.via]) if (through === peer) this.drop(guest);
    if (!this.via.has(peer)) this.gone(peer);
  }
  private drop(guest: string) { this.via.delete(guest); this.gone(guest); }
  hear(peer: string, p: Packet) {
    if (p.k === 'msg') { this.via.delete(peer); this.deliver(peer, p.d); }
    else if (p.k === 'from') { this.via.set(p.from, peer); this.deliver(p.from, p.d); }
    else if (p.k === 'gone' && this.via.get(p.peer) === peer) this.drop(p.peer);
  }
  send(guest: string, d: string) {
    const through = this.via.get(guest);
    if (through) this.wire.send(through, { k: 'to', to: guest, d });
    else if (this.peers.has(guest)) this.wire.send(guest, { k: 'msg', d });
  }
  /** Lets everyone know the world is closing. */
  bye() { for (const p of this.peers) this.wire.send(p, { k: 'bye' }); }
}

/** A guest's side, which also passes things along for friends when it can. */
export class GuestRoutes {
  private peers = new Set<string>();
  private friends = new Map<string, string>();
  /** The host, if it's connected straight to us. */
  private direct = '';
  private host = '';
  private through = '';
  private waiting: string[] = [];
  private passing = new Set<string>();
  /** Set once there's been long enough for a direct link to show up. */
  private patient = true;
  private over = false;
  private wire: Wire;
  private deliver: (d: string) => void;
  private lost: (why: 'bye' | 'gone') => void;
  constructor(wire: Wire, deliver: (d: string) => void, lost: (why: 'bye' | 'gone') => void) { this.wire = wire; this.deliver = deliver; this.lost = lost; }
  /** Whether a way to the host has been chosen, and whether it's by way of a friend. */
  get route() { return !this.through ? undefined : this.through === this.host ? 'direct' as const : 'friend' as const; }
  join(peer: string) {
    this.peers.add(peer);
    if (this.direct && peer !== this.direct) this.wire.send(peer, { k: 'near', host: this.direct });
  }
  leave(peer: string) {
    this.peers.delete(peer); this.friends.delete(peer);
    if (this.passing.delete(peer) && this.direct) this.wire.send(this.direct, { k: 'gone', peer });
    if (peer === this.direct) this.direct = '';
    if (peer === this.through) this.end('gone');
  }
  private end(why: 'bye' | 'gone') { if (!this.over) { this.over = true; this.lost(why); } }
  /** Call when a direct link has had its chance. */
  settle() { this.patient = false; this.choose(); }
  private choose() {
    if (this.through || this.over) return;
    if (this.direct) this.through = this.host = this.direct;
    else if (!this.patient && this.friends.size) [this.through, this.host] = [...this.friends][0];
    else return;
    for (const d of this.waiting.splice(0)) this.send(d);
  }
  send(d: string) {
    if (!this.through) { this.waiting.push(d); return; }
    this.wire.send(this.through, this.through === this.host ? { k: 'msg', d } : { k: 'to', to: this.host, d });
  }
  hear(peer: string, p: Packet) {
    if (p.k === 'host') {
      this.direct = peer;
      for (const x of this.peers) if (x !== peer) this.wire.send(x, { k: 'near', host: peer });
      this.choose();
    } else if (p.k === 'near') { this.friends.set(peer, p.host); this.choose(); }
    else if (p.k === 'msg') { if (peer === this.through && peer === this.host) this.deliver(p.d); }
    else if (p.k === 'from') { if (peer === this.through && p.from === this.host) this.deliver(p.d); }
    else if (p.k === 'to') {
      // Only ever between the host and a friend, never friend to friend.
      if (peer === this.direct && this.peers.has(p.to)) this.wire.send(p.to, { k: 'from', from: peer, d: p.d });
      else if (p.to === this.direct && this.direct) { this.passing.add(peer); this.wire.send(p.to, { k: 'from', from: peer, d: p.d }); }
    } else if (p.k === 'bye' && (peer === this.host || peer === this.direct)) this.end('bye');
  }
}
