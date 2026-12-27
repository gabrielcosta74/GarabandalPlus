import { logAdminAudit } from '../../../../../../../../lib/admin-audit';
import { isDocumentKind } from '../../../../../../../../lib/ledger/document-rules';
import { filesReady, getFile, unlinkFile, updateFile } from '../../../../../../../../lib/ledger/files';
import { db, requireAdmin } from '../../../../../../../../lib/ledger/server';
import { trashFiles } from '../../../../../../../../lib/ledger/trash';

/** The file, when it's linked to this movement (through any link). */
async function linkedFile(movementId: string, docId: string) {
  const file = await getFile(docId);
  return file && file.links.some(link => link.type === 'bank_transaction' && link.targetId === movementId) ? file : null;
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const UUID = /^[0-9a-f-]{36}$/i;

/** Changes what a file is (invoice, receipt, proforma…). The month's lock still applies. */
export async function PATCH(req: Request, context: { params: Promise<{ id: string; docId: string }> }) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;
  const { id, docId } = await context.params;
  const body = await req.json().catch(() => null) as { kind?: unknown } | null;
  if (!UUID.test(id) || !UUID.test(docId) || !isDocumentKind(body?.kind)) return Response.json({ error: 'Pedido inválido.' }, { status: 400 });
  if (await filesReady().catch(() => false)) {
    try {
      if (!(await linkedFile(id, docId))) return Response.json({ error: 'Documento não encontrado.' }, { status: 404 });
      await updateFile(docId, { kind: body.kind });
      return Response.json({ ok: true });
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.message : 'Não foi possível mudar o tipo.' }, { status: 409 });
    }
  }
  const { data, error } = await db().from('expense_documents').update({ doc_kind: body.kind })
    .eq('id', docId).eq('bank_transaction_id', id).select('id').maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: error.code === 'P0001' ? 409 : 500 });
  if (!data) return Response.json({ error: 'Documento não encontrado.' }, { status: 404 });
  return Response.json({ ok: true, action: 'deleted' });
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string; docId: string }> }) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;
  const { id, docId } = await context.params;
  if (!UUID.test(id) || !UUID.test(docId)) return Response.json({ error: 'Documento inválido.' }, { status: 400 });

  try {
    const file = await linkedFile(id, docId);
    if (!file) return Response.json({ error: 'Documento não encontrado.' }, { status: 404 });
    // A file that lives in a folder or justifies other movements is only unlinked here.
    if (file.folderId || file.links.length > 1) {
      await unlinkFile(docId, { type: 'bank_transaction', targetId: id });
      await logAdminAudit({ adminEmail: admin.email, action: 'ledger.file.unlink', details: { bank_transaction_id: id, document_id: docId } });
      return Response.json({ ok: true, action: 'unlinked' });
    }
    // Kept for 30 days: «Desfazer» and the trash bring it back to this payment.
    const { failed } = await trashFiles([docId], admin.email);
    if (failed.length) return Response.json({ error: failed[0].message }, { status: 409 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Não foi possível tirar o documento.' }, { status: 409 });
  }
  await logAdminAudit({ adminEmail: admin.email, action: 'ledger.remove_document', details: { bank_transaction_id: id, document_id: docId } });
  return Response.json({ ok: true, action: 'trashed' });
}
