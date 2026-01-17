"use client";

import { useAuth } from "@/hooks/use-auth";
import { useRouter } from "next/navigation";
import { useEffect, useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/lib/firebase";
import { collection, query, where, getDocs, addDoc, updateDoc, doc, Timestamp, orderBy, limit } from "firebase/firestore";
import type { Attendance } from "@/lib/types";
import { LogIn, LogOut, Loader2 } from "lucide-react";
import { format } from "date-fns";

export default function DashboardPage() {
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();

    const [todayAttendance, setTodayAttendance] = useState<Attendance | null>(null);
    const [history, setHistory] = useState<Attendance[]>([]);
    const [loadingData, setLoadingData] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const todayString = useMemo(() => format(new Date(), "yyyy-MM-dd"), []);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
        }
    }, [user, authLoading, router]);

    useEffect(() => {
        if (user) {
            const fetchData = async () => {
                setLoadingData(true);
                try {
                    const attendanceCol = collection(db, "attendance");
                    const q = query(attendanceCol, where("userId", "==", user.uid), orderBy("date", "desc"));
                    const querySnapshot = await getDocs(q);
                    
                    const attendanceData: Attendance[] = [];
                    let foundToday = false;

                    querySnapshot.forEach((doc) => {
                        const data = doc.data() as Omit<Attendance, 'id'>;
                        const attendanceItem = { id: doc.id, ...data };
                        
                        if (data.date === todayString) {
                            setTodayAttendance(attendanceItem);
                            foundToday = true;
                        }
                        attendanceData.push(attendanceItem);
                    });
                    
                    if (!foundToday) {
                        setTodayAttendance(null);
                    }

                    setHistory(attendanceData);
                } catch (error) {
                    console.error("Error fetching attendance data:", error);
                } finally {
                    setLoadingData(false);
                }
            };

            fetchData();
        }
    }, [user, todayString]);

    const handleClockIn = async () => {
        if (!user || isSubmitting) return;
        setIsSubmitting(true);
        try {
            const newAttendance = {
                userId: user.uid,
                date: todayString,
                clockIn: Timestamp.now(),
                clockOut: null,
            };
            const docRef = await addDoc(collection(db, "attendance"), newAttendance);
            setTodayAttendance({ id: docRef.id, ...newAttendance });
            setHistory(prev => [{ id: docRef.id, ...newAttendance }, ...prev]);
        } catch (error) {
            console.error("Error clocking in:", error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleClockOut = async () => {
        if (!user || !todayAttendance || isSubmitting) return;
        setIsSubmitting(true);
        try {
            const attendanceDocRef = doc(db, "attendance", todayAttendance.id);
            const clockOutTime = Timestamp.now();
            await updateDoc(attendanceDocRef, {
                clockOut: clockOutTime,
            });
            const updatedAttendance = { ...todayAttendance, clockOut: clockOutTime };
            setTodayAttendance(updatedAttendance);
            setHistory(prev => prev.map(item => item.id === todayAttendance.id ? updatedAttendance : item));
        } catch (error) {
            console.error("Error clocking out:", error);
        } finally {
            setIsSubmitting(false);
        }
    };

    if (authLoading || loadingData) {
        return (
            <div className="flex items-center justify-center h-full">
                <Loader2 className="h-12 w-12 animate-spin text-primary" />
            </div>
        );
    }
    
    if (!user) {
        return null;
    }

    const hasClockedIn = !!todayAttendance?.clockIn;
    const hasClockedOut = !!todayAttendance?.clockOut;

    return (
        <div className="container mx-auto p-4 md:p-6 space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle className="font-headline">Welcome, {user.displayName || user.email}!</CardTitle>
                    <CardDescription>Today is {format(new Date(), 'EEEE, MMMM do')}.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col sm:flex-row gap-4">
                    <Button onClick={handleClockIn} disabled={hasClockedIn || isSubmitting} className="w-full sm:w-auto">
                        {isSubmitting && !hasClockedIn ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogIn className="mr-2 h-4 w-4" />}
                        Clock In
                        {hasClockedIn && ` at ${format(todayAttendance.clockIn.toDate(), 'p')}`}
                    </Button>
                    <Button onClick={handleClockOut} disabled={!hasClockedIn || hasClockedOut || isSubmitting} variant="outline" className="w-full sm:w-auto">
                        {isSubmitting && hasClockedIn && !hasClockedOut ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogOut className="mr-2 h-4 w-4" />}
                        Clock Out
                        {hasClockedOut && ` at ${format(todayAttendance.clockOut.toDate(), 'p')}`}
                    </Button>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="font-headline">Attendance History</CardTitle>
                    <CardDescription>Your recent attendance records.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="border rounded-lg overflow-hidden">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Clock In</TableHead>
                                    <TableHead>Clock Out</TableHead>
                                    <TableHead>Hours Worked</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {history.length > 0 ? (
                                    history.map((item) => {
                                        let hoursWorked = 'N/A';
                                        if (item.clockIn && item.clockOut) {
                                            const diff = item.clockOut.toMillis() - item.clockIn.toMillis();
                                            const hours = (diff / (1000 * 60 * 60)).toFixed(2);
                                            hoursWorked = `${hours}h`;
                                        }
                                        return (
                                            <TableRow key={item.id}>
                                                <TableCell>{format(new Date(item.date), 'MMM d, yyyy')}</TableCell>
                                                <TableCell>{item.clockIn ? format(item.clockIn.toDate(), 'p') : 'N/A'}</TableCell>
                                                <TableCell>{item.clockOut ? format(item.clockOut.toDate(), 'p') : 'Pending'}</TableCell>
                                                <TableCell>{hoursWorked}</TableCell>
                                            </TableRow>
                                        )
                                    })
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={4} className="text-center">No attendance records found.</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
