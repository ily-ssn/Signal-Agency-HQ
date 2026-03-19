import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Search, Filter, CheckCircle, XCircle, Clock, MessageSquare, Video, Image as ImageIcon, FileText, ExternalLink } from 'lucide-react';

const mockContent = [
  { id: '1', influencer: 'Sarah Jenkins', brand: 'Lumina Beauty', campaign: 'Summer Glow 2024', platform: 'Instagram', type: 'Reel', status: 'Pending Review', submittedDate: 'Mar 25, 2024', thumbnail: 'https://images.unsplash.com/photo-1512496015851-a1dc8a478148?w=150' },
  { id: '2', influencer: 'Marcus Chen', brand: 'NovaTech', campaign: 'Tech Innovators', platform: 'YouTube', type: 'Video', status: 'Approved', submittedDate: 'Mar 24, 2024', thumbnail: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=150' },
  { id: '3', influencer: 'Elena Rodriguez', brand: 'FitLife', campaign: '6-Month Ambassador', platform: 'TikTok', type: 'Short', status: 'Needs Revision', submittedDate: 'Mar 23, 2024', thumbnail: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=150' },
  { id: '4', influencer: 'David Kim', brand: 'Urban Threads', campaign: 'Spring Collection', platform: 'Instagram', type: 'Post', status: 'Pending Review', submittedDate: 'Mar 26, 2024', thumbnail: 'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?w=150' },
];

export default function AdminContentReviewTab() {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredContent = mockContent.filter(content => 
    content.influencer.toLowerCase().includes(searchTerm.toLowerCase()) ||
    content.brand.toLowerCase().includes(searchTerm.toLowerCase()) ||
    content.campaign.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getPlatformIcon = (platform: string, type: string) => {
    if (type === 'Reel' || type === 'Video' || type === 'Short') return <Video className="w-4 h-4" />;
    if (type === 'Post') return <ImageIcon className="w-4 h-4" />;
    return <FileText className="w-4 h-4" />;
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Approved': return <CheckCircle className="w-4 h-4 text-emerald-600" />;
      case 'Pending Review': return <Clock className="w-4 h-4 text-amber-600" />;
      case 'Needs Revision': return <XCircle className="w-4 h-4 text-rose-600" />;
      default: return <Clock className="w-4 h-4 text-slate-400" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Approved': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'Pending Review': return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'Needs Revision': return 'bg-rose-100 text-rose-700 border-rose-200';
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
          <h2 className="text-2xl font-bold text-slate-900">Content Review</h2>
          <p className="text-slate-500">Review and approve influencer content submissions.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search submissions..." 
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

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
        {filteredContent.map((content) => (
          <div key={content.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col">
            <div className="relative h-48 bg-slate-100">
              <img src={content.thumbnail} alt={content.campaign} className="w-full h-full object-cover" />
              <div className="absolute top-4 right-4">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border shadow-sm backdrop-blur-md ${getStatusColor(content.status)}`}>
                  {getStatusIcon(content.status)}
                  {content.status}
                </span>
              </div>
              <div className="absolute bottom-4 left-4">
                <div className="flex items-center gap-2 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-lg text-white text-xs font-medium">
                  {getPlatformIcon(content.platform, content.type)}
                  {content.platform} {content.type}
                </div>
              </div>
            </div>
            
            <div className="p-5 flex-1 flex flex-col">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="font-bold text-slate-900 mb-1">{content.campaign}</h3>
                  <div className="text-sm text-slate-500">{content.brand}</div>
                </div>
                <button className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                  <ExternalLink className="w-4 h-4" />
                </button>
              </div>
              
              <div className="flex items-center gap-3 mb-6">
                <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-xs">
                  {content.influencer.charAt(0)}
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-900">{content.influencer}</div>
                  <div className="text-xs text-slate-500">Submitted {content.submittedDate}</div>
                </div>
              </div>
              
              <div className="mt-auto pt-4 border-t border-slate-100 flex items-center gap-2">
                <button className="flex-1 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2">
                  <CheckCircle className="w-4 h-4" /> Approve
                </button>
                <button className="flex-1 py-2 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2">
                  <XCircle className="w-4 h-4" /> Reject
                </button>
                <button className="p-2 bg-slate-50 text-slate-600 hover:bg-slate-100 rounded-xl transition-colors">
                  <MessageSquare className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        ))}
        {filteredContent.length === 0 && (
          <div className="col-span-full p-12 text-center bg-white border border-slate-200 rounded-2xl shadow-sm">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <FileText className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">No Content Found</h3>
            <p className="text-slate-500">There are no content submissions matching your search criteria.</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
