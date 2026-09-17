import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Brain, Send, Trash2, ChevronRight, Copy, Check } from 'lucide-react';
import type { Profile } from '../../types';
import { generateWithBrainStream, selectModule } from '../../lib/brain';

interface Props {
  user: Profile;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  moduleUsed?: string;
  timestamp: Date;
  isLoading?: boolean;
  isStreaming?: boolean;
  streamContent?: string;
}

function getWelcomeContent(user: Profile): string {
  const name = user.full_name?.split(' ')[0] || 'there';
  if (user.role === 'creator') {
    return `Hey ${name} — I'm Signal's AI. Ask me about rates, negotiations, contract red flags, content strategy, or algorithm tips. What do you need?`;
  }
  return `Signal AI ready, ${name}. Rate benchmarks, brand pitch strategy, outreach scripts, campaign management, talent growth — what's on?`;
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const CREATOR_PROMPTS = [
  'What should I charge for a TikTok reel?',
  'How do I negotiate a lowball offer?',
  'My Instagram reach dropped — what happened?',
  'Draft a cold pitch email to a beauty brand',
  'What contract clauses should I watch out for?',
  'How do I grow from 10K to 100K faster?',
];

const AGENCY_PROMPTS = [
  'What are current micro-influencer rates in the UK?',
  'How do I pitch a micro creator to a luxury brand?',
  'Draft a cold outreach email to a skincare brand for Maya',
  'What contract clauses should I always include?',
  'My creator has 15K followers — how do they grow faster?',
  'What makes a brand choose micro over macro creators?',
];

const FOLLOW_UP_MAP: Record<string, [string, string]> = {
  'Rate Intelligence':       ['How do I negotiate this up?', 'What about usage rights?'],
  'Algorithm Brain':         ["What's the best posting time?", 'How do I improve my hook?'],
  'Content Strategy':        ['Give me 5 hook ideas', "What's trending this week?"],
  'Brand Deal Psychology':   ['Draft me a cold pitch email', 'How do I follow up?'],
  'Campaign Management':     ['What are the FTC rules?', 'Draft a contract checklist'],
  'Talent Growth':           ['When should I move to a new platform?', 'How do collabs work?'],
  'Contract Intelligence':   ["What's a fair kill fee?", 'Red flags to walk away from?'],
  'Brand Outreach Scripts':  ['Write me a follow-up email', 'How do I pitch a luxury brand?'],
};

function getFollowUps(moduleUsed?: string): [string, string] {
  if (moduleUsed && FOLLOW_UP_MAP[moduleUsed]) return FOLLOW_UP_MAP[moduleUsed];
  return ['What can you help with?', 'What should I charge for a reel?'];
}

// ── Simple markdown renderer ─────────────────────────────────────────────────
function renderMarkdown(text: string): React.ReactNode {
  const paragraphs = text.split(/\n{2,}/);

  return paragraphs.map((para, pIdx) => {
    const lines = para.split('\n');

    // Check if this paragraph is entirely list items
    const isList = lines.every(l => /^[•\-*]\s/.test(l.trim()) || l.trim() === '');
    if (isList) {
      const items = lines.filter(l => l.trim() !== '');
      return (
        <ul
          key={pIdx}
          style={{
            margin: pIdx === 0 ? 0 : '8px 0 0',
            paddingLeft: 16,
            listStyle: 'disc',
          }}
        >
          {items.map((item, iIdx) => (
            <li key={iIdx} style={{ marginBottom: 2 }}>
              {renderInline(item.replace(/^[•\-*]\s/, ''))}
            </li>
          ))}
        </ul>
      );
    }

    // Mixed lines — render each line, handling headings
    const rendered = lines.map((line, lIdx) => {
      const headingMatch = line.match(/^(#{1,3})\s+(.*)/);
      if (headingMatch) {
        return (
          <h3
            key={lIdx}
            style={{
              fontSize: 14,
              fontWeight: 700,
              color: 'var(--text-primary)',
              margin: lIdx === 0 ? '0 0 4px' : '10px 0 4px',
              letterSpacing: '-0.01em',
            }}
          >
            {renderInline(headingMatch[2])}
          </h3>
        );
      }
      if (/^[•\-*]\s/.test(line.trim())) {
        return (
          <div key={lIdx} style={{ display: 'flex', gap: 6, alignItems: 'flex-start', marginBottom: 2 }}>
            <span style={{ color: 'var(--accent-text)', flexShrink: 0, marginTop: 1 }}>•</span>
            <span>{renderInline(line.replace(/^[•\-*]\s/, ''))}</span>
          </div>
        );
      }
      return (
        <span key={lIdx}>
          {lIdx > 0 && <br />}
          {renderInline(line)}
        </span>
      );
    });

    return (
      <p
        key={pIdx}
        style={{
          margin: pIdx === 0 ? 0 : '8px 0 0',
          fontSize: 15,
          lineHeight: 1.55,
          color: 'var(--text-primary)',
          wordBreak: 'break-word',
        }}
      >
        {rendered}
      </p>
    );
  });
}

function renderInline(text: string): React.ReactNode {
  // Split on **bold** patterns
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

// ── Loading dots ─────────────────────────────────────────────────────────────
function LoadingDots({ moduleLabel }: { moduleLabel?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {moduleLabel && (
        <span
          style={{
            fontSize: 10,
            color: 'var(--text-faint)',
            fontWeight: 500,
            letterSpacing: '0.02em',
          }}
        >
          Signal AI · {moduleLabel}...
        </span>
      )}
      <div className="flex items-center gap-1 py-1">
        {[0, 1, 2].map(i => (
          <motion.div
            key={i}
            className="w-2 h-2 rounded-full"
            style={{ background: 'var(--text-faint)' }}
            animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1, 0.8] }}
            transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
          />
        ))}
      </div>
    </div>
  );
}

// ── Copy button ───────────────────────────────────────────────────────────────
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback for environments without clipboard API
    }
  }

  return (
    <motion.button
      onClick={handleCopy}
      whileTap={{ scale: 0.85 }}
      title="Copy message"
      style={{
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        color: copied ? 'var(--accent)' : 'var(--text-faint)',
        padding: '4px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 28,
        minHeight: 28,
        borderRadius: 6,
        transition: 'color 0.15s ease',
        flexShrink: 0,
      }}
      className="copy-btn"
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="check"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.15 }}
            style={{ display: 'flex' }}
          >
            <Check size={13} />
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.15 }}
            style={{ display: 'flex' }}
          >
            <Copy size={13} />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

