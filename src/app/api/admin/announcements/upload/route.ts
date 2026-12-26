import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import sharp from 'sharp';
import { supabaseServer } from '../../../../../lib/supabase';
import { verifyAdmin } from '../../../../../lib/admin-auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_SIDE = 1600;

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Fotografias e PDF dos avisos da app. A fotografia é refeita aqui: fica com
 * 1600 px no máximo (abre depressa no telemóvel) e sem a localização nem os
 * outros dados que a câmara guarda. Devolve o tamanho, que a app precisa para o desenho.
 */
export async function POST(req: Request) {
    if (!supabaseServer) return fail('Database Config Error', 500);
    const admin = await verifyAdmin(req);
    if (!admin.authorized) return fail(admin.error || 'Unauthorized', admin.error === 'Forbidden: Not an Admin' ? 403 : 401);

    const form = await req.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File)) return fail('Falta o ficheiro.');
    if (file.size > MAX_BYTES) return fail('O ficheiro tem mais de 20 MB.', 413);
    const input = Buffer.from(await file.arrayBuffer());

    let output: { body: Buffer; type: string; ext: string; width?: number; height?: number };
    if (input.subarray(0, 5).toString('latin1') === '%PDF-') {
        output = { body: input, type: 'application/pdf', ext: 'pdf' };
    } else {
        try {
            const { data, info } = await sharp(input)
                .rotate()
                .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
                .webp({ quality: 84 })
                .toBuffer({ resolveWithObject: true });
            output = { body: data, type: 'image/webp', ext: 'webp', width: info.width, height: info.height };
        } catch {
            return fail('Não consegui ler o ficheiro. Use uma fotografia JPG, PNG ou WebP, ou um PDF.', 415);
        }
    }

    const hash = crypto.createHash('sha256').update(output.body).digest('hex').slice(0, 24);
    const path = `app-avisos/${hash}.${output.ext}`;
    const bucket = supabaseServer.storage.from('posts-media');
    const { error } = await bucket.upload(path, output.body, { contentType: output.type, upsert: true, cacheControl: '31536000' });
    if (error) {
        console.error('Announcement upload:', error);
        return fail('Não foi possível guardar o ficheiro.', 500);
    }
    return NextResponse.json({ url: bucket.getPublicUrl(path).data.publicUrl, width: output.width ?? null, height: output.height ?? null, pdf: output.ext === 'pdf' });
}
