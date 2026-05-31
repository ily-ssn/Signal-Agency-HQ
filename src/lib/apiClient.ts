const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';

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
      headers: { 'content-type': 'application/json' },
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
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    if (!res.ok) return [];
    const data = await res.json() as { videos?: YouTubeVideo[]; status?: string };
    return data.videos ?? [];
  } catch {
    return [];
  }
}
