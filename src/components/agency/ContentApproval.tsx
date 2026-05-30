import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle,
  AlertCircle,
  Clock,
  ChevronRight,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { generateWithBrain } from '../../lib/brain';
import BottomSheet from '../shared/BottomSheet';
import PlatformLogo from '../shared/PlatformLogo';
import type { Profile } from '../../types';

interface Props {
  user: Profile;
}

type Stage =
  | 'creator_submitted'
  | 'agency_review'
  | 'brand_review'
  | 'approved'
  | 'needs_revision';

interface Submission {
  id: string;
  creator: string;
  brand: string;
  campaign: string;
  platform: string;
  submitted_at: string;
  stage: Stage;
  content_url?: string;
  thumbnail_color: string;
  caption?: string;
  notes?: string;
  revision_note?: string;
}

const DEMO_SUBMISSIONS: Submission[] = [
  {
    id: 'sub-1',
    creator: 'Maya Thompson',
    brand: 'GlowSkin Beauty',
    campaign: 'Dewy Skin Summer',
    platform: 'instagram',
    submitted_at: '2026-05-24T10:00:00Z',
    stage: 'agency_review',
    content_url: 'https://example.com/reel1',
    thumbnail_color: 'linear-gradient(135deg,#833ab4,#fd1d1d)',
    caption: 'Summer skin done right #GlowSkin #SummerSkin',
    notes: 'Used soft morning light as briefed.',
  },
  {
    id: 'sub-2',
    creator: 'Jordan Blake',
    brand: 'FitFuel Nutrition',
    campaign: 'Morning Fuel',
    platform: 'tiktok',
    submitted_at: '2026-05-23T14:30:00Z',
    stage: 'brand_review',
    content_url: 'https://example.com/tiktok1',
    thumbnail_color: 'linear-gradient(135deg,#1a1a2e,#16213e)',
    caption: 'Starting the day right with @FitFuel',
    notes: '',
  },
  {
    id: 'sub-3',
    creator: 'Priya Sharma',
    brand: 'LuxeTravel Co.',
    campaign: 'Hidden Gems',
    platform: 'youtube',
    submitted_at: '2026-05-22T09:00:00Z',
    stage: 'approved',
    thumbnail_color: 'linear-gradient(135deg,#f7971e,#ffd200)',
    caption: 'Hidden gems of Porto nobody tells you about',
    notes: '',
  },
  {
    id: 'sub-4',
    creator: 'Marcus Cole',
    brand: 'GlowSkin Beauty',
    campaign: "Men's Glow",
    platform: 'instagram',
    submitted_at: '2026-05-21T16:00:00Z',
    stage: 'needs_revision',
    thumbnail_color: 'linear-gradient(135deg,#2193b0,#6dd5ed)',
    revision_note:
      'Please re-shoot without the ring light flare on the product.',
  },
  {
    id: 'sub-5',
    creator: 'Aisha Obi',
    brand: 'StyleHaus',
    campaign: 'Spring Drop',
    platform: 'tiktok',
    submitted_at: '2026-05-20T11:00:00Z',
    stage: 'creator_submitted',
    thumbnail_color: 'linear-gradient(135deg,#ff9966,#ff5e62)',
    caption: 'Spring wardrobe essentials',
    notes: 'Shot on iPhone 15 Pro as requested.',
  },
];

type FilterKey = 'all' | 'pending' | 'approved' | 'needs_revision';

const FILTER_PILLS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'needs_revision', label: 'Needs Revision' },
];

const STAGE_ORDER: Stage[] = [
  'creator_submitted',
  'agency_review',
  'brand_review',
  'approved',
];

const STAGE_LABELS: Record<Stage, string> = {
  creator_submitted: 'Submitted',
  agency_review: 'Agency Review',
  brand_review: 'Brand Review',
  approved: 'Approved',
  needs_revision: 'Needs Revision',
};

function PlatformIcon({ platform }: { platform: string }) {
  return <PlatformLogo platform={platform} size={14} />;
}

