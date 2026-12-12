"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Copy, Check, RotateCw, Edit3 } from "lucide-react";

export interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  rawContent?: string;
  time?: string;
}

interface ChatMessageItemProps {
  message: Message;
  isLast: boolean;
  isLoading: boolean;
  onRegenerate?: () => void;
  onEdit?: (newContent: string) => void;
}

export default function ChatMessageItem({
  message,
  isLast,
  isLoading,
  onRegenerate,
  onEdit,
}: ChatMessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);

  const isUser = message.role === "user";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleSaveEdit = () => {
    if (editContent.trim() && onEdit) {
      onEdit(editContent.trim());
      setIsEditing(false);
    }
  };

  return (
    <div
      className={`flex w-full my-1.5 px-3 sm:px-6 group transition-all ${
        isUser ? "justify-end" : "justify-start"
      }`}
    >
      <div
        className={`relative max-w-[88%] sm:max-w-[75%] transition-all ${
          isUser
            ? "bg-gradient-to-br from-rose-500 via-rose-600 to-purple-600 text-white rounded-[22px] rounded-br-[6px] px-4 py-2.5 shadow-md shadow-rose-950/25"
            : "bg-[#091116]/65 backdrop-blur-xl border border-white/[0.12] text-slate-100 rounded-[22px] rounded-bl-[6px] px-4 py-3 shadow-md shadow-black/20"
        }`}
      >
        {/* Message Content */}
        {isEditing ? (
          <div className="space-y-2 py-1 min-w-[240px]">
            <textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              rows={3}
              className="w-full bg-[#0d1017] border border-rose-500/50 rounded-xl p-2.5 text-sm text-white focus:outline-none focus:ring-1 focus:ring-rose-400 resize-y"
            />
            <div className="flex justify-end gap-1.5 text-xs">
              <button
                onClick={() => setIsEditing(false)}
                className="px-3 py-1 rounded-full text-slate-400 hover:text-white bg-white/5"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                className="px-3.5 py-1 rounded-full bg-rose-500 text-white font-medium hover:bg-rose-600 transition-colors"
              >
                Save
              </button>
            </div>
          </div>
        ) : (
          <div className="text-[15px] leading-relaxed break-words font-normal space-y-2.5">
            {isUser ? (
              <p className="whitespace-pre-wrap">{message.content}</p>
            ) : (
              message.content && (
                <div className="companion-markdown space-y-1">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      code({ className, children, ...props }) {
                        const match = /language-(\w+)/.exec(className || "");
                        const isInline = !match && !String(children).includes("\n");
                        return isInline ? (
                          <code
                            className="bg-[#0b0e17] text-rose-300 px-1.5 py-0.5 rounded-md text-[13px] font-mono"
                            {...props}
                          >
                            {children}
                          </code>
                        ) : (
                          <code className={className} {...props}>
                            {children}
                          </code>
                        );
                      },
                    }}
                  >
                    {message.content}
                  </ReactMarkdown>
                </div>
              )
            )}
          </div>
        )}

        {/* Timestamp */}
        <div
          className={`flex items-center justify-end mt-1 text-[10.5px] select-none ${
            isUser ? "text-rose-100/70" : "text-slate-400/80"
          }`}
        >
          <span>{message.time || "Just now"}</span>
        </div>

        {/* Floating Action Pill on hover */}
        {!isEditing && (
          <div
            className={`absolute -top-3.5 ${
              isUser ? "-left-14" : "-right-14"
            } opacity-0 group-hover:opacity-100 transition-all duration-200 bg-[#0d1017]/90 backdrop-blur-md rounded-full px-1.5 py-1 border border-white/10 flex items-center gap-1 shadow-lg z-10`}
          >
            {/* Copy button */}
            <button
              onClick={handleCopy}
              title="Copy"
              className="p-1 text-slate-400 hover:text-white rounded-full hover:bg-white/10 transition-colors"
            >
              {copied ? (
                <Check className="w-3 h-3 text-rose-400" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
            </button>

            {/* Edit for user */}
            {isUser && !isLoading && onEdit && (
              <button
                onClick={() => setIsEditing(true)}
                title="Edit message"
                className="p-1 text-slate-400 hover:text-white rounded-full hover:bg-white/10 transition-colors"
              >
                <Edit3 className="w-3 h-3" />
              </button>
            )}

            {/* Regenerate */}
            {!isUser && isLast && !isLoading && onRegenerate && (
              <button
                onClick={onRegenerate}
                title="Regenerate reply"
                className="p-1 text-slate-400 hover:text-rose-400 rounded-full hover:bg-white/10 transition-colors"
              >
                <RotateCw className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
