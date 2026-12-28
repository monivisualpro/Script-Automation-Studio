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
  const detailLabel = isLocalReady
    ? "Local Engine"
    : hasBrowserKey
    ? "Local Key"
    : envEntry?.masked
    ? `.env: ${envEntry.masked}`
    : "Setup Key / .env";

  return (
    <header
      className={`w-full border-b px-4 py-2.5 sm:px-6 sticky top-0 z-40 flex flex-wrap items-center justify-between gap-2 sm:gap-4 select-none transition-colors duration-200 ${
        theme.isLight
          ? "bg-[#F0F1F5] border-[#E2E5EB] text-[#111827]"
          : "bg-[#11131A] border-[#2A2F3A] text-white"
      }`}
    >
      {/* Left Branding / Title */}
      <div className="flex items-center gap-3">
        <span className="text-sm sm:text-base font-extrabold tracking-tight">Script Automation Studio</span>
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
          <span className="hidden sm:inline">Automation Studio</span>
          <span className="sm:hidden">Studio</span>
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
          <span className="hidden sm:inline">AI Workspace</span>
          <span className="sm:hidden">AI</span>
        </button>
      </nav>

      {/* Right Desktop Controls */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 relative">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("open-command-palette"))}
          className={`px-3 py-2 min-h-[36px] rounded-2xl border text-xs font-mono font-bold cursor-pointer ${theme.isLight ? "bg-white text-[#111827] border-[#E2E5EB]" : "bg-[#181B23] text-white border-[#2A2F3A]"}`}
          aria-label="Open command menu (Ctrl+K)"
          aria-keyshortcuts="Control+K Meta+K"
        >
          Ctrl&nbsp;K
        </button>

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
              <span className="text-xs font-mono font-bold hidden sm:inline text-[#111827]">Day ☀️</span>
            </>
          ) : (
            <>
              <Moon className="h-4 w-4" style={{ color: theme.secondaryAccentColor }} />
              <span className="text-xs font-mono font-bold hidden sm:inline text-white">Night 🌙</span>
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
          <span className="text-xs font-mono font-bold hidden sm:inline">History</span>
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
          <span className="text-xs font-mono font-bold hidden sm:inline">Tutorials & Guides</span>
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
          <span className="text-xs font-mono hidden lg:inline">Settings</span>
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
          title="Configure AI Provider, Local .env Key, or Built-In Local Engine"
         aria-label="Configure AI Provider, Local .env Key, or Built-In Local Engine">
          {isConfigured ? (
            <CheckCircle2 className="h-3.5 w-3.5" style={{ color: theme.secondaryAccentColor }} />
          ) : (
            <Key className="h-3.5 w-3.5" style={{ color: theme.accentColor }} />
          )}
          <span className="font-bold hidden md:inline">{activeProv.toUpperCase()}</span>
          <span className={`text-[10px] ${theme.isLight ? "text-[#4B5563]" : "text-[#9AA3B2]"}`}>
            ({detailLabel})
          </span>
        </button>
      </div>
    </header>
  );
};