// ── Reaction row ──────────────────────────────────────────────────────────────
const REACTIONS = ['👍', '🔥', '💡'] as const;
type Reaction = typeof REACTIONS[number];

function ReactionRow({
  msgId,
  reactions,
  onReact,
}: {
  msgId: string;
  reactions: Record<string, string>;
  onReact: (msgId: string, emoji: string) => void;
}) {
  const selected = reactions[msgId];
  return (
    <div style={{ display: 'flex', gap: 4, marginTop: 4, paddingLeft: 2 }}>
      {REACTIONS.map(emoji => {
        const isSelected = selected === emoji;
        return (
          <motion.button
            key={emoji}
            onClick={() => onReact(msgId, emoji)}
            whileTap={{ scale: 0.8 }}
            style={{
              background: isSelected ? 'rgba(207,247,35,0.15)' : 'transparent',
              border: isSelected ? '1px solid rgba(207,247,35,0.4)' : '1px solid transparent',
              borderRadius: 8,
              padding: '2px 6px',
              cursor: 'pointer',
              fontSize: 14,
              lineHeight: 1.4,
              minWidth: 32,
              minHeight: 28,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background 0.15s ease, border-color 0.15s ease',
            }}
          >
            {emoji}
          </motion.button>
        );
      })}
    </div>
  );
}

