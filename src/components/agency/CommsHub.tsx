import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Send, CheckCheck, Pin, Users, MessageCircle, ChevronLeft, Megaphone, Check, Sparkles, Copy } from 'lucide-react';
import type { Profile, Message } from '../../types';
import { DEMO_MESSAGES, DEMO_CREATORS, DEMO_STAFF } from '../../data/demoSeed';
import { generateWithBrain } from '../../lib/brain';

interface Props {
  user: Profile;
  runAI?: (p: string, s?: string) => Promise<string>;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function initials(name: string): string {
  const p = name.trim().split(' ');
  return p.length >= 2 ? (p[0][0] + p[p.length - 1][0]).toUpperCase() : name.slice(0, 2).toUpperCase();
}

type Contact = Profile & { lastMessage?: Message; unreadCount: number };

export default function CommsHub({ user }: Props) {
  const [messages, setMessages] = useState<Message[]>(DEMO_MESSAGES);
  const [selected, setSelected] = useState<Contact | null>(null);
  const [draft, setDraft] = useState('');
  const [showBroadcast, setShowBroadcast] = useState(false);
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcastSent, setBroadcastSent] = useState(false);
  const [mobileThread, setMobileThread] = useState(false);
  const [aiReplyForId, setAiReplyForId] = useState<string | null>(null);
  const [aiReplies, setAiReplies] = useState<Record<string, string>>({});
  const [aiReplyLoading, setAiReplyLoading] = useState<Record<string, boolean>>({});
  const [copiedReplyId, setCopiedReplyId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  async function handleAIReply(msg: Message) {
    if (aiReplyForId === msg.id) { setAiReplyForId(null); return; }
    setAiReplyForId(msg.id);
    if (aiReplies[msg.id]) return;
    setAiReplyLoading(prev => ({ ...prev, [msg.id]: true }));
    try {
      const senderRole = selected?.role ?? 'creator';
      const res = await generateWithBrain(
        `Draft a professional reply to this message from a ${senderRole}: "${msg.body}". Context: you are a talent manager at Signal Agency. Keep it concise (2-3 sentences max), warm but professional.`,
        user
      );
      setAiReplies(prev => ({ ...prev, [msg.id]: res.text }));
    } catch {
      setAiReplies(prev => ({ ...prev, [msg.id]: 'Unable to generate reply.' }));
    } finally {
      setAiReplyLoading(prev => ({ ...prev, [msg.id]: false }));
    }
  }

  function useAIReply(msg: Message) {
    if (aiReplies[msg.id]) setDraft(aiReplies[msg.id]);
  }

  function copyAIReply(msgId: string) {
    const text = aiReplies[msgId];
    if (!text) return;
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedReplyId(msgId);
    setTimeout(() => setCopiedReplyId(null), 2000);
  }

  const allContacts: Profile[] = [...DEMO_CREATORS, ...DEMO_STAFF.filter(s => s.id !== user.id)];

  const contacts: Contact[] = allContacts.map(c => {
    const thread = messages.filter(
      m => (m.sender_id === c.id) || (m.recipient_id === c.id)
    ).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const unread = thread.filter(m => m.sender_id === c.id && !m.is_read).length;
    return { ...c, lastMessage: thread[0], unreadCount: unread };
  }).sort((a, b) => {
    const at = a.lastMessage ? new Date(a.lastMessage.created_at).getTime() : 0;
    const bt = b.lastMessage ? new Date(b.lastMessage.created_at).getTime() : 0;
    return bt - at;
  });

  const threadMessages = selected
    ? messages.filter(m => m.sender_id === selected.id || m.recipient_id === selected.id)
        .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    : [];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages.length, selected]);

  function openContact(c: Contact) {
    setSelected(c);
    setMobileThread(true);
    setMessages(prev => prev.map(m =>
      m.sender_id === c.id ? { ...m, is_read: true } : m
    ));
  }

  function sendMessage() {
    if (!draft.trim() || !selected) return;
    const msg: Message = {
      id: Date.now().toString(),
      sender_id: user.id,
      sender_name: user.full_name,
      sender_role: user.role,
      recipient_id: selected.id,
      body: draft.trim(),
      is_read: true,
      created_at: new Date().toISOString(),
    };
    setMessages(prev => [...prev, msg]);
    setDraft('');
  }

  function sendBroadcast() {
    if (!broadcastText.trim()) return;
    setBroadcastSent(true);
    setTimeout(() => { setBroadcastSent(false); setBroadcastText(''); setShowBroadcast(false); }, 2000);
  }

  const totalUnread = contacts.reduce((s, c) => s + c.unreadCount, 0);

  return (
    <div className="flex h-full" style={{ background: 'var(--bg-base)' }}>

      {/* ── Left: contact list ───────────────────────────────── */}
      <div
        className={`flex flex-col shrink-0 border-r ${mobileThread ? 'hidden lg:flex' : 'flex w-full lg:w-72'}`}
        style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
      >
        {/* Header */}
        <div className="px-5 pt-6 pb-4 border-b" style={{ borderColor: 'var(--border)' }}>
          <h1 className="syne text-xl font-black mb-3" style={{ color: 'var(--text-primary)' }}>Comms Hub</h1>
          <div className="flex items-center gap-4 text-xs" style={{ color: 'var(--text-faint)' }}>
            <span className="flex items-center gap-1"><Users size={11} />{contacts.length} contacts</span>
            {totalUnread > 0 && (
              <span className="flex items-center gap-1 font-semibold" style={{ color: 'var(--accent-text)' }}>
                <MessageCircle size={11} />{totalUnread} unread
              </span>
            )}
          </div>
        </div>

        {/* Broadcast button */}
        <div className="px-4 pt-3 pb-2">
          <button
            onClick={() => setShowBroadcast(o => !o)}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold transition-colors"
            style={{
              background: showBroadcast ? 'var(--accent)' : 'var(--accent-dim)',
              color: showBroadcast ? 'var(--on-accent)' : 'var(--accent-text)',
              border: '1px solid rgba(207,247,35,0.3)',
            }}
          >
            <Megaphone size={13} strokeWidth={2} />
            Broadcast to All
          </button>

          <AnimatePresence>
            {showBroadcast && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="pt-2 space-y-2">
                  <textarea
                    value={broadcastText}
                    onChange={e => setBroadcastText(e.target.value)}
                    placeholder="Message to all creators..."
                    rows={2}
                    className="w-full rounded-xl px-3 py-2 text-xs resize-none outline-none"
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    onClick={sendBroadcast}
                    className="w-full py-2 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                    style={{ background: broadcastSent ? 'var(--success)' : 'var(--accent)', color: 'var(--on-accent)' }}
                  >
                    {broadcastSent ? <><Check size={12} />Sent!</> : <><Send size={12} />Send</>}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Contact list */}
        <div className="flex-1 overflow-y-auto">
          {contacts.map((c, i) => {
            const isActive = selected?.id === c.id;
            return (
              <motion.button
                key={c.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                onClick={() => openContact(c)}
                className="w-full flex items-center gap-3 px-4 py-3 transition-colors text-left"
                style={{
                  background: isActive ? 'var(--accent-dim)' : 'transparent',
                  borderLeft: isActive ? '2px solid var(--accent)' : '2px solid transparent',
                }}
                onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'var(--bg-elevated)'; }}
                onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
              >
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                  style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
                >
                  {initials(c.full_name)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{c.full_name}</span>
                    <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>
                      {c.lastMessage ? timeAgo(c.lastMessage.created_at) : ''}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="text-[11px] truncate max-w-[140px]" style={{ color: 'var(--text-faint)' }}>
                      {c.lastMessage?.body ?? 'No messages yet'}
                    </span>
                    {c.unreadCount > 0 && (
                      <span
                        className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black shrink-0"
                        style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                      >
                        {c.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* ── Right: thread ────────────────────────────────────── */}
      <div className={`flex-1 flex flex-col min-w-0 ${!mobileThread ? 'hidden lg:flex' : 'flex'}`}>
        {selected ? (
          <>
            {/* Thread header */}
            <div
              className="flex items-center gap-3 px-5 shrink-0 border-b"
              style={{ height: 56, borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
            >
              <button
                className="lg:hidden p-1.5 rounded-lg"
                onClick={() => { setMobileThread(false); setSelected(null); }}
                style={{ color: 'var(--text-secondary)' }}
              >
                <ChevronLeft size={18} />
              </button>
              <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold"
                style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}>
                {initials(selected.full_name)}
              </div>
              <div>
                <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{selected.full_name}</div>
                <div className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-faint)' }}>
                  {selected.role}
                </div>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {threadMessages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full gap-3">
                  <MessageCircle size={32} style={{ color: 'var(--text-faint)' }} />
                  <p className="text-sm" style={{ color: 'var(--text-faint)' }}>No messages yet — say hello</p>
                </div>
              )}
              {threadMessages.map((m, i) => {
                const isMine = m.sender_id === user.id;
                const prevMsg = threadMessages[i - 1];
                const showSender = !prevMsg || prevMsg.sender_id !== m.sender_id;
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.03, 0.3) }}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    {showSender && !isMine && (
                      <span className="text-[10px] mb-1 px-1" style={{ color: 'var(--text-faint)' }}>
                        {m.sender_name}
                      </span>
                    )}
                    <div className="flex items-end gap-1.5 max-w-[75%]">
                      <div
                        className="px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed"
                        style={{
                          background: isMine ? 'var(--accent)' : 'var(--bg-elevated)',
                          color: isMine ? 'var(--on-accent)' : 'var(--text-primary)',
                          borderBottomRightRadius: isMine ? 4 : 16,
                          borderBottomLeftRadius: isMine ? 16 : 4,
                          border: isMine ? 'none' : '1px solid var(--border)',
                        }}
                      >
                        {m.is_pinned && (
                          <Pin size={10} className="inline mr-1" style={{ opacity: 0.7 }} />
                        )}
                        {m.body}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 mt-0.5 px-1">
                      <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{timeAgo(m.created_at)}</span>
                      {isMine && <CheckCheck size={10} style={{ color: m.is_read ? 'var(--accent-text)' : 'var(--text-faint)' }} />}
                      {!isMine && (
                        <button
                          onClick={() => handleAIReply(m)}
                          className="flex items-center gap-0.5 ml-1 px-1.5 py-0.5 rounded text-[9px] font-semibold transition-colors"
                          style={{ color: aiReplyForId === m.id ? 'var(--accent-text)' : 'var(--text-faint)', background: aiReplyForId === m.id ? 'rgba(207,247,35,0.1)' : 'transparent' }}
                        >
                          <Sparkles size={9} />✦ AI Reply
                        </button>
                      )}
                    </div>
                    {!isMine && aiReplyForId === m.id && (
                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mt-2 ml-1 max-w-[75%] rounded-xl p-2.5"
                        style={{ background: 'rgba(207,247,35,0.08)', border: '1px solid rgba(207,247,35,0.2)' }}
                      >
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <div className="w-4 h-4 rounded flex items-center justify-center text-[9px] font-bold" style={{ color: 'var(--on-accent)',  background: 'var(--accent)' }}>S</div>
                          <span className="text-[10px] font-semibold" style={{ color: 'var(--text-secondary)' }}>Signal AI</span>
                        </div>
                        {aiReplyLoading[m.id] && (
                          <div className="space-y-1.5">
                            {[1,2].map(i => <div key={i} className="h-2.5 rounded animate-pulse" style={{ background: 'rgba(207,247,35,0.2)', width: `${80-i*15}%` }} />)}
                          </div>
                        )}
                        {aiReplies[m.id] && !aiReplyLoading[m.id] && (
                          <>
                            <p className="text-xs leading-relaxed mb-2" style={{ color: 'var(--text-primary)' }}>{aiReplies[m.id]}</p>
                            <div className="flex gap-1.5">
                              <button onClick={() => useAIReply(m)} className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold" style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}>
                                Use
                              </button>
                              <button onClick={() => copyAIReply(m.id)} className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold" style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                                <Copy size={9} />{copiedReplyId === m.id ? 'Copied!' : 'Copy'}
                              </button>
                            </div>
                          </>
                        )}
                      </motion.div>
                    )}
                  </motion.div>
                );
              })}
              <div ref={endRef} />
            </div>

            {/* Input */}
            <div className="px-4 py-3 border-t shrink-0" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-end gap-2">
                <textarea
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                  placeholder={`Message ${selected.full_name}...`}
                  rows={1}
                  className="flex-1 rounded-xl px-3.5 py-2.5 text-sm resize-none outline-none"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-primary)',
                    maxHeight: 120,
                  }}
                />
                <button
                  onClick={sendMessage}
                  disabled={!draft.trim()}
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors"
                  style={{
                    background: draft.trim() ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: draft.trim() ? 'var(--on-accent)' : 'var(--text-faint)',
                  }}
                >
                  <Send size={16} strokeWidth={2} />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-3">
            <MessageCircle size={40} style={{ color: 'var(--text-faint)', opacity: 0.5 }} />
            <p className="text-sm font-medium" style={{ color: 'var(--text-faint)' }}>Select a conversation</p>
          </div>
        )}
      </div>
    </div>
  );
}
