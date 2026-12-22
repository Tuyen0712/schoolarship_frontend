/** ScholarLens symbol: a graduation cap seen through a lens. Keep public/favicon.svg in step with this drawing. */
export function Logo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect width="48" height="48" rx="8" fill="#0E4C57" />
      <path d="M31.5 31.5l7 7" stroke="#F3DA93" strokeWidth="5" strokeLinecap="round" />
      <circle cx="21.5" cy="21.5" r="14" fill="#fff" />
      <path d="M15.5 22v5q6 4 12 0v-5l-6 3z" fill="#4F8790" />
      <path d="M21.5 13.5L32 18.7l-10.5 5.2L11 18.7z" fill="#0E4C57" />
    </svg>
  );
}
