"use client";

import { useState } from 'react';
import { toast } from 'sonner';
import { FileText, Languages, Loader2, Save, UploadCloud } from 'lucide-react';
import { getBrowserAccessToken, supabaseBrowser } from '../../lib/supabase-browser';
import { englishVersionProblem } from '../../lib/member-contents';
import { MEMBER_FILES_BUCKET } from '../../lib/member-files';

type EnglishContent = {
    id: string;
    type: 'pdf' | 'audio' | 'gallery';
    title_en: string | null;
    description_en: string | null;
    file_url_en: string | null;
    is_published_en: boolean;
};

const FIELD = 'w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-garabandal-dark outline-none transition-all';

/** The English version is saved on its own, so it never touches the Portuguese one. */
export default function EnglishVersionCard({ content }: { content: EnglishContent }) {
    const [title, setTitle] = useState(content.title_en || '');
    const [description, setDescription] = useState(content.description_en || '');
    const [fileUrl, setFileUrl] = useState(content.file_url_en);
    const [published, setPublished] = useState(content.is_published_en);
    const [busy, setBusy] = useState<'file' | 'save' | null>(null);

    const hasFile = content.type === 'pdf' || content.type === 'audio';
    const problem = englishVersionProblem({ type: content.type, title_en: title, file_url_en: fileUrl });

    const update = async (fields: Record<string, unknown>) => {
        const token = await getBrowserAccessToken();
        const res = await fetch(`/api/admin/member-contents/${content.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify(fields),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || 'Não foi possível guardar.');
        return data.content as EnglishContent;
    };

    const handleSave = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy('save');
        try {
            await update({ title_en: title, description_en: description, is_published_en: published });
            toast.success(published ? 'Versão em inglês visível para os membros.' : 'Versão em inglês guardada, por publicar.');
        } catch (error: any) {
            toast.error(error.message);
        } finally {
            setBusy(null);
        }
    };

    const handleUpload = async (file: File) => {
        if (!supabaseBrowser) return;
        setBusy('file');
        try {
            const extension = file.name.split('.').pop() || '';
            const path = `docs/en/${crypto.randomUUID()}.${extension}`;
            const bucket = supabaseBrowser.storage.from(MEMBER_FILES_BUCKET);
            const { error } = await bucket.upload(path, file);
            if (error) throw error;
            const { publicUrl } = bucket.getPublicUrl(path).data;
            const saved = await update({ file_url_en: publicUrl });
            setFileUrl(saved.file_url_en);
            toast.success('Ficheiro em inglês carregado.');
        } catch (error: any) {
            toast.error(error.message || 'Falha no upload');
        } finally {
            setBusy(null);
        }
    };

    return (
        <form onSubmit={handleSave} className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200 space-y-5">
            <div>
                <h3 className="font-bold text-lg text-slate-900 flex items-center gap-2">
                    <Languages className="w-5 h-5 text-slate-400" />
                    Versão em inglês
                </h3>
                <p className="text-xs text-slate-500 mt-1">Quem usa a app ou o site em inglês vê esta versão no lugar da portuguesa.</p>
            </div>

            <div>
                <label htmlFor="title-en" className="block text-sm font-bold text-slate-700 mb-2">Título em inglês</label>
                <input id="title-en" lang="en" className={FIELD} value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>

            <div>
                <label htmlFor="description-en" className="block text-sm font-bold text-slate-700 mb-2">Descrição em inglês</label>
                <textarea id="description-en" lang="en" className={`${FIELD} h-24 resize-none`} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>

            {hasFile && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50 rounded-xl border border-slate-100">
                    <div className="flex items-center gap-3">
                        <FileText className="w-5 h-5 text-slate-400" />
                        {fileUrl
                            ? <a href={fileUrl} target="_blank" rel="noreferrer" className="text-sm font-bold text-blue-600 hover:underline">Ver ficheiro em inglês</a>
                            : <span className="text-sm text-slate-500">Sem ficheiro em inglês</span>}
                    </div>
                    <label className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold border border-slate-200 bg-white ${busy ? 'text-slate-400' : 'text-slate-700 hover:bg-slate-100 cursor-pointer'}`}>
                        {busy === 'file' ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
                        {busy === 'file' ? 'A enviar...' : fileUrl ? 'Substituir' : 'Carregar ficheiro'}
                        <input
                            type="file"
                            className="sr-only"
                            accept={content.type === 'pdf' ? '.pdf' : 'audio/*'}
                            disabled={busy !== null}
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (file) void handleUpload(file);
                            }}
                        />
                    </label>
                </div>
            )}

            <label className="flex items-center gap-3 p-4 bg-slate-50 rounded-xl border border-slate-100">
                <input
                    type="checkbox"
                    className="w-5 h-5 accent-green-600"
                    checked={published}
                    disabled={!published && problem !== null}
                    onChange={(e) => setPublished(e.target.checked)}
                />
                <span>
                    <span className="block text-sm font-bold text-slate-800">Mostrar aos membros em inglês</span>
                    <span className="block text-xs text-slate-500">{problem ?? 'Só muda depois de guardares.'}</span>
                </span>
            </label>

            <button type="submit" disabled={busy !== null} className="w-full py-3 bg-slate-900 text-white font-bold rounded-xl hover:bg-slate-800 transition-colors disabled:opacity-70 flex justify-center items-center gap-2">
                {busy === 'save' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                Guardar versão em inglês
            </button>
        </form>
    );
}
