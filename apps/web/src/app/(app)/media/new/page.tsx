import { isMediaType } from "@watchd/core";
import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { ManualForm } from "./manual-form";

export const metadata: Metadata = { title: "Add a title manually" };

export default async function NewMediaPage({ searchParams }: PageProps<"/media/new">) {
  await requireUser("/media/new");
  const sp = await searchParams;
  const type = isMediaType(sp.type) ? sp.type : "movie";
  const title = typeof sp.title === "string" ? sp.title.slice(0, 300) : "";
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Add a title manually" description="For anything the external databases don't have. Only you can see and edit titles you create." />
      <ManualForm defaultType={type} defaultTitle={title} />
    </div>
  );
}
