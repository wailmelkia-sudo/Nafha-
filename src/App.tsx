import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  AlertCircle,
  BookOpen,
  Check,
  Cloud,
  Eraser,
  FolderOpen,
  FolderPlus,
  Moon,
  Play,
  Save,
  Send,
  Square,
  Sun,
  Terminal,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import { CodeEditor } from './components/CodeEditor';
import { CanvasStage } from './components/CanvasStage';
import { ExamplesView } from './components/ExamplesView';
import { ReferenceView } from './components/ReferenceView';
import { CompilerInspector } from './components/CompilerInspector';
import { AuthModal } from './components/AuthModal';
import { DZAIR_EXAMPLES, DzairExample } from './lang/examples';
import { LexerError, tokenize } from './lang/lexer';
import { ParseError, parse } from './lang/parser';
import {
  CanvasCommand,
  ExecutionResult,
  RuntimeError,
  interpret,
} from './lang/interpreter';
import {
  CloudScriptRecord,
  auth,
  deleteCloudScript,
  fetchUserScripts,
  saveCloudScript,
  syncUserProfile,
} from './firebase';

type ActivePage = 'workspace' | 'examples' | 'reference' | 'inspector' | 'account';
type OutputTab = 'console' | 'canvas' | 'memory';

interface SavedScript {
  id: string;
  name: string;
  code: string;
  dir: 'rtl' | 'ltr';
  updatedAt: number;
  source?: 'local' | 'cloud';
}

const STORAGE_SCRIPTS_KEY = 'nafha_saved_scripts_v1';
const STORAGE_THEME_KEY = 'nafha_theme_v1';

const QUICK_KEYWORDS: { label: string; insert: string }[] = [
  { label: 'دير', insert: 'دير متغير = ' },
  { label: 'اكتب', insert: 'اكتب("")' },
  { label: 'لوكان', insert: 'لوكان شرط {\n  \n}' },
  { label: 'ولا', insert: 'ولا {\n  \n}' },
  { label: 'عاود', insert: 'عاود 3 مرات {\n  \n}' },
  { label: 'لكل', insert: 'لكل ر من 1 الى 5 {\n  \n}' },
  { label: 'مدام', insert: 'مدام شرط {\n  \n}' },
  { label: 'خدمة', insert: 'خدمة اسم(أ) {\n  رجع أ\n}' },
  { label: 'رجع', insert: 'رجع ' },
  { label: 'ولاية', insert: 'ولاية(16)' },
];

