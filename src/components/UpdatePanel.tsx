/** Desktop update cards and the Settings > Updates page. Renders nothing in the browser version. */
import React, { useEffect, useState } from "react";

export interface UpdateState {
  current: string;
  state: string;
  checking?: boolean;
  lastCheckedAt?: number;
  source?: string;
  error?: string;
  detail?: string;
  autoDownload: boolean;
  checkOnStart?: boolean;
  prerelease?: boolean;
  laterVersion?: string;
  /** set only while a newer release is on offer */
  update?: {
    latest: string;
    notes?: string;
    releasePage?: string;
    warning?: string;
    asset?: { sizeBytes?: number; sha256?: string } | null;
  } | null;
  download: { state: string; version?: string; percent?: number; downloaded?: number; total?: number; error?: string; retryInSeconds?: number };
}

export interface UpdateApi {
  getState(): Promise<UpdateState>;
  onState(callback: (s: UpdateState) => void): () => void;
  check(): Promise<unknown>;
  download(): Promise<unknown>;
  cancel(): Promise<unknown>;
  install(): Promise<{ ok: boolean; error?: string }>;
  later(): Promise<unknown>;
  setAutoDownload(on: boolean): Promise<unknown>;
  setOption?(name: "checkOnStart" | "prerelease", on: boolean): Promise<unknown>;
}

export interface UpdateColors {
  accent: string;
  text: string;
  muted: string;
  card: string;
  border: string;
}

const desktopUpdates = (): UpdateApi | null => (typeof window === "undefined" ? null : (window as any).desktopApp?.updates ?? null);

