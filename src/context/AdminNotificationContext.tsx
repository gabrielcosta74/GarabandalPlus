"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import type { PaymentMethodInfo } from "../lib/payment-method";
import { supabaseBrowser } from "../lib/supabase-browser";
import type { MailNews } from "../lib/admin-dashboard/mail-alerts";

export type AdminNotification = {
    id: string;
    type: 'order' | 'member' | 'booking' | 'donation' | 'system' | 'auction' | 'house_booking' | 'salary';
    title: string;
    message: string;
    paymentAmount?: string;
    method?: PaymentMethodInfo;
    link?: string;
    read_at: string | null;
    created_at: string;
};

type NotificationCounts = {
    orders: number;
    members: number;
    bookings: number;
    factpt: number;
    unreadNotifications: number;
};

type AdminNotificationContextType = {
    counts: NotificationCounts & { emails: number };
    /** The mailbox, read apart: if it fails, everything else keeps working. */
    mail: MailNews | null;
    setUnreadEmails: (unseen: number) => void;
    notifications: AdminNotification[];
    isLoading: boolean;
    failed: boolean;
    adminId: string | null;
    refreshCounts: () => Promise<void>;
    markAsRead: (id: string) => Promise<void>;
    markAllAsRead: () => Promise<void>;
};

const AdminNotificationContext = createContext<AdminNotificationContextType | undefined>(undefined);

