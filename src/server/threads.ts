import { Worker } from 'node:worker_threads';
import { ThreadedPlanner, type Searcher } from './planner.ts';

export function pool(count: number): ThreadedPlanner {
  return new ThreadedPlanner(Array.from({ length: count }, (): Searcher => {
    const w = new Worker(new URL('./search-worker.ts', import.meta.url));
    w.unref();
    return { post: m => w.postMessage(m), listen: f => void w.on('message', f), failed: f => void w.on('error', f).on('exit', f), stop: () => void w.terminate() };
  }));
}
