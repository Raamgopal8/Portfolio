"use client";

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import VisitorGateModal, { type VisitorProfile } from '@/components/VisitorGateModal';

type Sender = 'bot' | 'user';

interface ChatMessage {
  id: string;
  text: string;
  sender: Sender;
  createdAt: number;
  model?: string;
}

interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  model: string;
}

interface ModelOption {
  id: string;
  label: string;
  badge: string;
  description: string;
  icon: string;
}

const MODELS: ModelOption[] = [
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    badge: 'Default',
    description: 'Fastest high-intelligence model for coding & deep answers',
    icon: 'bolt',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    badge: 'Flagship',
    description: 'Maximum reasoning depth for architecture & complex analysis',
    icon: 'psychology',
  },
  {
    id: 'gemini-3.6-flash',
    label: 'Gemini 3.6 Flash',
    badge: 'Balanced',
    description: 'Efficient multi-step reasoning & concise responses',
    icon: 'auto_awesome',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    badge: 'Lite',
    description: 'Ultra-lightweight for instant lookups & quick summaries',
    icon: 'speed',
  },
];

const SUGGESTED_PROMPTS = [
  {
    icon: 'layers',
    title: 'Primary Tech Stack',
    prompt: "What is Raamgopal's primary tech stack?",
  },
  {
    icon: 'explore',
    title: 'SafePath AI Deep-Dive',
    prompt: 'Tell me about the SafePath AI project.',
  },
  {
    icon: 'hub',
    title: 'Real-Time Surplus Engine',
    prompt: 'How does the Real-Time Surplus Engine work?',
  },
  {
    icon: 'link',
    title: 'Live Demos & Codebase',
    prompt: 'Share the live links and GitHub codebase links for the projects.',
  },
];

const STORAGE_KEY = 'curator_chat_sessions_v2';
const LEGACY_STORAGE_KEY = 'curator_chat_history';
const MODEL_STORAGE_KEY = 'curator_selected_model';
const VISITOR_STORAGE_KEY = 'curator_visitor_profile';

const getTimestamp = () => Date.now();

const createId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const createWelcomeMessages = (): ChatMessage[] => [
  {
    id: createId(),
    text: "Greetings. I am **The Black Jack** — Raamgopal S's AI archival assistant. I can walk you through his projects, technical architecture, design philosophy, and stack.",
    sender: 'bot',
    createdAt: Date.now(),
  },
  {
    id: createId(),
    text: 'Ask about any project, explore engineering trade-offs, or request **live** and **codebase links** whenever you are ready.',
    sender: 'bot',
    createdAt: Date.now() + 1,
  },
];

const createNewSession = (modelId: string): ChatSession => {
  const now = Date.now();
  return {
    id: createId(),
    title: 'New Archival Session',
    messages: createWelcomeMessages(),
    createdAt: now,
    updatedAt: now,
    model: modelId,
  };
};

const getModelMeta = (modelId?: string) =>
  MODELS.find((m) => m.id === modelId) || MODELS[0];

const deriveTitle = (text: string) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New Archival Session';
  return clean.length > 42 ? `${clean.slice(0, 42).trim()}…` : clean;
};

const formatTime = (ts: number) =>
  new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ts));

const groupSessions = (sessions: ChatSession[]) => {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const sevenDaysAgo = startOfToday - 7 * 24 * 60 * 60 * 1000;

  const groups: { label: string; items: ChatSession[] }[] = [
    { label: 'Today', items: [] },
    { label: 'Previous 7 Days', items: [] },
    { label: 'Older', items: [] },
  ];

  const sorted = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt);
  for (const s of sorted) {
    if (s.updatedAt >= startOfToday) groups[0].items.push(s);
    else if (s.updatedAt >= sevenDaysAgo) groups[1].items.push(s);
    else groups[2].items.push(s);
  }
  return groups.filter((g) => g.items.length > 0);
};

/* ---------- Code Block with Copy ---------- */
function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-3 rounded-2xl overflow-hidden border border-outline-variant/40 bg-primary text-on-primary shadow-sm">
      <div className="flex items-center justify-between px-4 py-2 bg-white/5 border-b border-white/10">
        <span className="text-[10px] font-label-caps uppercase tracking-widest text-white/60">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-[10px] font-label-caps uppercase tracking-widest text-white/70 hover:text-white transition-colors"
        >
          <span className="material-symbols-outlined !text-sm">
            {copied ? 'check' : 'content_copy'}
          </span>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-xs leading-relaxed font-mono text-white/90 custom-scrollbar">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/* ---------- Inline Markdown Renderer ---------- */
const INLINE_PATTERN =
  /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|https?:\/\/[^\s)]+)/g;