function downloadNafhaFile(fileName: string, content: string) {
  const safeBase =
    fileName
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '_')
      .replace(/\.naf$/i, '') || 'nafha_program';
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeBase}.naf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>('workspace');
  const [outputTab, setOutputTab] = useState<OutputTab>('console');

  // Theme management
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(STORAGE_THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  // Firebase Auth state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [cloudScripts, setCloudScripts] = useState<CloudScriptRecord[]>([]);
  const [cloudBusy, setCloudBusy] = useState(false);

  const loadCloudData = useCallback(async (activeUser: User) => {
    if (!activeUser.emailVerified) {
      setCloudScripts([]);
      return;
    }
    setCloudBusy(true);
    try {
      await syncUserProfile(activeUser);
      const docs = await fetchUserScripts(activeUser.uid);
      setCloudScripts(docs);
    } finally {
      setCloudBusy(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser && currentUser.emailVerified) {
        loadCloudData(currentUser).catch((err) => {
          console.error('Failed loading user cloud scripts:', err);
        });
      } else {
        setCloudScripts([]);
      }
    });
    return unsubscribe;
  }, [loadCloudData]);

  // Editor state
  const defaultExample = DZAIR_EXAMPLES[0];
  const [scriptTitle, setScriptTitle] = useState<string>(defaultExample.title);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [activeSavedSource, setActiveSavedSource] = useState<'local' | 'cloud' | null>(null);
  const [code, setCode] = useState<string>(defaultExample.code);
  const [editorDir, setEditorDir] = useState<'rtl' | 'ltr'>(defaultExample.dir);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Saved scripts in localStorage (always stored inside app locally too)
  const [savedScripts, setSavedScripts] = useState<SavedScript[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SCRIPTS_KEY);
      return raw ? (JSON.parse(raw) as SavedScript[]) : [];
    } catch {
      return [];
    }
  });
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [saveNameInput, setSaveNameInput] = useState('');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SCRIPTS_KEY, JSON.stringify(savedScripts));
    } catch {
      // ignore storage quota errors
    }
  }, [savedScripts]);

  // Execution state
  const [isRunning, setIsRunning] = useState(false);
  const [consoleLines, setConsoleLines] = useState<string[]>([]);
  const [canvasCommands, setCanvasCommands] = useState<CanvasCommand[]>([]);
  const [execError, setExecError] = useState<{ message: string; line: number | null } | null>(null);
  const [execResult, setExecResult] = useState<ExecutionResult | null>(null);

  // Interactive input (اقرا) state
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [promptInputValue, setPromptInputValue] = useState('');
  const inputResolverRef = useRef<((val: string) => void) | null>(null);
  const abortFlagRef = useRef(false);
  const promptInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (pendingPrompt !== null) {
      requestAnimationFrame(() => promptInputRef.current?.focus());
    }
  }, [pendingPrompt]);

  const stopExecution = useCallback(() => {
    abortFlagRef.current = true;
    if (inputResolverRef.current) {
      const resolve = inputResolverRef.current;
      inputResolverRef.current = null;
      setPendingPrompt(null);
      resolve('');
    }
  }, []);

  const runCode = useCallback(
    async (sourceOverride?: string, preferCanvasTab?: boolean) => {
      const sourceToRun = sourceOverride ?? code;
      abortFlagRef.current = false;
      setIsRunning(true);
      setConsoleLines([]);
      setCanvasCommands([]);
      setExecError(null);
      setExecResult(null);
      setPendingPrompt(null);

      if (preferCanvasTab) {
        setOutputTab('canvas');
      } else {
        setOutputTab('console');
      }

      const collectedCanvas: CanvasCommand[] = [];
      const collectedOutput: string[] = [];

      try {
        const tokens = tokenize(sourceToRun);
        const ast = parse(tokens);

        const result = await interpret(ast, {
          onOutput: (lineText) => {
            collectedOutput.push(lineText);
            setConsoleLines((prev) => [...prev, lineText]);
          },
          onInput: (promptText) => {
            return new Promise<string>((resolve) => {
              setOutputTab('console');
              setPendingPrompt(promptText);
              setPromptInputValue('');
              inputResolverRef.current = resolve;
            });
          },
          onCanvasCommand: (cmd) => {
            collectedCanvas.push(cmd);
            setCanvasCommands((prev) => [...prev, cmd]);
          },
          shouldAbort: () => abortFlagRef.current,
        });

        setExecResult(result);
        if (!preferCanvasTab && collectedCanvas.length > 0 && collectedOutput.length === 0) {
          setOutputTab('canvas');
        }
      } catch (err) {
        if (err instanceof LexerError || err instanceof ParseError) {
          setExecError({ message: err.message, line: err.line });
          setOutputTab('console');
        } else if (err instanceof RuntimeError) {
          setExecError({ message: err.message, line: err.line });
          setOutputTab('console');
        } else {
          setExecError({ message: String(err), line: null });
          setOutputTab('console');
        }
      } finally {
        setIsRunning(false);
        setPendingPrompt(null);
        inputResolverRef.current = null;
      }
    },
    [code]
  );

  const handleSubmitPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputResolverRef.current) return;
    const val = promptInputValue;
    const promptLabel = pendingPrompt;
    setConsoleLines((prev) => [...prev, `؟ ${promptLabel} ← ${val}`]);
    const resolve = inputResolverRef.current;
    inputResolverRef.current = null;
    setPendingPrompt(null);
    setPromptInputValue('');
    resolve(val);
  };

  const handleSelectExample = (ex: DzairExample, autoRun: boolean) => {
    stopExecution();
    setScriptTitle(ex.title);
    setActiveSavedId(null);
    setActiveSavedSource(null);
    setCode(ex.code);
    setEditorDir(ex.dir);
    setExecError(null);
    setActivePage('workspace');
    if (autoRun) {
      setTimeout(() => {
        runCode(ex.code, ex.preferCanvas);
      }, 20);
    } else {
      setConsoleLines([]);
      setCanvasCommands([]);
      setExecResult(null);
    }
  };

  const handleTrySnippet = (snippet: string) => {
    stopExecution();
    setScriptTitle('تجربة من الدليل');
    setActiveSavedId(null);
    setActiveSavedSource(null);
    setCode(snippet);
    setEditorDir('rtl');
    setExecError(null);
    setActivePage('workspace');
    setTimeout(() => {
      runCode(snippet, snippet.includes('ارسم_'));
    }, 20);
  };

  const insertKeywordAtCursor = (snippet: string) => {
    const el = editorRef.current;
    if (!el) {
      setCode((prev) => (prev ? `${prev}\n${snippet}` : snippet));
      return;
    }
    const start = el.selectionStart ?? code.length;
    const end = el.selectionEnd ?? code.length;
    const updated = code.slice(0, start) + snippet + code.slice(end);
    setCode(updated);
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = start + snippet.length;
    });
  };

  const showSaveToast = (msg: string) => {
    setSaveFeedback(msg);
    setTimeout(() => setSaveFeedback(null), 3200);
  };

  // Saves inside the app (local + cloud if verified) AND downloads .naf to phone/device files
  const executeSaveAll = async (targetName: string) => {
    const cleanName = targetName.trim() || scriptTitle || 'برنامج_نفحة';
    const localId =
      activeSavedSource === 'local' && activeSavedId
        ? activeSavedId
        : `naf_${Date.now()}`;

    // 1. Save inside phone/device files (.naf download)
    downloadNafhaFile(cleanName, code);

    // 2. Save inside the app (localStorage)
    setSavedScripts((prev) => {
      const exists = prev.some((s) => s.id === localId);
      if (exists) {
        return prev.map((s) =>
          s.id === localId
            ? { ...s, name: cleanName, code, dir: editorDir, updatedAt: Date.now() }
            : s
        );
      }
      return [
        {
          id: localId,
          name: cleanName,
          code,
          dir: editorDir,
          updatedAt: Date.now(),
          source: 'local',
        },
        ...prev,
      ];
    });

    // 3. Save to Firestore cloud if signed in & email verified
    if (authReady && user && user.emailVerified) {
      setCloudBusy(true);
      try {
        const cloudId = activeSavedSource === 'cloud' ? activeSavedId : null;
        const saved = await saveCloudScript(user.uid, cloudId, cleanName, code, editorDir);
        setCloudScripts((prev) => {
          const rest = prev.filter((item) => item.id !== saved.id);
          return [saved, ...rest];
        });
        setActiveSavedId(saved.id);
        setActiveSavedSource('cloud');
        setScriptTitle(cleanName);
        showSaveToast('تم الحفظ في الهاتف، داخل التطبيق، وفي حسابك السحابي');
      } finally {
        setCloudBusy(false);
      }
    } else {
      setActiveSavedId(localId);
      setActiveSavedSource('local');
      setScriptTitle(cleanName);
      showSaveToast('تم الحفظ في ملفات الهاتف وداخل التطبيق');
    }

    setShowSaveForm(false);
    setSaveNameInput('');
  };

  const handleSaveFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSaveAll(saveNameInput || scriptTitle).catch((err) => {
      console.error('Save error:', err);
    });
  };

  const handleSaveButtonClick = () => {
    if (activeSavedId) {
      executeSaveAll(scriptTitle).catch((err) => {
        console.error('Save error:', err);
      });
    } else {
      setSaveNameInput(scriptTitle);
      setShowSaveForm((v) => !v);
    }
  };

  const handleLoadSaved = (
    id: string,
    name: string,
    savedCode: string,
    dir: 'rtl' | 'ltr',
    source: 'local' | 'cloud'
  ) => {
    stopExecution();
    setActiveSavedId(id);
    setActiveSavedSource(source);
    setScriptTitle(name);
    setCode(savedCode);
    setEditorDir(dir);
    setExecError(null);
    setConsoleLines([]);
    setCanvasCommands([]);
    setExecResult(null);
  };

  const handleDeleteSaved = async () => {
    if (!activeSavedId) return;
    if (activeSavedSource === 'cloud' && user && user.emailVerified) {
      setCloudBusy(true);
      try {
        await deleteCloudScript(activeSavedId);
        setCloudScripts((prev) => prev.filter((s) => s.id !== activeSavedId));
      } finally {
        setCloudBusy(false);
      }
    } else {
      setSavedScripts((prev) => prev.filter((s) => s.id !== activeSavedId));
    }
    setActiveSavedId(null);
    setActiveSavedSource(null);
  };

  const handleOpenPhoneFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const cleanName = file.name.replace(/\.(naf|txt)$/i, '') || 'ملف مستورد';
      stopExecution();
      setActiveSavedId(null);
      setActiveSavedSource(null);
      setScriptTitle(cleanName);
      setCode(text);
      setEditorDir(/[\u0600-\u06FF]/.test(text) ? 'rtl' : 'ltr');
      setExecError(null);
      setConsoleLines([]);
      setCanvasCommands([]);
      setExecResult(null);
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleNewBlank = () => {
    stopExecution();
    setActiveSavedId(null);
    setActiveSavedSource(null);
    setScriptTitle('ملف جديد');
    setCode('# اكتب شيفرتك بلغة نفحة هنا\nدير الاسم = "الجزائر"\nاكتب("مرحبا يا", الاسم)\n');
    setEditorDir('rtl');
    setExecError(null);
    setConsoleLines([]);
    setCanvasCommands([]);
    setExecResult(null);
  };

  const lineCount = useMemo(() => code.split('\n').length, [code]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0B1117] dark:text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8, single row */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0E151E]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-8 px-4 sm:px-6 h-16">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActivePage('workspace')}
            className="text-xl font-bold tracking-tight text-slate-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
          >
            نفحة
          </button>

          {/* Zone 2: 4 clean single-line navigation links */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {(
              [
                { id: 'workspace', label: 'بيئة العمل' },
                { id: 'examples', label: 'أمثلة تطبيقية' },
                { id: 'reference', label: 'دليل اللغة' },
                { id: 'inspector', label: 'محلل الشيفرة' },
                { id: 'account', label: user ? 'حسابي' : 'تسجيل الدخول' },
              ] as { id: ActivePage; label: string }[]
            ).map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActivePage(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'border-emerald-700 dark:border-emerald-400 text-slate-900 dark:text-white font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {isRunning ? (
              <button
                type="button"
                onClick={stopExecution}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>إيقاف التشغيل</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setActivePage('workspace');
                  runCode();
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>تشغيل البرنامج</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile sub-nav for small screens */}
        <div className="flex md:hidden items-center gap-2 overflow-x-auto border-t border-slate-200 dark:border-slate-800 px-4 py-2">
          {(
            [
              { id: 'workspace', label: 'بيئة العمل' },
              { id: 'examples', label: 'أمثلة تطبيقية' },
              { id: 'reference', label: 'دليل اللغة' },
              { id: 'inspector', label: 'محلل الشيفرة' },
              { id: 'account', label: user ? 'حسابي' : 'تسجيل الدخول' },
            ] as { id: ActivePage; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActivePage(item.id)}
              className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                activePage === item.id
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activePage === 'workspace' && (
          <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-5 flex flex-col gap-4">
            {/* Workspace Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C26] px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="اختر مثالاً أو ملفاً محفوظاً"
                  value=""
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    if (val.startsWith('cloud:')) {
                      const id = val.slice(6);
                      const found = cloudScripts.find((c) => c.id === id);
                      if (found) handleLoadSaved(found.id, found.name, found.code, found.dir, 'cloud');
                      return;
                    }
                    if (val.startsWith('local:')) {
                      const id = val.slice(6);
                      const found = savedScripts.find((s) => s.id === id);
                      if (found) handleLoadSaved(found.id, found.name, found.code, found.dir, 'local');
                      return;
                    }
                    const ex = DZAIR_EXAMPLES.find((x) => x.id === val);
                    if (ex) handleSelectExample(ex, false);
                  }}
                  className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="">فتح مثال أو ملف محفوظ...</option>
                  {cloudScripts.length > 0 && (
                    <optgroup label="ملفاتي السحابية">
                      {cloudScripts.map((c) => (
                        <option key={c.id} value={`cloud:${c.id}`}>
                          {c.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {savedScripts.length > 0 && (
                    <optgroup label="ملفاتي المحفوظة في التطبيق">
                      {savedScripts.map((s) => (
                        <option key={s.id} value={`local:${s.id}`}>
                          {s.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="الأمثلة المدمجة">
                    {DZAIR_EXAMPLES.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title}
                      </option>
                    ))}
                  </optgroup>
                </select>

                <button
                  type="button"
                  onClick={handleNewBlank}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-600 transition-colors whitespace-nowrap shrink-0"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  <span>ملف جديد</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".naf,.txt"
                  onChange={handleOpenPhoneFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-600 transition-colors whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>فتح من الهاتف</span>
                </button>

                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={handleSaveButtonClick}
                  className="inline-flex items-center gap-1.5 rounded-md border border-emerald-700/30 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:border-emerald-600 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {saveFeedback ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>{activeSavedId ? 'حفظ التعديلات (.naf)' : 'حفظ الملف (.naf)'}</span>
                </button>

                {activeSavedId && (
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={handleDeleteSaved}
                    title="حذف الملف المحفوظ"
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>حذف</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Account / Sign-in Button */}
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:border-emerald-600 transition-colors whitespace-nowrap shrink-0"
                >
                  {user && user.emailVerified ? (
                    <Cloud className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <UserCircle2 className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                  )}
                  <span className="max-w-[140px] truncate">
                    {user ? user.displayName || user.email || 'حسابي' : 'تسجيل الدخول'}
                  </span>
                </button>

                {/* Editor Script Direction Segmented Control */}
                <div className="flex items-center rounded-md bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setEditorDir('rtl')}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      editorDir === 'rtl'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    عربي RTL
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorDir('ltr')}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      editorDir === 'ltr'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    لاتيني LTR
                  </button>
                </div>

                {/* Theme Toggle */}
                <button
                  type="button"
                  onClick={() => setIsDark((d) => !d)}
                  aria-label={isDark ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن'}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-600 transition-colors whitespace-nowrap shrink-0"
                >
                  {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                  <span>{isDark ? 'فاتح' : 'داكن'}</span>
                </button>
              </div>
            </div>

            {/* Save Feedback Banner */}
            {saveFeedback && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200">
                <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>{saveFeedback}</span>
              </div>
            )}

            {/* Email Verification Reminder Banner for newly signed up email users */}
            {user && !user.emailVerified && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                <span>
                  تم إرسال إشعار تأكيد إلى بريدك ({user.email}). أكّد بريدك ثم افتح نافذة الحساب واضغط على «تحديث حالة التأكيد» لتفعيل المزامنة السحابية.
                </span>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="rounded-md bg-amber-700 hover:bg-amber-800 px-3 py-1 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  إدارة التأكيد
                </button>
              </div>
            )}

            {/* Inline Save Form (when saving a new file) */}
            {showSaveForm && (
              <form
                onSubmit={handleSaveFormSubmit}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-600/40 bg-white dark:bg-[#131C26] px-4 py-3"
              >
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  اسم الملف:
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={saveNameInput}
                  onChange={(e) => setSaveNameInput(e.target.value)}
                  placeholder="مثال: حساباتي"
                  className="flex-1 min-w-[180px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={cloudBusy}
                  className="rounded-md bg-emerald-700 hover:bg-emerald-800 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  حفظ في الهاتف والتطبيق
                </button>
                <button
                  type="button"
                  onClick={() => setShowSaveForm(false)}
                  className="rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap"
                >
                  إلغاء
                </button>
              </form>
            )}

            {/* Quick-Insert Darija Keyword Bar */}
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                إدراج سريع:
              </span>
              {QUICK_KEYWORDS.map((kw) => (
                <button
                  key={kw.label}
                  type="button"
                  onClick={() => insertKeywordAtCursor(kw.insert)}
                  className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C26] px-2.5 py-1 font-mono text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:border-emerald-600 dark:hover:border-emerald-500 transition-colors whitespace-nowrap shrink-0"
                >
                  {kw.label}
                </button>
              ))}
            </div>

            {/* Split IDE Stage */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Editor Column */}
              <section className="lg:col-span-7 flex flex-col overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151E]">
                <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#131C26] px-4 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {scriptTitle}
                    </span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {lineCount} سطر
                    </span>
                    {activeSavedSource === 'cloud' && (
                      <>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          متزامن سحابياً
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActivePage('reference')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 whitespace-nowrap"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>الدليل</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-[460px] max-h-[640px]">
                  <CodeEditor
                    value={code}
                    onChange={(val) => {
                      setCode(val);
                      if (execError) setExecError(null);
                    }}
                    dir={editorDir}
                    errorLine={execError?.line ?? null}
                    onRunShortcut={() => runCode()}
                    textareaRef={editorRef}
                  />
                </div>
              </section>

              {/* Output / Canvas / Variables Column */}
              <section className="lg:col-span-5 flex flex-col overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C26]">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-3 py-2">
                  <div className="flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-900 p-0.5">
                    <button
                      type="button"
                      onClick={() => setOutputTab('console')}
                      className={`rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        outputTab === 'console'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      المخرجات
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutputTab('canvas')}
                      className={`rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        outputTab === 'canvas'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      اللوحة الرسومية
                      {canvasCommands.length > 0 ? ` (${canvasCommands.length})` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutputTab('memory')}
                      className={`rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        outputTab === 'memory'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      الذاكرة
                      {execResult ? ` (${execResult.variables.length})` : ''}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setConsoleLines([]);
                      setCanvasCommands([]);
                      setExecError(null);
                      setExecResult(null);
                    }}
                    title="مسح النتائج"
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 whitespace-nowrap shrink-0"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span>مسح</span>
                  </button>
                </div>

                {/* Output Body */}
                <div className="flex-1 overflow-y-auto min-h-[460px] max-h-[640px]">
                  {outputTab === 'console' && (
                    <div className="flex h-full flex-col justify-between p-4">
                      <div className="space-y-2">
                        {consoleLines.length === 0 && !execError && pendingPrompt === null && !isRunning && (
                          <div className="flex flex-col items-center justify-center py-16 text-center">
                            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-emerald-700 dark:text-emerald-400">
                              <Terminal className="h-5 w-5" />
                            </div>
                            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                              جاهز لتنفيذ الشيفرة
                            </p>
                            <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                              اضغط على «تشغيل البرنامج» أو استعمل الاختصار Ctrl+Enter لرؤية النتيجة هنا.
                            </p>
                            <button
                              type="button"
                              onClick={() => runCode()}
                              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors"
                            >
                              <Play className="h-3 w-3 fill-current" />
                              <span>تشغيل الآن</span>
                            </button>
                          </div>
                        )}

                        {consoleLines.map((line, i) => (
                          <div
                            key={i}
                            className="font-mono text-sm leading-6 text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words border-b border-slate-100 dark:border-slate-800/50 pb-1.5"
                          >
                            {line}
                          </div>
                        ))}

                        {pendingPrompt !== null && (
                          <form
                            onSubmit={handleSubmitPrompt}
                            className="mt-3 rounded-lg border border-emerald-600/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-3"
                          >
                            <label className="block text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                              {pendingPrompt}
                            </label>
                            <div className="mt-2 flex items-center gap-2">
                              <input
                                ref={promptInputRef}
                                type="text"
                                value={promptInputValue}
                                onChange={(e) => setPromptInputValue(e.target.value)}
                                placeholder="اكتب إجابتك هنا ثم اضغط Enter..."
                                className="flex-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                              >
                                <Send className="h-3.5 w-3.5" />
                                <span>إرسال</span>
                              </button>
                            </div>
                          </form>
                        )}

                        {execError && (
                          <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3.5 text-sm text-red-800 dark:text-red-300">
                            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                            <div className="space-y-1">
                              <div className="font-semibold text-xs">خطأ أثناء التنفيذ</div>
                              <div className="text-sm leading-relaxed">{execError.message}</div>
                            </div>
                          </div>
                        )}
                      </div>

                      {execResult && !execError && (
                        <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          <span>تم التنفيذ بنجاح</span>
                          <span>
                            {execResult.durationMs} مللي ثانية · {execResult.steps.toLocaleString('en-US')} خطوة
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {outputTab === 'canvas' && (
                    <CanvasStage
                      commands={canvasCommands}
                      onLoadFlagDemo={() => {
                        const flagExample = DZAIR_EXAMPLES.find((x) => x.id === 'algerian-flag');
                        if (flagExample) handleSelectExample(flagExample, true);
                      }}
                    />
                  )}

                  {outputTab === 'memory' && (
                    <div className="p-4">
                      {!execResult || execResult.variables.length === 0 ? (
                        <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                          شغّل برنامجاً يحتوي متغيرات أو دوال لعرض حالتها في الذاكرة هنا.
                        </div>
                      ) : (
                        <div className="overflow-hidden rounded-md border border-slate-200 dark:border-slate-800">
                          <table className="w-full text-right text-xs">
                            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E151E] text-slate-500 dark:text-slate-400">
                              <tr>
                                <th className="py-2.5 px-3 font-medium">المتغير</th>
                                <th className="py-2.5 px-3 font-medium">النوع</th>
                                <th className="py-2.5 px-3 font-medium">القيمة</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {execResult.variables.map((v) => (
                                <tr key={v.name}>
                                  <td className="py-2 px-3 font-mono font-semibold text-slate-900 dark:text-slate-100">
                                    {v.name}
                                    {v.isConst ? ' (ثابت)' : ''}
                                  </td>
                                  <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                                    {v.type}
                                  </td>
                                  <td className="py-2 px-3 font-mono text-emerald-700 dark:text-emerald-400 break-all">
                                    {v.value}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}

        {activePage === 'examples' && (
          <ExamplesView onSelectExample={handleSelectExample} />
        )}

        {activePage === 'reference' && (
          <ReferenceView onTrySnippet={handleTrySnippet} />
        )}

        {activePage === 'inspector' && (
          <CompilerInspector code={code} />
        )}

        {activePage === 'account' && (
          <AuthModal
            isOpen
            variant="page"
            onClose={() => setActivePage('workspace')}
            user={user}
            onAuthVerified={(verifiedUser) => {
              loadCloudData(verifiedUser).catch((err) => {
                console.error('Failed loading cloud scripts:', err);
              });
            }}
          />
        )}
      </main>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        user={user}
        onAuthVerified={(verifiedUser) => {
          loadCloudData(verifiedUser).catch((err) => {
            console.error('Failed loading cloud scripts:', err);
          });
        }}
      />

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E151E] mt-8">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>لغة نفحة البرمجية — لغة جزائرية مفتوحة للتعليم والإبداع</span>
          <span>تطوير: مالكيه وائل</span>
        </div>
      </footer>
    </div>
  );
}
