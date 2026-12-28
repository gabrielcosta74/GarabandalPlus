"use client";

import React, { createContext, useCallback, useContext, useState } from 'react';
import { Menu } from 'lucide-react';
import AdminSidebar from './AdminSidebar';
import AdminHeader from './AdminHeader';
import AdminLoading from './AdminLoading';

type AdminLayoutProps = {
    children: React.ReactNode;
    title?: string;
    description?: string;
    userEmail?: string | null;
    isLoading?: boolean;
    hideHeader?: boolean;
    /** Extra classes on the layout root (e.g. a page-scoped theme). */
    className?: string;
    /** Full-bleed dark canvas: the page paints everything inside the main area. */
    bare?: boolean;
    /** Less space around the page, for content that brings its own panels. */
    tight?: boolean;
};

/** For pages that hide the header and draw their own menu button. */
const AdminMenuContext = createContext<() => void>(() => {});
export const useAdminMenu = () => useContext(AdminMenuContext);

export default function AdminLayout({ children, title = "Dashboard", description, isLoading, hideHeader = false, className, bare = false, tight = false }: AdminLayoutProps) {
    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const openMenu = useCallback(() => setIsMobileOpen(true), []);
    const closeMenu = useCallback(() => setIsMobileOpen(false), []);

    return (
        <div className={`min-h-screen bg-gray-50 flex font-admin${className ? ` ${className}` : ''}`}>
            <AdminSidebar open={isMobileOpen} onClose={closeMenu} />

            {/* Main Content */}
            <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
                {!hideHeader && (
                    <AdminHeader
                        title={title}
                        description={description}
                        onMobileMenuOpen={openMenu}
                    />
                )}

                {/* The menu stays in place while the page loads. */}
                {isLoading ? (
                    <main className="min-h-0 flex-1"><AdminLoading fill /></main>
                ) : bare ? (
                    <main className="relative flex-1 overflow-y-auto scroll-smooth bg-[#08090B]">
                        <button
                            type="button"
                            onClick={openMenu}
                            aria-label="Abrir menu"
                            className="fixed left-4 top-4 z-30 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-xl md:hidden"
                        >
                            <Menu className="h-5 w-5" aria-hidden />
                        </button>
                        {children}
                    </main>
                ) : (
                    <main className={`flex-1 overflow-y-auto scroll-smooth ${tight ? 'p-3 md:p-5' : 'p-6 md:p-8'}`}>
                        <div className="max-w-7xl mx-auto pb-12">
                            <AdminMenuContext.Provider value={openMenu}>
                                {children}
                            </AdminMenuContext.Provider>
                        </div>
                    </main>
                )}
            </div>
        </div>
    );
}
