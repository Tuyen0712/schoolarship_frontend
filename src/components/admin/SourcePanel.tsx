import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Search, X } from 'lucide-react';
import type { ConditionNode } from '../../api/client';

/**
 * The text chosen from the source, beside the rules. Every sentence a rule quotes is tinted; the one being
 * looked at is marked strongly, with the sentences around it in view, so an "except" or "or" next to it is seen.
 * Untinted text is text no rule uses.
 *
 * Anything on the page can ask to show a quote: window.dispatchEvent(new CustomEvent(SHOW_QUOTE, { detail: { quote, ruleId } })).
 */
export const SHOW_QUOTE = 'scholarlens:show-quote';
export const showQuote = (quote: string, ruleId?: string) => window.dispatchEvent(new CustomEvent(SHOW_QUOTE, { detail: { quote, ruleId } }));

type Rule = Extract<ConditionNode, { kind: 'rule' }>;
interface Span { start: number; end: number; ruleIds: string[] }

function rulesOf(node: ConditionNode): Rule[] {
  return node.kind === 'rule' ? [node] : node.kind === 'group' ? node.members.flatMap(rulesOf) : [];
}

/**
 * The PDF text and the quote can differ in small ways: line breaks, "; " where two lines were joined,
 * "long- term" for "long-term", letter case. Compare without those, then map the match back to the original text.
 */
function normalized(text: string) {
  let out = '';
  const at: number[] = [];
  let space = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (/[\s;]/.test(char)) {
      if (out && !space) { out += ' '; at.push(index); }
      space = true;
      continue;
    }
    if (space && char !== '-' && out.endsWith('- ') && /\w/.test(out[out.length - 3] ?? '')) {
      out = out.slice(0, -1); at.pop(); // "long- term" -> "long-term"
    }
    space = false;
    out += char.toLowerCase();
    at.push(index);
  }
  return { text: out.trimEnd(), at };
}

