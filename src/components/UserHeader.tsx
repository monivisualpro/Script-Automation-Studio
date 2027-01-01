import React from "react";
import { useAuth } from "../context/AuthContext";
import { getThemeConfig } from "../lib/themeConfig";
import {
  Settings,
  Key,
  CheckCircle2,
  Sun,
  Moon,
  BookOpen,
  History,
  Clapperboard,
  MessageSquare,
} from "lucide-react";
import { Command } from "lucide-react";
import { ResourcesButton } from "./ResourcesButton";

export const UserHeader: React.FC = () => {
  const {
    setIsApiKeyModalOpen,
    setIsSettingsModalOpen,
    setIsTutorialModalOpen,
    setIsHistoryModalOpen,
    envKeyStatus,
    activeProviderConfig,
    currentTheme,
    setCurrentTheme,
    activeWorkspace,
    setActiveWorkspace,
  } = useAuth();

  const theme = getThemeConfig(currentTheme);

  const activeProv = activeProviderConfig.provider || "gemini";
  const envEntry =
    activeProv === "gemini"
      ? envKeyStatus?.gemini
      : activeProv === "openai"
      ? envKeyStatus?.openai
      : activeProv === "claude"
      ? envKeyStatus?.claude
      : null;
  const hasBrowserKey = Boolean(activeProviderConfig.apiKey?.trim());
  const isLocalReady = activeProv === "local";
  const isConfigured = isLocalReady || hasBrowserKey || Boolean(envEntry?.configured);

  return (
    <header
      className={`app-topbar w-full border-b px-4 py-2.5 sm:px-6 sticky top-0 z-40 flex flex-wrap items-center justify-between gap-2 sm:gap-4 select-none transition-colors duration-200 ${
        theme.isLight
          ? "bg-[#F0F1F5] border-[#E2E5EB] text-[#111827]"
          : "bg-[#11131A] border-[#2A2F3A] text-white"
      }`}
    >
      {/* Left Branding / Title */}
      <div className="flex items-center gap-3">
        <img src="/favicon.svg" alt="" width={36} height={36} className="h-9 w-9" />
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight leading-tight">Script Automation Studio</h1>
          <p className="hidden md:block text-xs font-mono opacity-70">Desktop Script Rephrasing, Storyboard Prompts &amp; Production Suite</p>
        </div>
      </div>

      {/* Center Workspace Mode Tabs */}
      <nav
        aria-label="Primary Workspace Switcher"
        className={`flex items-center p-1 rounded-2xl border shrink-0 ${
          theme.isLight ? "bg-[#FFFFFF] border-[#E2E5EB]" : "bg-[#181B23] border-[#2A2F3A]"
        }`}
      >
        <button
          type="button"
          onClick={() => setActiveWorkspace("studio")}
          className={`px-3 py-1.5 rounded-xl font-sans text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeWorkspace === "studio"
              ? "text-white shadow-sm"
              : theme.isLight
              ? "text-[#4B5563] hover:text-[#111827]"
              : "text-[#9AA3B2] hover:text-white"
          }`}
          style={activeWorkspace === "studio" ? { backgroundColor: theme.accentColor } : undefined}
        >
          <Clapperboard className="h-3.5 w-3.5 shrink-0" />
          <span>Automation Studio</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveWorkspace("chat")}
          className={`px-3 py-1.5 rounded-xl font-sans text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeWorkspace === "chat"
              ? "text-white shadow-sm"
              : theme.isLight
              ? "text-[#4B5563] hover:text-[#111827]"
              : "text-[#9AA3B2] hover:text-white"
          }`}
          style={activeWorkspace === "chat" ? { backgroundColor: theme.secondaryAccentColor } : undefined}
        >
          <MessageSquare className="h-3.5 w-3.5 shrink-0" />
          <span>AI Workspace</span>
        </button>
      </nav>

      {/* Right Desktop Controls */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 relative">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("open-command-palette"))}
          className={`px-3 py-2 min-h-[36px] rounded-2xl border text-xs font-mono font-bold cursor-pointer ${theme.isLight ? "bg-white text-[#111827] border-[#E2E5EB]" : "bg-[#181B23] text-white border-[#2A2F3A]"}`}
          aria-label="Open command menu (Ctrl+K)"
          title="Command menu (Ctrl+K)"
          aria-keyshortcuts="Control+K Meta+K"
        >
          <Command className="h-4 w-4" aria-hidden="true" />
        </button>

        <ResourcesButton
          colors={{ accent: theme.accentColor, text: theme.textColorCode, card: theme.cardBgCode, border: theme.cardBorderCode }}
          buttonClass={`px-3 py-2 min-h-[36px] rounded-2xl border cursor-pointer ${theme.isLight ? "bg-white text-[#111827] border-[#E2E5EB]" : "bg-[#181B23] text-white border-[#2A2F3A]"}`}
        />

        {/* Day / Night Theme Toggle */}
        <button
          onClick={() => setCurrentTheme(theme.isLight ? "Night" : "Day")}
          className={`px-3 py-2 rounded-2xl border transition-all cursor-pointer flex items-center gap-1.5 shadow-sm ${
            theme.isLight
              ? "bg-[#FFFFFF] text-[#111827] border-[#E2E5EB]"
              : "bg-[#181B23] text-white border-[#2A2F3A]"
          }`}
          title={theme.isLight ? "Switch to Night Mode (🌙)" : "Switch to Day Mode (☀️)"}
        >
          {theme.isLight ? (
            <>
              <Sun className="h-4 w-4" style={{ color: theme.accentColor }} />
            </>
          ) : (
            <>
              <Moon className="h-4 w-4" style={{ color: theme.secondaryAccentColor }} />
            </>
          )}
        </button>

        {/* History of generated scripts and storyboards */}
        <button
          type="button"
          onClick={() => setIsHistoryModalOpen(true)}
          className={`p-2 sm:px-3 py-2 rounded-2xl border transition-all cursor-pointer flex items-center gap-1.5 shadow-sm ${
            theme.isLight
              ? "bg-[#FFFFFF] text-[#111827] border-[#E2E5EB]"
              : "bg-[#181B23] text-white border-[#2A2F3A]"
          }`}
          title="Open your saved scripts and storyboards"
          aria-label="Open history of saved scripts and storyboards">
          <History className="h-4 w-4" style={{ color: theme.accentColor }} />
        </button>

        {/* Tutorials & Downloads Button */}
        <button
          onClick={() => setIsTutorialModalOpen(true)}
          className={`p-2 sm:px-3 py-2 rounded-2xl border transition-all cursor-pointer flex items-center gap-1.5 shadow-sm ${
            theme.isLight
              ? "bg-[#FFFFFF] text-[#111827] border-[#E2E5EB]"
              : "bg-[#181B23] text-white border-[#2A2F3A]"
          }`}
          title="Open Tutorials, Controls Dictionary & Downloadable Guides"
         aria-label="Open Tutorials, Controls Dictionary & Downloadable Guides">
          <BookOpen className="h-4 w-4" style={{ color: theme.accentColor }} />
        </button>

        {/* Settings Button */}
        <button
          onClick={() => setIsSettingsModalOpen(true)}
          className={`p-2 sm:px-3 py-2 rounded-2xl border transition-all cursor-pointer flex items-center gap-1.5 ${
            theme.isLight
              ? "bg-[#FFFFFF] text-[#111827] border-[#E2E5EB]"
              : "bg-[#181B23] text-white border-[#2A2F3A]"
          }`}
          title="Open Settings & Model Configuration"
         aria-label="Open Settings & Model Configuration">
          <Settings className="h-4 w-4" style={{ color: theme.secondaryAccentColor }} />
        </button>

        {/* Desktop AI Provider / Local Engine Button */}
        <button
          onClick={() => setIsApiKeyModalOpen(true)}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-2xl border transition-all cursor-pointer text-[11px] font-mono ${
            theme.isLight ? "bg-[#FFFFFF]" : "bg-[#181B23]"
          } ${!isConfigured ? "font-bold" : ""}`}
          style={{
            backgroundColor: !isConfigured ? `${theme.accentColor}1A` : undefined,
            color: theme.textColorCode,
            borderColor: isConfigured ? `${theme.secondaryAccentColor}99` : theme.accentColor,
          }}
          title={`AI provider: ${activeProv.toUpperCase()} (click to configure)`}
         aria-label="Configure AI Provider, Local .env Key, or Built-In Local Engine">
          {isConfigured ? (
            <CheckCircle2 className="h-3.5 w-3.5" style={{ color: theme.secondaryAccentColor }} />
          ) : (
            <Key className="h-3.5 w-3.5" style={{ color: theme.accentColor }} />
          )}
        </button>
      </div>
    </header>
  );
};
