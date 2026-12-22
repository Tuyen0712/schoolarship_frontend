import { useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { Avatar } from './Avatar';

interface Props {
  name: string;
  version?: string | null;
  onChange: (file: File | null) => Promise<boolean>;
}

export function AvatarEditor({ name, version, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState('');
  const choose = (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setProblem('Hãy chọn ảnh JPG, PNG hoặc WEBP.'); return; }
    if (file.size > 10 * 1024 * 1024) { setProblem('Ảnh vượt quá 10 MB.'); return; }
    setProblem('');
    void onChange(file);
  };
  return (
    <div className="w-[104px] shrink-0 text-center">
      <button type="button" onClick={() => input.current?.click()} aria-label="Đổi ảnh đại diện"
        className="relative mx-auto block rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-oxford-500 focus-visible:ring-offset-2">
        <Avatar name={name} version={version} className="h-20 w-20 text-[24px]" />
        <span className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-ink-900 text-white"><Camera className="h-3.5 w-3.5" /></span>
      </button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Chọn ảnh đại diện"
        onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
      {version && <button type="button" onClick={() => void onChange(null)} className="mt-2 text-[12px] text-ink-500 underline hover:text-ink-800">Xóa ảnh</button>}
      {problem && <p role="alert" className="mt-2 text-[12px] text-rose-700">{problem}</p>}
    </div>
  );
}
