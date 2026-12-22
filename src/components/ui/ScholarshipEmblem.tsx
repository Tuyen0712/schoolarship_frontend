import type { ReactNode } from 'react';

/** Picture for a scholarship, chosen from its country (or university). These are our own drawings, not the providers' official logos. */
interface Source { name: string; country: string; organization?: string; region?: string }
interface Tone { bg: string; ink: string; accent: string }

// One quiet tone for every tile: the drawing tells them apart, not the colour.
const TONE: Tone = { bg: '#EEF2FF', ink: '#312E81', accent: '#F59E0B' };

const line = (color: string, width = 2.4) => ({ fill: 'none', stroke: color, strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const;
const ring = (count: number, radius: number) => Array.from({ length: count }, (_, i) => {
  const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
  return [24 + radius * Math.cos(angle), 24 + radius * Math.sin(angle)] as const;
});
const star = (x: number, y: number, r: number) => Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
  const size = i % 2 ? r * 0.42 : r;
  return `${(x + size * Math.cos(angle)).toFixed(2)},${(y + size * Math.sin(angle)).toFixed(2)}`;
}).join(' ');

const DRAWINGS = {
  // Ring of stars around a cap
  europe: ({ ink, accent }: Tone) => <>{ring(10, 16).map(([x, y], i) => <polygon key={i} points={star(x, y, 3.3)} fill={accent} />)}<path d="M24 17.5l9 4.5-9 4.5-9-4.5z" fill={ink} /><path d="M18.5 25.5v4q5.5 3.5 11 0v-4l-5.5 2.7z" fill={ink} /></>,
  // City gate
  gate: ({ ink, accent }: Tone) => <><path d="M19 13h10v-3H19z" fill={accent} /><path d="M10 14h28v6H10zM8 36h32v3H8z" fill={ink} />{[11, 17.2, 22.4, 27.8, 34].map((x) => <path key={x} d={`M${x} 22h3.2v13h-3.2z`} fill={ink} />)}</>,
  // Clock tower
  tower: ({ ink, accent }: Tone) => <><path d="M24 5l6 9H18zM17 15h14v12H17zM18.5 28h11v11h-11zM15 39.5h18V42H15z" fill={ink} /><circle cx="24" cy="21" r="4.5" fill={accent} /><path d="M24 18.5V21l1.8 1.2" {...line(ink, 1.3)} /></>,
  // Stone bridge over a river
  bridge: ({ ink, accent }: Tone) => <><circle cx="35" cy="12" r="4" fill={accent} /><path d="M6 23q18-11 36 0v11h-5q0-6-5.5-6T26 34h-4q0-6-5.5-6T11 34H6z" fill={ink} /><path d="M7 39q4-3 8.5 0t8.5 0 8.5 0 8.5 0" {...line(ink, 2)} /></>,
  // Library dome
  dome: ({ ink, accent }: Tone) => <><path d="M22.8 6h2.4v6h-2.4z" fill={ink} /><path d="M12 23q0-12 12-12t12 12z" fill={accent} stroke={ink} strokeWidth="2.2" /><path d="M10 24h28v3H10zM8 37h32v3.5H8z" fill={ink} />{[12, 18.8, 25.6, 32.4].map((x) => <path key={x} d={`M${x} 28.5h3.4v7.5h-3.4z`} fill={ink} />)}</>,
  // Torch
  torch: ({ ink, accent }: Tone) => <><path d="M24 5q8 7.5 6.5 13Q29 22 24 22t-6.5-4Q16.5 13 21 10q.5 3 2 3.5Q25.5 10 24 5z" fill={accent} stroke={ink} strokeWidth="1.8" strokeLinejoin="round" /><path d="M14 23.5h20l-3 5.5H17zM20 30.5h8l-2 12h-4z" fill={ink} /></>,
  // Snow-capped mountain and sun
  fuji: ({ ink, accent }: Tone) => <><circle cx="33" cy="14" r="6" fill={accent} /><path d="M5 38l14-20h7l14 20z" fill={ink} /><path d="M19 18h7l4.2 6-3.2-1-2.5 3.2-2.5-3-2.5 2.8-1.5-2.5-2.8.8z" fill="#fff" /></>,
  // Iron tower
  eiffel: ({ ink, accent }: Tone) => <><circle cx="35" cy="13" r="4" fill={accent} /><path d="M23 5h2l1.5 14h-5z" fill={ink} /><path d="M20.5 20h7l1.2 7h-9.4z" fill={ink} /><path d="M18.5 28.5h11q1.5 8 6.5 13.5h-6.5q-1.5-6.5-5.5-6.5T18.5 42H12q5-5.5 6.5-13.5z" fill={ink} /></>,
  // Harbour sails
  sails: ({ ink, accent }: Tone) => <><path d="M8 32q1-12 11-16 3 8-1 16zM19.5 32q3-15 13-20 3 11-3 20zM31.5 32q3-9 10-11 1 6-2 11z" fill={accent} stroke={ink} strokeWidth="2" strokeLinejoin="round" /><path d="M6 33.5h36V36H6z" fill={ink} /><path d="M8 40.5q4-2.5 8 0t8 0 8 0 8 0" {...line(ink, 1.9)} /></>,
  // Maple leaf
  maple: ({ ink }: Tone) => <path d="M24 6l3.5 6.5 4-2-1.5 9 5-5 1.5 3.5 5-.8-2.5 5.8 2.5 2-8.5 6.5 1 3.5-8.3-1.2V42h-3.4v-8.2L14 35l1-3.5L6.5 25l2.5-2-2.5-5.8 5 .8 1.5-3.5 5 5-1.5-9 4 2z" fill={ink} />,
  // Tiled palace roof
  palace: ({ ink, accent }: Tone) => <><path d="M5 22q8-1.5 12-9h14q4 7.5 12 9l-1.5 3h-35z" fill={ink} /><path d="M11 26.5h26V38H11z" fill={accent} /><path d="M11 26.5h3V38h-3zM19 26.5h2.6V38H19zM26.4 26.5H29V38h-2.6zM34 26.5h3V38h-3zM8 38.5h32v3H8z" fill={ink} /></>,
  // Pagoda
  pagoda: ({ ink, accent }: Tone) => <><path d="M23 4h2v5h-2z" fill={ink} /><path d="M19 17h10v4H19zM17 26h14v4.5H17zM15 36h18v5H15z" fill={accent} /><path d="M13 17q7-2 11-9 4 7 11 9zM11 26q8-1.5 10-6h6q2 4.5 10 6zM8 36q9-1.5 11-6.5h10Q31 34.5 40 36zM12 40.5h24V43H12z" fill={ink} /></>,
  // Waterfront skyline
  skyline: ({ ink, accent }: Tone) => <><path d="M6 13q18 5 36-2-2 6-7 6H11q-4 0-5-4z" fill={accent} stroke={ink} strokeWidth="1.8" strokeLinejoin="round" /><path d="M11 18.5h6l1 16h-8zM21 18.5h6l1 16h-8zM31 18.5h6l1 16h-8z" fill={ink} /><path d="M7 39.5q4-2.8 8.5 0t8.5 0 8.5 0 8.5 0" {...line(ink, 2)} /></>,
  // Windmill
  windmill: ({ ink, accent }: Tone) => <><path d="M19.5 21h9l3.5 20H16z" fill={ink} /><path d="M22 34h4v7h-4z" fill={accent} /><path d="M24 19L11 8M24 19L36.5 7.5M24 19L12 31M24 19l12.5 12" {...line(ink, 2)} /><path d="M11 8l4.5-1 7 9.5zM36.5 7.5l1 4.5-10 6.5zM36.5 31l-4.5 1-6.5-9.5zM12 31l-1-4.5 9.5-6z" fill={accent} stroke={ink} strokeWidth="1.2" strokeLinejoin="round" /><circle cx="24" cy="19" r="2.5" fill={ink} /></>,
  // Alpine peaks
  peaks: ({ ink, accent }: Tone) => <><path d="M22 38l11-19 11 19z" fill={accent} stroke={ink} strokeWidth="2" strokeLinejoin="round" /><path d="M4 38L18 10l14 28z" fill={ink} /><path d="M18 10l5 10-3-1-2 3-2.5-3-2.5 1z" fill="#fff" /></>,
  // Pine forest
  pines: ({ ink, accent }: Tone) => <><path d="M34 14l6 10h-3l5 8h-6.5v7h-3v-7H26l5-8h-3z" fill={accent} stroke={ink} strokeWidth="1.6" strokeLinejoin="round" /><path d="M18 6l7 11h-3.5l6 9H23l5 8h-8v7h-4v-7H8l5-8H8.5l6-9H11z" fill={ink} /></>,
  // Row of ancient arches
  arches: ({ ink, accent }: Tone) => <><path d="M8 12h32v28h-4.5v-7a3 3 0 00-6 0v7h-2.5v-7a3 3 0 00-6 0v7h-2.5v-7a3 3 0 00-6 0v7H8z" fill={ink} />{[15.5, 24, 32.5].map((x) => <path key={x} d={`M${x - 2.5} 25v-4a2.5 2.5 0 015 0v4z`} fill={accent} />)}<path d="M6.5 10h35v3h-35z" fill={ink} /></>,
  // Fern
  fern: ({ ink, accent }: Tone) => <><path d="M11 41Q18 20 37 7" {...line(ink, 2.2)} />{[[14, 33, 9], [17.5, 26.5, 10], [22, 20.5, 9.5], [27, 15.5, 7.5]].map(([x, y, s]) => <g key={x}><path d={`M${x} ${y}q${s * 0.3} ${-s * 0.2} ${s} ${s * 0.55}q${-s * 0.7} ${s * 0.2} ${-s} ${-s * 0.55}z`} fill={ink} transform={`translate(1 0)`} /><path d={`M${x} ${y}q${-s * 0.6} ${-s * 0.3} ${-s * 0.35} ${-s}q${s * 0.5} ${s * 0.4} ${s * 0.35} ${s}z`} fill={accent} stroke={ink} strokeWidth="1" /></g>)}</>,
  // Clover
  clover: ({ ink, accent }: Tone) => <><path d="M24 25q0 10 6 16" {...line(ink, 2.8)} />{[0, 120, 240].map((turn) => <path key={turn} transform={`rotate(${turn} 24 22)`} d="M24 22q-10-6-7-12 3.5-4 7 .5 3.5-4.5 7-.5 3 6-7 12z" fill={ink} stroke={accent} strokeWidth="1.2" />)}</>,
  // Domes and minarets
  minarets: ({ ink, accent }: Tone) => <><path d="M14 27q0-11 10-14 10 3 10 14z" fill={accent} stroke={ink} strokeWidth="2" /><path d="M23 7h2v6h-2zM12 27h24v13h-8v-5a4 4 0 00-8 0v5h-8zM7 17l2-6 2 6v23H7zM37 17l2-6 2 6v23h-4z" fill={ink} /></>,
  // Lotus
  lotus: ({ ink, accent }: Tone) => <><path d="M5 23q9-1 15 10-11 1-15-10zM43 23q-9-1-15 10 11 1 15-10z" fill={ink} /><path d="M10 14q9 3 12 19-13-4-12-19zM38 14q-9 3-12 19 13-4 12-19z" fill={ink} stroke={accent} strokeWidth="1" /><path d="M24 8q9 12 0 26-9-14 0-26z" fill={accent} stroke={ink} strokeWidth="2" /><path d="M11 39.5q6.5-3 13 0t13 0" {...line(ink, 2)} /></>,
  // Globe
  globe: ({ ink, accent }: Tone) => <><circle cx="24" cy="24" r="14.5" fill={accent} stroke={ink} strokeWidth="2.4" /><path d="M9.5 24h29M24 9.5q-13 14.5 0 29M24 9.5q13 14.5 0 29" {...line(ink, 2)} /></>,
} satisfies Record<string, (tone: Tone) => ReactNode>;
type Drawing = keyof typeof DRAWINGS;

