import React from 'react';
import { motion } from 'motion/react';
import { BrandDeal } from '../../types';
import { DollarSign, MoreHorizontal, Plus } from 'lucide-react';

const mockDeals: BrandDeal[] = [
  { id: 1, influencer_id: 'inf_123', brand_name: 'Gymshark', brand_niche: 'Fitness', deal_value: 5000, signal_commission: 750, stage: 'Negotiating', created_at: '2026-03-10' },
  { id: 2, influencer_id: 'inf_123', brand_name: 'Sephora', brand_niche: 'Beauty', deal_value: 3500, signal_commission: 525, stage: 'In Talks', created_at: '2026-03-12' },
  { id: 3, influencer_id: 'inf_123', brand_name: 'Nike', brand_niche: 'Sportswear', deal_value: 12000, signal_commission: 1800, stage: 'Pitching', created_at: '2026-03-15' },
  { id: 4, influencer_id: 'inf_123', brand_name: 'Glossier', brand_niche: 'Beauty', deal_value: 8000, signal_commission: 1200, stage: 'Closed', created_at: '2026-02-20' },
];

export default function DealsTab() {
  const stages = ['Pitching', 'In Talks', 'Negotiating', 'Closed'];
  
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Brand Deals Pipeline</h2>
          <p className="text-sm text-slate-500">Track and manage active brand partnerships.</p>
        </div>
        <button className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
          <Plus className="w-4 h-4" /> New Deal
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {stages.map(stage => (
          <div key={stage} className="bg-slate-100/50 rounded-2xl p-4 border border-slate-200 min-h-[500px]">
            <div className="flex items-center justify-between mb-4 px-2">
              <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider">{stage}</h3>
              <span className="w-6 h-6 rounded-full bg-white border border-slate-200 flex items-center justify-center text-xs font-bold text-slate-500 shadow-sm">
                {mockDeals.filter(d => d.stage === stage).length}
              </span>
            </div>
            
            <div className="space-y-3">
              {mockDeals.filter(d => d.stage === stage).map(deal => (
                <div key={deal.id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow cursor-pointer group">
                  <div className="flex justify-between items-start mb-2">
                    <h4 className="font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">{deal.brand_name}</h4>
                    <button className="text-slate-400 hover:text-slate-600">
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="text-xs text-slate-500 mb-3">{deal.brand_niche}</div>
                  
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <div className="flex items-center gap-1 text-emerald-600 font-bold text-sm">
                      <DollarSign className="w-3.5 h-3.5" />
                      {deal.deal_value.toLocaleString()}
                    </div>
                    <div className="text-[10px] font-medium text-slate-400 bg-slate-100 px-2 py-1 rounded-md">
                      Sarah J.
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
