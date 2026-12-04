import { LANG } from './i18n.js';
// ההתחברות עם גוגל. נטענת רק כשצריך (פותחי גיוסים ומנהל), כדי שהאתר ייפתח מהר לכל השאר.
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence,
  browserPopupRedirectResolver, connectAuthEmulator, GoogleAuthProvider, signInWithPopup,
  signOut, onAuthStateChanged, signInWithCredential,
} from 'firebase/auth';

let auth;
export function init(app, local, cb) {
  // בלי טעינה מוקדמת של חלון ההתחברות של גוגל: הוא נטען רק בלחיצה על "כניסה"
  auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] });
  auth.languageCode = LANG;
  if (local) {
    connectAuthEmulator(auth, `http://${location.hostname}:9099`, { disableWarnings: true });
    // לבדיקות בלבד: התחברות מדומה במחשב המקומי
    window.__testSignIn = (email) => signInWithCredential(auth,
      GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true, name: email.split('@')[0] })));
  }
  return new Promise((res) => {
    let first = true;
    onAuthStateChanged(auth, async (u) => { await cb(u); if (first) { first = false; res(); } });
  });
}
export const popup = () => signInWithPopup(auth, new GoogleAuthProvider(), browserPopupRedirectResolver);
export const out = () => signOut(auth);
