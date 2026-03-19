import React from 'react';
import { motion } from 'motion/react';
import { Search, Filter, MoreVertical, CheckCircle2, AlertCircle } from 'lucide-react';
import { Influencer } from '../../types';

const mockRoster: Partial<Influencer>[] = [
  { id: '1', name: 'Sarah Johnson', niche: 'Fashion & Lifestyle', ig_followers: 145000, tiktok_followers: 320000, status: 'Active', eligibility_score: 85, eligible_for_brands: true },
  { id: '2', name: 'Mike Thompson', niche: 'Fitness', ig_followers: 85000, tiktok_followers: 120000, status: 'Active', eligibility_score: 92, eligible_for_brands: true },
  { id: '3', name: 'Elena Rodriguez', niche: 'Beauty', ig_followers: 45000, tiktok_followers: 890000, status: 'Onboarding', eligibility_score: 65, eligible_for_brands: false },
  { id: '4', name: 'David Chen', niche: 'Tech', ig_followers: 210000, tiktok_followers: 45000, status: 'Active', eligibility_score: 78, eligible_for_brands: false },
];

export default function RosterTab() {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Influencer Roster</h2>
          <p className="text-sm text-slate-500">Manage your talent pool and their eligibility.</p>
        </div>
        <div className="flex gap-3">
          <button className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Filter className="w-4 h-4" /> Filter
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr>
                <th className="px-6 py-4 font-medium">Influencer</th>
                <th className="px-6 py-4 font-medium">Niche</th>
                <th className="px-6 py-4 font-medium">Total Reach</th>
                <th className="px-6 py-4 font-medium">Status</th>
                <th className="px-6 py-4 font-medium">Eligibility</th>
                <th className="px-6 py-4 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {mockRoster.map((inf) => (
                <tr key={inf.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-bold text-xs">
                        {inf.name?.charAt(0)}
                      </div>
                      <div className="font-medium text-slate-900">{inf.name}</div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-slate-500">{inf.niche}</td>
                  <td className="px-6 py-4 font-medium text-slate-900">
                    {(((inf.ig_followers || 0) + (inf.tiktok_followers || 0)) / 1000).toFixed(1)}k
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      inf.status === 'Active' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {inf.status}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div 
                          className={`h-full rounded-full ${inf.eligible_for_brands ? 'bg-emerald-500' : 'bg-amber-500'}`}
                          style={{ width: `${inf.eligibility_score}%` }}
                        />
                      </div>
                      <span className={`text-xs font-bold ${inf.eligible_for_brands ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {inf.eligibility_score}%
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button className="text-slate-400 hover:text-slate-600">
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}
