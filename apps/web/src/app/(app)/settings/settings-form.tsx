"use client";

import { useActionState } from "react";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import type { Profile } from "@/lib/profile";
import { saveSettings, type SettingsState } from "./actions";

const selectClass = "h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Visibility({ name, label, value }: { name: string; label: string; value: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <select id={name} name={name} defaultValue={value} className={selectClass}>
        <option value="public">Public</option>
        <option value="private">Private</option>
      </select>
    </div>
  );
}

export function SettingsForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveSettings, {});
  return (
    <form action={action} className="space-y-6">
      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Profile</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="username">Username</Label>
            <Input id="username" name="username" defaultValue={profile.username} required pattern="[a-z0-9_]{3,30}" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="display_name">Display name</Label>
            <Input id="display_name" name="display_name" defaultValue={profile.display_name ?? ""} maxLength={60} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bio">Bio</Label>
          <textarea id="bio" name="bio" defaultValue={profile.bio ?? ""} maxLength={1000} rows={4} className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="favourite_genres">Favourite genres</Label>
          <Input id="favourite_genres" name="favourite_genres" defaultValue={profile.favourite_genres.join(", ")} placeholder="Horror, Slice of Life, Fantasy" />
          <p className="text-xs text-muted">Separate with commas, up to 12.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="avatar">Profile picture</Label>
            <Input id="avatar" name="avatar" type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="py-1.5" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="banner">Profile banner</Label>
            <Input id="banner" name="banner" type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="py-1.5" />
          </div>
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Privacy</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Visibility name="profile_visibility" label="Profile" value={profile.profile_visibility} />
          <Visibility name="library_visibility" label="Library and lists" value={profile.library_visibility} />
          <Visibility name="reviews_visibility" label="Reviews" value={profile.reviews_visibility} />
          <Visibility name="activity_visibility" label="Activity" value={profile.activity_visibility} />
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">Display</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="default_library_view">Default library view</Label>
            <select id="default_library_view" name="default_library_view" defaultValue={profile.default_library_view} className={selectClass}>
              <option value="grid">Poster grid</option>
              <option value="list">Detailed list</option>
              <option value="table">Compact table</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <span className="text-sm font-medium">Theme</span>
            <div className="w-fit rounded-lg border border-border"><ThemeToggle /></div>
          </div>
        </div>
      </Card>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save settings"}</Button>
        <span role="status" className="text-sm">
          {state.error ? <span className="text-danger">{state.error}</span> : state.ok ? <span className="text-muted">Saved</span> : null}
        </span>
      </div>
    </form>
  );
}
