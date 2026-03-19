import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Sparkles, Edit3, MessageSquare, Briefcase, ChevronRight, Search } from 'lucide-react';

interface Props {
  runAI: (prompt: string, context?: string) => Promise<string>;
}

export default function AdminAIToolsTab({ runAI }: Props) {
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);

  const tools = [
    { id: 'pitch', name: 'Pitch Generator', icon: Briefcase, desc: 'Generate a custom brand pitch email for an influencer.' },
    { id: 'brief', name: 'Trending Brief', icon: Edit3, desc: 'Generate a weekly trending brief for your roster.' },
    { id: 'match', name: 'Brand Matcher', icon: Search, desc: 'Find the best brand matches for an influencer.' },
    { id: 'contract', name: 'Contract Summary', icon: MessageSquare, desc: 'Summarize key points from a brand contract.' },
  ];

  const handleGenerate = async () => {
    if (!input) return;
    setLoading(true);
    
    let prompt = '';
    if (activeTool === 'pitch') prompt = `Write a professional brand pitch email to ${input}. I am a talent manager at Signal Agency.`;
    if (activeTool === 'brief') prompt = `Write a weekly trending brief for influencers in the ${input} niche. Include top trends, sounds, and posting advice.`;
    if (activeTool === 'match') prompt = `Suggest 5 brand partnership opportunities for an influencer with these details: ${input}. Explain why they are a good match.`;
    if (activeTool === 'contract') prompt = `Summarize the key deliverables, payment terms, and exclusivity clauses from this contract text: "${input}".`;

    const result = await runAI(prompt, `Admin Tool: ${activeTool}`);
    setOutput(result);
    setLoading(false);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Signal AI Tools</h2>
          <p className="text-sm text-slate-500">Supercharge your agency workflow with AI.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {tools.map((tool) => (
          <button 
            key={tool.id}
            onClick={() => { setActiveTool(tool.id); setOutput(''); setInput(''); }}
            className={`p-6 rounded-2xl border text-left transition-all ${activeTool === tool.id ? 'bg-indigo-50 border-indigo-200 shadow-sm' : 'bg-white border-slate-200 hover:bg-slate-50'}`}
          >
            <tool.icon className={`w-8 h-8 mb-4 ${activeTool === tool.id ? 'text-indigo-600' : 'text-slate-400'}`} />
            <h3 className="text-base font-bold text-slate-900 mb-2">{tool.name}</h3>
            <p className="text-xs text-slate-500 leading-relaxed">{tool.desc}</p>
          </button>
        ))}
      </div>

      {activeTool && (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm mt-8">
          <h3 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            {tools.find(t => t.id === activeTool)?.name}
          </h3>
          
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                {activeTool === 'pitch' ? 'Brand Name & Influencer Details' : activeTool === 'brief' ? 'Niche or Category' : activeTool === 'match' ? 'Influencer Details (Niche, Follower Count)' : 'Contract Text'}
              </label>
              <textarea 
                value={input}
                onChange={e => setInput(e.target.value)}
                className="w-full h-32 bg-slate-50 border border-slate-200 rounded-xl p-4 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                placeholder="Type here..."
              />
            </div>
            
            <button 
              onClick={handleGenerate}
              disabled={loading || !input}
              className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {loading ? 'Generating...' : 'Generate with AI'} <ChevronRight className="w-4 h-4" />
            </button>

            {output && (
              <div className="mt-8 pt-8 border-t border-slate-100">
                <label className="block text-sm font-medium text-slate-700 mb-3">Result</label>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-slate-700 whitespace-pre-wrap leading-relaxed text-sm">
                  {output}
                </div>
                <button 
                  onClick={() => navigator.clipboard.writeText(output)}
                  className="mt-4 px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition-colors shadow-sm"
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
