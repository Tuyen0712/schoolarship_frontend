import React, { useEffect, useRef, useState } from 'react';
import {
  PanelLeftClose,
  PanelLeftOpen,
  BookOpen,
  HelpCircle,
  ClipboardList,
  Bell,
  CalendarClock,
  Settings,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import { PageId, Scholarship, StudentProfile } from '../../types/scholarship';
import { Avatar } from '../ui/Avatar';
import { daysUntil, isFollowed, formatDateVN } from '../../utils/scoring';

interface AppShellProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  profile: StudentProfile;
  scholarships: Scholarship[];
  urgentCount: number; deadlineReminders: boolean;
  profileCompleteness: number;
  onSelectScholarship: (id: string) => void;
  onRefresh: () => void;
  accountEmail: string;
  isAdmin?: boolean;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: PageId;
  label: string;
  sublabel: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', sublabel: 'Tổng quan & Phân tích', icon: LayoutDashboard },
  { id: 'profile', label: 'Academic Profile', sublabel: 'Hồ sơ học tập', icon: BookOpen },
  { id: 'documents', label: 'Documents', sublabel: 'Tài liệu học bổng', icon: FolderOpen },
  { id: 'scholarships', label: 'Scholarships', sublabel: 'Danh sách & Bộ lọc', icon: GraduationCap },
  { id: 'deadlines', label: 'Deadline Tracker', sublabel: 'Theo dõi hạn nộp', icon: CalendarClock },
];

