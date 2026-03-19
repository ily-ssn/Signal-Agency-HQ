import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Calendar as CalendarIcon, Plus, MoreHorizontal, Video, Image as ImageIcon, FileText, Clock, CheckCircle2 } from 'lucide-react';

const mockContent = [
  { id: '1', title: 'Summer Skincare Routine', platform: 'Instagram', type: 'Reel', date: '2024-03-25', time: '10:00 AM', status: 'Scheduled', brand: 'Lumina Beauty' },
  { id: '2', title: 'Tech Gadget Review', platform: 'YouTube', type: 'Video', date: '2024-03-28', time: '12:00 PM', status: 'Draft', brand: 'NovaTech' },
  { id: '3', title: 'Workout Challenge Day 1', platform: 'TikTok', type: 'Short', date: '2024-03-20', time: '09:00 AM', status: 'Published', brand: 'FitLife' },
  { id: '4', title: 'OOTD Spring Collection', platform: 'Instagram', type: 'Post', date: '2024-03-30', time: '03:00 PM', status: 'Idea', brand: 'Urban Threads' },
];

export default function InfluencerContentPlannerTab() {
  const [currentDate, setCurrentDate] = useState(new Date());

  const getPlatformIcon = (platform: string, type: string) => {
    if (type === 'Reel' || type === 'Video' || type === 'Short') return <Video className="w-4 h-4" />;
    if (type === 'Post') return <ImageIcon className="w-4 h-4" />;
    return <FileText className="w-4 h-4" />;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Published': return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
      case 'Scheduled': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
      case 'Draft': return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
      case 'Idea': return 'bg-slate-500/10 text-slate-400 border-slate-500/20';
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
          <h2 className="text-2xl font-bold text-white">Content Planner</h2>
          <p className="text-slate-400">Plan, schedule, and manage your content calendar.</p>
        </div>
        <div className="flex items-center gap-3">
          <button className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 transition-colors">
            <Plus className="w-4 h-4" />
            New Content
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendar View */}
        <div className="lg:col-span-2 bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-indigo-400" />
              March 2024
            </h3>
            <div className="flex items-center gap-2">
              <button className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors">&lt;</button>
              <button className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors">&gt;</button>
            </div>
          </div>
          
          {/* Simple Calendar Grid Mockup */}
          <div className="grid grid-cols-7 gap-2 text-center mb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
              <div key={day} className="text-xs font-medium text-slate-500 uppercase">{day}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 31 }).map((_, i) => {
              const date = i + 1;
              const hasContent = mockContent.some(c => parseInt(c.date.split('-')[2]) === date);
              return (
                <div 
                  key={i} 
                  className={`aspect-square rounded-xl flex flex-col items-center justify-center p-1 border ${hasContent ? 'bg-indigo-500/10 border-indigo-500/30 text-white' : 'border-white/5 text-slate-400 hover:bg-white/5'} transition-colors cursor-pointer`}
                >
                  <span className="text-sm">{date}</span>
                  {hasContent && <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-1"></div>}
                </div>
              );
            })}
          </div>
        </div>

        {/* Upcoming Content */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur-sm flex flex-col">
          <h3 className="text-lg font-bold text-white mb-6">Upcoming Content</h3>
          <div className="flex-1 overflow-y-auto space-y-4 pr-2">
            {mockContent.map((content) => (
              <div key={content.id} className="p-4 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 transition-colors group">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className={`p-1.5 rounded-lg bg-white/10 text-slate-300`}>
                      {getPlatformIcon(content.platform, content.type)}
                    </div>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border ${getStatusColor(content.status)}`}>
                      {content.status}
                    </span>
                  </div>
                  <button className="text-slate-500 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity">
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                </div>
                <h4 className="font-bold text-white text-sm mb-1">{content.title}</h4>
                <div className="text-xs text-slate-400 mb-3">{content.brand} • {content.platform} {content.type}</div>
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <div className="flex items-center gap-1">
                    <CalendarIcon className="w-3.5 h-3.5" /> {content.date}
                  </div>
                  <div className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {content.time}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
