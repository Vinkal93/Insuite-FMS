import {
  addStudentToFirestore,
  getStudentsFromFirestore,
  updateStudentInFirestore,
  subscribeToStudents,
  type FirestoreStudent,
} from './firestore-store';

export interface Student {
  id: string;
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
  feeRecords: FeeRecord[];
  attendance: AttendanceRecord[];
  messageHistory: MessageRecord[];
}

export interface FeeRecord {
  id: string;
  month: string;
  dueDate: string;
  paidDate?: string;
  amount: number;
  lateFee: number;
  status: 'paid' | 'pending' | 'overdue';
  paymentMode?: 'cash' | 'upi' | 'online';
}

export interface AttendanceRecord {
  id: string;
  date: string;
  status: 'present' | 'absent' | 'late';
}

export interface MessageRecord {
  id: string;
  date: string;
  type: 'welcome' | 'reminder' | 'warning' | 'final' | 'bulk';
  message: string;
  status: 'sent' | 'pending' | 'failed';
}

// In-memory cache that gets populated by Firestore listeners
let cachedStudents: Student[] = [];
let studentsLoaded = false;
let studentsSubscribed = false;

// Initialize Firestore subscription for real-time sync
export function initStudentSync(callback?: (students: Student[]) => void) {
  if (studentsSubscribed) return;
  studentsSubscribed = true;
  
  subscribeToStudents((firestoreStudents) => {
    cachedStudents = firestoreStudents as unknown as Student[];
    studentsLoaded = true;
    // Also update localStorage as fallback
    localStorage.setItem('sbci_students', JSON.stringify(cachedStudents));
    callback?.(cachedStudents);
  });
}

function getNextStudentId(): string {
  const students = cachedStudents.length > 0 ? cachedStudents : getStudents();
  const numbers = students.map(s => {
    const num = parseInt(s.studentId.replace('SBCI', ''), 10);
    return isNaN(num) ? 0 : num;
  });
  const max = numbers.length > 0 ? Math.max(...numbers) : 0;
  return 'SBCI' + String(max + 1).padStart(4, '0');
}

export function getStudents(): Student[] {
  // Return cached Firestore data if available
  if (studentsLoaded && cachedStudents.length > 0) {
    return cachedStudents;
  }
  // Fallback to localStorage
  const data = localStorage.getItem('sbci_students');
  if (data) {
    const parsed = JSON.parse(data);
    if (parsed.length > 0) return parsed;
  }
  // Generate sample students for first-time setup
  const sample = getSampleStudents();
  localStorage.setItem('sbci_students', JSON.stringify(sample));
  return sample;
}

export function getStudentById(id: string): Student | undefined {
  return getStudents().find(s => s.id === id);
}

export function getStudentByStudentId(studentId: string): Student | undefined {
  return getStudents().find(s => s.studentId === studentId);
}

export function saveStudents(students: Student[]) {
  localStorage.setItem('sbci_students', JSON.stringify(students));
  cachedStudents = students;
}

export async function addStudent(data: { name: string; fatherName: string; mobile: string; course: string; admissionDate: string; feeAmount: number; whatsappNumber?: string; password?: string }): Promise<Student> {
  const studentId = getNextStudentId();
  const admDateStr = data.admissionDate;
  const newStudent: Student = {
    id: crypto.randomUUID(),
    studentId,
    name: data.name,
    fatherName: data.fatherName,
    mobile: data.mobile,
    whatsappNumber: data.whatsappNumber || data.mobile,
    course: data.course,
    admissionDate: admDateStr,
    feeAmount: data.feeAmount,
    feeCycle: 'monthly',
    status: 'active',
    password: data.password || 'sbci123',
    feeRecords: generateFeeRecords(admDateStr, data.feeAmount),
    attendance: [],
    messageHistory: [{
      id: crypto.randomUUID(),
      date: admDateStr,
      type: 'welcome',
      message: `🎉 Welcome ${data.name}! Student ID: ${studentId}, Course: ${data.course}`,
      status: 'sent',
    }],
  };

  // Save to Firestore
  try {
    const firestoreId = await addStudentToFirestore(newStudent as unknown as FirestoreStudent);
    newStudent.id = firestoreId;
  } catch (error) {
    console.error('Failed to save student to Firestore:', error);
  }

  // Also save to localStorage as fallback
  const students = getStudents();
  students.push(newStudent);
  saveStudents(students);

  return newStudent;
}

export async function markFeePaid(studentId: string, feeId: string, paymentMode: 'cash' | 'upi' | 'online' = 'cash') {
  const students = getStudents();
  const student = students.find(s => s.id === studentId);
  if (!student) return;
  const fee = student.feeRecords.find(f => f.id === feeId);
  if (!fee) return;
  fee.status = 'paid';
  fee.paidDate = new Date().toISOString().split('T')[0];
  fee.paymentMode = paymentMode;
  fee.lateFee = 0;
  saveStudents(students);

  // Sync to Firestore
  try {
    await updateStudentInFirestore(studentId, { feeRecords: student.feeRecords } as any);
  } catch (error) {
    console.error('Failed to sync fee update to Firestore:', error);
  }
}

export async function markAttendance(studentId: string, date: string, status: 'present' | 'absent' | 'late') {
  const students = getStudents();
  const student = students.find(s => s.id === studentId);
  if (!student) return;
  const existing = student.attendance.find(a => a.date === date);
  if (existing) {
    existing.status = status;
  } else {
    student.attendance.push({ id: crypto.randomUUID(), date, status });
  }
  saveStudents(students);

  // Sync to Firestore
  try {
    await updateStudentInFirestore(studentId, { attendance: student.attendance } as any);
  } catch (error) {
    console.error('Failed to sync attendance to Firestore:', error);
  }
}