function stageBadgeStyle(stage: Stage): React.CSSProperties {
  if (stage === 'approved') return { background: 'rgba(16,185,129,0.15)', color: 'var(--success)' };
  if (stage === 'needs_revision') return { background: 'rgba(239,68,68,0.15)', color: 'var(--danger)' };
  if (stage === 'brand_review') return { background: 'rgba(99,102,241,0.15)', color: 'var(--accent)' };
  return { background: 'rgba(245,158,11,0.15)', color: 'var(--warning)' };
}

function stageBadgeLabel(stage: Stage): string {
  if (stage === 'approved') return 'Approved';
  if (stage === 'needs_revision') return 'Needs Revision';
  if (stage === 'brand_review') return 'With Brand';
  if (stage === 'agency_review') return 'Awaiting Agency';
  return 'Awaiting Agency';
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function ContentApproval({ user: _user }: Props) {
  const [submissions, setSubmissions] = useState<Submission[]>(DEMO_SUBMISSIONS);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selected, setSelected] = useState<Submission | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'all') return submissions;
    if (filter === 'approved') return submissions.filter(s => s.stage === 'approved');
    if (filter === 'needs_revision') return submissions.filter(s => s.stage === 'needs_revision');
    // pending = everything not approved or needs_revision
    return submissions.filter(
      s => s.stage !== 'approved' && s.stage !== 'needs_revision',
    );
  }, [submissions, filter]);

  // Sync selected with latest state
  const selectedLatest = selected
    ? submissions.find(s => s.id === selected.id) ?? null
    : null;

  function updateStage(id: string, stage: Stage) {
    setSubmissions(prev =>
      prev.map(s => (s.id === id ? { ...s, stage } : s)),
    );
    setSelected(prev => (prev?.id === id ? { ...prev, stage } : prev));
  }

  function markResubmitted(id: string) {
    updateStage(id, 'agency_review');
  }

  return (
    <div className="page-pad mobile-nav-pad">
      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <h1
          className="syne"
          style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}
        >
          Content Approval
        </h1>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          Review and approve creator submissions
        </p>
      </div>

      {/* Filter pills */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          marginBottom: 20,
          flexWrap: 'wrap',
        }}
      >
        {FILTER_PILLS.map(pill => (
          <button
            key={pill.key}
            onClick={() => setFilter(pill.key)}
            className="pill pressable"
            style={{
              background:
                filter === pill.key
                  ? 'var(--accent)'
                  : 'var(--bg-elevated)',
              color:
                filter === pill.key
                  ? '#fff'
                  : 'var(--text-secondary)',
              fontWeight: filter === pill.key ? 700 : 500,
              border: 'none',
              cursor: 'pointer',
              transition: 'background 0.18s, color 0.18s',
            }}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Submission list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <AnimatePresence mode="popLayout">
          {filtered.map(sub => (
            <motion.button
              key={sub.id}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="pressable card-border"
              onClick={() => setSelected(sub)}
              style={{
                width: '100%',
                textAlign: 'left',
                background: 'var(--bg-surface)',
                borderRadius: 14,
                overflow: 'hidden',
                padding: 0,
                cursor: 'pointer',
                border: 'none',
              }}
            >
              {/* Thumbnail strip */}
              <div
                style={{
                  height: 64,
                  background: sub.thumbnail_color,
                  width: '100%',
                  flexShrink: 0,
                }}
              />

              {/* Card body */}
              <div style={{ padding: '12px 14px' }}>
                {/* Top row */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 8,
                    marginBottom: 6,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <p
                      className="line-clamp-1"
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        marginBottom: 1,
                      }}
                    >
                      {sub.creator}
                    </p>
                    <p
                      className="line-clamp-1"
                      style={{ fontSize: 12, color: 'var(--text-secondary)' }}
                    >
                      {sub.brand} — {sub.campaign}
                    </p>
                  </div>
                  <ChevronRight size={16} style={{ color: 'var(--text-faint)', flexShrink: 0, marginTop: 2 }} />
                </div>

                {/* Bottom row */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  {/* Platform */}
                  <span
                    className="pill"
                    style={{
                      background: 'var(--bg-elevated)',
                      color: 'var(--text-secondary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 11,
                    }}
                  >
                    <PlatformIcon platform={sub.platform} />
                    {sub.platform.charAt(0).toUpperCase() + sub.platform.slice(1)}
                  </span>

                  {/* Stage badge */}
                  <span
                    className="pill"
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      ...stageBadgeStyle(sub.stage),
                    }}
                  >
                    {stageBadgeLabel(sub.stage)}
                  </span>

                  {/* Date */}
                  <span
                    style={{
                      fontSize: 11,
                      color: 'var(--text-faint)',
                      marginLeft: 'auto',
                    }}
                  >
                    {formatDate(sub.submitted_at)}
                  </span>
                </div>
              </div>
            </motion.button>
          ))}
        </AnimatePresence>

        {filtered.length === 0 && (
          <div
            style={{
              textAlign: 'center',
              padding: '48px 0',
              color: 'var(--text-faint)',
              fontSize: 14,
            }}
          >
            No submissions match this filter.
          </div>
        )}
      </div>

      {/* Detail BottomSheet */}
      <BottomSheet
        open={!!selectedLatest}
        onClose={() => setSelected(null)}
        snapPoints="full"
        title={selectedLatest?.campaign ?? undefined}
      >
        {selectedLatest && (
          <DetailView
            sub={selectedLatest}
            onApproveToAgency={() => updateStage(selectedLatest.id, 'agency_review')}
            onApproveToBrand={() => updateStage(selectedLatest.id, 'brand_review')}
            onMarkBrandApproved={() => updateStage(selectedLatest.id, 'approved')}
            onRequestRevision={() => updateStage(selectedLatest.id, 'needs_revision')}
            onMarkResubmitted={() => markResubmitted(selectedLatest.id)}
          />
        )}
      </BottomSheet>
    </div>
  );
}

