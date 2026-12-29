/** What the table has made, used, carried and earned, minute by minute. Old minutes are folded into tens and hours, so it stays small. */
export type Bucket = Record<string, number>;
/** One run of equal lengths of time: a column for each thing counted, oldest first. */
export interface Tier { n: number; cols: Record<string, number[]> }
export interface Past { count: number; min: Tier; ten: Tier; hour: Tier; /** Not yet a whole ten minutes, or hour. */ part: Bucket; rest: Bucket }
/** Made by a town's buildings, used by them, delivered by train and earned for it, each followed by a good. And running costs. */
export type Measure = 'made' | 'used' | 'sent' | 'pay';
export const COST = 'cost';
export const key = (m: Measure, good: string) => `${m}:${good}`;
export type SpanId = '10m' | '1h' | '10h' | 'all';
/** How many of each are kept: an hour of minutes, ten hours of tens, and a hundred hours. */
const KEEP = { min: 60, ten: 60, hour: 100 };
const tier = (): Tier => ({ n: 0, cols: {} });
export const newPast = (): Past => ({ count: 0, min: tier(), ten: tier(), hour: tier(), part: {}, rest: {} });
const addTo = (to: Bucket, from: Bucket) => { for (const k in from) to[k] = Math.round(((to[k] ?? 0) + from[k]) * 10) / 10; };

function push(t: Tier, b: Bucket, keep: number) {
  for (const k in b) t.cols[k] ??= Array(t.n).fill(0);
  for (const k in t.cols) t.cols[k].push(b[k] ?? 0);
  t.n++;
  if (t.n <= keep) return;
  t.n--;
  for (const k in t.cols) { t.cols[k].shift(); if (!t.cols[k].some(v => v)) delete t.cols[k]; }
}
/** Takes in a minute that has just ended. The server and every player's game do the same, so they stay alike. */
export function remember(p: Past, minute: Bucket) {
  p.count++;
  push(p.min, minute, KEEP.min);
  addTo(p.part, minute);
  addTo(p.rest, minute);
  if (p.count % 10 === 0) { push(p.ten, p.part, KEEP.ten); p.part = {}; }
  if (p.count % 60 === 0) { push(p.hour, p.rest, KEEP.hour); p.rest = {}; }
}
export interface Series { /** How many minutes each point covers. */ each: number[]; cols: Record<string, number[]> }
/** The stretch of time asked for, as points from oldest to newest. A ten minutes or hour still going is the last point. */
export function series(p: Past, span: SpanId): Series {
  const all = span === 'all';
  const step = span === '10m' || span === '1h' || (all && p.count <= KEEP.min) ? 1 : span === '10h' || (all && p.count <= KEEP.ten * 10) ? 10 : 60;
  const t = step === 1 ? p.min : step === 10 ? p.ten : p.hour, over = step === 1 ? 0 : p.count % step, left = step === 10 ? p.part : p.rest;
  const most = span === '10m' ? 10 : span === '1h' || span === '10h' ? 60 : Infinity, from = Math.max(0, t.n + (over ? 1 : 0) - most);
  const each = [...Array(t.n).fill(step), ...(over ? [over] : [])].slice(from), cols: Series['cols'] = {};
  for (const k of new Set([...Object.keys(t.cols), ...(over ? Object.keys(left) : [])])) cols[k] = [...(t.cols[k] ?? Array(t.n).fill(0)), ...(over ? [left[k] ?? 0] : [])].slice(from);
  return { each, cols };
}
