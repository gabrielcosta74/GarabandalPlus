import { useCallback } from 'react';

import { useToast } from '../Toasts';
import { countOf, errorText, json, type FileRow, type FilesApi, type GroupResult } from './shared';

const URL = '/api/admin/contabilidade/ficheiros/grupo';

/** Moves, deletes and brings back one file or many. What can be undone offers «Desfazer». */
export function useGroupActions(api: FilesApi, changed: () => void) {
  const toast = useToast();

  /** Returns the ids that changed. What failed is said, and never stops the rest. */
  const run = useCallback(async (body: unknown, failure: string, words: (done: number) => { title: string; description?: string; undo?: (done: string[]) => void }): Promise<string[]> => {
    try {
      const { done, failed } = await api(URL, json('POST', body)) as GroupResult;
      if (done.length) {
        changed();
        const { undo, ...text } = words(done.length);
        toast({ ...text, action: undo && { label: 'Desfazer', onClick: () => undo(done) } });
      }
      if (failed.length) {
        const reasons = [...new Set(failed.map(item => item.message))];
        toast({ tone: 'error', duration: 8000, title: failed.length === 1 ? `${failure}: ${failed[0].fileName}` : `${failure}: ${countOf(failed.length)}`, description: reasons.join(' ') });
      }
      return done;
    } catch (error) {
      toast({ tone: 'error', title: failure, description: errorText(error, 'Tenta de novo.') });
      return [];
    }
  }, [api, changed, toast]);

  const restore = useCallback((ids: string[]) => run({ action: 'restore', ids }, 'Não foi possível repor', done => ({
    title: done === 1 ? 'Documento reposto' : `${done} documentos repostos`, description: 'Na mesma pasta e nos mesmos pagamentos.',
  })), [run]);

  const trash = useCallback((ids: string[]) => run({ action: 'trash', ids }, 'Não foi possível apagar', done => ({
    title: done === 1 ? 'Documento no lixo' : `${done} documentos no lixo`, description: 'Ficam lá 30 dias.', undo: back => void restore(back),
  })), [run, restore]);

  const purge = useCallback((ids: string[]) => run({ action: 'purge', ids }, 'Não foi possível apagar', done => ({
    title: done === 1 ? 'Documento apagado de vez' : `${done} documentos apagados de vez`,
  })), [run]);

  const move = useCallback((files: FileRow[], folderId: string | null, name: string) => {
    const before = new Map(files.map(file => [file.id, file.folderId]));
    return run({ action: 'move', moves: files.map(file => ({ id: file.id, folderId })) }, 'Não foi possível mover', done => ({
      title: done === 1 ? `Movido para ${name}` : `${done} documentos movidos para ${name}`,
      undo: back => void run({ action: 'move', moves: back.map(id => ({ id, folderId: before.get(id) ?? null })) }, 'Não foi possível desfazer', count => ({
        title: count === 1 ? 'De volta à pasta anterior' : 'De volta às pastas anteriores',
      })),
    }));
  }, [run]);

  return { move, trash, restore, purge };
}
