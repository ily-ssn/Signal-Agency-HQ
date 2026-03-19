import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Search, Filter, Calendar, Target, TrendingUp, MoreHorizontal, CheckCircle2, Clock } from 'lucide-react';

const mockCampaigns = [
  { id: 'CMP-001', name: 'Summer Glow 2024', brand: 'Lumina Beauty', status: 'Active', payout: '$5,000', deliverables: '2 Reels, 1 Story', deadline: 'Aug 15, 2024', progress: 50 },
  { id: 'CMP-004', name: 'Urban Streetwear', brand: 'Urban Threads', status: 'Active', payout: '$2,800', deliverables: '1 TikTok, 3 Photos', deadline: 'May 20, 2024', progress: 25 },
  { id: 'CMP-003', name: 'Fitness Challenge', brand: 'FitLife', status: 'Completed', payout: '$12,000', deliverables: '4 YouTube Videos', deadline: 'Jan 31, 2024', progress: 100 },
];

export default function InfluencerCampaignsTab() {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredCampaigns = mockCampaigns.filter(campaign => 
    campaign.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    campaign.brand.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Active': return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
      case 'Completed': return 'bg-slate-500/10 text-slate-400 border-slate-500/20';
      default: return 'bg-slate-500/10 text-slate-400 border-slate-500/20';
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">My Campaigns</h2>
          <p className="text-slate-400">Track your active campaigns and deliverables.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search campaigns..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500 w-full md:w-64"
            />
          </div>
          <button className="p-2 bg-white/5 border border-white/10 rounded-xl text-slate-300 hover:bg-white/10 transition-colors">
            <Filter className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white/5 p-6 rounded-2xl border border-white/10 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 flex items-center justify-center text-indigo-400">
              <Target className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-white">2</div>
          <div className="text-sm text-slate-400 font-medium">Active Campaigns</div>
        </div>
        <div className="bg-white/5 p-6 rounded-2xl border border-white/10 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-400">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-white">$7,800</div>
          <div className="text-sm text-slate-400 font-medium">Expected Payout</div>
        </div>
        <div className="bg-white/5 p-6 rounded-2xl border border-white/10 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 flex items-center justify-center text-purple-400">
              <Calendar className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-white">3</div>
          <div className="text-sm text-slate-400 font-medium">Upcoming Deadlines</div>
        </div>
      </div>

      <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden backdrop-blur-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400 bg-white/5">
                <th className="p-4 font-medium">Campaign</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium">Payout</th>
                <th className="p-4 font-medium">Deliverables</th>
                <th className="p-4 font-medium">Deadline</th>
                <th className="p-4 font-medium">Progress</th>
                <th className="p-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredCampaigns.map((campaign) => (
                <tr key={campaign.id} className="hover:bg-white/5 transition-colors group">
                  <td className="p-4">
                    <div className="font-medium text-white">{campaign.name}</div>
                    <div className="text-xs text-slate-400">{campaign.brand}</div>
                  </td>
                  <td className="p-4">
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(campaign.status)}`}>
                      {campaign.status}
                    </span>
                  </td>
                  <td className="p-4 font-medium text-white">{campaign.payout}</td>
                  <td className="p-4 text-sm text-slate-300">{campaign.deliverables}</td>
                  <td className="p-4 text-sm text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> {campaign.deadline}
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-indigo-500 rounded-full" 
                          style={{ width: `${campaign.progress}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium text-slate-300 w-8">{campaign.progress}%</span>
                    </div>
                  </td>
                  <td className="p-4 text-right">
                    <button className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors">
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredCampaigns.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    No campaigns found matching your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}
