import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Download, Share2, Eye, Edit3, Image as ImageIcon, Link as LinkIcon, Plus, Trash2 } from 'lucide-react';
import { Influencer } from '../../types';

interface Props {
  user: Influencer;
}

export default function MediaKitTab({ user }: Props) {
  const [isEditing, setIsEditing] = useState(false);

  const mockPastWork = [
    { brand: 'Gymshark', campaign: 'Summer Shred', image: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=500&q=80', result: '1.2M Views' },
    { brand: 'Sephora', campaign: 'Holiday Haul', image: 'https://images.unsplash.com/photo-1596462502278-27bf85033e5a?w=500&q=80', result: '850K Views' },
    { brand: 'Nike', campaign: 'Run Club', image: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=500&q=80', result: '2.4M Views' },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 relative z-10">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-white mb-2">Media Kit</h2>
          <p className="text-slate-400">Your live, shareable portfolio for brands.</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setIsEditing(!isEditing)}
            className="px-4 py-2 bg-white/5 hover:bg-white/10 text-white text-sm font-medium rounded-xl transition-colors border border-white/10 flex items-center gap-2"
          >
            <Edit3 className="w-4 h-4" /> {isEditing ? 'Done Editing' : 'Edit Kit'}
          </button>
          <button className="px-4 py-2 bg-white/5 hover:bg-white/10 text-white text-sm font-medium rounded-xl transition-colors border border-white/10 flex items-center gap-2">
            <Eye className="w-4 h-4" /> Preview
          </button>
          <button className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold rounded-xl transition-colors flex items-center gap-2 shadow-[0_0_20px_rgba(79,70,229,0.3)]">
            <Share2 className="w-4 h-4" /> Share Link
          </button>
        </div>
      </div>

      <div className="bg-white/5 border border-white/10 rounded-[2rem] p-8 backdrop-blur-xl relative overflow-hidden">
        {/* Cover Image */}
        <div className="absolute top-0 left-0 w-full h-48 bg-gradient-to-r from-indigo-600/20 to-purple-600/20">
          {isEditing && (
            <button className="absolute top-4 right-4 px-3 py-1.5 bg-black/50 hover:bg-black/70 text-white text-xs font-medium rounded-lg backdrop-blur-md flex items-center gap-2 transition-colors">
              <ImageIcon className="w-4 h-4" /> Change Cover
            </button>
          )}
        </div>

        <div className="relative pt-24">
          <div className="flex flex-col md:flex-row gap-8 items-start">
            <div className="relative">
              <img src={user.avatar} alt={user.name} className="w-32 h-32 rounded-2xl object-cover border-4 border-[#0f111a] shadow-xl" />
              {isEditing && (
                <button className="absolute bottom-2 right-2 p-2 bg-black/50 hover:bg-black/70 text-white rounded-lg backdrop-blur-md transition-colors">
                  <ImageIcon className="w-4 h-4" />
                </button>
              )}
            </div>
            
            <div className="flex-1">
              <div className="flex justify-between items-start">
                <div>
                  <h1 className="text-3xl font-black text-white mb-2">{user.name}</h1>
                  <p className="text-indigo-400 font-medium mb-4">Lifestyle & Fashion Creator</p>
                </div>
                <div className="flex gap-2">
                  <button className="p-2 bg-white/5 hover:bg-white/10 rounded-lg text-white transition-colors">
                    <Download className="w-5 h-5" />
                  </button>
                </div>
              </div>
              
              {isEditing ? (
                <textarea 
                  className="w-full bg-black/20 border border-white/10 rounded-xl p-4 text-slate-300 text-sm leading-relaxed focus:outline-none focus:border-indigo-500"
                  rows={4}
                  defaultValue="I'm a digital creator passionate about sharing authentic lifestyle, fashion, and wellness content. With a highly engaged audience, I focus on creating aesthetic and relatable videos that inspire my community."
                />
              ) : (
                <p className="text-slate-300 text-sm leading-relaxed max-w-3xl">
                  I'm a digital creator passionate about sharing authentic lifestyle, fashion, and wellness content. With a highly engaged audience, I focus on creating aesthetic and relatable videos that inspire my community.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
          <div className="bg-black/20 rounded-2xl p-6 border border-white/5 text-center">
            <div className="text-3xl font-black text-white mb-1">1.2M</div>
            <div className="text-xs text-slate-400 uppercase tracking-widest font-bold">Total Reach</div>
          </div>
          <div className="bg-black/20 rounded-2xl p-6 border border-white/5 text-center">
            <div className="text-3xl font-black text-white mb-1">5.4%</div>
            <div className="text-xs text-slate-400 uppercase tracking-widest font-bold">Avg Engagement</div>
          </div>
          <div className="bg-black/20 rounded-2xl p-6 border border-white/5 text-center">
            <div className="text-3xl font-black text-white mb-1">65%</div>
            <div className="text-xs text-slate-400 uppercase tracking-widest font-bold">US Audience</div>
          </div>
        </div>

        <div className="mt-12">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-xl font-bold text-white">Past Campaigns</h3>
            {isEditing && (
              <button className="text-sm text-indigo-400 hover:text-indigo-300 font-medium flex items-center gap-1">
                <Plus className="w-4 h-4" /> Add Campaign
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {mockPastWork.map((work, i) => (
              <div key={i} className="group relative rounded-2xl overflow-hidden aspect-[4/5]">
                <img src={work.image} alt={work.brand} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-6">
                  <div className="text-xs font-bold text-indigo-400 mb-1">{work.brand}</div>
                  <div className="text-lg font-bold text-white mb-2">{work.campaign}</div>
                  <div className="text-sm text-slate-300">{work.result}</div>
                </div>
                {isEditing && (
                  <button className="absolute top-4 right-4 p-2 bg-black/50 hover:bg-red-500/80 text-white rounded-lg backdrop-blur-md transition-colors opacity-0 group-hover:opacity-100">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 pt-12 border-t border-white/10">
          <h3 className="text-xl font-bold text-white mb-6">Audience Demographics</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h4 className="text-sm font-bold text-slate-400 mb-4 uppercase tracking-wider">Age Range</h4>
              <div className="space-y-4">
                {[
                  { range: '18-24', percent: 45 },
                  { range: '25-34', percent: 35 },
                  { range: '35-44', percent: 15 },
                  { range: 'Other', percent: 5 },
                ].map((item, i) => (
                  <div key={i}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-white font-medium">{item.range}</span>
                      <span className="text-slate-400">{item.percent}%</span>
                    </div>
                    <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${item.percent}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-400 mb-4 uppercase tracking-wider">Top Locations</h4>
              <div className="space-y-4">
                {[
                  { location: 'United States', percent: 65 },
                  { location: 'United Kingdom', percent: 15 },
                  { location: 'Canada', percent: 10 },
                  { location: 'Australia', percent: 5 },
                ].map((item, i) => (
                  <div key={i}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-white font-medium">{item.location}</span>
                      <span className="text-slate-400">{item.percent}%</span>
                    </div>
                    <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full bg-purple-500 rounded-full" style={{ width: `${item.percent}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
