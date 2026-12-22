import React, { useState } from 'react';
import { X } from 'lucide-react';

interface Props {
  id: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
  suggestions: string[];
}

const MAX_TAGS = 15;

/** A list of short texts. Enter, a comma or leaving the field adds what was typed. */
export function TagInput({ id, values, onChange, placeholder, suggestions }: Props) {
  const [text, setText] = useState('');
  const has = (value: string, list: string[]) => list.some((item) => item.toLocaleLowerCase('vi') === value.toLocaleLowerCase('vi'));
  const add = (typed: string) => {
    const next = [...values];
    for (const part of typed.split(',')) {
      const value = part.trim().replace(/\s+/g, ' ').slice(0, 80);
      if (value && !has(value, next) && next.length < MAX_TAGS) next.push(value);
    }
    if (next.length !== values.length) onChange(next);
    setText('');
  };

  return (
    <div className="mt-1">
      {values.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {values.map((value) => (
            <li key={value} className="inline-flex items-center gap-1 rounded-md border border-oxford-200 bg-oxford-50 py-0.5 pl-2 pr-1 text-[12px] font-medium text-oxford-800">
              {value}
              <button type="button" aria-label={`Bỏ ${value}`} onClick={() => onChange(values.filter((item) => item !== value))} className="rounded p-0.5 hover:bg-oxford-100">
                <X className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          id={id}
          list={`${id}-options`}
          value={text}
          maxLength={200}
          disabled={values.length >= MAX_TAGS}
          placeholder={values.length >= MAX_TAGS ? `Tối đa ${MAX_TAGS} mục` : placeholder}
          onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setText(e.target.value))}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); add(text); } }}
          onBlur={() => add(text)}
          className="w-full min-w-0 rounded-lg border border-ink-300 bg-white px-3 py-2 text-[13px] focus:border-oxford-500 focus:outline-none"
        />
        <button type="button" onClick={() => add(text)} className="shrink-0 rounded-lg border border-ink-300 bg-white px-3 text-[12.5px] font-medium text-ink-800 hover:bg-ink-50">Thêm</button>
      </div>
      <datalist id={`${id}-options`}>
        {suggestions.filter((item) => !has(item, values)).map((item) => <option key={item} value={item} />)}
      </datalist>
    </div>
  );
}
