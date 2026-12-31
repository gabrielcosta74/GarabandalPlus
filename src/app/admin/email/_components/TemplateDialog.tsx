"use client";

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, X } from 'lucide-react';
import { EMPTY_DESIGN, SENDERS, buildEmail, type SenderId } from './email-template';
import { loadSignatureSettings } from './email-html';
import { TEMPLATES, type MailTemplate } from './email-templates';

export function SenderChoice({ value, onChange }: { value: SenderId; onChange: (sender: SenderId) => void }) {
    return (
        <div className="mbx-t-choice" role="radiogroup" aria-label="Quem escreve">
            {(Object.keys(SENDERS) as SenderId[]).map((id) => (
                <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)}>{SENDERS[id].label}</button>
            ))}
        </div>
    );
}

/** Escolher um texto pronto, vendo-o como vai chegar. */
export default function TemplateDialog({ reply, from, sender, greeting, onSender, onUse, onClose }: {
    reply: boolean;
    from: string | null;
    sender: SenderId;
    greeting: string;
    onSender: (sender: SenderId) => void;
    onUse: (template: MailTemplate) => void;
    onClose: () => void;
}) {
    const [use, setUse] = useState<MailTemplate['use']>(reply ? 'reply' : 'new');
    const [picked, setPicked] = useState<string | null>(null);
    const listed = TEMPLATES.filter((t) => t.use === use);
    // No computador mostra-se logo o primeiro; no telemóvel vê-se primeiro a lista.
    const shown = listed.find((t) => t.id === picked) || listed[0];
    const topics = [...new Set(listed.map((t) => t.topic))];

    const html = useMemo(() => {
        const content = shown.build(sender);
        return buildEmail({
            subject: content.subject,
            body: `<p>${greeting}</p>${content.body.join('')}`,
            signature: loadSignatureSettings(sender),
            from,
            branded: true,
            design: {
                ...EMPTY_DESIGN, title: content.title, closing: content.closing, button: content.button || null,
                rows: (content.rows || []).map((row) => ({ ...row, value: row.value || `[${row.hint}]` })),
            },
        });
    }, [shown, sender, from, greeting]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            event.stopImmediatePropagation();
            onClose();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [onClose]);

    return (
        <div className="mbx-c-backdrop mbx-c-backdrop--top" onClick={onClose}>
            <div role="dialog" aria-label="Modelos" className={`mbx-t${picked ? ' is-picked' : ''}`} onClick={(e) => e.stopPropagation()}>
                <div className="mbx-c-head">
                    <button type="button" className="mbx-t-back" aria-label="Voltar aos modelos" onClick={() => setPicked(null)}><ArrowLeft size={18} /></button>
                    <strong>Modelos</strong>
                    <div className="mbx-c-head-actions"><button type="button" onClick={onClose} aria-label="Fechar"><X size={16} /></button></div>
                </div>
                <div className="mbx-t-bar">
                    <div className="mbx-t-tabs">
                        {([['reply', 'Responder'], ['new', 'Escrever']] as const).map(([id, label]) => (
                            <button key={id} type="button" aria-pressed={use === id} onClick={() => { setUse(id); setPicked(null); }}>{label}</button>
                        ))}
                    </div>
                    <SenderChoice value={sender} onChange={onSender} />
                </div>
                <div className="mbx-t-main">
                    <nav className="mbx-t-list" aria-label="Situações">
                        {topics.map((topic) => (
                            <section key={topic}>
                                <h3>{topic}</h3>
                                {listed.filter((t) => t.topic === topic).map((t) => (
                                    <button key={t.id} type="button" aria-current={t.id === shown.id || undefined} onClick={() => setPicked(t.id)} onDoubleClick={() => onUse(t)}>
                                        <span>{t.name}</span><ChevronRight size={16} aria-hidden />
                                    </button>
                                ))}
                            </section>
                        ))}
                    </nav>
                    <div className="mbx-t-view">
                        <iframe key={picked} title={`Modelo: ${shown.name}`} sandbox="" srcDoc={html} />
                        <div className="mbx-t-use"><button type="button" className="mbx-c-send" onClick={() => onUse(shown)}>Usar este modelo</button></div>
                    </div>
                </div>
            </div>
        </div>
    );
}
