import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  CalendarCheck,
  ChevronDown,
  Dumbbell,
  HeartPulse,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Salad,
  Scale,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useFitMind } from '../../context/FitMindContext';
import { ModuleId } from '../../types/fitness';
import { BrandLogo } from '../ui/BrandLogo';
import { Modal, SmartImage, ToastViewport } from '../ui/Primitives';

interface AppShellProps {
  activeModule: ModuleId;
  isOnboardingView?: boolean;
  children: React.ReactNode;
}

export const NAV_ITEMS: Array<{
  id: ModuleId;
  label: string;
  section: string;
  icon: React.ReactNode;
}> = [
  { id: 'dashboard', label: 'Dashboard', section: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'workout-planner', label: 'Workout Planner', section: 'Training', icon: <Dumbbell className="h-4 w-4" /> },
  { id: 'nutrition-planner', label: 'Nutrition Planner', section: 'Fuel', icon: <Salad className="h-4 w-4" /> },
  { id: 'ai-assistant', label: 'AI Assistant', section: 'Coaching', icon: <Bot className="h-4 w-4" /> },
  { id: 'body-transformation', label: 'Body Transformation', section: 'Progress', icon: <Scale className="h-4 w-4" /> },
  { id: 'workout-tracker', label: 'Workout Tracker', section: 'Live Session', icon: <Activity className="h-4 w-4" /> },
  { id: 'health-habits', label: 'Health & Habits', section: 'Recovery', icon: <HeartPulse className="h-4 w-4" /> },
  { id: 'ai-analytics', label: 'AI Analytics', section: 'Performance', icon: <BarChart3 className="h-4 w-4" /> },
  { id: 'profile', label: 'My Profile', section: 'Account', icon: <User className="h-4 w-4" /> },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeModule,
  isOnboardingView = false,
  children,
}) => {
  const {
    profile,
    onboardingCompleted,
    isModuleUnlocked,
    lockedModalOpen,
    lockedModuleName,
    closeLockedModal,
    navigate,
    navigateToModule,
    notifications,
    markAllNotificationsRead,
    markNotificationRead,
    signOutUser,
    toasts,
    dismissToast,
  } = useFitMind();

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const activeNav = isOnboardingView
    ? { id: 'profile' as ModuleId, label: 'Fitness Onboarding', section: 'Setup' }
    : NAV_ITEMS.find((i) => i.id === activeModule) ?? NAV_ITEMS[0];
  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleSelectModule = (id: ModuleId) => {
    navigateToModule(id);
    setMobileDrawerOpen(false);
  };

  const renderSidebar = (collapsed: boolean) => (
    <div className="flex h-full flex-col justify-between bg-[#0C100D] border-r border-[rgba(182,242,58,0.12)]">
      <div>
        <div
          className={`flex items-center ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          } h-16 border-b border-[rgba(182,242,58,0.1)]`}
        >
          <BrandLogo
            size="sm"
            compact={collapsed}
            onClick={() => handleSelectModule('dashboard')}
          />

          {!collapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6F796F] hover:text-[#F5F7F2] hover:bg-[#171E18] transition-colors"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#A0A89D] hover:text-[#F5F7F2] hover:bg-[#171E18]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {collapsed && (
          <div className="hidden lg:flex justify-center pt-3">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6F796F] hover:text-[#F5F7F2] hover:bg-[#171E18] transition-colors"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        <nav aria-label="Application modules" className="p-2.5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const isActive = !isOnboardingView && item.id === activeModule;
            const unlocked = isModuleUnlocked(item.id);
            return (
              <button
                key={item.id}
                type="button"
                title={
                  collapsed
                    ? unlocked
                      ? item.label
                      : `${item.label} (Complete onboarding to unlock)`
                    : undefined
                }
                onClick={() => handleSelectModule(item.id)}
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-3'
                } py-2.5 rounded-xl text-[13px] font-medium transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B6F23A] ${
                  isActive
                    ? 'bg-[#171E18] text-[#B6F23A] border border-[#B6F23A]/28'
                    : unlocked
                    ? 'text-[#A0A89D] hover:text-[#F5F7F2] hover:bg-[#121713] border border-transparent'
                    : 'text-[#6F796F] hover:text-[#A0A89D] hover:bg-[#121713]/60 border border-transparent opacity-75'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className={isActive ? 'text-[#B6F23A]' : 'text-[#6F796F]'}>
                    {item.icon}
                  </span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && !unlocked && (
                  <Lock className="h-3.5 w-3.5 text-[#6F796F] shrink-0" aria-label="Locked" />
                )}
              </button>
            );
          })}
        </nav>

        {!collapsed && !onboardingCompleted && (
          <div className="mx-3 mt-2 rounded-xl bg-[#171E18] border border-[#B6F23A]/25 p-3 space-y-2">
            <p className="text-[11px] font-semibold text-[#B6F23A]">Profile Setup Required</p>
            <p className="text-[11px] text-[#A0A89D] leading-snug">
              Complete onboarding to unlock all 9 personalized modules.
            </p>
            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                navigate('/onboarding');
              }}
              className="w-full rounded-lg bg-[#B6F23A] py-1.5 text-[11px] font-semibold text-[#080A08] hover:bg-[#c5f85a]"
            >
              Complete Setup
            </button>
          </div>
        )}
      </div>

      {/* Sidebar Footer */}
      <div className="p-3 border-t border-[rgba(182,242,58,0.1)] space-y-2">
        {!collapsed && (
          <button
            type="button"
            onClick={() => handleSelectModule('profile')}
            className="w-full flex items-center gap-2.5 rounded-xl bg-[#121713] border border-[rgba(182,242,58,0.12)] p-2.5 text-left hover:bg-[#171E18] transition-colors"
          >
            <SmartImage
              src={profile.avatarUrl}
              alt={profile.fullName}
              fallbackTitle={profile.firstName}
              className="h-8 w-8 rounded-lg object-cover shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F5F7F2] truncate">{profile.fullName}</p>
              <p className="text-[11px] text-[#6F796F] truncate">
                {onboardingCompleted ? profile.primaryGoal : 'Setup in progress'}
              </p>
            </div>
          </button>
        )}

        <button
          type="button"
          onClick={() => navigate('/')}
          title={collapsed ? 'Back to Landing Page' : undefined}
          className={`w-full flex items-center justify-center ${
            collapsed ? 'px-2' : 'gap-2 px-3'
          } py-2 rounded-xl border border-[rgba(182,242,58,0.12)] text-xs font-medium text-[#A0A89D] hover:text-[#F5F7F2] hover:bg-[#121713] transition-colors whitespace-nowrap`}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          {!collapsed && <span>Back to Home</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#080A08] text-[#F5F7F2] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-[252px]'
        }`}
      >
        {renderSidebar(sidebarCollapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-68 max-w-[82vw] h-full">
            {renderSidebar(false)}
          </aside>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 border-b border-[rgba(182,242,58,0.12)] bg-[#080A08]/92 backdrop-blur-md">
          <div className="h-full flex items-center justify-between gap-4 px-4 sm:px-7">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#121713] text-[#F5F7F2] shrink-0"
              >
                <Menu className="h-5 w-5" />
              </button>

              <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
                <button
                  type="button"
                  onClick={() => handleSelectModule('dashboard')}
                  className="text-[#6F796F] hover:text-[#F5F7F2] hidden sm:inline whitespace-nowrap transition-colors"
                >
                  FitMind AI
                </button>
                <span className="text-[#6F796F]/50 hidden sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="text-[#A0A89D] hidden md:inline whitespace-nowrap">
                  {activeNav.section}
                </span>
                <span className="text-[#6F796F]/50 hidden md:inline" aria-hidden="true">
                  /
                </span>
                <span className="font-semibold text-[#F5F7F2] truncate">{activeNav.label}</span>
              </nav>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {/* Notification Panel */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((p) => !p);
                    setUserMenuOpen(false);
                  }}
                  aria-label="Open notifications"
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#121713] text-[#A0A89D] hover:text-[#F5F7F2] hover:bg-[#171E18] transition-colors"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B6F23A] px-1 text-[10px] font-bold font-mono text-[#080A08]">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-[#121713] border border-[rgba(182,242,58,0.2)] shadow-2xl overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-[rgba(182,242,58,0.12)]">
                      <span className="text-xs font-semibold text-[#F5F7F2]">
                        Notifications ({unreadCount} unread)
                      </span>
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[11px] font-medium text-[#B6F23A] hover:underline"
                      >
                        Mark all read
                      </button>
                    </div>

                    <div className="divide-y divide-[rgba(182,242,58,0.08)] max-h-80 overflow-y-auto">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            markNotificationRead(n.id);
                            setNotifOpen(false);
                            handleSelectModule(n.targetModule);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-[#171E18] transition-colors ${
                            n.read ? 'opacity-70' : 'bg-[#171E18]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[#F5F7F2] truncate">
                              {n.title}
                            </p>
                            <span className="text-[10px] font-mono text-[#6F796F] shrink-0">
                              {n.time}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#A0A89D] leading-snug">{n.detail}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile Dropdown */}
              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen((p) => !p);
                    setNotifOpen(false);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-[rgba(182,242,58,0.14)] bg-[#121713] pl-1.5 pr-2.5 py-1 text-xs font-medium text-[#F5F7F2] hover:bg-[#171E18] transition-colors"
                >
                  <SmartImage
                    src={profile.avatarUrl}
                    alt={profile.firstName}
                    fallbackTitle={profile.firstName}
                    className="h-7 w-7 rounded-lg object-cover"
                  />
                  <span className="hidden sm:inline max-w-[100px] truncate">
                    {profile.firstName}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#6F796F]" />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[#121713] border border-[rgba(182,242,58,0.2)] shadow-2xl overflow-hidden py-1.5">
                    <div className="px-4 py-2.5 border-b border-[rgba(182,242,58,0.1)]">
                      <p className="text-xs font-semibold text-[#F5F7F2] truncate">
                        {profile.fullName}
                      </p>
                      <p className="text-[11px] text-[#6F796F] truncate">{profile.email}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        navigate('/onboarding');
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#B6F23A] hover:bg-[#171E18]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {onboardingCompleted ? 'Re-run Fitness Wizard' : 'Complete Fitness Setup'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        handleSelectModule('profile');
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#A0A89D] hover:text-[#F5F7F2] hover:bg-[#171E18]"
                    >
                      <User className="h-3.5 w-3.5" />
                      My Profile & Preferences
                    </button>
                    <div className="my-1 border-t border-[rgba(182,242,58,0.1)]" />
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        void signOutUser();
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-red-300 hover:bg-[#171E18]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>

              {/* Primary Quick Action */}
              {!isOnboardingView &&
                (onboardingCompleted ? (
                  activeModule !== 'workout-tracker' && (
                    <button
                      type="button"
                      onClick={() => handleSelectModule('workout-tracker')}
                      className="hidden sm:inline-flex items-center gap-2 rounded-xl bg-[#B6F23A] px-3.5 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors whitespace-nowrap shrink-0 lime-glow-btn"
                    >
                      <CalendarCheck className="h-3.5 w-3.5" />
                      Start Workout
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate('/onboarding')}
                    className="hidden sm:inline-flex items-center gap-2 rounded-xl bg-[#B6F23A] px-3.5 py-2 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] transition-colors whitespace-nowrap shrink-0 lime-glow-btn"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Set Up Profile
                  </button>
                ))}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-7 py-6 max-w-[1380px] w-full mx-auto">
          {children}
        </main>
      </div>

      <ToastViewport toasts={toasts} onDismiss={dismissToast} />

      {/* Locked Module Access Modal */}
      <Modal
        open={lockedModalOpen}
        onClose={closeLockedModal}
        title="Module Locked"
        subtitle={lockedModuleName}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-5 text-center py-2">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#171E18] border border-[#B6F23A]/30 text-[#B6F23A]">
            <Lock className="h-6 w-6" />
          </span>
          <div className="space-y-2">
            <h3 className="text-base font-bold text-[#F5F7F2]">
              Complete your fitness profile to unlock your personalized fitness experience.
            </h3>
            <p className="text-xs text-[#A0A89D] leading-relaxed">
              FitMind AI needs your body baseline, available equipment, fitness goal, and nutrition
              preferences before unlocking training plans, macro targets, and analytics.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={closeLockedModal}
              className="w-full sm:w-auto rounded-xl border border-[rgba(182,242,58,0.16)] bg-[#171E18] px-4 py-2.5 text-xs font-semibold text-[#A0A89D] hover:text-[#F5F7F2]"
            >
              Not Now
            </button>
            <button
              type="button"
              onClick={() => {
                closeLockedModal();
                navigate('/onboarding');
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#B6F23A] px-5 py-2.5 text-xs font-semibold text-[#080A08] hover:bg-[#c5f85a] lime-glow-btn"
            >
              Continue Onboarding
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
