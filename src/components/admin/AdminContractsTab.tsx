import React, { useState } from 'react';
import { motion } from 'motion/react';
import { FileText, Search, Filter, Download, Plus, MoreVertical, CheckCircle2, Clock, AlertCircle } from 'lucide-react';

export default function AdminContractsTab() {
  const [searchQuery, setSearchQuery] = useState('');

  const contracts = [
    { id: '1', title: 'Gymshark Q3 Campaign', influencer: 'Sarah Jenkins', brand: 'Gymshark', value: '$15,000', status: 'signed', date: 'Oct 12, 2023' },
    { id: '2', title: 'Sephora Holiday Haul', influencer: 'Elena Rodriguez', brand: 'Sephora', value: '$8,500', status: 'pending', date: 'Oct 15, 2023' },
    { id: '3', title: 'Nike Run Club Ambassador', influencer: 'Mike Thompson', brand: 'Nike', value: '$25,000', status: 'review', date: 'Oct 18, 2023' },
    { id: '4', title: 'HelloFresh Sponsored Video', influencer: 'Sarah Jenkins', brand: 'HelloFresh', value: '$5,000', status: 'signed', date: 'Sep 28, 2023' },
    { id: '5', title: 'Sony Audio Launch', influencer: 'David Chen', brand: 'Sony', value: '$12,000', status: 'draft', date: 'Oct 20, 2023' },
  ];

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'signed':
        return <span className="px-2.5 py-1 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full flex items-center gap-1 w-fit"><CheckCircle2 className="w-3 h-3" /> Signed</span>;
      case 'pending':
        return <span className="px-2.5 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded-full flex items-center gap-1 w-fit"><Clock className="w-3 h-3" /> Awaiting Signature</span>;
      case 'review':
        return <span className="px-2.5 py-1 bg-blue-100 text-blue-700 text-xs font-bold rounded-full flex items-center gap-1 w-fit"><AlertCircle className="w-3 h-3" /> In Review</span>;
      case 'draft':
        return <span className="px-2.5 py-1 bg-slate-100 text-slate-700 text-xs font-bold rounded-full flex items-center gap-1 w-fit"><FileText className="w-3 h-3" /> Draft</span>;
      default:
        return null;
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Contracts & Legal</h2>
          <p className="text-sm text-slate-500">Manage brand deals, NDAs, and agency agreements.</p>
        </div>
        <button className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2 shadow-sm">
          <Plus className="w-4 h-4" /> New Contract
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-4 justify-between items-center bg-slate-50/50">
          <div className="relative w-full sm:w-96">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search contracts..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
            />
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <button className="px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition-colors flex items-center gap-2">
              <Filter className="w-4 h-4" /> Filter
            </button>
            <button className="px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition-colors flex items-center gap-2">
              <Download className="w-4 h-4" /> Export
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 font-bold">
                <th className="p-4">Contract Title</th>
                <th className="p-4">Influencer</th>
                <th className="p-4">Brand</th>
                <th className="p-4">Value</th>
                <th className="p-4">Status</th>
                <th className="p-4">Date</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {contracts.map((contract) => (
                <tr key={contract.id} className="hover:bg-slate-50 transition-colors group">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded bg-indigo-50 flex items-center justify-center text-indigo-600">
                        <FileText className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-slate-900">{contract.title}</span>
                    </div>
                  </td>
                  <td className="p-4 text-sm text-slate-600">{contract.influencer}</td>
                  <td className="p-4 text-sm text-slate-600">{contract.brand}</td>
                  <td className="p-4 text-sm font-bold text-slate-900">{contract.value}</td>
                  <td className="p-4">{getStatusBadge(contract.status)}</td>
                  <td className="p-4 text-sm text-slate-500">{contract.date}</td>
                  <td className="p-4 text-right">
                    <button className="p-2 text-slate-400 hover:text-indigo-600 transition-colors rounded-lg hover:bg-indigo-50">
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-sm text-slate-500">
          <span>Showing 1 to 5 of 24 contracts</span>
          <div className="flex gap-1">
            <button className="px-3 py-1 border border-slate-200 rounded hover:bg-white transition-colors disabled:opacity-50" disabled>Prev</button>
            <button className="px-3 py-1 border border-slate-200 rounded bg-white font-bold text-indigo-600">1</button>
            <button className="px-3 py-1 border border-slate-200 rounded hover:bg-white transition-colors">2</button>
            <button className="px-3 py-1 border border-slate-200 rounded hover:bg-white transition-colors">3</button>
            <button className="px-3 py-1 border border-slate-200 rounded hover:bg-white transition-colors">Next</button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