export function useUpdates() {
  const api = desktopUpdates();
  const [state, setState] = useState<UpdateState | null>(null);
  useEffect(() => {
    if (!api) return;
    let alive = true;
    const unsubscribe = api.onState((s) => alive && setState(s));
    api.getState().then((s) => alive && setState(s));
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  return { api, state };
}

const megabytes = (n?: number) => (n ? `${(n / (1024 * 1024)).toFixed(1)} MB` : "");

interface ViewProps {
  state: UpdateState;
  api: UpdateApi;
  colors: UpdateColors;
}

/** One card for whatever is going on: offer, progress, ready to install, or conflict. */
export function UpdateCardView({ state, api, colors, ignoreLater = false }: ViewProps & { ignoreLater?: boolean }) {
  const [installError, setInstallError] = useState("");
  const { download, update } = state;
  const active = ["downloading", "verifying", "retrying"].includes(download.state);
  const ready = download.state === "ready";
  const installing = download.state === "installing";
  if (!update && !active && !ready && !installing) return null;
  const version = ready || active || installing ? download.version : update?.latest;
  const stage = ready ? "ready" : "offer";
  if (!ignoreLater && !installing && state.laterVersion === `${stage}:${version}`) return null;

  const button = (label: string, onClick: () => void, primary = false) => (
    <button
      type="button"
      onClick={onClick}
      className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer"
      style={{ backgroundColor: primary ? colors.accent : "transparent", color: primary ? "#FFFFFF" : colors.text, borderColor: primary ? colors.accent : colors.border }}
    >
      {label}
    </button>
  );
  const releasePage = update?.releasePage;
  const openRelease = releasePage ? button("Open release page", () => window.open(releasePage, "_blank", "noopener")) : null;
  const later = button("Later", () => void api.later());

  return (
    <section
      aria-label="Software update"
      data-testid={ready ? "update-ready-card" : "update-card"}
      className="rounded-2xl border p-4 space-y-2 text-xs"
      style={{ backgroundColor: colors.card, borderColor: colors.border, color: colors.text }}
    >
      <h3 className="font-extrabold text-sm">
        {ready ? "Update ready" : installing ? "Starting the installer…" : `Update available: ${version}`}
      </h3>
      {ready && <p>Version {version} is downloaded and verified. The app closes to install it.</p>}
      {!ready && !installing && update?.notes && (
        <p className="whitespace-pre-wrap max-h-32 overflow-y-auto" style={{ color: colors.muted }}>{update.notes}</p>
      )}
      {!ready && !installing && update?.asset?.sizeBytes ? <p style={{ color: colors.muted }}>Size: {megabytes(update.asset.sizeBytes)}</p> : null}
      {update?.warning && <p role="alert" className="text-amber-500">{update.warning}</p>}
      {active && (
        <div>
          <progress className="w-full" max={100} value={download.percent || 0} aria-label="Download progress" style={{ accentColor: colors.accent }} />
          <p role="status">
            {download.state === "verifying"
              ? "Checking the file…"
              : download.state === "retrying"
              ? `Connection problem. Trying again in ${download.retryInSeconds} s.`
              : `Downloading ${download.percent || 0}% ${download.total ? `(${megabytes(download.downloaded) || "0 MB"} of ${megabytes(download.total)})` : ""}`}
          </p>
        </div>
      )}
      {download.state === "error" && <p role="alert" className="text-red-500">{download.error}</p>}
      {download.state === "cancelled" && <p role="status" style={{ color: colors.muted }}>Download cancelled.</p>}
      {installError && ready && <p role="alert" className="text-red-500">{installError}</p>}
      {!installing && (
        <div className="flex flex-wrap gap-2">
          {ready ? (
            <>
              {button("Install and restart", () => {
                setInstallError("");
                void api.install().then((r) => !r.ok && setInstallError(r.error || "Could not install."));
              }, true)}
              {later}
            </>
          ) : active ? (
            button("Cancel", () => void api.cancel())
          ) : (
            <>
              {update?.asset?.sha256 ? button("Download", () => void api.download(), true) : null}
              {openRelease}
              {later}
            </>
          )}
        </div>
      )}
    </section>
  );
}

export function UpdateSettingsView({ state, api, colors }: ViewProps) {
  const last = state.lastCheckedAt ? new Date(state.lastCheckedAt).toLocaleString() : "Never";
  const source = state.source === "primary" ? "Website (Firebase)" : state.source === "live" ? "Live server (Cloudflare)" : "None yet";
  const upToDate = state.state === "up-to-date" && !state.update && !state.checking;
  return (
    <div className="space-y-3 text-xs" style={{ color: colors.text }}>
      <p style={{ color: colors.muted }}>Looks for a newer version. Nothing is installed until you click Install and restart.</p>
      <p>You have version <strong>{state.current}</strong>.</p>
      <p style={{ color: colors.muted }}>Last checked: {last} · Source: {source}</p>
      <button
        type="button"
        disabled={state.checking}
        onClick={() => void api.check()}
        className="px-3 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-50"
        style={{ backgroundColor: colors.accent }}
      >
        {state.checking ? "Checking…" : "Check for updates"}
      </button>
      {upToDate && <p role="status">You are up to date.</p>}
      {state.state === "error" && !state.checking && (
        <p role="alert" className="text-red-500">
          {state.error}
          {state.detail ? ` (${state.detail})` : ""}
        </p>
      )}
      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={state.autoDownload} onChange={(e) => void api.setAutoDownload(e.target.checked)} />
        <span>Download updates automatically</span>
      </label>
      {([["checkOnStart", "Check quietly at startup and every 12 hours"], ["prerelease", "Also tell me about pre-release versions"]] as const).map(([name, label]) => (
        <label key={name} className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={Boolean(state[name])} onChange={(e) => void api.setOption?.(name, e.target.checked)} />
          <span>{label}</span>
        </label>
      ))}
      <UpdateCardView state={state} api={api} colors={colors} ignoreLater />
    </div>
  );
}

export function UpdateCards({ colors }: { colors: UpdateColors }) {
  const { api, state } = useUpdates();
  if (!api || !state) return null;
  return (
    <div className="fixed bottom-4 right-4 w-80 max-w-[calc(100vw-2rem)] shadow-2xl rounded-2xl" style={{ zIndex: 40 }}>
      <UpdateCardView state={state} api={api} colors={colors} />
    </div>
  );
}

export function UpdateSettings({ colors }: { colors: UpdateColors }) {
  const { api, state } = useUpdates();
  if (!api || !state) return null;
  return <UpdateSettingsView state={state} api={api} colors={colors} />;
}
