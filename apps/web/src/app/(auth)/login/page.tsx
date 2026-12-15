import type { Metadata } from "next";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, deleted } = await searchParams;
  return (
    <>
      {deleted === "1" && (
        <p role="status" className="mb-4 rounded-lg border border-border bg-surface px-3 py-2 text-center text-sm text-muted">
          Your account and its data have been deleted.
        </p>
      )}
      <AuthForm mode="login" next={typeof next === "string" ? next : "/"} />
    </>
  );
}
