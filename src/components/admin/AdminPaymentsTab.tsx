import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Search, Filter, Download, DollarSign, ArrowUpRight, ArrowDownRight, Clock, CheckCircle2, TrendingUp } from 'lucide-react';

const mockTransactions = [
  { id: 'TRX-001', influencer: 'Sarah Jenkins', brand: 'Lumina Beauty', amount: '$2,500', status: 'Paid', date: 'Mar 15, 2024', type: 'Payout' },
  { id: 'TRX-002', influencer: 'Marcus Chen', brand: 'NovaTech', amount: '$4,000', status: 'Processing', date: 'Mar 20, 2024', type: 'Payout' },
  { id: 'TRX-003', influencer: 'Elena Rodriguez', brand: 'FitLife', amount: '$2,000', status: 'Paid', date: 'Feb 10, 2024', type: 'Payout' },
  { id: 'TRX-004', influencer: 'David Kim', brand: 'Urban Threads', amount: '$1,500', status: 'Failed', date: 'Mar 18, 2024', type: 'Payout' },
];

export default function AdminPaymentsTab() {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredTransactions = mockTransactions.filter(trx => 
    trx.influencer.toLowerCase().includes(searchTerm.toLowerCase()) ||
    trx.brand.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Paid': return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
      case 'Processing': return <Clock className="w-4 h-4 text-amber-600" />;
      case 'Failed': return <ArrowDownRight className="w-4 h-4 text-rose-600" />;
      default: return <Clock className="w-4 h-4 text-slate-400" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Paid': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'Processing': return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'Failed': return 'bg-rose-100 text-rose-700 border-rose-200';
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
          <h2 className="text-2xl font-bold text-slate-900">Payments & Invoicing</h2>
          <p className="text-slate-500">Manage influencer payouts, brand invoices, and agency revenue.</p>
        </div>
        <div className="flex items-center gap-3">
          <button className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors shadow-sm">
            <Download className="w-4 h-4" />
            Export Report
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <DollarSign className="w-24 h-24 text-emerald-600" />
          </div>
          <div className="relative z-10">
            <div className="text-sm text-slate-500 font-medium mb-2">Total Revenue (YTD)</div>
            <div className="text-3xl font-bold text-slate-900 mb-4">$1.2M</div>
            <div className="flex items-center gap-1 text-xs text-emerald-600 font-medium">
              <ArrowUpRight className="w-3 h-3" />
              <span>+24% from last year</span>
            </div>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm text-slate-500 font-medium">Pending Payouts</div>
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mb-1">$45,000</div>
          <div className="text-xs text-slate-500">Across 12 influencers</div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm text-slate-500 font-medium">Outstanding Invoices</div>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 mb-1">$82,500</div>
          <div className="text-xs text-slate-500">From 5 brands</div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/50">
          <h3 className="text-lg font-bold text-slate-900">Recent Transactions</h3>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Search transactions..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 w-full md:w-64"
              />
            </div>
            <button className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition-colors">
              <Filter className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 bg-slate-50/50">
                <th className="p-4 font-medium">Transaction</th>
                <th className="p-4 font-medium">Type</th>
                <th className="p-4 font-medium">Date</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTransactions.map((trx) => (
                <tr key={trx.id} className="hover:bg-slate-50 transition-colors">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600">
                        <DollarSign className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-medium text-slate-900">{trx.influencer}</div>
                        <div className="text-xs text-slate-500">{trx.brand} • {trx.id}</div>
                      </div>
                    </div>
                  </td>
                  <td className="p-4 text-sm text-slate-600">{trx.type}</td>
                  <td className="p-4 text-sm text-slate-600">{trx.date}</td>
                  <td className="p-4">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(trx.status)}`}>
                      {getStatusIcon(trx.status)}
                      {trx.status}
                    </span>
                  </td>
                  <td className="p-4 text-right font-bold text-slate-900">
                    {trx.amount}
                  </td>
                </tr>
              ))}
              {filteredTransactions.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    No transactions found matching your search.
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
