import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useAuth } from "./context/AuthContext";
import { getThemeConfig } from "./lib/themeConfig";
import { UserHeader } from "./components/UserHeader";
import { ApiKeyModal } from "./components/ApiKeyModal";
import { SettingsModal } from "./components/SettingsModal";
import { UpdateCards } from "./components/UpdatePanel";
import { CommandPalette } from "./components/CommandPalette";
import { StudioSteps, StudioHome, StudioStep } from "./components/StudioSteps";
import { TutorialGuideModal } from "./components/TutorialGuideModal";
import { RenderingProgressBar } from "./components/RenderingProgressBar";
import { TypedText } from "./components/TypedText";
import { SceneCard, type StoryboardScene } from "./components/SceneCard";
import { ShotsCalculatorPanel } from "./components/ShotsCalculatorPanel";
import { ThumbnailDirectorCard } from "./components/ThumbnailDirectorCard";
import { YoutubeStrategistCard } from "./components/YoutubeStrategistCard";
import { VoicePersonaCard } from "./components/VoicePersonaCard";
import { NicheDropdownCard } from "./components/NicheDropdownCard";
import { ToneDropdownCard } from "./components/ToneDropdownCard";
import { LanguageDropdownCard } from "./components/LanguageDropdownCard";
import { TargetAudienceCard } from "./components/TargetAudienceCard";
import { TargetRegionsCard } from "./components/TargetRegionsCard";
import { ScriptLengthCard } from "./components/ScriptLengthCard";
import { GreetingsPrefixCard } from "./components/GreetingsPrefixCard";
import { CustomHookCard } from "./components/CustomHookCard";
import { scenesWhileTyping } from "./lib/shotsCalc";
import { CATEGORIES, TRANSFORMATION_LANGUAGES } from "./lib/studioData";
import { useTypewriter } from "./lib/useTypewriter";
import { readSseEvents } from "./lib/sse";
import { HistoryModal } from "./components/HistoryModal";
import { SetupWizard, SETUP_DISMISSED_KEY } from "./components/SetupWizard";
import { saveHistoryEntry, makeHistoryTitle, type HistoryItem } from "./lib/historyClient";
import { scenesToCsv, scenesToJson, scenesToSrt, downloadTextFile } from "./lib/sceneExport";
import { DesktopAIChatWorkspace, StudioTransferTarget } from "./components/DesktopAIChatWorkspace";
import { isValidExternalHttpUrl } from "./lib/urlValidator";
import { readApiError, copyText } from "./lib/api";
import {
  Volume2,
  VolumeX,
  Copy,
  Download,
  Zap,
  CheckCircle,
  FileText,
  Film,
  Sparkles,
  TrendingUp,
  Loader2,
  Trash2,
  Plus,
  RefreshCw,
  Sliders,
  ExternalLink,
  Mic,
  MicOff,
  Calculator,
  Image,
  Youtube,
  Instagram,
  Facebook,
  Linkedin,
  MessageCircle,
  PenLine,
  AudioLines,
  ScrollText,
  Clapperboard,
  Video,
  Palette
} from "lucide-react";

