// Ergflow's public Firebase web configuration. Firebase API keys identify the
// project; access is enforced by Authentication and Firestore security rules.
import { initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";

const app = initializeApp({
  apiKey: "AIzaSyDgIfQwMslarDZ4Lf7VT1yW2aDSKyA8hOI",
  authDomain: "ergflow-training.firebaseapp.com",
  projectId: "ergflow-training",
  storageBucket: "ergflow-training.firebasestorage.app",
  messagingSenderId: "792869206995",
  appId: "1:792869206995:web:c6298dc6579eacb4cd8d26",
});
const auth = getAuth(app);
const db = getFirestore(app);

export const onUserChanged = (callback) => onAuthStateChanged(auth, callback);
export const createAccount = async (email, password, name) => {
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  if (name) await updateProfile(user, { displayName: name });
  await setDoc(doc(db, "users", user.uid), {
    email: user.email,
    displayName: name || "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return user;
};
export const signIn = (email, password) =>
  signInWithEmailAndPassword(auth, email, password);
export const signOutUser = () => signOut(auth);
export async function deleteAccount() {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in to delete this account.");
  const records = await getDocs(userRecords(user.uid));
  await Promise.all(records.docs.map((record) => deleteDoc(record.ref)));
  await deleteDoc(doc(db, "users", user.uid));
  await deleteUser(user);
}
export const resetPassword = (email) => sendPasswordResetEmail(auth, email);

const userRecords = (uid) => collection(db, "users", uid, "records");
export async function loadRecords(uid) {
  const snapshot = await getDocs(userRecords(uid));
  return snapshot.docs.map((record) => record.data());
}
export function saveRecord(uid, record) {
  return setDoc(doc(db, "users", uid, "records", record.id), record, {
    merge: true,
  });
}
