import { Upload } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ImportWizard } from "./import-wizard";

export const metadata: Metadata = { title: "Import" };

export default async function ImportPage() {
  if (!isSupabaseConfigured) return <EmptyState icon={Upload} title="Connect Supabase to import" description="Add your Supabase keys to apps/web/.env.local, then sign in." />;
  await requireUser("/import");
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Import" description="Bring your history over from another service. Nothing is saved until you confirm the preview." />
      <ImportWizard />
    </div>
  );
}
