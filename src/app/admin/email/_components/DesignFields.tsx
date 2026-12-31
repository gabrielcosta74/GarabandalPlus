"use client";

/* eslint-disable @next/next/no-img-element -- as mesmas imagens que seguem no email */
import { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { emailPhoto, type EmailPhotoName } from '../../../../lib/email/photos';
import { CONTACT_EMAIL_ADDRESS } from '../../../../lib/email/ui';
import type { Design } from './email-template';

/** Campo que cresce com o texto, para se ler como no email. */
function Grow({ value, onChange, label, ...rest }: { value: string; onChange: (value: string) => void; label: string; className: string; placeholder: string }) {
    const ref = useRef<HTMLTextAreaElement>(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const fit = () => { el.style.height = '0'; el.style.height = `${el.scrollHeight}px`; };
        fit();
        // A largura muda ao pôr a janela em ecrã inteiro ou rodar o telemóvel.
        let width = el.clientWidth;
        const observer = new ResizeObserver(() => { if (el.clientWidth !== width) { width = el.clientWidth; fit(); } });
        observer.observe(el);
        return () => observer.disconnect();
    }, [value]);
    return <textarea ref={ref} rows={1} aria-label={label} value={value} onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))} {...rest} />;
}

type Props = { design: Design; onChange: (patch: Partial<Design>) => void };

/** As que fazem sentido em qualquer email (as da obra precisam de legenda própria). */
const PHOTO_CHOICES: EmailPhotoName[] = [
    'aldeia-verao', 'aldeia-por-do-sol', 'aldeia-nevoeiro', 'grupo-pinheiros', 'grupo-pinheiros-brasil', 'grupo-burgos', 'grupo-capela', 'irmas-pinheiros',
    'nossa-senhora', 'rosario-murillo', 'novenas-restout', 'biblia-van-gogh', 'meninas', 'fatima-velas', 'lourdes-gruta', 'casa-hoje',
];

/** O topo do email: logótipo, fotografia e título. */
export function DesignTop({ design, onChange }: Props) {
    const [choosing, setChoosing] = useState(false);
    const photo = design.photo && emailPhoto(design.photo);
    return (
        <div className="mbx-d-top">
            <div className="mbx-d-brand">
                <img src="/images/app-icon-512.png" width={32} height={32} alt="" />
                <span>Apostolado de Garabandal</span>
                <button type="button" aria-expanded={choosing} onClick={() => setChoosing((v) => !v)}>{choosing ? 'Fechar' : photo ? 'Trocar fotografia' : 'Juntar fotografia'}</button>
            </div>
            {choosing && (
                <div className="mbx-d-photos">
                    {PHOTO_CHOICES.map((name) => {
                        const { src, alt } = emailPhoto(name);
                        return <button key={name} type="button" title={alt} aria-label={alt} aria-pressed={design.photo === name} onClick={() => { onChange({ photo: name }); setChoosing(false); }}><img src={src} alt="" loading="lazy" /></button>;
                    })}
                </div>
            )}
            {photo && !choosing && (
                <div className="mbx-d-photo"><img src={photo.src} alt={photo.alt} /><button type="button" aria-label="Tirar a fotografia" onClick={() => onChange({ photo: null })}><X size={16} /></button></div>
            )}
            <DesignTitle design={design} onChange={onChange} />
        </div>
    );
}

/** A despedida, por cima da assinatura. */
export function Farewell({ design, onChange }: Props) {
    return <Grow className="mbx-d-closing mbx-d-farewell" label="Despedida" placeholder="Despedida (opcional)" value={design.farewell} onChange={(farewell) => onChange({ farewell })} />;
}

/** O rodapé, tal como sai (Layout, em src/lib/email/ui.ts). */
export function DesignFooter() {
    return (
        <div className="mbx-d-footer">
            <p><strong>Precisa de ajuda?</strong> Fale conosco pelo <u>WhatsApp</u> ou por <u>{CONTACT_EMAIL_ADDRESS}</u>.</p>
            <p>Apostolado de Garabandal</p>
        </div>
    );
}

function DesignTitle({ design, onChange }: Props) {
    return <Grow className="mbx-d-title" label="Título" placeholder="Título (opcional)" value={design.title} onChange={(title) => onChange({ title })} />;
}

/** Quadro de dados, botão e fecho, na ordem em que saem no email. */
export function DesignBlocks({ design, onChange }: Props) {
    const { rows, button } = design;
    const setRow = (index: number, patch: Partial<Design['rows'][number]>) => onChange({ rows: rows.map((row, i) => (i === index ? { ...row, ...patch } : row)) });
    const addRow = () => onChange({ rows: [...rows, { label: '', value: '' }] });
    return (
        <div className="mbx-d">
            {rows.length > 0 && (
                <div className="mbx-d-rows">
                    {rows.map((row, i) => (
                        <div key={i} className="mbx-d-row">
                            <input aria-label="Nome da linha" value={row.label} placeholder="Nome" onChange={(e) => setRow(i, { label: e.target.value })} />
                            <input aria-label={row.label || 'Valor da linha'} value={row.value} placeholder={row.hint || 'valor'} onChange={(e) => setRow(i, { value: e.target.value })} />
                            <button type="button" aria-label={`Tirar ${row.label || 'linha'}`} onClick={() => onChange({ rows: rows.filter((_, j) => j !== i) })}><X size={14} /></button>
                        </div>
                    ))}
                    <div className="mbx-d-rows-foot">
                        <button type="button" onClick={addRow}><Plus size={14} />Linha</button>
                        {rows.some((row) => !row.value.trim()) && <span>As linhas vazias não seguem no email.</span>}
                    </div>
                </div>
            )}
            {button && (
                <div className="mbx-d-button">
                    <span className="mbx-d-pill"><span aria-hidden>{button.label || 'Botão'}</span><input aria-label="Texto do botão" value={button.label} placeholder="Botão" onChange={(e) => onChange({ button: { ...button, label: e.target.value } })} /></span>
                    <input aria-label="Ligação do botão" type="url" value={button.url} placeholder="https://" onChange={(e) => onChange({ button: { ...button, url: e.target.value } })} />
                    <button type="button" aria-label="Tirar o botão" onClick={() => onChange({ button: null })}><X size={14} /></button>
                </div>
            )}
            {(!rows.length || !button) && (
                <div className="mbx-d-add">
                    {!rows.length && <button type="button" onClick={addRow}><Plus size={14} />Quadro de dados</button>}
                    {!button && <button type="button" onClick={() => onChange({ button: { label: '', url: '' } })}><Plus size={14} />Botão</button>}
                </div>
            )}
            <Grow className="mbx-d-closing" label="Frase final" placeholder="Frase final (opcional)" value={design.closing} onChange={(closing) => onChange({ closing })} />
        </div>
    );
}
