import type { Timestamp } from 'firebase/firestore';

export interface Attendance {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  clockIn: Timestamp;
  clockOut: Timestamp | null;
}
