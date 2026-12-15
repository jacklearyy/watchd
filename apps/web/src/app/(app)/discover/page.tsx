import type { Metadata } from "next";
import { DiscoverSearch } from "./discover-search";

export const metadata: Metadata = { title: "Discover" };

export default function DiscoverPage() {
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Discover</h1>
      <p className="mb-6 text-sm text-muted">
        Search movies, TV shows, anime, books and manga. Trending and recommendations arrive in Phase 4.
      </p>
      <DiscoverSearch />
    </div>
  );
}
