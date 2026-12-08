import React, { useMemo, useState } from 'react';
import { ArrowUpLeft, Search } from 'lucide-react';
import { DZAIR_REFERENCE, DocItem } from '../lang/reference';
import { ALGERIA_WILAYAS } from '../lang/wilayas';

interface ReferenceViewProps {
  onTrySnippet: (code: string) => void;
}

const CATEGORIES: ('الكل' | DocItem['category'])[] = [
  'الكل',
  'كلمات مفتاحية',
  'حلقات وشروط',
  'الدوال والمكتبة',
  'لوحة الرسم',
];

export const ReferenceView: React.FC<ReferenceViewProps> = ({ onTrySnippet }) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'الكل' | DocItem['category']>('الكل');
  const [wilayaSearch, setWilayaSearch] = useState('');

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DZAIR_REFERENCE.filter((item) => {
      if (category !== 'الكل' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.arabicSyntax.toLowerCase().includes(q) ||
        item.latinSyntax.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  const filteredWilayas = useMemo(() => {
    const q = wilayaSearch.trim().toLowerCase();
    if (!q) return ALGERIA_WILAYAS.slice(0, 12);
    return ALGERIA_WILAYAS.filter(
      (w) =>
        String(w.code).includes(q) ||
        w.ar.includes(wilayaSearch.trim()) ||
        w.latin.toLowerCase().includes(q) ||
        w.region.includes(wilayaSearch.trim())
    );
  }, [wilayaSearch]);

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-8">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 text-balance">
              دليل لغة نفحة والمرجع الشامل
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              تدعم لغة نفحة الكتابة بالدارجة العربية والأحرف اللاتينية جنباً إلى جنب، مع مكتبة مدمجة للولايات الجزائرية والرسوميات.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ابحث عن كلمة مفتاحية أو دالة..."
                className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C26] py-2 pr-9 pl-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 self-start">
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

        {/* Docs Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredDocs.map((item) => (
            <div
              key={item.title}
              className="flex flex-col justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C26] p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{item.category}</span>
                  <span dir="ltr" className="font-mono text-slate-500 dark:text-slate-400">
                    {item.latinSyntax}
                  </span>
                </div>
                <h2 className="mt-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                  {item.title}
                </h2>
                <div className="mt-1 font-mono text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {item.arabicSyntax}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.summary}
                </p>
                <pre
                  dir="rtl"
                  className="mt-3 overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1117] p-3 font-mono text-xs leading-6 text-slate-800 dark:text-slate-200"
                >
                  {item.snippet}
                </pre>
              </div>
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => onTrySnippet(item.snippet)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:border-emerald-600 transition-colors whitespace-nowrap"
                >
                  <span>جرب في المحرر</span>
                  <ArrowUpLeft className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Built-in 58 Wilayas Explorer */}
        <div className="mt-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C26] p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                قاموس الولايات الجزائرية المدمج (58 ولاية)
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                يمكنك استدعاء أي ولاية مباشرة داخل الشيفرة عبر الدالة{' '}
                <code className="font-mono text-emerald-700 dark:text-emerald-400">ولاية(رقم_أو_اسم)</code>
              </p>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={wilayaSearch}
                onChange={(e) => setWilayaSearch(e.target.value)}
                placeholder="ابحث بالرقم أو اسم الولاية..."
                className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] py-2 pr-9 pl-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {filteredWilayas.map((w) => (
              <button
                key={w.code}
                type="button"
                onClick={() =>
                  onTrySnippet(
                    `دير الولاية = ولاية(${w.code})\nاكتب("ولاية رقم", الولاية.الرقم, ":", الولاية.الاسم)\nاكتب("الاسم اللاتيني:", الولاية.اللاتيني)\nاكتب("المنطقة:", الولاية.المنطقة)`
                  )
                }
                className="flex flex-col items-start rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E151E] p-3 text-right hover:border-emerald-600 dark:hover:border-emerald-500 transition-colors"
              >
                <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {String(w.code).padStart(2, '0')}
                </span>
                <span className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {w.ar}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {w.region}
                </span>
              </button>
            ))}
          </div>
          {!wilayaSearch && (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              تظهر أول 12 ولاية افتراضياً — استعمل مربع البحث أعلاه للوصول إلى جميع الولايات الـ 58، أو اضغط على أي بطاقة لتجربتها في المحرر.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
