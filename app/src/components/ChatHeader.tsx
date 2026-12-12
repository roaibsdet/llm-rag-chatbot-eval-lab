"use client";

import { Sliders, LogOut, Plus, Bot } from "lucide-react";

interface ChatHeaderProps {
  onOpenSettings: () => void;
  onNewChat: () => void;
  messageCount: number;
  isTyping: boolean;
}

export default function ChatHeader({
  onOpenSettings,
  onNewChat,
  messageCount,
  isTyping,
}: ChatHeaderProps) {
  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.href = "/login";
    } catch {
      window.location.href = "/login";
    }
  };

  return (
    <header className="bg-[#091116]/60 backdrop-blur-2xl border-b border-white/[0.08] px-3 sm:px-4 pt-[calc(0.65rem+env(safe-area-inset-top,0px))] pb-2.5 flex items-center justify-between shrink-0 select-none z-30 transition-all shadow-sm relative">
      {/* App Identity */}
      <div className="flex items-center gap-2.5 min-w-0 pr-2">
        <div className="relative shrink-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-indigo-500 via-purple-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#091116] shadow-sm shadow-emerald-500/50" />
        </div>

        <div className="flex flex-col min-w-0">
          <h1 className="text-[15px] sm:text-[16px] font-semibold text-white tracking-tight leading-tight">
            RAG Eval Lab
          </h1>
          <span
            className={`text-[11px] sm:text-[11.5px] tracking-wide transition-all leading-tight truncate ${
              isTyping
                ? "text-indigo-400 font-medium animate-pulse"
                : "text-slate-400/90 font-normal"
            }`}
          >
            {isTyping ? "thinking..." : "ready"}
          </span>
        </div>
      </div>

      {/* Action Icons */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {/* New Chat */}
        <button
          onClick={onNewChat}
          title="Start fresh conversation"
          disabled={messageCount === 0 && !isTyping}
          className="p-1.5 sm:p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/[0.08] transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
        >
          <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        {/* Parameters & Settings */}
        <button
          onClick={onOpenSettings}
          title="Model & Prompt Settings"
          className="p-1.5 sm:p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/[0.08] transition-all cursor-pointer"
        >
          <Sliders className="w-4 h-4" />
        </button>

        {/* Log Out */}
        <button
          onClick={handleLogout}
          title="Sign out"
          className="hidden sm:flex p-2 rounded-full text-slate-400 hover:text-indigo-400 hover:bg-indigo-500/10 transition-all cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