export default function App() {
  const {
    isApiKeyModalOpen,
    setIsApiKeyModalOpen,
    isSettingsModalOpen,
    setIsSettingsModalOpen,
    modelSettings,
    currentTheme,
    activeProviderConfig,
    activeWorkspace,
    setActiveWorkspace,
    isHistoryModalOpen,
    setIsHistoryModalOpen,
    envKeyStatus,
    setIsSetupWizardOpen,
    setIsTutorialModalOpen,
    setCurrentTheme,
  } = useAuth();

  const theme = getThemeConfig(currentTheme);

  const [lastModelUsed, setLastModelUsed] = useState<string | null>(null);

  const handleSendFromChatToStudio = (target: StudioTransferTarget, text: string) => {
    if (target === "script") {
      setRawScript(text);
    } else if (target === "scenes") {
      setTranscriptInput(text);
    } else if (target === "ctr") {
      setVideoTranscriptInput(text);
    } else if (target === "thumbnail") {
      setThumbnailTranscriptInput(text);
    }
    setActiveWorkspace("studio");
    setStudioStep("all");
    showToast(
      `Loaded AI output into ${
        target === "script"
          ? "Source Script Input"
          : target === "scenes"
          ? "Scene Script Input"
          : target === "ctr"
          ? "Video Script Input"
          : "Thumbnail Brief Input"
      }`,
      "copy"
    );
  };

  // Access validation and provider header constructor for 100% pure desktop execution
  const checkAccessAndGetHeaders = (): Record<string, string> => {
    const effectiveProvider = activeProviderConfig?.provider || "gemini";

    const providerHeaders: Record<string, string> = {
      "x-provider-type": effectiveProvider,
    };
    if (activeProviderConfig?.baseUrl) {
      providerHeaders["x-provider-baseurl"] = activeProviderConfig.baseUrl;
    }
    if (activeProviderConfig?.model) {
      providerHeaders["x-provider-model"] = activeProviderConfig.model;
    }
    if (activeProviderConfig?.apiKey?.trim()) {
      providerHeaders["x-provider-key"] = activeProviderConfig.apiKey.trim();
    }

    return {
      "Content-Type": "application/json",
      "x-standalone-mode": "true",
      ...providerHeaders,
    };
  };

  // Config States
  const [voicePersona, setVoicePersona] = useState<"female" | "male">("female");
  const [topicNiche, setTopicNiche] = useState(() => {
    const defaultCategory = "None (Auto by Topic)";
    try {
      const stored = localStorage.getItem("script_automation_topic_niche");
      if (!stored) return defaultCategory;
      if (stored.toLowerCase() === "none") return defaultCategory;
      return CATEGORIES.includes(stored) ? stored : defaultCategory;
    } catch {
      return defaultCategory;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("script_automation_topic_niche", topicNiche);
    } catch {}
  }, [topicNiche]);
  const [transformation, setTransformation] = useState("urdu-roman");
  const [studioStep, setStudioStep] = useState<StudioStep>("home");
  const [languageSearchQuery, setLanguageSearchQuery] = useState("");
  const [isLangDropdownOpen, setIsLangDropdownOpen] = useState(false);
  const [isCountryDropdownOpen, setIsCountryDropdownOpen] = useState(false);
  const [isNicheDropdownOpen, setIsNicheDropdownOpen] = useState(false);
  const [nicheSearchQuery, setNicheSearchQuery] = useState("");
  const [isToneDropdownOpen, setIsToneDropdownOpen] = useState(false);
  const [toneSearchQuery, setToneSearchQuery] = useState("");
  const [isAudienceDropdownOpen, setIsAudienceDropdownOpen] = useState(false);
  const [targetAudience, setTargetAudience] = useState(() => {
    try {
      return localStorage.getItem("script_automation_target_audience") || "all";
    } catch {
      return "all";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("script_automation_target_audience", targetAudience);
    } catch {}
  }, [targetAudience]);
  const [wordCount, setWordCount] = useState<number>(300);
  const [scriptLengthType, setScriptLengthType] = useState<"word_count" | "video_duration">("word_count");
  const [videoDuration, setVideoDuration] = useState<number>(15);

  // Input Source Options
  const [inputSource, setInputSource] = useState<"topic" | "url" | "files">("topic");
  const [topicName, setTopicName] = useState("");
  const [topicWordLimit, setTopicWordLimit] = useState<number>(1000);
  const [videoUrl, setVideoUrl] = useState("");
  const [isExtractingUrl, setIsExtractingUrl] = useState(false);
  const [transcriptNotice, setTranscriptNotice] = useState<string | null>(null);
  const [topicGenerating, setTopicGenerating] = useState(false);

  // Scene Prompt Generator States
  const [transcriptInput, setTranscriptInput] = useState("");
  const [numScenes, setNumScenes] = useState<number>(10);
  // Text shown in the SCENES box. Kept separate so the field can be cleared and retyped (a number-only state snapped back to 1).
  const [numScenesText, setNumScenesText] = useState<string>("10");
  useEffect(() => {
    setNumScenesText((prev) => (parseInt(prev, 10) === numScenes ? prev : String(numScenes)));
  }, [numScenes]);
  const [promptLineCount, setPromptLineCount] = useState<number>(15);
  const contentCategory = topicNiche;
  const [storyboardFormat, setStoryboardFormat] = useState<"16:9" | "9:16" | "1:1" | "none">("16:9");
  
  // Shots Calculator States (string inputs prevent mid-typing reset bugs)
  const [calcMinsInput, setCalcMinsInput] = useState<string>("10");
  const [calcSecsInput, setCalcSecsInput] = useState<string>("0");
  const [calcShotSecInput, setCalcShotSecInput] = useState<string>("8");
  const [shotsAppliedFeedback, setShotsAppliedFeedback] = useState<string | null>(null);
  const [showShotsCalculator, setShowShotsCalculator] = useState(false);

  const handleShotsInputUpdate = (nextMinsStr: string, nextSecsStr: string, nextShotStr: string) => {
    setCalcMinsInput(nextMinsStr);
    setCalcSecsInput(nextSecsStr);
    setCalcShotSecInput(nextShotStr);
    const next = scenesWhileTyping(nextMinsStr, nextSecsStr, nextShotStr);
    if (next !== null) setNumScenes(next);
    setShotsAppliedFeedback(null);
  };
  const [scenes, setScenes] = useState<StoryboardScene[]>([]);
  const [scenesLoading, setScenesLoading] = useState(false);
  const [sceneProgress, setSceneProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [sceneNotice, setSceneNotice] = useState<string | null>(null);
  const [greetingsPrefix, setGreetingsPrefix] = useState("Assalamualaikum");
  const [includeHooksBodyConclusion, setIncludeHooksBodyConclusion] = useState(true);
  const [customHook, setCustomHook] = useState("Kya aap jante hain?");
  const [tutorialTone, setTutorialTone] = useState("Warm Friendly Conversational");
  const [fastLiteMode, setFastLiteMode] = useState(false);

  // Text inputs & outputs
  const [rawScript, setRawScript] = useState("");
  const [polishedScript, setPolishedScript] = useState("");
  const [loading, setLoading] = useState(false);
  // Live word-by-word output of the script (Claude / ChatGPT style)
  const [scriptAnimate, setScriptAnimate] = useState(false);
  const [scriptStatus, setScriptStatus] = useState("");
  const scriptTyper = useTypewriter(polishedScript, scriptAnimate);
  useEffect(() => {
    // Stop animating once generation is over and the typing has caught up, so saved text is never re-typed.
    if (!loading && scriptAnimate && !scriptTyper.typing) setScriptAnimate(false);
  }, [loading, scriptAnimate, scriptTyper.typing]);
  const [error, setError] = useState<string | null>(null);

  // Audio state
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>("");

  // YouTube CTR SM States
  const [toggleTitle, setToggleTitle] = useState(true);
  const [toggleDescription, setToggleDescription] = useState(true);
  const [toggleTimestamps, setToggleTimestamps] = useState(true);
  const [toggleHashtags, setToggleHashtags] = useState(true);
  const [toggleTags, setToggleTags] = useState(true);
  const [ytVideoDuration, setYtVideoDuration] = useState("10:00");

  // Thumbnail Director States
  const [thumbBgColor, setThumbBgColor] = useState("Dark Green & Black");
  const [thumbHeadline, setThumbHeadline] = useState("");
  const [thumbSmallTagline, setThumbSmallTagline] = useState("");
  const [thumbTransformation, setThumbTransformation] = useState("urdu-writing");
  const [isThumbLangDropdownOpen, setIsThumbLangDropdownOpen] = useState(false);
  const [thumbLangSearchQuery, setThumbLangSearchQuery] = useState("");
  const [thumbTextColor, setThumbTextColor] = useState("Neon Green (#00FF01) & White");
  const [thumbnailFormat, setThumbnailFormat] = useState<"16:9" | "9:16" | "1:1" | "none">("16:9");
  const [thumbnailEngine, setThumbnailEngine] = useState<"nano_banana" | "flux1">("nano_banana");

  // Character Image States
  const [characterImage, setCharacterImage] = useState<string | null>(null);
  const [characterImageType, setCharacterImageType] = useState<string | null>(null);
  const [characterImageName, setCharacterImageName] = useState<string | null>(null);

  // Custom Color Picker & Gradient States
  const [bgType, setBgType] = useState<"preset" | "custom_solid" | "custom_gradient">("preset");
  const [customBgSolid, setCustomBgSolid] = useState("#000000");
  const [customBgGrad1, setCustomBgGrad1] = useState("#00FF01");
  const [customBgGrad2, setCustomBgGrad2] = useState("#000000");

  const [textType, setTextType] = useState<"preset" | "custom">("preset");
  const [customTextCol1, setCustomTextCol1] = useState("#00FF01");
  const [customTextCol2, setCustomTextCol2] = useState("#FFFFFF");

  // Target Country selection states
  const [selectedCountries, setSelectedCountries] = useState<string[]>([]);
  const [countrySearchQuery, setCountrySearchQuery] = useState("");

  // Speech-to-text states & helper functions
  const [listeningInput, setListeningInput] = useState<"topic" | "transcript" | "thumbnail" | "rawScript" | "videoTranscript" | null>(null);

  const startSpeechToText = (target: "topic" | "transcript" | "thumbnail" | "rawScript" | "videoTranscript") => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Speech recognition is not supported in your browser. Please try using Google Chrome or Safari.");
      return;
    }

    if (listeningInput) {
      stopSpeechToText();
    }

    try {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = navigator.language || "en-US"; 

      rec.onstart = () => {
        setListeningInput(target);
      };

      rec.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          if (target === "topic") {
            setTopicName((prev) => (prev ? prev + " " + transcript : transcript));
          } else if (target === "transcript") {
            setTranscriptInput((prev) => (prev ? prev + " " + transcript : transcript));
          } else if (target === "thumbnail") {
            setThumbnailTranscriptInput((prev) => (prev ? prev + " " + transcript : transcript));
          } else if (target === "rawScript") {
            setRawScript((prev) => (prev ? prev + " " + transcript : transcript));
          } else if (target === "videoTranscript") {
            setVideoTranscriptInput((prev) => (prev ? prev + " " + transcript : transcript));
          }
        }
      };

      rec.onerror = (e: any) => {
        console.error("Speech recognition error:", e);
        setListeningInput(null);
      };

      rec.onend = () => {
        setListeningInput(null);
      };

      (window as any)._activeRecognition = rec;
      rec.start();
    } catch (err) {
      console.error("Failed to start speech recognition", err);
      setListeningInput(null);
    }
  };

  const stopSpeechToText = () => {
    if ((window as any)._activeRecognition) {
      try {
        (window as any)._activeRecognition.stop();
      } catch (err) {
        console.error(err);
      }
      (window as any)._activeRecognition = null;
    }
    setListeningInput(null);
  };

  const getActiveBgColor = () => {
    if (bgType === "preset") return thumbBgColor;
    if (bgType === "custom_solid") return `Solid background color ${customBgSolid}`;
    return `Linear gradient background from ${customBgGrad1} to ${customBgGrad2}`;
  };

  const getActiveTextColor = () => {
    if (textType === "preset") return thumbTextColor;
    return `Primary text color ${customTextCol1} with accent text color ${customTextCol2}`;
  };

  // YouTube CTR SM Workspace States
  const [videoTranscriptInput, setVideoTranscriptInput] = useState("");
  const [ctrOutput, setCtrOutput] = useState<{
    titles?: string[];
    description?: string;
    timestamps?: Array<{ time: string; label: string }>;
    hashtags?: string[];
    tags?: string[];
  } | null>(null);
  const [ctrLoading, setCtrLoading] = useState(false);
  const [ctrRegeneratingField, setCtrRegeneratingField] = useState<string | null>(null);

  // Thumbnail Workspace States
  const [thumbnailTranscriptInput, setThumbnailTranscriptInput] = useState("");
  const [thumbnailOutput, setThumbnailOutput] = useState<{
    thumbnailPrompt: string;
    headlineUrdu: string;
    smallTaglineUrdu: string;
  } | null>(null);
  const [thumbnailLoading, setThumbnailLoading] = useState(false);

  // Toast Popup States
  const [popupMessage, setPopupMessage] = useState<string | null>(null);
  const [popupType, setPopupType] = useState<"copy" | "download">("copy");

  const showToast = (message: string, type: "copy" | "download") => {
    setPopupMessage(message);
    setPopupType(type);
  };

  useEffect(() => {
    if (popupMessage) {
      const timer = setTimeout(() => {
        setPopupMessage(null);
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [popupMessage]);

  // Quick preset actions
  const handleWordPreset = (words: number) => {
    setWordCount(words);
  };

  const handleGreetingsPreset = (preset: string) => {
    setGreetingsPrefix(preset);
  };

  // Run the generation API
  const handleGenerate = async (forcedTransformation?: string) => {
    if (!rawScript.trim()) {
      setError("Please input a raw source script first.");
      return;
    }

    const headers = checkAccessAndGetHeaders();
    if (!headers) return;

    setLoading(true);
    setError(null);
    setPolishedScript("");
    scriptSavePendingRef.current = true;
    setScriptAnimate(true);
    setScriptStatus("Connecting to the model...");

    const activeTransformation = forcedTransformation || transformation;
    if (forcedTransformation) {
      setTransformation(forcedTransformation);
    }

    const finalWordCount =
      scriptLengthType === "video_duration"
        ? Math.min(20000, Math.max(10, Math.round(videoDuration * 145)))
        : Math.min(20000, Math.max(10, wordCount || 50));

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: modelSettings.scriptGeneration,
          rawScript,
          transformation: activeTransformation,
          language: activeTransformation,
          voicePersona,
          topicNiche,
          targetAudience,
          wordCount: finalWordCount,
          greetingsPrefix,
          includeHooksBodyConclusion,
          customHook,
          tutorialTone,
          fastLiteMode,
          selectedCountries,
          stream: true,
        }),
      });

      if (!response.ok) {
        throw new Error(await readApiError(response, "Failed to generate script."));
      }

      const applyFinal = (data: any) => {
        if (data.modelUsed) {
          setLastModelUsed(data.modelUsed);
        }
        const scriptsMap = data.polishedScripts || {};
        setPolishedScript(data.polishedScript || scriptsMap[activeTransformation] || Object.values(scriptsMap)[0] || "");
      };

      const isStream = (response.headers.get("content-type") || "").includes("text/event-stream");
      if (isStream) {
        let streamed = "";
        let finalData: any = null;
        let streamError: string | null = null;
        await readSseEvents(response, (ev) => {
          if (ev.type === "delta" && typeof ev.text === "string") {
            streamed += ev.text;
            setPolishedScript(streamed);
            setScriptStatus("Writing...");
          } else if (ev.type === "status" && ev.stage === "adjusting") {
            setScriptStatus(`Checking length (${ev.words} of ${ev.target} words)...`);
          } else if (ev.type === "status" && ev.stage === "section") {
            setScriptStatus(`Writing part ${ev.index} of ${ev.total} (${ev.words} of ${ev.target} words so far)...`);
          } else if (ev.type === "done") {
            finalData = ev;
          } else if (ev.type === "error") {
            streamError = ev.error || "Script generation failed.";
          }
        });
        if (streamError) throw new Error(streamError);
        if (finalData) {
          applyFinal(finalData);
        } else if (!streamed.trim()) {
          throw new Error("The connection closed before any text arrived. Check the model and try again.");
        }
      } else {
        applyFinal(await response.json());
      }
    } catch (err: any) {
      setError(err.message || "An error occurred. Check your network or API keys.");
    } finally {
      setLoading(false);
      setScriptStatus("");
    }
  };

  // Copy to clipboard
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    if (!polishedScript) return;
    if (!(await copyText(polishedScript))) {
      setError("Could not access the clipboard. Select the text and press Ctrl/Cmd+C instead.");
      return;
    }
    setCopied(true);
    showToast("Polished script copied to clipboard!", "copy");
    setTimeout(() => setCopied(false), 2000);
  };

  // Download script
  const handleDownload = () => {
    if (!polishedScript) return;
    const element = document.createElement("a");
    const file = new Blob([polishedScript], { type: "text/plain" });
    const objectUrl = URL.createObjectURL(file);
    element.href = objectUrl;
    element.download = `Polished_VO_Script_${transformation}.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    showToast(`Downloading Polished_VO_Script_${transformation}.txt`, "download");
  };

  // YouTube CTR & Social Growth functions
  const handleCopyText = async (text: string, fieldName: string) => {
    if (!(await copyText(text))) {
      setError("Could not access the clipboard. Select the text and press Ctrl/Cmd+C instead.");
      return;
    }
    showToast(`${fieldName} copied to clipboard!`, "copy");
  };

  const handleDownloadTextFile = (text: string, filename: string) => {
    const element = document.createElement("a");
    const file = new Blob([text], { type: "text/plain" });
    element.href = URL.createObjectURL(file);
    element.download = filename;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    showToast(`Downloading ${filename}`, "download");
  };

  const handleGenerateCtr = async () => {
    if (!videoTranscriptInput.trim()) return;
    const headers = checkAccessAndGetHeaders();
    if (!headers) return;

    setCtrLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/generate-ctr", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: modelSettings.scriptGeneration,
          transcript: videoTranscriptInput,
          language: transformation,
          transformation: transformation,
          toggleTitle,
          toggleDescription,
          toggleTimestamps,
          toggleHashtags,
          toggleTags,
          videoDuration: ytVideoDuration,
          targetAudience,
        }),
      });

      if (!response.ok) {
        throw new Error(await readApiError(response, "Failed to generate metadata."));
      }

      const data = await response.json();
      setCtrOutput(data);
    } catch (err: any) {
      setError(err.message || "An error occurred generating CTR metadata.");
    } finally {
      setCtrLoading(false);
    }
  };

  const handleRegenerateCtrField = async (field: "titles" | "description" | "timestamps" | "hashtags" | "tags") => {
    if (!videoTranscriptInput.trim()) return;
    const headers = checkAccessAndGetHeaders();
    if (!headers) return;

    setCtrRegeneratingField(field);
    setError(null);
    try {
      const response = await fetch("/api/regenerate-ctr-field", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: modelSettings.scriptGeneration,
          transcript: videoTranscriptInput,
          field,
          language: transformation,
          transformation: transformation,
          videoDuration: ytVideoDuration,
        }),
      });

      if (!response.ok) {
        throw new Error(await readApiError(response, `Failed to regenerate ${field}.`));
      }

      const data = await response.json();
      setCtrOutput((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          [field]: data[field],
        };
      });
    } catch (err: any) {
      setError(err.message || `An error occurred regenerating ${field}.`);
    } finally {
      setCtrRegeneratingField(null);
    }
  };

  const handleGenerateThumbnailPrompt = async () => {
    if (!thumbnailTranscriptInput.trim()) return;
    const headers = checkAccessAndGetHeaders();
    if (!headers) return;

    setThumbnailLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/generate-thumbnail-prompt", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: modelSettings.promptGeneration,
          transcript: thumbnailTranscriptInput,
          language: thumbTransformation,
          transformation: thumbTransformation,
          bgColor: getActiveBgColor(),
          headline: thumbHeadline,
          smallTagline: thumbSmallTagline,
          textColor: getActiveTextColor(),
          niche: topicNiche,
          format: thumbnailFormat,
          engine: thumbnailEngine,
          characterImage,
          characterImageType,
        }),
      });

      if (!response.ok) {
        throw new Error(await readApiError(response, "Failed to generate thumbnail prompt."));
      }

      const data = await response.json();
      setThumbnailOutput(data);
      try {
        const promptToSave = data?.fluxPrompt || data?.thumbnailPrompt;
        if (promptToSave) {
          localStorage.setItem("script_automation_last_thumbnail_prompt", promptToSave);
        }
      } catch {}
    } catch (err: any) {
      setError(err.message || "An error occurred generating thumbnail prompt.");
    } finally {
      setThumbnailLoading(false);
    }
  };

  const formatCtrOutputText = (data: any) => {
    if (!data) return "";
    let txt = "";
    if (data.titles && data.titles.length > 0) {
      txt += "=== YOUTUBE HIGH-CTR TITLES ===\n";
      data.titles.forEach((t: string, i: number) => {
        txt += `${i + 1}. ${t}\n`;
      });
      txt += "\n";
    }
    if (data.description) {
      txt += "=== SEO OPTIMIZED DESCRIPTION ===\n";
      txt += data.description + "\n\n";
    }
    if (data.timestamps && data.timestamps.length > 0) {
      txt += "=== VIDEO TIMESTAMPS ===\n";
      data.timestamps.forEach((ts: any) => {
        txt += `${ts.time} - ${ts.label}\n`;
      });
      txt += "\n";
    }
    if (data.hashtags && data.hashtags.length > 0) {
      txt += "=== HASHTAGS ===\n";
      txt += data.hashtags.join(" ") + "\n\n";
    }
    if (data.tags && data.tags.length > 0) {
      txt += "=== SEO TAGS ===\n";
      txt += data.tags.join(", ") + "\n\n";
    }
    return txt.trim();
  };

  const formatThumbnailOutputText = (data: any) => {
    if (!data) return "";
    const activeLangObj = TRANSFORMATION_LANGUAGES.find((l) => l.id === thumbTransformation) || { name: "Text" };
    const langLabel = activeLangObj.name.toUpperCase();
    let txt = "";
    if (data.engine === "flux1") {
      txt += `=== 1️⃣ Scene Prompt (Positive Box) — English Visual Prompt ===\n`;
      txt += (data.fluxScenePrompt || data.thumbnailPrompt) + "\n\n";
      txt += "=== 2️⃣ Negative Prompt (Anti-Text) ===\n";
      txt += (data.fluxNegativePrompt || "low quality, blurry, bad anatomy, deformed, extra fingers, text, letters, words, watermark, gibberish script, distorted") + "\n\n";
      txt += `=== 3️⃣ ${langLabel} Poster Text Overlay Fields ===\n`;
      if (data.overlayFields) {
        txt += `heading_text: ${data.overlayFields.heading_text}\n`;
        txt += `tagline_text: ${data.overlayFields.tagline_text}\n`;
        txt += `text_color: ${data.overlayFields.text_color}\n`;
        txt += `stroke_color: ${data.overlayFields.stroke_color}\n`;
        txt += `stroke_width: ${data.overlayFields.stroke_width}\n`;
        txt += `heading_y_percent: ${data.overlayFields.heading_y_percent}\n`;
        txt += `tagline_y_percent: ${data.overlayFields.tagline_y_percent}\n\n`;
      } else {
        txt += "None\n\n";
      }
      txt += "=== 4️⃣ EmptyLatentImage Size ===\n";
      txt += `Width: ${data.emptyLatentImage?.width || 1024}\n`;
      txt += `Height: ${data.emptyLatentImage?.height || 1820}\n`;
    } else {
      txt += "=== CINEMATIC THUMBNAIL PROMPT ===\n";
      txt += data.thumbnailPrompt + "\n\n";
      txt += `=== MAIN ${langLabel} HEADLINE ===\n`;
      txt += data.headlineUrdu + "\n\n";
      txt += `=== SMALL ${langLabel} TAGLINE ===\n`;
      txt += data.smallTaglineUrdu + "\n";
    }
    return txt.trim();
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  // Get voices matching the active transformation
  const getFilteredVoices = () => {
    if (availableVoices.length === 0) return [];
    
    let preferredLangs: string[] = [];
    if (transformation === "hindi") {
      // Both Hindi and Urdu voices are excellent candidates for Urdu accent with Hindi script!
      preferredLangs = ["hi", "ur"];
    } else if (transformation === "urdu-roman") {
      preferredLangs = ["ur", "hi", "en"];
    } else if (transformation === "urdu-writing") {
      preferredLangs = ["ur", "hi"];
    } else {
      preferredLangs = ["en"];
    }

    const filtered = availableVoices.filter(v => 
      preferredLangs.some(lang => v.lang.toLowerCase().startsWith(lang.toLowerCase()))
    );

    return filtered.length > 0 ? filtered : availableVoices;
  };

  // Asynchronous Loading of Speech Synthesis Voices
  useEffect(() => {
    const loadVoices = () => {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        const allVoices = window.speechSynthesis.getVoices();
        setAvailableVoices(allVoices);
      }
    };
    loadVoices();
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
    return () => {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Sync preferred voice based on active voice persona or language selection
  useEffect(() => {
    if (availableVoices.length === 0) return;

    let targetLang = "hi-IN";
    if (transformation === "urdu-writing" || transformation === "urdu-roman") {
      targetLang = "ur-PK";
    } else if (transformation === "english") {
      targetLang = "en-US";
    }

    const pool = availableVoices.filter(v => 
      v.lang.toLowerCase().startsWith(targetLang.toLowerCase().substring(0, 2))
    );

    let defaultVoice = null;
    if (voicePersona === "female") {
      defaultVoice = pool.find(v => 
        v.name.toLowerCase().includes("female") || 
        v.name.toLowerCase().includes("zira") || 
        v.name.toLowerCase().includes("google female") || 
        v.name.toLowerCase().includes("kalpana") ||
        v.name.toLowerCase().includes("lekha") ||
        v.name.toLowerCase().includes("uzma")
      );
    } else {
      defaultVoice = pool.find(v => 
        v.name.toLowerCase().includes("male") || 
        v.name.toLowerCase().includes("david") || 
        v.name.toLowerCase().includes("ravi") ||
        v.name.toLowerCase().includes("hemant") ||
        v.name.toLowerCase().includes("asad")
      );
    }

    if (!defaultVoice && pool.length > 0) {
      defaultVoice = pool[0];
    }
    if (!defaultVoice && transformation === "hindi") {
      // Fallback from Hindi to Urdu or Urdu to Hindi for pronunciation compatibility
      const backupPool = availableVoices.filter(v => v.lang.toLowerCase().startsWith("ur"));
      if (backupPool.length > 0) defaultVoice = backupPool[0];
    }

    if (defaultVoice) {
      setSelectedVoiceName(defaultVoice.name);
    } else if (availableVoices.length > 0) {
      // Find any voice starting with en or just the first
      const enVoice = availableVoices.find(v => v.lang.toLowerCase().startsWith("en")) || availableVoices[0];
      setSelectedVoiceName(enVoice.name);
    }
  }, [transformation, voicePersona, availableVoices]);

  // Text to Speech
  const handleListen = () => {
    if (!polishedScript) return;

    if (isPlayingAudio) {
      window.speechSynthesis.cancel();
      setIsPlayingAudio(false);
      return;
    }

    const newUtterance = new SpeechSynthesisUtterance(polishedScript);
    const voices = window.speechSynthesis.getVoices();
    let preferredVoice = null;

    if (selectedVoiceName) {
      preferredVoice = voices.find(v => v.name === selectedVoiceName);
    }

    if (!preferredVoice) {
      let langCode = "en-US";
      if (transformation === "hindi") {
        langCode = "hi-IN";
      } else if (transformation === "urdu-writing" || transformation === "urdu-roman") {
        langCode = "ur-PK";
      }
      const matchingVoices = voices.filter(v => v.lang.startsWith(langCode) || v.lang.startsWith(langCode.substring(0, 2)));
      
      if (voicePersona === "female") {
        preferredVoice = matchingVoices.find(v => v.name.toLowerCase().includes("female") || v.name.toLowerCase().includes("zira") || v.name.toLowerCase().includes("google female") || v.name.toLowerCase().includes("kalpana"));
      } else {
        preferredVoice = matchingVoices.find(v => v.name.toLowerCase().includes("male") || v.name.toLowerCase().includes("david") || v.name.toLowerCase().includes("ravi"));
      }

      if (!preferredVoice && matchingVoices.length > 0) {
        preferredVoice = matchingVoices[0];
      }
    }

    if (!preferredVoice && voices.length > 0) {
      preferredVoice = voices.find(v => v.lang.startsWith("en")) || voices[0];
    }

    if (preferredVoice) {
      newUtterance.voice = preferredVoice;
    }

    newUtterance.rate = 1.05;
    newUtterance.onend = () => {
      setIsPlayingAudio(false);
    };
    newUtterance.onerror = () => {
      setIsPlayingAudio(false);
    };

    setIsPlayingAudio(true);
    window.speechSynthesis.speak(newUtterance);
  };

  // Quick prefill sample
  const prefillSample = () => {
    setRawScript(
      "Our body has millions of cells that depend entirely on simple hydration. When you drink water, you prevent dehydration headaches, increase logical processing speeds, and flush metabolic toxins. Health experts suggest drinking at least eight to ten glasses of pure water every day to keep your vital organs running at maximum capacity."
    );
  };

  const handleGenerateFromTopic = async () => {
    if (!topicName.trim()) {
      alert("Please enter a topic name first.");
      return;
    }
    const headers = checkAccessAndGetHeaders();
    if (!headers) return;

    setTopicGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/generate-topic", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: modelSettings.rewriteExpand,
          topic: topicName,
          wordCount: Math.min(20000, Math.max(15, topicWordLimit || 50)),
          targetAudience,
          topicNiche,
          tutorialTone,
        }),
      });
      if (!res.ok) throw new Error(await readApiError(res, "Failed to generate script from topic."));
      const data = await res.json();
      setStudioStep("all");
      setRawScript(typeof data.rawScript === "string" ? data.rawScript : "");
      if (data.modelUsed) setLastModelUsed(data.modelUsed);
    } catch (err: any) {
      setError(err.message || "Error generating script from topic.");
    } finally {
      setTopicGenerating(false);
    }
  };

  const handleExtractTranscript = async (mode: "direct" | "gemini" = "direct") => {
    if (!videoUrl.trim()) {
      setError("Please enter a video URL first.");
      return;
    }
    const urlValidation = isValidExternalHttpUrl(videoUrl);
    if (!urlValidation.valid) {
      setError(urlValidation.error || "Please enter a valid http:// or https:// video URL.");
      return;
    }
    const headers = checkAccessAndGetHeaders();
    if (!headers) return;

    if (mode === "gemini") {
    } else {
      setIsExtractingUrl(true);
    }
    setError(null);
    setTranscriptNotice(null);
    try {
      const res = await fetch("/api/extract-transcript", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: modelSettings.youtubeTranscript,
          url: videoUrl.trim(),
          mode,
        }),
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, "Failed to extract transcript."));
      }
      const data = await res.json();
      setStudioStep("all");
      setRawScript(typeof data.transcript === "string" ? data.transcript : "");
      setTranscriptNotice(data.reconstructed && typeof data.notice === "string" ? data.notice : null);
    } catch (err: any) {
      setError(err.message || "Error extracting transcript.");
    } finally {
      setIsExtractingUrl(false);
    }
  };

  const handleGenericFileUpload = async (
    file: File,
    onSuccess: (text: string) => void,
    setLoadingState?: (loading: boolean) => void
  ) => {
    if (!file) return;
    setError(null);

    // Client-side file size check (20MB limit)
    const MAX_FILE_SIZE = 20 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      setError("File exceeds the 20MB size limit. Please upload a smaller document.");
      return;
    }

    const reader = new FileReader();

    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith(".txt") || lowerName.endsWith(".md")) {
      reader.onload = (event) => {
        const text = event.target?.result as string;
        onSuccess(text);
      };
      reader.onerror = () => {
        setError("Failed to read text file. Please try again.");
      };
      reader.readAsText(file);
    } else if (/\.(pdf|docx?)$/.test(lowerName)) {
      reader.onload = async (event) => {
        const base64Data = (event.target?.result as string).split(",")[1];
        const headers = checkAccessAndGetHeaders();
        if (!headers) {
          if (setLoadingState) setLoadingState(false);
          else setLoading(false);
          return;
        }

        if (setLoadingState) setLoadingState(true);
        else setLoading(true);
        try {
          const res = await fetch("/api/parse-file", {
            method: "POST",
            headers,
            body: JSON.stringify({
              model: modelSettings.transcriptCleaning,
              fileName: file.name,
              fileType: file.type,
              fileData: base64Data,
            }),
          });
          if (!res.ok) {
            throw new Error(await readApiError(res, "Failed to read the document."));
          }
          const data = await res.json();
          onSuccess(data.extractedText);
        } catch (err: any) {
          setError(err.message || "Error reading the document.");
        } finally {
          if (setLoadingState) setLoadingState(false);
          else setLoading(false);
        }
      };
      reader.onerror = () => {
        setError("Failed to read the file. Please try again.");
      };
      reader.readAsDataURL(file);
    } else {
      setError("Unsupported file type. Please upload a valid .txt, .md, .pdf or .docx file.");
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleGenericFileUpload(file, setRawScript, setTopicGenerating);
  };

  const handleTranscriptInputFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleGenericFileUpload(file, setTranscriptInput, setScenesLoading);
  };

  const handleVideoTranscriptFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleGenericFileUpload(file, setVideoTranscriptInput, setCtrLoading);
  };

  const handleThumbnailTranscriptFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleGenericFileUpload(file, setThumbnailTranscriptInput, setThumbnailLoading);
  };

  const handleCharacterImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    if (!file.type.startsWith("image/")) {
      setError("Please upload a valid image file (PNG, JPG, JPEG, WEBP).");
      return;
    }

    // Client-side image size check (5MB limit)
    const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_IMAGE_SIZE) {
      setError("Character image exceeds the 5MB size limit. Please upload a smaller image.");
      return;
    }
    
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCharacterImage(reader.result);
        setCharacterImageType(file.type);
        setCharacterImageName(file.name);
      }
    };
    reader.onerror = () => {
      setError("Failed to read image file. Please try again.");
    };
    reader.readAsDataURL(file);
  };

  const handleClearCharacterImage = () => {
    setCharacterImage(null);
    setCharacterImageType(null);
    setCharacterImageName(null);
  };

  const handleGenerateScenes = async () => {
    if (!transcriptInput.trim()) {
      alert("Please paste a transcript first.");
      return;
    }
    const headers = checkAccessAndGetHeaders();
    if (!headers) return;

    setScenesLoading(true);
    setError(null);
    setSceneNotice(null);
    sceneSavePendingRef.current = true;
    setScenes([]);
    setSceneProgress({ done: 0, total: numScenes });
    try {
      const res = await fetch("/api/generate-scenes", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: modelSettings.promptGeneration,
          transcript: transcriptInput,
          numScenes,
          category: contentCategory,
          format: storyboardFormat,
          promptLineCount,
          stream: true,
        }),
      });
      if (!res.ok) throw new Error(await readApiError(res, "Failed to generate scenes."));

      const isStream = (res.headers.get("content-type") || "").includes("text/event-stream");
      let summary: any = null;
      let streamError: string | null = null;
      if (isStream) {
        await readSseEvents(res, (ev) => {
          if (ev.type === "start") {
            setSceneProgress({ done: 0, total: ev.total || numScenes });
          } else if (ev.type === "scene" && ev.scene) {
            setScenes((prev) => {
              const next = prev.filter((sc) => sc.id !== ev.scene.id);
              next.push({ id: ev.scene.id, text: ev.scene.text || "", typing: Boolean(ev.scene.text), failed: Boolean(ev.scene.failed) });
              return next.sort((x, y) => x.id - y.id);
            });
            if (typeof ev.done === "number") setSceneProgress({ done: ev.done, total: ev.total || numScenes });
          } else if (ev.type === "progress") {
            setSceneProgress({ done: ev.done, total: ev.total });
          } else if (ev.type === "done") {
            summary = ev;
          } else if (ev.type === "error") {
            streamError = ev.error || "Scene generation failed.";
          }
        });
      } else {
        summary = await res.json();
        setScenes((summary.scenes || []).map((sc: any) => ({ ...sc, typing: false })));
      }
      if (streamError) throw new Error(streamError);
      if (!summary && !isStream) throw new Error("No scenes were returned.");
      if (summary) {
        const failed: number[] = Array.isArray(summary.failed) ? summary.failed : [];
        const requested = summary.requested || numScenes;
        const generated = typeof summary.generated === "number" ? summary.generated : requested - failed.length;
        if (failed.length > 0) {
          setSceneNotice(
            `${generated} of ${requested} scenes were written. Scene${failed.length > 1 ? "s" : ""} ${failed.slice(0, 12).join(", ")}${failed.length > 12 ? "..." : ""} failed - press Regen on ${failed.length > 1 ? "them" : "it"}.`
          );
        }
        // Final list is authoritative (keeps ids 1..N in order); keep the typing flag of scenes still being typed.
        setScenes((prev) => {
          const typingIds = new Set(prev.filter((sc) => sc.typing).map((sc) => sc.id));
          return (summary.scenes || []).map((sc: any) => ({ ...sc, typing: typingIds.has(sc.id) && Boolean(sc.text) }));
        });
      }
    } catch (err: any) {
      setError(err.message || "Error generating scenes.");
    } finally {
      setScenesLoading(false);
    }
  };

  // First run: nothing configured yet -> offer the quick setup once (it can be skipped; skipping is remembered).
  useEffect(() => {
    if (!envKeyStatus) return;
    const configured =
      envKeyStatus.gemini.configured || envKeyStatus.openai.configured || envKeyStatus.claude.configured || (envKeyStatus.aiProvider === "local" && envKeyStatus.local.configured);
    if (configured) return;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(SETUP_DISMISSED_KEY) === "1";
    } catch {
      // ignore
    }
    if (!dismissed) setIsSetupWizardOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [envKeyStatus]);

  // ---- History: every finished script / storyboard is saved automatically (see server/historyStore.ts) ----
  const scriptSavePendingRef = useRef(false);
  const sceneSavePendingRef = useRef(false);
  useEffect(() => {
    if (loading || !scriptSavePendingRef.current) return;
    scriptSavePendingRef.current = false;
    if (error || !polishedScript.trim()) return; // failed or empty runs are not saved
    saveHistoryEntry({
      type: "script",
      title: makeHistoryTitle("script", { polishedScript, rawScript }),
      data: { rawScript, polishedScript, transformation, voicePersona, topicNiche, targetAudience, wordCount },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);
  useEffect(() => {
    if (scenesLoading || !sceneSavePendingRef.current) return;
    sceneSavePendingRef.current = false;
    const done = scenes.filter((sc) => sc.text.trim());
    if (error || done.length === 0) return;
    const plain = scenes.map((sc) => ({ id: sc.id, text: sc.text }));
    saveHistoryEntry({
      type: "storyboard",
      title: makeHistoryTitle("storyboard", { transcript: transcriptInput, scenes: plain }),
      data: { transcript: transcriptInput, scenes: plain, numScenes, category: topicNiche, storyboardFormat, promptLineCount },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenesLoading]);

  // Put a saved item back into the Studio.
  const restoreFromHistory = (item: HistoryItem) => {
    const d: Record<string, any> = item.data || {};
    setActiveWorkspace("studio");
    setStudioStep("all");
    setError(null);
    setSceneNotice(null);
    if (item.type === "script") {
      setRawScript(String(d.rawScript ?? ""));
      setScriptAnimate(false);
      setPolishedScript(String(d.polishedScript ?? ""));
      if (typeof d.transformation === "string") setTransformation(d.transformation);
      if (d.voicePersona === "female" || d.voicePersona === "male") setVoicePersona(d.voicePersona);
      if (typeof d.topicNiche === "string") setTopicNiche(d.topicNiche);
      if (typeof d.targetAudience === "string") setTargetAudience(d.targetAudience as any);
      if (Number.isFinite(Number(d.wordCount))) setWordCount(Number(d.wordCount));
    } else {
      setTranscriptInput(String(d.transcript ?? ""));
      const list: any[] = Array.isArray(d.scenes) ? d.scenes : [];
      setScenes(
        list.map((sc, i) => {
          const text = String(sc?.text ?? "");
          return { id: Number(sc?.id) || i + 1, text, ...(text.trim() ? {} : { failed: true }) };
        })
      );
      if (Number.isFinite(Number(d.numScenes))) setNumScenes(Math.max(1, Math.min(500, Number(d.numScenes))));
      if (typeof d.category === "string") setTopicNiche(d.category);
      if (["16:9", "9:16", "1:1", "none"].includes(d.storyboardFormat)) setStoryboardFormat(d.storyboardFormat);
      if (Number.isFinite(Number(d.promptLineCount))) setPromptLineCount(Number(d.promptLineCount));
    }
  };

  // Seconds each scene lasts in exports: the Shots Calculator's shot time (default 8 s).
  const exportSecondsPerScene = Math.max(1, parseInt(calcShotSecInput, 10) || 8);
  const exportBaseName = `Storyboard_${contentCategory.replace(/\s+/g, "_")}`;
  const handleExportScenes = (kind: "csv" | "json" | "srt") => {
    const usable = scenes.filter((sc) => sc.text.trim());
    if (usable.length === 0) return;
    if (kind === "csv") downloadTextFile(`${exportBaseName}.csv`, scenesToCsv(scenes, exportSecondsPerScene), "text/csv");
    else if (kind === "json") downloadTextFile(`${exportBaseName}.json`, scenesToJson(scenes, exportSecondsPerScene), "application/json");
    else downloadTextFile(`${exportBaseName}.srt`, scenesToSrt(scenes, exportSecondsPerScene), "application/x-subrip");
  };

  // Retry every scene that failed, one after another (each uses its own part of the story, like the Regen button).
  const failedSceneIds = scenes.filter((sc) => sc.failed && !sc.text.trim()).map((sc) => sc.id);
  const [retryingFailed, setRetryingFailed] = useState(false);
  const handleRetryFailedScenes = async () => {
    if (retryingFailed) return;
    setRetryingFailed(true);
    try {
      for (const id of failedSceneIds) {
        await handleRegenerateSingleScene(id);
      }
      setSceneNotice(null);
    } finally {
      setRetryingFailed(false);
    }
  };

  const handleCopyAllScenes = async () => {
    if (scenes.length === 0) return;
    const allText = scenes.map((s) => `Scene ${s.id}: ${s.text}`).join("\n\n");
    alert((await copyText(allText)) ? "Copied all scene prompts to clipboard!" : "Could not access the clipboard.");
  };

  const handleDownloadAllScenesTxt = () => {
    if (scenes.length === 0) return;
    const allText = scenes.map((s) => `Scene ${s.id}: ${s.text}`).join("\n\n");
    const blob = new Blob([allText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Cinematic_Storyboards_${contentCategory.replace(/\s+/g, "_")}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadAllScenesDocx = () => {
    if (scenes.length === 0) return;
    
    const htmlContent = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head><title>Cinematic Storyboard - ${contentCategory}</title>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; }
        h1 { color: #4F46E5; border-bottom: 1px solid #ddd; padding-bottom: 5px; }
        .scene { margin-bottom: 25px; padding: 15px; border-left: 3px solid #4F46E5; background: #f9f9f9; }
        .scene-title { font-weight: bold; font-size: 14px; margin-bottom: 8px; color: #111; }
      </style>
      </head>
      <body>
        <h1>Cinematic Storyboard Prompts</h1>
        <p><strong>Category:</strong> ${contentCategory} | <strong>Total Scenes:</strong> ${scenes.length}</p>
        ${scenes.map(s => `
          <div class="scene">
            <div><strong>Scene ${s.id}:</strong> ${s.text.replace(/\n/g, "<br/>")}</div>
          </div>
        `).join("")}
      </body>
      </html>
    `;

    const blob = new Blob([htmlContent], { type: "application/msword;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Cinematic_Storyboards_${contentCategory.replace(/\s+/g, "_")}.doc`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleClearAllScenes = () => {
    setScenes([]);
    setTranscriptInput("");
  };

  const handleCopySingleScene = async (text: string) => {
    alert((await copyText(text)) ? "Copied scene prompt to clipboard!" : "Could not access the clipboard.");
  };

  const handleDownloadSingleScene = (id: number, text: string) => {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Scene_${id}_Prompt.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleRegenerateSingleScene = async (id: number) => {
    const headers = checkAccessAndGetHeaders();
    if (!headers) return;

    const previous = scenes.find((s) => s.id === id)?.text || "";
    setScenes((prev) =>
      prev.map((s) => (s.id === id ? { ...s, loading: true } : s))
    );

    try {
      const res = await fetch("/api/regenerate-scene", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: modelSettings.promptGeneration,
          transcript: transcriptInput,
          sceneNumber: id,
          totalScenes: scenes.length,
          category: contentCategory,
          previousPrompt: previous,
          format: storyboardFormat,
          promptLineCount,
        }),
      });
      if (!res.ok) throw new Error(await readApiError(res, "Failed to regenerate single scene."));
      const data = await res.json();
      setScenes((prev) =>
        prev.map((s) => (s.id === id ? { ...s, text: data.sceneText, loading: false, failed: false, typing: true } : s))
      );
    } catch (err: any) {
      alert("Error regenerating scene: " + err.message);
      setScenes((prev) =>
        prev.map((s) => (s.id === id ? { ...s, loading: false } : s))
      );
    }
  };

  const handleEditSceneText = (id: number, newText: string) => {
    setScenes((prev) =>
      prev.map((s) => (s.id === id ? { ...s, text: newText } : s))
    );
  };

  const isLight = theme.isLight;

  const panelShadow = isLight
    ? "0 12px 32px -4px rgba(0, 0, 0, 0.08), 0 4px 12px -3px rgba(0, 0, 0, 0.03)"
    : "0 16px 36px -4px rgba(0, 0, 0, 0.65), 0 6px 16px -4px rgba(0, 0, 0, 0.45)";

  return (
    <div className={`min-h-screen ${theme.rootBg} ${theme.textColor} font-sans overflow-x-hidden p-3 sm:p-5 transition-colors duration-200`}>
      {/* Top User Navigation Header */}
      <UserHeader />

      {/* Provider Configuration, Settings & Guide Modals */}
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
        canDismiss={true}
      />
      <SettingsModal isOpen={isSettingsModalOpen} onClose={() => setIsSettingsModalOpen(false)} />
      <CommandPalette
        light={theme.isLight}
        commands={[
          { id: "studio", label: "Go to Studio", words: "script storyboard", run: () => setActiveWorkspace("studio") },
          { id: "chat", label: "Go to AI Workspace", words: "chat agent", run: () => setActiveWorkspace("chat") },
          { id: "models", label: "Configure AI provider and local models", words: "api key engine gguf", run: () => setIsApiKeyModalOpen(true) },
          { id: "settings", label: "Open Settings", words: "preferences updates", run: () => setIsSettingsModalOpen(true) },
          { id: "theme", label: theme.isLight ? "Switch to Night mode" : "Switch to Day mode", words: "theme dark light", run: () => setCurrentTheme(theme.isLight ? "Night" : "Day") },
          { id: "guide", label: "Open tutorial guide", words: "help manual", run: () => setIsTutorialModalOpen(true) },
        ]}
      />
      <UpdateCards colors={{ accent: theme.accentColor, text: theme.textColorCode, muted: theme.secondaryTextColorCode, card: theme.cardBgCode, border: theme.cardBorderCode }} />
      <TutorialGuideModal />
      <SetupWizard />
      <HistoryModal isOpen={isHistoryModalOpen} onClose={() => setIsHistoryModalOpen(false)} onOpenItem={restoreFromHistory} />

      {activeWorkspace === "chat" ? (
        <div className="relative z-10 w-full pt-3">
          <DesktopAIChatWorkspace onSendToStudio={handleSendFromChatToStudio} />
        </div>
      ) : (
      <div className="relative z-10 w-full space-y-5">
        
        {/* UPPER HEADER */}
        <header
          className="glass-panel px-4 py-2 rounded-2xl border flex flex-col lg:flex-row items-center justify-between gap-2"
          style={{
            borderColor: theme.accentColor,
            boxShadow: panelShadow
          }}
        >
          <div className="flex items-center gap-3.5">
            <div className="h-9 w-9 rounded-xl glass-card border flex items-center justify-center shadow-lg" style={{ borderColor: `${theme.accentColor}60`, color: theme.accentColor }}>
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-display font-extrabold tracking-tight flex items-center gap-2" style={{ color: theme.textColorCode }}>
                <span className="text-[28px] font-extrabold" style={{ fontSize: "28px", fontWeight: 800 }}>Script Automation Studio</span>
              </h1>
              <p className="text-xs text-gray-400 font-mono mt-0.5">
                Desktop Script Rephrasing, Storyboard Prompts &amp; Production Suite
              </p>
            </div>
          </div>

          {/* Simple text block, right-aligned opposite to title, no border, no stroke, no url button */}
          <div className="text-center lg:text-right space-y-1">
            <p className="text-[10px] font-mono text-gray-400 uppercase tracking-widest">
              Script Automation Architect
            </p>
            <p className="text-xs md:text-sm font-display font-bold tracking-wide" style={{ color: theme.textColorCode }}>
              MUHAMMAD TEHSEEN IRSHAD
            </p>
            {/* Clickable Social Icons under Muhammad Tehseen Irshad */}
            <div className="flex items-center justify-center lg:justify-end gap-3 pt-1">
              <a href="https://www.youtube.com/@monivisualpro" target="_blank" rel="noopener noreferrer" title="YouTube" className="p-1.5 rounded-xl glass-button border hover:scale-110 transition-transform" style={{ borderColor: `${theme.accentColor}30` }}>
                <Youtube className="h-4 w-4" style={{ color: theme.iconColor }} />
              </a>
              <a href="https://www.instagram.com/monivisualpro" target="_blank" rel="noopener noreferrer" title="Instagram" className="p-1.5 rounded-xl glass-button border hover:scale-110 transition-transform" style={{ borderColor: `${theme.accentColor}30` }}>
                <Instagram className="h-4 w-4" style={{ color: theme.iconColor }} />
              </a>
              <a href="https://web.facebook.com/monivisualpro" target="_blank" rel="noopener noreferrer" title="Facebook" className="p-1.5 rounded-xl glass-button border hover:scale-110 transition-transform" style={{ borderColor: `${theme.accentColor}30` }}>
                <Facebook className="h-4 w-4" style={{ color: theme.iconColor }} />
              </a>
              <a href="https://www.tiktok.com/@monivisualpro" target="_blank" rel="noopener noreferrer" title="TikTok" className="p-1.5 rounded-xl glass-button border hover:scale-110 transition-transform" style={{ borderColor: `${theme.accentColor}30` }}>
                <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" style={{ color: theme.iconColor }}>
                  <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"/>
                </svg>
              </a>
              <a href="https://wa.me/923036557989" target="_blank" rel="noopener noreferrer" title="WhatsApp" className="p-1.5 rounded-xl glass-button border hover:scale-110 transition-transform" style={{ borderColor: `${theme.accentColor}30` }}>
                <MessageCircle className="h-4 w-4" style={{ color: theme.iconColor }} />
              </a>
              <a href="https://www.linkedin.com/in/monivisualpro" target="_blank" rel="noopener noreferrer" title="LinkedIn" className="p-1.5 rounded-xl glass-button border hover:scale-110 transition-transform" style={{ borderColor: `${theme.accentColor}30` }}>
                <Linkedin className="h-4 w-4" style={{ color: theme.iconColor }} />
              </a>
            </div>
          </div>
        </header>

        <StudioSteps step={studioStep} onStep={setStudioStep} color={theme.textColorCode} border={theme.cardBorderCode} accent={theme.accentColor} />

        {/* WORKSPACE ARRANGEMENT */}
        <div className="grid grid-cols-1 lg:grid-cols-[26%_minmax(0,1fr)] gap-5">
          
          {/* LEFT INTERACTIVE CONTROLS COLUMN (~26% width on desktop, ~30% narrower than right pair cards) */}
          <div className="min-w-0 space-y-4">
            
            {/* VOICE PERSONA CARD - ROUNDED GLASS TABS */}
            <VoicePersonaCard panelShadow={panelShadow} setVoicePersona={setVoicePersona} theme={theme} voicePersona={voicePersona} />

            {/* TOPIC DOMAIN / NICHE SEARCHABLE DROPDOWN */}
            <NicheDropdownCard isNicheDropdownOpen={isNicheDropdownOpen} nicheSearchQuery={nicheSearchQuery} panelShadow={panelShadow} setIsNicheDropdownOpen={setIsNicheDropdownOpen} setNicheSearchQuery={setNicheSearchQuery} setTopicNiche={setTopicNiche} theme={theme} topicNiche={topicNiche} />

            {/* TUTORIAL & LITERATURE TONES SEARCHABLE DROPDOWN */}
            <ToneDropdownCard isToneDropdownOpen={isToneDropdownOpen} panelShadow={panelShadow} setIsToneDropdownOpen={setIsToneDropdownOpen} setToneSearchQuery={setToneSearchQuery} setTutorialTone={setTutorialTone} theme={theme} toneSearchQuery={toneSearchQuery} tutorialTone={tutorialTone} />

            {/* TRANSFORMATION OPTIONS & MULTI-LANGUAGE ENGINE */}
            <LanguageDropdownCard isLangDropdownOpen={isLangDropdownOpen} languageSearchQuery={languageSearchQuery} panelShadow={panelShadow} setIsLangDropdownOpen={setIsLangDropdownOpen} setLanguageSearchQuery={setLanguageSearchQuery} setTransformation={setTransformation} theme={theme} transformation={transformation} />

            <details className="space-y-5">
              <summary className="cursor-pointer rounded-xl border px-4 py-3 text-xs font-bold uppercase tracking-widest" style={{ color: theme.textColorCode, borderColor: theme.cardBorderCode }}>
                Advanced options
              </summary>
            {/* TARGET AUDIENCE (8-TIER DEMOGRAPHIC ENGINE) */}
            <TargetAudienceCard isAudienceDropdownOpen={isAudienceDropdownOpen} panelShadow={panelShadow} setIsAudienceDropdownOpen={setIsAudienceDropdownOpen} setTargetAudience={setTargetAudience} targetAudience={targetAudience} theme={theme} />

            {/* TARGET REGIONS / COUNTRIES */}
            <TargetRegionsCard countrySearchQuery={countrySearchQuery} isCountryDropdownOpen={isCountryDropdownOpen} panelShadow={panelShadow} selectedCountries={selectedCountries} setCountrySearchQuery={setCountrySearchQuery} setIsCountryDropdownOpen={setIsCountryDropdownOpen} setSelectedCountries={setSelectedCountries} theme={theme} />

            {/* SCRIPT LENGTH TYPE & DETAILS */}
            <ScriptLengthCard handleWordPreset={handleWordPreset} panelShadow={panelShadow} scriptLengthType={scriptLengthType} setScriptLengthType={setScriptLengthType} setVideoDuration={setVideoDuration} setWordCount={setWordCount} theme={theme} videoDuration={videoDuration} wordCount={wordCount} />

            {/* GREETINGS PREFIX / BEGINNING - ASSALAMU ALAIKUM FIRST */}
            <GreetingsPrefixCard greetingsPrefix={greetingsPrefix} handleGreetingsPreset={handleGreetingsPreset} panelShadow={panelShadow} setGreetingsPrefix={setGreetingsPrefix} theme={theme} />

            {/* CUSTOM HOOK & STRUCTURING - DEFAULT WHAT DO YOU KNOW? */}
            <CustomHookCard customHook={customHook} includeHooksBodyConclusion={includeHooksBodyConclusion} panelShadow={panelShadow} setCustomHook={setCustomHook} setIncludeHooksBodyConclusion={setIncludeHooksBodyConclusion} theme={theme} />

            {/* Added line right under the Custom Hook Input div */}
            <div className="border-b my-4" style={{ borderColor: `${theme.accentColor}20` }} />

            </details>

            {/* MOVED: YouTube and social media growth strategist */}
            <YoutubeStrategistCard panelShadow={panelShadow} scrollToSection={scrollToSection} setToggleDescription={setToggleDescription} setToggleHashtags={setToggleHashtags} setToggleTags={setToggleTags} setToggleTimestamps={setToggleTimestamps} setToggleTitle={setToggleTitle} setYtVideoDuration={setYtVideoDuration} theme={theme} toggleDescription={toggleDescription} toggleHashtags={toggleHashtags} toggleTags={toggleTags} toggleTimestamps={toggleTimestamps} toggleTitle={toggleTitle} ytVideoDuration={ytVideoDuration} />

            {/* MOVED: thumbnail director and Tagline */}
            <ThumbnailDirectorCard bgType={bgType} customBgGrad1={customBgGrad1} customBgGrad2={customBgGrad2} customBgSolid={customBgSolid} customTextCol1={customTextCol1} customTextCol2={customTextCol2} isThumbLangDropdownOpen={isThumbLangDropdownOpen} panelShadow={panelShadow} setBgType={setBgType} setCustomBgGrad1={setCustomBgGrad1} setCustomBgGrad2={setCustomBgGrad2} setCustomBgSolid={setCustomBgSolid} setCustomTextCol1={setCustomTextCol1} setCustomTextCol2={setCustomTextCol2} setIsThumbLangDropdownOpen={setIsThumbLangDropdownOpen} setTextType={setTextType} setThumbBgColor={setThumbBgColor} setThumbHeadline={setThumbHeadline} setThumbLangSearchQuery={setThumbLangSearchQuery} setThumbSmallTagline={setThumbSmallTagline} setThumbTextColor={setThumbTextColor} setThumbTransformation={setThumbTransformation} setTopicNiche={setTopicNiche} textType={textType} theme={theme} thumbBgColor={thumbBgColor} thumbHeadline={thumbHeadline} thumbLangSearchQuery={thumbLangSearchQuery} thumbSmallTagline={thumbSmallTagline} thumbTextColor={thumbTextColor} thumbTransformation={thumbTransformation} topicNiche={topicNiche} />

          </div>

          {/* RIGHT PANELS AREA (~74% width on desktop) */}
          <div className="min-w-0 space-y-5">
            
            {studioStep === "home" && (
              <StudioHome
                color={theme.textColorCode} border={theme.cardBorderCode} accent={theme.accentColor}
                onStart={(p) => {
                  if (p) {
                    setTutorialTone(p.tone);
                    setTransformation(p.language);
                    setScriptLengthType("word_count");
                    setWordCount(p.words);
                  }
                  setStudioStep("input");
                }}
                onChat={() => setActiveWorkspace("chat")}
                onModels={() => setIsApiKeyModalOpen(true)}
              />
            )}

            <div className="space-y-5" hidden={studioStep !== "input" && studioStep !== "all"}>
            {/* INPUT SOURCE EXTRACTOR & GENERATOR TABS */}
            <div className="glass-card p-5 rounded-2xl backdrop-blur-none space-y-4 transition-all duration-300 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3" style={{ borderColor: `${theme.accentColor}30` }}>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-extrabold tracking-wider uppercase" style={{ color: theme.textColorCode }}>Input Source:</span>
                  <div className="flex items-center gap-1.5 p-1 rounded-2xl border glass-card" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}25` }}>
                    {(["topic", "url", "files"] as const).map((source) => (
                      <button
                        key={source}
                        onClick={() => setInputSource(source)}
                        className={`glass-button px-3 py-1.5 rounded-xl text-[10px] font-mono tracking-wider transition-all duration-300 uppercase cursor-pointer border ${
                          inputSource === source ? "font-extrabold shadow-md scale-100" : "border-transparent opacity-70"
                        }`}
                        style={inputSource === source ? {
                          backgroundColor: theme.accentColor,
                          color: "#ffffff",
                          borderColor: theme.accentColor
                        } : {
                          color: theme.textColorCode
                        }}
                      >
                        {source === "topic" ? "● Topic" : source === "url" ? "● Video URL" : "● Files"}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  id="btn-prefill"
                  onClick={prefillSample}
                  className="glass-button text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer px-4 py-2 rounded-xl border transition-all duration-300 active:scale-95 shadow-md"
                  style={{
                    borderColor: theme.accentColor,
                    backgroundColor: `${theme.accentColor}18`,
                    color: theme.textColorCode
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Insert Sample Script
                </button>
              </div>

              {/* TAB CONTENT */}
              <div>
                {inputSource === "topic" && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-6 space-y-1.5 relative">
                      <label className="text-[10px] font-mono uppercase tracking-wider block opacity-75" style={{ color: theme.textColorCode }}>Topic</label>
                      <div className="relative flex items-center">
                        <input
                          type="text"
                          value={topicName}
                          onChange={(e) => setTopicName(e.target.value)}
                          placeholder="e.g. Benefits of Intermittent Fasting, Quantum Physics Explained..."
                          className="glass-input w-full rounded-xl py-2 pl-4 pr-10 text-xs font-mono focus:outline-none transition-all duration-300"
                          style={{
                            backgroundColor: theme.inputBg,
                            borderColor: theme.isLight ? "#E2E5EB" : "transparent",
                            color: theme.textColorCode
                          }}
                        />
                        
                        {/* Mic Icon / STT button */}
                        <div className="absolute right-2.5 flex items-center gap-1.5">
                          {listeningInput === "topic" ? (
                            <button
                              type="button"
                              onClick={stopSpeechToText}
                              className={`glass-button p-1 rounded-lg bg-red-950/40 border border-red-900/40 hover:bg-red-900 hover:text-white transition-all cursor-pointer ${theme.isLight ? "text-[#111827]" : "text-white"}`}
                              title="Stop listening"
                             aria-label="Stop listening">
                              <MicOff className="h-3.5 w-3.5 animate-pulse" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startSpeechToText("topic")}
                              className="glass-button p-1 rounded-lg transition-all cursor-pointer border"
                              style={{
                                backgroundColor: `${theme.accentColor}08`,
                                borderColor: `${theme.accentColor}25`,
                                color: theme.textColorCode
                              }}
                              title="Speech to Text"
                             aria-label="Speech to Text">
                              <Mic className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Gemini STT Animation Wave Overlay */}
                      <AnimatePresence>
                        {listeningInput === "topic" && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="absolute inset-x-0 bottom-0 top-[18px] bg-black/95 rounded-xl flex items-center justify-between px-3 z-20 border glass-card"
                            style={{ borderColor: theme.accentColor }}
                          >
                            <span className="text-[10px] font-mono uppercase tracking-wider animate-pulse flex items-center gap-1" style={{ color: "#FFFFFF" }}>
                              <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
                              Listening...
                            </span>
                            
                            {/* Gemini Waveform */}
                            <div className="flex items-end gap-1 h-5 mr-2">
                              <motion.div className="w-1 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["20%", "80%", "20%"] }} transition={{ duration: 0.6, repeat: Infinity, ease: "easeInOut" }} />
                              <motion.div className="w-1 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["40%", "100%", "40%"] }} transition={{ duration: 0.5, repeat: Infinity, ease: "easeInOut", delay: 0.1 }} />
                              <motion.div className="w-1 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["15%", "75%", "15%"] }} transition={{ duration: 0.7, repeat: Infinity, ease: "easeInOut", delay: 0.25 }} />
                              <motion.div className="w-1 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["50%", "90%", "50%"] }} transition={{ duration: 0.4, repeat: Infinity, ease: "easeInOut", delay: 0.15 }} />
                              <motion.div className="w-1 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["25%", "60%", "25%"] }} transition={{ duration: 0.8, repeat: Infinity, ease: "easeInOut", delay: 0.3 }} />
                            </div>

                            <button
                              type="button"
                              onClick={stopSpeechToText}
                              className="glass-button text-[9px] font-mono text-white hover:opacity-90 px-1.5 py-0.5 rounded bg-red-950/40 border border-red-900/40 transition-all hover:bg-red-900"
                            >
                              Stop
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                    <div className="md:col-span-3 space-y-1.5">
                      <label className="text-[10px] font-mono uppercase tracking-wider block opacity-75" style={{ color: theme.textColorCode }}>Word Count Limit</label>
                      <input
                        type="number"
                        min="15"
                        max="20000"
                        value={topicWordLimit || ""}
                        onChange={(e) => {
                          const parsed = parseInt(e.target.value, 10);
                          setTopicWordLimit(isNaN(parsed) ? 0 : Math.min(20000, Math.max(0, parsed)));
                        }}
                        onBlur={() => setTopicWordLimit((prev) => Math.min(20000, Math.max(15, prev || 100)))}
                        className="glass-input w-full rounded-xl py-2 px-4 text-xs font-mono focus:outline-none transition-all duration-300"
                        style={{
                          backgroundColor: theme.inputBg,
                          borderColor: theme.isLight ? "#E2E5EB" : "transparent",
                          color: theme.textColorCode
                        }}
                      />
                    </div>
                    <div className="md:col-span-3">
                      <button
                        onClick={handleGenerateFromTopic}
                        disabled={topicGenerating || !topicName.trim()}
                        className={`glass-button w-full py-2 px-4 rounded-xl font-mono text-xs font-extrabold uppercase transition-all duration-300 flex items-center justify-center gap-2 border cursor-pointer shadow-lg`}
                        style={topicName.trim() && !topicGenerating ? {
                          backgroundColor: theme.accentColor,
                          borderColor: theme.accentColor,
                          color: "#ffffff"
                        } : {
                          backgroundColor: `${theme.accentColor}08`,
                          borderColor: `${theme.accentColor}25`,
                          color: theme.textColorCode,
                          opacity: 0.5,
                          cursor: "not-allowed"
                        }}
                      >
                        {topicGenerating ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> GENERATING...
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" /> GENERATE DRAFT
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {inputSource === "url" && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-6 space-y-1.5">
                      <label className="text-[10px] font-mono uppercase tracking-wider block opacity-75" style={{ color: theme.textColorCode }}>Paste URL (YouTube / Facebook / TikTok / Instagram)</label>
                      <input
                        type="url"
                        value={videoUrl}
                        onChange={(e) => setVideoUrl(e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=..."
                        className="glass-input w-full rounded-xl py-2 px-4 text-xs font-mono focus:outline-none transition-all duration-300"
                        style={{
                          backgroundColor: theme.inputBg,
                          borderColor: theme.accentColor,
                          borderWidth: "1px",
                          borderStyle: "solid",
                          color: theme.textColorCode
                        }}
                      />
                    </div>
                    <div className="md:col-span-6">
                      <button
                        onClick={() => handleExtractTranscript("direct")}
                        disabled={isExtractingUrl || !videoUrl.trim()}
                        className={`glass-button w-full py-2 px-4 rounded-xl font-mono text-xs font-extrabold uppercase transition-all duration-300 flex items-center justify-center gap-2 border cursor-pointer shadow-lg`}
                        style={videoUrl.trim() && !isExtractingUrl ? {
                          backgroundColor: theme.accentColor,
                          borderColor: theme.accentColor,
                          color: "#ffffff"
                        } : {
                          backgroundColor: `${theme.accentColor}08`,
                          borderColor: `${theme.accentColor}25`,
                          color: theme.textColorCode,
                          opacity: 0.5,
                          cursor: "not-allowed"
                        }}
                      >
                        {isExtractingUrl ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> EXTRACTING TRANSCRIPT...
                          </>
                        ) : (
                          <>
                            <RefreshCw className="h-3.5 w-3.5" /> GET YOUTUBE TRANSCRIPT
                          </>
                        )}
                      </button>
                    </div>
                    {transcriptNotice && (
                      <p
                        role="status"
                        className="md:col-span-12 text-[11px] font-mono leading-relaxed rounded-lg px-3 py-2 border"
                        style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}55`, backgroundColor: `${theme.accentColor}12` }}
                      >
                        ⚠ {transcriptNotice}
                      </p>
                    )}
                  </div>
                )}

                {inputSource === "files" && (
                  <div className="flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-6 transition-all duration-300 group glass-card" style={{ borderColor: `${theme.accentColor}40`, backgroundColor: `${theme.accentColor}05` }}>
                    <input
                      type="file"
                      id="file-source-upload"
                      accept=".txt,.md,.pdf,.docx"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <label
                      htmlFor="file-source-upload"
                      className="flex flex-col items-center gap-2.5 cursor-pointer text-center"
                    >
                      <div className="h-10 w-10 rounded-full flex items-center justify-center transition-all duration-300 group-hover:scale-110 border glass-button" style={{ backgroundColor: `${theme.accentColor}12`, borderColor: theme.accentColor, color: theme.accentColor }}>
                        <Plus className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-xs font-mono font-semibold" style={{ color: theme.textColorCode }}>Click or Drag & Drop File</p>
                        <p className="text-[10px] font-mono opacity-70 mt-1" style={{ color: theme.textColorCode }}>Accepts .txt, .md, .pdf and .docx files</p>
                      </div>
                    </label>
                  </div>
                )}
              </div>
            </div>

            {/* INSTRUCTIONAL PLACEMENT RULE:
                "Place the 'fast light mood' and 'generative script' above the download tabs and the output Tab."
                Here is the stunning, horizontal generation and options bar! Positioned prominently right on top of the workspaces.
            */}
            <div className="glass-card p-4 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4 transition-all duration-300 border" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
              
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl flex items-center justify-center glass-card" style={{ backgroundColor: `${theme.accentColor}15`, color: theme.accentColor }}>
                  <Sliders className="h-4.5 w-4.5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono tracking-widest uppercase block font-extrabold" style={{ color: theme.textColorCode }}>Automation Command Console</span>
                  <p className="text-xs opacity-75" style={{ color: theme.textColorCode }}>Set options &amp; generate your transformed voiceover script</p>
                </div>
              </div>

              {/* ACTION TOGGLES AND BRIGHT TRIGGER BUTTON */}
              <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
                
                {/* FAST LITE MODE CAPULE TOGGLE */}
                <div className="flex items-center gap-2 p-1.5 rounded-2xl border transition-all duration-300 glass-card" style={{ backgroundColor: theme.inputBg, borderColor: `${theme.accentColor}30` }}>
                  <button
                    id="toggle-fast-lite"
                    onClick={() => setFastLiteMode(!fastLiteMode)}
                    className={`glass-button py-1.5 px-4 rounded-xl text-xs font-mono font-extrabold flex items-center gap-1.5 transition-all duration-300 hover:scale-103 active:scale-95 border ${
                      fastLiteMode ? "shadow-md scale-100" : "border-transparent opacity-70"
                    }`}
                    style={fastLiteMode ? {
                      backgroundColor: `${theme.accentColor}25`,
                      color: theme.textColorCode,
                      borderColor: theme.accentColor
                    } : {
                      color: theme.textColorCode
                    }}
                  >
                    <Zap className={`h-3.5 w-3.5 ${fastLiteMode ? "animate-bounce" : ""}`} style={{ color: fastLiteMode ? theme.accentColor : "inherit", fill: fastLiteMode ? theme.accentColor : "none" }} />
                    FAST LITE MODE
                  </button>
                </div>

                {/* GENERATE SCRIPT CAPULE BUTTON */}
                <button
                  id="btn-generate-script"
                  onClick={() => handleGenerate()}
                  disabled={loading || !rawScript.trim()}
                  className={`glass-button py-3 px-8 rounded-2xl font-display text-xs font-extrabold tracking-widest uppercase transition-all duration-300 flex items-center justify-center gap-2 border cursor-pointer shadow-xl hover:scale-105 active:scale-95`}
                  style={rawScript.trim() ? {
                    backgroundColor: theme.accentColor,
                    borderColor: theme.accentColor,
                    color: "#ffffff"
                  } : {
                    backgroundColor: `${theme.accentColor}08`,
                    borderColor: `${theme.accentColor}25`,
                    color: theme.textColorCode,
                    opacity: 0.5,
                    cursor: "not-allowed"
                  }}
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> REPHRASING...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 animate-spin" /> GENERATE SCRIPT
                    </>
                  )}
                </button>

              </div>
            </div>

            <RenderingProgressBar
              active={loading}
              accentColor={theme.accentColor}
              secondaryAccentColor={theme.secondaryAccentColor}
              textColor={theme.textColorCode}
              isLight={theme.isLight}
              title="RENDERING SCRIPT"
              stages={[
                `Applying ${transformation.toUpperCase()} & ${includeHooksBodyConclusion ? "Hook/Body/Conclusion" : "Continuous Body"}...`,
                "Generating plagiarism-free voiceover prose...",
                `Verifying exact ${scriptLengthType === "video_duration" ? Math.round(videoDuration * 145) : wordCount}-word target...`,
                "Polishing final output...",
              ]}
            />

            </div>
            <div className="space-y-5" hidden={studioStep !== "script" && studioStep !== "all"}>
            {/* SCRIPT WORKSPACE COLUMNS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              
              {/* SOURCE SCRIPT INPUT BOX */}
              <div className="glass-card flex flex-col h-[480px] rounded-2xl overflow-hidden transition-all duration-150 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
                <div className="px-5 py-3 border-b flex items-center justify-between glass-card" style={{ borderColor: `${theme.accentColor}30`, backgroundColor: `${theme.accentColor}08` }}>
                  <span className="text-xs font-mono font-extrabold tracking-wider flex items-center gap-2" style={{ color: theme.textColorCode }}>
                    <PenLine className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
                    SOURCE SCRIPT INPUT
                  </span>
                  <span className="glass-card text-[10px] font-mono px-3 py-1 rounded-xl border" style={{ backgroundColor: theme.inputBg, borderColor: `${theme.accentColor}30`, color: theme.textColorCode }}>
                    {rawScript.length} CHARACTERS
                  </span>
                </div>
                <RenderingProgressBar
                  active={topicGenerating}
                  compact
                  accentColor={theme.accentColor}
                  secondaryAccentColor={theme.secondaryAccentColor}
                  textColor={theme.textColorCode}
                  isLight={theme.isLight}
                  title="DRAFTING"
                  stages={[
                    `Researching "${topicName || "topic"}"...`,
                    `Writing ${topicWordLimit}-word source draft...`,
                    "Formatting raw script...",
                  ]}
                />
                
                <div className="flex-1 relative">
                  <textarea
                    id="textarea-raw-script"
                    value={rawScript}
                    onChange={(e) => setRawScript(e.target.value)}
                    onKeyDown={(e) => {
                      // Ctrl+Enter (Cmd+Enter on Mac) starts the script
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !loading) {
                        e.preventDefault();
                        handleGenerate();
                      }
                    }}
                    placeholder="Provide your script, video notes, medical findings, or tech ideas here. Any input language is supported. The engine completely rewrites your ideas into highly fluent wording with no plagiarism..."
                    className="w-full h-full bg-transparent resize-none p-5 text-xs md:text-sm focus:outline-none placeholder-gray-500 leading-relaxed font-mono transition-all duration-300 pr-12"
                    style={{ color: theme.textColorCode }}
                  />
                  
                  {/* Controls container in bottom right corner */}
                  <div className="absolute bottom-4 right-4 flex items-center gap-2 z-10">
                    {listeningInput === "rawScript" ? (
                      <button
                        type="button"
                        onClick={stopSpeechToText}
                        className="glass-button p-2.5 rounded-full bg-red-950/80 text-white border border-red-800/80 hover:bg-red-900 transition-all cursor-pointer shadow-lg flex items-center justify-center"
                        title="Stop speech-to-text"
                       aria-label="Stop speech-to-text">
                        <MicOff className="h-4 w-4 animate-bounce text-white" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startSpeechToText("rawScript")}
                        className="glass-button p-2.5 rounded-full border transition-all cursor-pointer shadow-lg flex items-center justify-center hover:scale-110 active:scale-95"
                        style={{
                          backgroundColor: `${theme.accentColor}12`,
                          borderColor: theme.accentColor,
                          color: theme.textColorCode
                        }}
                        title="Speak to enter script"
                       aria-label="Speak to enter script">
                        <Mic className="h-4 w-4" />
                      </button>
                    )}

                    {rawScript && (
                      <button
                        id="btn-clear-raw"
                        onClick={() => setRawScript("")}
                        className={`glass-button p-2 rounded-xl bg-red-950/30 border border-red-900/40 hover:bg-red-900 hover:text-white transition-all duration-300 cursor-pointer hover:scale-105 active:scale-95 ${theme.isLight ? "text-[#111827]" : "text-white"}`}
                        title="Clear text"
                       aria-label="Clear text">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {/* Gemini listening wave animation overlay */}
                  <AnimatePresence>
                    {listeningInput === "rawScript" && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="absolute inset-0 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-6 space-y-5 z-20 border glass-card"
                        style={{ borderColor: theme.accentColor }}
                      >
                        <div className="flex items-center gap-2">
                          <span className="h-3 w-3 rounded-full bg-red-500 animate-ping" />
                          <h3 className="text-sm font-mono uppercase tracking-widest font-black" style={{ color: "#FFFFFF" }}>
                            Gemini Voice Scriptwriter Active
                          </h3>
                        </div>
                        <p className="text-xs text-gray-400 max-w-sm text-center leading-relaxed font-mono">
                          Speak your script ideas, narration drafts, or notes. Your voice is captured in real-time.
                        </p>
                        
                        {/* Gemini Waveform */}
                        <div className="flex items-end gap-1.5 h-10 px-6 py-2 rounded-full border glass-card" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}30` }}>
                          <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["15%", "85%", "15%"] }} transition={{ duration: 0.6, repeat: Infinity, ease: "easeInOut" }} />
                          <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["40%", "100%", "40%"] }} transition={{ duration: 0.5, repeat: Infinity, ease: "easeInOut", delay: 0.08 }} />
                          <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["20%", "70%", "20%"] }} transition={{ duration: 0.7, repeat: Infinity, ease: "easeInOut", delay: 0.16 }} />
                          <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["50%", "95%", "50%"] }} transition={{ duration: 0.4, repeat: Infinity, ease: "easeInOut", delay: 0.12 }} />
                          <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["10%", "60%", "10%"] }} transition={{ duration: 0.8, repeat: Infinity, ease: "easeInOut", delay: 0.2 }} />
                          <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["35%", "80%", "35%"] }} transition={{ duration: 0.55, repeat: Infinity, ease: "easeInOut", delay: 0.14 }} />
                        </div>

                        <button
                          type="button"
                          onClick={stopSpeechToText}
                          className="glass-button px-5 py-2 rounded-xl bg-red-950/30 hover:bg-red-900 border border-red-900/60 text-white text-xs font-mono transition-all cursor-pointer hover:scale-105"
                        >
                          Finish & Save Script
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* POLISHED V.O. SCRIPT / OUTPUT BOX */}
              <div className="glass-card flex flex-col h-[480px] rounded-2xl overflow-hidden relative transition-all duration-150 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
                {/* Active glowing ambient frame segment */}
                <div className="absolute top-0 left-0 right-0 h-[1.5px]" style={{ background: `linear-gradient(to right, transparent, ${theme.accentColor}80, transparent)` }} />
                
                <div className="px-4 py-3 border-b flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 glass-card" style={{ borderColor: `${theme.accentColor}30`, backgroundColor: `${theme.accentColor}08` }}>
                  <span className="text-xs font-mono font-extrabold tracking-wider flex items-center gap-1.5" style={{ color: theme.textColorCode }}>
                    <AudioLines className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
                    POLISHED VOICEOVER SCRIPT
                  </span>
                  
                  {/* METADATA DOWNLOAD & LISTEN TABS (rounded-xl caps) */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {polishedScript && getFilteredVoices().length > 0 && (
                      <div className="glass-card flex items-center gap-1 border rounded-xl px-2 py-1" style={{ backgroundColor: `${theme.accentColor}12`, borderColor: `${theme.accentColor}30` }}>
                        <span className="text-[9px] font-mono font-bold" style={{ color: theme.textColorCode }}>🎙️ VOICE:</span>
                        <select
                          id="select-voice-speaker"
                          value={selectedVoiceName}
                          onChange={(e) => setSelectedVoiceName(e.target.value)}
                          className="bg-transparent border-none text-[10px] font-mono font-bold focus:outline-none cursor-pointer max-w-[120px] sm:max-w-[160px] truncate outline-none"
                          style={{ colorScheme: isLight ? "light" : "dark", color: theme.textColorCode }}
                        >
                          {getFilteredVoices().map((voice) => (
                            <option key={voice.name} value={voice.name} style={{ backgroundColor: theme.inputBg, color: theme.textColorCode }}>
                              {voice.name} ({voice.lang})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <button
                      id="btn-listen-ai"
                      onClick={handleListen}
                      disabled={!polishedScript}
                      className="glass-button px-3 py-1 rounded-xl text-[10px] font-mono font-bold tracking-tight flex items-center gap-1 transition-all duration-300 cursor-pointer border active:scale-95"
                      style={polishedScript ? (
                        isPlayingAudio ? {
                          backgroundColor: "rgba(127, 29, 29, 0.4)",
                          borderColor: "#ef4444",
                          color: theme.textColorCode
                        } : {
                          backgroundColor: `${theme.accentColor}15`,
                          borderColor: theme.accentColor,
                          color: theme.textColorCode
                        }
                      ) : {
                        color: "rgb(107, 114, 128)",
                        borderColor: "transparent",
                        opacity: 0.4
                      }}
                    >
                      {isPlayingAudio ? (
                        <>
                          <VolumeX className="h-3.5 w-3.5" /> STOP VO
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3.5 w-3.5" style={{ color: polishedScript ? theme.accentColor : "inherit" }} /> LISTEN AI
                        </>
                      )}
                    </button>
                    <button
                      id="btn-insert-to-transcript"
                      onClick={() => {
                        if (polishedScript) {
                          setTranscriptInput(polishedScript);
                        }
                      }}
                      disabled={!polishedScript}
                      className="glass-button px-3 py-1 text-[10px] font-mono font-bold tracking-tight flex items-center gap-1 transition-all duration-300 cursor-pointer border active:scale-95 rounded-xl"
                      style={polishedScript ? {
                        backgroundColor: theme.accentColor,
                        color: "#ffffff",
                        borderColor: theme.accentColor
                      } : {
                        color: "rgb(107, 114, 128)",
                        borderColor: "transparent",
                        opacity: 0.4
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" /> INSERT
                    </button>
                    <button
                      id="btn-copy-script"
                      onClick={handleCopy}
                      disabled={!polishedScript}
                      className="glass-button px-3 py-1 rounded-xl text-[10px] font-mono font-bold tracking-tight flex items-center gap-1 transition-all duration-300 cursor-pointer border active:scale-95"
                      style={polishedScript ? {
                        backgroundColor: `${theme.accentColor}15`,
                        borderColor: theme.accentColor,
                        color: theme.textColorCode
                      } : {
                        color: "rgb(107, 114, 128)",
                        borderColor: "transparent",
                        opacity: 0.4
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" /> {copied ? "COPIED!" : "COPY TXT"}
                    </button>
                    <button
                      id="btn-download-script"
                      onClick={handleDownload}
                      disabled={!polishedScript}
                      className="glass-button px-3 py-1 rounded-xl text-[10px] font-mono font-bold tracking-tight flex items-center gap-1 transition-all duration-300 cursor-pointer border active:scale-95"
                      style={polishedScript ? {
                        backgroundColor: `${theme.accentColor}15`,
                        borderColor: theme.accentColor,
                        color: theme.textColorCode
                      } : {
                        color: "rgb(107, 114, 128)",
                        borderColor: "transparent",
                        opacity: 0.4
                      }}
                    >
                      <Download className="h-3.5 w-3.5" /> DOWNLOAD
                    </button>
                  </div>
                </div>

                {/* SCRIPT TEXT BOX / CONTAINER */}
                <div className="flex-1 overflow-y-auto p-5 relative font-sans text-xs md:text-sm leading-relaxed" style={{ color: theme.textColorCode }}>
                  {polishedScript && (
                    <div className="mb-3 flex items-center justify-between border-b pb-2.5" style={{ borderColor: `${theme.accentColor}30` }}>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border glass-card" style={{ backgroundColor: `${theme.accentColor}15`, borderColor: `${theme.accentColor}30`, color: theme.textColorCode }}>
                        <CheckCircle className="h-3 w-3" style={{ color: theme.accentColor }} />
                        {lastModelUsed || modelSettings.scriptGeneration}
                      </span>
                      <span className="text-[10px] font-mono opacity-75" style={{ color: theme.textColorCode }}>
                        {polishedScript.trim() ? polishedScript.trim().split(/\s+/).length : 0} words
                      </span>
                    </div>
                  )}
                  {(polishedScript || loading) ? (
                    <div
                      className={`space-y-4 select-text whitespace-pre-wrap ${
                        transformation === "urdu-writing"
                          ? "font-urdu text-right text-lg md:text-xl font-medium leading-loose"
                          : ["arabic", "farsi", "pashto", "sindhi", "hebrew"].includes(transformation)
                          ? "font-sans text-right text-base md:text-lg leading-loose"
                          : "font-sans"
                      }`}
                      dir={["urdu-writing", "arabic", "farsi", "pashto", "sindhi", "hebrew"].includes(transformation) ? "rtl" : "ltr"}
                    >
                      {polishedScript ? (
                        <TypedText text={polishedScript} animate={scriptAnimate} caretColor={theme.accentColor} />
                      ) : (
                        <span className="opacity-70 font-mono text-xs flex items-center gap-2" role="status" aria-live="polite">
                          <span>{scriptStatus || "Starting..."}</span>
                          <span aria-hidden="true" className="inline-block w-[2px] h-[1em] animate-pulse" style={{ backgroundColor: theme.accentColor }} />
                        </span>
                      )}
                      {loading && polishedScript && scriptStatus && scriptStatus !== "Writing..." && (
                        <div className="mt-3 text-[11px] font-mono opacity-70" role="status" aria-live="polite">{scriptStatus}</div>
                      )}
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
                      <div className="h-14 w-14 rounded-2xl border border-dashed flex items-center justify-center text-gray-400 glass-card" style={{ borderColor: `${theme.accentColor}35`, color: theme.accentColor }}>
                        <FileText className="h-7 w-7" />
                      </div>
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: theme.textColorCode }}>
                          Output Screen Ready
                        </p>
                        <p className="text-xs text-gray-400 max-w-sm mx-auto">
                          Select your Transformation Option, paste your draft, and hit the Generate command to craft your polished script.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

            </div>

            </div>
            <div className="space-y-5" hidden={studioStep !== "scenes" && studioStep !== "all"}>
            {/* CINEMATIC STORYBOARD & SCENE PROMPT CREATOR SECTION */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
              
              {/* SECTION 1: SCENE SCRIPT INPUT */}
              <div className="glass-card flex flex-col min-h-[520px] lg:h-[560px] rounded-2xl overflow-hidden transition-all duration-300 border hover:border-white/30 backdrop-blur-none" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
                {/* Header Title & Action Buttons */}
                <div className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2.5 glass-card" style={{ borderColor: `${theme.accentColor}30`, backgroundColor: `${theme.accentColor}08` }}>
                  <div className="flex flex-col gap-0.5 min-w-[140px]">
                    <span className="text-xs font-mono font-extrabold tracking-wider flex items-center gap-1.5" style={{ color: theme.textColorCode }}>
                      <ScrollText className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
                      SCENE SCRIPT INPUT
                    </span>
                    <span className="text-[9px] text-gray-400 font-mono">Configure script parameters & aspect ratios</span>
                  </div>
                  
                  {/* Top Right Quick Actions: INSERT & IMPORT FILE */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (polishedScript) {
                          setTranscriptInput(polishedScript);
                        }
                      }}
                      disabled={!polishedScript}
                      className="glass-button py-1 px-2.5 rounded-xl font-mono text-[9px] font-extrabold tracking-wider uppercase transition-all duration-300 flex items-center gap-1 border cursor-pointer"
                      style={polishedScript ? {
                        backgroundColor: theme.accentColor,
                        color: "#ffffff",
                        borderColor: theme.accentColor
                      } : {
                        color: "rgb(107, 114, 128)",
                        borderColor: "transparent",
                        opacity: 0.4
                      }}
                      title="Insert the polished voice over script"
                     aria-label="Insert the polished voice over script">
                      <Plus className="h-3 w-3" /> INSERT
                    </button>

                    <label
                      className="glass-button py-1 px-2.5 rounded-xl font-mono text-[9px] font-extrabold tracking-wider uppercase transition-all duration-300 flex items-center gap-1 border cursor-pointer active:scale-95"
                      style={{
                        backgroundColor: `${theme.accentColor}15`,
                        borderColor: theme.accentColor,
                        color: theme.textColorCode
                      }}
                    >
                      <Plus className="h-3 w-3" /> IMPORT FILE
                      <input
                        type="file"
                        accept=".txt,.md,.pdf,.docx"
                        onChange={handleTranscriptInputFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Sub-Header Parameter Strip (Single clean row for Category, Scenes, Format) */}
                <div className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs font-mono" style={{ borderColor: `${theme.accentColor}20`, backgroundColor: `${theme.cardBg}80` }}>
                  {/* 1. Category */}
                  <div className="glass-card flex items-center gap-1.5 px-2 py-1 rounded-xl border shrink-0" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}30` }}>
                    <span className="text-[9px] text-gray-400 font-mono font-bold uppercase">CATEGORY:</span>
                    <select
                      value={topicNiche}
                      onChange={(e) => setTopicNiche(e.target.value)}
                      className="bg-transparent text-[10px] font-mono focus:outline-none font-bold cursor-pointer max-w-[120px] sm:max-w-[160px] truncate"
                      style={{ colorScheme: theme.isLight ? "light" : "dark", color: theme.textColorCode }}
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat} style={{ backgroundColor: theme.inputBg, color: theme.textColorCode }}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  {/* 2. Scenes & Calculator Toggle */}
                  <div className="glass-card flex items-center gap-1 px-2 py-1 rounded-xl border shrink-0" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}30` }}>
                    <span className="text-[9px] text-gray-400 font-mono font-bold uppercase">SCENES:</span>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      value={numScenesText}
                      onChange={(e) => {
                        setNumScenesText(e.target.value);
                        const n = parseInt(e.target.value, 10);
                        if (Number.isFinite(n) && n >= 1) setNumScenes(Math.min(500, n));
                      }}
                      onBlur={() => setNumScenesText(String(numScenes))}
                      className="bg-transparent w-10 text-[10px] font-mono focus:outline-none font-bold text-center"
                      style={{ color: theme.textColorCode }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowShotsCalculator(!showShotsCalculator)}
                      className="glass-button px-1.5 py-1 rounded hover:opacity-85 text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                      style={{
                        color: showShotsCalculator ? "#ffffff" : theme.textColorCode,
                        backgroundColor: showShotsCalculator ? theme.accentColor : "transparent"
                      }}
                      title="Open Shots Calculator (duration-based)"
                     aria-label="Open Shots Calculator (duration-based)">
                      <Calculator className="h-3 w-3" />
                      <span className="hidden sm:inline">Calc</span>
                    </button>
                  </div>

                  {/* 3. Storyboard Format */}
                  <div className="glass-card flex items-center gap-1.5 px-2 py-1 rounded-xl border shrink-0" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}30` }}>
                    <span className="text-[9px] text-gray-400 font-mono font-bold uppercase">FORMAT:</span>
                    <select
                      value={storyboardFormat}
                      onChange={(e) => setStoryboardFormat(e.target.value as any)}
                      className="bg-transparent text-[10px] font-mono focus:outline-none font-bold cursor-pointer outline-none"
                      style={{ colorScheme: theme.isLight ? "light" : "dark", color: theme.textColorCode }}
                    >
                      <option value="16:9" style={{ backgroundColor: theme.inputBg, color: theme.textColorCode }}>16:9 (Horizontal)</option>
                      <option value="9:16" style={{ backgroundColor: theme.inputBg, color: theme.textColorCode }}>9:16 (Vertical)</option>
                      <option value="1:1" style={{ backgroundColor: theme.inputBg, color: theme.textColorCode }}>1:1 (Square)</option>
                      <option value="none" style={{ backgroundColor: theme.inputBg, color: theme.textColorCode }}>None</option>
                    </select>
                  </div>

                  {/* 4. Prompt Lines Depth Typebox */}
                  <div className="glass-card flex items-center gap-1.5 px-2 py-1 rounded-xl border shrink-0" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}30` }}>
                    <span className="text-[9px] text-gray-400 font-mono font-bold uppercase" title="Target lines count / explanation depth per scene prompt (e.g. 15+ lines)">PROMPT LINES:</span>
                    <input
                      type="number"
                      min="3"
                      max="50"
                      value={promptLineCount}
                      onChange={(e) => setPromptLineCount(Math.min(50, Math.max(3, parseInt(e.target.value) || 15)))}
                      className="bg-transparent w-8 text-[10px] font-mono focus:outline-none font-bold text-center"
                      style={{ color: theme.textColorCode }}
                      title="Set specific line count / explanation depth for generated prompts (default 15 lines)"
                    />
                    <span className="text-[9px] font-mono font-bold" style={{ color: theme.textColorCode }}>Lines</span>
                  </div>
                </div>

                <div className="flex-1 relative flex flex-col">
                  {/* Shots Calculator Panel */}
                  {showShotsCalculator && (
                    <ShotsCalculatorPanel
                      theme={theme}
                      videoDuration={videoDuration}
                      mins={calcMinsInput}
                      secs={calcSecsInput}
                      shotSec={calcShotSecInput}
                      feedback={shotsAppliedFeedback}
                      onChange={handleShotsInputUpdate}
                      onNormalize={(m, sc, sh) => {
                        setCalcMinsInput(m);
                        setCalcSecsInput(sc);
                        setCalcShotSecInput(sh);
                      }}
                      onApply={(applied) => {
                        setNumScenes(applied);
                        setShotsAppliedFeedback(`Applied ${applied} scenes to SCENES input`);
                      }}
                      onClose={() => setShowShotsCalculator(false)}
                    />
                  )}

                  <textarea
                    value={transcriptInput}
                    onKeyDown={(e) => {
                      // Ctrl+Enter (Cmd+Enter on Mac) writes the scenes
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !scenesLoading) {
                        e.preventDefault();
                        handleGenerateScenes();
                      }
                    }}
                    onChange={(e) => setTranscriptInput(e.target.value)}
                    placeholder="Paste complete raw transcript here. Specify the Number of Scenes and Content Category above, then hit Generate Scene Prompts..."
                    className="flex-1 bg-transparent resize-none p-5 text-xs md:text-sm focus:outline-none placeholder-gray-500 leading-relaxed font-mono transition-all duration-300 pr-12"
                    style={{ color: theme.textColorCode }}
                  />

                  {/* Speech to Text Floating Activator */}
                  <div className="absolute bottom-4 right-4 flex items-center gap-2">
                    {listeningInput === "transcript" ? (
                      <button
                        type="button"
                        onClick={stopSpeechToText}
                        className="glass-button p-2.5 rounded-full bg-red-950/80 text-white border border-red-800/80 hover:bg-red-900 transition-all cursor-pointer shadow-lg flex items-center justify-center"
                        title="Stop speech-to-text"
                       aria-label="Stop speech-to-text">
                        <MicOff className="h-4 w-4 animate-bounce text-white" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startSpeechToText("transcript")}
                        className="glass-button p-2.5 rounded-full border transition-all cursor-pointer shadow-lg flex items-center justify-center hover:scale-110 active:scale-95"
                        style={{
                          backgroundColor: `${theme.accentColor}12`,
                          borderColor: theme.accentColor,
                          color: theme.textColorCode
                        }}
                        title="Speak to enter transcript / explain scene"
                       aria-label="Speak to enter transcript / explain scene">
                        <Mic className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {/* Gemini listening wave animation overlay */}
                  <AnimatePresence>
                    {listeningInput === "transcript" && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="absolute inset-0 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-6 space-y-5 z-20 border glass-card"
                        style={{ borderColor: theme.accentColor }}
                      >
                        <div className="flex items-center gap-2">
                          <span className="h-3 w-3 rounded-full bg-red-500 animate-ping" />
                          <h3 className="text-sm font-mono uppercase tracking-widest font-black" style={{ color: "#FFFFFF" }}>
                            Gemini Voice Explainer Active
                          </h3>
                        </div>
                        <p className="text-xs text-gray-400 max-w-sm text-center leading-relaxed font-mono">
                          Speak your scene idea or raw narration naturally. Your speech will be transcribed and added directly as a storyboard segment.
                        </p>
                        
                        {/* Gemini Waveform */}
                        <div className="flex items-end gap-1.5 h-10 px-6 py-2 rounded-full border glass-card" style={{ backgroundColor: `${theme.accentColor}08`, borderColor: `${theme.accentColor}30` }}>
                          <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["15%", "85%", "15%"] }} transition={{ duration: 0.6, repeat: Infinity, ease: "easeInOut" }} />
                          <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["40%", "100%", "40%"] }} transition={{ duration: 0.5, repeat: Infinity, ease: "easeInOut", delay: 0.08 }} />
                          <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["20%", "70%", "20%"] }} transition={{ duration: 0.7, repeat: Infinity, ease: "easeInOut", delay: 0.16 }} />
                          <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["50%", "95%", "50%"] }} transition={{ duration: 0.4, repeat: Infinity, ease: "easeInOut", delay: 0.12 }} />
                          <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["10%", "60%", "10%"] }} transition={{ duration: 0.8, repeat: Infinity, ease: "easeInOut", delay: 0.2 }} />
                          <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["35%", "80%", "35%"] }} transition={{ duration: 0.55, repeat: Infinity, ease: "easeInOut", delay: 0.14 }} />
                        </div>

                        <button
                          type="button"
                          onClick={stopSpeechToText}
                          className="glass-button px-5 py-2 rounded-xl bg-red-950/30 hover:bg-red-900 border border-red-900/60 text-white text-xs font-mono transition-all cursor-pointer hover:scale-105"
                        >
                          Finish & Save Input
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* SECTION 2: CINEMATIC SCENE PROMPTS */}
              <div className="glass-card flex flex-col min-h-[520px] lg:h-[560px] rounded-2xl overflow-hidden relative transition-all duration-300 border hover:border-white/30 backdrop-blur-none" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
                <div className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2.5 glass-card" style={{ borderColor: `${theme.accentColor}30`, backgroundColor: `${theme.accentColor}08` }}>
                  <span className="text-xs font-mono font-extrabold tracking-wider flex items-center gap-1.5" style={{ color: theme.textColorCode }}>
                    <Clapperboard className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
                    CINEMATIC SCENE PROMPTS
                  </span>
                  
                  {/* Action buttons & Generate scenes controls */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={handleGenerateScenes}
                      disabled={scenesLoading || !transcriptInput.trim()}
                      className="glass-button py-1.5 px-4 rounded-xl font-mono text-[10px] font-black tracking-wider uppercase transition-all duration-300 flex items-center gap-1.5 border cursor-pointer"
                      style={transcriptInput.trim() && !scenesLoading ? {
                        backgroundColor: theme.accentColor,
                        color: "#ffffff",
                        borderColor: theme.accentColor
                      } : {
                        color: "rgb(107, 114, 128)",
                        borderColor: "transparent",
                        opacity: 0.4
                      }}
                    >
                      {scenesLoading ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin" /> GEN...
                        </>
                      ) : (
                        <>
                          <Film className="h-3 w-3" /> GENERATE SCENE PROMPTS
                        </>
                      )}
                    </button>

                    {scenes.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          onClick={handleCopyAllScenes}
                          className="glass-button p-1.5 rounded-xl border transition-all text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: `${theme.accentColor}15`, borderColor: theme.accentColor, color: theme.textColorCode }}
                          title="Copy All"
                         aria-label="Copy All">
                          <Copy className="h-3 w-3" /> COPY ALL
                        </button>
                        <button
                          onClick={handleDownloadAllScenesTxt}
                          className="glass-button p-1.5 rounded-xl border transition-all text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: `${theme.accentColor}15`, borderColor: theme.accentColor, color: theme.textColorCode }}
                          title="Download Text"
                         aria-label="Download Text">
                          <Download className="h-3 w-3" /> .TXT
                        </button>
                        <button
                          onClick={handleDownloadAllScenesDocx}
                          className="glass-button p-1.5 rounded-xl border transition-all text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: `${theme.accentColor}15`, borderColor: theme.accentColor, color: theme.textColorCode }}
                          title="Download Word Document"
                         aria-label="Download Word Document">
                          <Download className="h-3 w-3" /> .DOCX
                        </button>
                        <button
                          onClick={() => handleExportScenes("csv")}
                          className="glass-button p-1.5 rounded-xl border transition-all text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: `${theme.accentColor}15`, borderColor: theme.accentColor, color: theme.textColorCode }}
                          title="Download a spreadsheet (Excel / Google Sheets)"
                          aria-label="Download CSV">
                          <Download className="h-3 w-3" /> .CSV
                        </button>
                        <button
                          onClick={() => handleExportScenes("json")}
                          className="glass-button p-1.5 rounded-xl border transition-all text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: `${theme.accentColor}15`, borderColor: theme.accentColor, color: theme.textColorCode }}
                          title="Download JSON for scripts and tools"
                          aria-label="Download JSON">
                          <Download className="h-3 w-3" /> .JSON
                        </button>
                        <button
                          onClick={() => handleExportScenes("srt")}
                          className="glass-button p-1.5 rounded-xl border transition-all text-[10px] font-mono flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: `${theme.accentColor}15`, borderColor: theme.accentColor, color: theme.textColorCode }}
                          title={`Download an SRT timeline (${exportSecondsPerScene} s per scene, set by the Shots Calculator) for your video editor`}
                          aria-label="Download SRT">
                          <Download className="h-3 w-3" /> .SRT
                        </button>
                        {failedSceneIds.length > 0 && (
                          <button
                            onClick={handleRetryFailedScenes}
                            disabled={retryingFailed || scenesLoading}
                            className="glass-button p-1.5 rounded-xl border transition-all text-[10px] font-mono flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            style={{ backgroundColor: "#EF444420", borderColor: "#EF4444", color: theme.textColorCode }}
                            title="Write all failed scenes again"
                            aria-label={`Retry ${failedSceneIds.length} failed scenes`}>
                            {retryingFailed ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />} RETRY {failedSceneIds.length} FAILED
                          </button>
                        )}
                        <button
                          onClick={handleClearAllScenes}
                          className={`glass-button p-1.5 rounded-xl bg-red-950/20 hover:bg-red-900 hover:text-white ${theme.isLight ? "text-[#111827]" : "text-white"} border border-red-900/40 transition-all text-[10px] font-mono flex items-center gap-1 cursor-pointer`}
                          title="Clear storyboard"
                         aria-label="Clear storyboard">
                          <Trash2 className="h-3 w-3" /> CLEAR
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* SCENES VIEWER */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {(scenesLoading || sceneNotice) && (
                    <div
                      className="sticky top-0 z-10 -mt-1 mb-1 px-3 py-2 rounded-xl border text-[11px] font-mono font-bold flex items-center gap-2 backdrop-blur"
                      style={{ backgroundColor: theme.cardBg, borderColor: `${theme.accentColor}40`, color: theme.textColorCode }}
                      role="status"
                      aria-live="polite"
                    >
                      {scenesLoading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" style={{ color: theme.accentColor }} />
                          <span>
                            Writing scene {Math.min(sceneProgress.done + 1, sceneProgress.total || sceneProgress.done + 1)} of {sceneProgress.total || numScenes}
                            {" "}({sceneProgress.done} done)
                          </span>
                        </>
                      ) : (
                        <span>{sceneNotice}</span>
                      )}
                    </div>
                  )}
                  {scenes.length > 0 ? (
                    scenes.map((scene) => (
                      <SceneCard
                        key={scene.id}
                        scene={scene}
                        theme={theme}
                        promptLineCount={promptLineCount}
                        onCopy={handleCopySingleScene}
                        onDownload={handleDownloadSingleScene}
                        onRegenerate={handleRegenerateSingleScene}
                        onEdit={handleEditSceneText}
                        onTypingDone={(id) => setScenes((prev) => prev.map((x) => (x.id === id ? { ...x, typing: false } : x)))}
                      />
                    ))
                  ) : scenesLoading ? (
                    <div className="h-24 flex items-center justify-center text-[11px] font-mono opacity-70">
                      Splitting the transcript into {numScenes} scenes and writing the first one...
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
                      <div className="h-12 w-12 rounded-2xl border border-dashed flex items-center justify-center text-gray-400 glass-card" style={{ borderColor: `${theme.accentColor}35`, color: theme.accentColor }}>
                        <Film className="h-6 w-6" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: theme.textColorCode }}>No Storyboard Generated</p>
                        <p className="text-[11px] text-gray-400 max-w-xs mx-auto">
                          Paste your transcript in the left panel and click Generate Scene Prompts to build your storyboard.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            </div>
            <div className="space-y-5" hidden={studioStep !== "publish" && studioStep !== "all"}>
            {/* FULL-WIDTH SECOND WORKSPACE ARRANGEMENT */}
            <div className="space-y-5 mt-5">
                
                {/* WORKSPACE ROW 1: METADATA SUITE */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  
                  {/* Left Column: VIDEO SCRIPT INPUT */}
                  <div className="glass-card flex flex-col h-[480px] rounded-2xl overflow-hidden transition-all duration-300 border hover:border-white/30 backdrop-blur-none" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
                    <div className="px-5 py-3 border-b flex items-center justify-between glass-card" style={{ borderColor: `${theme.accentColor}30`, backgroundColor: `${theme.accentColor}08` }}>
                      <span className="text-xs font-mono font-extrabold tracking-wider flex items-center gap-2" style={{ color: theme.textColorCode }}>
                        <Video className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
                        VIDEO SCRIPT INPUT
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            if (polishedScript) {
                              setVideoTranscriptInput(polishedScript);
                            }
                          }}
                          disabled={!polishedScript}
                          className="glass-button py-1 px-2.5 rounded-xl font-mono text-[9px] font-extrabold tracking-tight flex items-center gap-1 border cursor-pointer transition-all"
                          style={polishedScript ? {
                            backgroundColor: theme.accentColor,
                            color: "#ffffff",
                            borderColor: theme.accentColor
                          } : {
                            color: "rgb(107, 114, 128)",
                            borderColor: "transparent",
                            opacity: 0.4,
                            cursor: "not-allowed"
                          }}
                          title="Insert from Polished Script"
                         aria-label="Insert from Polished Script">
                          <Plus className="h-3 w-3" /> INSERT POLISHED VO
                        </button>
                        <label
                          className="glass-button py-1 px-2.5 rounded-xl font-mono text-[9px] font-extrabold tracking-tight flex items-center gap-1 border cursor-pointer transition-all hover:scale-105 active:scale-95"
                          style={{
                            backgroundColor: `${theme.accentColor}15`,
                            borderColor: `${theme.accentColor}40`,
                            color: theme.textColorCode
                          }}
                        >
                          <Plus className="h-3 w-3" /> IMPORT FILE
                          <input
                            type="file"
                            accept=".txt,.md,.pdf,.docx"
                            onChange={handleVideoTranscriptFileUpload}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="flex-1 relative">
                      <textarea
                        value={videoTranscriptInput}
                        onChange={(e) => setVideoTranscriptInput(e.target.value)}
                        placeholder="Paste complete video transcript here to auto-generate fully optimized, high-CTR metadata titles, description, timestamps, hashtags, and tags..."
                        className="w-full h-full bg-transparent resize-none p-4 text-xs md:text-sm focus:outline-none placeholder-gray-600 leading-relaxed font-mono pr-12"
                        style={{
                          color: theme.textColorCode,
                          backgroundColor: 'transparent'
                        }}
                      />
                      
                      {/* Controls container in bottom right corner */}
                      <div className="absolute bottom-4 right-4 flex items-center gap-2 z-10">
                        {listeningInput === "videoTranscript" ? (
                          <button
                            type="button"
                            onClick={stopSpeechToText}
                            className="p-2.5 rounded-full hover:opacity-90 transition-all cursor-pointer shadow-lg flex items-center justify-center border"
                            style={{
                              backgroundColor: "rgba(220, 38, 38, 0.2)",
                              color: theme.textColorCode,
                              borderColor: "rgba(220, 38, 38, 0.4)"
                            }}
                            title="Stop speech-to-text"
                           aria-label="Stop speech-to-text">
                            <MicOff className="h-4 w-4 animate-bounce" style={{ color: theme.accentColor }} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startSpeechToText("videoTranscript")}
                            className="p-2.5 rounded-full hover:scale-110 active:scale-95 transition-all cursor-pointer shadow-lg flex items-center justify-center border"
                            style={{
                              backgroundColor: `${theme.accentColor}10`,
                              borderColor: `${theme.accentColor}40`,
                              color: theme.textColorCode
                            }}
                            title="Speak to enter video transcript"
                           aria-label="Speak to enter video transcript">
                            <Mic className="h-4 w-4" />
                          </button>
                        )}

                        {videoTranscriptInput && (
                          <button
                            onClick={() => setVideoTranscriptInput("")}
                            className="p-2 rounded-xl transition-all duration-300 cursor-pointer hover:scale-105 border"
                            style={{
                              backgroundColor: "rgba(220, 38, 38, 0.1)",
                              borderColor: "rgba(220, 38, 38, 0.2)",
                              color: theme.textColorCode
                            }}
                            title="Clear transcript input"
                           aria-label="Clear transcript input">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {/* Gemini listening wave animation overlay */}
                      <AnimatePresence>
                        {listeningInput === "videoTranscript" && (
                          <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-6 space-y-5 z-20"
                          >
                            <div className="flex items-center gap-2">
                              <span className="h-3 w-3 rounded-full animate-ping" style={{ backgroundColor: theme.accentColor }} />
                              <h3 className="text-sm font-mono uppercase tracking-widest font-black" style={{ color: "#FFFFFF" }}>
                                Gemini Voice Explainer Active
                              </h3>
                            </div>
                            <p className="text-xs text-gray-400 max-w-sm text-center leading-relaxed font-mono">
                              Speak or read your video transcript naturally. Your voice is captured in real-time to generate optimized YouTube metadata.
                            </p>
                            
                            {/* Gemini Waveform */}
                            <div className="flex items-end gap-1.5 h-10 px-6 py-2 rounded-full border" style={{ backgroundColor: `${theme.accentColor}10`, borderColor: `${theme.accentColor}30` }}>
                              <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["15%", "85%", "15%"] }} transition={{ duration: 0.6, repeat: Infinity, ease: "easeInOut" }} />
                              <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["40%", "100%", "40%"] }} transition={{ duration: 0.5, repeat: Infinity, ease: "easeInOut", delay: 0.08 }} />
                              <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["20%", "70%", "20%"] }} transition={{ duration: 0.7, repeat: Infinity, ease: "easeInOut", delay: 0.16 }} />
                              <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["50%", "95%", "50%"] }} transition={{ duration: 0.4, repeat: Infinity, ease: "easeInOut", delay: 0.12 }} />
                              <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["10%", "60%", "10%"] }} transition={{ duration: 0.8, repeat: Infinity, ease: "easeInOut", delay: 0.2 }} />
                              <motion.div className="w-1.5 rounded-full" style={{ backgroundColor: theme.accentColor }} animate={{ height: ["35%", "80%", "35%"] }} transition={{ duration: 0.55, repeat: Infinity, ease: "easeInOut", delay: 0.14 }} />
                            </div>

                            <button
                              type="button"
                              onClick={stopSpeechToText}
                              className="px-5 py-2 rounded-xl text-xs font-mono transition-all cursor-pointer hover:scale-105 border"
                              style={{
                                backgroundColor: "rgba(220, 38, 38, 0.15)",
                                borderColor: "rgba(220, 38, 38, 0.3)",
                                color: "#FFFFFF"
                              }}
                            >
                              Finish & Save Transcript
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Right Column: YT & SOCIAL CTR SUITE */}
                  <div className="glass-card flex flex-col h-[480px] rounded-2xl overflow-hidden relative transition-all duration-150 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
                    <div className="px-4 py-3 border-b flex items-center justify-between glass-card" style={{ borderColor: `${theme.accentColor}30`, backgroundColor: `${theme.accentColor}08` }}>
                      <span className="text-xs font-mono font-extrabold tracking-wider flex items-center gap-1.5" style={{ color: theme.textColorCode }}>
                        <TrendingUp className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
                        YT &amp; SOCIAL CTR SUITE
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={handleGenerateCtr}
                          disabled={ctrLoading || !videoTranscriptInput.trim()}
                          className="glass-button py-1 px-3 rounded-xl font-mono text-[9px] font-black tracking-wider uppercase transition-all duration-300 flex items-center gap-1 border cursor-pointer"
                          style={videoTranscriptInput.trim() && !ctrLoading ? {
                            backgroundColor: theme.accentColor,
                            color: "#ffffff",
                            borderColor: theme.accentColor
                          } : {
                            backgroundColor: "transparent",
                            color: "rgb(107, 114, 128)",
                            borderColor: `${theme.accentColor}20`,
                            cursor: "not-allowed"
                          }}
                        >
                          {ctrLoading ? "GEN..." : "GEN CTR"}
                        </button>

                        {ctrOutput && (
                          <>
                            <button
                              onClick={() => handleCopyText(formatCtrOutputText(ctrOutput), "CTR Suite")}
                              className="glass-button p-1 rounded-xl text-[9px] font-mono flex items-center gap-1 cursor-pointer transition-all duration-300 hover:scale-110 active:scale-90 border"
                              style={{
                                backgroundColor: `${theme.accentColor}15`,
                                borderColor: `${theme.accentColor}30`,
                                color: theme.textColorCode
                              }}
                              title="Copy All output text"
                             aria-label="Copy All output text">
                              <Copy className="h-3 w-3" /> COPY ALL
                            </button>
                            <button
                              onClick={() => handleDownloadTextFile(formatCtrOutputText(ctrOutput), "YT_CTR_Metadata_Suite.txt")}
                              className="glass-button p-1 rounded-xl text-[9px] font-mono flex items-center gap-1 cursor-pointer transition-all duration-300 hover:scale-110 active:scale-90 border"
                              style={{
                                backgroundColor: `${theme.accentColor}15`,
                                borderColor: `${theme.accentColor}30`,
                                color: theme.textColorCode
                              }}
                              title="Download All as .txt"
                             aria-label="Download All as .txt">
                              <Download className="h-3 w-3" /> .TXT
                            </button>
                            <button
                              onClick={() => setCtrOutput(null)}
                              className={`glass-button p-1 rounded-xl bg-red-950/25 hover:bg-red-900 hover:text-white ${theme.isLight ? "text-[#111827]" : "text-white"} border border-red-900/40 text-[9px] font-mono flex items-center gap-1 cursor-pointer transition-all duration-300 hover:scale-110 active:scale-90`}
                              title="Clear outputs"
                             aria-label="Clear outputs">
                              <Trash2 className="h-3 w-3" /> CLEAR
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <RenderingProgressBar
                      active={ctrLoading}
                      compact
                      accentColor={theme.accentColor}
                      secondaryAccentColor={theme.secondaryAccentColor}
                      textColor={theme.textColorCode}
                      isLight={theme.isLight}
                      title="CTR SEO"
                      stages={[
                        "Analyzing video script & target audience...",
                        "Drafting high-CTR titles & SEO description...",
                        "Generating chapters, hashtags & metatags...",
                      ]}
                    />

                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                      {ctrLoading ? (
                        <div className="h-full flex flex-col items-center justify-center space-y-4 px-4">
                          <Loader2 className="h-8 w-8 animate-spin" style={{ color: theme.accentColor }} />
                          <div className="w-full max-w-sm">
                            <RenderingProgressBar
                              active={ctrLoading}
                              accentColor={theme.accentColor}
                              secondaryAccentColor={theme.secondaryAccentColor}
                              textColor={theme.textColorCode}
                              isLight={theme.isLight}
                              title="RENDERING CTR SUITE"
                              stages={[
                                "Analyzing hooks & ranking keywords...",
                                "Building 10 high-CTR titles & descriptions...",
                                "Structuring timestamps, hashtags & tags...",
                              ]}
                            />
                          </div>
                        </div>
                      ) : ctrOutput ? (
                        <div className="space-y-4 text-xs select-text">
                          {/* TITLES BLOCK */}
                          {toggleTitle && ctrOutput.titles && (
                            <div id="ctr-section-title" className="glass-card p-3 rounded-xl border space-y-2" style={{ backgroundColor: `${theme.accentColor}05`, borderColor: `${theme.accentColor}25` }}>
                              <div className="flex justify-between items-center border-b pb-1.5" style={{ borderColor: `${theme.accentColor}20` }}>
                                <span className="font-mono font-bold tracking-wide" style={{ color: theme.textColorCode }}>🏆 10 HIGH-CTR TITLES (EN/UR/HI)</span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => handleCopyText((ctrOutput.titles || []).join("\n"), "Titles")}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Copy Keys
                                  </button>
                                  <button
                                    onClick={() => handleRegenerateCtrField("titles")}
                                    disabled={ctrRegeneratingField !== null}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Regenerate
                                  </button>
                                </div>
                              </div>
                              <ul className="space-y-2" style={{ color: theme.textColorCode }}>
                                {ctrOutput.titles.map((t, index) => {
                                  const isUrdu = /[\u0600-\u06FF]/.test(t);
                                  return (
                                    <li
                                      key={index}
                                      className={`pb-2 border-b last:border-b-0 flex items-start gap-3 ${
                                        isUrdu ? "font-urdu text-base leading-relaxed text-right" : "font-sans text-xs leading-relaxed text-left"
                                      }`}
                                      dir={isUrdu ? "rtl" : "ltr"}
                                      style={{ borderColor: `${theme.accentColor}12` }}
                                    >
                                      <span className="font-mono font-bold text-[10px] pt-0.5 shrink-0" style={{ color: theme.textColorCode }}>
                                        {index + 1}.
                                      </span>
                                      <span className="flex-1 select-text">{t}</span>
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          )}

                          {/* DESCRIPTION BLOCK */}
                          {toggleDescription && ctrOutput.description && (
                            <div id="ctr-section-description" className="glass-card p-3 rounded-xl border space-y-2" style={{ backgroundColor: `${theme.accentColor}05`, borderColor: `${theme.accentColor}25` }}>
                              <div className="flex justify-between items-center border-b pb-1.5" style={{ borderColor: `${theme.accentColor}20` }}>
                                <span className="font-mono font-bold tracking-wide" style={{ color: theme.textColorCode }}>📝 SEO DESCRIPTION METADATA</span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => handleCopyText(ctrOutput.description || "", "Description")}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Copy Key
                                  </button>
                                  <button
                                    onClick={() => handleRegenerateCtrField("description")}
                                    disabled={ctrRegeneratingField !== null}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Regenerate
                                  </button>
                                </div>
                              </div>
                              <p className="font-sans leading-relaxed whitespace-pre-wrap text-xs" style={{ color: theme.textColorCode }}>{ctrOutput.description}</p>
                            </div>
                          )}

                          {/* TIMESTAMPS BLOCK */}
                          {toggleTimestamps && ctrOutput.timestamps && (
                            <div id="ctr-section-timestamps" className="glass-card p-3 rounded-xl border space-y-2" style={{ backgroundColor: `${theme.accentColor}05`, borderColor: `${theme.accentColor}25` }}>
                              <div className="flex justify-between items-center border-b pb-1.5" style={{ borderColor: `${theme.accentColor}20` }}>
                                <span className="font-mono font-bold tracking-wide" style={{ color: theme.textColorCode }}>⏱️ AUTOMATED PROPORTIONAL CHAPTERS</span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => handleCopyText((ctrOutput.timestamps || []).map(ts => `${ts.time} - ${ts.label}`).join("\n"), "Timestamps")}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Copy Keys
                                  </button>
                                  <button
                                    onClick={() => handleRegenerateCtrField("timestamps")}
                                    disabled={ctrRegeneratingField !== null}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Regenerate
                                  </button>
                                </div>
                              </div>
                              <div className="font-mono space-y-1" style={{ color: theme.textColorCode }}>
                                {ctrOutput.timestamps.map((ts, index) => (
                                  <div key={index} className="flex gap-2">
                                    <span className="font-bold shrink-0" style={{ color: theme.textColorCode }}>{ts.time}</span>
                                    <span className="text-gray-400 shrink-0">-</span>
                                    <span className="font-sans">{ts.label}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* HASHTAGS BLOCK */}
                          {toggleHashtags && ctrOutput.hashtags && (
                            <div id="ctr-section-hashtags" className="glass-card p-3 rounded-xl border space-y-2" style={{ backgroundColor: `${theme.accentColor}05`, borderColor: `${theme.accentColor}25` }}>
                              <div className="flex justify-between items-center border-b pb-1.5" style={{ borderColor: `${theme.accentColor}20` }}>
                                <span className="font-mono font-bold tracking-wide" style={{ color: theme.textColorCode }}>🏷️ 15 VIRAL HASHTAGS</span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => handleCopyText((ctrOutput.hashtags || []).join(" "), "Hashtags")}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Copy Keys
                                  </button>
                                  <button
                                    onClick={() => handleRegenerateCtrField("hashtags")}
                                    disabled={ctrRegeneratingField !== null}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Regenerate
                                  </button>
                                </div>
                              </div>
                              <div className="flex flex-wrap gap-1.5 font-mono text-xs">
                                {ctrOutput.hashtags.map((h, index) => (
                                  <span key={index} className="px-2 py-0.5 rounded-lg border text-xs glass-card" style={{ backgroundColor: `${theme.accentColor}12`, borderColor: `${theme.accentColor}30`, color: theme.textColorCode }}>
                                    {h}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* TAGS BLOCK */}
                          {toggleTags && ctrOutput.tags && (
                            <div id="ctr-section-tags" className="glass-card p-3 rounded-xl border space-y-2" style={{ backgroundColor: `${theme.accentColor}05`, borderColor: `${theme.accentColor}25` }}>
                              <div className="flex justify-between items-center border-b pb-1.5" style={{ borderColor: `${theme.accentColor}20` }}>
                                <span className="font-mono font-bold tracking-wide" style={{ color: theme.textColorCode }}>🎯 15 OPTIMIZED SEO METATAGS</span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => handleCopyText((ctrOutput.tags || []).join(", "), "Tags")}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Copy Keys
                                  </button>
                                  <button
                                    onClick={() => handleRegenerateCtrField("tags")}
                                    disabled={ctrRegeneratingField !== null}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Regenerate
                                  </button>
                                </div>
                              </div>
                              <p className="font-mono text-xs leading-relaxed" style={{ color: theme.textColorCode }}>{ctrOutput.tags.join(", ")}</p>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
                          <div className="h-10 w-10 rounded-2xl border border-dashed flex items-center justify-center glass-card" style={{ borderColor: `${theme.accentColor}35`, color: theme.accentColor }}>
                            <TrendingUp className="h-5 w-5" />
                          </div>
                          <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: theme.textColorCode }}>Metadata Suite Empty</p>
                          <p className="text-[10px] text-gray-400 max-w-xs mx-auto">
                            Paste a transcript to the left, configure elements in the growth strategist sidebar, and hit GEN CTR!
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                </div>

                {/* WORKSPACE ROW 2: THUMBNAIL SUITE */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  
                  {/* Left Column: THUMBNAIL BRIEF INPUT */}
                  <div className="glass-card flex flex-col h-[480px] rounded-2xl overflow-hidden transition-all duration-150 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
                    <div className="px-5 py-3 border-b flex items-center justify-between glass-card" style={{ borderColor: `${theme.accentColor}30`, backgroundColor: `${theme.accentColor}08` }}>
                      <span className="text-xs font-mono font-extrabold tracking-wider flex items-center gap-2" style={{ color: theme.textColorCode }}>
                        <Palette className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
                        THUMBNAIL BRIEF INPUT
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            if (polishedScript) {
                              setThumbnailTranscriptInput(polishedScript);
                            }
                          }}
                          disabled={!polishedScript}
                          className="glass-button py-1 px-2.5 rounded-xl font-mono text-[9px] font-extrabold tracking-tight flex items-center gap-1 border cursor-pointer transition-all"
                          style={polishedScript ? {
                            backgroundColor: theme.accentColor,
                            color: "#ffffff",
                            borderColor: theme.accentColor
                          } : {
                            color: "rgb(107, 114, 128)",
                            borderColor: "transparent",
                            opacity: 0.4,
                            cursor: "not-allowed"
                          }}
                          title="Insert from Polished Script"
                         aria-label="Insert from Polished Script">
                          <Plus className="h-3 w-3" /> INSERT POLISHED VO
                        </button>
                        <label
                          className="glass-button py-1 px-2.5 rounded-xl font-mono text-[9px] font-extrabold tracking-tight flex items-center gap-1 border cursor-pointer transition-all hover:scale-105 active:scale-95"
                          style={{
                            backgroundColor: `${theme.accentColor}15`,
                            borderColor: `${theme.accentColor}40`,
                            color: theme.textColorCode
                          }}
                        >
                          <Plus className="h-3 w-3" /> IMPORT FILE
                          <input
                            type="file"
                            accept=".txt,.md,.pdf,.docx"
                            onChange={handleThumbnailTranscriptFileUpload}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="flex-1 relative flex flex-col min-h-0">
                      <textarea
                        value={thumbnailTranscriptInput}
                        onChange={(e) => setThumbnailTranscriptInput(e.target.value)}
                        placeholder="Paste voice transcript segment or complete text here. Specify design parameters on the left to direct thumbnail graphic concepts..."
                        className="flex-1 w-full bg-transparent resize-none p-4 pb-2 text-xs md:text-sm focus:outline-none placeholder-gray-600 leading-relaxed font-mono"
                        style={{
                          color: theme.textColorCode,
                          backgroundColor: 'transparent'
                        }}
                      />
                      
                      {/* Character Picture upload & voice/clear controls bottom bar */}
                      <div className="border-t p-2.5 px-3 flex items-center justify-between gap-3 select-none" style={{ borderColor: `${theme.accentColor}25`, backgroundColor: `${theme.accentColor}05` }}>
                        {/* Left Side: Character Picture Upload/Preview */}
                        <div className="flex items-center gap-2">
                          {characterImage ? (
                            <div className="flex items-center gap-2 bg-black/40 rounded-xl p-1 px-2.5 border" style={{ borderColor: `${theme.accentColor}30` }}>
                              <img
                                src={characterImage}
                                alt="Character Preview"
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 object-cover rounded-lg border"
                                style={{ borderColor: `${theme.accentColor}50` }}
                              />
                              <div className="flex flex-col text-[10px] font-mono leading-tight max-w-[120px]">
                                <span className="text-gray-300 truncate font-semibold">Character Attached</span>
                                <span className="text-[8px] text-gray-500 truncate">{characterImageName || "image.png"}</span>
                              </div>
                              <button
                                onClick={handleClearCharacterImage}
                                className={`p-1 ${theme.isLight ? "text-[#111827]" : "text-white"} hover:bg-red-950/40 hover:text-white rounded transition-colors cursor-pointer ml-1`}
                                title="Remove character photo"
                               aria-label="Remove character photo">
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ) : (
                            <label
                              className="flex items-center gap-1.5 py-1.5 px-3 rounded-xl border border-dashed text-[10px] font-mono transition-all hover:scale-102 cursor-pointer"
                              style={{
                                backgroundColor: `${theme.accentColor}10`,
                                borderColor: `${theme.accentColor}35`,
                                color: theme.textColorCode
                              }}
                            >
                              <Image className="h-3.5 w-3.5" style={{ color: theme.accentColor }} />
                              <span>CHARACTER PIC (OPTIONAL)</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleCharacterImageUpload}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>

                        {/* Right Side: Voice/Trash controls */}
                        <div className="flex items-center gap-1.5">
                          {listeningInput === "thumbnail" ? (
                            <button
                              type="button"
                              onClick={stopSpeechToText}
                              className="p-2 rounded-xl bg-red-950/80 text-white border border-red-800/80 hover:bg-red-900 transition-all cursor-pointer flex items-center justify-center shadow"
                              title="Stop speech-to-text"
                             aria-label="Stop speech-to-text">
                              <MicOff className="h-3.5 w-3.5 animate-bounce" style={{ color: theme.accentColor }} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startSpeechToText("thumbnail")}
                              className="p-2 rounded-xl hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center justify-center shadow border"
                              style={{
                                backgroundColor: `${theme.accentColor}10`,
                                borderColor: `${theme.accentColor}35`,
                                color: theme.textColorCode
                              }}
                              title="Speak to enter thumbnail details"
                             aria-label="Speak to enter thumbnail details">
                              <Mic className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {thumbnailTranscriptInput && (
                            <button
                              onClick={() => setThumbnailTranscriptInput("")}
                              className="p-2 rounded-xl transition-all duration-300 cursor-pointer border"
                              style={{
                                backgroundColor: "rgba(220, 38, 38, 0.1)",
                                borderColor: "rgba(220, 38, 38, 0.2)",
                                color: theme.textColorCode
                              }}
                              title="Clear transcript input"
                             aria-label="Clear transcript input">
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      
                      {/* Gemini listening wave animation overlay */}
                      <AnimatePresence>
                        {listeningInput === "thumbnail" && (
                          <div
                            className="absolute inset-0 bg-black/95 flex flex-col items-center justify-center p-6 space-y-5 z-20 glass-card"
                          >
                            <div className="flex items-center gap-2">
                              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: theme.accentColor }} />
                              <h3 className="text-sm font-mono uppercase tracking-widest font-black" style={{ color: "#FFFFFF" }}>
                                Gemini Voice Explainer Active
                              </h3>
                            </div>
                            <p className="text-xs text-gray-400 max-w-sm text-center leading-relaxed font-mono">
                              Explain your thumbnail concept or transcript context. Your voice will be transcribed directly to guide thumbnail prompt synthesis.
                            </p>
                            
                            {/* Gemini Waveform */}
                            <div className="flex items-end gap-1.5 h-10 px-6 py-2 rounded-full border glass-card" style={{ backgroundColor: `${theme.accentColor}10`, borderColor: `${theme.accentColor}30` }}>
                              <div className="w-1.5 h-[60%] rounded-full" style={{ backgroundColor: theme.accentColor }} />
                              <div className="w-1.5 h-[90%] rounded-full" style={{ backgroundColor: theme.accentColor }} />
                              <div className="w-1.5 h-[40%] rounded-full" style={{ backgroundColor: theme.accentColor }} />
                              <div className="w-1.5 h-[80%] rounded-full" style={{ backgroundColor: theme.accentColor }} />
                              <div className="w-1.5 h-[50%] rounded-full" style={{ backgroundColor: theme.accentColor }} />
                              <div className="w-1.5 h-[70%] rounded-full" style={{ backgroundColor: theme.accentColor }} />
                            </div>

                            <button
                              type="button"
                              onClick={stopSpeechToText}
                              className="glass-button px-5 py-2 rounded-xl text-xs font-mono transition-all cursor-pointer hover:scale-105 border"
                              style={{
                                backgroundColor: "rgba(220, 38, 38, 0.15)",
                                borderColor: "rgba(220, 38, 38, 0.3)",
                                color: "#FFFFFF"
                              }}
                            >
                              Finish & Save Input
                            </button>
                          </div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Right Column: THUMBNAIL DIRECTOR PROMPTS */}
                  <div className="glass-card flex flex-col h-[480px] rounded-2xl overflow-hidden relative transition-all duration-150 border hover:border-white/30" style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorderCode, boxShadow: panelShadow }}>
                    <div className="px-4 py-3 border-b flex items-center justify-between glass-card" style={{ borderColor: `${theme.accentColor}30`, backgroundColor: `${theme.accentColor}08` }}>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-mono font-extrabold tracking-wider flex items-center gap-1.5 shrink-0" style={{ color: theme.textColorCode }}>
                          <Image className="h-4 w-4 shrink-0" style={{ color: theme.accentColor }} />
                          THUMBNAIL DIRECTOR PROMPTS
                        </span>
                        <a
                          href="https://labs.google/fx/tools/flow"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="glass-button inline-flex items-center gap-1 text-[9px] font-mono px-2 py-0.5 rounded-full border font-bold cursor-pointer transition-all duration-300 hover:scale-105 active:scale-95 shrink-0"
                          style={{
                            backgroundColor: theme.accentColor,
                            color: "#ffffff",
                            borderColor: theme.accentColor
                          }}
                          title="Open Google Flow Nano Banana 2 & Flux 1"
                        >
                          <span>Google Flow</span>
                          <ExternalLink className="h-2 w-2" />
                        </a>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={handleGenerateThumbnailPrompt}
                          disabled={thumbnailLoading || !thumbnailTranscriptInput.trim()}
                          className="glass-button py-1 px-3 rounded-xl font-mono text-[9px] font-black tracking-wider uppercase transition-all duration-300 flex items-center gap-1 border cursor-pointer"
                          style={thumbnailTranscriptInput.trim() && !thumbnailLoading ? {
                            backgroundColor: theme.accentColor,
                            color: "#ffffff",
                            borderColor: theme.accentColor
                          } : {
                            backgroundColor: "transparent",
                            color: "rgb(107, 114, 128)",
                            borderColor: `${theme.accentColor}20`,
                            cursor: "not-allowed"
                          }}
                        >
                          {thumbnailLoading ? "GEN..." : "GEN PROMPT"}
                        </button>

                        {thumbnailOutput && (
                          <>
                            <button
                              onClick={() => handleCopyText(formatThumbnailOutputText(thumbnailOutput), "Thumbnail Prompts")}
                              className="glass-button p-1 rounded-xl text-[9px] font-mono flex items-center gap-1 cursor-pointer transition-all duration-300 hover:scale-110 active:scale-90 border"
                              style={{
                                backgroundColor: `${theme.accentColor}15`,
                                borderColor: `${theme.accentColor}30`,
                                color: theme.textColorCode
                              }}
                              title="Copy prompt output"
                             aria-label="Copy prompt output">
                              <Copy className="h-3 w-3" /> COPY ALL
                            </button>
                            <button
                              onClick={() => handleDownloadTextFile(formatThumbnailOutputText(thumbnailOutput), "YT_Thumbnail_Director_Output.txt")}
                              className="glass-button p-1 rounded-xl text-[9px] font-mono flex items-center gap-1 cursor-pointer transition-all duration-300 hover:scale-110 active:scale-90 border"
                              style={{
                                backgroundColor: `${theme.accentColor}15`,
                                borderColor: `${theme.accentColor}30`,
                                color: theme.textColorCode
                              }}
                              title="Download Prompt text"
                             aria-label="Download Prompt text">
                              <Download className="h-3 w-3" /> .TXT
                            </button>
                            <button
                              onClick={() => setThumbnailOutput(null)}
                              className={`glass-button p-1 rounded-xl bg-red-950/25 hover:bg-red-900 hover:text-white ${theme.isLight ? "text-[#111827]" : "text-white"} border border-red-900/40 text-[9px] font-mono flex items-center gap-1 cursor-pointer transition-all duration-300 hover:scale-110 active:scale-90`}
                              title="Clear prompts"
                             aria-label="Clear prompts">
                              <Trash2 className="h-3 w-3" /> CLEAR
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <RenderingProgressBar
                      active={thumbnailLoading}
                      compact
                      accentColor={theme.accentColor}
                      secondaryAccentColor={theme.secondaryAccentColor}
                      textColor={theme.textColorCode}
                      isLight={theme.isLight}
                      title="THUMBNAIL ART"
                      stages={[
                        `Designing ${thumbnailEngine === "flux1" ? "Flux 1" : "Nano Banana 2"} composition...`,
                        topicNiche && topicNiche !== "None (Auto by Topic)"
                          ? `Applying ${topicNiche} visual hooks & ${thumbnailFormat}...`
                          : `Auto-detecting topic visual hooks & ${thumbnailFormat}...`,
                        "Generating headline, tagline & lighting prompt...",
                      ]}
                    />

                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                      {thumbnailLoading ? (
                        <div className="h-full flex flex-col items-center justify-center space-y-4 px-4">
                          <Loader2 className="h-8 w-8 animate-spin" style={{ color: theme.accentColor }} />
                          <div className="w-full max-w-sm">
                            <RenderingProgressBar
                              active={thumbnailLoading}
                              accentColor={theme.accentColor}
                              secondaryAccentColor={theme.secondaryAccentColor}
                              textColor={theme.textColorCode}
                              isLight={theme.isLight}
                              title="RENDERING THUMBNAIL"
                              stages={[
                                "Analyzing subject, colors & focal hierarchy...",
                                "Composing art-direction prompt & overlays...",
                                "Finalizing high-CTR thumbnail package...",
                              ]}
                            />
                          </div>
                        </div>
                      ) : thumbnailOutput ? (
                        <div className="space-y-4 text-xs select-text animate-[fadeIn_0.4s_ease-out]">
                          {thumbnailOutput.engine === "flux1" ? (
                            <>
                              {/* FLUX 1 SCENE PROMPT */}
                              <div className="glass-card p-3 rounded-xl border space-y-2" style={{ backgroundColor: `${theme.accentColor}05`, borderColor: `${theme.accentColor}25` }}>
                                <div className="flex justify-between items-center border-b pb-1.5 flex-wrap gap-2" style={{ borderColor: `${theme.accentColor}20` }}>
                                  <span className="font-mono font-bold text-xs" style={{ color: theme.textColorCode }}>1️⃣ Scene Prompt (Positive) — English, NO Urdu</span>
                                  <div className="flex items-center gap-1.5">
                                    
                                    <button
                                      onClick={() => handleCopyText(thumbnailOutput.fluxScenePrompt || thumbnailOutput.thumbnailPrompt, "Scene Prompt")}
                                      className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                      style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                    >
                                      Copy Scene Prompt
                                    </button>
                                  </div>
                                </div>
                                <p className="font-sans leading-relaxed text-xs" style={{ color: theme.textColorCode }}>{thumbnailOutput.fluxScenePrompt || thumbnailOutput.thumbnailPrompt}</p>
                              </div>

                              {/* FLUX 1 NEGATIVE PROMPT */}
                              <div className="glass-card p-3 rounded-xl border space-y-2" style={{ backgroundColor: `${theme.accentColor}05`, borderColor: `${theme.accentColor}25` }}>
                                <div className="flex justify-between items-center border-b pb-1.5" style={{ borderColor: `${theme.accentColor}20` }}>
                                  <span className="font-mono font-bold" style={{ color: theme.textColorCode }}>2️⃣ Negative Prompt (Anti-Text)</span>
                                  <button
                                    onClick={() => handleCopyText(thumbnailOutput.fluxNegativePrompt || "low quality, blurry, bad anatomy, deformed hands, extra fingers, text, letters, words, watermark, gibberish script, distorted face, cartoon", "Negative Prompt")}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Copy Negative
                                  </button>
                                </div>
                                <p className="font-sans text-xs italic" style={{ color: theme.textColorCode }}>
                                  {thumbnailOutput.fluxNegativePrompt || "low quality, blurry, bad anatomy, deformed hands, extra fingers, text, letters, words, watermark, gibberish script, distorted face, cartoon"}
                                </p>
                              </div>

                              {/* FLUX 1 POSTER TEXT OVERLAY NODE FIELDS */}
                              <div className="glass-card p-3 rounded-xl border space-y-2" style={{ backgroundColor: `${theme.accentColor}05`, borderColor: `${theme.accentColor}25` }}>
                                <div className="flex justify-between items-center border-b pb-1.5" style={{ borderColor: `${theme.accentColor}20` }}>
                                  <span className="font-mono font-bold" style={{ color: theme.textColorCode }}>
                                    3️⃣ {(TRANSFORMATION_LANGUAGES.find((l) => l.id === thumbTransformation)?.name || "Language")} Poster Text Overlay Fields
                                  </span>
                                  <button
                                    onClick={() => {
                                      const fieldsStr = thumbnailOutput.overlayFields
                                        ? Object.entries(thumbnailOutput.overlayFields)
                                            .map(([key, val]) => `${key}: ${val}`)
                                            .join("\n")
                                        : "";
                                      handleCopyText(fieldsStr, "Overlay Fields");
                                    }}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Copy Fields
                                  </button>
                                </div>
                                <div className="font-mono text-[10px] space-y-1 p-2.5 rounded-lg border glass-card" style={{ backgroundColor: "rgba(0,0,0,0.15)", borderColor: `${theme.accentColor}25` }}>
                                  {thumbnailOutput.overlayFields ? (
                                    <>
                                      <div className="flex justify-between py-0.5 border-b" style={{ borderColor: `${theme.accentColor}12` }}>
                                        <span className="text-gray-400">heading_text</span>
                                        <span className={["urdu-writing", "urdu-roman", "arabic", "farsi", "pashto", "sindhi", "hebrew"].includes(thumbTransformation) ? "font-urdu font-bold" : "font-bold"} dir={["urdu-writing", "arabic", "farsi", "pashto", "sindhi", "hebrew"].includes(thumbTransformation) ? "rtl" : "ltr"} style={{ color: theme.textColorCode }}>{thumbnailOutput.overlayFields.heading_text}</span>
                                      </div>
                                      <div className="flex justify-between py-0.5 border-b" style={{ borderColor: `${theme.accentColor}12` }}>
                                        <span className="text-gray-400">tagline_text</span>
                                        <span className={["urdu-writing", "urdu-roman", "arabic", "farsi", "pashto", "sindhi", "hebrew"].includes(thumbTransformation) ? "font-urdu" : ""} dir={["urdu-writing", "arabic", "farsi", "pashto", "sindhi", "hebrew"].includes(thumbTransformation) ? "rtl" : "ltr"} style={{ color: theme.textColorCode }}>{thumbnailOutput.overlayFields.tagline_text}</span>
                                      </div>
                                      <div className="flex justify-between py-0.5 border-b" style={{ borderColor: `${theme.accentColor}12` }}>
                                        <span className="text-gray-400">text_color</span>
                                        <span className="font-bold" style={{ color: theme.textColorCode }}>{thumbnailOutput.overlayFields.text_color}</span>
                                      </div>
                                      <div className="flex justify-between py-0.5 border-b" style={{ borderColor: `${theme.accentColor}12` }}>
                                        <span className="text-gray-400">stroke_color</span>
                                        <span className="font-bold" style={{ color: theme.textColorCode }}>{thumbnailOutput.overlayFields.stroke_color}</span>
                                      </div>
                                      <div className="flex justify-between py-0.5 border-b" style={{ borderColor: `${theme.accentColor}12` }}>
                                        <span className="text-gray-400">stroke_width</span>
                                        <span style={{ color: theme.textColorCode }}>{thumbnailOutput.overlayFields.stroke_width}</span>
                                      </div>
                                      <div className="flex justify-between py-0.5 border-b" style={{ borderColor: `${theme.accentColor}12` }}>
                                        <span className="text-gray-400">heading_y_percent</span>
                                        <span style={{ color: theme.textColorCode }}>{thumbnailOutput.overlayFields.heading_y_percent}</span>
                                      </div>
                                      <div className="flex justify-between py-0.5">
                                        <span className="text-gray-400">tagline_y_percent</span>
                                        <span style={{ color: theme.textColorCode }}>{thumbnailOutput.overlayFields.tagline_y_percent}</span>
                                      </div>
                                    </>
                                  ) : (
                                    <p className="text-gray-500">No fields specified.</p>
                                  )}
                                </div>
                              </div>

                              {/* FLUX 1 EMPTY LATENT IMAGE */}
                              <div className="glass-card p-3 rounded-xl border space-y-2" style={{ backgroundColor: `${theme.accentColor}05`, borderColor: `${theme.accentColor}25` }}>
                                <div className="flex justify-between items-center border-b pb-1.5" style={{ borderColor: `${theme.accentColor}20` }}>
                                  <span className="font-mono font-bold" style={{ color: theme.textColorCode }}>4️⃣ EmptyLatentImage Size</span>
                                </div>
                                <div className="flex gap-4 font-mono text-[10px] p-2.5 rounded-lg border justify-around glass-card" style={{ backgroundColor: "rgba(0,0,0,0.15)", borderColor: `${theme.accentColor}25` }}>
                                  <div>
                                    <span className="text-gray-400">Width: </span>
                                    <span className="font-bold" style={{ color: theme.textColorCode }}>{thumbnailOutput.emptyLatentImage?.width || 1024}</span>
                                  </div>
                                  <div>
                                    <span className="text-gray-400">Height: </span>
                                    <span className="font-bold" style={{ color: theme.textColorCode }}>{thumbnailOutput.emptyLatentImage?.height || 1820}</span>
                                  </div>
                                </div>
                              </div>
                            </>
                          ) : (
                            <>
                              {/* ENGLISH PROMPT SPECIFICATION */}
                              <div className="glass-card p-3 rounded-xl border space-y-2" style={{ backgroundColor: `${theme.accentColor}05`, borderColor: `${theme.accentColor}25` }}>
                                <div className="flex justify-between items-center border-b pb-1.5" style={{ borderColor: `${theme.accentColor}20` }}>
                                  <span className="font-mono font-bold" style={{ color: theme.textColorCode }}>🖼️ CINEMATIC VISUAL SPECIFICATION</span>
                                  <button
                                    onClick={() => handleCopyText(thumbnailOutput.thumbnailPrompt, "Visual Prompt")}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Copy Specification
                                  </button>
                                </div>
                                <p className="font-sans leading-relaxed text-xs" style={{ color: theme.textColorCode }}>{thumbnailOutput.thumbnailPrompt}</p>
                              </div>

                              {/* HEADLINE */}
                              <div className="glass-card p-3 rounded-xl border space-y-2" style={{ backgroundColor: `${theme.accentColor}05`, borderColor: `${theme.accentColor}25` }}>
                                <div className="flex justify-between items-center border-b pb-1.5" style={{ borderColor: `${theme.accentColor}20` }}>
                                  <span className="font-mono font-bold" style={{ color: theme.textColorCode }}>
                                    ✨ {(TRANSFORMATION_LANGUAGES.find((l) => l.id === thumbTransformation)?.name || "Language")} OVERLAY HEADLINE
                                  </span>
                                  <button
                                    onClick={() => handleCopyText(thumbnailOutput.headlineUrdu, "Headline")}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Copy text
                                  </button>
                                </div>
                                <p
                                  className={`${["urdu-writing", "urdu-roman", "arabic", "farsi", "pashto", "sindhi", "hebrew"].includes(thumbTransformation) ? "font-urdu text-right" : "text-left"} text-lg font-bold tracking-wide py-2 leading-relaxed`}
                                  style={{ color: theme.textColorCode }}
                                  dir={["urdu-writing", "arabic", "farsi", "pashto", "sindhi", "hebrew"].includes(thumbTransformation) ? "rtl" : "ltr"}
                                >
                                  {thumbnailOutput.headlineUrdu}
                                </p>
                              </div>

                              {/* TAGLINE */}
                              <div className="glass-card p-3 rounded-xl border space-y-2" style={{ backgroundColor: `${theme.accentColor}05`, borderColor: `${theme.accentColor}25` }}>
                                <div className="flex justify-between items-center border-b pb-1.5" style={{ borderColor: `${theme.accentColor}20` }}>
                                  <span className="font-mono font-bold" style={{ color: theme.textColorCode }}>
                                    📌 {(TRANSFORMATION_LANGUAGES.find((l) => l.id === thumbTransformation)?.name || "Language")} OVERLAY TAGLINE
                                  </span>
                                  <button
                                    onClick={() => handleCopyText(thumbnailOutput.smallTaglineUrdu, "Tagline")}
                                    className="p-1 text-[9px] bg-black/40 hover:opacity-85 rounded border cursor-pointer"
                                    style={{ color: theme.textColorCode, borderColor: `${theme.accentColor}30` }}
                                  >
                                    Copy text
                                  </button>
                                </div>
                                <p
                                  className={`${["urdu-writing", "urdu-roman", "arabic", "farsi", "pashto", "sindhi", "hebrew"].includes(thumbTransformation) ? "font-urdu text-right" : "text-left"} text-base py-1 leading-relaxed`}
                                  style={{ color: theme.textColorCode }}
                                  dir={["urdu-writing", "arabic", "farsi", "pashto", "sindhi", "hebrew"].includes(thumbTransformation) ? "rtl" : "ltr"}
                                >
                                  {thumbnailOutput.smallTaglineUrdu}
                                </p>
                              </div>
                            </>
                          )}
                        </div>
                      ) : (
                        <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
                          <div className="h-10 w-10 rounded-2xl border border-dashed flex items-center justify-center glass-card" style={{ borderColor: `${theme.accentColor}35`, color: theme.accentColor }}>
                            <Sparkles className="h-5 w-5" />
                          </div>
                          <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: theme.textColorCode }}>Graphics Suite Empty</p>
                          <p className="text-[10px] text-gray-400 max-w-xs mx-auto">
                            Paste a transcript to the left, configure design options, and click GEN PROMPT to get viral thumbnail layouts!
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Floating Thumbnail Controls (Format & Engine Selectors) */}
                    <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2 px-2.5 py-1.5 rounded-xl shadow-[0_4px_12px_rgba(0,0,0,0.6)] text-[9px] font-mono border glass-panel" style={{ backgroundColor: theme.cardBg, borderColor: `${theme.accentColor}40`, color: theme.textColorCode }}>
                      <div className="flex items-center gap-1">
                        <span className="text-gray-500 uppercase tracking-widest font-bold text-[8px]">FORMAT:</span>
                        <select
                          value={thumbnailFormat}
                          onChange={(e) => setThumbnailFormat(e.target.value as any)}
                          className="bg-transparent font-bold focus:outline-none cursor-pointer text-[9px]"
                          style={{ color: theme.textColorCode }}
                        >
                          <option value="16:9" className="bg-black text-[#818CF8]">Landscape</option>
                          <option value="9:16" className="bg-black text-[#818CF8]">Vertical</option>
                          <option value="1:1" className="bg-black text-[#818CF8]">Square format</option>
                          <option value="none" className="bg-black text-[#818CF8]">None</option>
                        </select>
                      </div>
                      <div className="w-[1px] h-3" style={{ backgroundColor: `${theme.accentColor}30` }} />
                      <div className="flex items-center gap-1">
                        <span className="text-gray-500 uppercase tracking-widest font-bold text-[8px]">ENGINE:</span>
                        <select
                          value={thumbnailEngine}
                          onChange={(e) => setThumbnailEngine(e.target.value as any)}
                          className="bg-transparent font-bold focus:outline-none cursor-pointer text-[9px]"
                          style={{ color: theme.textColorCode }}
                        >
                          <option value="nano_banana" className="bg-black text-[#818CF8]">Nano banana two</option>
                          <option value="flux1" className="bg-black text-[#818CF8]">Flux 1</option>
                        </select>
                      </div>
                    </div>
                  </div>

                </div>

              </div>

            </div>

            {/* ERROR LOG PRESENTATION */}
            {error && (
              <div className={`glass-card p-4 rounded-2xl bg-red-950/20 border border-red-500/40 ${theme.isLight ? "text-[#111827]" : "text-white"} text-xs font-mono flex items-start gap-2.5 shadow-md`}>
                <span className="h-2.5 w-2.5 rounded-xl bg-red-500 mt-1.5 shrink-0" />
                <div className="space-y-1">
                  <p className={`font-bold uppercase tracking-wider ${theme.isLight ? "text-[#111827]" : "text-white"}`}>System Log Warning</p>
                  <p>{error}</p>
                </div>
              </div>
            )}

            {/* LOWER UNIQUE STATUS REMINDER */}
            <div
              className="glass-card p-4 rounded-2xl flex items-center gap-3 border"
              style={{
                backgroundColor: `${theme.accentColor}05`,
                borderColor: `${theme.accentColor}25`,
                boxShadow: panelShadow
              }}
            >
              <RefreshCw className="h-5 w-5 shrink-0" style={{ color: theme.accentColor }} />
              <div className="space-y-0.5">
                <p className="text-xs font-mono font-bold uppercase tracking-wider" style={{ color: theme.textColorCode }}>
                  Guaranteed Dynamic Variations
                </p>
                <p className="text-[11px] font-mono" style={{ color: theme.textColorCode }}>
                  Our advanced multi-entropy algorithm forces unique wording patterns for each trigger, ensuring zero duplicate outcomes.
                </p>
              </div>
            </div>

          </div>

        </div>

        {/* BOTTOM ARCHITECT FOOTER */}
        <footer className="pt-6 border-t flex flex-col md:flex-row items-center justify-between text-[11px] font-mono text-gray-500 gap-3" style={{ borderColor: `${theme.accentColor}15` }}>
          <p>© 2026 Script Automation Studio by <span className="font-semibold" style={{ color: theme.textColorCode }}>Muhammad Tehseen Irshad</span>. Built for viral YouTube & social media video rephrasing.</p>
          <div className="flex items-center gap-3">
            <span className="text-[10px] text-gray-500 font-mono">v3.4 Production Release</span>
            <p
              className="glass-panel tracking-widest font-semibold px-4 py-1.5 rounded-2xl border"
              style={{
                color: theme.textColorCode,
                backgroundColor: `${theme.accentColor}12`,
                borderColor: `${theme.accentColor}35`,
                boxShadow: theme.isLight
                  ? "0 6px 16px -3px rgba(0,0,0,0.06)"
                  : "0 8px 20px -3px rgba(0,0,0,0.4)"
              }}
            >
              REGION: GLOBAL
            </p>
          </div>
        </footer>

      </div>
      )}

      {/* Dynamic Pop-up Toast Feedback */}
      <AnimatePresence>
        {popupMessage && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 350, damping: 25 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-5 py-3 rounded-2xl bg-black/80 border text-white shadow-[0_0_25px_rgba(0,0,0,0.6)] glass-card"
            style={{ borderColor: theme.accentColor }}
          >
            {popupType === "copy" ? (
              <CheckCircle className="h-4 w-4" style={{ color: theme.accentColor }} />
            ) : (
              <Download className="h-4 w-4" style={{ color: theme.accentColor }} />
            )}
            <span className="text-xs font-mono font-bold tracking-tight" style={{ color: "#FFFFFF" }}>{popupMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
