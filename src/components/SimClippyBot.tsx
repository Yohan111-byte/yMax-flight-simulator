import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Send, Sparkles, X } from 'lucide-react';

export interface SimClippyContext {
  aircraftName: string;
  airlineName: string;
  phase: string;
  altitudeFt: number;
  iasKt: number;
  cameraMode: string;
  gpsDestination: string | null;
  terrainProvider: string;
  touchscreenMode: boolean;
  onHomeScreen: boolean;
}

interface ChatEntry {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  isError?: boolean;
}

interface SimClippyBotProps {
  open: boolean;
  context: SimClippyContext;
  onClose: () => void;
}

const STARTER_QUESTIONS = [
  'How do I take off smoothly?',
  'How do I set a GPS airport & LNAV?',
  'How do I change airlines or liveries?',
  'How do I turn on Touchscreen Mode?',
  'What are all the keyboard controls?',
];

const INITIAL_GREETING: ChatEntry = {
  id: 'welcome',
  role: 'assistant',
  text: "Hi! I'm ClipWing — your ymAx flight helper! Ask me anything about flying, controls, autopilot, GPS routes, airlines, cameras, multiplayer, or settings. (Sim help only — no math homework!)",
};

/**
 * Iconic Clippy-style animated paperclip-with-aviation-wings SVG mascot.
 */
