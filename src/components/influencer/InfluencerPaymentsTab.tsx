import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Search, Filter, Download, DollarSign, ArrowUpRight, ArrowDownRight, Clock, CheckCircle2, TrendingUp } from 'lucide-react';

const mockTransactions = [
  { id: 'TRX-001', brand: 'Lumina Beauty', campaign: 'Summer Glow 2024', amount: '+$2,500', status: 'Completed', date: 'Mar 15, 2024', type: 'Deposit' },
  { id: 'TRX-002', brand: 'NovaTech', campaign: 'Tech Innovators', amount: '+$4,000', status: 'Pending', date: 'Mar 20, 2024', type: 'Final Payment' },
  { id: 'TRX-003', brand: 'FitLife', campaign: '6-Month Ambassador', amount: '+$2,000', status: 'Completed', date: 'Feb 10, 2024', type: 'Monthly Retainer' },
  { id: 'TRX-004', brand: 'Signal Agency', campaign: 'Platform Fee', amount: '-$250', status: 'Completed', date: 'Mar 15, 2024', type: 'Fee' },
];

export default function InfluencerPaymentsTab() {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredTransactions = mockTransactions.filter(trx => 
    trx.brand.toLowerCase().includes(searchTerm.toLowerCase()) ||
    trx.campaign.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Completed': return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
      case 'Pending': return <Clock className="w-4 h-4 text-amber-500" />;
      default: return <Clock className="w-4 h-4 text-slate-400" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Completed': return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
      case 'Pending': return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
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
          <h2 className="text-2xl font-bold text-white">Payments & Earnings</h2>
          <p className="text-slate-400">Track your income, upcoming payouts, and transaction history.</p>
        </div>
        <div className="flex items-center gap-3">
          <button className="flex items-center gap-2 px-4 py-2 bg-white/5 border border-white/10 rounded-xl text-sm font-medium text-white hover:bg-white/10 transition-colors">
            <Download className="w-4 h-4" />
            Export Statement
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white/5 p-6 rounded-2xl border border-white/10 backdrop-blur-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <DollarSign className="w-24 h-24 text-emerald-500" />
          </div>
          <div className="relative z-10">
            <div className="text-sm text-slate-400 font-medium mb-2">Available Balance</div>
            <div className="text-3xl font-bold text-white mb-4">$12,450.00</div>
            <button className="w-full py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-sm font-bold transition-colors">
              Withdraw Funds
            </button>
          </div>
        </div>
        
        <div className="bg-white/5 p-6 rounded-2xl border border-white/10 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm text-slate-400 font-medium">Pending Payouts</div>
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center text-amber-400">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-white mb-1">$4,000.00</div>
          <div className="text-xs text-slate-500">Expected by Mar 25, 2024</div>
        </div>

        <div className="bg-white/5 p-6 rounded-2xl border border-white/10 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm text-slate-400 font-medium">Total Earned (YTD)</div>
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 flex items-center justify-center text-indigo-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-white mb-1">$45,200.00</div>
          <div className="flex items-center gap-1 text-xs text-emerald-400">
            <ArrowUpRight className="w-3 h-3" />
            <span>+15% from last year</span>
          </div>
        </div>
      </div>

      <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden backdrop-blur-sm">
        <div className="p-4 border-b border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h3 className="text-lg font-bold text-white">Transaction History</h3>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Search transactions..." 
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
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400 bg-white/5">
                <th className="p-4 font-medium">Transaction</th>
                <th className="p-4 font-medium">Type</th>
                <th className="p-4 font-medium">Date</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredTransactions.map((trx) => (
                <tr key={trx.id} className="hover:bg-white/5 transition-colors">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${trx.amount.startsWith('+') ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                        {trx.amount.startsWith('+') ? <ArrowDownRight className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
                      </div>
                      <div>
                        <div className="font-medium text-white">{trx.brand}</div>
                        <div className="text-xs text-slate-400">{trx.campaign} • {trx.id}</div>
                      </div>
                    </div>
                  </td>
                  <td className="p-4 text-sm text-slate-300">{trx.type}</td>
                  <td className="p-4 text-sm text-slate-400">{trx.date}</td>
                  <td className="p-4">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(trx.status)}`}>
                      {getStatusIcon(trx.status)}
                      {trx.status}
                    </span>
                  </td>
                  <td className={`p-4 text-right font-bold ${trx.amount.startsWith('+') ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {trx.amount}
                  </td>
                </tr>
              ))}
              {filteredTransactions.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400">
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
