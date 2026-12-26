"use client";

import AdminLayout from '../../../components/admin/AdminLayout';
import AnnouncementsBoard from './AnnouncementsBoard';

export default function AnnouncementsAdmin() {
    return (
        <AdminLayout title="Avisos da app" description="Aparecem uma vez a quem abre a app">
            <AnnouncementsBoard />
        </AdminLayout>
    );
}
