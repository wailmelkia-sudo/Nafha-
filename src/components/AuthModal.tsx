import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  LogOut,
  Mail,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  firebaseConfig,
  resendVerificationEmail,
  resetPasswordEmail,
  signInWithEmail,
  signInWithGoogle,
  signOutAccount,
  signUpWithEmail,
  syncUserProfile,
} from '../firebase';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  onAuthVerified?: (user: User) => void;
  variant?: 'modal' | 'page';
}

type AuthTab = 'login' | 'register' | 'reset';

function mapAuthError(err: unknown): { text: string; needsProviderEnable?: boolean } {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        text: 'مزود البريد الإلكتروني وكلمة المرور غير مفعّل بعد في لوحة تحكم Firebase لهذا المشروع.',
        needsProviderEnable: true,
      };
    case 'auth/email-already-in-use':
      return { text: 'هذا البريد الإلكتروني مسجل مسبقاً. يمكنك تسجيل الدخول أو استعادة كلمة المرور.' };
    case 'auth/invalid-email':
      return { text: 'صيغة البريد الإلكتروني غير صحيحة.' };
    case 'auth/weak-password':
      return { text: 'كلمة المرور ضعيفة — يرجى اختيار 6 أحرف على الأقل.' };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return { text: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' };
    case 'auth/popup-closed-by-user':
      return { text: 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.' };
    case 'auth/too-many-requests':
      return { text: 'محاولات كثيرة متتالية. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.' };
    default:
      return {
        text: err instanceof Error ? err.message : 'تعذر إتمام العملية، يرجى المحاولة مجدداً.',
      };
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  user,
  onAuthVerified,
  variant = 'modal',
}) => {
  const [tab, setTab] = useState<AuthTab>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorInfo, setErrorInfo] = useState<{
    text: string;
    needsProviderEnable?: boolean;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (variant === 'modal' && !isOpen) return null;

  const handleGoogle = async () => {
    setBusy(true);
    setErrorInfo(null);
    setNotice(null);
    try {
      const cred = await signInWithGoogle();
      await syncUserProfile(cred.user);
      onAuthVerified?.(cred.user);
      onClose();
    } catch (err) {
      setErrorInfo(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorInfo(null);
    setNotice(null);

    try {
      if (tab === 'register') {
        const cred = await signUpWithEmail(name, email, password);
        setNotice(
          `تم إنشاء الحساب بنجاح وإرسال إشعار تأكيد إلى بريدك الإلكتروني (${cred.user.email}). يرجى فتح البريد والضغط على رابط التأكيد لتفعيل الحفظ السحابي.`
        );
      } else if (tab === 'login') {
        const cred = await signInWithEmail(email, password);
        if (cred.user.emailVerified) {
          await syncUserProfile(cred.user);
          onAuthVerified?.(cred.user);
          onClose();
        } else {
          setNotice(
            `تم تسجيل الدخول، ولكن بريدك (${cred.user.email}) بانتظار التأكيد لتفعيل المزامنة السحابية.`
          );
        }
      } else {
        await resetPasswordEmail(email);
        setNotice(`تم إرسال رابط إعادة تعيين كلمة المرور إلى ${email}.`);
      }
    } catch (err) {
      setErrorInfo(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!user) return;
    setBusy(true);
    setErrorInfo(null);
    setNotice(null);
    try {
      await user.reload();
      if (user.emailVerified) {
        await syncUserProfile(user);
        onAuthVerified?.(user);
        setNotice('تم تأكيد البريد الإلكتروني بنجاح وتفعيل الحفظ السحابي.');
      } else {
        setNotice('لم يتم تأكيد البريد بعد. تحقق من صندوق الوارد أو الرسائل غير المرغوب فيها.');
      }
    } catch (err) {
      setErrorInfo(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    if (!user) return;
    setBusy(true);
    setErrorInfo(null);
    setNotice(null);
    try {
      await resendVerificationEmail(user);
      setNotice(`تمت إعادة إرسال إشعار التأكيد إلى ${user.email}.`);
    } catch (err) {
      setErrorInfo(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await signOutAccount();
      setNotice(null);
      setErrorInfo(null);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const consoleAuthUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

  const cardContent = (
    <div className="w-full max-w-md rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C26] p-6 shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          {user ? 'حسابك في لغة نفحة' : 'تسجيل الدخول وإنشاء حساب'}
        </h2>
        {variant === 'modal' && (
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

        {user ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1117] p-4">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {user.displayName || 'مطور نفحة'}
              </div>
              <div className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-400">
                {user.email}
              </div>
              <div className="mt-2.5 flex items-center gap-1.5 text-xs font-medium">
                {user.emailVerified ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                    <span className="text-emerald-800 dark:text-emerald-300">
                      حساب مؤكد — الحفظ السحابي مفعل
                    </span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <span className="text-amber-700 dark:text-amber-300">
                      بانتظار تأكيد البريد الإلكتروني لتفعيل الحفظ السحابي
                    </span>
                  </>
                )}
              </div>
            </div>

            {!user.emailVerified && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRefreshVerification}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 px-3 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>تحديث حالة التأكيد</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResend}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-600 transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>إعادة إرسال الإشعار</span>
                </button>
              </div>
            )}

            {notice && (
              <div className="rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs leading-relaxed text-emerald-900 dark:text-emerald-200">
                {notice}
              </div>
            )}

            {errorInfo && (
              <div className="rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3 text-xs leading-relaxed text-red-800 dark:text-red-300">
                {errorInfo.text}
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                disabled={busy}
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-200 dark:border-red-900/50 px-3.5 py-2 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Google / Gmail Sign-In Button */}
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0E151E] px-4 py-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100 hover:border-emerald-600 dark:hover:border-emerald-500 transition-colors disabled:opacity-60"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>المتابعة عبر حساب Google / Gmail</span>
            </button>

            <div className="relative flex items-center justify-center">
              <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              <span className="bg-white dark:bg-[#131C26] px-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                أو عبر البريد الإلكتروني الداخلي
              </span>
              <div className="w-full border-t border-slate-200 dark:border-slate-800" />
            </div>

            {/* Segmented Switcher */}
            <div className="grid grid-cols-3 gap-1 rounded-md bg-slate-100 dark:bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setErrorInfo(null);
                  setNotice(null);
                }}
                className={`rounded py-1.5 text-xs font-medium transition-colors ${
                  tab === 'login'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                دخول
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setErrorInfo(null);
                  setNotice(null);
                }}
                className={`rounded py-1.5 text-xs font-medium transition-colors ${
                  tab === 'register'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                حساب جديد
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('reset');
                  setErrorInfo(null);
                  setNotice(null);
                }}
                className={`rounded py-1.5 text-xs font-medium transition-colors ${
                  tab === 'reset'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                نسيت السر
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3">
              {tab === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    الاسم الكامل
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="مثال: مالكيه وائل"
                    className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  البريد الإلكتروني
                </label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  maxLength={160}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              {tab !== 'reset' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    كلمة المرور
                  </label>
                  <input
                    type="password"
                    required
                    dir="ltr"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1117] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              )}

              {tab === 'register' && (
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  عند إنشاء الحساب، سيتم إرسال رسالة إشعار وتأكيد فورية إلى بريدك الإلكتروني لتفعيل الحفظ السحابي.
                </p>
              )}

              {notice && (
                <div className="rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs leading-relaxed text-emerald-900 dark:text-emerald-200">
                  {notice}
                </div>
              )}

              {errorInfo && (
                <div className="rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3 text-xs leading-relaxed text-red-800 dark:text-red-300 space-y-2">
                  <div>{errorInfo.text}</div>
                  {errorInfo.needsProviderEnable && (
                    <div className="pt-2 border-t border-red-200 dark:border-red-900/50 text-slate-700 dark:text-slate-300 space-y-2">
                      <div className="font-semibold">
                        حساب Google / Gmail مفعل وجاهز حالياً — يمكنك الدخول فوراً به، أو تفعيل مزود البريد يدوياً من لوحة Firebase:
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleGoogle}
                          className="rounded-md bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                        >
                          الدخول التلقائي بحساب Gmail الآن
                        </button>
                        <a
                          href={consoleAuthUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block font-semibold text-emerald-700 dark:text-emerald-400 underline"
                        >
                          فتح إعدادات Firebase Console
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-white transition-colors disabled:opacity-60"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>
                  {tab === 'login'
                    ? 'تسجيل الدخول'
                    : tab === 'register'
                      ? 'إنشاء الحساب وإرسال إشعار البريد'
                      : 'إرسال رابط الاستعادة'}
                </span>
              </button>
            </form>
          </div>
        )}
      </div>
  );

  if (variant === 'page') {
    return (
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-10 flex flex-col items-center">
        {cardContent}
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="حساب المستخدم والمزامنة السحابية"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      {cardContent}
    </div>
  );
};
