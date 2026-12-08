import React, { useMemo, useRef } from 'react';
import { KEYWORDS } from '../lang/tokens';

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  dir: 'rtl' | 'ltr';
  errorLine?: number | null;
  onRunShortcut?: () => void;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
}

const BUILTIN_NAMES = new Set([
  'اكتب', 'kteb', 'affichi', 'اطبع',
  'اقرا', 'aqra', 'saqsi',
  'طول', 'toul', 'زيد', 'zid', 'نحي', 'na7i',
  'مجموع', 'majmou3', 'ترتيب', 'tartib', 'اخلط', 'ekhlet',
  'كبير', 'kbir', 'صغير', 'sghir', 'قسم', 'qasem',
  'نص', 'nas', 'رقم', 'raqm', 'نوع', 'naw3',
  'عشوائي', '3achwa2i', 'جذر', 'jadhr', 'قرب', 'qareb',
  'أرضية', 'ard', 'مطلق', 'moutlaq', 'جيب', 'sin', 'تجيب', 'cos', 'باي', 'pi',
  'ولاية', 'wilaya', 'عملة', 'dinars', 'dzd', 'تاريخ_اليوم', 'tarikh',
  'امسح_اللوحة', 'emsa7', 'لون', 'loun', 'سمك_الخط', 'somk',
  'ارسم_مستطيل', 'mostatil', 'ارسم_دائرة', 'da2ira', 'ارسم_خط', 'khat',
  'ارسم_نجمة', 'nejma', 'ارسم_هلال', 'hilal', 'ارسم_نص', 'nas_rasm',
]);

interface HighlightSegment {
  text: string;
  kind: 'plain' | 'comment' | 'string' | 'number' | 'keyword' | 'builtin' | 'operator';
}

function tokenizeLineForHighlight(line: string, inBlockComment: boolean): {
  segments: HighlightSegment[];
  endsInBlockComment: boolean;
} {
  const segments: HighlightSegment[] = [];
  let i = 0;
  let blockComment = inBlockComment;

  const pushSeg = (text: string, kind: HighlightSegment['kind']) => {
    if (!text) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.kind === kind) {
      prev.text += text;
    } else {
      segments.push({ text, kind });
    }
  };

  while (i < line.length) {
    if (blockComment) {
      const endIdx = line.indexOf('*/', i);
      if (endIdx === -1) {
        pushSeg(line.slice(i), 'comment');
        i = line.length;
      } else {
        pushSeg(line.slice(i, endIdx + 2), 'comment');
        i = endIdx + 2;
        blockComment = false;
      }
      continue;
    }

    const ch = line[i];

    // Single-line comment
    if (ch === '#' || (ch === '/' && line[i + 1] === '/')) {
      pushSeg(line.slice(i), 'comment');
      break;
    }

    // Multi-line comment start
    if (ch === '/' && line[i + 1] === '*') {
      blockComment = true;
      pushSeg('/*', 'comment');
      i += 2;
      continue;
    }

    // String
    if (ch === '"' || ch === "'" || ch === '«') {
      const closing = ch === '«' ? '»' : ch;
      let j = i + 1;
      while (j < line.length && line[j] !== closing) {
        if (line[j] === '\\') j += 2;
        else j++;
      }
      if (j < line.length) j++;
      pushSeg(line.slice(i, j), 'string');
      i = j;
      continue;
    }

    // Arabizi starting with 3 or 7
    if ((ch === '3' || ch === '7') && /[a-zA-Z]/.test(line[i + 1] ?? '')) {
      let j = i + 1;
      while (j < line.length && /[a-zA-Z0-9_]/.test(line[j])) j++;
      const word = line.slice(i, j);
      const lower = word.toLowerCase();
      if (lower in KEYWORDS) pushSeg(word, 'keyword');
      else if (BUILTIN_NAMES.has(lower)) pushSeg(word, 'builtin');
      else pushSeg(word, 'plain');
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9٠-٩]/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[0-9٠-٩.]/.test(line[j])) j++;
      pushSeg(line.slice(i, j), 'number');
      i = j;
      continue;
    }

    // Words (Arabic or Latin)
    if (/[a-zA-Z_\u0621-\u064A\u066E-\u06D3\u0671]/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[a-zA-Z0-9_٠-٩\u0621-\u064A\u066E-\u06D3\u0671]/.test(line[j])) {
        j++;
      }
      const word = line.slice(i, j);
      const lower = word.toLowerCase();
      if (word in KEYWORDS || lower in KEYWORDS) {
        pushSeg(word, 'keyword');
      } else if (BUILTIN_NAMES.has(word) || BUILTIN_NAMES.has(lower)) {
        pushSeg(word, 'builtin');
      } else {
        pushSeg(word, 'plain');
      }
      i = j;
      continue;
    }

    // Operators
    if ('+-*/%=<>!&|'.includes(ch)) {
      pushSeg(ch, 'operator');
      i++;
      continue;
    }

    pushSeg(ch, 'plain');
    i++;
  }

  return { segments, endsInBlockComment: blockComment };
}

