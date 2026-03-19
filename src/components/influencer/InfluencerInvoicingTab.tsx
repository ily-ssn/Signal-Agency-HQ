import React, { useState } from 'react';
import { motion } from 'motion/react';
import { FileText, Plus, Search, Filter, Download, DollarSign, ArrowUpRight, Clock, CheckCircle2, AlertCircle, FileSpreadsheet } from 'lucide-react';
import { cn } from '../../lib/utils';

const mockInvoices = [
  { id: 'INV-2024-001', brand: 'Lumina Beauty', amount: '$2,500', date: 'Mar 15, 2024', dueDate: 'Apr 14, 2024', status: 'Paid' },
  { id: 'INV-2024-002', brand: 'FitLife', amount: '$1,800', date: 'Mar 28, 2024', dueDate: 'Apr 27, 2024', status: 'Pending' },
  { id: 'INV-2024-003', brand: 'TechGear', amount: '$3,200', date: 'Feb 10, 2024', dueDate: 'Mar 11, 2024', status: 'Overdue' },
];

const mockExpenses = [
  { id: 'EXP-001', category: 'Equipment', description: 'New Ring Light', amount: '$120', date: 'Mar 12, 2024' },
  { id: 'EXP-002', category: 'Software', description: 'Editing Software Sub', amount: '$45', date: 'Mar 01, 2024' },
  { id: 'EXP-003', category: 'Travel', description: 'Flight to LA for shoot', amount: '$450', date: 'Feb 20, 2024' },
];

export default function InfluencerInvoicingTab() {
  const [activeView, setActiveView] = useState<'invoices' | 'expenses'>('invoices');

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Paid': return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Paid</span>;
      case 'Pending': return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center gap-1"><Clock className="w-3 h-3" /> Pending</span>;
      case 'Overdue': return <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> Overdue</span>;
      default: return null;
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 relative z-10">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white mb-2">Invoicing & Tax Prep</h2>
          <p className="text-slate-400">Manage your invoices, track expenses, and prepare for tax season.</p>
        </div>
        <div className="flex gap-3">
          <button className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 text-white text-sm font-bold rounded-xl transition-colors border border-white/10">
            <Download className="w-4 h-4" /> Export Report
          </button>
          <button className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl transition-colors">
            <Plus className="w-4 h-4" /> {activeView === 'invoices' ? 'New Invoice' : 'Add Expense'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur-xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-400">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-400">YTD Income</div>
              <div className="text-2xl font-black text-white">$42,500</div>
            </div>
          </div>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur-xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-rose-500/20 flex items-center justify-center text-rose-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-400">YTD Expenses</div>
              <div className="text-2xl font-black text-white">$4,250</div>
            </div>
          </div>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur-xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 flex items-center justify-center text-indigo-400">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-400">Est. Tax Liability</div>
              <div className="text-2xl font-black text-white">$11,475</div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white/5 border border-white/10 rounded-2xl backdrop-blur-xl overflow-hidden">
        <div className="flex border-b border-white/10">
          <button
            onClick={() => setActiveView('invoices')}
            className={cn(
              "flex-1 py-4 text-sm font-bold transition-colors",
              activeView === 'invoices' ? "text-indigo-400 border-b-2 border-indigo-500 bg-white/5" : "text-slate-400 hover:text-white hover:bg-white/5"
            )}
          >
            Invoices
          </button>
          <button
            onClick={() => setActiveView('expenses')}
            className={cn(
              "flex-1 py-4 text-sm font-bold transition-colors",
              activeView === 'expenses' ? "text-indigo-400 border-b-2 border-indigo-500 bg-white/5" : "text-slate-400 hover:text-white hover:bg-white/5"
            )}
          >
            Expenses
          </button>
        </div>

        <div className="p-6">
          {activeView === 'invoices' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400 text-sm">
                    <th className="pb-3 font-medium">Invoice ID</th>
                    <th className="pb-3 font-medium">Brand</th>
                    <th className="pb-3 font-medium">Amount</th>
                    <th className="pb-3 font-medium">Date Issued</th>
                    <th className="pb-3 font-medium">Due Date</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {mockInvoices.map((invoice) => (
                    <tr key={invoice.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                      <td className="py-4 text-sm text-white font-medium">{invoice.id}</td>
                      <td className="py-4 text-sm text-slate-300">{invoice.brand}</td>
                      <td className="py-4 text-sm text-white font-bold">{invoice.amount}</td>
                      <td className="py-4 text-sm text-slate-400">{invoice.date}</td>
                      <td className="py-4 text-sm text-slate-400">{invoice.dueDate}</td>
                      <td className="py-4">{getStatusBadge(invoice.status)}</td>
                      <td className="py-4 text-right">
                        <button className="text-indigo-400 hover:text-indigo-300 text-sm font-bold transition-colors">View</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400 text-sm">
                    <th className="pb-3 font-medium">Expense ID</th>
                    <th className="pb-3 font-medium">Category</th>
                    <th className="pb-3 font-medium">Description</th>
                    <th className="pb-3 font-medium">Date</th>
                    <th className="pb-3 font-medium">Amount</th>
                    <th className="pb-3 font-medium text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {mockExpenses.map((expense) => (
                    <tr key={expense.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                      <td className="py-4 text-sm text-white font-medium">{expense.id}</td>
                      <td className="py-4 text-sm text-slate-300">
                        <span className="px-2 py-1 rounded-md bg-white/5 border border-white/10 text-xs">{expense.category}</span>
                      </td>
                      <td className="py-4 text-sm text-slate-300">{expense.description}</td>
                      <td className="py-4 text-sm text-slate-400">{expense.date}</td>
                      <td className="py-4 text-sm text-white font-bold">{expense.amount}</td>
                      <td className="py-4 text-right">
                        <button className="text-indigo-400 hover:text-indigo-300 text-sm font-bold transition-colors">View</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
