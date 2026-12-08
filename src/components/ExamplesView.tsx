import React, { useMemo, useState } from 'react';
import { Play, Code2 } from 'lucide-react';
import { DZAIR_EXAMPLES, DzairExample } from '../lang/examples';

interface ExamplesViewProps {
  onSelectExample: (example: DzairExample, autoRun: boolean) => void;
}

const CATEGORIES: ('الكل' | DzairExample['category'])[] = [
  'الكل',
  'أساسيات',
  'رسوميات',
  'خوارزميات',
  'تفاعلي',
  'دارجة لاتينية',
];

export const ExamplesView: React.FC<ExamplesViewProps> = ({ onSelectExample }) => {
  const [category, setCategory] = useState<'الكل' | DzairExample['category']>('الكل');

  const filtered = useMemo(() => {
    if (category === 'الكل') return DZAIR_EXAMPLES;
    return DZAIR_EXAMPLES.filter((ex) => ex.category === category);
  }, [category]);

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 text-balance">
            أمثلة تطبيقية بلغة نفحة
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            اختر برنامجاً جاهزاً لفتحه مباشرة في بيئة العمل وتجربة تشغيله أو التعديل عليه.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((ex) => {
          const previewLines = ex.code.trim().split('\n').slice(0, 7).join('\n');
          return (
            <div
              key={ex.id}
              className="flex flex-col justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C26] p-5 transition-colors hover:border-emerald-600/50 dark:hover:border-emerald-500/50"
            >
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{ex.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ex.dir === 'rtl' ? 'عربي' : 'لاتيني'}</span>
                </div>
                <h2 className="mt-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                  {ex.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {ex.description}
                </p>

                <pre
                  dir={ex.dir}
                  className="mt-4 overflow-hidden rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1117] p-3 font-mono text-xs leading-5 text-slate-700 dark:text-slate-300 max-h-40"
                >
                  {previewLines}
                </pre>
              </div>

              <div className="mt-4 flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/70">
                <button
                  type="button"
                  onClick={() => onSelectExample(ex, true)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-3 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>فتح وتشغيل</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectExample(ex, false)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>معاينة</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
