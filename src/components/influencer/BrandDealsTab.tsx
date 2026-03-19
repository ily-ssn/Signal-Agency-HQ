import React from 'react';
import { motion } from 'motion/react';
import { Briefcase, CheckCircle2, Clock, DollarSign, FileText } from 'lucide-react';
import { Influencer, BrandDeal } from '../../types';

interface Props {
  user: Influencer;
}

const mockDeals: BrandDeal[] = [
  { id: 1, influencer_id: 'inf_123', brand_name: 'Gymshark', brand_niche: 'Fitness', deal_value: 5000, signal_commission: 750, stage: 'Negotiating', created_at: '2026-03-10' },
  { id: 2, influencer_id: 'inf_123', brand_name: 'Sephora', brand_niche: 'Beauty', deal_value: 3500, signal_commission: 525, stage: 'In Talks', created_at: '2026-03-12' },
  { id: 3, influencer_id: 'inf_123', brand_name: 'Nike', brand_niche: 'Sportswear', deal_value: 12000, signal_commission: 1800, stage: 'Pitching', created_at: '2026-03-15' },
  { id: 4, influencer_id: 'inf_123', brand_name: 'Glossier', brand_niche: 'Beauty', deal_value: 8000, signal_commission: 1200, stage: 'Closed', created_at: '2026-02-20' },
];

export default function BrandDealsTab({ user }: Props) {
  const stages = ['Pitching', 'In Talks', 'Negotiating', 'Closed'];
  const stageColors = {
    'Pitching': 'text-indigo-400 bg-indigo-400/10 border-indigo-400/20',
    'In Talks': 'text-amber-400 bg-amber-400/10 border-amber-400/20',
    'Negotiating': 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20',
    'Closed': 'text-slate-400 bg-slate-400/10 border-slate-400/20'
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 relative z-10">
      <div className="flex justify-between items-end mb-8">
        <div>
          <h2 className="text-2xl font-bold text-white mb-2">Brand Deals Pipeline</h2>
          <p className="text-slate-400">Track your active pitches and closed partnerships.</p>
        </div>
        <div className="flex gap-4">
          <div className="bg-white/5 border border-white/10 rounded-xl px-6 py-3 backdrop-blur-xl">
            <div className="text-xs text-slate-400 uppercase tracking-widest mb-1">Total Pipeline Value</div>
            <div className="text-2xl font-bold text-emerald-400">$20,500</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {stages.map(stage => (
          <div key={stage} className="bg-white/5 border border-white/10 rounded-[2rem] p-6 backdrop-blur-xl min-h-[400px]">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">{stage}</h3>
              <span className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center text-xs font-bold text-slate-300">
                {mockDeals.filter(d => d.stage === stage).length}
              </span>
            </div>
            
            <div className="space-y-4">
              {mockDeals.filter(d => d.stage === stage).map(deal => (
                <div key={deal.id} className="bg-black/20 border border-white/5 rounded-2xl p-5 hover:bg-black/40 transition-colors cursor-pointer group">
                  <div className="flex justify-between items-start mb-3">
                    <h4 className="font-bold text-white group-hover:text-indigo-400 transition-colors">{deal.brand_name}</h4>
                    <span className={`text-[10px] font-bold px-2 py-1 rounded-md border ${stageColors[deal.stage as keyof typeof stageColors]}`}>
                      {deal.stage}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mb-4">{deal.brand_niche}</div>
                  <div className="flex items-center justify-between pt-4 border-t border-white/5">
                    <div className="flex items-center gap-1 text-emerald-400 font-bold text-sm">
                      <DollarSign className="w-4 h-4" />
                      {deal.deal_value.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-slate-500 uppercase tracking-wider">
                      {new Date(deal.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </div>
                  </div>
                </div>
              ))}
              {mockDeals.filter(d => d.stage === stage).length === 0 && (
                <div className="text-center py-8 text-slate-500 text-sm border-2 border-dashed border-white/5 rounded-2xl">
                  No deals here
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
