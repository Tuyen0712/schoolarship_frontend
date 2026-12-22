import { PersonalProfileView } from './components/views/PersonalProfileView';
import { readPreferences, DisplayPreferences } from './utils/preferences';
import { SuggestScholarship } from './components/views/SuggestScholarship';
import { SettingsView } from './components/views/SettingsView';
import React, { useEffect, useRef, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { LoadingScreen } from './components/ui/LoadingScreen';
import { AssessmentDetailView } from './components/views/AssessmentDetailView';
import { DashboardView } from './components/views/DashboardView';
import { DeadlineTrackerView } from './components/views/DeadlineTrackerView';
import { DocumentsView } from './components/views/DocumentsView';
import { ProfileView } from './components/views/ProfileView';
import { ScholarshipsView } from './components/views/ScholarshipsView';
import { api, loadWorkspace, WorkspaceData } from './api/client';
import { PageId } from './types/scholarship';
import { computeProfileCompleteness, daysUntil } from './utils/scoring';

export function App({ accountEmail, isAdmin = false, onSignOut }: { accountEmail: string; isAdmin?: boolean; onSignOut: () => Promise<void> }) {
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [smoothScroll, setSmoothScroll] = useState(() => { try { return localStorage.getItem('scholarlens:smooth-scroll') !== 'off'; } catch { return true; } });
  const [preferences, setPreferences] = useState(readPreferences);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => { const media = window.matchMedia('(prefers-color-scheme: dark)'); const update = () => setSystemDark(media.matches); media.addEventListener('change', update); return () => media.removeEventListener('change', update); }, []);
  const updatePreferences = (next: DisplayPreferences) => { setPreferences(next); try { localStorage.setItem('scholarlens:display', JSON.stringify(next)); return true; } catch { return false; } };
  const [globalSearch, setGlobalSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const settingsReturnPage = useRef<PageId>('dashboard');

  const reload = async () => {
    const next = await loadWorkspace();
    setData(next);
    setSelectedId((current) => next.scholarships.some((s) => s.id === current)
      ? current : next.scholarships[0]?.id ?? '');
  };
  const refresh = async () => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try { await reload(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Không tải được dữ liệu.'); }
    finally { locked.current = false; setBusy(false); }
  };
  useEffect(() => { void refresh(); }, []);

  // Only report success after a write is accepted. A failed refresh must not
  // invite duplicate writes, so hide stale data and offer a read retry instead.
  const mutate = async (action: () => Promise<unknown>): Promise<boolean> => {
    if (locked.current) return false;
    locked.current = true;
    setBusy(true);
    setError('');
    let saved = false;
    try {
      await action();
      saved = true;
      await reload();
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thực hiện được thao tác.';
      setError(saved ? `Đã lưu trên server nhưng chưa tải lại được dữ liệu. ${message}` : message);
      if (saved) setData(null);
      return saved;
    } finally { locked.current = false; setBusy(false); }
  };
  const signOut = async () => {
    try { await onSignOut(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Chưa đăng xuất được. Hãy thử lại.'); }
  };
  const navigate = (page: PageId) => {
    if (page === 'admin') { window.location.hash = 'quan-tri'; window.scrollTo(0, 0); return; } // Its own page: see AuthGate.
    setError(''); // A message about the previous page does not belong to the next one.
    if (page === 'settings' && activePage !== 'settings') settingsReturnPage.current = activePage;
    if (page === 'saved') setGlobalSearch('');
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: smoothScroll && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  };
  const openAssessment = (id: string) => { setSelectedId(id); navigate('assessment'); };

  // Until the first answer arrives there is nothing to show but the waiting screen; a failure shows why, with a retry.
  if (!data && (busy || !error)) return <LoadingScreen />;
  if (!data) return (
    <main className="flex min-h-screen items-center justify-center bg-[#F6F7F9] px-6">
      <div className="w-full max-w-md rounded-xl border border-ink-200 bg-white p-6 text-center shadow-card">
        <h1 className="text-[18px] font-semibold text-ink-900">Chưa tải được dữ liệu</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-rose-700" role="alert">{error}</p>
        <div className="mt-5 flex justify-center gap-3">
          <button className="rounded-lg bg-ink-900 px-4 py-2 text-[14px] font-medium text-white" onClick={() => void refresh()}>Tải lại dữ liệu</button>
          <button className="rounded-lg px-4 py-2 text-[14px] text-ink-600 hover:bg-ink-100" onClick={() => void signOut()}>Đăng xuất</button>
        </div>
      </div>
    </main>
  );

  const { profile, documents, scholarships, milestones, assessments, summary } = data;
  if (activePage === 'settings') return (
    <fieldset data-app-theme={preferences.theme === 'system' ? (systemDark ? 'dark' : 'light') : preferences.theme} disabled={busy} className="m-0 min-w-0 border-0 p-0" aria-busy={busy}>
      <SettingsView preferences={preferences} onChange={updatePreferences} accountEmail={accountEmail} knownIds={scholarships.map((s) => s.id)} onOpenAssessment={openAssessment} onNavigate={navigate} onBack={() => navigate(settingsReturnPage.current)} />
    </fieldset>
  );
  const missingCriteriaCount = scholarships.filter((s) => !assessments[s.id].evaluatedCriteria.length).length;
  const urgentCount = milestones.filter((m) => !m.completed && daysUntil(m.dueDate) >= 0 && daysUntil(m.dueDate) <= 15).length;
  return (
    <fieldset data-app-theme={preferences.theme === 'system' ? (systemDark ? 'dark' : 'light') : preferences.theme} disabled={busy} className="m-0 min-w-0 border-0 p-0" aria-busy={busy}>
      <AppShell deadlineReminders={preferences.deadlineReminders} activePage={activePage} onNavigate={navigate}
        globalSearch={globalSearch} onGlobalSearchChange={setGlobalSearch}
        profile={profile} scholarships={scholarships} urgentCount={urgentCount}
        profileCompleteness={computeProfileCompleteness(profile)}
        accountEmail={accountEmail} isAdmin={isAdmin} onSignOut={() => void signOut()}
        onSelectScholarship={setSelectedId} onRefresh={() => void refresh()}>
        {busy && <p role="status" className="mb-4 rounded bg-blue-50 p-3 text-blue-900">Đang đồng bộ dữ liệu…</p>}
        {error && <div role="alert" className="mb-4 rounded bg-red-50 p-3 text-red-800">{error}
          <button className="ml-3 underline" onClick={() => void refresh()}>Tải lại</button>
        </div>}
        {missingCriteriaCount > 0 && <p className="mb-4 rounded bg-amber-50 p-3 text-amber-900">
          Có {missingCriteriaCount} học bổng chưa có tiêu chí đánh giá. Điểm và trạng thái của các học bổng này chưa phản ánh điều kiện thực tế của bạn.
        </p>}

        {activePage === 'personal' && <PersonalProfileView profile={profile} accountEmail={accountEmail} scholarships={scholarships} onNavigate={navigate} onOpenAssessment={openAssessment} />}
        {activePage === 'help' && <section className="space-y-5 rounded-xl border border-ink-200 bg-white p-6"><h2 className="text-xl font-semibold">Help &amp; Support</h2><p className="text-sm text-ink-600">Hoàn thiện Academic Profile, lưu học bổng quan tâm và theo dõi tiến độ tại My Applications. Nhấn vào học bổng để xem kết quả đối chiếu từng điều kiện.</p><p className="text-sm text-ink-500">Kênh liên hệ hỗ trợ chính thức đang được cập nhật.</p><h3 className="font-semibold">Lịch sử đề xuất học bổng</h3><SuggestScholarship historyOnly knownIds={scholarships.map((s) => s.id)} onOpenAssessment={openAssessment} /></section>}
        {activePage === 'dashboard' && <DashboardView {...{ profile, scholarships, assessments, documents, summary, milestones }} onNavigate={navigate} onSelectScholarship={setSelectedId} />}
        {activePage === 'profile' && <ProfileView profile={profile} documents={documents} onNavigate={navigate}
          onChangeAvatar={(file) => mutate(() => api.setAvatar(file))}
          onApplyDocument={(id, part) => mutate(() => api.applyDocument(id, part))}
          onUpdateProfile={(next) => mutate(() => api.updateProfile(next))}
          onAddAchievement={(item) => mutate(() => api.addAchievement(item))}
          onDeleteAchievement={(id) => mutate(() => api.deleteAchievement(id))} />}
        {activePage === 'documents' && <DocumentsView documents={documents} scholarships={scholarships}
          errorMessage={error}
          onScanTranscript={(id) => mutate(() => api.scanTranscript(id))}
          onReplaceTranscript={(id, file) => mutate(() => api.replaceTranscript(id, file))}
          onConfirmTranscript={(id, runId, fields) => mutate(() => api.confirmTranscript(id, runId, fields))}
          onConfirmCertificate={(id, runId, fields) => mutate(() => api.confirmCertificate(id, runId, fields))}
          profile={profile} onApplyDocument={(id, part) => mutate(() => api.applyDocument(id, part))}
          onUploadDocument={(file, category, ids) => mutate(() => api.uploadDocument(file, category, ids))}
          onUpdateDocument={(doc) => mutate(() => api.updateDocument(doc))}
          onDeleteDocument={(id) => mutate(() => api.deleteDocument(id))} />}
        {(activePage === 'scholarships' || activePage === 'saved') && <ScholarshipsView key={activePage} scholarships={activePage === 'saved' ? scholarships.filter((s) => s.bookmarked) : scholarships}
          globalSearch={globalSearch} onGlobalSearchChange={setGlobalSearch}
          onToggleBookmark={(id) => { void mutate(() => api.updateTracking(id, { bookmarked: !scholarships.find((s) => s.id === id)?.bookmarked })); }}
          onOpenAssessment={openAssessment} />}
        {activePage === 'assessment' && (scholarships.length > 0
          ? <AssessmentDetailView studentName={profile.fullName} scholarships={scholarships} selectedId={selectedId}
              assessments={assessments} documents={documents} milestones={milestones}
              onAddDates={(id) => mutate(() => api.addScholarshipDates(id))}
              onNavigate={navigate} onRescan={(id) => mutate(() => api.rescan(id))}
              onAnswer={(id, criterionId, satisfied) => mutate(() => api.answerCondition(id, criterionId, satisfied))} />
          : <p className="rounded bg-white p-6">Chưa có học bổng để đánh giá.</p>)}
        {activePage === 'deadlines' && <DeadlineTrackerView scholarships={scholarships} milestones={milestones}
          onUpdateStage={(id, stage) => { void mutate(() => api.updateTracking(id, { stage })); }}
          onUnfollow={(id) => { void mutate(() => api.updateTracking(id, { stage: 'not_started', bookmarked: false })); }}
          onAddDates={(id) => { void mutate(() => api.addScholarshipDates(id)); }}
          onToggleMilestone={(id) => { void mutate(() => api.toggleMilestone(id, !milestones.find((m) => m.id === id)?.completed)); }}
          onAddMilestone={(item) => mutate(() => api.addMilestone(item))}
          onDeleteMilestone={(id) => { void mutate(() => api.deleteMilestone(id)); }}
          onOpenAssessment={openAssessment} />}
      </AppShell>
    </fieldset>
  );
}
export default App;