const SEGMENT_CLASS: Record<HighlightSegment['kind'], string> = {
  plain: 'text-slate-900 dark:text-slate-100',
  comment: 'text-slate-400 dark:text-slate-500 italic',
  string: 'text-amber-700 dark:text-amber-300',
  number: 'text-sky-700 dark:text-sky-300',
  keyword: 'text-emerald-700 dark:text-emerald-400 font-semibold',
  builtin: 'text-teal-700 dark:text-teal-300 font-medium',
  operator: 'text-rose-600 dark:text-rose-400',
};

export const CodeEditor: React.FC<CodeEditorProps> = ({
  value,
  onChange,
  dir,
  errorLine,
  onRunShortcut,
  textareaRef: externalRef,
}) => {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = externalRef ?? internalRef;
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const lines = useMemo(() => value.split('\n'), [value]);

  const highlightedLines = useMemo(() => {
    let inBlock = false;
    return lines.map((line) => {
      const res = tokenizeLineForHighlight(line, inBlock);
      inBlock = res.endsInBlockComment;
      return res.segments;
    });
  }, [lines]);

  const handleScroll = () => {
    if (!textareaRef.current) return;
    const { scrollTop, scrollLeft } = textareaRef.current;
    if (preRef.current) {
      preRef.current.scrollTop = scrollTop;
      preRef.current.scrollLeft = scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onRunShortcut?.();
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const updated = value.slice(0, start) + '  ' + value.slice(end);
      onChange(updated);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    }
  };

  return (
    <div
      dir="ltr"
      className="relative flex h-full min-h-[420px] overflow-hidden bg-white dark:bg-[#0E151E] font-mono text-sm leading-6"
    >
      {/* Line numbers gutter (always LTR-aligned numbers on the left edge) */}
      <div
        ref={gutterRef}
        aria-hidden="true"
        className="w-12 shrink-0 select-none overflow-hidden border-r border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B1117] py-4 text-right text-xs text-slate-400 dark:text-slate-500 tabular-nums"
      >
        {lines.map((_, idx) => {
          const lineNum = idx + 1;
          const isErr = errorLine === lineNum;
          return (
            <div
              key={lineNum}
              className={`h-6 px-2.5 leading-6 ${
                isErr
                  ? 'bg-red-500/15 text-red-600 dark:text-red-400 font-semibold'
                  : ''
              }`}
            >
              {lineNum}
            </div>
          );
        })}
      </div>

      {/* Synchronized Highlight Layer + Editable Textarea */}
      <div className="relative flex-1 overflow-hidden">
        <pre
          ref={preRef}
          dir={dir}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre p-4 font-mono text-sm leading-6"
        >
          {highlightedLines.map((segs, idx) => {
            const lineNum = idx + 1;
            const isErr = errorLine === lineNum;
            return (
              <div
                key={lineNum}
                className={`min-h-6 ${
                  isErr ? 'bg-red-500/10 rounded-sm' : ''
                }`}
              >
                {segs.length === 0 ? (
                  <span>{' '}</span>
                ) : (
                  segs.map((seg, sIdx) => (
                    <span key={sIdx} className={SEGMENT_CLASS[seg.kind]}>
                      {seg.text}
                    </span>
                  ))
                )}
              </div>
            );
          })}
        </pre>

        <textarea
          ref={textareaRef}
          dir={dir}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label="محرر شيفرة لغة نفحة"
          className="code-editor relative z-10 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent p-4 font-mono text-sm leading-6 text-transparent caret-emerald-600 dark:caret-emerald-400 focus:outline-none"
        />
      </div>
    </div>
  );
};
