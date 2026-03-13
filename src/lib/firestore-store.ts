import { db } from './firebase';
import {
  collection, doc, addDoc, updateDoc, deleteDoc, getDocs, getDoc,
  onSnapshot, query, orderBy, serverTimestamp, writeBatch,
  Timestamp, type Unsubscribe
} from 'firebase/firestore';

// ===================== TYPES =====================

export interface FirestoreStudent {
  id?: string;
  studentId: string;
  name: string;
  fatherName: string;
  mobile: string;
  whatsappNumber: string;
  course: string;
  admissionDate: string;
  feeAmount: number;
  feeCycle: 'monthly';
  status: 'active' | 'stopped';
  password: string;
  photo?: string;
  feeRecords: any[];
  attendance: any[];
  messageHistory: any[];
  createdAt?: any;
  updatedAt?: any;
}

export interface PendingInstitute {
  id?: string;
  instituteName: string;
  ownerName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  country: string;
  instituteType: string;
  numberOfStudents: string;
  coursesOffered: string;
  status: 'pending' | 'approved' | 'rejected' | 'deactivated';
  createdAt?: any;
  approvedAt?: string;
  rejectedAt?: string;
}

// ===================== COLLECTIONS =====================

const STUDENTS_COL = 'students';
const INSTITUTES_COL = 'pending_institutes';
const SESSIONS_COL = 'sessions';
const MESSAGES_COL = 'messages';
const FEES_COL = 'fees';

// ===================== PENDING INSTITUTES =====================

export async function addPendingInstitute(data: Omit<PendingInstitute, 'id' | 'status' | 'createdAt'>): Promise<string> {
  const docRef = await addDoc(collection(db, INSTITUTES_COL), {
    ...data,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

export function subscribeToPendingInstitutes(callback: (institutes: PendingInstitute[]) => void): Unsubscribe {
  const q = query(collection(db, INSTITUTES_COL), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const institutes: PendingInstitute[] = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    } as PendingInstitute));
    callback(institutes);
  }, (error) => {
    console.error('Error listening to institutes:', error);
  });
}

export async function approveInstitute(instituteId: string): Promise<void> {
  const ref = doc(db, INSTITUTES_COL, instituteId);
  await updateDoc(ref, {
    status: 'approved',
    approvedAt: new Date().toISOString(),
  });
}

export async function rejectInstitute(instituteId: string): Promise<void> {
  const ref = doc(db, INSTITUTES_COL, instituteId);
  await updateDoc(ref, {
    status: 'rejected',
    rejectedAt: new Date().toISOString(),
  });
}

export async function deactivateInstitute(instituteId: string): Promise<void> {
  const ref = doc(db, INSTITUTES_COL, instituteId);
  await updateDoc(ref, {
    status: 'deactivated',
  });
}

// ===================== STUDENTS =====================

export async function addStudentToFirestore(student: FirestoreStudent): Promise<string> {
  const docRef = await addDoc(collection(db, STUDENTS_COL), {
    ...student,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

export function subscribeToStudents(callback: (students: FirestoreStudent[]) => void): Unsubscribe {
  const q = query(collection(db, STUDENTS_COL), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const students: FirestoreStudent[] = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    } as FirestoreStudent));
    callback(students);
  }, (error) => {
    console.error('Error listening to students:', error);
  });
}

export async function getStudentsFromFirestore(): Promise<FirestoreStudent[]> {
  const q = query(collection(db, STUDENTS_COL), orderBy('createdAt', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  } as FirestoreStudent));
}

export async function getStudentByIdFromFirestore(studentDocId: string): Promise<FirestoreStudent | null> {
  const ref = doc(db, STUDENTS_COL, studentDocId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as FirestoreStudent;
}

export async function updateStudentInFirestore(studentDocId: string, data: Partial<FirestoreStudent>): Promise<void> {
  const ref = doc(db, STUDENTS_COL, studentDocId);
  await updateDoc(ref, {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteStudentFromFirestore(studentDocId: string): Promise<void> {
  const ref = doc(db, STUDENTS_COL, studentDocId);
  await deleteDoc(ref);
}

// ===================== SESSIONS =====================

export async function logSessionToFirestore(sessionData: any): Promise<string> {
  const docRef = await addDoc(collection(db, SESSIONS_COL), {
    ...sessionData,
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

export function subscribeToSessions(callback: (sessions: any[]) => void): Unsubscribe {
  const q = query(collection(db, SESSIONS_COL), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const sessions = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    }));
    callback(sessions);
  }, (error) => {
    console.error('Error listening to sessions:', error);
  });
}

export async function getSessionsFromFirestore(): Promise<any[]> {
  const q = query(collection(db, SESSIONS_COL), orderBy('createdAt', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
  }));
}

// ===================== MESSAGES =====================

export async function addMessageToFirestore(messageData: any): Promise<string> {
  const docRef = await addDoc(collection(db, MESSAGES_COL), {
    ...messageData,
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

export function subscribeToMessages(callback: (messages: any[]) => void): Unsubscribe {
  const q = query(collection(db, MESSAGES_COL), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const messages = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    }));
    callback(messages);
  }, (error) => {
    console.error('Error listening to messages:', error);
  });
}

// ===================== FEES =====================

export async function addFeeRecordToFirestore(feeData: any): Promise<string> {
  const docRef = await addDoc(collection(db, FEES_COL), {
    ...feeData,
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

export function subscribeToFees(callback: (fees: any[]) => void): Unsubscribe {
  const q = query(collection(db, FEES_COL), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const fees = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    }));
    callback(fees);
  }, (error) => {
    console.error('Error listening to fees:', error);
  });
}