// ── Follow-up chips ───────────────────────────────────────────────────────────
function FollowUpChips({
  moduleUsed,
  onSelect,
}: {
  moduleUsed?: string;
  onSelect: (prompt: string) => void;
}) {
  const [a, b] = getFollowUps(moduleUsed);
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: 0.1 }}
      style={{
        display: 'flex',
        gap: 6,
        marginTop: 8,
        overflowX: 'auto',
        paddingBottom: 2,
        scrollbarWidth: 'none',
        paddingLeft: 2,
      }}
    >
      {[a, b].map(prompt => (
        <button
          key={prompt}
          onClick={() => onSelect(prompt)}
          className="pressable"
          style={{
            flexShrink: 0,
            background: 'rgba(207,247,35,0.08)',
            border: '1px solid rgba(207,247,35,0.2)',
            borderRadius: 20,
            padding: '5px 12px',
            fontSize: 12,
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {prompt}
        </button>
      ))}
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function AIAssistant({ user }: Props) {
  const isCreator = user.role === 'creator';

  const initialWelcome: ChatMessage = {
    id: 'welcome',
    role: 'assistant',
    content: getWelcomeContent(user),
    moduleUsed: 'Signal AI',
    timestamp: new Date(),
  };

  const [messages, setMessages] = useState<ChatMessage[]>([initialWelcome]);
  const [input, setInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [cursorVisible, setCursorVisible] = useState(true);
  const [reactions, setReactions] = useState<Record<string, string>>({});
  const [activeLoadingModule, setActiveLoadingModule] = useState<string | undefined>(undefined);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Blinking cursor effect while streaming
  useEffect(() => {
    if (!isGenerating) return;
    const interval = setInterval(() => {
      setCursorVisible(v => !v);
    }, 500);
    return () => clearInterval(interval);
  }, [isGenerating]);

  const suggestedPrompts = isCreator ? CREATOR_PROMPTS : AGENCY_PROMPTS;
  const showSuggestions = messages.length === 1;

  const activeModule = input.trim()
    ? selectModule(input).name
    : messages.filter(m => m.moduleUsed && m.role === 'assistant').slice(-1)[0]?.moduleUsed ?? 'Signal AI';

  // Message count: non-welcome, non-loading assistant+user messages
  const messageCount = messages.filter(
    m => m.id !== 'welcome' && !m.isLoading && !m.isStreaming
  ).length;

  // Most recent completed assistant message id (for follow-ups)
  const lastAssistantMsg = [...messages]
    .reverse()
    .find(m => m.role === 'assistant' && m.id !== 'welcome' && !m.isLoading && !m.isStreaming);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function handleInputChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  }

  async function handleSend(text?: string) {
    const content = (text ?? input).trim();
    if (!content || isGenerating) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content,
      timestamp: new Date(),
    };
    const loadingMsg: ChatMessage = {
      id: 'loading',
      role: 'assistant',
      content: '',
      timestamp: new Date(),
      isLoading: true,
      isStreaming: true,
      streamContent: '',
    };

    // Detect module upfront for the loading label
    const predictedModule = selectModule(content).name;
    setActiveLoadingModule(predictedModule);

    setMessages(prev => [...prev, userMsg, loadingMsg]);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    setIsGenerating(true);

    const history = messages
      .filter(m => !m.isLoading)
      .map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));

    await generateWithBrainStream(
      content,
      user,
      history,
      (accumulated: string) => {
        setMessages(prev =>
          prev.map(m =>
            m.id === 'loading'
              ? { ...m, streamContent: accumulated, isLoading: false }
              : m
          )
        );
      },
      (moduleUsed: string) => {
        setMessages(prev =>
          prev.map(m =>
            m.id === 'loading'
              ? {
                  id: Date.now().toString(),
                  role: 'assistant' as const,
                  content: m.streamContent ?? m.content,
                  moduleUsed,
                  timestamp: new Date(),
                  isStreaming: false,
                  isLoading: false,
                }
              : m
          )
        );
        setIsGenerating(false);
        setActiveLoadingModule(undefined);
      }
    );
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  function handleSuggestion(prompt: string) {
    handleSend(prompt);
  }

  function clearChat() {
    setMessages([initialWelcome]);
    setInput('');
    setIsGenerating(false);
    setReactions({});
    setActiveLoadingModule(undefined);
  }

  function handleReact(msgId: string, emoji: string) {
    setReactions(prev => {
      if (prev[msgId] === emoji) {
        const next = { ...prev };
        delete next[msgId];
        return next;
      }
      return { ...prev, [msgId]: emoji };
    });
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100dvh',
        background: 'var(--bg-base)',
        position: 'relative',
      }}
    >
      {/* ── Header ── */}
      <div
        className="ios-header"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 10,
          background: 'rgba(10,10,15,0.85)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderBottom: '1px solid var(--border)',
          padding: '12px 16px 10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Brain size={18} style={{ color: 'var(--accent-text)' }} />
            <motion.span
              style={{
                position: 'absolute',
                top: -2,
                right: -3,
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: 'var(--success)',
                display: 'block',
              }}
              animate={{ opacity: [1, 0.4, 1] }}
              transition={{ duration: 2, repeat: Infinity }}
            />
          </div>
          <span className="syne" style={{ fontWeight: 900, fontSize: 16, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            Signal AI
          </span>
          {/* Message count */}
          {messageCount > 0 && (
            <span
              style={{
                fontSize: 11,
                color: 'var(--text-faint)',
                fontWeight: 500,
                background: 'var(--bg-elevated)',
                borderRadius: 99,
                padding: '2px 8px',
              }}
            >
              {messageCount} {messageCount === 1 ? 'message' : 'messages'}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            className="pill"
            style={{
              background: 'var(--accent-dim)',
              color: 'var(--accent-text)',
              fontSize: 11,
              fontWeight: 600,
              padding: '3px 10px',
              borderRadius: 99,
            }}
          >
            {activeModule}
          </span>

          <button
            onClick={clearChat}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-faint)',
              fontSize: 12,
              padding: '4px 2px',
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {/* ── Messages ── */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          padding: '16px 16px 8px',
        }}
      >
        <AnimatePresence initial={false}>
          {messages.map(msg => {
            const isLastAssistant = lastAssistantMsg?.id === msg.id;
            const textToCopy = msg.streamContent ?? msg.content;

            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: msg.role === 'user' ? '85%' : '90%',
                  alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                }}
              >
                {/* Assistant label + module */}
                {msg.role === 'assistant' && (!msg.isLoading || msg.isStreaming) && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      marginBottom: 4,
                      paddingLeft: 2,
                    }}
                  >
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-text)', letterSpacing: '0.03em' }}>
                      Signal AI
                    </span>
                    {msg.moduleUsed && (
                      <span
                        style={{
                          fontSize: 10,
                          color: 'var(--text-faint)',
                          background: 'var(--bg-elevated)',
                          borderRadius: 99,
                          padding: '1px 7px',
                          fontWeight: 500,
                        }}
                      >
                        {msg.moduleUsed}
                      </span>
                    )}
                  </div>
                )}

                {/* Bubble */}
                <div
                  style={{
                    background: msg.role === 'user' ? 'var(--accent-dim)' : 'var(--bg-surface)',
                    border: '1px solid',
                    borderColor: msg.role === 'user' ? 'var(--accent)' : 'var(--border)',
                    borderRadius: msg.role === 'user' ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                    padding: msg.isLoading ? '12px 16px' : '10px 14px',
                    position: 'relative',
                    width: '100%',
                  }}
                  className={msg.role === 'assistant' && !msg.isLoading ? 'assistant-bubble' : ''}
                >
                  {/* Copy button — top-right inside bubble, assistant only */}
                  {msg.role === 'assistant' && !msg.isLoading && !msg.isStreaming && textToCopy && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 6,
                        right: 6,
                        opacity: 1,
                      }}
                      className="copy-btn-wrapper"
                    >
                      <CopyButton text={textToCopy} />
                    </div>
                  )}

                  {msg.isLoading && !msg.isStreaming && !msg.streamContent ? (
                    <LoadingDots moduleLabel={activeLoadingModule} />
                  ) : msg.isStreaming || msg.streamContent !== undefined ? (
                    <div
                      style={{
                        fontSize: 15,
                        lineHeight: 1.55,
                        color: 'var(--text-primary)',
                        wordBreak: 'break-word',
                        paddingRight: 24, // space for copy btn
                      }}
                    >
                      {msg.streamContent || ''}
                      {msg.isStreaming && (
                        <span
                          style={{
                            opacity: cursorVisible ? 1 : 0,
                            color: 'var(--accent-text)',
                            transition: 'opacity 0.1s',
                          }}
                        >▍</span>
                      )}
                    </div>
                  ) : (
                    <div
                      style={{
                        fontSize: 15,
                        lineHeight: 1.55,
                        color: 'var(--text-primary)',
                        wordBreak: 'break-word',
                        paddingRight: msg.role === 'assistant' ? 24 : 0,
                      }}
                    >
                      {msg.role === 'assistant'
                        ? renderMarkdown(msg.content)
                        : msg.content}
                    </div>
                  )}
                </div>

                {/* Reactions + copy row for assistant messages */}
                {msg.role === 'assistant' && !msg.isLoading && !msg.isStreaming && msg.id !== 'welcome' && (
                  <ReactionRow
                    msgId={msg.id}
                    reactions={reactions}
                    onReact={handleReact}
                  />
                )}

                {/* Follow-up chips — only on the most recent assistant message */}
                {msg.role === 'assistant' && !msg.isLoading && !msg.isStreaming && isLastAssistant && (
                  <FollowUpChips
                    moduleUsed={msg.moduleUsed}
                    onSelect={handleSuggestion}
                  />
                )}

                {/* Timestamp */}
                {!msg.isLoading && !msg.isStreaming && (
                  <span
                    style={{
                      fontSize: 10,
                      color: 'var(--text-faint)',
                      marginTop: 3,
                      paddingLeft: msg.role === 'user' ? 0 : 4,
                      paddingRight: msg.role === 'user' ? 4 : 0,
                    }}
                  >
                    {formatTime(msg.timestamp)}
                  </span>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>

        {/* Suggested prompts */}
        <AnimatePresence>
          {showSuggestions && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, delay: 0.15 }}
              style={{ marginTop: 8 }}
            >
              <p style={{ fontSize: 11, color: 'var(--text-faint)', marginBottom: 8, marginLeft: 2, fontWeight: 500 }}>
                Try asking
              </p>
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  overflowX: 'auto',
                  paddingBottom: 4,
                  scrollbarWidth: 'none',
                }}
              >
                {suggestedPrompts.map(prompt => (
                  <button
                    key={prompt}
                    onClick={() => handleSuggestion(prompt)}
                    className="pressable"
                    style={{
                      flexShrink: 0,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-hi)',
                      borderRadius: 20,
                      padding: '7px 14px',
                      fontSize: 13,
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {prompt}
                    <ChevronRight size={12} style={{ color: 'var(--text-faint)' }} />
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mobile-nav-pad" />
        <div ref={bottomRef} />
      </div>

      {/* ── Module indicator strip ── */}
      <div
        style={{
          padding: '6px 16px',
          background: 'rgba(10,10,15,0.6)',
          backdropFilter: 'blur(10px)',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <Brain size={12} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
        <span style={{ fontSize: 11, color: 'var(--text-faint)', fontWeight: 500 }}>
          {activeModule}
        </span>
      </div>

      {/* ── Input area ── */}
      <div
        style={{
          position: 'sticky',
          bottom: 0,
          padding: '10px 12px 12px',
          background: 'rgba(10,10,15,0.92)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderTop: '1px solid var(--border)',
          paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
        }}
      >
        <div
          className="glass-card"
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            gap: 8,
            padding: '8px 8px 8px 14px',
            borderRadius: 22,
            border: '1px solid var(--border-hi)',
            background: 'var(--bg-surface)',
          }}
        >
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder="Ask Signal AI anything..."
            rows={1}
            style={{
              flex: 1,
              background: 'none',
              border: 'none',
              outline: 'none',
              resize: 'none',
              fontSize: 16, // 16px prevents iOS zoom
              color: 'var(--text-primary)',
              lineHeight: 1.5,
              maxHeight: 120,
              overflowY: 'auto',
              fontFamily: 'inherit',
              padding: 0,
            }}
          />

          <motion.button
            onClick={() => handleSend()}
            disabled={!input.trim() || isGenerating}
            whileTap={{ scale: 0.92 }}
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              background: input.trim() && !isGenerating ? 'var(--accent)' : 'var(--bg-elevated)',
              border: 'none',
              cursor: input.trim() && !isGenerating ? 'pointer' : 'default',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              transition: 'background 0.2s ease',
            }}
          >
            {isGenerating ? (
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
              >
                <Brain size={16} style={{ color: 'var(--accent-text)' }} />
              </motion.div>
            ) : (
              <Send
                size={16}
                style={{ color: input.trim() ? '#fff' : 'var(--text-faint)', marginLeft: 1 }}
              />
            )}
          </motion.button>
        </div>
      </div>
    </div>
  );
}
