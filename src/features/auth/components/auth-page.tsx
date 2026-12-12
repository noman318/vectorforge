import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "@/features/auth/components/auth-form";

/** Shared layout for the sign-in and sign-up pages. */
export function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <Link href="/" className="text-sm font-semibold tracking-tight">
          VectorForge
        </Link>
        <h1 className="mt-6 text-xl font-semibold">
          {mode === "sign-in" ? "Sign in" : "Create your account"}
        </h1>
        <p className="mt-1 text-sm text-vf-text-secondary">
          {mode === "sign-in"
            ? "Your conversions and settings are private to your account."
            : "Accounts keep your conversions private. No payment details needed."}
        </p>
        <div className="mt-6 rounded-vf-md border border-vf-border bg-vf-surface p-5 shadow-vf-panel">
          {/* The form reads ?next=, which is request data under Cache Components. */}
          <Suspense fallback={<div className="h-56" />}>
            <AuthForm mode={mode} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
