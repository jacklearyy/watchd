"use client";

import { ListPlus } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { addToList } from "@/actions/lists";
import { Button } from "@/components/ui/button";

/** "Add to list" menu for a title. */
export function ListPicker({ lists, media }: { lists: { id: string; name: string; has: boolean }[]; media: { mediaId?: string; source?: string; externalId?: string } }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="inline-flex items-center gap-2">
      <Menu.Root>
        <Menu.Trigger asChild>
          <Button variant="secondary" disabled={pending}><ListPlus aria-hidden /> Add to list</Button>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content align="start" sideOffset={6} className="z-50 min-w-52 rounded-lg border border-border bg-surface p-1 shadow-xl">
            {lists.length === 0 && <p className="px-3 py-2 text-sm text-muted">No lists yet.</p>}
            {lists.map((l) => (
              <Menu.Item
                key={l.id}
                disabled={l.has}
                onSelect={() =>
                  start(async () => {
                    const r = await addToList(l.id, media);
                    setMsg(r.error ?? `Added to ${l.name}`);
                  })
                }
                className="cursor-pointer rounded-md px-3 py-2 text-sm outline-none data-[disabled]:cursor-default data-[disabled]:text-muted data-[highlighted]:bg-surface-raised"
              >
                {l.name} {l.has && <span className="text-xs">· added</span>}
              </Menu.Item>
            ))}
            <Menu.Separator className="my-1 h-px bg-border" />
            <Menu.Item asChild>
              <Link href="/lists/new" className="block rounded-md px-3 py-2 text-sm text-accent outline-none data-[highlighted]:bg-surface-raised">New list…</Link>
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      {msg && <span role="status" className="text-xs text-muted">{msg}</span>}
    </div>
  );
}
