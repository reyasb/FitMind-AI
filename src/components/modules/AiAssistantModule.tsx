import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Bot,
  Brain,
  Check,
  Cloud,
  Copy,
  Database,
  Dumbbell,
  Flame,
  HardDrive,
  History,
  Info,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { useFitMind } from '../../context/FitMindContext';
import { getLocalDateIso } from '../../lib/dateUtils';
import {
  PersonalFitnessContextSnapshot,
  sendFitnessAssistantMessage,
} from '../../services/firebaseAiService';
import {
  AssistantConversation,
  AssistantMessage,
  AssistantUserDataSummary,
} from '../../types/fitness';
import { ModuleHeader, SurfaceCard } from '../ui/Primitives';
import { SafeMarkdown } from '../ui/SafeMarkdown';

interface PromptCardItem {
  category: 'Workouts' | 'Nutrition' | 'Habits' | 'Mental Wellness';
  title: string;
  prompt: string;
}

const STARTER_PROMPTS: PromptCardItem[] = [
  {
    category: 'Workouts',
    title: 'Personalized weekly plan',
    prompt:
      'Create a structured weekly workout plan tailored to my profile, goal, experience level, and equipment—including sets, reps, rest periods, and recovery tips.',
  },
  {
    category: 'Nutrition',
    title: 'Finish today’s calories & protein',
    prompt:
      'Look at my profile, dietary preference, allergies, and today’s nutrition log—how should I finish my remaining calories and protein today?',
  },
  {
    category: 'Habits',
    title: 'Motivation & consistency reset',
    prompt:
      'Help me build a realistic daily fitness and hydration habit routine that keeps me consistent even on busy days.',
  },
  {
    category: 'Mental Wellness',
    title: 'Stress relief & recovery',
    prompt:
      'Give me a practical 10-minute stress-management, breathing, and light mobility routine to unwind and improve sleep quality.',
  },
];

const SIDEBAR_PROMPTS = [
  'Suggest the best workout for my experience level and equipment',
  'How can I build muscle while staying lean?',
  'Give me high-protein meal ideas matching my diet & allergies',
  'I missed yesterday’s workout—what should I do today?',
  'How do I manage high stress and avoid training burnout?',
  'What did I eat today and what macros are left?',
];