export const ClipWingMascot: React.FC<{ thinking?: boolean; size?: number }> = ({
  thinking = false,
  size = 44,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${thinking ? 'animate-bounce' : ''}`}
    aria-hidden="true"
  >
    {/* Tiny aviation wings behind the paperclip */}
    <path
      d="M17 30 L4 24 L8 31 L5 35 L18 36 Z"
      fill="#38bdf8"
      stroke="#0284c7"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M47 30 L60 24 L56 31 L59 35 L46 36 Z"
      fill="#38bdf8"
      stroke="#0284c7"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />

    {/* Glossy metallic bent paperclip body */}
    <path
      d="M23 44 V20 C23 12 41 12 41 20 V46 C41 55 21 55 21 45 V24 C21 18 35 18 35 24 V42"
      stroke="#cbd5e1"
      strokeWidth="5.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M23 44 V20 C23 12 41 12 41 20 V46 C41 55 21 55 21 45 V24 C21 18 35 18 35 24 V42"
      stroke="#f8fafc"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />

    {/* Classic expressive Clippy eyebrows */}
    <path
      d={thinking ? 'M21 20 Q25 16 29 19' : 'M21 21 Q25 17 29 20'}
      stroke="#0f172a"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d={thinking ? 'M35 19 Q39 16 43 20' : 'M35 20 Q39 17 43 21'}
      stroke="#0f172a"
      strokeWidth="2.2"
      strokeLinecap="round"
    />

    {/* Big friendly Clippy eyes */}
    <ellipse cx="26" cy="27" rx="5.2" ry="6" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
    <ellipse cx="38" cy="27" rx="5.2" ry="6" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
    <circle cx={thinking ? 27.5 : 26.8} cy={thinking ? 25.5 : 27.5} r="2.5" fill="#0f172a" />
    <circle cx={thinking ? 39.5 : 38.8} cy={thinking ? 25.5 : 27.5} r="2.5" fill="#0f172a" />
    <circle cx={thinking ? 28.4 : 27.7} cy={thinking ? 24.4 : 26.4} r="0.9" fill="#ffffff" />
    <circle cx={thinking ? 40.4 : 39.7} cy={thinking ? 24.4 : 26.4} r="0.9" fill="#ffffff" />

    {/* Tiny pilot captain cap badge on top */}
    <path
      d="M22 12 L32 6 L42 12 L40 15 H24 Z"
      fill="#1e3a8a"
      stroke="#38bdf8"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <circle cx="32" cy="11" r="1.6" fill="#fbbf24" />
  </svg>
);

export const SimClippyBot: React.FC<SimClippyBotProps> = ({ open, context, onClose }) => {
  const [messages, setMessages] = useState<ChatEntry[]>([INITIAL_GREETING]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  if (!open) return null;

  const sendQuestion = async (rawText: string) => {
    const question = rawText.trim();
    if (!question || loading) return;

    const userMsg: ChatEntry = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question,
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const historyPayload = nextMessages
        .filter((m) => m.id !== 'welcome' && !m.isError)
        .slice(-7, -1)
        .map((m) => ({ role: m.role, text: m.text }));

      const callCopilot = async () => {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 22000);
        try {
          const res = await fetch('/api/copilot-help', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              question,
              history: historyPayload,
              context,
            }),
          });
          const rawText = await res.text();
          let data: { answer?: string; error?: string } = {};
          try {
            data = rawText ? JSON.parse(rawText) : {};
          } catch {
            throw new Error(
              res.ok
                ? 'ClipWing received an unexpected response. Please try again.'
                : `ClipWing service error (${res.status}). Please try again.`
            );
          }
          if (!res.ok) {
            const err = new Error(
              data?.error || `ClipWing could not reach the flight manual service (${res.status}).`
            ) as Error & { status?: number };
            err.status = res.status;
            throw err;
          }
          return String(data.answer || 'Ask me anything about ymAx flight!');
        } finally {
          window.clearTimeout(timeoutId);
        }
      };

      let answerText = '';
      try {
        answerText = await callCopilot();
      } catch (firstErr) {
        const status = (firstErr as { status?: number })?.status;
        // Retry once automatically on transient network/5xx errors
        if (!status || status >= 500) {
          answerText = await callCopilot();
        } else {
          throw firstErr;
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: answerText,
        },
      ]);
    } catch (err) {
      const message =
        err instanceof DOMException && err.name === 'AbortError'
          ? 'ClipWing timed out waiting for a reply. Please try asking again.'
          : err instanceof Error
          ? err.message
          : 'Unable to reach ClipWing right now. Please try again.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: message,
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  return (
    <div
      data-tour="clippy-popover"
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
      className="pointer-events-auto fixed top-14 right-3 sm:right-4 z-[75] w-[350px] sm:w-[390px] max-w-[calc(100vw-24px)] rounded-2xl border border-amber-400/60 bg-slate-950/96 shadow-2xl shadow-sky-950/70 backdrop-blur-md overflow-hidden flex flex-col"
    >
      {/* Speech-bubble header with animated ClipWing mascot */}
      <div className="flex items-center justify-between gap-2.5 border-b border-slate-800 bg-gradient-to-r from-sky-950/90 via-slate-900 to-amber-950/40 px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/50 bg-slate-900 shadow-inner">
            <ClipWingMascot thinking={loading} size={40} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-sm font-bold text-white tracking-wide">
                ClipWing
              </span>
              <span className="rounded bg-amber-400/20 border border-amber-400/40 px-1.5 py-0.5 font-mono-num text-[9px] font-bold uppercase text-amber-300">
                Sim Helper AI
              </span>
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              yMax Sim questions only · {context.airlineName}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setMessages([INITIAL_GREETING])}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            title="Reset conversation"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            title="Close ClipWing"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Conversation feed */}
      <div
        ref={scrollRef}
        className="max-h-[320px] min-h-[210px] overflow-y-auto px-3.5 py-3 space-y-2.5 text-xs"
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-3 py-2 leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'rounded-br-sm bg-sky-500 text-slate-950 font-medium'
                  : msg.isError
                  ? 'rounded-bl-sm border border-rose-500/50 bg-rose-950/60 text-rose-200'
                  : 'rounded-bl-sm border border-amber-400/35 bg-amber-50/10 text-slate-100'
              }`}
            >
              {msg.text}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-amber-400/35 bg-amber-50/10 px-3 py-2 text-amber-200">
              <Sparkles className="w-3.5 h-3.5 animate-spin text-amber-300" />
              <span>Checking the yMax flight manual...</span>
            </div>
          </div>
        )}
      </div>

      {/* Quick Starter Prompt Chips */}
      <div className="border-t border-slate-800/80 bg-slate-900/60 px-3 py-2">
        <div className="flex flex-wrap gap-1.5">
          {STARTER_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => void sendQuestion(q)}
              className="rounded-lg border border-slate-700/90 bg-slate-950/85 px-2 py-1 text-[10px] text-sky-300 hover:border-amber-400/60 hover:text-amber-200 transition-colors disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Ask Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-slate-800 bg-slate-950 px-3 py-2.5"
      >
        <input
          ref={inputRef}
          type="text"
          maxLength={360}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask ClipWing about ymAx flight..."
          className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:opacity-40 transition-colors shrink-0"
          title="Ask ClipWing"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
