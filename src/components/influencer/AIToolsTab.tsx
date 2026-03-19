import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Sparkles, Edit3, MessageSquare, Briefcase, ChevronRight } from 'lucide-react';
import { Influencer } from '../../types';

interface Props {
  user: Influencer;
  runAI: (prompt: string, context?: string) => Promise<string>;
}

export default function AIToolsTab({ user, runAI }: Props) {
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);

  const tools = [
    { id: 'pitch', name: 'Pitch Generator', icon: Briefcase, desc: 'Generate a custom brand pitch email.' },
    { id: 'caption', name: 'Caption Writer', icon: Edit3, desc: 'Write engaging captions for your posts.' },
    { id: 'ideas', name: 'Content Ideas', icon: Sparkles, desc: 'Brainstorm viral content ideas.' },
    { id: 'reply', name: 'Comment Replier', icon: MessageSquare, desc: 'Draft thoughtful replies to fans.' },
  ];

  const handleGenerate = async () => {
    if (!input) return;
    setLoading(true);
    
    let prompt = '';
    if (activeTool === 'pitch') prompt = `Write a professional brand pitch email to ${input}. I am a ${user.niche} influencer with ${user.ig_followers} followers.`;
    if (activeTool === 'caption') prompt = `Write a catchy, engaging social media caption about: ${input}. Include relevant hashtags for a ${user.niche} audience.`;
    if (activeTool === 'ideas') prompt = `Give me 5 viral content ideas related to: ${input}. I am a ${user.niche} creator.`;
    if (activeTool === 'reply') prompt = `Write a warm, authentic reply to this comment from a fan: "${input}".`;

    const result = await runAI(prompt, `Tool: ${activeTool}`);
    setOutput(result);
    setLoading(false);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 relative z-10">
      <div>
        <h2 className="text-2xl font-bold text-white mb-2">Signal AI Tools</h2>
        <p className="text-slate-400">Supercharge your workflow with your personal AI assistant.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {tools.map((tool) => (
          <button 
            key={tool.id}
            onClick={() => { setActiveTool(tool.id); setOutput(''); setInput(''); }}
            className={`p-6 rounded-2xl border text-left transition-all ${activeTool === tool.id ? 'bg-indigo-600/20 border-indigo-500/50' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}
          >
            <tool.icon className={`w-8 h-8 mb-4 ${activeTool === tool.id ? 'text-indigo-400' : 'text-slate-400'}`} />
            <h3 className="text-lg font-bold text-white mb-2">{tool.name}</h3>
            <p className="text-sm text-slate-400">{tool.desc}</p>
          </button>
        ))}
      </div>

      {activeTool && (
        <div className="bg-white/5 border border-white/10 rounded-[2rem] p-8 backdrop-blur-xl">
          <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-indigo-400" />
            {tools.find(t => t.id === activeTool)?.name}
          </h3>
          
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-400 mb-2">
                {activeTool === 'pitch' ? 'Brand Name & Details' : activeTool === 'caption' ? 'What is the post about?' : activeTool === 'ideas' ? 'Topic or Theme' : 'Fan Comment'}
              </label>
              <textarea 
                value={input}
                onChange={e => setInput(e.target.value)}
                className="w-full h-32 bg-black/20 border border-white/10 rounded-xl p-4 text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all"
                placeholder="Type here..."
              />
            </div>
            
            <button 
              onClick={handleGenerate}
              disabled={loading || !input}
              className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {loading ? 'Generating...' : 'Generate with AI'} <ChevronRight className="w-4 h-4" />
            </button>

            {output && (
              <div className="mt-8">
                <label className="block text-sm font-medium text-slate-400 mb-2">Result</label>
                <div className="bg-black/20 border border-white/10 rounded-xl p-6 text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {output}
                </div>
                <button 
                  onClick={() => navigator.clipboard.writeText(output)}
                  className="mt-4 px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-sm font-medium rounded-lg transition-colors"
                >
                  Copy to Clipboard
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
}
