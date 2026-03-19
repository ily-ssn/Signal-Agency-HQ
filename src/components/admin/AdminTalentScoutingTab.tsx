import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Search, Filter, Users, Star, TrendingUp, MapPin, Instagram, Youtube, Video, CheckCircle2, XCircle, MoreHorizontal } from 'lucide-react';
import { cn } from '../../lib/utils';

const mockTalent = [
  { id: 1, name: 'Elena Rodriguez', handle: '@elenastyle', niche: 'Fashion & Lifestyle', followers: '850K', engagement: '4.8%', location: 'Los Angeles, CA', platform: 'Instagram', status: 'Contacted', matchScore: 92 },
  { id: 2, name: 'Marcus Chen', handle: '@marcus_tech', niche: 'Tech Reviews', followers: '1.2M', engagement: '6.2%', location: 'San Francisco, CA', platform: 'YouTube', status: 'New', matchScore: 88 },
  { id: 3, name: 'Sarah Jenkins', handle: '@sarahj_fitness', niche: 'Fitness', followers: '420K', engagement: '5.5%', location: 'Miami, FL', platform: 'TikTok', status: 'In Talks', matchScore: 75 },
  { id: 4, name: 'David Kim', handle: '@dkim_eats', niche: 'Foodie', followers: '210K', engagement: '8.1%', location: 'New York, NY', platform: 'Instagram', status: 'Rejected', matchScore: 45 },
];

export default function AdminTalentScoutingTab() {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');

  const filteredTalent = mockTalent.filter(talent => {
    const matchesSearch = talent.name.toLowerCase().includes(searchTerm.toLowerCase()) || talent.niche.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === 'All' || talent.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const getPlatformIcon = (platform: string) => {
    switch (platform) {
      case 'Instagram': return <Instagram className="w-4 h-4 text-pink-500" />;
      case 'YouTube': return <Youtube className="w-4 h-4 text-red-500" />;
      case 'TikTok': return <Video className="w-4 h-4 text-indigo-500" />;
      default: return <Users className="w-4 h-4 text-slate-500" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'New': return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">New</span>;
      case 'Contacted': return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-blue-100 text-blue-700 border border-blue-200">Contacted</span>;
      case 'In Talks': return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-amber-100 text-amber-700 border border-amber-200">In Talks</span>;
      case 'Rejected': return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">Rejected</span>;
      default: return null;
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Talent Scouting</h2>
          <p className="text-slate-500">Discover and manage potential new influencers for the roster.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl transition-colors w-fit shadow-sm">
          <Search className="w-4 h-4" /> Find Talent
        </button>
      </div>

      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input 
            type="text"
            placeholder="Search by name, niche, or handle..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all shadow-sm"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-2 md:pb-0 hide-scrollbar">
          {['All', 'New', 'Contacted', 'In Talks', 'Rejected'].map(status => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={cn(
                "px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all border",
                filterStatus === status 
                  ? "bg-indigo-50 text-indigo-700 border-indigo-200" 
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {filteredTalent.map((talent) => (
          <div key={talent.id} className="bg-white border border-slate-200 rounded-2xl p-6 hover:shadow-md transition-shadow group relative">
            <div className="absolute top-4 right-4">
              {getStatusBadge(talent.status)}
            </div>
            
            <div className="flex items-center gap-4 mb-6">
              <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center text-2xl font-bold text-slate-400 border border-slate-200">
                {talent.name.charAt(0)}
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">{talent.name}</h3>
                <div className="text-sm text-slate-500">{talent.handle}</div>
                <div className="flex items-center gap-1 mt-1">
                  {getPlatformIcon(talent.platform)}
                  <span className="text-xs font-medium text-slate-600">{talent.platform}</span>
                </div>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500 flex items-center gap-2"><Star className="w-4 h-4" /> Niche</span>
                <span className="font-medium text-slate-900">{talent.niche}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500 flex items-center gap-2"><Users className="w-4 h-4" /> Followers</span>
                <span className="font-medium text-slate-900">{talent.followers}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500 flex items-center gap-2"><TrendingUp className="w-4 h-4" /> Engagement</span>
                <span className="font-medium text-emerald-600">{talent.engagement}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500 flex items-center gap-2"><MapPin className="w-4 h-4" /> Location</span>
                <span className="font-medium text-slate-900">{talent.location}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <div className="flex flex-col">
                <span className="text-xs text-slate-500 uppercase tracking-wider font-bold">Match Score</span>
                <span className={cn(
                  "text-lg font-black",
                  talent.matchScore >= 90 ? "text-emerald-600" :
                  talent.matchScore >= 70 ? "text-amber-500" : "text-slate-600"
                )}>
                  {talent.matchScore}%
                </span>
              </div>
              <div className="flex gap-2">
                <button className="p-2 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors">
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                <button className="px-4 py-2 rounded-lg bg-indigo-50 text-indigo-600 font-bold text-sm hover:bg-indigo-100 transition-colors">
                  View Profile
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredTalent.length === 0 && (
        <div className="text-center py-12 bg-white border border-slate-200 rounded-2xl">
          <Search className="w-12 h-12 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-slate-900 mb-2">No talent found</h3>
          <p className="text-slate-500">Try adjusting your search or filters.</p>
        </div>
      )}
    </motion.div>
  );
}
