/** Worlds kept in this browser, and who this browser is to each server. */
import type { SaveFile } from '../server/room.ts';
import { sha256 } from '../server/sha.ts';

export interface Kept { id: string; name: string; at: number; hz: number; trains: number; sheets: number; money: number; save: SaveFile; /** What friends type to join it. */ code?: string }
let db: Promise<IDBDatabase> | undefined;
const spare = new Map<string, Kept>();
const open = () => (db ??= new Promise((res, rej) => {
  const r = indexedDB.open('paper-trains', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('worlds', { keyPath: 'id' });
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
}));
const ask = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const d = await open();
  return new Promise((res, rej) => { const t = d.transaction('worlds', mode), r = f(t.objectStore('worlds')); t.oncomplete = () => res(r.result); t.onerror = t.onabort = () => rej(t.error ?? r.error); });
};
// A private window may have nowhere to keep things. The game still plays, and worlds last until the page closes.
export async function worlds(): Promise<Kept[]> { let l: Kept[]; try { l = await ask('readonly', s => s.getAll()); } catch { l = [...spare.values()]; } return l.sort((a, b) => b.at - a.at); }
export async function keep(k: Kept) { try { await ask('readwrite', s => s.put(k)); return true; } catch { spare.set(k.id, k); return false; } }
export async function forget(id: string) { spare.delete(id); try { await ask('readwrite', s => s.delete(id)); } catch { /* It was never kept. */ } }

export const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
export function remember(key: string, v?: string): string {
  try { if (v !== undefined) localStorage.setItem(`paper-trains.${key}`, v); return localStorage.getItem(`paper-trains.${key}`) ?? ''; } catch { return v ?? ''; }
}
let secret = remember('key');
/** A different key for every server, made from one secret, so no server learns the key to another. */
export function tokenFor(address: string) { if (!secret) secret = remember('key', newId() + newId()) || newId() + newId(); return sha256(`${secret}|${address}`); }

export function download(name: string, data: unknown) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.download = `${name.replace(/[^\w -]+/g, '').trim() || 'world'}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function pickFile(): Promise<SaveFile> {
  return new Promise((res, rej) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = '.json,application/json';
    i.onchange = async () => { try { const s = JSON.parse(await i.files![0].text()); if (s?.game !== 'paper-trains') throw 0; res(s); } catch { rej(new Error('That isn’t a Paper Trains save')); } };
    i.click();
  });
}