export function AdminNotificationProvider({ children }: { children: React.ReactNode }) {
    const [counts, setCounts] = useState<NotificationCounts>({
        orders: 0,
        members: 0,
        bookings: 0,
        factpt: 0,
        unreadNotifications: 0,
    });
    const [notifications, setNotifications] = useState<AdminNotification[]>([]);
    const [failed, setFailed] = useState(false);
    const [isLoading, setIsLoading] = useState(true);

    const [adminId, setAdminId] = useState<string | null>(null);
    const generation = useRef(0);
    const [mail, setMail] = useState<MailNews | null>(null);
    const setUnreadEmails = useCallback((unseen: number) => setMail(prev => prev && { ...prev, unseen }), []);

    const reset = useCallback(() => {
        generation.current++;
        setAdminId(null);
        setIsLoading(false);
        setCounts({orders:0,members:0,bookings:0,factpt:0,unreadNotifications:0});
        setNotifications([]);
        setMail(null);
    }, []);

    const fetchCounts = useCallback(async () => {
        const request = ++generation.current;
        try {
            if (!supabaseBrowser) return;
            const { data: sessionData } = await supabaseBrowser.auth.getSession();
            const token = sessionData.session?.access_token;
            if (request !== generation.current) return;
            if (!token || !sessionData.session) {
                reset();
                return;
            }

            const res = await fetch("/api/admin/notifications/stats", {
                headers: { Authorization: `Bearer ${token}` },
                cache: "no-store",
            });

            if (request !== generation.current) return;
            if (res.status === 401 || res.status === 403) {
                reset();
                setFailed(true);
                return;
            }
            if (!res.ok) throw new Error("Atividade indisponível");
            const data = await res.json();
            if (request !== generation.current) return;
            // An answer without counts would take the whole menu down.
            if (!data?.counts) throw new Error("Atividade indisponível");
            setAdminId(sessionData.session.user.id);
            setFailed(false);
            setCounts(data.counts);
            setNotifications(data.notifications || []);
        } catch (err) {
            if (request === generation.current) setFailed(true);
            console.error("Failed to fetch admin notifications", err);
        } finally {
            if (request === generation.current) setIsLoading(false);
        }
    }, [reset]);

    const markAsRead = async (id: string) => {
        try {
            // Optimistic update
            setNotifications(prev => prev.map(n => n.id === id ? { ...n, read_at: new Date().toISOString() } : n));
            setCounts(prev => ({ ...prev, unreadNotifications: Math.max(0, prev.unreadNotifications - 1) }));

            const { data: sessionData } = await supabaseBrowser.auth.getSession();
            const token = sessionData.session?.access_token;

            await fetch(`/api/admin/notifications/${id}/read`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` }
            });

            // Refresh to ensure sync (e.g. if badge count logic depends on read status)
            fetchCounts();
        } catch (err) {
            console.error("Error marking as read", err);
        }
    };

    const markAllAsRead = async () => {
        try {
            // Optimistic
            setNotifications(prev => prev.map(n => ({ ...n, read_at: new Date().toISOString() })));
            setCounts(prev => ({ ...prev, unreadNotifications: 0 }));

            const { data: sessionData } = await supabaseBrowser.auth.getSession();
            const token = sessionData.session?.access_token;

            await fetch(`/api/admin/notifications/read-all`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` }
            });

            fetchCounts();
        } catch (err) {
            console.error("Error marking all as read", err);
        }
    }

    // Keep the protected endpoint as the only source of display data.
    // Realtime signals new inserts. Polling also recovers missed events.
    useEffect(() => {
        if (!adminId) return;
        let timer: ReturnType<typeof setTimeout>;
        const schedule = () => {
            clearTimeout(timer);
            // Browsers slow down timers in background tabs, and the notice must still ring.
            if (document.hidden) void fetchCounts();
            else timer = setTimeout(fetchCounts, 180);
        };
        let channel: ReturnType<typeof supabaseBrowser.channel> | undefined;
        // Login remounts the layout. Connecting while the previous connection is
        // still closing is ignored, and nothing would arrive until a reload.
        const start = setTimeout(() => {
            channel = supabaseBrowser
                .channel('admin-notification-inserts')
                .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'admin_notifications' }, schedule)
                .subscribe(status => { if (status === 'SUBSCRIBED') schedule(); });
        }, 1000);
        return () => {
            clearTimeout(start);
            clearTimeout(timer);
            if (channel) void supabaseBrowser.removeChannel(channel);
        };
    }, [adminId, fetchCounts]);

    // New emails come from the mailbox itself, never from the notices table.
    useEffect(() => {
        if (!adminId) return;
        let stopped = false;
        let busy = false;
        const check = async () => {
            if (stopped || busy || document.hidden) return;
            busy = true;
            try {
                const { data } = await supabaseBrowser.auth.getSession();
                const token = data.session?.access_token;
                if (!token) return;
                const res = await fetch('/api/admin/mailbox?view=news', {
                    headers: { Authorization: `Bearer ${token}` },
                    cache: 'no-store',
                    signal: AbortSignal.timeout(50_000),
                });
                const news = await res.json();
                // Wrong password or no mailbox: asking again would not help.
                if (news?.notConfigured) stopped = true;
                else if (!stopped && res.ok && Array.isArray(news?.messages)) setMail(news);
            } catch {
                // The mailbox can be slow or away. The next minute tries again.
            } finally {
                busy = false;
            }
        };
        void check();
        const interval = setInterval(check, 60_000);
        document.addEventListener('visibilitychange', check);
        return () => {
            stopped = true;
            clearInterval(interval);
            document.removeEventListener('visibilitychange', check);
        };
    }, [adminId]);

    // The layout survives login and logout, as well as admin-to-admin navigation.
    useEffect(() => {
        void fetchCounts();
        let loginTimer: ReturnType<typeof setTimeout>;
        const { data: { subscription } } = supabaseBrowser.auth.onAuthStateChange((event, session) => {
            if (event === 'SIGNED_OUT') {
                clearTimeout(loginTimer);
                reset();
            } else if (event === 'SIGNED_IN' && session) {
                clearTimeout(loginTimer);
                loginTimer = setTimeout(fetchCounts, 0);
            }
        });
        const refreshVisible = () => {
            if (document.visibilityState === 'visible') void fetchCounts();
        };
        const interval = setInterval(refreshVisible, 60000);
        document.addEventListener('visibilitychange', refreshVisible);
        return () => {
            clearTimeout(loginTimer);
            subscription.unsubscribe();
            clearInterval(interval);
            document.removeEventListener('visibilitychange', refreshVisible);
        };
    }, [fetchCounts, reset]);

    return (
        <AdminNotificationContext.Provider value={{ counts: { ...counts, emails: mail?.unseen ?? 0 }, mail, setUnreadEmails, adminId, notifications, isLoading, failed, refreshCounts: fetchCounts, markAsRead, markAllAsRead }}>
            {children}
        </AdminNotificationContext.Provider>
    );
}

export const useAdminNotifications = () => {
    const context = useContext(AdminNotificationContext);
    if (context === undefined) {
        throw new Error("useAdminNotifications must be used within an AdminNotificationProvider");
    }
    return context;
};