export const AppShell: React.FC<AppShellProps> = ({
  activePage,
  onNavigate,
  globalSearch,
  onGlobalSearchChange,
  profile,
  scholarships,
  urgentCount, deadlineReminders,
  profileCompleteness,
  onSelectScholarship,
  onRefresh,
  accountEmail,
  isAdmin = false,
  onSignOut,
  children,
}) => {
  const navItems = NAV_ITEMS;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => { try { return localStorage.getItem('scholarlens:sidebar') !== 'closed'; } catch { return true; } });
  const toggleSidebar = () => { const next = !sidebarOpen; setSidebarOpen(next); try { localStorage.setItem('scholarlens:sidebar', next ? 'open' : 'closed'); } catch { /* Keep state for the current session. */ } };
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);  const accountMenuRef = useRef<HTMLDivElement>(null);
  const notificationMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen && !notifOpen) return;
    const closeOutside = (event: PointerEvent | FocusEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (!accountMenuRef.current?.contains(target)) setMenuOpen(false);
      if (!notificationMenuRef.current?.contains(target)) setNotifOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (menuOpen) accountMenuRef.current?.querySelector('button')?.focus();
      else if (notifOpen) notificationMenuRef.current?.querySelector('button')?.focus();
      setMenuOpen(false); setNotifOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside, true);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside, true);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen, notifOpen]);
  useEffect(() => { setMenuOpen(false); setNotifOpen(false); }, [activePage]);

  const currentNav = navItems.find((n) => n.id === activePage) ?? ({
    personal: { label: 'My Profile', sublabel: 'Thông tin & Lịch sử' },
    saved: { label: 'Saved Scholarships', sublabel: 'Học bổng đã lưu' },
    help: { label: 'Help & Support', sublabel: 'Hỗ trợ' },
    settings: { label: 'Settings', sublabel: 'Cài đặt tài khoản' },
    assessment: { label: 'Scholarships', sublabel: 'Chi tiết đánh giá học bổng' },
  } as Partial<Record<PageId, { label: string; sublabel: string }>>)[activePage] ?? NAV_ITEMS[0];
  const urgentScholarships = (deadlineReminders ? [...scholarships] : [])
    .filter((s) => isFollowed(s) && daysUntil(s.deadline) >= 0 && daysUntil(s.deadline) <= 35 && s.stage !== 'submitted')
    .sort((a, b) => daysUntil(a.deadline) - daysUntil(b.deadline));

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-white">
      <div className={`flex h-16 shrink-0 items-center justify-between border-b border-ink-200/80 px-5 ${!sidebarOpen ? 'lg:justify-center lg:px-0' : ''}`}>
        <button onClick={() => { onNavigate('dashboard'); setMobileOpen(false); }} aria-label="ScholarLens — Dashboard" className="flex items-center gap-2.5 text-left">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink-900 font-serif text-sm font-semibold italic text-white">SL</span>
          <span className={!sidebarOpen ? 'lg:hidden' : ''}><span className="block text-[14px] font-semibold tracking-tight text-ink-900">ScholarLens</span><span className="block text-[10px] font-medium uppercase tracking-[0.08em] text-ink-400">Academic Intelligence</span></span>
        </button>
        <button className="rounded-md p-1 text-ink-400 hover:bg-ink-100 lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Đóng menu"><X className="h-4 w-4" /></button>
      </div>
      <button onClick={toggleSidebar} aria-controls="main-sidebar-navigation" aria-expanded={sidebarOpen} aria-label={sidebarOpen ? 'Thu gọn menu, chỉ hiện biểu tượng' : 'Mở rộng menu, hiện đầy đủ tên'} title={sidebarOpen ? 'Thu gọn menu' : 'Mở rộng menu'} className="absolute -right-3 top-1/2 -translate-y-1/2 z-10 hidden h-6 w-6 items-center justify-center rounded-full border border-ink-200 bg-white text-ink-600 shadow-sm hover:bg-ink-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oxford-500 lg:flex">{sidebarOpen ? <PanelLeftClose className="h-3.5 w-3.5" /> : <PanelLeftOpen className="h-3.5 w-3.5" />}</button>
      <nav id="main-sidebar-navigation" aria-label="Điều hướng chính" className={`flex-1 space-y-1 overflow-y-auto px-3 py-4 ${!sidebarOpen ? 'lg:px-2' : ''}`}>
        <div className={`px-2.5 pb-2 text-[10px] font-semibold uppercase tracking-[0.09em] text-ink-400 ${!sidebarOpen ? 'lg:hidden' : ''}`}>Không gian phân tích</div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id || (activePage === 'assessment' && item.id === 'scholarships');
          return <button key={item.id} aria-label={item.label} title={`${item.label} — ${item.sublabel}`} aria-current={isActive ? 'page' : undefined} onClick={() => { onNavigate(item.id); setMobileOpen(false); }} className={`group relative flex min-h-12 w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors ${!sidebarOpen ? 'lg:justify-center lg:px-0' : ''} ${isActive ? 'bg-oxford-50 text-oxford-800 shadow-[inset_2px_0_0_0_#3730A3]' : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900'}`}>
            <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? 'text-oxford-700' : 'text-ink-400 group-hover:text-ink-600'}`} />
            <span className={`min-w-0 flex-1 ${!sidebarOpen ? 'lg:hidden' : ''}`}><span className={`block truncate text-[13px] leading-tight ${isActive ? 'font-semibold' : 'font-medium'}`}>{item.label}</span><span className="mt-0.5 block truncate text-[11px] text-ink-400">{item.sublabel}</span></span>
            {item.id === 'deadlines' && urgentCount > 0 && <span className={`rounded-full bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-700 ${!sidebarOpen ? 'lg:absolute lg:right-0 lg:top-0' : ''}`}>{urgentCount}</span>}
          </button>;
        })}
      </nav>
      <div className={`border-t border-ink-200/80 p-3 ${!sidebarOpen ? 'lg:px-2' : ''}`}>
        <div className={`rounded-xl border border-ink-200/80 bg-ink-50/70 p-3 ${!sidebarOpen ? 'lg:hidden' : ''}`}>
          <div className="flex items-center gap-2"><Avatar name={profile.fullName} version={profile.avatarVersion} className="h-8 w-8 text-[11px]" /><div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold">{profile.fullName}</div><div className="mt-0.5 text-[10px] text-ink-500">Hoàn thiện hồ sơ {profileCompleteness}%</div></div><button onClick={() => onNavigate('profile')} className="rounded border border-ink-200 bg-white px-2 py-1 text-[10px] text-ink-700">Xem</button></div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink-200"><div className="h-full rounded-full bg-oxford-600" style={{ width: `${profileCompleteness}%` }} /></div>
        </div>
        {!sidebarOpen && <button onClick={() => onNavigate('personal')} aria-label="My Profile" title="My Profile" className="hidden w-full justify-center rounded-lg py-2 hover:bg-ink-50 lg:flex"><Avatar name={profile.fullName} version={profile.avatarVersion} className="h-8 w-8 text-[11px]" /></button>}
        <button onClick={onRefresh} aria-label="Tải lại dữ liệu" title="Tải dữ liệu mới nhất từ server" className="mt-2 flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium text-ink-400 hover:bg-ink-100 hover:text-ink-700"><RotateCcw className="h-4 w-4 shrink-0" /><span className={!sidebarOpen ? 'lg:hidden' : ''}>Tải lại dữ liệu</span></button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-ink-900">
      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-ink-950/35 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside id="main-sidebar"
        className={`fixed inset-y-0 left-0 z-50 w-[248px] border-r border-ink-200/80 bg-white transition-[width,transform] duration-200 lg:translate-x-0 ${sidebarOpen ? 'lg:w-[248px]' : 'lg:w-[72px]'} ${
          mobileOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full'
        }`}
      >
        {renderSidebarContent()}
      </aside>

      {/* Main wrapper */}
      <div className={`flex min-h-screen flex-col ${sidebarOpen ? 'lg:pl-[248px]' : 'lg:pl-[72px]'}`}>
        {/* Top utility header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-ink-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">            
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-ink-200 p-2 text-ink-600 hover:bg-ink-50 lg:hidden"
              aria-label="Mở menu" aria-controls="main-sidebar" aria-expanded={mobileOpen}
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] text-ink-400">
                <span>ScholarLens</span>
                <span>/</span>
                <span className="truncate font-medium text-ink-600">{currentNav.label}</span>
              </div>
              <h1 className="truncate text-[16px] font-semibold tracking-tight text-ink-900">
                {currentNav.sublabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Search */}
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => {
                  onGlobalSearchChange(e.target.value);
                  if (activePage !== 'scholarships' && e.target.value.trim().length > 1) {
                    onNavigate('scholarships');
                  }
                }}
                placeholder="Tìm học bổng, quốc gia..."
                className="h-9 w-56 rounded-lg border border-ink-200 bg-ink-50/70 pl-8 pr-3 text-[12.5px] text-ink-800 placeholder:text-ink-400 focus:border-oxford-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-oxford-100 lg:w-64"
              />
            </div>

            {/* Academic cycle pill */}
            <span className="hidden rounded-lg border border-ink-200/80 bg-ink-50 px-2.5 py-1.5 font-mono text-[11px] font-medium text-ink-600 sm:inline-flex">
              Kỳ 2027
            </span>

            {/* Deadline notifications */}
            <div ref={notificationMenuRef} className="relative">
              <button
                onClick={() => { setMenuOpen(false); setNotifOpen((v) => !v); }}
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-600 transition-colors hover:bg-ink-50 hover:text-ink-900"
                aria-label="Thông báo hạn nộp" aria-expanded={notifOpen} aria-controls="deadline-notifications"
              >
                <Bell className="h-4 w-4" />
                {urgentScholarships.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
                )}
              </button>

              {notifOpen && (
                <>
                  
                  <div id="deadline-notifications" className="absolute right-0 z-20 mt-2 w-80 max-w-[calc(100vw-32px)] overflow-hidden rounded-xl border border-ink-200 bg-white shadow-elevated">
                    <div className="flex items-center justify-between border-b border-ink-100 px-4 py-2.5">
                      <span className="text-[12.5px] font-semibold text-ink-900">
                        Hạn nộp cần chú ý
                      </span>
                      <span className="font-mono text-[11px] text-rose-600">
                        {urgentScholarships.length} học bổng
                      </span>
                    </div>
                    <div className="max-h-72 divide-y divide-ink-100 overflow-y-auto">
                      {urgentScholarships.length === 0 ? (
                        <div className="px-4 py-6 text-center text-[12px] text-ink-500">
                          Học bổng bạn quan tâm không có hạn nộp trong 35 ngày tới.
                        </div>
                      ) : (
                        urgentScholarships.map((s) => (
                          <button
                            key={s.id}
                            onClick={() => {
                              onSelectScholarship(s.id);
                              onNavigate('assessment');
                              setNotifOpen(false);
                            }}
                            className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-ink-50"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-[12.5px] font-medium text-ink-900">
                                {s.name}
                              </div>
                              <div className="mt-0.5 text-[11px] text-ink-500">
                                Hạn: {formatDateVN(s.deadline)}
                              </div>
                            </div>
                            <span className="shrink-0 rounded bg-rose-50 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-rose-700 tabular-nums">
                              {daysUntil(s.deadline)}d
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Account menu */}
            <div ref={accountMenuRef} className="relative">
              <button onClick={() => { setNotifOpen(false); setMenuOpen((v) => !v); }} aria-label="Tài khoản" aria-expanded={menuOpen} aria-controls="account-dropdown"
                className="block rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-oxford-500 focus-visible:ring-offset-2">
                <Avatar name={profile.fullName} version={profile.avatarVersion} />
              </button>
              {menuOpen && (
                <>
                  
                  <div id="account-dropdown" className="absolute right-0 z-20 mt-2 max-h-[calc(100dvh-90px)] w-72 max-w-[calc(100vw-32px)] overflow-y-auto rounded-xl border border-ink-200 bg-white shadow-elevated">
                    <div className="border-b border-ink-100 px-4 py-3">
                      <div className="truncate text-[13px] font-semibold text-ink-900">{profile.fullName}</div>
                      <div className="truncate text-[12px] text-ink-500">{accountEmail}</div>
                    </div>
                    {isAdmin && <button onClick={() => { setMenuOpen(false); onNavigate('admin'); }} className="flex w-full items-center gap-3 border-b border-ink-100 bg-oxford-50/60 px-4 py-2.5 text-left text-oxford-900 hover:bg-oxford-50">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-oxford-700" /><span><span className="block text-[13px] font-semibold">Quản trị duyệt học bổng</span><span className="block text-[11px] text-oxford-700/80">Chỉ tài khoản quản trị thấy mục này</span></span>
                    </button>}
                    {[
                      { label: 'My Profile', description: 'Xem thông tin cá nhân', page: 'personal' as PageId, icon: UserCircle2 },
                      { label: 'My Applications', description: 'Theo dõi đơn ứng tuyển', page: 'deadlines' as PageId, icon: ClipboardList },
                      { label: 'Settings', description: 'Cài đặt hệ thống', page: 'settings' as PageId, icon: Settings },
                      { label: 'Help & Support', description: 'Hỗ trợ', page: 'help' as PageId, icon: HelpCircle },
                    ].map(({ label, description, page, icon: Icon }) => <button key={page} onClick={() => { setMenuOpen(false); onNavigate(page); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-ink-800 hover:bg-ink-50"><Icon className="h-4 w-4 shrink-0 text-ink-500" /><span><span className="block text-[13px] font-medium">{label}</span><span className="block text-[11px] text-ink-500">{description}</span></span></button>)}
                    <button onClick={() => { setMenuOpen(false); onSignOut(); }} className="flex w-full items-center gap-3 border-t border-ink-100 px-4 py-3 text-left text-rose-700 hover:bg-rose-50"><LogOut className="h-4 w-4" /><span><span className="block text-[13px] font-medium">Log out</span><span className="block text-[11px]">Đăng xuất</span></span></button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
};
