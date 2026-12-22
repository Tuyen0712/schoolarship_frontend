/** Waiting screen: a small illustration, a friendly line, and dots that show the page is still working.
 *  `inline` fits it inside a page (no full-screen background) instead of covering the whole window. */
export function LoadingScreen({ title = 'Bạn chờ chúng tôi một chút nhé', message = 'Dữ liệu đang được chuẩn bị ngay đây…', inline = false }: { title?: string; message?: string; inline?: boolean }) {
  const Wrapper = inline ? 'div' : 'main';
  return (
    <Wrapper role="status" aria-live="polite" className={inline ? 'flex min-h-[55vh] items-center justify-center px-6' : 'flex min-h-screen items-center justify-center bg-[#F6F7F9] px-6'}>
      <style>{`
        @keyframes sl-float { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-6px) } }
        @keyframes sl-orbit { to { transform: rotate(360deg) } }
        @keyframes sl-page { 0%, 100% { transform: scaleX(1) } 50% { transform: scaleX(0.82) } }
        @keyframes sl-dot { 0%, 80%, 100% { opacity: .25; transform: translateY(0) } 40% { opacity: 1; transform: translateY(-3px) } }
        .sl-float { animation: sl-float 2.6s ease-in-out infinite; transform-origin: center; }
        .sl-orbit { animation: sl-orbit 9s linear infinite; transform-origin: 100px 100px; }
        .sl-page-l { animation: sl-page 2.6s ease-in-out infinite; transform-origin: 100px 132px; }
        .sl-dot { animation: sl-dot 1.4s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .sl-float, .sl-orbit, .sl-page-l, .sl-dot { animation: none; } }
      `}</style>
      <div className="flex max-w-md flex-col items-center text-center">
        <svg viewBox="0 0 200 200" className="h-44 w-44" aria-hidden="true">
          <circle cx="100" cy="100" r="86" fill="#EEF0FF" />
          <g className="sl-orbit">
            <circle cx="100" cy="16" r="5" fill="#3730A3" />
            <circle cx="184" cy="100" r="3.5" fill="#F59E0B" />
            <circle cx="40" cy="160" r="4" fill="#10B981" />
          </g>
          <g className="sl-float">
            {/* Open book */}
            <g className="sl-page-l">
              <path d="M100 132 L52 120 L52 82 L100 94 Z" fill="#FFFFFF" stroke="#C7CBE8" strokeWidth="2" strokeLinejoin="round" />
              <path d="M62 94 L92 101 M62 103 L92 110 M62 112 L84 117" stroke="#C7CBE8" strokeWidth="2.5" strokeLinecap="round" />
            </g>
            <path d="M100 132 L148 120 L148 82 L100 94 Z" fill="#FFFFFF" stroke="#C7CBE8" strokeWidth="2" strokeLinejoin="round" />
            <path d="M108 101 L138 94 M108 110 L138 103 M108 119 L130 114" stroke="#C7CBE8" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M100 94 L100 132" stroke="#A5ABD6" strokeWidth="2" />
            {/* Graduation cap */}
            <path d="M100 46 L146 64 L100 82 L54 64 Z" fill="#1E1B4B" />
            <path d="M74 72 L74 84 Q100 96 126 84 L126 72 L100 82 Z" fill="#312E81" />
            <path d="M146 64 L146 84" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="146" cy="87" r="4" fill="#F59E0B" />
          </g>
        </svg>
        <h1 className="mt-4 text-[19px] font-semibold tracking-tight text-ink-900">{title}</h1>
        <p className="mt-1.5 text-[14px] leading-relaxed text-ink-500">{message}</p>
        <div className="mt-4 flex gap-1.5" aria-hidden="true">
          {[0, 1, 2].map((index) => <span key={index} className="sl-dot h-2 w-2 rounded-full bg-oxford-600" style={{ animationDelay: `${index * 0.18}s` }} />)}
        </div>
      </div>
    </Wrapper>
  );
}
