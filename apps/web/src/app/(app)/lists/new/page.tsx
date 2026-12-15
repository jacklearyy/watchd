import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { ListForm } from "../list-form";

export const metadata: Metadata = { title: "New list" };

export default async function NewListPage() {
  await requireUser("/lists/new");
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="New list" />
      <Card className="p-5"><ListForm /></Card>
    </div>
  );
}
