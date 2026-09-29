/**
 * Signal — team.
 *
 * Who has staff access, and the ability to take it away.
 *
 * REMOVING SOMEONE IS A DEMOTION, NOT A DELETE. Their messages, approvals and
 * audit rows have to survive, or the record of who approved whom leaves with
 * them. Dropping to 'creator' revokes every staff policy at once, because all
 * of them route through is_agency_staff().
 *
 * The database decides who may do this — see remove_team_member in migration
 * 012 — so hiding the button is a courtesy to the reader, not the control. A
 * tampered client gets an error from Postgres rather than an outcome.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Trash2, Users } from 'lucide-react';
import type { Profile } from '../../types';
import { getTeam, removeTeamMember, type TeamMember } from '../../lib/db';
import { Page, PageHeader, Card, Skeleton, EmptyState, Button } from '../shared/ui';
import { confirmMatches } from './adminKit';
import { t, tk } from '../../lib/i18n';

interface Props { user: Profile }

const ROLE_LABEL: Record<string, string> = {
  owner: tk('Founder'),
  admin: tk('Manager'),
  ops: tk('Coordinator'),
};

function initials(name: string): string {
  const p = name.trim().split(/\s+/);
  return (p.length >= 2 ? p[0][0] + p[p.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

function lastSeen(iso: string | null): string {
  if (!iso) return t('Never signed in');
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 5) return t('Online now');
  if (m < 60) return t('Active {n}m ago', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('Active {n}h ago', { n: h });
  const d = Math.floor(h / 24);
  return d < 30 ? t('Active {n}d ago', { n: d }) : t('Inactive');
}

export default function Team({ user }: Props) {
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setTeam(await getTeam());
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const isOwner = user.role === 'owner';

  async function remove(id: string) {
    setBusyId(id);
    setError('');
    const res = await removeTeamMember(id);
    setBusyId(null);
    setConfirmId(null);
    if (res.ok) await load();
    else setError(res.error ?? t("Couldn't remove that person."));
  }

  return (
    <Page>
      <PageHeader
        title={t('Team')}
        subtitle={
          isOwner
            ? t('Everyone with access to Signal HQ. Removing someone revokes their access immediately and keeps their history.')
            : t('Everyone with access to Signal HQ.')
        }
      />

      {error && (
        <div role="alert" style={{
          background: 'rgba(250,114,104,0.10)', border: '1px solid rgba(250,114,104,0.3)',
          color: 'var(--danger)', borderRadius: 'var(--r-md)',
          padding: 'var(--s-3) var(--s-4)', fontSize: 13, marginBottom: 'var(--s-4)',
        }}>
          {error}
        </div>
      )}

      {loading ? (
        <Card style={{ padding: 'var(--s-5)', display: 'grid', gap: 'var(--s-3)' }}>
          <Skeleton h={50} /><Skeleton h={50} /><Skeleton h={50} />
        </Card>
      ) : team.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t('No team members')}
          body={t('Staff accounts appear here once someone signs in with an agency role.')}
        />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {team.map((m, i) => {
              const self = m.id === user.id;
              const canRemove = isOwner && !self && m.role !== 'owner';
              return (
                <li
                  key={m.id}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 'var(--s-3)',
                    padding: 'var(--s-4) var(--s-5)',
                    borderTop: i === 0 ? 'none' : '1px solid var(--border)',
                    flexWrap: 'wrap',
                  }}
                >
                  <span aria-hidden style={{
                    width: 38, height: 38, flexShrink: 0, borderRadius: 'var(--r-md)',
                    background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 13, fontWeight: 800, color: 'var(--text-secondary)',
                    overflow: 'hidden',
                  }}>
                    {m.avatar_url
                      ? <img src={m.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : initials(m.full_name || m.email || '?')}
                  </span>

                  <span style={{ minWidth: 0, flex: 1 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                        {m.full_name || m.email}
                      </span>
                      <span style={{
                        fontSize: 10, fontWeight: 800, letterSpacing: '0.08em',
                        textTransform: 'uppercase', padding: '2px 7px',
                        borderRadius: 'var(--r-pill)',
                        background: m.role === 'owner' ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                        color: m.role === 'owner' ? 'var(--accent-text)' : 'var(--text-secondary)',
                        border: '1px solid var(--border)',
                      }}>
                        {ROLE_LABEL[m.role] ? t(ROLE_LABEL[m.role]) : m.role}
                      </span>
                      {self && (
                        <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{t('You')}</span>
                      )}
                    </span>
                    {m.bio && (
                      <span style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>{m.bio}</span>
                    )}
                    <span style={{ display: 'block', fontSize: 12, color: 'var(--text-faint)', marginTop: 2 }}>
                      {m.email} · {lastSeen(m.last_active)}
                      {m.linkedin_handle && (
                        <> · <a href={`https://www.linkedin.com/in/${encodeURIComponent(m.linkedin_handle)}`} target="_blank" rel="noreferrer"
                          style={{ color: 'var(--accent-text)' }}>LinkedIn</a></>
                      )}
                    </span>
                  </span>

                  {canRemove && (
                    confirmId === m.id ? (
                      // Confirm in place. A destructive action that happens on
                      // the first click is how the wrong person gets removed.
                      <span style={{ display: 'flex', gap: 'var(--s-2)', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <input value={typed} onChange={e => setTyped(e.target.value)} autoFocus autoComplete="off"
                          placeholder={t('Type {name} to confirm', { name: m.full_name || m.email })}
                          aria-label={t('Type {name} to confirm removing their access', { name: m.full_name || m.email })}
                          style={{ minHeight: 34, padding: '0 10px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border-hi)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 12.5, fontFamily: 'inherit', width: 220 }} />
                        <Button
                          tone="secondary"
                          onClick={() => { setConfirmId(null); setTyped(''); }}
                          style={{ minHeight: 34, padding: '0 12px', fontSize: 12.5 }}
                        >
                          {t('Cancel')}
                        </Button>
                        <Button
                          onClick={() => void remove(m.id)}
                          disabled={busyId === m.id || !confirmMatches(typed, m.full_name || m.email)}
                          style={{
                            minHeight: 34, padding: '0 12px', fontSize: 12.5,
                            background: 'var(--danger)', color: '#fff',
                          }}
                        >
                          {busyId === m.id ? t('Removing…') : t('Remove')}
                        </Button>
                      </span>
                    ) : (
                      <Button
                        tone="ghost"
                        onClick={() => { setConfirmId(m.id); setTyped(''); }}
                        aria-label={t('Remove {name} from the team', { name: m.full_name || m.email })}
                        style={{ minHeight: 34, padding: '0 10px' }}
                      >
                        <Trash2 size={14} strokeWidth={2} aria-hidden />
                        {t('Remove')}
                      </Button>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {!isOwner && (
        <p style={{
          display: 'flex', alignItems: 'center', gap: 7,
          fontSize: 12.5, color: 'var(--text-faint)', marginTop: 'var(--s-4)',
        }}>
          <ShieldCheck size={14} strokeWidth={2} aria-hidden />
          {t('Only the founder can add or remove team members.')}
        </p>
      )}
    </Page>
  );
}
