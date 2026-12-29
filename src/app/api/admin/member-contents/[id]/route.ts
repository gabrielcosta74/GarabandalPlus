import { NextResponse } from 'next/server';
import { supabaseServer } from '../../../../../lib/supabase';
import { verifyAdmin } from '../../../../../lib/admin-auth';
import { englishVersionProblem } from '../../../../../lib/member-contents';
import { permanentFileUrl, withSignedFiles } from '../../../../../lib/member-files';

// GET a specific member content
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const resolvedParams = await params;
    const { authorized, error: authError } = await verifyAdmin(req);
    if (!authorized) {
        return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 });
    }

    try {
        const { data, error } = await supabaseServer!
            .from('member_contents')
            .select(`
                *,
                category:member_content_categories(id, name, slug),
                member_gallery_images(*)
            `)
            .eq('id', resolvedParams.id)
            .order('display_order', { referencedTable: 'member_gallery_images', ascending: true })
            .single();

        if (error) throw error;

        const [content] = await withSignedFiles(supabaseServer!, [data]);
        return NextResponse.json({ content });

    } catch (error: any) {
        console.error("Admin API Error fetching member content:", error);
        return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
    }
}

// PUT update a specific member content
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const resolvedParams = await params;
    const { authorized, error: authError } = await verifyAdmin(req);
    if (!authorized) {
        return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await req.json();
        const updatePayload: Record<string, any> = {
            updated_at: new Date().toISOString()
        };

        if ('title' in body) updatePayload.title = body.title;
        if ('description' in body) updatePayload.description = body.description;
        if ('is_published' in body) updatePayload.is_published = body.is_published;
        if ('file_url' in body) updatePayload.file_url = permanentFileUrl(body.file_url);
        if ('category_id' in body) updatePayload.category_id = body.category_id || null;
        if ('cover_image_url' in body) updatePayload.cover_image_url = permanentFileUrl(body.cover_image_url);
        if ('title_en' in body) updatePayload.title_en = body.title_en?.trim() || null;
        if ('description_en' in body) updatePayload.description_en = body.description_en?.trim() || null;
        if ('file_url_en' in body) updatePayload.file_url_en = permanentFileUrl(body.file_url_en);
        if ('is_published_en' in body) updatePayload.is_published_en = body.is_published_en === true;

        const touchesEnglish = ['title_en', 'file_url_en', 'is_published_en'].some((field) => field in updatePayload);
        if (touchesEnglish) {
            const { data: current, error: currentError } = await supabaseServer!
                .from('member_contents')
                .select('type, title_en, file_url_en, is_published_en')
                .eq('id', resolvedParams.id)
                .single();
            if (currentError) throw currentError;

            const next = { ...current, ...updatePayload } as typeof current;
            const problem = next.is_published_en ? englishVersionProblem(next) : null;
            if (problem) return NextResponse.json({ error: problem }, { status: 400 });
        }

        const { data, error } = await supabaseServer!
            .from('member_contents')
            .update(updatePayload)
            .eq('id', resolvedParams.id)
            .select()
            .single();

        if (error) throw error;

        const [content] = await withSignedFiles(supabaseServer!, [data]);
        return NextResponse.json({ success: true, content });

    } catch (error: any) {
        console.error("Admin API Error updating member content:", error);
        return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
    }
}

// DELETE a specific member content
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const resolvedParams = await params;
    const { authorized, error: authError } = await verifyAdmin(req);
    if (!authorized) {
        return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 });
    }

    try {
        // First fetch to know if we need to delete files from storage
        const { data: content, error: fetchError } = await supabaseServer!
            .from('member_contents')
            .select('*, member_gallery_images(*)')
            .eq('id', resolvedParams.id)
            .single();
            
        if (fetchError) throw fetchError;

        // Note: The actual files in the 'member-private-files' bucket should be deleted too.
        // We'll extract paths and delete them.
        const pathsToDelete: string[] = [];
        
        if (content.type === 'pdf' || content.type === 'audio') {
            if (content.file_url) {
                pathsToDelete.push(content.file_url);
            }
            if (content.file_url_en) {
                pathsToDelete.push(content.file_url_en);
            }
            if (content.cover_image_url) {
                pathsToDelete.push(content.cover_image_url);
            }
        } else if (content.type === 'gallery' && content.member_gallery_images) {
            content.member_gallery_images.forEach((img: any) => {
                 if (img.image_url) pathsToDelete.push(img.image_url);
            });
        }

        if (pathsToDelete.length > 0) {
            // we remove the public URL part to get the storage path
            // e.g. "https://xxxx.supabase.co/storage/v1/object/public/member-private-files/path/to/file"
            // -> "path/to/file"
            const cleanedPaths = pathsToDelete.map(url => {
                const parts = url.split('/member-private-files/');
                return parts.length > 1 ? parts[1] : url;
            });
            const { error: storageError } = await supabaseServer!
                .storage
                .from('member-private-files')
                .remove(cleanedPaths);
                
            if (storageError) {
                console.warn("Failed to delete some files from storage", storageError);
            }
        }

        // Delete from DB (cascade restricts will delete member_gallery_images automatically)
        const { error: deleteError } = await supabaseServer!
            .from('member_contents')
            .delete()
            .eq('id', resolvedParams.id);

        if (deleteError) throw deleteError;

        return NextResponse.json({ success: true });

    } catch (error: any) {
        console.error("Admin API Error deleting member content:", error);
        return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
    }
}
