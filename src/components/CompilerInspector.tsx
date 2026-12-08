import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronLeft } from 'lucide-react';
import { tokenize, LexerError } from '../lang/lexer';
import { parse, ParseError } from '../lang/parser';
import { countAstNodes } from '../lang/interpreter';
import { Token, TokenType } from '../lang/tokens';

interface CompilerInspectorProps {
  code: string;
}

const TOKEN_LABELS: Partial<Record<TokenType, string>> = {
  [TokenType.NUMBER]: 'رقم',
  [TokenType.STRING]: 'نص',
  [TokenType.IDENT]: 'معرّف',
  [TokenType.KW_VAR]: 'تعريف متغير',
  [TokenType.KW_CONST]: 'تعريف ثابت',
  [TokenType.KW_FUNC]: 'تعريف خدمة',
  [TokenType.KW_RETURN]: 'إرجاع',
  [TokenType.KW_IF]: 'شرط لوكان',
  [TokenType.KW_ELIF]: 'شرط ولا لوكان',
  [TokenType.KW_ELSE]: 'وإلا',
  [TokenType.KW_WHILE]: 'حلقة مدام',
  [TokenType.KW_REPEAT]: 'حلقة عاود',
  [TokenType.KW_TIMES]: 'مرات',
  [TokenType.KW_FOR]: 'حلقة لكل',
  [TokenType.KW_FROM]: 'من',
  [TokenType.KW_TO]: 'إلى',
  [TokenType.KW_STEP]: 'بخطوة',
  [TokenType.KW_IN]: 'في',
  [TokenType.KW_BREAK]: 'توقف',
  [TokenType.KW_CONTINUE]: 'استمرار',
  [TokenType.KW_TRUE]: 'منطقي (صح)',
  [TokenType.KW_FALSE]: 'منطقي (غلط)',
  [TokenType.KW_NULL]: 'فارغ (والو)',
  [TokenType.KW_AND]: 'ربط منطقي (و)',
  [TokenType.KW_OR]: 'ربط منطقي (أو)',
  [TokenType.KW_NOT]: 'نفي منطقي',
  [TokenType.EOF]: 'نهاية الملف',
};

const AstNodeView: React.FC<{ label: string; data: unknown; depth?: number }> = ({
  label,
  data,
  depth = 0,
}) => {
  const [open, setOpen] = useState(depth < 2);

  if (data === null || data === undefined || typeof data !== 'object') {
    return (
      <div className="flex items-baseline gap-2 py-0.5 text-xs font-mono">
        <span className="text-slate-500 dark:text-slate-400">{label}:</span>
        <span className="text-amber-700 dark:text-amber-300">
          {typeof data === 'string' ? `"${data}"` : String(data)}
        </span>
      </div>
    );
  }

  const isArray = Array.isArray(data);
  const entries = Object.entries(data);

  return (
    <div className="py-0.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-xs font-mono text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        ) : (
          <ChevronLeft className="h-3.5 w-3.5 text-slate-400" />
        )}
        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
          {label}
        </span>
        <span className="text-slate-400">
          {isArray ? `[${entries.length}]` : (data as { type?: string }).type || `{${entries.length}}`}
        </span>
      </button>
      {open && (
        <div className="mr-4 border-r border-slate-200 dark:border-slate-800 pr-3 mt-0.5">
          {entries.map(([k, v]) => (
            <AstNodeView key={k} label={k} data={v} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
};

export const CompilerInspector: React.FC<CompilerInspectorProps> = ({ code }) => {
  const [tab, setTab] = useState<'tokens' | 'ast'>('tokens');

  const analysis = useMemo(() => {
    let tokens: Token[] = [];
    let ast = null;
    let error: string | null = null;

    try {
      tokens = tokenize(code);
      ast = parse(tokens);
    } catch (err) {
      if (err instanceof LexerError || err instanceof ParseError) {
        error = err.message;
      } else {
        error = String(err);
      }
    }

    return {
      tokens: tokens.filter((t) => t.type !== TokenType.EOF),
      ast,
      astCount: ast ? countAstNodes(ast) : 0,
      error,
    };
  }, [code]);

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-8">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 text-balance">
              محلل الشيفرة وشجرة البنية (Lexer & AST)
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              معاينة حية لكيفية تفكيك المفسر لشيفرتك الحالية إلى رموز معجمية وشجرة نحو مجردة.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 self-start">
            <button
              type="button"
              onClick={() => setTab('tokens')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === 'tokens'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              تدفق الرموز ({analysis.tokens.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('ast')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === 'ast'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              شجرة البنية ({analysis.astCount})
            </button>
          </div>
        </div>

        {/* Summary Metrics Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C26] p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">حالة التحليل النحوي</div>
            <div className="mt-1.5 flex items-center gap-2 text-sm font-semibold">
              {analysis.error ? (
                <>
                  <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
                  <span className="text-red-700 dark:text-red-400">يوجد خطأ نحوي</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span className="text-emerald-800 dark:text-emerald-300">بنية صالحة</span>
                </>
              )}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C26] p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">عدد الرموز المعجمية</div>
            <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {analysis.tokens.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C26] p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">عقد شجرة البنية (AST)</div>
            <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {analysis.astCount}
            </div>
          </div>
        </div>

        {analysis.error && (
          <div className="flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-800 dark:text-red-300">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{analysis.error}</span>
          </div>
        )}

        {tab === 'tokens' ? (
          <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C26]">
            <div className="overflow-x-auto max-h-[540px]">
              <table className="w-full text-right text-sm">
                <thead className="sticky top-0 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E151E] text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">#</th>
                    <th className="py-2.5 px-4 font-medium">الموقع</th>
                    <th className="py-2.5 px-4 font-medium">التصنيف</th>
                    <th className="py-2.5 px-4 font-medium">الرمز التقني</th>
                    <th className="py-2.5 px-4 font-medium">النص في الشيفرة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {analysis.tokens.map((tok, i) => (
                    <tr
                      key={`${tok.line}-${tok.column}-${i}`}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2 px-4 font-mono text-xs text-slate-400 tabular-nums">
                        {i + 1}
                      </td>
                      <td className="py-2 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {tok.line}:{tok.column}
                      </td>
                      <td className="py-2 px-4 text-xs text-slate-700 dark:text-slate-300">
                        {TOKEN_LABELS[tok.type] || 'عامل / فاصل'}
                      </td>
                      <td className="py-2 px-4 font-mono text-xs text-emerald-700 dark:text-emerald-400">
                        {tok.type}
                      </td>
                      <td className="py-2 px-4 font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                        {tok.lexeme}
                      </td>
                    </tr>
                  ))}
                  {analysis.tokens.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                        المحرر فارغ حالياً — اكتب شيفرة في بيئة العمل لعرض الرموز المعجمية.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C26] p-5 overflow-auto max-h-[540px]">
            {analysis.ast ? (
              <AstNodeView label="البرنامج (Program)" data={analysis.ast} />
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                تعذر بناء شجرة البنية بسبب خطأ نحوي في الشيفرة. صحح الخطأ أعلاه لتظهر الشجرة.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