const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const UNIVERSITIES: [RegExp, Drawing][] = [[/\bcambridge\b/, 'bridge'], [/\b(oxford|rhodes)\b/, 'dome']];
const PLACES: [RegExp, Drawing][] = [
  [/\b(lien minh chau au|european union|eu)\b/, 'europe'],
  [/\b(bac ireland|northern ireland|scotland|wales)\b/, 'tower'],
  [/\b(duc|germany|deutschland)\b/, 'gate'],
  [/\b(ireland|ai len)\b/, 'clover'],
  [/\b(vuong quoc anh|anh|united kingdom|uk|gb|england|britain)\b/, 'tower'],
  [/\b(hoa ky|my|united states|usa|us|america)\b/, 'torch'],
  [/\b(nhat ban|nhat|japan|jp)\b/, 'fuji'],
  [/\b(phap|france|fr)\b/, 'eiffel'],
  [/\b(new zealand|nz)\b/, 'fern'],
  [/\b(uc|australia)\b/, 'sails'],
  [/\b(canada)\b/, 'maple'],
  [/\b(han quoc|korea|kr)\b/, 'palace'],
  [/\b(trung quoc|dai loan|china|taiwan|cn|tw|hong kong)\b/, 'pagoda'],
  [/\b(singapore|sg)\b/, 'skyline'],
  [/\b(ha lan|netherlands|nl)\b/, 'windmill'],
  [/\b(thuy si|ao|switzerland|austria)\b/, 'peaks'],
  [/\b(thuy dien|phan lan|na uy|dan mach|iceland|sweden|finland|norway|denmark)\b/, 'pines'],
  [/\b(y|italy|italia|hy lap|greece|tay ban nha|spain)\b/, 'arches'],
  [/\b(hungary|vatican|cong hoa sec|czechia|czech republic)\b/, 'dome'],
  [/\b(tho nhi ky|turkey|turkiye|brunei|malaysia|a rap|saudi arabia|qatar|uae)\b/, 'minarets'],
  [/\b(viet nam|vietnam|vn|thai lan|thailand|an do|india)\b/, 'lotus'],
  [/\b(chau au|europe)\b/, 'europe'],
];

function pick({ name, organization = '', country, region = '' }: Source): Drawing {
  const match = (list: [RegExp, Drawing][], text: string) => list.find(([pattern]) => pattern.test(plain(text)))?.[1];
  return match(UNIVERSITIES, `${name} ${organization}`) ?? match(PLACES, country) ?? match(PLACES, region) ?? 'globe';
}

export function ScholarshipEmblem({ scholarship, className = 'h-10 w-10' }: { scholarship: Source; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect width="48" height="48" rx="6" fill={TONE.bg} />
      {/* Drawn a little smaller than the tile so nothing touches its edge. */}
      <g transform="translate(24 24) scale(.88) translate(-24 -24)">{DRAWINGS[pick(scholarship)](TONE)}</g>
    </svg>
  );
}
