import { supabase } from './supabaseClient';

const API_BASE = import.meta.env.VITE_API_URL || '';

async function requestHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Authentication required');
  return { 'content-type': 'application/json', Authorization: `Bearer ${session.access_token}` };
}

export interface TavilyResult {
  title: string;
  content: string;
  url: string;
  published_date?: string;
}

export interface YouTubeVideo {
  videoId: string;
  title: string;
  description: string;
  channelTitle: string;
  thumbnail: string;
}

export async function tavilySearch(query: string): Promise<TavilyResult[]> {
  try {
    const res = await fetch(`${API_BASE}/api/tavily/search`, {
      method: 'POST',
      headers: await requestHeaders(),
      body: JSON.stringify({ query }),
    });
    if (!res.ok) return [];
    const data = await res.json() as { results?: TavilyResult[]; status?: string };
    return data.results ?? [];
  } catch {
    return [];
  }
}

export async function youtubeSearch(query: string): Promise<YouTubeVideo[]> {
  try {
    const res = await fetch(`${API_BASE}/api/youtube/search`, {
      method: 'POST',
      headers: await requestHeaders(),
      body: JSON.stringify({ query }),
    });
    if (!res.ok) return [];
    const data = await res.json() as { videos?: YouTubeVideo[]; status?: string };
    return data.videos ?? [];
  } catch {
    return [];
  }
}
