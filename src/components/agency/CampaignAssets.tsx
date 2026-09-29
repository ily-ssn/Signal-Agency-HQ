/**
 * Campaign logo and files, in the campaign workspace (063).
 *
 * The logo shows on the creator's opportunity card and page. Files are
 * private: staff see them all; switch "Show creators" on for a file creators
 * should have (a brief, a moodboard) and it appears on the opportunity page
 * for creators who can see this campaign.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, FileText, ImagePlus, Loader2, Trash2, Upload } from 'lucide-react';
import type { Profile } from '../../types';
import {
  FILE_KINDS, campaignFileUrl, deleteCampaignFile, fileSize, listCampaignFiles, setCampaignLogo, setFileShared, uploadCampaignFile,
  type CampaignFile, type FileKind,
} from '../../lib/campaignFiles';
import { t } from '../../lib/i18n';
import { Card } from '../shared/ui';
import { toast } from '../shared/Toaster';
import { confirmAction } from '../shared/Confirm';

const chip = (on = false): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 34, padding: '0 12px', borderRadius: 'var(--r-pill)', cursor: 'pointer',
  border: '1px solid var(--border)', background: on ? 'var(--accent-dim)' : 'transparent', color: on ? 'var(--accent-text)' : 'var(--text-secondary)',
  fontFamily: 'inherit', fontSize: 13, fontWeight: 700,
});

export default function CampaignAssets({ opportunityId, user, logoUrl, brandName }: { opportunityId: string; user: Profile; logoUrl?: string | null; brandName?: string | null }) {
  const [logo, setLogo] = useState<string | null>(logoUrl ?? null);
  const [files, setFiles] = useState<CampaignFile[]>([]);
  const [kind, setKind] = useState<FileKind>('brief');
  const [busy, setBusy] = useState<'logo' | 'file' | null>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(() => { void listCampaignFiles(opportunityId).then(setFiles); }, [opportunityId]);
  useEffect(load, [load]);
  useEffect(() => setLogo(logoUrl ?? null), [logoUrl]);

  async function pickLogo(f: File | null) {
    setBusy('logo');
    const r = await setCampaignLogo(user.id, opportunityId, f);
    setBusy(null);
    if (!r.ok) { toast(r.error ?? t('That logo couldn’t be saved.'), 'error'); return; }
    setLogo(r.url ?? null);
    toast(f ? t('Logo updated — creators see it on the opportunity') : t('Logo removed'), 'ok');
  }

  async function addFiles(list: FileList | null) {
    if (!list?.length) return;
    setBusy('file');
    for (const f of Array.from(list)) {
      const r = await uploadCampaignFile(user.id, opportunityId, f, kind);
      if (!r.ok) toast(`${f.name}: ${r.error}`, 'error');
    }
    setBusy(null);
    load();
  }

  async function open(f: CampaignFile) {
    const url = await campaignFileUrl(f.path);
    if (url) window.open(url, '_blank', 'noopener,noreferrer'); else toast(t('That file couldn’t be opened.'), 'error');
  }

  return (
    <Card>
      <div style={{ display: 'grid', gap: 'var(--s-4)' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>{t('Logo & files')}</h3>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            {t('Files are private. Switch on “Show creators” for anything creators should see on the opportunity.')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <div style={{ width: 64, height: 64, borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
            {logo ? <img src={logo} alt={t('Campaign logo')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : <span style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-faint)' }}>{(brandName ?? '?').charAt(0).toUpperCase()}</span>}
          </div>
          <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden
            onChange={e => { void pickLogo(e.target.files?.[0] ?? null); e.target.value = ''; }} />
          <button type="button" style={chip()} onClick={() => logoInput.current?.click()} disabled={busy === 'logo'}>
            {busy === 'logo' ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} {logo ? t('Change logo') : t('Add logo')}
          </button>
          {logo && <button type="button" style={chip()} onClick={() => void pickLogo(null)} disabled={busy === 'logo'}>{t('Remove')}</button>}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <select aria-label={t('File type')} value={kind} onChange={e => setKind(e.target.value as FileKind)}
            style={{ minHeight: 36, padding: '0 10px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontFamily: 'inherit', fontSize: 13 }}>
            {FILE_KINDS.map(k => <option key={k.id} value={k.id}>{t(k.label)}</option>)}
          </select>
          <input ref={fileInput} type="file" multiple hidden onChange={e => { void addFiles(e.target.files); e.target.value = ''; }} />
          <button type="button" style={chip(true)} onClick={() => fileInput.current?.click()} disabled={busy === 'file'}>
            {busy === 'file' ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} {t('Upload files')}
          </button>
          <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>{t('Up to 25MB each')}</span>
        </div>

        {files.length > 0 && (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
            {files.map(f => (
              <li key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', flexWrap: 'wrap' }}>
                <FileText size={16} aria-hidden style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
                <button type="button" onClick={() => void open(f)} style={{ flex: 1, minWidth: 140, textAlign: 'start', background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--text-primary)', fontFamily: 'inherit', fontSize: 13.5, fontWeight: 700 }}>
                  {f.name}
                  <span style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--text-faint)' }}>
                    {t(FILE_KINDS.find(k => k.id === f.kind)?.label ?? 'Other')} · {fileSize(f.size_bytes)}
                  </span>
                </button>
                <button type="button" aria-pressed={f.visible_to_creators} style={chip(f.visible_to_creators)}
                  onClick={() => void setFileShared(f.id, !f.visible_to_creators).then(ok => ok ? load() : toast(t('That didn’t save.'), 'error'))}>
                  {f.visible_to_creators ? <Eye size={13} /> : <EyeOff size={13} />} {f.visible_to_creators ? t('Creators can see') : t('Show creators')}
                </button>
                <button type="button" aria-label={t('Delete {name}', { name: f.name })} style={{ ...chip(), padding: '0 10px' }}
                  onClick={() => void confirmAction({ title: t('Delete {name}?', { name: f.name }), confirmLabel: t('Delete'), danger: true }).then(yes => { if (yes) void deleteCampaignFile(f).then(ok => ok ? load() : toast(t('That didn’t delete.'), 'error')); })}>
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

/** For creators: the files Signal shared on this campaign. */
export function SharedCampaignFiles({ opportunityId }: { opportunityId: string }) {
  const [files, setFiles] = useState<CampaignFile[]>([]);
  useEffect(() => { void listCampaignFiles(opportunityId).then(fs => setFiles(fs.filter(f => f.visible_to_creators))); }, [opportunityId]);
  if (!files.length) return null;
  return (
    <section aria-label={t('Files from Signal')} style={{ display: 'grid', gap: 8, padding: '20px 22px', borderRadius: 'var(--r-card)', border: '1px solid var(--border)', background: 'var(--surface-card)' }}>
      <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>{t('Files from Signal')}</h3>
      {files.map(f => (
        <button key={f.id} type="button" onClick={() => void campaignFileUrl(f.path).then(u => u ? window.open(u, '_blank', 'noopener,noreferrer') : toast(t('That file couldn’t be opened.'), 'error'))}
          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)', cursor: 'pointer', textAlign: 'start', fontFamily: 'inherit', color: 'var(--text-primary)' }}>
          <FileText size={16} aria-hidden style={{ color: 'var(--accent-text)' }} />
          <span style={{ flex: 1, fontSize: 13.5, fontWeight: 700 }}>{f.name}</span>
          <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>{t(FILE_KINDS.find(k => k.id === f.kind)?.label ?? 'Other')}</span>
        </button>
      ))}
    </section>
  );
}
