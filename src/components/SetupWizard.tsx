import React, { useState } from "react";
import { Check, ExternalLink, HardDrive, KeyRound, Loader2, Sparkles, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getThemeConfig } from "../lib/themeConfig";
import { useEscapeToClose } from "../lib/a11y";

type CloudProvider = "gemini" | "openai" | "claude";
type Step = "welcome" | "cloud" | "local" | "done";

export const SETUP_DISMISSED_KEY = "sas.setup.dismissed";

const PROVIDERS: Record<CloudProvider, { label: string; url: string; linkLabel: string; hint: string }> = {
  gemini: { label: "Gemini", url: "https://aistudio.google.com/api-keys", linkLabel: "Google AI Studio API Keys", hint: "Free to start. Sign in with a Google account and press Create API key." },
  openai: { label: "OpenAI", url: "https://platform.openai.com/api-keys", linkLabel: "OpenAI API keys", hint: "Needs an OpenAI account with billing set up." },
  claude: { label: "Claude", url: "https://console.anthropic.com/settings/keys", linkLabel: "Anthropic Console keys", hint: "Needs an Anthropic Console account with credit." },
};

/** First-run helper: choose a provider, paste a key, test it, and see what to try next. */
export const SetupWizard: React.FC = () => {
  const { isSetupWizardOpen, setIsSetupWizardOpen, setIsApiKeyModalOpen, updateProviderConfig, refreshSystemMode, currentTheme } = useAuth();
  const theme = getThemeConfig(currentTheme);
  const isLight = theme.isLight;
  const [step, setStep] = useState<Step>("welcome");
  const [provider, setProvider] = useState<CloudProvider>("gemini");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [protection, setProtection] = useState<{ protected: boolean; backend: string | null; reason?: string } | null>(null);

  const close = (remember: boolean) => {
    if (remember) {
      try {
        localStorage.setItem(SETUP_DISMISSED_KEY, "1");
      } catch {
        // private mode: it may show again next start
      }
    }
    setIsSetupWizardOpen(false);
    setStep("welcome");
    setApiKey("");
    setError(null);
  };
  useEscapeToClose(isSetupWizardOpen, () => close(true));

  if (!isSetupWizardOpen) return null;

  const surface = isLight ? "#FFFFFF" : "#181B23";
  const subtle = isLight ? "#F0F1F5" : "#11131A";
  const border = isLight ? "#E2E5EB" : "#2A2F3A";
  const text = isLight ? "#11131A" : "#E6E8EE";
  const muted = isLight ? "#52525B" : "#A1A1AA";

  const saveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    let key = apiKey.trim();
    if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) key = key.slice(1, -1).trim();
    if (!key) {
      setError(`Paste your ${PROVIDERS[provider].label} API key first.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/user/save-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, apiKey: key, baseUrl: "", model: "", saveToEnv: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "That key did not work.");
      updateProviderConfig({ provider, apiKey: data.savedToEnvFile ? "" : key, baseUrl: "", model: "" });
      setProtection(data.keyProtection ?? null);
      setApiKey("");
      await refreshSystemMode();
      setStep("done");
    } catch (err: any) {
      setError(err?.message || "Could not test the key.");
    } finally {
      setBusy(false);
    }
  };

  const card = "w-full text-left p-4 rounded-2xl border cursor-pointer transition-colors";
  const dots: Step[] = ["welcome", step === "local" ? "local" : "cloud", "done"];

  return (
    <div role="dialog" aria-modal="true" aria-label="Setup" className={`fixed inset-0 z-[60] flex items-center justify-center p-4 overflow-y-auto backdrop-blur-sm ${isLight ? "bg-black/35" : "bg-black/75"}`}>
      <div className="w-full max-w-xl rounded-3xl border shadow-2xl overflow-hidden" style={{ backgroundColor: surface, borderColor: border, color: text }}>
        <div className="px-6 py-4 border-b flex items-center justify-between gap-3" style={{ borderColor: border }}>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl border" style={{ backgroundColor: subtle, borderColor: border }}>
              <Sparkles className="h-5 w-5" style={{ color: theme.accentColor }} />
            </div>
            <div>
              <h3 className="text-base font-extrabold">Quick setup</h3>
              <div className="flex gap-1.5 mt-1" aria-hidden="true">
                {dots.map((d, i) => (
                  <span key={i} className="h-1.5 w-8 rounded-full" style={{ backgroundColor: dots.indexOf(step) >= i ? theme.accentColor : border }} />
                ))}
              </div>
            </div>
          </div>
          <button type="button" onClick={() => close(true)} aria-label="Skip setup" title="Skip for now" className="p-2 rounded-xl border cursor-pointer" style={{ backgroundColor: subtle, borderColor: border, color: text }}>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {step === "welcome" && (
            <>
              <p className="text-sm leading-relaxed" style={{ color: muted }}>
                Script Automation Studio needs an AI to write with. Pick how you want to start. You can change this any time in <strong>Configure AI Provider</strong>.
              </p>
              <button type="button" className={card} style={{ borderColor: border, backgroundColor: subtle }} onClick={() => { setProvider("gemini"); setStep("cloud"); }}>
                <div className="flex items-center gap-3">
                  <KeyRound className="h-5 w-5" style={{ color: theme.accentColor }} />
                  <div>
                    <div className="font-extrabold text-sm">Gemini - free key (easiest)</div>
                    <div className="text-xs" style={{ color: muted }}>Works in a few minutes, needs internet.</div>
                  </div>
                </div>
              </button>
              <button type="button" className={card} style={{ borderColor: border, backgroundColor: subtle }} onClick={() => { setProvider("openai"); setStep("cloud"); }}>
                <div className="flex items-center gap-3">
                  <KeyRound className="h-5 w-5" style={{ color: theme.accentColor }} />
                  <div>
                    <div className="font-extrabold text-sm">I have an OpenAI or Claude key</div>
                    <div className="text-xs" style={{ color: muted }}>Paste it and test it.</div>
                  </div>
                </div>
              </button>
              <button type="button" className={card} style={{ borderColor: border, backgroundColor: subtle }} onClick={() => setStep("local")}>
                <div className="flex items-center gap-3">
                  <HardDrive className="h-5 w-5" style={{ color: theme.accentColor }} />
                  <div>
                    <div className="font-extrabold text-sm">A model on my own PC (private)</div>
                    <div className="text-xs" style={{ color: muted }}>No internet needed. Uses your graphics card.</div>
                  </div>
                </div>
              </button>
            </>
          )}

          {step === "cloud" && (
            <form onSubmit={saveKey} className="space-y-4">
              <div className="flex gap-2" role="group" aria-label="Provider">
                {(Object.keys(PROVIDERS) as CloudProvider[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={provider === p}
                    onClick={() => { setProvider(p); setError(null); }}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border"
                    style={{ backgroundColor: provider === p ? theme.secondaryAccentColor : "transparent", color: provider === p ? "#FFFFFF" : muted, borderColor: provider === p ? theme.secondaryAccentColor : border }}
                  >
                    {PROVIDERS[p].label}
                  </button>
                ))}
              </div>
              <ol className="text-xs leading-relaxed space-y-1.5 list-decimal pl-5" style={{ color: muted }}>
                <li>
                  Open{" "}
                  <a href={PROVIDERS[provider].url} target="_blank" rel="noopener noreferrer" className="font-bold underline inline-flex items-center gap-1" style={{ color: theme.accentColor }}>
                    {PROVIDERS[provider].linkLabel} <ExternalLink className="h-3 w-3" />
                  </a>
                  . {PROVIDERS[provider].hint}
                </li>
                <li>Copy the key and paste it below.</li>
                <li>Press <strong>Test and save</strong>. The key is checked with a tiny test request first.</li>
              </ol>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder={`Paste your ${PROVIDERS[provider].label} API key`}
                aria-label={`${PROVIDERS[provider].label} API key`}
                className="w-full px-3 py-2.5 rounded-xl border text-xs font-mono bg-transparent focus:outline-none"
                style={{ borderColor: border, color: text }}
              />
              {error && (
                <p className="text-xs font-bold text-red-400" role="alert">
                  {error}
                </p>
              )}
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => { setStep("welcome"); setError(null); }} className="px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer" style={{ borderColor: border }}>
                  Back
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-60 flex items-center gap-2" style={{ backgroundColor: theme.accentColor }}>
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{busy ? "Testing..." : "Test and save"}</span>
                </button>
              </div>
            </form>
          )}

          {step === "local" && (
            <>
              <ol className="text-xs leading-relaxed space-y-2 list-decimal pl-5" style={{ color: muted }}>
                <li>Choose a <strong>Local Engine Folder</strong> (it holds the <code>bin</code>, <code>models</code>, <code>skills</code> and <code>history</code> folders).</li>
                <li>Put the llama.cpp engine (<code>llama-server</code>) in <code>bin</code>. For NVIDIA cards the CUDA build is fastest.</li>
                <li>Download a model such as <strong>Qwen 2.5 14B Q4_K_M</strong> (fits a 16 GB card) or a 7B for smaller cards, into <code>models</code>.</li>
                <li>Press <strong>Start</strong>. The window shows whether the model fits your graphics memory.</li>
              </ol>
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => setStep("welcome")} className="px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer" style={{ borderColor: border }}>
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => { close(true); setIsApiKeyModalOpen(true); }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                  style={{ backgroundColor: theme.accentColor }}
                >
                  Open Local Engine setup
                </button>
              </div>
            </>
          )}

          {step === "done" && (
            <>
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-full" style={{ backgroundColor: "#22C55E22" }}>
                  <Check className="h-5 w-5" style={{ color: "#22C55E" }} />
                </div>
                <div>
                  <div className="font-extrabold text-sm">{PROVIDERS[provider].label} is ready</div>
                  {protection && (
                    <div className="text-xs" style={{ color: muted }}>
                      {protection.protected ? `Your key is protected by ${protection.backend}.` : protection.reason || "Your key is stored in the local .env file."}
                    </div>
                  )}
                </div>
              </div>
              <ul className="text-xs leading-relaxed space-y-1.5 list-disc pl-5" style={{ color: muted }}>
                <li>Paste notes in the script box and press <strong>Ctrl+Enter</strong> to write a script.</li>
                <li>Everything you generate is saved in <strong>History</strong> (top bar).</li>
                <li>Teach the AI your own methods in <strong>AI Workspace &rarr; Skills &amp; Agents &rarr; Skills Library</strong>.</li>
              </ul>
              <div className="flex justify-end">
                <button type="button" onClick={() => close(true)} className="px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: theme.accentColor }}>
                  Start writing
                </button>
              </div>
            </>
          )}

          {step !== "done" && (
            <div className="text-center">
              <button type="button" onClick={() => close(true)} className="text-[11px] underline cursor-pointer" style={{ color: muted }}>
                Skip for now
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
