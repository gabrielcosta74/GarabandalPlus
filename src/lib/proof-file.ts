/** What a proof of payment may be. Shared by the forms and the server. */
export const MAX_PROOF_BYTES = 10 * 1024 * 1024;

const PROOF_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];

export type ProofProblem = 'type' | 'size' | 'failed';

/** A quick answer before sending. Some browsers do not know HEIC and give no type: the server looks inside the file. */
export function proofProblem(file: { type: string; size: number }): ProofProblem | null {
    if (file.type && !PROOF_TYPES.includes(file.type)) return 'type';
    return file.size > MAX_PROOF_BYTES ? 'size' : null;
}
