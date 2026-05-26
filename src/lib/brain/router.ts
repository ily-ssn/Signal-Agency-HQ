import { BRAIN_MODULES, type BrainModule } from './modules';

export function selectModule(query: string): BrainModule {
  const q = query.toLowerCase();
  let best = BRAIN_MODULES[0];
  let bestScore = 0;
  for (const module of BRAIN_MODULES) {
    const score = module.keywords.filter(kw => q.includes(kw)).length;
    if (score > bestScore) { bestScore = score; best = module; }
  }
  return best;
}

export function detectIntent(query: string): 'question' | 'task' | 'analysis' {
  const q = query.toLowerCase();
  if (q.startsWith('write') || q.startsWith('draft') || q.startsWith('build') || q.startsWith('create') || q.startsWith('generate')) return 'task';
  if (q.startsWith('why') || q.startsWith('what') || q.startsWith('how') || q.startsWith('is') || q.startsWith('should')) return 'question';
  return 'analysis';
}
