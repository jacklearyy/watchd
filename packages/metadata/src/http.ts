import { MetadataError, type FetchOptions } from "./types";

/** Fetch JSON with one retry on 429/5xx, honouring Retry-After (capped at 5s). */
export async function fetchJson<T>(url: string, init: RequestInit, opts: FetchOptions = {}): Promise<T> {
  const f = opts.fetch ?? fetch;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await f(url, { ...opts.init, ...init, headers: { Accept: "application/json", ...init.headers } });
    } catch (e) {
      throw new MetadataError(`Network error contacting ${new URL(url).host}`, 503);
    }
    if (res.ok) return (await res.json()) as T;
    const retryAfter = Number(res.headers.get("retry-after")) || undefined;
    if ((res.status === 429 || res.status >= 500) && attempt === 0) {
      await new Promise((r) => setTimeout(r, Math.min((retryAfter ?? 1) * 1000, 5000)));
      continue;
    }
    throw new MetadataError(`${new URL(url).host} responded ${res.status}`, res.status, retryAfter);
  }
}

export function yearOf(date: string | null | undefined): number | null {
  const y = date ? Number.parseInt(date.slice(0, 4), 10) : NaN;
  return Number.isFinite(y) ? y : null;
}

export function stripHtml(s: string | null | undefined): string | null {
  if (!s) return null;
  return s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/\n{3,}/g, "\n\n").trim() || null;
}
