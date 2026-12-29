/**
 * The game's helper on Cloudflare, for playing with a code. It does two small things:
 *   /relay  introduces two browsers to each other, speaking just enough of the Nostr protocol for the Trystero library.
 *   /ice    hands out short-lived passes for Cloudflare's TURN relay, for networks that won't connect directly.
 * The TURN key stays here, as a secret. It is never in the page or the repository.
 */
interface Env { SWITCHBOARD: any; ALLOWED: string; TURN_KEY_ID?: string; TURN_KEY_API_TOKEN?: string }
declare const WebSocketPair: new () => Record<0 | 1, any>;

/** How long a pass lasts. A game longer than this needs rejoining. */
const PASS = 12 * 3600;
/** Passes one internet address may ask for in an hour. */
const MOST = 60;

/** Only the game's own page, or a copy running on your own computer. Stops other sites borrowing it, not a determined person. */
function allowed(origin: string, env: Env) {
  return env.ALLOWED.split(',').includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

export default {
  async fetch(q: Request, env: Env): Promise<Response> {
    const origin = q.headers.get('origin') ?? '';
    if (!allowed(origin, env)) return new Response('Not here', { status: 403 });
    return env.SWITCHBOARD.get(env.SWITCHBOARD.idFromName('one')).fetch(q);
  },
};

type Subs = Record<string, string[]>;
export class Switchboard {
  private ctx: any;
  private env: Env;
  private asked = new Map<string, number>();
  private hour = 0;
  constructor(ctx: any, env: Env) { this.ctx = ctx; this.env = env; }

  async fetch(q: Request): Promise<Response> {
    const path = new URL(q.url).pathname;
    if (path === '/ice') return this.ice(q);
    if (path !== '/relay' || q.headers.get('upgrade') !== 'websocket') return new Response('Not here', { status: 404 });
    const pair = new WebSocketPair();
    // Accepted this way, the object can sleep between messages and costs nothing while it does.
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }

  private async ice(q: Request): Promise<Response> {
    const headers = { 'access-control-allow-origin': q.headers.get('origin')!, 'cache-control': 'no-store', vary: 'origin' };
    const none = (status: number) => Response.json({ iceServers: [] }, { status, headers });
    const hour = Math.floor(Date.now() / 3600000), who = q.headers.get('cf-connecting-ip') ?? '';
    if (hour !== this.hour) { this.hour = hour; this.asked.clear(); }
    const n = (this.asked.get(who) ?? 0) + 1;
    this.asked.set(who, n);
    if (n > MOST) return none(429);
    const { TURN_KEY_ID: id, TURN_KEY_API_TOKEN: token } = this.env;
    if (!id || !token) return none(503);
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: PASS }),
    });
    if (!r.ok) { console.error('TURN said', r.status); return none(502); }
    return Response.json(await r.json(), { headers });
  }

  // ---- Introductions. Nothing is kept: a message goes to whoever is listening for its topic right now.
  webSocketMessage(ws: any, data: string | ArrayBuffer) {
    if (typeof data !== 'string' || data.length > 65536) return ws.close(1009, 'Too big');
    let m: any;
    try { m = JSON.parse(data); } catch { return; }
    if (!Array.isArray(m)) return;
    const [kind, a] = m, subs: Subs = ws.deserializeAttachment() ?? {};
    if (kind === 'REQ' && typeof a === 'string') {
      const topics = m.slice(2).flatMap((f: any) => (Array.isArray(f?.['#x']) ? f['#x'] : [])).filter((x: unknown) => typeof x === 'string');
      subs[a] = topics;
      // What's kept with a sleeping socket has to be small. The game asks for a handful of topics.
      if (JSON.stringify(subs).length > 2000) return ws.close(1008, 'Too many topics');
      ws.serializeAttachment(subs);
      ws.send(JSON.stringify(['EOSE', a]));
    } else if (kind === 'CLOSE') {
      delete subs[a];
      ws.serializeAttachment(subs);
    } else if (kind === 'EVENT' && a && Array.isArray(a.tags)) {
      const topics = new Set(a.tags.filter((t: any) => t?.[0] === 'x').map((t: any) => t[1]));
      for (const other of this.ctx.getWebSockets())
        for (const [sub, wants] of Object.entries((other.deserializeAttachment() ?? {}) as Subs))
          if (wants.some(t => topics.has(t))) { try { other.send(JSON.stringify(['EVENT', sub, a])); } catch { /* It has just gone. */ } break; }
      ws.send(JSON.stringify(['OK', a.id, true, '']));
    }
  }
  webSocketClose(ws: any) { try { ws.close(); } catch { /* Already closed. */ } }
}