interface DetailViewProps {
  sub: Submission;
  onApproveToAgency: () => void;
  onApproveToBrand: () => void;
  onMarkBrandApproved: () => void;
  onRequestRevision: () => void;
  onMarkResubmitted: () => void;
}

function DetailView({
  sub,
  onApproveToBrand,
  onMarkBrandApproved,
  onRequestRevision,
  onMarkResubmitted,
}: DetailViewProps) {
  const [checkText, setCheckText] = useState('');
  const [checkLoading, setCheckLoading] = useState(false);

  async function handlePreCheck() {
    setCheckLoading(true);
    setCheckText('');
    const dummyUser = { id: 'agency', full_name: 'Agency', role: 'admin' as const, username: 'agency', email: '', access_level: 'admin' as const };
    try {
      const res = await generateWithBrain(
        `Content approval pre-check for: Creator "${sub.creator}", brand "${sub.brand}", campaign "${sub.campaign}", platform ${sub.platform}. Caption: "${sub.caption ?? 'N/A'}". Creator notes: "${sub.notes ?? 'None'}". Check: (1) ASA disclosure compliance (#ad visibility), (2) brand safety flags, (3) any caption issues. Return a 3-item checklist with ✅ or ⚠️ per item.`,
        dummyUser
      );
      setCheckText(res.text);
    } catch {
      setCheckText('Unable to run pre-check.');
    } finally {
      setCheckLoading(false);
    }
  }

  const stageSteps: Stage[] = [
    'creator_submitted',
    'agency_review',
    'brand_review',
    'approved',
  ];

  const currentIdx =
    sub.stage === 'needs_revision'
      ? 1 // treat as stuck at agency_review for display
      : stageSteps.indexOf(sub.stage);

  return (
    <div style={{ paddingBottom: 120 }}>
      {/* Thumbnail strip */}
      <div
        style={{
          height: 80,
          background: sub.thumbnail_color,
          width: '100%',
        }}
      />

      {/* Info block */}
      <div style={{ padding: '16px 16px 0' }}>
        <p
          className="syne"
          style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 2 }}
        >
          {sub.creator}
        </p>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 2 }}>
          {sub.brand}
        </p>
        <p style={{ fontSize: 13, color: 'var(--text-faint)', marginBottom: 12 }}>
          {sub.campaign}
        </p>

        {/* Stage timeline */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 0,
            marginBottom: 20,
            overflowX: 'auto',
          }}
        >
          {stageSteps.map((step, i) => {
            const isCompleted = i < currentIdx;
            const isCurrent = i === currentIdx;
            const isRevision = sub.stage === 'needs_revision' && step === 'agency_review';

            let dotColor = 'var(--text-faint)';
            if (isRevision) dotColor = 'var(--danger)';
            else if (isCompleted || isCurrent) dotColor = 'var(--accent)';

            return (
              <div key={step} style={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1 }}>
                  <div
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: dotColor,
                      border: isCurrent || isRevision ? `2px solid ${dotColor}` : 'none',
                      boxShadow: isCurrent || isRevision ? `0 0 0 3px ${dotColor}33` : 'none',
                      flexShrink: 0,
                      marginBottom: 4,
                    }}
                  />
                  <span
                    style={{
                      fontSize: 9,
                      color: isCurrent || isRevision ? 'var(--text-primary)' : isCompleted ? 'var(--text-secondary)' : 'var(--text-faint)',
                      textAlign: 'center',
                      lineHeight: 1.2,
                      fontWeight: isCurrent ? 700 : 400,
                    }}
                  >
                    {STAGE_LABELS[step]}
                  </span>
                </div>
                {i < stageSteps.length - 1 && (
                  <div
                    style={{
                      height: 2,
                      flex: 0.4,
                      background: i < currentIdx ? 'var(--accent)' : 'var(--border)',
                      marginBottom: 16,
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Caption */}
      {sub.caption && (
        <div style={{ padding: '0 16px 12px' }}>
          <p className="ios-section-header">Caption</p>
          <div
            className="card-border"
            style={{
              background: 'var(--bg-surface)',
              borderRadius: 12,
              padding: '10px 12px',
            }}
          >
            <p style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.5 }}>
              {sub.caption}
            </p>
          </div>
        </div>
      )}

      {/* Notes */}
      {sub.notes && (
        <div style={{ padding: '0 16px 12px' }}>
          <p className="ios-section-header">Creator Notes</p>
          <div
            className="card-border"
            style={{
              background: 'var(--bg-surface)',
              borderRadius: 12,
              padding: '10px 12px',
            }}
          >
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {sub.notes}
            </p>
          </div>
        </div>
      )}

      {/* Revision note */}
      {sub.stage === 'needs_revision' && sub.revision_note && (
        <div style={{ padding: '0 16px 12px' }}>
          <p className="ios-section-header">Revision Required</p>
          <div
            style={{
              background: 'rgba(239,68,68,0.1)',
              border: '1px solid rgba(239,68,68,0.25)',
              borderRadius: 12,
              padding: '10px 12px',
              display: 'flex',
              gap: 8,
            }}
          >
            <AlertCircle size={16} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 1 }} />
            <p style={{ fontSize: 13, color: 'var(--danger)', lineHeight: 1.5 }}>
              {sub.revision_note}
            </p>
          </div>
        </div>
      )}

      {/* AI Pre-check */}
      <div style={{ padding: '0 16px 12px' }}>
        <div style={{ borderRadius: 14, padding: 14, background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={13} style={{ color: 'var(--accent)' }} />
              <span style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--text-faint)' }}>AI Pre-check</span>
            </div>
            <button
              onClick={handlePreCheck}
              disabled={checkLoading}
              style={{
                display: 'flex', alignItems: 'center', gap: 5,
                padding: '5px 10px', borderRadius: 8, fontSize: 11, fontWeight: 700,
                background: 'rgba(99,102,241,0.15)', color: '#6366f1',
                border: '1px solid rgba(99,102,241,0.25)',
                cursor: 'pointer', opacity: checkLoading ? 0.6 : 1,
                fontFamily: 'inherit',
              }}
            >
              <span>✦</span> {checkLoading ? 'Checking…' : checkText ? 'Re-check' : 'Run Check'}
            </button>
          </div>
          {checkLoading && !checkText && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {[1,2,3].map(i => <div key={i} className="animate-pulse" style={{ height: 11, borderRadius: 5, background: 'var(--bg-elevated)', width: `${75-i*10}%` }} />)}
            </div>
          )}
          {checkText ? (
            <div style={{ borderRadius: 10, padding: 10, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 7 }}>
                <div style={{ width: 16, height: 16, borderRadius: 4, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 8, fontWeight: 700, color: '#fff' }}>S</div>
                <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-secondary)' }}>Signal AI</span>
              </div>
              <p style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--text-primary)', whiteSpace: 'pre-wrap', margin: 0 }}>{checkText}</p>
            </div>
          ) : !checkLoading ? (
            <p style={{ fontSize: 11, color: 'var(--text-faint)', margin: 0 }}>Run an ASA compliance and brand safety check before approving.</p>
          ) : null}
        </div>
      </div>

      {/* Actions — sticky bottom */}
      <div
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          padding: '12px 16px 28px',
          background: 'var(--bg-base)',
          borderTop: '1px solid var(--border)',
          zIndex: 10,
        }}
      >
        {sub.stage === 'approved' && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '14px',
              background: 'rgba(16,185,129,0.12)',
              border: '1px solid rgba(16,185,129,0.3)',
              borderRadius: 12,
            }}
          >
            <CheckCircle size={18} style={{ color: 'var(--success)' }} />
            <span style={{ fontWeight: 700, color: 'var(--success)', fontSize: 14 }}>
              Content Approved
            </span>
          </div>
        )}

        {sub.stage === 'agency_review' && (
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              className="pressable"
              onClick={onRequestRevision}
              style={{
                flex: 1,
                padding: '13px 0',
                borderRadius: 12,
                border: '1.5px solid var(--danger)',
                background: 'transparent',
                color: 'var(--danger)',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              Request Revision
            </button>
            <button
              className="pressable"
              onClick={onApproveToBrand}
              style={{
                flex: 1,
                padding: '13px 0',
                borderRadius: 12,
                border: 'none',
                background: 'var(--accent)',
                color: '#fff',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              Approve to Brand
            </button>
          </div>
        )}

        {sub.stage === 'brand_review' && (
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              className="pressable"
              onClick={onRequestRevision}
              style={{
                flex: 1,
                padding: '13px 0',
                borderRadius: 12,
                border: '1.5px solid var(--danger)',
                background: 'transparent',
                color: 'var(--danger)',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              Request Revision
            </button>
            <button
              className="pressable"
              onClick={onMarkBrandApproved}
              style={{
                flex: 1,
                padding: '13px 0',
                borderRadius: 12,
                border: 'none',
                background: 'var(--success)',
                color: '#fff',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              Brand Approved
            </button>
          </div>
        )}

        {sub.stage === 'needs_revision' && (
          <button
            className="pressable"
            onClick={onMarkResubmitted}
            style={{
              width: '100%',
              padding: '13px 0',
              borderRadius: 12,
              border: 'none',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <RotateCcw size={16} />
            Mark as Resubmitted
          </button>
        )}

        {sub.stage === 'creator_submitted' && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '14px',
              background: 'rgba(245,158,11,0.1)',
              border: '1px solid rgba(245,158,11,0.25)',
              borderRadius: 12,
            }}
          >
            <Clock size={16} style={{ color: 'var(--warning)' }} />
            <span style={{ fontWeight: 600, color: 'var(--warning)', fontSize: 14 }}>
              Awaiting Agency Review
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
