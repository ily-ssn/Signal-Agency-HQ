import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Search, Filter, Download, FileText, CheckCircle, Clock, AlertCircle } from 'lucide-react';

const mockContracts = [
  { id: 'CTR-001', brand: 'NovaTech', title: 'Spring Campaign 2024', value: '$5,000', status: 'Active', date: 'Mar 15, 2024', type: 'Sponsorship' },
  { id: 'CTR-002', brand: 'Lumina Beauty', title: 'Product Launch Video', value: '$3,500', status: 'Pending Signature', date: 'Mar 20, 2024', type: 'Content Creation' },
  { id: 'CTR-003', brand: 'FitLife', title: '6-Month Ambassador', value: '$12,000', status: 'Completed', date: 'Jan 10, 2024', type: 'Ambassador' },
  { id: 'CTR-004', brand: 'Urban Threads', title: 'Instagram Reel Series', value: '$2,800', status: 'Under Review', date: 'Mar 22, 2024', type: 'Sponsorship' },
];

export default function InfluencerContractsTab() {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredContracts = mockContracts.filter(contract => 
    contract.brand.toLowerCase().includes(searchTerm.toLowerCase()) ||
    contract.title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Active': return <CheckCircle className="w-4 h-4 text-emerald-500" />;
      case 'Pending Signature': return <Clock className="w-4 h-4 text-amber-500" />;
      case 'Under Review': return <AlertCircle className="w-4 h-4 text-blue-500" />;
      case 'Completed': return <CheckCircle className="w-4 h-4 text-slate-500" />;
      default: return <FileText className="w-4 h-4 text-slate-400" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Active': return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
      case 'Pending Signature': return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
      case 'Under Review': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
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
          <h2 className="text-2xl font-bold text-white">My Contracts</h2>
          <p className="text-slate-400">Manage and review your brand agreements.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search contracts..." 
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

      <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden backdrop-blur-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400 bg-white/5">
                <th className="p-4 font-medium">Contract Info</th>
                <th className="p-4 font-medium">Type</th>
                <th className="p-4 font-medium">Value</th>
                <th className="p-4 font-medium">Date</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredContracts.map((contract) => (
                <tr key={contract.id} className="hover:bg-white/5 transition-colors group">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-indigo-500/20 flex items-center justify-center text-indigo-400">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-medium text-white">{contract.title}</div>
                        <div className="text-xs text-slate-400">{contract.brand} • {contract.id}</div>
                      </div>
                    </div>
                  </td>
                  <td className="p-4 text-sm text-slate-300">{contract.type}</td>
                  <td className="p-4 font-medium text-white">{contract.value}</td>
                  <td className="p-4 text-sm text-slate-400">{contract.date}</td>
                  <td className="p-4">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(contract.status)}`}>
                      {getStatusIcon(contract.status)}
                      {contract.status}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <button className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors opacity-0 group-hover:opacity-100">
                      <Download className="w-4 h-4" />
                    </button>
                    <button className="ml-2 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-sm font-medium rounded-lg transition-colors">
                      View
                    </button>
                  </td>
                </tr>
              ))}
              {filteredContracts.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    No contracts found matching your search.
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