export function generateFeeRecords(admissionDate: string, amount: number): FeeRecord[] {
  const records: FeeRecord[] = [];
  const admission = new Date(admissionDate);
  const today = new Date();
  const current = new Date(admission);

  while (current <= today) {
    const dueDate = new Date(current);
    dueDate.setDate(10);
    const monthName = dueDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    const daysDiff = Math.floor((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
    const isPast = daysDiff > 0;

    records.push({
      id: crypto.randomUUID(),
      month: monthName,
      dueDate: dueDate.toISOString().split('T')[0],
      amount,
      lateFee: daysDiff > 10 ? 50 : 0,
      status: isPast ? 'overdue' : 'pending',
    });

    current.setMonth(current.getMonth() + 1);
  }

  return records;
}

function getSampleStudents(): Student[] {
  const courses = ['ADCA', 'DCA', 'Tally', 'CCC', 'PGDCA', 'Web Design'];
  const names = [
    { name: 'Rahul Sharma', father: 'Suresh Sharma' },
    { name: 'Priya Gupta', father: 'Rajesh Gupta' },
    { name: 'Amit Kumar', father: 'Ramesh Kumar' },
    { name: 'Sneha Verma', father: 'Anil Verma' },
    { name: 'Vikash Singh', father: 'Manoj Singh' },
    { name: 'Pooja Yadav', father: 'Dinesh Yadav' },
    { name: 'Rohit Patel', father: 'Kailash Patel' },
    { name: 'Anjali Mishra', father: 'Pramod Mishra' },
    { name: 'Neha Bharti', father: 'Sunil Bharti' },
    { name: 'Deepak Tiwari', father: 'Rakesh Tiwari' },
  ];

  return names.map((n, i) => {
    const admDate = new Date();
    admDate.setMonth(admDate.getMonth() - Math.floor(Math.random() * 6 + 1));
    const fee = [500, 800, 600, 400, 1000, 700][i % 6];
    const studentId = 'SBCI' + String(i + 1).padStart(4, '0');
    const admDateStr = admDate.toISOString().split('T')[0];

    return {
      id: crypto.randomUUID(),
      studentId,
      name: n.name,
      fatherName: n.father,
      mobile: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
      whatsappNumber: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
      course: courses[i % courses.length],
      admissionDate: admDateStr,
      feeAmount: fee,
      feeCycle: 'monthly' as const,
      status: 'active' as const,
      password: 'sbci123',
      feeRecords: generateFeeRecords(admDateStr, fee),
      attendance: [],
      messageHistory: [
        { id: crypto.randomUUID(), date: admDateStr, type: 'welcome' as const, message: `Welcome ${n.name}!`, status: 'sent' as const },
      ],
    };
  });
}

export function getDashboardStats(students: Student[]) {
  const today = new Date();
  const thisMonth = today.getMonth();
  const thisYear = today.getFullYear();

  const totalStudents = students.length;
  const activeStudents = students.filter(s => s.status === 'active').length;

  let feeCollected = 0;
  let pendingFees = 0;
  let newAdmissions = 0;

  let todayPresent = 0;
  const todayStr = today.toISOString().split('T')[0];

  students.forEach(s => {
    const admDate = new Date(s.admissionDate);
    if (admDate.getMonth() === thisMonth && admDate.getFullYear() === thisYear) newAdmissions++;
    
    s.feeRecords.forEach(f => {
      const dueDate = new Date(f.dueDate);
      if (dueDate.getMonth() === thisMonth && dueDate.getFullYear() === thisYear) {
        if (f.status === 'paid') feeCollected += f.amount;
        else pendingFees += f.amount + f.lateFee;
      }
    });

    const todayAttendance = s.attendance.find(a => a.date === todayStr);
    if (todayAttendance && todayAttendance.status === 'present') todayPresent++;
  });

  return { totalStudents, activeStudents, feeCollected, pendingFees, newAdmissions, todayPresent };
}

export function getMonthlyRevenue(students: Student[]): { month: string; collected: number; pending: number }[] {
  const monthMap = new Map<string, { collected: number; pending: number }>();
  
  students.forEach(s => {
    s.feeRecords.forEach(f => {
      const key = f.month;
      if (!monthMap.has(key)) monthMap.set(key, { collected: 0, pending: 0 });
      const entry = monthMap.get(key)!;
      if (f.status === 'paid') entry.collected += f.amount;
      else entry.pending += f.amount + f.lateFee;
    });
  });

  return Array.from(monthMap.entries()).map(([month, data]) => ({ month, ...data })).slice(-6);
}

export function getCourseWiseStudents(students: Student[]): { course: string; count: number }[] {
  const courseMap = new Map<string, number>();
  students.forEach(s => courseMap.set(s.course, (courseMap.get(s.course) || 0) + 1));
  return Array.from(courseMap.entries()).map(([course, count]) => ({ course, count }));
}

export function getFeeStatus(dueDate: string): { status: string; daysLate: number; reminder: number } {
  const today = new Date();
  const due = new Date(dueDate);
  due.setDate(10);
  const daysDiff = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));

  if (daysDiff < 0) return { status: 'upcoming', daysLate: 0, reminder: 0 };
  if (daysDiff <= 5) return { status: 'due', daysLate: daysDiff, reminder: 1 };
  if (daysDiff <= 10) return { status: 'pending', daysLate: daysDiff, reminder: 2 };
  if (daysDiff <= 15) return { status: 'overdue', daysLate: daysDiff, reminder: 3 };
  return { status: 'critical', daysLate: daysDiff, reminder: 4 };
}
