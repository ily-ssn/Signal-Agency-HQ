import React, { useState } from 'react';
import { motion } from 'motion/react';
import { DollarSign, TrendingUp, Calendar, ArrowUpRight, ArrowDownRight, Activity, Sparkles } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from 'recharts';

const mockForecastData = [
  { month: 'Jan', actual: 45000, projected: 45000 },
  { month: 'Feb', actual: 52000, projected: 50000 },
  { month: 'Mar', actual: 48000, projected: 55000 },
  { month: 'Apr', actual: 61000, projected: 60000 },
  { month: 'May', actual: null, projected: 68000 },
  { month: 'Jun', actual: null, projected: 75000 },
  { month: 'Jul', actual: null, projected: 82000 },
  { month: 'Aug', actual: null, projected: 90000 },
];

const mockRevenueBreakdown = [
  { name: 'Brand Deals', value: 65 },
  { name: 'Platform Payouts', value: 20 },
  { name: 'Merch/Products', value: 10 },
  { name: 'Appearances', value: 5 },
];

export default function AdminFinancialForecastingTab() {
  const [timeframe, setTimeframe] = useState('6M');

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Financial Forecasting</h2>
          <p className="text-slate-500">Predict future revenue and analyze financial trends.</p>
        </div>
        <div className="flex gap-2 bg-slate-100 p-1 rounded-xl w-fit">
          {['3M', '6M', '1Y', 'YTD'].map(t => (
            <button
              key={t}
              onClick={() => setTimeframe(t)}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${timeframe === t ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-500">Projected Q3 Revenue</div>
              <div className="text-2xl font-black text-slate-900">$245,000</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="flex items-center text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-md">
              <ArrowUpRight className="w-3 h-3 mr-1" /> +18.5%
            </span>
            <span className="text-slate-500">vs previous quarter</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-500">Avg Deal Size (YTD)</div>
              <div className="text-2xl font-black text-slate-900">$12,450</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="flex items-center text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-md">
              <ArrowUpRight className="w-3 h-3 mr-1" /> +5.2%
            </span>
            <span className="text-slate-500">vs last year</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-500">Revenue Churn Risk</div>
              <div className="text-2xl font-black text-slate-900">Low (4%)</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="flex items-center text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-md">
              <ArrowDownRight className="w-3 h-3 mr-1" /> -1.5%
            </span>
            <span className="text-slate-500">improvement</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <h3 className="text-lg font-bold text-slate-900 mb-6">Revenue Forecast</h3>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={mockForecastData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorActual" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorProjected" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#94a3b8" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#94a3b8" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} tickFormatter={(val) => `$${val / 1000}k`} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  formatter={(value: number) => [`$${value.toLocaleString()}`, '']}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '20px' }} />
                <Area type="monotone" dataKey="projected" name="Projected" stroke="#94a3b8" strokeWidth={2} strokeDasharray="5 5" fill="url(#colorProjected)" />
                <Area type="monotone" dataKey="actual" name="Actual" stroke="#4f46e5" strokeWidth={3} fill="url(#colorActual)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <h3 className="text-lg font-bold text-slate-900 mb-6">Revenue Breakdown</h3>
          <div className="space-y-6">
            {mockRevenueBreakdown.map((item, index) => (
              <div key={index}>
                <div className="flex justify-between text-sm mb-2">
                  <span className="font-bold text-slate-700">{item.name}</span>
                  <span className="font-bold text-slate-900">{item.value}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2.5">
                  <div 
                    className="bg-indigo-600 h-2.5 rounded-full" 
                    style={{ width: `${item.value}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
          
          <div className="mt-8 p-4 bg-indigo-50 rounded-xl border border-indigo-100">
            <h4 className="text-sm font-bold text-indigo-900 mb-2 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600" /> AI Insight
            </h4>
            <p className="text-sm text-indigo-800 leading-relaxed">
              Based on current trends, diversifying into more long-term ambassadorships could increase Q4 projected revenue by 12-15% and reduce overall churn risk.
            </p>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
