import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Search, Send, MoreVertical, Phone, Video, Image as ImageIcon, Paperclip, Smile } from 'lucide-react';

const mockContacts = [
  { id: '1', name: 'Sarah Jenkins', role: 'Influencer', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150', lastMessage: 'Here is the draft for the new campaign.', time: '10:42 AM', unread: 2, online: true },
  { id: '2', name: 'Lumina Beauty', role: 'Brand Partner', avatar: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=150', lastMessage: 'Can we schedule a quick call?', time: 'Yesterday', unread: 0, online: false },
  { id: '3', name: 'Marcus Chen', role: 'Influencer', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150', lastMessage: 'Thanks for the update!', time: 'Mon', unread: 0, online: true },
  { id: '4', name: 'NovaTech', role: 'Brand Partner', avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150', lastMessage: 'Here is the updated brief.', time: 'Last Week', unread: 0, online: false },
];

const mockMessages = [
  { id: '1', senderId: '1', text: 'Hey! I just finished the draft for the Lumina Beauty campaign.', time: '10:30 AM', isMe: false },
  { id: '2', senderId: 'me', text: 'That\'s awesome! Can you send it over for review?', time: '10:35 AM', isMe: true },
  { id: '3', senderId: '1', text: 'Sure thing, attaching it now.', time: '10:40 AM', isMe: false },
  { id: '4', senderId: '1', text: 'Here is the draft for the new campaign.', time: '10:42 AM', isMe: false },
];

export default function AdminMessagesTab() {
  const [activeContact, setActiveContact] = useState(mockContacts[0]);
  const [messageText, setMessageText] = useState('');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="h-[calc(100vh-8rem)] flex gap-6"
    >
      {/* Contacts List */}
      <div className="w-1/3 bg-white border border-slate-200 rounded-2xl flex flex-col overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-200 bg-slate-50/50">
          <h2 className="text-xl font-bold text-slate-900 mb-4">Messages</h2>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search messages..." 
              className="pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 w-full"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {mockContacts.map(contact => (
            <button
              key={contact.id}
              onClick={() => setActiveContact(contact)}
              className={`w-full p-4 flex items-center gap-3 hover:bg-slate-50 transition-colors text-left border-b border-slate-100 last:border-0 ${activeContact.id === contact.id ? 'bg-indigo-50/50' : ''}`}
            >
              <div className="relative">
                <img src={contact.avatar} alt={contact.name} className="w-12 h-12 rounded-full object-cover border border-slate-200" />
                {contact.online && <div className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white rounded-full"></div>}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <div className="font-bold text-slate-900 truncate">{contact.name}</div>
                  <div className="text-xs text-slate-500 whitespace-nowrap ml-2">{contact.time}</div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="text-sm text-slate-500 truncate pr-2">{contact.lastMessage}</div>
                  {contact.unread > 0 && (
                    <div className="w-5 h-5 rounded-full bg-indigo-600 flex items-center justify-center text-[10px] font-bold text-white">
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
      <div className="flex-1 bg-white border border-slate-200 rounded-2xl flex flex-col overflow-hidden shadow-sm">
        {/* Chat Header */}
        <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-3">
            <img src={activeContact.avatar} alt={activeContact.name} className="w-10 h-10 rounded-full object-cover border border-slate-200" />
            <div>
              <div className="font-bold text-slate-900">{activeContact.name}</div>
              <div className="text-xs text-slate-500">{activeContact.role}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors">
              <Phone className="w-5 h-5" />
            </button>
            <button className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors">
              <Video className="w-5 h-5" />
            </button>
            <button className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors">
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/30">
          {mockMessages.map(msg => (
            <div key={msg.id} className={`flex ${msg.isMe ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[70%] rounded-2xl px-4 py-3 ${msg.isMe ? 'bg-indigo-600 text-white rounded-br-sm shadow-sm' : 'bg-white border border-slate-200 text-slate-700 rounded-bl-sm shadow-sm'}`}>
                <p className="text-sm">{msg.text}</p>
                <div className={`text-[10px] mt-1 ${msg.isMe ? 'text-indigo-200' : 'text-slate-400'}`}>
                  {msg.time}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Input Area */}
        <div className="p-4 border-t border-slate-200 bg-white">
          <div className="flex items-center gap-2">
            <button className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors">
              <Paperclip className="w-5 h-5" />
            </button>
            <button className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors">
              <ImageIcon className="w-5 h-5" />
            </button>
            <div className="flex-1 relative">
              <input 
                type="text" 
                placeholder="Type a message..." 
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                className="w-full pl-4 pr-10 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
              <button className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-indigo-600 transition-colors">
                <Smile className="w-5 h-5" />
              </button>
            </div>
            <button className="p-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors shadow-sm">
              <Send className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
