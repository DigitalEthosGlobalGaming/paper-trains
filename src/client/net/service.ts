/** Where browsers find each other, and what they fall back on. None of it is secret. */

/** The helper in /cloudflare. Its address is public. Empty, the game manages without. */
const SERVICE: string = import.meta.env.VITE_SERVICE || 'https://paper-trains.degg.workers.dev';

/** Public Nostr relays that pass messages on, checked in December 2026. Every player needs at least one in common. */
const RELAYS = [
  'wss://bucket.coracle.social', 'wss://nostrelay.circum.space', 'wss://no.str.cr', 'wss://nostr.data.haus',
  'wss://relay.primal.net', 'wss://relay.ditto.pub', 'wss://yabu.me',
];

/** What to tell the connection library. Never fails: without the helper there are public relays and direct links. */
export async function meeting() {
  if (!SERVICE) return { relayConfig: { urls: RELAYS } };
  const relayConfig = { urls: [`${SERVICE.replace(/^http/, 'ws')}/relay`, ...RELAYS] };
  try {
    const r = await fetch(`${SERVICE}/ice`, { signal: AbortSignal.timeout(4000) });
    const { iceServers } = (await r.json()) as { iceServers: RTCIceServer[] };
    // One quick way and one that gets through strict networks. A long list only slows connecting down.
    const relays = iceServers.filter(s => s.username).flatMap(s => {
      const urls = [s.urls].flat().filter(u => /^turn:.*:3478\?transport=udp$|^turns:.*:443\?/.test(u));
      return urls.length ? [{ urls, username: s.username!, credential: s.credential as string }] : [];
    });
    if (relays.length) return { relayConfig, rtcConfig: { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] }, turnConfig: relays };
  } catch (e) { console.warn('No relay pass', e); }
  return { relayConfig };
}
