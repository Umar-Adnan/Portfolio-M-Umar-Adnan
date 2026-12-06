import React, { useState, useRef, useEffect } from 'react';
import { X, Maximize2, Minimize2, RotateCcw, Send, Pin, PinOff, Sparkles } from 'lucide-react';
import PrismGem from './PrismGem';
import personaContext from '../data/persona_context.json';

function renderInlineMarkdown(text) {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-white">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`')) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded bg-white/10 text-emerald-300 font-mono text-[11px]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

function FormattedMessage({ content }) {
  const lines = String(content || '').split('\n');
  return (
    <div className="space-y-1.5 text-[13px] leading-relaxed text-zinc-200">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 rounded-full bg-red-500 shrink-0" />
              <span>{renderInlineMarkdown(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineMarkdown(trimmed)}</p>;
      })}
    </div>
  );
}

export default function PrismChatDrawer({
  isOpen,
  anchorPos,
  eyeState,
  isDocked,
  onToggleDock,
  onClose,
  onStreamStateChange,
  onOffTopic
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800
  }));

  const scrollEndRef = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      clearTimeout(t);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const handleReset = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
    onStreamStateChange(false);
    setMessages([]);
    setInput('');
  };

  const sendMessage = async (rawText) => {
    const text = rawText.trim();
    if (!text || isStreaming) return;

    const userMsg = { id: Date.now(), role: 'user', content: text };
    const assistantId = Date.now() + 1;
    const nextHistory = [...messages, userMsg];

    setMessages([
      ...nextHistory,
      { id: assistantId, role: 'assistant', content: '', offTopic: false }
    ]);
    setInput('');
    setIsStreaming(true);
    onStreamStateChange(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map(({ role, content }) => ({ role, content }))
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let rawAccumulated = '';
      let offTopicTriggered = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const evt of events) {
          const line = evt.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') continue;

          try {
            const parsed = JSON.parse(payload);
            if (parsed.error) throw new Error(parsed.error);
            if (parsed.text) {
              rawAccumulated += parsed.text;
              let displayContent = rawAccumulated;
              if (displayContent.startsWith('[OFF_TOPIC]')) {
                if (!offTopicTriggered) {
                  offTopicTriggered = true;
                  onOffTopic();
                }
                displayContent = displayContent.replace(/^\[OFF_TOPIC\]\s*/, '');
              }
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, content: displayContent, offTopic: offTopicTriggered }
                    : m
                )
              );
            }
          } catch {
            // Ignore partial chunk JSON parse
          }
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content:
                    'I could not reach the AI Twin backend right now. Please try again in a moment.'
                }
              : m
          )
        );
      }
    } finally {
      setIsStreaming(false);
      onStreamStateChange(false);
      abortRef.current = null;
    }
  };

  if (!isOpen) return null;

  const isMobile = viewport.w < 640;
  const panelWidth = isMobile ? viewport.w - 24 : isExpanded ? 520 : 390;
  const panelHeight = isMobile ? Math.min(viewport.h - 90, 540) : isExpanded ? 600 : 500;

  let drawerStyle;
  if (isMobile) {
    drawerStyle = {
      left: 12,
      right: 12,
      bottom: 12,
      height: panelHeight
    };
  } else {
    const gemCenterX = anchorPos.x + 42;
    const gemCenterY = anchorPos.y + 42;
    const openLeft = gemCenterX > viewport.w / 2;
    const openUp = gemCenterY > viewport.h / 2;

    const rawLeft = openLeft ? anchorPos.x - panelWidth - 14 : anchorPos.x + 84 + 14;
    const rawTop = openUp ? anchorPos.y + 84 - panelHeight : anchorPos.y;

    const clampedLeft = Math.max(16, Math.min(viewport.w - panelWidth - 16, rawLeft));
    const clampedTop = Math.max(72, Math.min(viewport.h - panelHeight - 16, rawTop));

    drawerStyle = {
      left: clampedLeft,
      top: clampedTop,
      width: panelWidth,
      height: panelHeight
    };
  }

  return (
    <aside
      role="dialog"
      aria-label="Umar Adnan AI Twin Q&A"
      style={{
        ...drawerStyle,
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)'
      }}
      className="fixed z-[9998] flex flex-col rounded-3xl bg-[#0a0a0c]/90 border border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.85),0_0_32px_rgba(239,68,68,0.16)] overflow-hidden text-zinc-100"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-white/[0.03]">
        <div className="flex items-center gap-2.5 min-w-0">
          <PrismGem size={36} eyeState={eyeState} className="shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold text-white truncate">Umar&apos;s AI Twin</span>
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]" />
            </div>
            <p className="text-[11px] font-mono text-zinc-400 truncate">
              Prism Gem • gemini-3.5-flash-lite
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleDock}
            title={isDocked ? 'Unlock Roaming' : 'Dock to Corner'}
            aria-label={isDocked ? 'Unlock roaming' : 'Dock prism to corner'}
            className={`p-1.5 rounded-xl border transition-colors ${
              isDocked
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            {isDocked ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
          </button>

          {!isMobile && (
            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              title={isExpanded ? 'Compact View' : 'Expand View'}
              aria-label={isExpanded ? 'Compact chat drawer' : 'Expand chat drawer'}
              className="p-1.5 rounded-xl bg-white/5 border border-white/10 text-zinc-400 hover:text-white transition-colors"
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}

          <button
            type="button"
            onClick={handleReset}
            title="New Chat"
            aria-label="Start new chat"
            className="p-1.5 rounded-xl bg-white/5 border border-white/10 text-zinc-400 hover:text-white transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Close"
            aria-label="Close AI Twin chat"
            className="p-1.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body: Greeting + Knowledge Cards OR Message Thread */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {/* Greeting Banner */}
        <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10">
          <p className="text-xs sm:text-[13px] text-zinc-200 leading-relaxed">
            {personaContext.identity.greeting}
          </p>
        </div>

        {messages.length === 0 ? (
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-400 px-1">
              <Sparkles className="w-3 h-3 text-red-500" />
              <span>Knowledge Q&amp;A</span>
            </div>

            {personaContext.knowledgeCards.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => sendMessage(card.prompt)}
                className="w-full text-left p-3 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 hover:border-red-500/50 transition-all group"
              >
                <div className="text-xs font-bold text-white group-hover:text-red-400 transition-colors">
                  {card.title}
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5 line-clamp-1">
                  {card.subtitle}
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] px-3.5 py-2.5 rounded-2xl ${
                    msg.role === 'user'
                      ? 'bg-red-600/90 text-white text-[13px] rounded-br-sm border border-red-400/30'
                      : 'bg-white/[0.05] border border-white/10 rounded-bl-sm'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p>{msg.content}</p>
                  ) : msg.content ? (
                    <FormattedMessage content={msg.content} />
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                      Thinking...
                    </span>
                  )}
                </div>

                {msg.offTopic && !isStreaming && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {personaContext.offTopicFallbackChips.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => sendMessage(`Tell me about ${chip}`)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-mono bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 transition-colors"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Quick Follow-Up Chips */}
      {messages.length > 0 && !isStreaming && (
        <div className="px-4 pb-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {personaContext.followUpChips.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => sendMessage(chip)}
              className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-mono bg-white/5 hover:bg-red-500/20 text-zinc-300 hover:text-white border border-white/10 hover:border-red-500/40 transition-colors"
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {/* Bottom Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="p-3 border-t border-white/10 bg-black/30"
      >
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.05] border border-white/15 focus-within:border-red-500/60 transition-colors">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about Umar's projects, stack..."
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="sentences"
            spellCheck="false"
            enterKeyHint="send"
            disabled={isStreaming}
            className="prism-input flex-1 bg-transparent text-xs sm:text-[13px] text-white placeholder-zinc-500 focus:outline-none py-1"
          />
          <button
            type="submit"
            disabled={!input.trim() || isStreaming}
            aria-label="Send message"
            className="p-2 rounded-full bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:pointer-events-none text-white transition-colors shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </aside>
  );
}
