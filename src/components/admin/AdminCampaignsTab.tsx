import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Search, Filter, Plus, Calendar, Target, Users, TrendingUp, MoreHorizontal } from 'lucide-react';

const mockCampaigns = [
  { id: 'CMP-001', name: 'Summer Glow 2024', brand: 'Lumina Beauty', status: 'Active', budget: '$45,000', influencers: 12, reach: '2.4M', startDate: 'Jun 01, 2024', endDate: 'Aug 31, 2024' },
  { id: 'CMP-002', name: 'Tech Innovators', brand: 'NovaTech', status: 'Planning', budget: '$80,000', influencers: 5, reach: 'Est. 5M', startDate: 'Sep 15, 2024', endDate: 'Nov 15, 2024' },
  { id: 'CMP-003', name: 'Fitness Challenge', brand: 'FitLife', status: 'Completed', budget: '$25,000', influencers: 8, reach: '1.8M', startDate: 'Jan 01, 2024', endDate: 'Jan 31, 2024' },
  { id: 'CMP-004', name: 'Urban Streetwear', brand: 'Urban Threads', status: 'Active', budget: '$30,000', influencers: 15, reach: '3.1M', startDate: 'Mar 01, 2024', endDate: 'May 31, 2024' },
];

export default function AdminCampaignsTab() {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredCampaigns = mockCampaigns.filter(campaign => 
    campaign.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    campaign.brand.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Active': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'Planning': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'Completed': return 'bg-slate-100 text-slate-700 border-slate-200';
      default: return 'bg-slate-100 text-slate-700 border-slate-200';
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
          <h2 className="text-2xl font-bold text-slate-900">Campaigns</h2>
          <p className="text-slate-500">Manage and track active brand campaigns.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search campaigns..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 w-full md:w-64"
            />
          </div>
          <button className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition-colors">
            <Filter className="w-4 h-4" />
          </button>
          <button className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition-colors">
            <Plus className="w-4 h-4" />
            New Campaign
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
              <Target className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">12</div>
          <div className="text-sm text-slate-500 font-medium">Active Campaigns</div>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">$1.2M</div>
          <div className="text-sm text-slate-500 font-medium">Total Budget</div>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">45</div>
          <div className="text-sm text-slate-500 font-medium">Active Influencers</div>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600">
              <Calendar className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">8</div>
          <div className="text-sm text-slate-500 font-medium">Upcoming Launches</div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 bg-slate-50/50">
                <th className="p-4 font-medium">Campaign</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium">Budget</th>
                <th className="p-4 font-medium">Influencers</th>
                <th className="p-4 font-medium">Reach</th>
                <th className="p-4 font-medium">Timeline</th>
                <th className="p-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCampaigns.map((campaign) => (
                <tr key={campaign.id} className="hover:bg-slate-50 transition-colors group">
                  <td className="p-4">
                    <div className="font-medium text-slate-900">{campaign.name}</div>
                    <div className="text-xs text-slate-500">{campaign.brand} • {campaign.id}</div>
                  </td>
                  <td className="p-4">
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(campaign.status)}`}>
                      {campaign.status}
                    </span>
                  </td>
                  <td className="p-4 font-medium text-slate-900">{campaign.budget}</td>
                  <td className="p-4 text-sm text-slate-600">{campaign.influencers}</td>
                  <td className="p-4 text-sm text-slate-600">{campaign.reach}</td>
                  <td className="p-4 text-sm text-slate-600">
                    {campaign.startDate} - {campaign.endDate}
                  </td>
                  <td className="p-4 text-right">
                    <button className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredCampaigns.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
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
