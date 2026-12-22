import { useCallback, useEffect, useState } from 'react';
import { Account, api, SESSION_ENDED } from '../../api/client';
import App from '../../App';
import { AdminApp } from '../admin/AdminApp';
import { LoadingScreen } from '../ui/LoadingScreen';
import { AuthMode, AuthView } from './AuthView';
import { LandingView } from './LandingView';

// Sent back by the server after Google or Facebook, as ?dangnhap=...
const RETURNS: Record<string, string> = {
  not_ready: 'Cách đăng nhập này chưa được bật. Hãy dùng email và mật khẩu.',
  expired: 'Lượt đăng nhập đã hết hạn. Hãy thử lại.',
  cancelled: 'Bạn đã hủy đăng nhập.',
  no_email: 'Tài khoản đó không cho biết email. Hãy cho phép chia sẻ email, hoặc đăng ký bằng email.',
  email_exists: 'Email này đã có tài khoản theo cách khác. Hãy đăng nhập bằng cách bạn đã dùng lúc đăng ký.',
  provider_error: 'Chưa xác nhận được với Google hoặc Facebook. Hãy thử lại sau.',
};
// #quan-tri opens the admin page; signed out, it asks to sign in first and comes back there.
const ADMIN_HASH = '#quan-tri';
const HASHES: Record<string, AuthMode> = { '#dang-nhap': 'login', '#dang-ky': 'register', [ADMIN_HASH]: 'login' };
const readMode = (): AuthMode | null => HASHES[window.location.hash] ?? null;

/** Landing page, then sign in or sign up, then the dashboard. The address hash keeps the browser's Back button working. */
export function AuthGate() {
  const [account, setAccount] = useState<Account | null>(null);
  const [checking, setChecking] = useState(true);
  const [offline, setOffline] = useState('');
  const [mode, setMode] = useState<AuthMode | null>(readMode);
  const [notice, setNotice] = useState('');
  const [adminView, setAdminView] = useState(() => window.location.hash === ADMIN_HASH);

  const check = useCallback(async () => {
    setChecking(true);
    setOffline('');
    try { setAccount(await api.me()); }
    catch (error) { setOffline(error instanceof Error ? error.message : 'Chưa kết nối được với server.'); }
    finally { setChecking(false); }
  }, []);

  const go = (next: AuthMode | null) => {
    setNotice('');
    window.location.hash = next === 'login' ? 'dang-nhap' : next === 'register' ? 'dang-ky' : '';
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    const problem = new URLSearchParams(window.location.search).get('dangnhap');
    if (problem) {
      window.history.replaceState(null, '', `${window.location.pathname}#dang-nhap`);
      setMode('login');
      setNotice(RETURNS[problem] ?? RETURNS.provider_error);
    }
    const onHash = () => { setMode(readMode()); setAdminView(window.location.hash === ADMIN_HASH); };
    const onEnded = () => {
      setAccount((current) => {
        if (current) { setNotice('Phiên đăng nhập đã kết thúc. Hãy đăng nhập lại.'); setMode('login'); window.history.replaceState(null, '', '#dang-nhap'); }
        return null;
      });
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener(SESSION_ENDED, onEnded);
    void check();
    return () => { window.removeEventListener('hashchange', onHash); window.removeEventListener(SESSION_ENDED, onEnded); };
  }, [check]);

  const signedIn = (next: Account) => {
    window.history.replaceState(null, '', window.location.pathname + (adminView ? ADMIN_HASH : ''));
    setMode(null);
    setNotice('');
    setAccount(next);
  };
  const signOut = async () => {
    await api.logout();
    setAccount(null);
    setMode(null);
    setAdminView(false);
    window.history.replaceState(null, '', window.location.pathname);
    window.scrollTo(0, 0);
  };

  if (checking) return <LoadingScreen title="Đang mở ScholarLens" message="Bạn chờ chúng tôi một chút nhé, mọi thứ sắp sẵn sàng…" />;
  if (offline) return (
    <main className="mx-auto max-w-md p-8">
      <p role="alert" className="text-[15px] leading-relaxed text-ink-800">{offline}</p>
      <button onClick={() => void check()} className="mt-4 rounded bg-ink-900 px-4 py-2 text-[14px] font-medium text-white">Thử lại</button>
    </main>
  );
  if (account && adminView && account.isAdmin) {
    return <AdminApp accountEmail={account.email} onSignOut={signOut} onStudentView={() => { window.location.hash = ''; window.scrollTo(0, 0); }} />;
  }
  if (account) return <App key={account.id} accountEmail={account.email} isAdmin={Boolean(account.isAdmin)} onSignOut={signOut} />;
  if (mode) return <AuthView mode={mode} notice={notice} onMode={go} onBack={() => go(null)} onSignedIn={signedIn} />;
  return <LandingView onStart={() => go('login')} onRegister={() => go('register')} />;
}
