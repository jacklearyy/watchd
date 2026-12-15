/** Media items are addressed as /media/{source}/{externalId}; manual items use source "manual" and their own id. */
export type MediaRef = { source: string; external_id: string };

export function mediaHref(refs: MediaRef[] | null | undefined, mediaId?: string): string {
  const ext = refs?.find((r) => r.source !== "manual") ?? refs?.[0];
  if (ext) return `/media/${ext.source}/${encodeURIComponent(ext.external_id)}`;
  return mediaId ? `/media/manual/${mediaId}` : "#";
}
