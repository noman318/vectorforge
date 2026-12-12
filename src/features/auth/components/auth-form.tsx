"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";

/** Only same-site paths are allowed as a post-login destination. */
function safeNext(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")
    ? value
    : "/convert";
}

const inputClass =
  "mt-1 block h-9 w-full rounded-vf-sm border border-vf-border bg-vf-surface px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const ids = { name: useId(), email: useId(), password: useId() };
  const isSignUp = mode === "sign-up";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    setPending(true);
    setError(null);

    const result = isSignUp
      ? await authClient.signUp.email({ email, password, name: String(data.get("name") ?? "").trim() || email })
      : await authClient.signIn.email({ email, password });

    if (result.error) {
      setPending(false);
      setError(
        result.error.status === 429
          ? "Too many attempts. Wait a minute and try again."
          : (result.error.message ?? "Something went wrong. Try again."),
      );
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate={false}>
      {isSignUp && (
        <div>
          <label htmlFor={ids.name} className="text-sm font-medium">
            Name
          </label>
          <input id={ids.name} name="name" autoComplete="name" maxLength={100} className={inputClass} />
        </div>
      )}
      <div>
        <label htmlFor={ids.email} className="text-sm font-medium">
          Email
        </label>
        <input id={ids.email} name="email" type="email" required autoComplete="email" className={inputClass} />
      </div>
      <div>
        <label htmlFor={ids.password} className="text-sm font-medium">
          Password
        </label>
        <input
          id={ids.password}
          name="password"
          type="password"
          required
          minLength={isSignUp ? 10 : undefined}
          maxLength={128}
          autoComplete={isSignUp ? "new-password" : "current-password"}
          className={inputClass}
        />
        {isSignUp && <p className="mt-1 text-xs text-vf-text-tertiary">At least 10 characters.</p>}
      </div>

      {error && (
        <p role="alert" className="text-sm text-vf-danger">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-9 items-center justify-center gap-2 rounded-vf-sm bg-vf-accent px-4 text-sm font-medium text-vf-on-accent transition-colors hover:bg-vf-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent disabled:opacity-60"
      >
        {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
        {isSignUp ? "Create account" : "Sign in"}
      </button>

      <p className="text-center text-sm text-vf-text-secondary">
        {isSignUp ? "Already have an account? " : "New to VectorForge? "}
        <Link
          href={`${isSignUp ? "/sign-in" : "/sign-up"}?next=${encodeURIComponent(next)}`}
          className="font-medium text-vf-accent hover:text-vf-accent-hover"
        >
          {isSignUp ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
