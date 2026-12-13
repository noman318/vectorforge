"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import {
  connectFigma,
  disconnectFigma,
  fetchFigmaStatus,
  type FigmaStatus,
} from "@/features/figma/figma.service";

type ViewState = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; status: FigmaStatus };

const button =
  "inline-flex h-9 items-center gap-2 rounded-vf-sm px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent disabled:opacity-60";

/** Settings section for connecting a Figma personal access token. */
export function FigmaConnection() {
  const [view, setView] = useState<ViewState>({ kind: "loading" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tokenId = useId();

  useEffect(() => {
    let active = true;
    void fetchFigmaStatus().then((result) => {
      if (!active) return;
      setView(result.ok ? { kind: "ready", status: result.data } : { kind: "error", message: result.error.message });
    });
    return () => {
      active = false;
    };
  }, []);

  async function onConnect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const token = String(new FormData(form).get("token") ?? "");
    setPending(true);
    setError(null);
    const result = await connectFigma(token);
    setPending(false);
    if (result.ok) {
      form.reset();
      setView({ kind: "ready", status: result.data });
    } else {
      setError(result.error.message);
    }
  }

  async function onDisconnect() {
    setPending(true);
    const result = await disconnectFigma();
    setPending(false);
    if (result.ok) setView({ kind: "ready", status: { available: true, connected: false } });
    else setError(result.error.message);
  }

  return (
    <section data-tour="settings-figma" className="grid gap-4 border-t border-vf-border py-6 md:grid-cols-[14rem_1fr] md:gap-8">
      <div>
        <h2 className="text-sm font-medium">Figma</h2>
        <p className="mt-1 text-xs text-vf-text-secondary">
          Import frames from Figma files by link. Local .fig files cannot be imported.
        </p>
      </div>

      <div className="flex flex-col gap-3 text-sm">
        {view.kind === "loading" && (
          <p className="flex items-center gap-2 text-vf-text-secondary">
            <Loader2 aria-hidden className="size-4 animate-spin" /> Checking connection
          </p>
        )}
        {view.kind === "error" && <p className="text-vf-danger">{view.message}</p>}
        {view.kind === "ready" && !view.status.available && (
          <p className="text-vf-text-secondary">The Figma integration is not configured on this server.</p>
        )}

        {view.kind === "ready" && view.status.available && view.status.connected && (
          <div className="flex flex-wrap items-center gap-3">
            <p>
              Connected as <span className="font-medium">{view.status.handle}</span>
            </p>
            <button
              type="button"
              onClick={onDisconnect}
              disabled={pending}
              className={`${button} border border-vf-border text-vf-text-secondary hover:bg-vf-surface-muted hover:text-vf-text`}
            >
              {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
              Disconnect
            </button>
          </div>
        )}

        {view.kind === "ready" && view.status.available && !view.status.connected && (
          <form onSubmit={onConnect} className="flex flex-col gap-2">
            <label htmlFor={tokenId} className="font-medium">
              Personal access token
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id={tokenId}
                name="token"
                type="password"
                required
                autoComplete="off"
                spellCheck={false}
                className="h-9 min-w-0 flex-1 rounded-vf-sm border border-vf-border bg-vf-surface px-2.5 font-mono text-xs focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent"
              />
              <button type="submit" disabled={pending} className={`${button} bg-vf-accent text-vf-on-accent hover:bg-vf-accent-hover`}>
                {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
                Connect
              </button>
            </div>
            <p className="text-xs text-vf-text-tertiary">
              Create a token with read access to file content in Figma under Settings → Security.{" "}
              <a
                href="https://help.figma.com/hc/en-us/articles/8085703771159-Manage-personal-access-tokens"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-vf-accent hover:text-vf-accent-hover"
              >
                How to create one <ExternalLink aria-hidden className="size-3" />
              </a>
              . The token is stored encrypted and never shown again.
            </p>
          </form>
        )}

        {error && (
          <p role="alert" className="text-vf-danger">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
