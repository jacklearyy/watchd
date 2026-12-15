import type { LibraryStatus, MediaType } from "@watchd/core";
import { config } from "./config";
import { supabase } from "./supabase";

export interface MediaSummary {
  source: string;
  externalId: string;
  type: MediaType;
  title: string;
  year: number | null;
  posterUrl: string | null;
  synopsis: string | null;
}

export interface MediaDetails extends MediaSummary {
  altTitles: string[];
  backdropUrl: string | null;
  releaseDate: string | null;
  genres: string[];
  runtimeMinutes: number | null;
  episodeCount: number | null;
  chapterCount: number | null;
  pageCount: number | null;
  status: string | null;
  communityRating: number | null;
  credits: { name: string; role: string }[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${config.apiUrl}${path}`, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}

export const api = {
  search: (q: string, type: MediaType, signal?: AbortSignal) =>
    request<{ results: MediaSummary[] }>(`/api/search?type=${type}&q=${encodeURIComponent(q)}`, { signal }).then((r) => r.results),

  media: (source: string, id: string) =>
    request<{ media: MediaDetails }>(`/api/media/${source}/${encodeURIComponent(id)}`).then((r) => r.media),

  async saveToLibrary(source: string, externalId: string, status: LibraryStatus) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("Sign in to add to your library.");
    return request<{ ok: true }>("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ source, externalId, status }),
    });
  },
};
