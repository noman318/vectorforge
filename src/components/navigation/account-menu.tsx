"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, LogOut } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useUploadStore } from "@/features/upload/store/upload.store";

/** Signed-in user and sign-out button for the workspace sidebar. */
export function AccountMenu({ isCollapsed }: { isCollapsed: boolean }) {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    await authClient.signOut();
    // Drop the previous user's in-browser upload list.
    useUploadStore.getState().reset();
    router.replace("/sign-in");
    router.refresh();
  }

  const email = session?.user.email;

  return (
    <div className="flex items-center gap-2 px-2.5 py-1">
      {!isCollapsed && (
        <p className="hidden min-w-0 flex-1 truncate text-xs text-vf-text-secondary md:block" title={email}>
          {email ?? " "}
        </p>
      )}
      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        aria-label="Sign out"
        title="Sign out"
        className="flex size-8 shrink-0 items-center justify-center rounded-vf-sm text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent disabled:opacity-60"
      >
        {signingOut ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <LogOut aria-hidden className="size-4" />}
      </button>
    </div>
  );
}
