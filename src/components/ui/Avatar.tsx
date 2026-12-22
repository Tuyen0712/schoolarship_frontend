import { useEffect, useState } from 'react';
import { api } from '../../api/client';

/** The student's picture, or the initials when there is none. */
export function Avatar({ name, version, className = 'h-9 w-9 text-[12px]' }: { name: string; version?: string | null; className?: string }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [version]);
  const initials = name.trim().split(/\s+/).slice(-2).map((word) => word[0] ?? '').join('').toUpperCase();
  if (version && !broken) {
    return <img src={api.avatarUrl(version)} alt="" onError={() => setBroken(true)} className={`shrink-0 rounded-full object-cover ${className}`} />;
  }
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-full bg-oxford-100 font-semibold text-oxford-800 ${className}`}>
      {initials || '?'}
    </span>
  );
}
