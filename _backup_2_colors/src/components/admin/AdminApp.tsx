import { useState } from 'react';
import { GraduationCap, LogOut, ShieldCheck } from 'lucide-react';
import { AdminView } from '../views/AdminView';

/** The admin page on its own: its own header, no student data. Admin rights are checked by the backend on every request. */
export function AdminApp({ accountEmail, onSignOut, onStudentView }: { accountEmail: string; onSignOut: () => Promise<void>; onStudentView: () => void }) {
  const [error, setError] = useState('');
  const signOut = async () => {
    try { await onSignOut(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Chưa đăng xuất được. Hãy thử lại.'); }
  };
  return (
    <div className="min-h-screen bg-[#F6F7F9] text-ink-900">
      <header className="sticky top-0 z-30 border-b border-ink-800 bg-ink-900 text-white">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-4 px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white font-serif text-sm font-semibold italic text-ink-900">SL</span>
            <span className="text-[14px] font-semibold tracking-tight">ScholarLens</span>
            <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-[11.5px] font-medium text-white/90"><ShieldCheck className="h-3.5 w-3.5" /> Quản trị</span>
          </div>
          <div className="flex items-center gap-2 text-[13px]">
            <span className="hidden text-white/70 sm:inline">{accountEmail}</span>
            <button onClick={onStudentView} className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 font-medium hover:bg-white/10">
              <GraduationCap className="h-4 w-4" /> Giao diện sinh viên
            </button>
            <button onClick={() => void signOut()} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium text-white/80 hover:bg-white/10 hover:text-white">
              <LogOut className="h-4 w-4" /> Đăng xuất
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1280px] px-5 py-6">
        {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-[13px] text-rose-800">{error}</p>}
        <AdminView onScholarshipsChanged={() => undefined} />
      </main>
    </div>
  );
}
