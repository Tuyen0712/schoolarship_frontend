import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Facebook, Mail } from 'lucide-react';
import { Logo } from '../ui/Logo';
import { Account, api, AuthProviders } from '../../api/client';

export type AuthMode = 'login' | 'register';

interface Props {
  mode: AuthMode;
  notice: string;
  onMode: (mode: AuthMode) => void;
  onBack: () => void;
  onSignedIn: (account: Account) => void;
}

const FIELD = 'mt-1.5 w-full rounded border border-ink-300 bg-white px-3.5 py-2.5 text-[15px] text-ink-900 focus:border-oxford-600 focus:outline-none focus:ring-2 focus:ring-oxford-100';
const LABEL = 'text-[14px] font-medium text-ink-800';
const NAMES = { google: 'Google', facebook: 'Facebook' } as const;

export function AuthView({ mode, notice, onMode, onBack, onSignedIn }: Props) {
  const [form, setForm] = useState({ fullName: '', email: '', password: '', repeat: '' });
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(notice);
  const [help, setHelp] = useState(false);
  const [providers, setProviders] = useState<AuthProviders | null>(null);
  const isNew = mode === 'register';

  useEffect(() => setProblem(notice), [notice]);
  useEffect(() => { api.providers().then(setProviders).catch(() => setProviders(null)); }, []);

  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const change = (next: AuthMode) => { setProblem(''); setHelp(false); set({ password: '', repeat: '' }); onMode(next); };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (isNew && !form.fullName.trim()) { setProblem('Hãy nhập họ tên.'); return; }
    if (isNew && form.password.length < 8) { setProblem('Mật khẩu cần ít nhất 8 ký tự.'); return; }
    if (isNew && form.password !== form.repeat) { setProblem('Hai lần nhập mật khẩu chưa giống nhau.'); return; }
    setBusy(true);
    setProblem('');
    try {
      onSignedIn(isNew ? await api.register(form.fullName, form.email, form.password) : await api.login(form.email, form.password));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Chưa đăng nhập được. Hãy thử lại.');
      setBusy(false);
    }
  };

  const useProvider = (name: keyof typeof NAMES) => {
    if (!providers) { setProblem('Chưa kết nối được với server. Hãy tải lại trang.'); return; }
    if (!providers[name]) { setProblem(`Đăng nhập bằng ${NAMES[name]} chưa được bật trên trang này. Hãy dùng email và mật khẩu.`); return; }
    window.location.assign(`${providers.startUrl}/${name}/start`);
  };

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[5fr_7fr]">
      <aside className="hidden flex-col justify-between bg-oxford-900 p-12 text-white lg:flex">
        <span className="inline-flex items-center gap-3 font-serif text-[20px] font-medium"><Logo className="h-10 w-10" />ScholarLens</span>
        <p className="max-w-[14ch] [text-wrap:balance] font-serif text-[36px] font-medium leading-[1.15] tracking-[-0.01em]">Biết mình đủ điều kiện trước khi nộp đơn</p>
        <span />
      </aside>
      <main className="flex flex-col px-5 py-6 sm:px-10">
        <button onClick={onBack} className="inline-flex items-center gap-2 self-start rounded py-1 text-[14px] text-ink-600 hover:text-ink-900"><ArrowLeft className="h-4 w-4" /> Trang mở đầu</button>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-8">
          <h1 className="font-serif text-[32px] font-medium tracking-[-0.01em] text-ink-900">{isNew ? 'Tạo tài khoản' : 'Đăng nhập'}</h1>
          <p className="mt-2 text-[15px] text-ink-600">
            {isNew ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
            <button type="button" onClick={() => change(isNew ? 'login' : 'register')} className="font-medium text-oxford-700 underline underline-offset-4">{isNew ? 'Đăng nhập' : 'Đăng ký'}</button>
          </p>

          <div className="mt-7 grid gap-3">
            {([['google', Mail], ['facebook', Facebook]] as const).map(([name, Icon]) => (
              <button key={name} type="button" onClick={() => useProvider(name)}
                className="flex items-center justify-center gap-2.5 rounded border border-ink-300 px-4 py-2.5 text-[15px] font-medium text-ink-800 hover:border-ink-500 hover:bg-ink-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-oxford-500">
                <Icon className="h-[18px] w-[18px]" /> {name === 'google' ? 'Tiếp tục với Google (Gmail)' : 'Tiếp tục với Facebook'}
              </button>
            ))}
          </div>
          <div className="my-6 flex items-center gap-4 text-[13px] text-ink-500"><span className="h-px flex-1 bg-ink-200" />hoặc dùng email<span className="h-px flex-1 bg-ink-200" /></div>

          <form onSubmit={submit} className="space-y-4" noValidate={false}>
            {isNew && (
              <div><label htmlFor="full-name" className={LABEL}>Họ và tên</label>
                <input id="full-name" required maxLength={150} autoComplete="name" value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} className={FIELD} /></div>
            )}
            <div><label htmlFor="email" className={LABEL}>Email</label>
              <input id="email" type="email" required maxLength={255} autoComplete="email" value={form.email} onChange={(e) => set({ email: e.target.value })} className={FIELD} /></div>
            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="password" className={LABEL}>Mật khẩu</label>
                {!isNew && <button type="button" onClick={() => setHelp(true)} className="text-[13px] text-ink-600 underline underline-offset-2">Quên mật khẩu?</button>}
              </div>
              <div className="relative">
                <input id="password" type={shown ? 'text' : 'password'} required maxLength={128} autoComplete={isNew ? 'new-password' : 'current-password'}
                  value={form.password} onChange={(e) => set({ password: e.target.value })} className={`${FIELD} pr-11`} />
                <button type="button" onClick={() => setShown((value) => !value)} aria-label={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute bottom-0 right-0 flex h-[45px] w-11 items-center justify-center text-ink-500 hover:text-ink-800">{shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
              </div>
              {isNew && <p className="mt-1.5 text-[13px] text-ink-500">Ít nhất 8 ký tự.</p>}
            </div>
            {isNew && (
              <div><label htmlFor="repeat" className={LABEL}>Nhập lại mật khẩu</label>
                <input id="repeat" type={shown ? 'text' : 'password'} required maxLength={128} autoComplete="new-password" value={form.repeat} onChange={(e) => set({ repeat: e.target.value })} className={FIELD} /></div>
            )}
            {help && <p className="rounded bg-ink-100 px-3.5 py-3 text-[14px] leading-relaxed text-ink-700">Trang chưa gửi được email đặt lại mật khẩu. Hãy báo quản trị viên để được đặt mật khẩu mới.</p>}
            {problem && <p role="alert" className="rounded bg-rose-50 px-3.5 py-3 text-[14px] leading-relaxed text-rose-800">{problem}</p>}
            <button type="submit" disabled={busy} className="w-full rounded bg-oxford-700 px-4 py-3 text-[15px] font-semibold text-white hover:bg-oxford-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-oxford-500 focus-visible:ring-offset-2 disabled:opacity-60">
              {busy ? 'Đang xử lý…' : isNew ? 'Tạo tài khoản' : 'Đăng nhập'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
