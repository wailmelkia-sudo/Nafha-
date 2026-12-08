import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
auth.languageCode = 'ar';
setPersistence(auth, browserLocalPersistence).catch(() => {
  // fallback to default persistence
});

export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export interface CloudScriptRecord {
  id: string;
  ownerId: string;
  name: string;
  code: string;
  dir: 'rtl' | 'ltr';
  updatedAtMs: number;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeScriptId(raw?: string | null): string {
  if (raw && VALID_ID_REGEX.test(raw) && raw.length <= 128) {
    return raw;
  }
  const rand = Math.random().toString(36).slice(2, 8);
  return `naf_${Date.now()}_${rand}`;
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signUpWithEmail(name: string, email: string, password: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = name.trim().slice(0, 80) || 'مطور نفحة';
  await updateProfile(cred.user, { displayName: cleanName });
  await sendEmailVerification(cred.user);
  return cred;
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function resendVerificationEmail(user: User) {
  return sendEmailVerification(user);
}

export async function resetPasswordEmail(email: string) {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function signOutAccount() {
  return signOut(auth);
}

export async function syncUserProfile(user: User) {
  if (!user.emailVerified || !user.email) return;
  const userRef = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;
  const providerId = user.providerData[0]?.providerId;
  const provider = providerId === 'google.com' ? 'google' : 'password';
  const displayName = (user.displayName || user.email.split('@')[0] || 'مطور نفحة')
    .trim()
    .slice(0, 80);
  const email = user.email.trim().slice(0, 160);

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        email,
        provider,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        email,
        provider,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserScripts(uid: string): Promise<CloudScriptRecord[]> {
  const colPath = 'scripts';
  try {
    const q = query(collection(db, colPath), where('ownerId', '==', uid), limit(50));
    const snapshot = await getDocs(q);
    const items: CloudScriptRecord[] = snapshot.docs.map((d) => {
      const data = d.data();
      const ts = data.updatedAt?.toMillis ? data.updatedAt.toMillis() : Date.now();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        name: String(data.name ?? 'ملف بدون اسم'),
        code: String(data.code ?? ''),
        dir: data.dir === 'ltr' ? 'ltr' : 'rtl',
        updatedAtMs: ts,
      };
    });
    return items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveCloudScript(
  uid: string,
  existingId: string | null,
  name: string,
  code: string,
  dir: 'rtl' | 'ltr'
): Promise<CloudScriptRecord> {
  const scriptId = sanitizeScriptId(existingId);
  const docPath = `scripts/${scriptId}`;
  const docRef = doc(db, 'scripts', scriptId);

  const safeName = (name.trim() || 'ملف نفحة').slice(0, 100);
  const safeCode = code.slice(0, 50000);

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ownerId: uid,
        name: safeName,
        code: safeCode,
        dir,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        name: safeName,
        code: safeCode,
        dir,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: scriptId,
      ownerId: uid,
      name: safeName,
      code: safeCode,
      dir,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteCloudScript(scriptId: string): Promise<void> {
  const docPath = `scripts/${scriptId}`;
  try {
    await deleteDoc(doc(db, 'scripts', scriptId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export { firebaseConfig };