export const AiAssistantModule: React.FC = () => {
  const {
    profile,
    targets,
    foodLogs,
    dailyNutritionTotals,
    workoutHistory,
    measurements,
    waterTotalMl,
    waterGoalMl,
    stepsToday,
    stepGoal,
    sleepEntries,
    habits,
    weekPlan,
    emailVerified,
    conversations,
    conversationsRulePending,
    setConversations,
    saveConversationToCloud,
    deleteConversation,
    navigate,
    pushToast,
  } = useFitMind();

  const [activeConvId, setActiveConvId] = useState<string>(conversations[0]?.id ?? '');
  const [inputValue, setInputValue] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [engineNotice, setEngineNotice] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<{ message: string; retryQuestion?: string } | null>(
    null
  );

  const inFlightRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeConv =
    conversations.find((c) => c.id === activeConvId) ?? conversations[0];

  // Keep activeConvId synchronized if conversations hydrate from Firestore or get deleted
  useEffect(() => {
    if (!conversations.length) return;
    if (!conversations.some((c) => c.id === activeConvId)) {
      setActiveConvId(conversations[0].id);
    }
  }, [conversations, activeConvId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeConv?.messages.length, isSending, streamingText]);

  // Auto-resize multiline composer up to 140px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [inputValue]);

  const todayFoodLogs = useMemo(() => {
    const todayIso = getLocalDateIso();
    return foodLogs.filter((item) => item.date === todayIso);
  }, [foodLogs]);

  const personalContextSnapshot = useMemo<PersonalFitnessContextSnapshot>(
    () => ({
      profile,
      targets,
      todayFoodLogs,
      dailyNutritionTotals,
      workoutHistory,
      measurements,
      waterTotalMl,
      waterGoalMl,
      stepsToday,
      stepGoal,
      sleepEntries,
      habits,
      weekPlan,
    }),
    [
      profile,
      targets,
      todayFoodLogs,
      dailyNutritionTotals,
      workoutHistory,
      measurements,
      waterTotalMl,
      waterGoalMl,
      stepsToday,
      stepGoal,
      sleepEntries,
      habits,
      weekPlan,
    ]
  );

  const hasUserMessages = Boolean(
    activeConv?.messages.some((m) => m.sender === 'user')
  );

  const sendPrompt = async (text: string, options?: { isRetry?: boolean }) => {
    const trimmed = text.trim();
    if (!trimmed || !activeConv || inFlightRef.current || isSending) return;

    inFlightRef.current = true;
    setIsSending(true);
    setStreamingText('');
    setErrorBanner(null);
    setMobileHistoryOpen(false);

    const nowDate = new Date();
    const nowTime = nowDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const nowIso = nowDate.toISOString();
    const targetConvId = activeConv.id;

    const priorMessages = activeConv.messages.filter(
      (m) =>
        !m.id.startsWith('msg-welcome') &&
        !m.id.startsWith('welcome-') &&
        !m.id.startsWith('cleared-')
    );

    const historyForModel = options?.isRetry ? priorMessages.slice(0, -1) : priorMessages;

    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      content: trimmed,
      timestamp: nowTime,
      createdAtIso: nowIso,
    };

    const nextMessagesWithUser = options?.isRetry
      ? activeConv.messages
      : [...activeConv.messages, userMsg];

    const updatedTitle =
      priorMessages.length === 0 ? trimmed.slice(0, 48) : activeConv.title;

    if (!options?.isRetry) {
      setInputValue('');
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                title: updatedTitle,
                updatedAt: `Today · ${nowTime}`,
                updatedAtIso: nowIso,
                messageCount: nextMessagesWithUser.length,
                messages: nextMessagesWithUser,
              }
            : c
        )
      );
    }

    try {
      const reply = await sendFitnessAssistantMessage({
        question: trimmed,
        conversationId: targetConvId,
        priorMessages: historyForModel,
        context: personalContextSnapshot,
        onStreamChunk: (partial) => {
          setStreamingText(partial);
        },
      });

      if (reply.engineNotice) {
        setEngineNotice(reply.engineNotice);
      } else {
        setEngineNotice(null);
      }

      const replyDate = new Date();
      const replyTime = replyDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const replyIso = replyDate.toISOString();

      const botMsg: AssistantMessage = {
        id: `a-${Date.now()}`,
        sender: 'assistant',
        timestamp: replyTime,
        createdAtIso: replyIso,
        content: reply.answer,
        highlights: reply.highlights,
        sources: reply.sources,
        noRelevantKnowledge: reply.noRelevantKnowledge,
        userDataUsed: reply.userDataUsed,
      };

      const finalConversation: AssistantConversation = {
        ...activeConv,
        id: targetConvId,
        title: updatedTitle,
        updatedAt: `Today · ${replyTime}`,
        updatedAtIso: replyIso,
        createdAt: activeConv.createdAt ?? nowIso,
        messageCount: nextMessagesWithUser.length + 1,
        messages: [...nextMessagesWithUser, botMsg],
      };

      setConversations((prev) =>
        prev.map((c) => (c.id === targetConvId ? finalConversation : c))
      );

      // Persist conversation securely in users/{uid}/assistantConversations/{conversationId}
      void saveConversationToCloud(finalConversation);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Unable to reach FitMind AI right now. Please try again.';
      setErrorBanner({ message, retryQuestion: trimmed });
      pushToast(message, 'error');
    } finally {
      inFlightRef.current = false;
      setStreamingText('');
      setIsSending(false);
    }
  };

  const handleNewConversation = () => {
    if (isSending) return;
    const nowDate = new Date();
    const now = nowDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const nowIso = nowDate.toISOString();
    const created: AssistantConversation = {
      id: `conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: 'New Fitness Chat',
      updatedAt: `Today · ${now}`,
      updatedAtIso: nowIso,
      createdAt: nowIso,
      messageCount: 1,
      messages: [
        {
          id: `welcome-${Date.now()}`,
          sender: 'assistant',
          timestamp: now,
          createdAtIso: nowIso,
          content: `Hi ${profile.firstName}! I’m your personalized FitMind AI coach. I’ve loaded your ${profile.primaryGoal} goal, ${profile.experienceLevel.toLowerCase()} level, equipment, and dietary preferences from your private profile. Ask me about workouts, meal ideas, habits, or stress & recovery.`,
        },
      ],
    };
    setConversations((prev) => [created, ...prev]);
    setActiveConvId(created.id);
    setErrorBanner(null);
    setMobileHistoryOpen(false);
    pushToast('Started a new chat thread.', 'info');
  };

  const handleClearCurrent = () => {
    if (!activeConv || isSending) return;
    const nowDate = new Date();
    const now = nowDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const nowIso = nowDate.toISOString();
    const clearedConv: AssistantConversation = {
      ...activeConv,
      updatedAt: `Today · ${now}`,
      updatedAtIso: nowIso,
      messageCount: 1,
      messages: [
        {
          id: `cleared-${Date.now()}`,
          sender: 'assistant',
          timestamp: now,
          createdAtIso: nowIso,
          content:
            'Chat cleared. Ask your next fitness, nutrition, habit, or mental wellness question whenever you’re ready.',
        },
      ],
    };
    setConversations((prev) =>
      prev.map((c) => (c.id === activeConv.id ? clearedConv : c))
    );
    setErrorBanner(null);
    void saveConversationToCloud(clearedConv);
    pushToast('Chat cleared.', 'info');
  };

  const handleCopy = (msg: AssistantMessage) => {
    const sourceLines = (msg.sources ?? []).map(
      (s) =>
        `- ${s.title}${s.organization ? ` (${s.organization})` : ''}${s.reference ? `: ${s.reference}` : ''}`
    );
    const fullText = [
      msg.content,
      ...(msg.highlights ?? []).map((h) => `• ${h}`),
      ...(sourceLines.length ? ['\nSources:', ...sourceLines] : []),
    ].join('\n');
    navigator.clipboard?.writeText(fullText);
    setCopiedId(msg.id);
    pushToast('Response copied to clipboard.');
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const renderCategoryIcon = (category: PromptCardItem['category']) => {
    if (category === 'Workouts') return <Dumbbell className="h-3.5 w-3.5 text-[#B6F23A]" />;
    if (category === 'Nutrition') return <Utensils className="h-3.5 w-3.5 text-[#B6F23A]" />;
    if (category === 'Habits') return <Flame className="h-3.5 w-3.5 text-[#B6F23A]" />;
    return <Brain className="h-3.5 w-3.5 text-[#B6F23A]" />;
  };

  const renderPersonalContextBadges = (summary?: AssistantUserDataSummary) => {
    if (!summary) return null;
    const badges: string[] = [];
    if (summary.profileUsed) badges.push('Firestore Profile');
    if (summary.todayNutritionSummary && summary.todayNutritionSummary.itemCount > 0) {
      badges.push(
        `Today's Meals (${summary.todayNutritionSummary.itemCount} · ${summary.todayNutritionSummary.calories} kcal)`
      );
    } else if (summary.nutritionLogsCount > 0) {
      badges.push(`Nutrition Logs (${summary.nutritionLogsCount})`);
    }
    if (summary.workoutsCount > 0) badges.push(`Workouts (${summary.workoutsCount})`);
    if (summary.measurementsCount > 0) badges.push('Measurements');
    if (summary.healthLogIncluded) badges.push('Health & Sleep');

    if (badges.length === 0) return null;

    return (
      <div className="pt-2 border-t border-[rgba(182,242,58,0.1)] space-y-1.5">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#A0A89D]">
          <Database className="h-3 w-3 text-[#B6F23A]" />
          Personalized From Your Account
        </p>
        <div className="flex flex-wrap gap-1.5">
          {badges.map((label) => (
            <span
              key={label}
              className="rounded-md bg-[#171E18] border border-[rgba(182,242,58,0.16)] px-2 py-0.5 text-[10px] font-medium text-[#D8E2D6]"
            >
              {label}
            </span>
          ))}
        </div>
      </div>
    );
  };

  const renderSidebarContent = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-xs font-bold text-[#F5F7F2]">Chat History</h2>
        <span className="font-mono text-[11px] text-[#6F796F]">{conversations.length}</span>
      </div>

      <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
        {conversations.map((conv) => {
          const active = conv.id === activeConv?.id;
          return (
            <div
              key={conv.id}
              className={`group flex items-center gap-1 rounded-xl border transition-colors ${
                active
                  ? 'bg-[#171E18] border-[#B6F23A]/35 text-[#F5F7F2]'
                  : 'bg-[#0C100D] border-transparent text-[#A0A89D] hover:text-[#F5F7F2]'
              }`}
            >
              <button
                type="button"
                disabled={isSending}
                onClick={() => {
                  setActiveConvId(conv.id);
                  setErrorBanner(null);
                  setMobileHistoryOpen(false);
                }}
                className="flex-1 min-w-0 text-left px-3 py-2.5 disabled:opacity-60"
              >
                <p className="text-xs font-semibold truncate">{conv.title}</p>
                <p className="text-[11px] text-[#6F796F] mt-0.5">{conv.updatedAt}</p>
              </button>
              {conversations.length > 1 && (
                <button
                  type="button"
                  disabled={isSending}
                  aria-label={`Delete ${conv.title}`}
                  onClick={() => void deleteConversation(conv.id)}
                  className="mr-2 rounded-lg p-1.5 text-[#6F796F] opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-[#121713] hover:text-rose-400 transition-all disabled:opacity-30"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Personalized Profile Snapshot */}
      <div className="pt-3 border-t border-[rgba(182,242,58,0.1)] space-y-2">
        <p className="text-xs font-bold text-[#F5F7F2] px-1">Active Profile Context</p>
        <div className="rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.1)] p-3 space-y-1.5 text-[11px] text-[#A0A89D]">
          <div className="flex justify-between gap-2">
            <span>Goal</span>
            <span className="font-semibold text-[#F5F7F2] text-right">{profile.primaryGoal}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Level</span>
            <span className="font-semibold text-[#B6F23A]">{profile.experienceLevel}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Diet</span>
            <span className="font-semibold text-[#F5F7F2]">{profile.dietaryPreference}</span>
          </div>
          {profile.allergies.length > 0 && (
            <div className="flex justify-between gap-2">
              <span>Allergies</span>
              <span className="font-semibold text-amber-300 text-right truncate">
                {profile.allergies.join(', ')}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Quick Prompts */}
      <div className="pt-3 border-t border-[rgba(182,242,58,0.1)] space-y-2">
        <p className="text-xs font-bold text-[#F5F7F2] px-1">Quick Prompts</p>
        <div className="space-y-1.5">
          {SIDEBAR_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={isSending}
              onClick={() => void sendPrompt(q)}
              className="w-full text-left rounded-xl border border-[rgba(182,242,58,0.1)] bg-[#0C100D] px-3 py-2 text-xs text-[#A0A89D] hover:text-[#F5F7F2] hover:border-[#B6F23A]/35 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {q}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <ModuleHeader
        meta={`Module 05 · Personalized Coach for ${profile.firstName} (${profile.primaryGoal} · ${profile.experienceLevel})`}
        title="FitMind AI Assistant"
        subtitle="Your personal fitness, nutrition, habit, and mental wellness coach—powered by Firebase AI Logic and tailored to your private Firestore profile."
        action={
          <>
            <button
              type="button"
              onClick={() => navigate('/workout-planner')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(182,242,58,0.2)] bg-[#171E18] px-3.5 py-2 text-xs font-semibold text-[#F5F7F2] hover:border-[#B6F23A]/45 whitespace-nowrap"
            >
              <Dumbbell className="h-3.5 w-3.5 text-[#B6F23A]" />
              Workout Generator
            </button>
            <button
              type="button"
              onClick={handleNewConversation}
              disabled={isSending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-3.5 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] disabled:opacity-50 whitespace-nowrap"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              New Chat
            </button>
            <button
              type="button"
              onClick={handleClearCurrent}
              disabled={isSending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-3.5 py-2 text-xs font-semibold text-[#A0A89D] hover:text-[#F5F7F2] disabled:opacity-50 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Chat
            </button>
          </>
        }
      />

      {conversationsRulePending && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <Info className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
          <p>
            Cloud sync for conversation threads is waiting for the{' '}
            <span className="font-mono text-amber-100">assistantConversations</span> Firestore rule.
            Your threads are safely kept on this device in the meantime.
          </p>
        </div>
      )}

      {engineNotice && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-[rgba(182,242,58,0.2)] bg-[#121713] px-4 py-2.5 text-xs text-[#A0A89D]">
          <div className="flex items-start gap-2">
            <Info className="h-4 w-4 shrink-0 text-[#B6F23A] mt-0.5" />
            <p>{engineNotice}</p>
          </div>
          <button
            type="button"
            onClick={() => setEngineNotice(null)}
            aria-label="Dismiss notice"
            className="text-[#6F796F] hover:text-[#F5F7F2]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Desktop Sidebar */}
        <SurfaceCard className="hidden xl:block p-4 xl:col-span-3 h-fit">
          {renderSidebarContent()}
        </SurfaceCard>

        {/* Mobile History Drawer */}
        {mobileHistoryOpen && (
          <SurfaceCard className="xl:hidden p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[rgba(182,242,58,0.1)] pb-2.5">
              <span className="text-xs font-bold text-[#F5F7F2]">Conversations &amp; Prompts</span>
              <button
                type="button"
                onClick={() => setMobileHistoryOpen(false)}
                className="rounded-lg p-1 text-[#A0A89D] hover:text-[#F5F7F2]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderSidebarContent()}
          </SurfaceCard>
        )}

        {/* Main ChatGPT-Style Chat Workspace */}
        <SurfaceCard className="xl:col-span-9 flex flex-col min-h-[580px] max-h-[760px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[rgba(182,242,58,0.1)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#171E18] border border-[#B6F23A]/25 text-[#B6F23A]">
                <Bot className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#F5F7F2] truncate">
                  {activeConv?.title || 'FitMind AI Coach'}
                </p>
                <p className="text-xs text-[#A0A89D] truncate">
                  Workouts · Nutrition · Weight Goals · Habits · Mental Wellness
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileHistoryOpen((p) => !p)}
                className="xl:hidden inline-flex items-center gap-1.5 rounded-lg border border-[rgba(182,242,58,0.2)] bg-[#171E18] px-2.5 py-1 text-[11px] font-semibold text-[#F5F7F2]"
              >
                <History className="h-3 w-3 text-[#B6F23A]" />
                History ({conversations.length})
              </button>

              {conversationsRulePending || !emailVerified ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/10 border border-amber-400/30 px-2.5 py-1 text-[11px] font-medium text-amber-200">
                  <HardDrive className="h-3 w-3 text-amber-400" />
                  Local Device Only
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#171E18] border border-[rgba(182,242,58,0.22)] px-2.5 py-1 text-[11px] font-medium text-[#8FBF31]">
                  <Cloud className="h-3 w-3" />
                  Firestore Synced
                </span>
              )}

              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#171E18] border border-[rgba(182,242,58,0.2)] px-2.5 py-1 text-[11px] font-medium text-[#B6F23A]">
                <Sparkles className="h-3 w-3" />
                Firebase AI Logic
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 space-y-5">
            {activeConv?.messages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#171E18] border border-[rgba(182,242,58,0.2)] text-[#B6F23A] mt-0.5">
                      <Bot className="h-4 w-4" />
                    </span>
                  )}

                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed space-y-3 ${
                      isUser
                        ? 'bg-[#B6F23A] text-[#080A08] font-medium'
                        : 'bg-[#0C100D] border border-[rgba(182,242,58,0.12)] text-[#F5F7F2]'
                    }`}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-line">{msg.content}</p>
                    ) : (
                      <SafeMarkdown content={msg.content} />
                    )}

                    {msg.highlights && msg.highlights.length > 0 && (
                      <ul className="space-y-1.5 pt-2.5 border-t border-[rgba(182,242,58,0.1)] text-xs">
                        {msg.highlights.map((h, idx) => (
                          <li key={`${msg.id}-hl-${idx}`} className="flex items-start gap-2">
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#B6F23A] mt-0.5" />
                            <span className="text-[#F5F7F2]/90">{h}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {!isUser && renderPersonalContextBadges(msg.userDataUsed)}

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="pt-2.5 border-t border-[rgba(182,242,58,0.1)] space-y-2">
                        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#8FBF31]">
                          <BookOpen className="h-3.5 w-3.5" />
                          Knowledge Sources ({msg.sources.length})
                        </p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {msg.sources.map((src) => (
                            <div
                              key={src.id}
                              className="rounded-xl bg-[#121713] border border-[rgba(182,242,58,0.12)] p-2.5 text-[11px] space-y-1"
                            >
                              <p className="font-semibold text-[#F5F7F2] leading-snug">
                                {src.title}
                              </p>
                              <p className="text-[#8FBF31]">
                                {src.organization || src.category}
                                {src.publicationYear ? ` · ${src.publicationYear}` : ''}
                              </p>
                              <p className="text-[#A0A89D] leading-snug">{src.excerpt}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <span
                        className={`text-[11px] font-mono ${
                          isUser ? 'text-[#080A08]/70' : 'text-[#6F796F]'
                        }`}
                      >
                        {msg.timestamp}
                      </span>
                      {!isUser && (
                        <button
                          type="button"
                          onClick={() => handleCopy(msg)}
                          className="inline-flex items-center gap-1 text-[11px] text-[#A0A89D] hover:text-[#B6F23A] transition-colors"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="h-3 w-3 text-[#B6F23A]" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {isUser && (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#171E18] text-[#F5F7F2] mt-0.5">
                      <User className="h-4 w-4" />
                    </span>
                  )}
                </div>
              );
            })}

            {/* ChatGPT-Style Starter Grid for New Threads */}
            {!hasUserMessages && !isSending && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => void sendPrompt(item.prompt)}
                    className="text-left rounded-2xl border border-[rgba(182,242,58,0.14)] bg-[#0C100D] p-4 hover:border-[#B6F23A]/45 hover:bg-[#171E18]/60 transition-all space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      {renderCategoryIcon(item.category)}
                      <span className="text-[11px] font-semibold text-[#B6F23A]">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#F5F7F2]">{item.title}</p>
                    <p className="text-[11px] text-[#A0A89D] line-clamp-2 leading-relaxed">
                      {item.prompt}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {/* Live Streaming Bubble or Animated Typing Indicator */}
            {isSending && (
              <div className="flex gap-3 justify-start">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#171E18] border border-[rgba(182,242,58,0.25)] text-[#B6F23A] mt-0.5">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </span>
                <div className="max-w-[88%] rounded-2xl px-4 py-3.5 bg-[#0C100D] border border-[rgba(182,242,58,0.18)] text-sm text-[#F5F7F2] space-y-2">
                  {streamingText ? (
                    <SafeMarkdown content={streamingText} />
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1" aria-label="FitMind AI is typing">
                        <span className="h-2 w-2 rounded-full bg-[#B6F23A] animate-bounce [animation-delay:-0.25s]" />
                        <span className="h-2 w-2 rounded-full bg-[#B6F23A] animate-bounce [animation-delay:-0.12s]" />
                        <span className="h-2 w-2 rounded-full bg-[#B6F23A] animate-bounce" />
                      </div>
                      <p className="text-xs text-[#A0A89D]">
                        Personalizing advice for {profile.firstName}...
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {errorBanner && (
              <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                  <p className="leading-relaxed">{errorBanner.message}</p>
                </div>
                {errorBanner.retryQuestion && (
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={() =>
                      void sendPrompt(errorBanner.retryQuestion!, { isRetry: true })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/25 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                )}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* ChatGPT-Style Multiline Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(inputValue);
            }}
            className="p-4 border-t border-[rgba(182,242,58,0.1)] bg-[#0C100D]"
          >
            <div className="flex items-end gap-2.5 rounded-2xl border border-[rgba(182,242,58,0.18)] bg-[#121713] px-3.5 py-2.5 focus-within:border-[#B6F23A]/55 transition-colors">
              <textarea
                ref={textareaRef}
                rows={1}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendPrompt(inputValue);
                  }
                }}
                disabled={isSending}
                maxLength={1200}
                placeholder="Ask FitMind AI about workouts, meal plans, fat loss, muscle gain, habits, or stress relief..."
                className="flex-1 resize-none bg-transparent text-sm text-[#F5F7F2] placeholder:text-[#6F796F] focus:outline-none disabled:opacity-60 leading-relaxed max-h-36"
              />
              <button
                type="submit"
                disabled={isSending || inputValue.trim().length < 2}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23A] px-4 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
              >
                {isSending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span className="hidden sm:inline">Thinking</span>
                  </>
                ) : (
                  <>
                    <span className="hidden sm:inline">Send</span>
                    <Send className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
            <p className="mt-2 px-1 text-[11px] text-[#6F796F] flex items-center justify-between gap-2">
              <span>Press Enter to send · Shift+Enter for a new line</span>
              <span className="font-mono tabular-nums">{inputValue.length}/1200</span>
            </p>
          </form>
        </SurfaceCard>
      </div>

      {/* Medical & Wellness Safety Notice */}
      <div className="flex items-start gap-3 rounded-xl bg-[#0C100D] border border-[rgba(182,242,58,0.14)] px-4 py-3 text-xs text-[#A0A89D]">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">
          <span className="font-semibold text-[#F5F7F2]">Medical &amp; Safety Notice:</span> FitMind
          AI provides general fitness, nutrition, and wellness guidance personalized to your profile
          and does not diagnose medical conditions or prescribe medication. Consult a qualified
          physician, registered dietitian, or licensed mental health professional for medical
          advice, injuries, or persistent distress.
        </p>
      </div>
    </div>
  );
};
