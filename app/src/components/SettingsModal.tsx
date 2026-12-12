"use client";

import {
  X,
  RotateCcw,
  Sliders,
  Info,
  MessageSquare,
  LogOut,
} from "lucide-react";

export interface ChatSettings {
  temperature: number;
  max_tokens: number;
  multiBubble: boolean;
}

export const DEFAULT_SETTINGS: ChatSettings = {
  temperature: 0.4,
  max_tokens: 1024,
  multiBubble: false,
};

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: ChatSettings;
  onSave: (newSettings: ChatSettings) => void;
}

export default function SettingsModal({
  isOpen,
  onClose,
  settings,
  onSave,
}: SettingsModalProps) {
  if (!isOpen) return null;

  const handleReset = () => {
    onSave(DEFAULT_SETTINGS);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-[#111625] border border-slate-800 rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                Model Parameters
              </h2>
              <p className="text-xs text-slate-400">
                Standard parameters shared across Cydonia, OpenRouter, and Mock
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Interactive Texting Behavior Toggle */}
          <div>
            <button
              type="button"
              onClick={() =>
                onSave({ ...settings, multiBubble: !settings.multiBubble })
              }
              className={`w-full p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
                settings.multiBubble
                  ? "bg-indigo-500/10 border-indigo-500/40 text-white"
                  : "bg-[#0c101c] border-slate-800/60 text-slate-400"
              }`}
            >
              <MessageSquare
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  settings.multiBubble ? "text-indigo-400" : "text-slate-500"
                }`}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    Multi-Bubble Replies
                  </span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                      settings.multiBubble
                        ? "bg-indigo-500/25 text-indigo-300"
                        : "bg-slate-800 text-slate-500"
                    }`}
                  >
                    {settings.multiBubble ? "ON" : "OFF"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Splits replies into consecutive short message bubbles
                </p>
              </div>
            </button>
          </div>

          {/* Temperature & Max Tokens */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Temperature */}
            <div className="bg-[#0c101c] p-4 rounded-xl border border-slate-800/60">
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs font-medium text-slate-200">
                  Temperature
                </span>
                <span className="text-xs font-mono font-semibold text-purple-400">
                  {settings.temperature.toFixed(2)}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mb-3">
                0.0 = most deterministic; 0.4 = balanced default.
              </p>
              <input
                type="range"
                min="0.0"
                max="1.5"
                step="0.05"
                value={settings.temperature}
                onChange={(e) =>
                  onSave({
                    ...settings,
                    temperature: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-purple-500 cursor-pointer"
              />
            </div>

            {/* Max Tokens */}
            <div className="bg-[#0c101c] p-4 rounded-xl border border-slate-800/60">
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs font-medium text-slate-200">
                  Max Output Tokens
                </span>
                <span className="text-xs font-mono font-semibold text-purple-400">
                  {settings.max_tokens}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mb-3">
                Safety ceiling per reply. (Default 1024)
              </p>
              <input
                type="range"
                min="128"
                max="2048"
                step="64"
                value={settings.max_tokens}
                onChange={(e) =>
                  onSave({
                    ...settings,
                    max_tokens: parseInt(e.target.value, 10),
                  })
                }
                className="w-full accent-purple-500 cursor-pointer"
              />
            </div>
          </div>

          <div className="p-3 bg-purple-950/20 border border-purple-800/30 rounded-xl flex items-start gap-2.5 text-xs text-purple-300">
            <Info className="w-4 h-4 shrink-0 text-purple-400 mt-0.5" />
            <span>
              Active LLM backend is configured via <code className="text-purple-200">LLM_PROVIDER</code> in{" "}
              <code className="text-purple-200">.env.local</code>, and the system prompt lives in{" "}
              <code className="text-purple-200">app/prompts/system_prompt.md</code>.
            </span>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between p-4 border-t border-slate-800/80 bg-[#0d121f]">
          <div className="flex items-center gap-2">
            <button
              onClick={handleReset}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 px-3 py-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await fetch("/api/auth/logout", { method: "POST" });
                } finally {
                  window.location.href = "/login";
                }
              }}
              className="flex items-center gap-1.5 text-xs font-medium text-rose-400 hover:text-rose-300 px-3 py-2 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-medium transition-colors shadow-md shadow-purple-600/20 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