export function findQuote(document: string, quote: string, prepared?: ReturnType<typeof normalized>): [number, number] | null {
  const clean = quote.trim().replace(/^["“”']+|["“”']+$/g, '').replace(/\.\.\.$|…$/, '').trim();
  if (clean.length < 4) return null;
  const exact = document.indexOf(clean);
  if (exact >= 0) return [exact, exact + clean.length];
  const doc = prepared ?? normalized(document);
  const wanted = normalized(clean).text;
  const found = doc.text.indexOf(wanted);
  if (found < 0) return null;
  return [doc.at[found], doc.at[found + wanted.length - 1] + 1];
}

export function SourcePanel({ document, tree }: { document: string; tree: ConditionNode }) {
  const rules = useMemo(() => rulesOf(tree), [tree]);
  const prepared = useMemo(() => normalized(document), [document]);
  const spans = useMemo(() => {
    const list: Span[] = [];
    for (const rule of rules) {
      const found = findQuote(document, rule.quote, prepared);
      if (found) list.push({ start: found[0], end: found[1], ruleIds: [rule.id] });
    }
    return list;
  }, [document, rules, prepared]);
  const missing = useMemo(() => rules.filter((rule) => !findQuote(document, rule.quote, prepared)), [rules, document, prepared]);
  const [active, setActive] = useState<{ start: number; end: number; ruleId?: string } | null>(null);
  const [notFound, setNotFound] = useState('');
  const [query, setQuery] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);

  // Cut the text at every span edge, so overlapping quotes still show which rules use each piece.
  const pieces = useMemo(() => {
    const edges = new Set([0, document.length]);
    const marks = [...spans];
    if (active) marks.push({ start: active.start, end: active.end, ruleIds: [] });
    let searchHits: [number, number][] = [];
    if (query.trim().length >= 3) {
      const needle = query.trim().toLowerCase();
      const lower = document.toLowerCase();
      for (let at = lower.indexOf(needle); at >= 0 && searchHits.length < 200; at = lower.indexOf(needle, at + needle.length)) searchHits.push([at, at + needle.length]);
    }
    for (const mark of marks) { edges.add(mark.start); edges.add(mark.end); }
    for (const [start, end] of searchHits) { edges.add(start); edges.add(end); }
    const sorted = [...edges].sort((a, b) => a - b);
    return sorted.slice(0, -1).map((start, index) => {
      const end = sorted[index + 1];
      const ruleIds = spans.filter((span) => span.start <= start && span.end >= end).flatMap((span) => span.ruleIds);
      const isActive = !!active && active.start <= start && active.end >= end;
      const hit = searchHits.some(([from, to]) => from <= start && to >= end);
      return { start, end, text: document.slice(start, end), ruleIds, isActive, hit };
    });
  }, [document, spans, active, query]);

  useEffect(() => {
    const listener = (event: Event) => {
      const { quote, ruleId } = (event as CustomEvent<{ quote: string; ruleId?: string }>).detail;
      const found = findQuote(document, quote, prepared);
      if (!found) { setActive(null); setNotFound(quote); return; }
      setNotFound('');
      setActive({ start: found[0], end: found[1], ruleId });
    };
    window.addEventListener(SHOW_QUOTE, listener);
    return () => window.removeEventListener(SHOW_QUOTE, listener);
  }, [document, prepared]);

  // Bring the marked sentence to the middle of the panel, and the panel into view if the page was scrolled away.
  useEffect(() => {
    if (!active && !notFound) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    const rect = panel.current?.getBoundingClientRect();
    if (rect && (rect.bottom < 80 || rect.top > window.innerHeight - 80)) panel.current?.scrollIntoView({ block: 'start', behavior: motion });
    const mark = box.current?.querySelector('[data-active="true"]') as HTMLElement | null;
    if (mark && box.current) box.current.scrollTo({ top: mark.offsetTop - box.current.clientHeight / 3, behavior: motion });
  }, [active, notFound]);

  const jumpToRule = (ruleId: string) => {
    const target = window.document.getElementById(`admin-rule-${ruleId}`);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const hits = pieces.filter((piece) => piece.hit).length;

  return (
    <aside ref={panel} aria-label="Văn bản nguồn" className="scroll-mt-20 rounded-xl border border-ink-200 bg-white lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100vh-6rem)] lg:flex-col">
      <div className="border-b border-ink-100 px-4 py-3">
        <div className="flex items-center gap-2 text-[13.5px] font-semibold text-ink-900"><FileText className="h-4 w-4 text-ink-500" /> Văn bản nguồn</div>
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-ink-500">
          <span className="inline-flex items-center gap-1"><span className="h-3 w-5 rounded-sm bg-violet-100" /> câu đã có luật (bấm để tới luật)</span>
          <span className="inline-flex items-center gap-1"><span className="h-3 w-5 rounded-sm bg-amber-200 ring-1 ring-amber-400" /> câu đang xem</span>
          <span>chữ thường: chưa luật nào dùng</span>
        </div>
        <label className="relative mt-2 block">
          <span className="sr-only">Tìm trong văn bản nguồn</span>
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-ink-400" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm trong nguồn: except, or, trừ khi…"
            className="w-full rounded-md border border-ink-200 py-1.5 pl-8 pr-16 text-[12.5px] focus:outline-none focus:ring-2 focus:ring-oxford-500" />
          {query.trim().length >= 3 && <span className="absolute right-2.5 top-1.5 text-[11.5px] text-ink-400">{hits} chỗ</span>}
        </label>
        {active?.ruleId && <div className="mt-2 flex items-center justify-between gap-2 rounded-md bg-amber-50 px-2.5 py-1.5 text-[12px] text-amber-900">
          <span>Đang xem câu nguồn của <b className="font-mono">{active.ruleId}</b>. Đọc cả câu trước và sau để thấy ngoại lệ.</span>
          <button type="button" onClick={() => setActive(null)} aria-label="Bỏ đánh dấu" className="rounded p-0.5 hover:bg-amber-100"><X className="h-3.5 w-3.5" /></button>
        </div>}
        {notFound && <p className="mt-2 rounded-md bg-rose-50 px-2.5 py-1.5 text-[12px] text-rose-800">Không tìm thấy câu này trong văn bản nguồn: "{notFound.length > 120 ? `${notFound.slice(0, 120)}…` : notFound}". Câu trích có thể đã bị diễn đạt lại.</p>}
      </div>
      <div ref={box} className="relative min-h-0 flex-1 overflow-auto px-4 py-3 max-lg:max-h-[480px]">
        <p className="whitespace-pre-wrap break-words text-[12.5px] leading-[1.75] text-ink-700">
          {pieces.map((piece) => {
            if (!piece.ruleIds.length && !piece.isActive && !piece.hit) return <React.Fragment key={piece.start}>{piece.text}</React.Fragment>;
            const tone = piece.isActive ? 'bg-amber-200 ring-1 ring-amber-400 text-ink-900' : piece.hit ? 'bg-sky-100 text-ink-900' : 'bg-violet-100/80 text-ink-900 hover:bg-violet-200';
            return piece.ruleIds.length
              ? <mark key={piece.start} data-active={piece.isActive || undefined} title={`Luật: ${piece.ruleIds.join(', ')}`}
                  onClick={() => { setActive({ start: piece.start, end: piece.end, ruleId: piece.ruleIds[0] }); jumpToRule(piece.ruleIds[0]); }}
                  className={`cursor-pointer rounded-sm px-0.5 ${tone}`}>{piece.text}</mark>
              : <mark key={piece.start} data-active={piece.isActive || undefined} className={`rounded-sm px-0.5 ${tone}`}>{piece.text}</mark>;
          })}
        </p>
      </div>
      {missing.length > 0 && <div className="border-t border-ink-100 px-4 py-2.5 text-[12px] text-rose-800">
        {missing.length} luật có câu trích không tìm thấy trong nguồn: <span className="font-mono">{missing.map((rule) => rule.id).join(', ')}</span>
      </div>}
    </aside>
  );
}
