import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Search, Plus, Filter, Building2, Mail, Phone, ExternalLink, MoreVertical, Star, Clock, CheckCircle2, XCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

const mockBrands = [
  { id: 1, name: 'Nike', industry: 'Sports & Fitness', contact: 'sarah.j@nike.com', status: 'In Talks', lastContact: '2 days ago', priority: 'High', logo: 'N' },
  { id: 2, name: 'Sephora', industry: 'Beauty', contact: 'partners@sephora.com', status: 'Pitched', lastContact: '1 week ago', priority: 'Medium', logo: 'S' },
  { id: 3, name: 'TechGear', industry: 'Technology', contact: 'collabs@techgear.io', status: 'Closed', lastContact: '1 month ago', priority: 'Low', logo: 'T' },
  { id: 4, name: 'FreshEats', industry: 'Food & Beverage', contact: 'hello@fresheats.com', status: 'Lead', lastContact: 'Never', priority: 'Medium', logo: 'F' },
];

export default function InfluencerBrandCRMTab() {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');

  const filteredBrands = mockBrands.filter(brand => {
    const matchesSearch = brand.name.toLowerCase().includes(searchTerm.toLowerCase()) || brand.industry.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === 'All' || brand.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'In Talks': return 'text-blue-400 bg-blue-500/10 border-blue-500/20';
      case 'Pitched': return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
      case 'Closed': return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
      case 'Lead': return 'text-slate-400 bg-slate-500/10 border-slate-500/20';
      default: return 'text-slate-400 bg-slate-500/10 border-slate-500/20';
    }
  };

  const getPriorityIcon = (priority: string) => {
    switch (priority) {
      case 'High': return <Star className="w-4 h-4 text-amber-400 fill-amber-400" />;
      case 'Medium': return <Star className="w-4 h-4 text-slate-400 fill-slate-400" />;
      case 'Low': return <Star className="w-4 h-4 text-slate-600" />;
      default: return null;
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 relative z-10">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white mb-2">Brand CRM</h2>
          <p className="text-slate-400">Manage your brand relationships, outreach, and pipeline.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl transition-colors w-fit">
          <Plus className="w-4 h-4" /> Add Brand
        </button>
      </div>

      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input 
            type="text"
            placeholder="Search brands or industries..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-2 md:pb-0 hide-scrollbar">
          {['All', 'Lead', 'Pitched', 'In Talks', 'Closed'].map(status => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={cn(
                "px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all border",
                filterStatus === status 
                  ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/30" 
                  : "bg-white/5 text-slate-400 border-white/10 hover:bg-white/10 hover:text-white"
              )}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {filteredBrands.map((brand) => (
          <div key={brand.id} className="bg-white/5 border border-white/10 rounded-2xl p-6 hover:bg-white/10 transition-colors group">
            <div className="flex justify-between items-start mb-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 border border-white/10 flex items-center justify-center text-xl font-bold text-white">
                  {brand.logo}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">{brand.name}</h3>
                  <div className="text-xs text-slate-400">{brand.industry}</div>
                </div>
              </div>
              <button className="text-slate-500 hover:text-white transition-colors opacity-0 group-hover:opacity-100">
                <MoreVertical className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center gap-3 text-sm text-slate-300">
                <Mail className="w-4 h-4 text-slate-500" />
                <span className="truncate">{brand.contact}</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-slate-300">
                <Clock className="w-4 h-4 text-slate-500" />
                <span>Last contact: {brand.lastContact}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-white/10">
              <span className={cn("px-2.5 py-1 rounded-md text-xs font-bold border", getStatusColor(brand.status))}>
                {brand.status}
              </span>
              <div className="flex items-center gap-1" title={`Priority: ${brand.priority}`}>
                {getPriorityIcon(brand.priority)}
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredBrands.length === 0 && (
        <div className="text-center py-12 bg-white/5 border border-white/10 rounded-2xl">
          <Building2 className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-white mb-2">No brands found</h3>
          <p className="text-slate-400">Try adjusting your search or filters.</p>
        </div>
      )}
    </motion.div>
  );
}
