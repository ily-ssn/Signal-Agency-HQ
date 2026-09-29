/**
 * Team chat — staff message each other, the way they message creators in
 * Support: the whole team in one thread, or any colleague privately.
 *
 * Private means private: a message to Eirine is readable by Eirine and you,
 * not by the rest of the team (059: the database enforces it, not this page).
 * New messages arrive live.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, SendHorizonal, Users } from 'lucide-react';
import type { Profile } from '../../types';
import { getTeam, type TeamMember } from '../../lib/db';
import {
  TEAM_THREAD, dmThread, otherInThread, isUnread, latestPerThread, listTeamMessages, markRead, readMarks,
  sendTeamMessage, subscribeTeamMessages, type TeamMessage,
} from '../../lib/teamChat';
import { fmtStamp } from '../../lib/clock';
import { t } from '../../lib/i18n';
import { Page, PageHeader } from '../shared/ui';
import { toast } from '../shared/Toaster';

function Avatar({ name, src, size = 34 }: { name: string; src?: string | null; size?: number }) {
  const letters = name.trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase() || '?';
  return src
    ? <img src={src} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: 'var(--r-pill)', objectFit: 'cover', flexShrink: 0 }} />
    : <span aria-hidden style={{ width: size, height: size, borderRadius: 'var(--r-pill)', flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--accent-dim)', color: 'var(--accent-text)', fontSize: size * 0.36, fontWeight: 800 }}>{letters}</span>;
}

export default function TeamChat({ user }: { user: Profile }) {
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [thread, setThread] = useState(TEAM_THREAD);
  const [messages, setMessages] = useState<TeamMessage[]>([]);
  const [latest, setLatest] = useState<Record<string, TeamMessage>>({});
  const [reads, setReads] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef(thread);
  threadRef.current = thread;

  const colleagues = useMemo(() => team.filter(m => m.id !== user.id), [team, user.id]);
  const byId = useMemo(() => Object.fromEntries(team.map(m => [m.id, m])), [team]);

  useEffect(() => {
    void Promise.all([getTeam(), latestPerThread(), readMarks(user.id)]).then(([tm, l, r]) => {
      setTeam(tm); setLatest(l); setReads(r);
    });
    return subscribeTeamMessages(m => {
      setLatest(prev => ({ ...prev, [m.thread]: m }));
      if (m.thread === threadRef.current) {
        setMessages(prev => (prev.some(x => x.id === m.id) ? prev : [...prev, m]));
        void markRead(user.id, m.thread);
        setReads(prev => ({ ...prev, [m.thread]: new Date().toISOString() }));
      }
    });
  }, [user.id]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    void listTeamMessages(thread).then(m => { if (live) { setMessages(m); setLoading(false); } });
    void markRead(user.id, thread);
    setReads(prev => ({ ...prev, [thread]: new Date().toISOString() }));
    return () => { live = false; };
  }, [thread, user.id]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [messages.length, thread]);

  async function send() {
    if (!draft.trim() || sending) return;
    setSending(true);
    const ok = await sendTeamMessage(user.id, thread, draft);
    setSending(false);
    if (!ok) { toast(t('That didn’t send. Try again.'), 'error'); return; }
    setDraft('');
    // The live feed adds it; refresh as a fallback if Realtime is slow.
    void listTeamMessages(thread).then(setMessages);
  }

  const other = otherInThread(thread, user.id);
  const title = other ? (byId[other]?.full_name ?? t('Colleague')) : t('Whole team');
  const rows: { id: string; label: string; sub: string; avatar?: string | null; team?: boolean }[] = [
    { id: TEAM_THREAD, label: t('Whole team'), sub: t('Everyone on staff'), team: true },
    ...colleagues.map(c => ({ id: dmThread(user.id, c.id), label: c.full_name || c.email || t('Colleague'), sub: t('Private — just you two'), avatar: c.avatar_url })),
  ];

  return (
    <Page>
      <PageHeader title={t('Team chat')} subtitle={t('Message the team, or one colleague privately. Creators never see this.')} />
      <div className="team-chat" style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 280px) 1fr', gap: 16, minHeight: 520 }}>
        <nav aria-label={t('Conversations')} style={{ display: 'grid', alignContent: 'start', gap: 4, borderRadius: 'var(--r-card)', border: '1px solid var(--border)', background: 'var(--surface-card)', padding: 8 }}>
          {rows.map(r => {
            const on = r.id === thread;
            const unread = isUnread(latest[r.id], user.id, reads[r.id]);
            const last = latest[r.id];
            return (
              <button key={r.id} type="button" onClick={() => setThread(r.id)} aria-current={on ? 'true' : undefined}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 10, borderRadius: 'var(--r-inner)', border: 'none', cursor: 'pointer', textAlign: 'start', fontFamily: 'inherit',
                         background: on ? 'var(--accent-dim)' : 'transparent', color: 'var(--text-primary)' }}>
                {r.team
                  ? <span aria-hidden style={{ width: 34, height: 34, borderRadius: 'var(--r-pill)', display: 'grid', placeItems: 'center', background: 'var(--bg-surface)', border: '1px solid var(--border)' }}><Users size={16} /></span>
                  : <Avatar name={r.label} src={r.avatar} />}
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span style={{ display: 'block', fontSize: 14, fontWeight: unread ? 800 : 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.label}</span>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {last ? last.body : r.sub}
                  </span>
                </span>
                {unread && <span aria-label={t('Unread')} style={{ width: 9, height: 9, borderRadius: 'var(--r-pill)', background: 'var(--lt-accent-mark, var(--accent))', flexShrink: 0 }} />}
              </button>
            );
          })}
        </nav>

        <section aria-label={title} style={{ display: 'flex', flexDirection: 'column', borderRadius: 'var(--r-card)', border: '1px solid var(--border)', background: 'var(--surface-card)', minHeight: 520, overflow: 'hidden' }}>
          <header style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>
            <div style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--text-primary)' }}>{title}</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{other ? t('Private — just you two') : t('Everyone on staff can read this')}</div>
          </header>
          <div role="log" aria-live="polite" style={{ flex: 1, overflowY: 'auto', padding: 18, display: 'grid', alignContent: 'start', gap: 12, maxHeight: 560 }}>
            {loading && <Loader2 size={18} className="animate-spin" aria-label={t('Loading')} style={{ color: 'var(--text-secondary)' }} />}
            {!loading && messages.length === 0 && (
              <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>{t('No messages yet. Say hello.')}</p>
            )}
            {messages.map(m => {
              const mine = m.sender_id === user.id;
              const who = m.sender_id ? byId[m.sender_id] : undefined;
              return (
                <div key={m.id} style={{ display: 'flex', gap: 10, flexDirection: mine ? 'row-reverse' : 'row', alignItems: 'flex-end' }}>
                  {!mine && <Avatar name={who?.full_name ?? '?'} src={who?.avatar_url} size={28} />}
                  <div style={{ maxWidth: '72%' }}>
                    {!mine && !other && <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', margin: '0 0 3px 4px' }}>{who?.full_name ?? t('Former colleague')}</div>}
                    <div style={{ padding: '9px 13px', borderRadius: 'var(--r-inner)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 14.5, lineHeight: 1.5,
                                  background: mine ? 'var(--primary)' : 'var(--bg-surface)', color: mine ? 'var(--on-primary)' : 'var(--text-primary)',
                                  border: mine ? 'none' : '1px solid var(--border)' }}>{m.body}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-faint)', margin: '3px 4px 0', textAlign: mine ? 'end' : 'start' }}>{fmtStamp(m.created_at)}</div>
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
          <form onSubmit={e => { e.preventDefault(); void send(); }} style={{ display: 'flex', gap: 8, padding: 12, borderTop: '1px solid var(--border)' }}>
            <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={1} maxLength={4000}
              aria-label={t('Message')} placeholder={other ? t('Message {name}…', { name: title.split(' ')[0] }) : t('Message the team…')}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
              style={{ flex: 1, resize: 'none', minHeight: 44, padding: '11px 14px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 15, fontFamily: 'inherit' }} />
            <button type="submit" disabled={!draft.trim() || sending} aria-label={t('Send')}
              style={{ minWidth: 44, minHeight: 44, borderRadius: 'var(--r-inner)', border: 'none', background: 'var(--primary)', color: 'var(--on-primary)', cursor: 'pointer', display: 'grid', placeItems: 'center', opacity: !draft.trim() ? 0.5 : 1 }}>
              {sending ? <Loader2 size={16} className="animate-spin" /> : <SendHorizonal size={16} />}
            </button>
          </form>
        </section>
      </div>
      <style>{`@media (max-width: 760px) { .team-chat { grid-template-columns: 1fr !important; } }`}</style>
    </Page>
  );
}
