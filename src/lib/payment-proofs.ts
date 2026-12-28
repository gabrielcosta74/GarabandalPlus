import { randomUUID } from 'node:crypto';
import { detectDocumentType } from './ledger/document-rules';
import { MAX_PROOF_BYTES, type ProofProblem } from './proof-file';
import { supabaseServer } from './supabase';

export const PROOFS_BUCKET = 'payment-proofs';

const DONATION_PROOF = /^donations\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:pdf|jpg|png|webp|heic))$/;

type ProofFile = { bytes: Uint8Array; mime: string; extension: string };

export const PROOF_ANSWERS: Record<ProofProblem, { status: number; message: string }> = {
    type: { status: 415, message: 'Tipo de ficheiro inválido. Use JPG, PNG, WEBP, HEIC ou PDF.' },
    size: { status: 413, message: 'Ficheiro demasiado grande (máximo 10 MB).' },
    failed: { status: 400, message: 'O ficheiro não chegou inteiro. Tente novamente.' },
};

/**
 * Reads a file sent as the request body, with nothing around it: proxy.ts only lets 10 MB
 * through and silently cuts the rest, so base64 or a form would lose the end of a big file.
 */
export async function readProof(request: Request): Promise<ProofFile | ProofProblem> {
    const declared = Number(request.headers.get('content-length') || 0);
    if (declared > MAX_PROOF_BYTES) return 'size';

    const bytes = new Uint8Array(await request.arrayBuffer());
    // Without a declared length nobody can tell a file near the limit from one proxy.ts cut.
    if (bytes.length > (declared ? MAX_PROOF_BYTES : MAX_PROOF_BYTES - 1024 * 1024)) return 'size';
    if (bytes.length === 0 || (declared && bytes.length !== declared)) return 'failed';

    const type = detectDocumentType(bytes);
    return type ? { bytes, ...type } : 'type';
}

/** Keeps the proof of a donation and returns its path, never an address. */
export async function saveDonationProof({ bytes, mime, extension }: ProofFile): Promise<string> {
    if (!supabaseServer) throw new Error('Supabase não configurado');
    const path = `donations/${randomUUID()}.${extension}`;
    const { error } = await supabaseServer.storage.from(PROOFS_BUCKET).upload(path, bytes, { contentType: mime });
    if (error) throw error;
    return path;
}

/** True only for a file that saveDonationProof left in the bucket. Throws when storage does not answer. */
export async function isDonationProof(path: string): Promise<boolean> {
    const name = path.match(DONATION_PROOF)?.[1];
    if (!name) return false;
    if (!supabaseServer) throw new Error('Supabase não configurado');
    const { data, error } = await supabaseServer.storage.from(PROOFS_BUCKET).list('donations', { search: name, limit: 1 });
    if (error) throw error;
    return Boolean(data?.some(file => file.name === name));
}
