import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: "REMOVED_API_KEY",
  authDomain: "REMOVED_PROJECT.firebaseapp.com",
  projectId: "REMOVED_PROJECT",
  storageBucket: "REMOVED_PROJECT.firebasestorage.app",
  messagingSenderId: "REMOVED_SENDER_ID",
  appId: "REMOVED_APP_ID"
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const db = getFirestore(app);
export const auth = getAuth(app);
