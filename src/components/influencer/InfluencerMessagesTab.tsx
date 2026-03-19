import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Search, Send, MoreVertical, Phone, Video, Image as ImageIcon, Paperclip, Smile } from 'lucide-react';

const mockContacts = [
  { id: '1', name: 'Shayne Lewis', role: 'Talent Manager', avatar: 'https://i.pravatar.cc/150?u=shayne', lastMessage: 'Great job on the latest reel!', time: '10:42 AM', unread: 2, online: true },
  { id: '2', name: 'Lumina Beauty Team', role: 'Brand Partner', avatar: 'https://i.pravatar.cc/150?u=lumina', lastMessage: 'Can we schedule a quick call?', time: 'Yesterday', unread: 0, online: false },
  { id: '3', name: 'Finance Dept', role: 'Agency', avatar: 'https://i.pravatar.cc/150?u=finance', lastMessage: 'Your payout has been processed.', time: 'Mon', unread: 0, online: true },
  { id: '4', name: 'NovaTech PR', role: 'Brand Partner', avatar: 'https://i.pravatar.cc/150?u=nova', lastMessage: 'Here is the updated brief.', time: 'Last Week', unread: 0, online: false },
];

const mockMessages = [
  { id: '1', senderId: '1', text: 'Hey! The Lumina Beauty team loved your concept.', time: '10:30 AM', isMe: false },
  { id: '2', senderId: 'me', text: 'That\'s awesome! When do they want to shoot?', time: '10:35 AM', isMe: true },
  { id: '3', senderId: '1', text: 'They are aiming for next week. I\'ll send over the updated contract shortly.', time: '10:40 AM', isMe: false },
  { id: '4', senderId: '1', text: 'Great job on the latest reel!', time: '10:42 AM', isMe: false },
];

export default function InfluencerMessagesTab() {
  const [activeContact, setActiveContact] = useState(mockContacts[0]);
  const [messageText, setMessageText] = useState('');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="h-[calc(100vh-8rem)] flex gap-6"
    >
      {/* Contacts List */}
      <div className="w-1/3 bg-white/5 border border-white/10 rounded-2xl flex flex-col overflow-hidden backdrop-blur-sm">
        <div className="p-4 border-b border-white/10">
          <h2 className="text-xl font-bold text-white mb-4">Messages</h2>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search messages..." 
              className="pl-9 pr-4 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500 w-full"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {mockContacts.map(contact => (
            <button
              key={contact.id}
              onClick={() => setActiveContact(contact)}
              className={`w-full p-4 flex items-center gap-3 hover:bg-white/5 transition-colors text-left border-b border-white/5 last:border-0 ${activeContact.id === contact.id ? 'bg-white/10' : ''}`}
            >
              <div className="relative">
                <img src={contact.avatar} alt={contact.name} className="w-12 h-12 rounded-full object-cover border border-white/10" />
                {contact.online && <div className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-[#0a0a0f] rounded-full"></div>}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <div className="font-bold text-white truncate">{contact.name}</div>
                  <div className="text-xs text-slate-400 whitespace-nowrap ml-2">{contact.time}</div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="text-sm text-slate-400 truncate pr-2">{contact.lastMessage}</div>
                  {contact.unread > 0 && (
                    <div className="w-5 h-5 rounded-full bg-indigo-500 flex items-center justify-center text-[10px] font-bold text-white">
                      {contact.unread}
                    </div>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 bg-white/5 border border-white/10 rounded-2xl flex flex-col overflow-hidden backdrop-blur-sm">
        {/* Chat Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-white/5">
          <div className="flex items-center gap-3">
            <img src={activeContact.avatar} alt={activeContact.name} className="w-10 h-10 rounded-full object-cover border border-white/10" />
            <div>
              <div className="font-bold text-white">{activeContact.name}</div>
              <div className="text-xs text-slate-400">{activeContact.role}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors">
              <Phone className="w-5 h-5" />
            </button>
            <button className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors">
              <Video className="w-5 h-5" />
            </button>
            <button className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors">
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {mockMessages.map(msg => (
            <div key={msg.id} className={`flex ${msg.isMe ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[70%] rounded-2xl px-4 py-3 ${msg.isMe ? 'bg-indigo-600 text-white rounded-br-sm' : 'bg-white/10 text-slate-200 rounded-bl-sm'}`}>
                <p className="text-sm">{msg.text}</p>
                <div className={`text-[10px] mt-1 ${msg.isMe ? 'text-indigo-200' : 'text-slate-400'}`}>
                  {msg.time}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Input Area */}
        <div className="p-4 border-t border-white/10 bg-white/5">
          <div className="flex items-center gap-2">
            <button className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors">
              <Paperclip className="w-5 h-5" />
            </button>
            <button className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors">
              <ImageIcon className="w-5 h-5" />
            </button>
            <div className="flex-1 relative">
              <input 
                type="text" 
                placeholder="Type a message..." 
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                className="w-full pl-4 pr-10 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-indigo-500"
              />
              <button className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white transition-colors">
                <Smile className="w-5 h-5" />
              </button>
            </div>
            <button className="p-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors">
              <Send className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
