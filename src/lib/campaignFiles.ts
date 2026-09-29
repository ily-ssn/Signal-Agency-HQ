/**
 * Campaign logo and files (063).
 *
 * Logo: uploaded like any Signal image (public avatars bucket, the uploader's
 * own folder) and set with set_campaign_logo() — the database only accepts
 * images Signal stores.
 * Files: a PRIVATE bucket. Staff upload and manage; a file marked for
 * creators can be opened by a creator only while that campaign is open to
 * them. Links are signed and last five minutes.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { uploadProfileImage } from './uploadImage';
import { t, tk } from './i18n';
import { friendlyDbError } from './dbErrors';

export type FileKind = 'brief' | 'moodboard' | 'product' | 'guidelines' | 'other';
export const FILE_KINDS: { id: FileKind; label: string }[] = [
  { id: 'brief', label: tk('Brief') }, { id: 'moodboard', label: tk('Moodboard') },
  { id: 'product', label: tk('Product') }, { id: 'guidelines', label: tk('Guidelines') }, { id: 'other', label: tk('Other') },
];
export interface CampaignFile { id: string; opportunity_id: string; path: string; name: string; mime_type: string | null; size_bytes: number | null; kind: FileKind; visible_to_creators: boolean; created_at: string }

const BUCKET = 'campaign-files';
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export async function setCampaignLogo(userId: string, opportunityId: string, file: File | null): Promise<{ ok: boolean; url?: string | null; error?: string }> {
  let url: string | null = null;
  if (file) {
    const up = await uploadProfileImage(userId, file, 'campaign');
    if (!up.ok) return { ok: false, error: up.error };
    url = up.url ?? null;
  }
  const { error } = await supabase.rpc('set_campaign_logo', { p_opportunity: opportunityId, p_url: url });
  if (error) return { ok: false, error: friendlyDbError(error.message, t('That logo couldn’t be saved.')) };
  return { ok: true, url };
}

export async function listCampaignFiles(opportunityId: string): Promise<CampaignFile[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.from('campaign_files').select('*').eq('opportunity_id', opportunityId).order('created_at', { ascending: false });
  if (error) { console.error('[campaign files] list:', error.message); return []; }
  return (data ?? []) as CampaignFile[];
}

/** A safe stored name: keeps the extension, drops anything odd. */
export function storedName(name: string, now = Date.now()): string {
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) : '';
  const base = (dot > 0 ? name.slice(0, dot) : name).normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'file';
  return `${now}-${base}${ext ? `.${ext}` : ''}`;
}

export async function uploadCampaignFile(userId: string, opportunityId: string, file: File, kind: FileKind): Promise<{ ok: boolean; error?: string }> {
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: t('Files must be under 25MB.') };
  const path = `${opportunityId}/${storedName(file.name)}`;
  const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined });
  if (up.error) {
    console.error('[campaign files] upload:', up.error.message);
    return { ok: false, error: /bucket/i.test(up.error.message) ? t('File storage isn’t set up yet — run the latest SQL.') : friendlyDbError(up.error.message, t('That file didn’t upload. Try again.')) };
  }
  const { error } = await supabase.from('campaign_files').insert({
    opportunity_id: opportunityId, path, name: file.name.slice(0, 200), mime_type: file.type || null,
    size_bytes: file.size, kind, uploaded_by: userId,
  });
  if (error) { await supabase.storage.from(BUCKET).remove([path]); return { ok: false, error: friendlyDbError(error.message, t('That file didn’t save. Try again.')) }; }
  return { ok: true };
}

export async function setFileShared(id: string, shared: boolean): Promise<boolean> {
  const { error } = await supabase.from('campaign_files').update({ visible_to_creators: shared }).eq('id', id);
  return !error;
}

export async function deleteCampaignFile(f: CampaignFile): Promise<boolean> {
  const { error } = await supabase.from('campaign_files').delete().eq('id', f.id);
  if (error) return false;
  await supabase.storage.from(BUCKET).remove([f.path]);
  return true;
}

export async function campaignFileUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
  if (error) { console.error('[campaign files] link:', error.message); return null; }
  return data?.signedUrl ?? null;
}

export function fileSize(bytes: number | null): string {
  if (!bytes && bytes !== 0) return '';
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
