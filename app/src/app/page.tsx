"use client";

import { useState, useRef, useEffect, KeyboardEvent, useCallback } from "react";
import { Send, Square, Bot, AlertCircle } from "lucide-react";
import ChatHeader from "@/components/ChatHeader";
import ChatMessageItem, { Message } from "@/components/ChatMessageItem";
import SettingsModal, {
  ChatSettings,
  DEFAULT_SETTINGS,
} from "@/components/SettingsModal";

const SETTINGS_KEY = "rag_eval_lab_settings";
const CHAT_HISTORY_KEY = "rag_eval_lab_history";

function getCurrentTime(): string {
  const now = new Date();
  return now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/**
 * Cleans up occasional role-label leakage from local models.
 */
function sanitizeReply(text: string): string {
  let out = text;

  const userTurn = out.search(/\n\s*User\s*:/i);
  if (userTurn !== -1) out = out.slice(0, userTurn);

  return out
    .replace(/^\s*\**Assistant\**\s*:\s*/i, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Splits a reply into short message bubbles when multiBubble is enabled.
 */
function splitIntoBubbles(text: string, enabled: boolean): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (!enabled) return [trimmed];

  const lines = trimmed
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length > 1) {
    const mergedLines: string[] = [];
    for (let i = 0; i < lines.length; i++) {
      const prev = mergedLines[mergedLines.length - 1];
      if (prev !== undefined && prev.length < 22) {
        mergedLines[mergedLines.length - 1] = `${prev} ${lines[i]}`;
      } else {
        mergedLines.push(lines[i]);
      }
    }
    if (mergedLines.length <= 6) return mergedLines;
    return [...mergedLines.slice(0, 5), mergedLines.slice(5).join(" ")];
  }

  if (trimmed.length < 75) {
    return [trimmed];
  }

  const sentences = trimmed
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 1) {
    return [trimmed];
  }

  const merged: string[] = [];
  for (const s of sentences) {
    if (merged.length > 0 && merged[merged.length - 1].length < 22) {
      merged[merged.length - 1] += " " + s;
    } else {
      merged.push(s);
    }
  }

  if (merged.length <= 6) {
    return merged;
  }

  return [...merged.slice(0, 5), merged.slice(5).join(" ")];
}

/**
 * Merges consecutive assistant bubbles into single assistant turns so chat
 * templates always receive clean user/assistant alternation.
 */
