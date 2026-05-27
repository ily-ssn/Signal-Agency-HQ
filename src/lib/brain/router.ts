import { BRAIN_MODULES, type BrainModule } from './modules';

const SMALL_TALK_PATTERNS = /^(hi|hey|hello|hiya|yo|sup|thanks|thank you|cheers|good morning|good evening|good night|good afternoon|morning|evening|bye|goodbye|see you|later|ok|okay|got it|cool|great|awesome|nice|wow|lol|haha|never mind|nvm|test|is anyone there)\b/i;

export function selectModule(query: string): BrainModule {
  const q = query.toLowerCase().trim();

  // Short social messages → small talk module immediately
  if (q.length < 40 && SMALL_TALK_PATTERNS.test(q)) {
    return BRAIN_MODULES.find(m => m.id === 'SMALL_TALK_AND_GENERAL') ?? BRAIN_MODULES[0];
  }

  let best = BRAIN_MODULES[0];
  let bestScore = 0;
  for (const module of BRAIN_MODULES) {
    // Weight: exact phrase matches score higher
    const score = module.keywords.reduce((acc, kw) => acc + (q.includes(kw) ? (kw.length > 6 ? 2 : 1) : 0), 0);
    if (score > bestScore) { bestScore = score; best = module; }
  }

  // If no module matched confidently, check if it looks like small talk
  if (bestScore === 0 && q.length < 60) {
    return BRAIN_MODULES.find(m => m.id === 'SMALL_TALK_AND_GENERAL') ?? BRAIN_MODULES[0];
  }

  return best;
}

export function detectIntent(query: string): 'question' | 'task' | 'analysis' {
  const q = query.toLowerCase();
  if (q.startsWith('write') || q.startsWith('draft') || q.startsWith('build') || q.startsWith('create') || q.startsWith('generate')) return 'task';
  if (q.startsWith('why') || q.startsWith('what') || q.startsWith('how') || q.startsWith('is') || q.startsWith('should')) return 'question';
  return 'analysis';
}
