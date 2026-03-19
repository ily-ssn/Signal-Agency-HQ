import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Search, Plus, Filter, Building2, Mail, Phone, ExternalLink, MoreVertical, Star, Clock, CheckCircle2, XCircle, Users, Briefcase, DollarSign } from 'lucide-react';
import { cn } from '../../lib/utils';

const mockBrands = [
  { id: 1, name: 'Nike', industry: 'Sports & Fitness', contact: 'sarah.j@nike.com', status: 'Active', activeCampaigns: 3, totalSpend: '$125,000', logo: 'N' },
  { id: 2, name: 'Sephora', industry: 'Beauty', contact: 'partners@sephora.com', status: 'Active', activeCampaigns: 1, totalSpend: '$45,000', logo: 'S' },
  { id: 3, name: 'TechGear', industry: 'Technology', contact: 'collabs@techgear.io', status: 'Inactive', activeCampaigns: 0, totalSpend: '$12,000', logo: 'T' },
  { id: 4, name: 'FreshEats', industry: 'Food & Beverage', contact: 'hello@fresheats.com', status: 'Onboarding', activeCampaigns: 0, totalSpend: '$0', logo: 'F' },
];

export default function AdminBrandPortalTab() {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');

  const filteredBrands = mockBrands.filter(brand => {
    const matchesSearch = brand.name.toLowerCase().includes(searchTerm.toLowerCase()) || brand.industry.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === 'All' || brand.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Active': return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">Active</span>;
      case 'Onboarding': return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-blue-100 text-blue-700 border border-blue-200">Onboarding</span>;
      case 'Inactive': return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">Inactive</span>;
      default: return null;
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Brand Portal</h2>
          <p className="text-slate-500">Manage agency clients, brand relationships, and campaign overviews.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl transition-colors w-fit shadow-sm">
          <Plus className="w-4 h-4" /> Add Brand Client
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
            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all shadow-sm"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-2 md:pb-0 hide-scrollbar">
          {['All', 'Active', 'Onboarding', 'Inactive'].map(status => (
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
        {filteredBrands.map((brand) => (
          <div key={brand.id} className="bg-white border border-slate-200 rounded-2xl p-6 hover:shadow-md transition-shadow group relative">
            <div className="absolute top-4 right-4">
              {getStatusBadge(brand.status)}
            </div>
            
            <div className="flex items-center gap-4 mb-6">
              <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center text-2xl font-bold text-slate-400 border border-slate-200">
                {brand.logo}
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">{brand.name}</h3>
                <div className="text-sm text-slate-500">{brand.industry}</div>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500 flex items-center gap-2"><Mail className="w-4 h-4" /> Contact</span>
                <span className="font-medium text-slate-900 truncate max-w-[150px]">{brand.contact}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500 flex items-center gap-2"><Briefcase className="w-4 h-4" /> Active Campaigns</span>
                <span className="font-medium text-slate-900">{brand.activeCampaigns}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500 flex items-center gap-2"><DollarSign className="w-4 h-4" /> Total Spend</span>
                <span className="font-medium text-emerald-600">{brand.totalSpend}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <button className="px-4 py-2 rounded-lg bg-indigo-50 text-indigo-600 font-bold text-sm hover:bg-indigo-100 transition-colors w-full">
                View Client Dashboard
              </button>
            </div>
          </div>
        ))}
      </div>

      {filteredBrands.length === 0 && (
        <div className="text-center py-12 bg-white border border-slate-200 rounded-2xl">
          <Building2 className="w-12 h-12 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-slate-900 mb-2">No brands found</h3>
          <p className="text-slate-500">Try adjusting your search or filters.</p>
        </div>
      )}
    </motion.div>
  );
}