function renderInline(value: string) {
  return value.split(INLINE_PATTERN).map((part, j) => {
    if (!part) return null;

    const mdLink = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (mdLink) {
      return (
        <a
          key={j}
          href={mdLink[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 font-semibold underline decoration-current/40 hover:decoration-current transition-colors break-all"
        >
          {mdLink[1]}
          <span className="material-symbols-outlined !text-sm">arrow_outward</span>
        </a>
      );
    }

    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={j} className="font-bold underline decoration-current/20">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={j} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }

    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={j}
          className="px-1.5 py-0.5 rounded-md bg-black/10 font-mono text-[0.85em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (/^https?:\/\/[^\s)]+$/.test(part)) {
      const url = part.replace(/[.,;:!?]+$/, '');
      const trailing = part.slice(url.length);
      return (
        <React.Fragment key={j}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-medium underline decoration-current/40 hover:decoration-current transition-colors break-all"
          >
            {url}
            <span className="material-symbols-outlined !text-sm">arrow_outward</span>
          </a>
          {trailing}
        </React.Fragment>
      );
    }

    return <React.Fragment key={j}>{part}</React.Fragment>;
  });
}

/* ---------- Full Markdown-lite Block Renderer ---------- */
function MarkdownText({ text }: { text: string }) {
  const blocks = useMemo(() => {
    const result: Array<
      | { type: 'code'; language: string; content: string }
      | { type: 'text'; content: string }
    > = [];
    const fenceRegex = /```([\w-]*)\n?([\s\S]*?)```/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = fenceRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        result.push({ type: 'text', content: text.slice(lastIndex, match.index) });
      }
      result.push({
        type: 'code',
        language: match[1] || '',
        content: match[2].replace(/\n$/, ''),
      });
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
      result.push({ type: 'text', content: text.slice(lastIndex) });
    }
    return result;
  }, [text]);

  return (
    <div className="space-y-2">
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return <CodeBlock key={bIdx} language={block.language} code={block.content} />;
        }

        const lines = block.content.split('\n');
        return (
          <div key={bIdx} className="space-y-1.5">
            {lines.map((line, i) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={i} className="h-1" />;

              const headingMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
              if (headingMatch) {
                const level = headingMatch[1].length;
                const cls =
                  level === 1
                    ? 'font-serif text-lg font-bold pt-2'
                    : level === 2
                      ? 'font-serif text-base font-bold pt-1.5'
                      : 'text-xs font-label-caps uppercase tracking-widest opacity-80 pt-1';
                return (
                  <p key={i} className={cls}>
                    {renderInline(headingMatch[2])}
                  </p>
                );
              }

              const orderedMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
              if (orderedMatch) {
                return (
                  <div key={i} className="flex gap-2.5 items-start ml-1">
                    <span className="text-xs font-semibold opacity-60 mt-0.5 tabular-nums flex-shrink-0">
                      {orderedMatch[1]}.
                    </span>
                    <span className="leading-relaxed">{renderInline(orderedMatch[2])}</span>
                  </div>
                );
              }

              if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
                return (
                  <div key={i} className="flex gap-2.5 items-start ml-1">
                    <span className="mt-2 w-1.5 h-1.5 rounded-full bg-current opacity-50 flex-shrink-0" />
                    <span className="leading-relaxed">{renderInline(trimmed.slice(2))}</span>
                  </div>
                );
              }

              return (
                <p key={i} className="leading-relaxed">
                  {renderInline(line)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Main Page Component ---------- */
export default function CuratorChatbot() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [selectedModel, setSelectedModel] = useState<string>(MODELS[0].id);
  const [hydrated, setHydrated] = useState(false);

  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isWaitingFirstToken, setIsWaitingFirstToken] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const [visitorProfile, setVisitorProfile] = useState<VisitorProfile | null>(null);
  const [gateOpen, setGateOpen] = useState(false);
  const [gateMode, setGateMode] = useState<'gate' | 'edit'>('gate');

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const pendingPromptRef = useRef<string | null>(null);
  const visitorProfileRef = useRef<VisitorProfile | null>(null);

  useEffect(() => {
    visitorProfileRef.current = visitorProfile;
  }, [visitorProfile]);

  /* Load sessions & migrate legacy single-chat storage */
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      let savedModel = MODELS[0].id;
      try {
        const m = localStorage.getItem(MODEL_STORAGE_KEY);
        if (m && MODELS.some((opt) => opt.id === m)) savedModel = m;
      } catch {
        // ignore storage errors
      }
      setSelectedModel(savedModel);

      try {
        // Clear any legacy persistent login so visitors auto sign-out when the tab/site closes
        localStorage.removeItem(VISITOR_STORAGE_KEY);
        const savedVisitor = sessionStorage.getItem(VISITOR_STORAGE_KEY);
        if (savedVisitor) {
          const parsedVisitor = JSON.parse(savedVisitor) as VisitorProfile;
          if (parsedVisitor?.email && parsedVisitor?.name) {
            setVisitorProfile(parsedVisitor);
            visitorProfileRef.current = parsedVisitor;
          }
        }
      } catch {
        // ignore storage errors
      }

      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as ChatSession[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setSessions(parsed);
            setActiveSessionId(parsed[0].id);
            setHydrated(true);
            return;
          }
        }

        const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacy) {
          const parsedLegacy = JSON.parse(legacy) as Array<{
            id: number;
            text: string;
            sender: Sender;
          }>;
          if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
            const now = getTimestamp();
            const firstUser = parsedLegacy.find((m) => m.sender === 'user');
            const migrated: ChatSession = {
              id: createId(),
              title: firstUser ? deriveTitle(firstUser.text) : 'Imported Session',
              messages: parsedLegacy.map((m, idx) => ({
                id: String(m.id ?? createId()),
                text: m.text,
                sender: m.sender,
                createdAt: now + idx,
              })),
              createdAt: now,
              updatedAt: now,
              model: savedModel,
            };
            setSessions([migrated]);
            setActiveSessionId(migrated.id);
            localStorage.setItem(STORAGE_KEY, JSON.stringify([migrated]));
            setHydrated(true);
            return;
          }
        }
      } catch {
        // fallback to fresh session
      }

      const fresh = createNewSession(savedModel);
      setSessions([fresh]);
      setActiveSessionId(fresh.id);
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /* Persist sessions */
  useEffect(() => {
    if (!hydrated || sessions.length === 0) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    } catch {
      // ignore quota errors
    }
  }, [sessions, hydrated]);

  /* Persist model selection */
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(MODEL_STORAGE_KEY, selectedModel);
    } catch {
      // ignore
    }
  }, [selectedModel, hydrated]);

  /* Close model dropdown on outside click */
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0] || null,
    [sessions, activeSessionId]
  );

  const hasUserMessages = useMemo(
    () => Boolean(activeSession?.messages.some((m) => m.sender === 'user')),
    [activeSession]
  );

  const totalUserPrompts = useMemo(
    () =>
      sessions.reduce(
        (sum, s) => sum + s.messages.filter((m) => m.sender === 'user').length,
        0
      ),
    [sessions]
  );

  const firstUserPrompt = useMemo(() => {
    for (const s of sessions) {
      const msg = s.messages.find((m) => m.sender === 'user');
      if (msg) return msg.text;
    }
    return '';
  }, [sessions]);

  const isGateRequired = hydrated && !visitorProfile && totalUserPrompts >= 1;

  /* Auto-resize textarea */
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  /* Auto-scroll on new messages */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 180 || isWaitingFirstToken) {
      el.scrollTo({ top: el.scrollHeight, behavior: isStreaming ? 'auto' : 'smooth' });
    }
  }, [activeSession?.messages, isWaitingFirstToken, isStreaming]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setShowScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 220);
  };

  const scrollToBottom = () => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  };

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setIsWaitingFirstToken(false);
  }, []);

  const streamResponse = useCallback(
    async (
      sessionId: string,
      conversationMessages: ChatMessage[],
      modelId: string,
      shouldOpenGateAfter = false
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsStreaming(true);
      setIsWaitingFirstToken(true);

      const botMessageId = createId();

      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: conversationMessages, model: modelId }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(errorText || 'Neural link failed');
        }

        const reader = response.body?.getReader();
        if (!reader) throw new Error('No stream reader available');

        const usedModel = response.headers.get('X-Curator-Model') || modelId;

        setSessions((prev) =>
          prev.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  updatedAt: Date.now(),
                  model: usedModel,
                  messages: [
                    ...conversationMessages,
                    {
                      id: botMessageId,
                      text: '',
                      sender: 'bot',
                      createdAt: Date.now(),
                      model: usedModel,
                    },
                  ],
                }
              : s
          )
        );
        setIsWaitingFirstToken(false);

        const decoder = new TextDecoder();
        let accumulated = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          accumulated += decoder.decode(value, { stream: true });
          const snapshot = accumulated;
          setSessions((prev) =>
            prev.map((s) =>
              s.id === sessionId
                ? {
                    ...s,
                    updatedAt: Date.now(),
                    messages: s.messages.map((m) =>
                      m.id === botMessageId ? { ...m, text: snapshot } : m
                    ),
                  }
                : s
            )
          );
        }
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        const message =
          error instanceof Error ? error.message : 'Please verify GEMINI_API_KEY configuration.';
        setSessions((prev) =>
          prev.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  updatedAt: Date.now(),
                  messages: [
                    ...conversationMessages,
                    {
                      id: createId(),
                      text: `**System Error:** Neural core sync failed. ${message}`,
                      sender: 'bot',
                      createdAt: Date.now(),
                      model: modelId,
                    },
                  ],
                }
              : s
          )
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
        setIsWaitingFirstToken(false);
        if (shouldOpenGateAfter && !visitorProfileRef.current) {
          setGateMode('gate');
          setGateOpen(true);
        }
      }
    },
    []
  );

  const executeSend = async (messageText: string) => {
    if (!activeSession || !messageText || isStreaming) return;

    const wasFirstOverallPrompt = totalUserPrompts === 0;
    const hadUserMsg = activeSession.messages.some((m) => m.sender === 'user');
    const now = getTimestamp();
    const userMessage: ChatMessage = {
      id: createId(),
      text: messageText,
      sender: 'user',
      createdAt: now,
    };
    const nextMessages = [...activeSession.messages, userMessage];

    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              title: hadUserMsg ? s.title : deriveTitle(messageText),
              messages: nextMessages,
              updatedAt: now,
              model: selectedModel,
            }
          : s
      )
    );
    setInput('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    await streamResponse(
      activeSession.id,
      nextMessages,
      selectedModel,
      wasFirstOverallPrompt && !visitorProfileRef.current
    );
  };

  const handleSend = async (customInput?: string) => {
    if (!activeSession) return;
    const messageText = (customInput ?? input).trim();
    if (!messageText || isStreaming) return;

    if (!visitorProfile && totalUserPrompts >= 1) {
      pendingPromptRef.current = messageText;
      setGateMode('gate');
      setGateOpen(true);
      return;
    }

    await executeSend(messageText);
  };

  const handleVisitorSuccess = (profile: VisitorProfile) => {
    setVisitorProfile(profile);
    visitorProfileRef.current = profile;
    try {
      sessionStorage.setItem(VISITOR_STORAGE_KEY, JSON.stringify(profile));
      localStorage.removeItem(VISITOR_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setGateOpen(false);

    const queued = pendingPromptRef.current;
    pendingPromptRef.current = null;
    if (queued && gateMode === 'gate') {
      void executeSend(queued);
    }
  };

  const handleLogout = () => {
    stopStreaming();
    pendingPromptRef.current = null;
    setVisitorProfile(null);
    visitorProfileRef.current = null;
    setGateOpen(false);
    try {
      sessionStorage.removeItem(VISITOR_STORAGE_KEY);
      localStorage.removeItem(VISITOR_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const handleRegenerate = async (botMsgId: string) => {
    if (!activeSession || isStreaming) return;
    if (!visitorProfile && totalUserPrompts >= 1) {
      setGateMode('gate');
      setGateOpen(true);
      return;
    }
    const idx = activeSession.messages.findIndex((m) => m.id === botMsgId);
    if (idx <= 0) return;

    const trimmed = activeSession.messages.slice(0, idx);
    if (!trimmed.some((m) => m.sender === 'user')) return;

    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id ? { ...s, messages: trimmed, updatedAt: Date.now() } : s
      )
    );
    await streamResponse(activeSession.id, trimmed, selectedModel);
  };

  const handleSaveEdit = async (msgId: string) => {
    if (!activeSession || isStreaming) return;
    const trimmedText = editDraft.trim();
    if (!trimmedText) return;
    if (!visitorProfile && totalUserPrompts >= 1) {
      pendingPromptRef.current = trimmedText;
      setEditingMsgId(null);
      setEditDraft('');
      setGateMode('gate');
      setGateOpen(true);
      return;
    }
    const idx = activeSession.messages.findIndex((m) => m.id === msgId);
    if (idx === -1) return;

    const now = getTimestamp();
    const updatedMsg: ChatMessage = {
      ...activeSession.messages[idx],
      text: trimmedText,
      createdAt: now,
    };
    const nextMessages = [...activeSession.messages.slice(0, idx), updatedMsg];

    setEditingMsgId(null);
    setEditDraft('');
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? { ...s, messages: nextMessages, updatedAt: now, model: selectedModel }
          : s
      )
    );
    await streamResponse(activeSession.id, nextMessages, selectedModel);
  };

  const handleNewChat = () => {
    stopStreaming();
    const fresh = createNewSession(selectedModel);
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setMobileSidebarOpen(false);
    setEditingMsgId(null);
    setInput('');
    textareaRef.current?.focus();
  };

  const handleSelectSession = (id: string) => {
    if (id === activeSessionId) {
      setMobileSidebarOpen(false);
      return;
    }
    stopStreaming();
    setActiveSessionId(id);
    setEditingMsgId(null);
    setMobileSidebarOpen(false);
    const target = sessions.find((s) => s.id === id);
    if (target?.model && MODELS.some((m) => m.id === target.model)) {
      setSelectedModel(target.model);
    }
  };

  const handleDeleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (id === activeSessionId) stopStreaming();

    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (remaining.length === 0) {
        const fresh = createNewSession(selectedModel);
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (id === activeSessionId) {
        const next = [...remaining].sort((a, b) => b.updatedAt - a.updatedAt)[0];
        setActiveSessionId(next.id);
      }
      return remaining;
    });
  };

  const handleCommitRename = (id: string) => {
    const clean = renameDraft.trim();
    if (clean) {
      setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, title: clean } : s)));
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const handleClearAll = () => {
    if (!confirm('Purge all saved archival sessions? This cannot be undone.')) return;
    stopStreaming();
    const fresh = createNewSession(selectedModel);
    setSessions([fresh]);
    setActiveSessionId(fresh.id);
    setMobileSidebarOpen(false);
  };

  const handleExportChat = () => {
    if (!activeSession) return;
    const md = [
      `# ${activeSession.title}`,
      `_Model: ${getModelMeta(activeSession.model).label} • Exported ${new Date().toLocaleString()}_`,
      '',
      ...activeSession.messages.map((m) =>
        `### ${m.sender === 'user' ? 'You' : 'The Curator'} (${formatTime(m.createdAt)})\n\n${m.text}\n`
      ),
    ].join('\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeSession.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'curator-chat'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMsgId(id);
    setTimeout(() => setCopiedMsgId((curr) => (curr === id ? null : curr)), 1800);
  };

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [sessions, searchQuery]);

  const groupedSessions = useMemo(() => groupSessions(filteredSessions), [filteredSessions]);
  const currentModelMeta = getModelMeta(selectedModel);

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-surface-container-low/95 backdrop-blur-xl border-r border-outline-variant/40">
      {/* Sidebar Top */}
      <div className="p-4 border-b border-outline-variant/30 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="relative w-8 h-8 rounded-full overflow-hidden border border-outline-variant/50 bg-surface">
              <Image
                src="/curator_bot_avatar.png"
                alt="The Curator"
                fill
                sizes="32px"
                className="object-cover scale-110"
              />
            </div>
            <div className="leading-tight">
              <p className="font-serif text-sm font-bold text-primary">Archives</p>
              <p className="text-[9px] font-label-caps uppercase tracking-widest text-on-surface-variant/70">
                {sessions.length} {sessions.length === 1 ? 'Session' : 'Sessions'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              setMobileSidebarOpen(false);
            }}
            title="Collapse sidebar"
            className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high hover:text-primary transition-colors"
          >
            <span className="material-symbols-outlined !text-lg">left_panel_close</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleNewChat}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-primary text-on-primary font-label-caps text-[10px] uppercase tracking-widest hover:opacity-90 active:scale-[0.98] transition-all shadow-sm"
        >
          <span className="material-symbols-outlined !text-base">add</span>
          New Chat
        </button>

        <div className="relative">
          <span className="material-symbols-outlined !text-base text-on-surface-variant/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats..."
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-surface/80 border border-outline-variant/40 text-xs text-primary placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary/40 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant/50 hover:text-primary"
              aria-label="Clear search"
            >
              <span className="material-symbols-outlined !text-sm">close</span>
            </button>
          )}
        </div>
      </div>

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-3 py-3 space-y-5">
        {groupedSessions.length === 0 ? (
          <p className="text-center text-xs text-on-surface-variant/50 italic py-8 px-4">
            No matching archival sessions.
          </p>
        ) : (
          groupedSessions.map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-2.5 pb-1 text-[9px] font-label-caps uppercase tracking-[0.2em] text-on-surface-variant/60">
                {group.label}
              </p>
              {group.items.map((session) => {
                const isActive = session.id === activeSession?.id;
                const isRenaming = renamingId === session.id;
                return (
                  <div
                    key={session.id}
                    onClick={() => !isRenaming && handleSelectSession(session.id)}
                    className={`group relative flex items-center gap-2.5 px-3 py-2.5 rounded-xl cursor-pointer transition-all ${
                      isActive
                        ? 'bg-surface border border-outline-variant/50 shadow-sm text-primary'
                        : 'text-on-surface-variant hover:bg-surface/60 hover:text-primary border border-transparent'
                    }`}
                  >
                    <span className="material-symbols-outlined !text-base opacity-60 flex-shrink-0">
                      {isActive ? 'chat_bubble' : 'chat_bubble_outline'}
                    </span>

                    <div className="flex-1 min-w-0">
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={() => handleCommitRename(session.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleCommitRename(session.id);
                            if (e.key === 'Escape') {
                              setRenamingId(null);
                              setRenameDraft('');
                            }
                          }}
                          className="w-full bg-surface-container-lowest border border-primary/30 rounded-md px-1.5 py-0.5 text-xs text-primary focus:outline-none"
                        />
                      ) : (
                        <>
                          <p className="text-xs font-medium truncate">{session.title}</p>
                          <p className="text-[10px] opacity-50 truncate">
                            {getModelMeta(session.model).label}
                          </p>
                        </>
                      )}
                    </div>

                    {!isRenaming && (
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                        <button
                          type="button"
                          title="Rename chat"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRenamingId(session.id);
                            setRenameDraft(session.title);
                          }}
                          className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-surface-container-high text-on-surface-variant hover:text-primary"
                        >
                          <span className="material-symbols-outlined !text-sm">edit</span>
                        </button>
                        <button
                          type="button"
                          title="Delete chat"
                          onClick={(e) => handleDeleteSession(session.id, e)}
                          className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-error/10 text-on-surface-variant hover:text-error"
                        >
                          <span className="material-symbols-outlined !text-sm">delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-outline-variant/30 space-y-1">
        {visitorProfile && (
          <div className="flex items-center gap-1.5 mb-1 px-2.5 py-2 rounded-xl bg-surface/80 border border-outline-variant/40">
            <button
              type="button"
              onClick={() => {
                setGateMode('edit');
                setGateOpen(true);
              }}
              title="Update profile details"
              className="flex-1 flex items-center gap-2.5 min-w-0 text-left hover:opacity-80 transition-opacity"
            >
              <div className="w-7 h-7 rounded-full bg-primary text-on-primary flex items-center justify-center text-[11px] font-bold flex-shrink-0">
                {visitorProfile.name.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-primary truncate">{visitorProfile.name}</p>
                <p className="text-[10px] text-on-surface-variant truncate">
                  {visitorProfile.role} • {visitorProfile.company}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-error/10 hover:text-error transition-colors flex-shrink-0"
            >
              <span className="material-symbols-outlined !text-base">logout</span>
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={handleClearAll}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-on-surface-variant hover:bg-error/10 hover:text-error transition-colors"
        >
          <span className="material-symbols-outlined !text-base">delete_sweep</span>
          Clear all chats
        </button>
        <Link
          href="/portfolio"
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-on-surface-variant hover:bg-surface hover:text-primary transition-colors"
        >
          <span className="material-symbols-outlined !text-base">arrow_back</span>
          Back to Portfolio
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full bg-surface text-on-surface selection:bg-primary/10 overflow-hidden font-body-md">
      <div className="grain-overlay opacity-[0.03] !fixed pointer-events-none" />

      {/* Desktop Collapsible Side Panel */}
      <aside
        className={`hidden md:block relative z-30 h-full transition-[width] duration-300 ease-out overflow-hidden flex-shrink-0 ${
          sidebarOpen ? 'w-72 lg:w-80' : 'w-0'
        }`}
      >
        <div className="w-72 lg:w-80 h-full">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Slide-Over Side Panel */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-80 max-w-[85vw] h-full shadow-2xl">{renderSidebarContent()}</div>
          <div
            className="flex-1 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
        </div>
      )}

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col relative h-full min-w-0 bg-surface-container-lowest overflow-hidden">
        {/* Background Visuals */}
        <div className="absolute inset-0 z-0 pointer-events-none">
          <div className="absolute inset-0 bg-[url('/ai_bot_bg_light.png')] bg-cover bg-center mix-blend-multiply opacity-[0.06]" />
          <div className="absolute inset-0 bg-gradient-to-b from-surface-container-lowest via-transparent to-surface-container-lowest" />
          <div className="absolute inset-0 bg-gradient-to-r from-surface-container-lowest via-transparent to-surface-container-lowest" />
        </div>

        {/* Header */}
        <header className="relative z-30 flex items-center justify-between gap-3 px-4 md:px-6 py-3.5 border-b border-outline-variant/40 bg-surface/80 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 768) {
                  setMobileSidebarOpen(true);
                } else {
                  setSidebarOpen((v) => !v);
                }
              }}
              title="Toggle chat history"
              className="w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors flex-shrink-0"
            >
              <span className="material-symbols-outlined !text-xl">
                {sidebarOpen ? 'menu' : 'left_panel_open'}
              </span>
            </button>

            <div className="hidden sm:flex items-center gap-3 min-w-0">
              <div className="relative w-9 h-9 rounded-full overflow-hidden border border-outline-variant/50 bg-surface-container flex-shrink-0">
                <Image
                  src="/curator_bot_avatar.png"
                  alt="The Curator"
                  fill
                  sizes="36px"
                  className="object-cover scale-110"
                />
              </div>
              <div className="min-w-0">
                <h1 className="font-serif text-base font-bold text-primary leading-tight truncate">
                  Black Jack (Curator)
                </h1>
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-[9px] font-label-caps text-on-surface-variant/70 tracking-widest uppercase">
                    {isStreaming ? 'Streaming Response' : 'Neural Core Online'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Center / Right Controls: Model Selector + Actions */}
          <div className="flex items-center gap-2 flex-shrink-0">
            <div ref={modelMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setModelMenuOpen((v) => !v)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-outline-variant/50 bg-surface/90 hover:border-primary/40 transition-all text-xs font-medium text-primary shadow-xs"
              >
                <span className="material-symbols-outlined !text-base text-secondary">
                  {currentModelMeta.icon}
                </span>
                <span className="max-w-[130px] sm:max-w-none truncate">
                  {currentModelMeta.label}
                </span>
                <span className="material-symbols-outlined !text-base opacity-50">
                  {modelMenuOpen ? 'expand_less' : 'expand_more'}
                </span>
              </button>

              {modelMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-outline-variant/50 bg-surface/95 backdrop-blur-xl shadow-2xl p-2 z-50">
                  <p className="px-3 py-1.5 text-[9px] font-label-caps uppercase tracking-[0.2em] text-on-surface-variant/60">
                    Select Gemini Model
                  </p>
                  {MODELS.map((m) => {
                    const selected = m.id === selectedModel;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setSelectedModel(m.id);
                          setModelMenuOpen(false);
                        }}
                        className={`w-full text-left flex items-start gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                          selected
                            ? 'bg-primary text-on-primary'
                            : 'hover:bg-surface-container text-primary'
                        }`}
                      >
                        <span className="material-symbols-outlined !text-lg mt-0.5 opacity-80">
                          {m.icon}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold truncate">{m.label}</span>
                            <span
                              className={`text-[8px] font-label-caps uppercase tracking-widest px-1.5 py-0.5 rounded-full ${
                                selected
                                  ? 'bg-white/15 text-white'
                                  : 'bg-secondary-container text-on-secondary-container'
                              }`}
                            >
                              {m.badge}
                            </span>
                          </div>
                          <p
                            className={`text-[10px] leading-snug mt-0.5 ${
                              selected ? 'text-white/75' : 'text-on-surface-variant'
                            }`}
                          >
                            {m.description}
                          </p>
                        </div>
                        {selected && (
                          <span className="material-symbols-outlined !text-base mt-0.5">
                            check
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleExportChat}
              title="Export chat as Markdown"
              className="w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors"
            >
              <span className="material-symbols-outlined !text-lg">download</span>
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              title="New chat"
              className="md:hidden w-9 h-9 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors"
            >
              <span className="material-symbols-outlined !text-xl">edit_square</span>
            </button>
          </div>
        </header>

        {/* Messages Scroll Area */}
        <section
          ref={scrollRef}
          onScroll={handleScroll}
          className="relative z-10 flex-1 overflow-y-auto custom-scrollbar"
        >
          <div className="max-w-3xl mx-auto px-4 md:px-6 py-8 space-y-6">
            {/* Empty / Fresh Conversation Prompt Grid */}
            {!hasUserMessages && activeSession && (
              <div className="pt-4 pb-2 text-center space-y-6">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full overflow-hidden border-2 border-outline-variant/40 shadow-lg bg-surface relative">
                  <Image
                    src="/curator_bot_avatar.png"
                    alt="The Curator"
                    fill
                    sizes="64px"
                    className="object-cover scale-110"
                  />
                </div>
                <div className="space-y-2">
                  <h2 className="font-serif text-2xl md:text-3xl font-bold text-primary">
                    What shall we investigate?
                  </h2>
                  <p className="text-sm text-on-surface-variant max-w-md mx-auto">
                    Explore Raamgopal&apos;s engineering archives, powered by{' '}
                    <span className="font-semibold text-primary">{currentModelMeta.label}</span>.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left max-w-2xl mx-auto">
                  {SUGGESTED_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => handleSend(item.prompt)}
                      className="group p-4 rounded-2xl border border-outline-variant/40 bg-surface/80 backdrop-blur-sm hover:border-primary/40 hover:bg-surface hover:shadow-md transition-all text-left"
                    >
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="material-symbols-outlined !text-base text-secondary group-hover:text-primary transition-colors">
                          {item.icon}
                        </span>
                        <span className="text-[10px] font-label-caps uppercase tracking-widest text-secondary group-hover:text-primary transition-colors">
                          {item.title}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface-variant leading-relaxed">
                        {item.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Conversation Messages */}
            {activeSession?.messages.map((msg) => {
              const isUser = msg.sender === 'user';
              const isEditing = editingMsgId === msg.id;

              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`flex gap-3 max-w-[92%] md:max-w-[85%] ${
                      isUser ? 'flex-row-reverse' : 'flex-row'
                    }`}
                  >
                    {!isUser && (
                      <div className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0 border border-outline-variant/50 bg-surface shadow-xs mt-1 relative">
                        <Image
                          src="/curator_bot_avatar.png"
                          alt="The Curator"
                          fill
                          sizes="32px"
                          className="object-cover scale-110"
                        />
                      </div>
                    )}

                    <div className={`flex flex-col gap-1.5 group min-w-0 ${isUser ? 'items-end' : 'items-start'}`}>
                      {isEditing ? (
                        <div className="w-full min-w-[260px] sm:min-w-[380px] p-3 rounded-2xl border border-primary/30 bg-surface shadow-sm space-y-2">
                          <textarea
                            autoFocus
                            rows={3}
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSaveEdit(msg.id);
                              }
                              if (e.key === 'Escape') {
                                setEditingMsgId(null);
                                setEditDraft('');
                              }
                            }}
                            className="w-full bg-transparent text-sm text-primary focus:outline-none resize-none"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(null);
                                setEditDraft('');
                              }}
                              className="px-3 py-1 rounded-full text-[10px] font-label-caps uppercase tracking-widest text-on-surface-variant hover:bg-surface-container"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(msg.id)}
                              className="px-3.5 py-1 rounded-full text-[10px] font-label-caps uppercase tracking-widest bg-primary text-on-primary"
                            >
                              Save &amp; Send
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`px-5 py-3.5 rounded-3xl text-sm shadow-[0_2px_10px_rgba(0,0,0,0.03)] backdrop-blur-sm ${
                            isUser
                              ? 'bg-primary text-on-primary rounded-tr-md shadow-primary/10'
                              : 'bg-surface/90 text-on-surface border border-outline-variant/40 rounded-tl-md'
                          }`}
                        >
                          {msg.text ? (
                            <MarkdownText text={msg.text} />
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant italic">
                              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                              Synthesizing…
                            </span>
                          )}
                        </div>
                      )}

                      {/* Action & Meta Row */}
                      {!isEditing && (
                        <div
                          className={`flex items-center gap-1.5 px-1 text-[10px] text-on-surface-variant/60 ${
                            isUser ? 'flex-row-reverse' : 'flex-row'
                          }`}
                        >
                          <span className="tabular-nums">{formatTime(msg.createdAt)}</span>
                          {!isUser && msg.model && (
                            <span className="px-1.5 py-0.5 rounded-full bg-surface-container text-[9px] font-label-caps tracking-wider">
                              {getModelMeta(msg.model).label}
                            </span>
                          )}

                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => copyMessage(msg.id, msg.text)}
                              title="Copy message"
                              className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-surface-container hover:text-primary transition-colors"
                            >
                              <span className="material-symbols-outlined !text-sm">
                                {copiedMsgId === msg.id ? 'check' : 'content_copy'}
                              </span>
                            </button>

                            {isUser && !isStreaming && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(msg.id);
                                  setEditDraft(msg.text);
                                }}
                                title="Edit and resend"
                                className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-surface-container hover:text-primary transition-colors"
                              >
                                <span className="material-symbols-outlined !text-sm">edit</span>
                              </button>
                            )}

                            {!isUser && !isStreaming && hasUserMessages && (
                              <button
                                type="button"
                                onClick={() => handleRegenerate(msg.id)}
                                title="Regenerate response"
                                className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-surface-container hover:text-primary transition-colors"
                              >
                                <span className="material-symbols-outlined !text-sm">refresh</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {isWaitingFirstToken && (
              <div className="flex justify-start">
                <div className="flex gap-3 max-w-[85%]">
                  <div className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0 border border-outline-variant/50 bg-surface shadow-xs opacity-70 relative">
                    <Image
                      src="/curator_bot_avatar.png"
                      alt="The Curator"
                      fill
                      sizes="32px"
                      className="object-cover scale-110"
                    />
                  </div>
                  <div className="bg-surface/90 px-5 py-3.5 rounded-3xl border border-outline-variant/30 rounded-tl-md backdrop-blur-sm">
                    <div className="flex gap-1.5 items-center h-5">
                      <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce [animation-delay:-0.3s]" />
                      <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce [animation-delay:-0.15s]" />
                      <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" />
                      <span className="ml-2 text-[10px] font-label-caps text-primary/50 tracking-widest uppercase">
                        Querying {currentModelMeta.label}…
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="h-4" />
          </div>

          {showScrollBottom && (
            <button
              type="button"
              onClick={scrollToBottom}
              title="Scroll to latest"
              className="fixed bottom-32 right-6 md:right-10 z-20 w-9 h-9 rounded-full bg-surface border border-outline-variant/50 shadow-lg flex items-center justify-center text-primary hover:bg-primary hover:text-on-primary transition-all"
            >
              <span className="material-symbols-outlined !text-lg">arrow_downward</span>
            </button>
          )}
        </section>

        {/* Composer Footer */}
        <footer className="relative z-20 px-4 md:px-6 pb-5 pt-2 bg-gradient-to-t from-surface-container-lowest via-surface-container-lowest/95 to-transparent">
          {isGateRequired && !isStreaming && (
            <div className="max-w-3xl mx-auto mb-3 px-4 py-2.5 rounded-2xl bg-secondary-container/60 border border-outline-variant/40 backdrop-blur-md flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined !text-base text-secondary flex-shrink-0">
                  badge
                </span>
                <p className="text-xs text-primary truncate">
                  Introduce yourself to unlock unlimited access to The Curator.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setGateMode('gate');
                  setGateOpen(true);
                }}
                className="flex-shrink-0 px-3.5 py-1.5 rounded-full bg-primary text-on-primary font-label-caps text-[9px] uppercase tracking-widest hover:opacity-90 transition-opacity"
              >
                Continue
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="max-w-3xl mx-auto relative group"
          >
            <div className="absolute -inset-0.5 bg-gradient-to-r from-primary/5 via-secondary/10 to-primary/5 rounded-[1.75rem] blur opacity-30 group-focus-within:opacity-100 transition duration-500" />
            <div className="relative flex items-end gap-2 bg-surface/95 backdrop-blur-2xl border border-outline-variant/50 focus-within:border-primary/40 rounded-[1.6rem] pl-5 pr-2.5 py-2.5 shadow-xl focus-within:ring-4 focus-within:ring-primary/5 transition-all">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={
                  isStreaming
                    ? 'The Curator is responding...'
                    : `Ask ${currentModelMeta.label} about projects, stack, or links...`
                }
                className="flex-1 max-h-[180px] bg-transparent py-2 text-sm md:text-base text-primary placeholder:text-on-surface-variant/45 focus:outline-none resize-none custom-scrollbar leading-relaxed"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={stopStreaming}
                  title="Stop generating"
                  className="bg-error text-on-error w-10 h-10 flex items-center justify-center rounded-2xl hover:opacity-90 active:scale-95 transition-all shadow-md flex-shrink-0"
                >
                  <span className="material-symbols-outlined !text-xl">stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  title="Send message"
                  className="bg-primary text-on-primary w-10 h-10 flex items-center justify-center rounded-2xl hover:scale-105 active:scale-95 transition-all shadow-md disabled:scale-100 disabled:opacity-25 flex-shrink-0"
                >
                  <span className="material-symbols-outlined !text-xl">arrow_upward</span>
                </button>
              )}
            </div>
          </form>

          <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2 mt-2.5 px-2 text-[9px] font-label-caps tracking-widest uppercase text-on-surface-variant/45">
            <span>Enter to send • Shift + Enter for newline</span>
            <span>Chats saved locally • {currentModelMeta.label}</span>
          </div>
        </footer>
      </main>

      <VisitorGateModal
        open={gateOpen}
        mode={gateMode}
        initialProfile={visitorProfile}
        firstPrompt={firstUserPrompt}
        chatHistory={activeSession?.messages}
        model={selectedModel}
        onClose={() => setGateOpen(false)}
        onSuccess={handleVisitorSuccess}
      />
    </div>
  );
}
