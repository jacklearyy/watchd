"use client";

import { useActionState } from "react";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import type { Profile } from "@/lib/profile";
import { saveSettings, type SettingsState } from "./actions";

const selectClass = "h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const ACCENTS = [
  { key: "amber", label: "Amber", swatch: "#f5a524" },
  { key: "rose", label: "Rose", swatch: "#fb6f92" },
  { key: "emerald", label: "Emerald", swatch: "#34d399" },
  { key: "sky", label: "Sky", swatch: "#38bdf8" },
  { key: "violet", label: "Violet", swatch: "#a78bfa" },
  { key: "lime", label: "Lime", swatch: "#a3e635" },
];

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
            <p className="text-xs text-muted">Saved on this device.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="date_format">Date format</Label>
            <select id="date_format" name="date_format" defaultValue={profile.date_format} className={selectClass}>
              <option value="d MMM yyyy">15 Dec 2026</option>
              <option value="dd/MM/yyyy">15/12/2026</option>
              <option value="yyyy-MM-dd">2026-12-15</option>
              <option value="MMM d, yyyy">Dec 15, 2026</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="time_format">Time format</Label>
            <select id="time_format" name="time_format" defaultValue={profile.time_format} className={selectClass}>
              <option value="12h">12-hour (3:30 pm)</option>
              <option value="24h">24-hour (15:30)</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="week_starts_on">Weeks start on</Label>
            <select id="week_starts_on" name="week_starts_on" defaultValue={String(profile.week_starts_on)} className={selectClass}>
              <option value="1">Monday</option>
              <option value="0">Sunday</option>
            </select>
          </div>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Accent colour</legend>
          <div className="flex flex-wrap gap-2">
            {ACCENTS.map((a) => (
              <label key={a.key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm has-[:checked]:border-foreground">
                <input type="radio" name="accent_colour" value={a.key} defaultChecked={profile.accent_colour === a.key} className="sr-only" />
                <span className="size-4 rounded-full" style={{ background: a.swatch }} aria-hidden />
                {a.label}
              </label>
            ))}
          </div>
        </fieldset>
      </Card>

      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">Notifications</h2>
        <p className="text-sm text-muted">Shown in the app. Email delivery isn&apos;t set up yet, so these control in-app reminders only.</p>
        {([
          ["releases", "New episodes and releases for titles I track"],
          ["goals", "Goal progress and deadlines"],
          ["weekly_summary", "Weekly summary of what I watched and read"],
        ] as const).map(([k, label]) => (
          <label key={k} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name={`notify_${k}`} defaultChecked={profile.notification_prefs?.[k]} className="size-4 accent-[var(--accent)]" /> {label}
          </label>
        ))}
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