function buildApiMessages(conversationMessages: Message[]) {
  const apiMessages: { role: "user" | "assistant" | "system"; content: string }[] = [];

  for (const m of conversationMessages) {
    const clean = m.content.trim();
    if (!clean) continue;

    const prev = apiMessages[apiMessages.length - 1];
    if (prev && prev.role === "assistant" && m.role === "assistant") {
      prev.content = `${prev.content} ${clean}`.trim();
    } else {
      apiMessages.push({
        role: m.role,
        content: clean,
      });
    }
  }

  return apiMessages;
}

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<ChatSettings>(DEFAULT_SETTINGS);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Load settings and conversation history on mount
  useEffect(() => {
    try {
      const savedSettings = localStorage.getItem(SETTINGS_KEY);
      if (savedSettings) {
        setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(savedSettings) });
      }

      const savedHistory = localStorage.getItem(CHAT_HISTORY_KEY);
      if (savedHistory) {
        const parsed: Message[] = JSON.parse(savedHistory);
        setMessages(parsed);
      }
    } catch {
      // Ignore
    }
  }, []);

  // Save settings on update
  const handleSaveSettings = (newSettings: ChatSettings) => {
    setSettings(newSettings);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(newSettings));
    } catch {
      // Ignore
    }
  };

  // Save history on message update
  useEffect(() => {
    if (messages.length > 0) {
      try {
        localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(messages));
      } catch {
        // Ignore
      }
    }
  }, [messages]);

  // Auto-scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(
        textareaRef.current.scrollHeight,
        140
      )}px`;
    }
  }, [input]);

  const handleNewChat = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
    setMessages([]);

    try {
      localStorage.removeItem(CHAT_HISTORY_KEY);
    } catch {
      // Ignore
    }
    setError(null);
  };

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
  };

  const generateId = (prefix: "user" | "assistant") => {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  };

  const sendMessage = useCallback(
    async (
      conversationMessages: Message[],
      options?: {
        regenerateTargetId?: string;
      }
    ) => {
      setError(null);
      setIsLoading(true);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      let fullReplyBuffer = "";

      const apiMessages = buildApiMessages(conversationMessages);

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            messages: apiMessages,
            temperature: settings.temperature,
            max_tokens: settings.max_tokens,
            stream: true,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(
            errorData.error ||
              `Server responded with status ${response.status}`
          );
        }

        if (!response.body) {
          throw new Error("No response stream received from server.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let done = false;
        let buffer = "";

        while (!done) {
          const { value, done: streamDone } = await reader.read();
          done = streamDone;
          if (value) {
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed || trimmed.startsWith(":")) continue;

              if (trimmed === "data: [DONE]") {
                done = true;
                break;
              }

              if (trimmed.startsWith("data: ")) {
                try {
                  const json = JSON.parse(trimmed.slice(6));
                  const contentChunk =
                    json.choices?.[0]?.delta?.content ||
                    json.choices?.[0]?.text ||
                    "";

                  if (contentChunk) {
                    fullReplyBuffer += contentChunk;
                  }
                } catch {
                  // Ignore partial chunks
                }
              }
            }
          }
        }

        const sanitizedReply = sanitizeReply(fullReplyBuffer);
        if (sanitizedReply) {
          if (options?.regenerateTargetId) {
            const targetId = options.regenerateTargetId;
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === targetId && msg.role === "assistant"
                  ? {
                      ...msg,
                      content: sanitizedReply,
                      rawContent: sanitizedReply,
                      time: getCurrentTime(),
                    }
                  : msg
              )
            );
          } else {
            const bubbles = splitIntoBubbles(
              sanitizedReply,
              settings.multiBubble
            );
            const effectiveBubbles =
              bubbles.length > 0 ? bubbles : [sanitizedReply];

            const newBubbles: Message[] = effectiveBubbles.map((content, i) => ({
              id: generateId("assistant"),
              role: "assistant",
              content,
              rawContent:
                i === effectiveBubbles.length - 1 ? sanitizedReply : content,
              time: getCurrentTime(),
            }));

            setMessages((prev) => [...prev, ...newBubbles]);
          }
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        const errMsg =
          err instanceof Error ? err.message : "Failed to generate response.";
        setError(errMsg);
      } finally {
        setIsLoading(false);
        abortControllerRef.current = null;
      }
    },
    [
      settings.temperature,
      settings.max_tokens,
      settings.multiBubble,
    ]
  );

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: generateId("user"),
      role: "user",
      content: input.trim(),
      time: getCurrentTime(),
    };

    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInput("");

    await sendMessage(updatedMessages);
  };

  const handleRegenerate = async () => {
    if (isLoading || messages.length === 0) return;
    const lastMsg = messages[messages.length - 1];
    if (lastMsg.role !== "assistant") return;

    const conversation = messages.slice(0, -1);
    await sendMessage(conversation, { regenerateTargetId: lastMsg.id });
  };

  const handleEditUserMessage = async (index: number, newContent: string) => {
    if (isLoading) return;
    const updated = messages.slice(0, index);
    const editedUserMsg: Message = {
      id: generateId("user"),
      role: "user",
      content: newContent,
      time: getCurrentTime(),
    };
    const newConversation = [...updated, editedUserMsg];
    setMessages(newConversation);
    await sendMessage(newConversation);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      {/* Subtle Dark Backdrop */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none select-none bg-[#090b10]"
        style={{
          backgroundImage:
            "radial-gradient(circle at top, rgba(99, 102, 241, 0.14), transparent 55%), linear-gradient(180deg, #0b0f19 0%, #090b10 100%)",
        }}
      />

      {/* Main UI Shell */}
      <div className="fixed inset-0 h-[100dvh] w-full flex flex-col text-[#f1f3f9] select-text overflow-hidden z-10">
        {/* Header */}
        <ChatHeader
          onOpenSettings={() => setIsSettingsOpen(true)}
          onNewChat={handleNewChat}
          messageCount={messages.length}
          isTyping={isLoading}
        />

        {/* Settings Modal */}
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          settings={settings}
          onSave={handleSaveSettings}
        />

        {/* Conversation Thread */}
        <main className="flex-1 overflow-y-auto overscroll-contain relative z-10 px-1 sm:px-4">
          <div className="max-w-3xl mx-auto py-5 space-y-2">
            {/* Empty State */}
            {messages.length === 0 && !isLoading && (
              <div className="flex flex-col items-center justify-center min-h-[50vh] text-center px-4 select-none">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-500 via-purple-500 to-cyan-500 flex items-center justify-center shadow-xl shadow-indigo-500/25 mb-4 animate-fadeIn">
                  <Bot className="w-8 h-8 text-white" />
                </div>
                <h2 className="text-xl font-semibold text-white tracking-tight">
                  RAG Eval Lab
                </h2>
                <p className="text-slate-400 text-sm mt-1.5 max-w-sm">
                  Start a conversation to test retrieval, groundedness, and
                  safety guardrails.
                </p>
              </div>
            )}

            {/* Messages */}
            {messages.map((message, index) => (
              <ChatMessageItem
                key={message.id}
                message={message}
                isLast={index === messages.length - 1}
                isLoading={isLoading}
                onRegenerate={handleRegenerate}
                onEdit={
                  message.role === "user"
                    ? (newContent) => handleEditUserMessage(index, newContent)
                    : undefined
                }
              />
            ))}

            {/* Typing Indicator */}
            {isLoading && (
              <div className="flex w-full my-1 px-3 sm:px-6 justify-start animate-fadeIn">
                <div className="bg-[#091116]/65 backdrop-blur-xl border border-white/[0.12] rounded-[22px] rounded-bl-[6px] px-4 py-3 shadow-md shadow-black/20 flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full bg-indigo-400 typing-dot"
                    style={{ animationDelay: "0ms" }}
                  />
                  <span
                    className="w-2 h-2 rounded-full bg-purple-400 typing-dot"
                    style={{ animationDelay: "200ms" }}
                  />
                  <span
                    className="w-2 h-2 rounded-full bg-cyan-400 typing-dot"
                    style={{ animationDelay: "400ms" }}
                  />
                </div>
              </div>
            )}

            {/* Error Banner */}
            {error && (
              <div className="mx-3 my-3 p-3.5 rounded-2xl bg-rose-950/30 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </main>

        {/* Input Dock */}
        <footer className="px-3 sm:px-5 pb-[calc(0.85rem+env(safe-area-inset-bottom,0px))] pt-2 shrink-0 select-none z-30">
          <div className="max-w-3xl mx-auto flex items-end gap-2 bg-[#091116]/70 backdrop-blur-2xl border border-white/[0.14] rounded-[28px] p-1.5 pl-4 shadow-2xl shadow-black/60 focus-within:border-indigo-400/50 focus-within:ring-2 focus-within:ring-indigo-400/20 transition-all">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message RAG Eval Lab..."
              rows={1}
              className="w-full bg-transparent text-slate-100 placeholder-slate-500 text-[16px] focus:outline-none resize-none max-h-32 py-2 leading-relaxed"
            />

            <div className="shrink-0 mb-0.5 mr-0.5">
              {isLoading ? (
                <button
                  type="button"
                  onClick={handleStop}
                  title="Stop"
                  className="w-9 h-9 rounded-full bg-rose-600/90 hover:bg-rose-500 text-white flex items-center justify-center transition-all shadow-md shadow-rose-600/25 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={!input.trim()}
                  title="Send"
                  className="w-9 h-9 rounded-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white flex items-center justify-center transition-all shadow-md shadow-indigo-500/25 disabled:opacity-30 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 fill-current ml-0.5" />
                </button>
              )}
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}
