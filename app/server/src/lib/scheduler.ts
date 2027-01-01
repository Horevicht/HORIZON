// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
export interface Scheduler {
  every(ms: number, fn: () => void | Promise<void>, opts?: { name?: string }): () => void;
  after(ms: number, fn: () => void | Promise<void>): () => void;
}

export class NodeScheduler implements Scheduler {
  every(ms: number, fn: () => void | Promise<void>, _opts?: { name?: string }): () => void {
    const id = setInterval(() => { void fn(); }, ms);
    return () => clearInterval(id);
  }

  after(ms: number, fn: () => void | Promise<void>): () => void {
    const id = setTimeout(() => { void fn(); }, ms);
    return () => clearTimeout(id);
  }
}
