import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { APP_URL } from '../../../lib/config';
import { INVITE_ART, inviteMetaLine, loadInvite, parseCode } from './invite';

// A imagem que o WhatsApp, o iMessage e o Facebook mostram com o link do convite:
// a pintura da oração, quem convida, o título e quantas pessoas vão rezar.
export const alt = 'Convite para rezar juntos · Garabandal+';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** A imagem em `public/` lida do disco; se não estiver lá, pelo endereço do site. */
async function publicImage(path: string, type: string) {
  try {
    const file = await readFile(join(process.cwd(), 'public', path));
    return `data:${type};base64,${file.toString('base64')}`;
  } catch {
    return `${APP_URL}${path}`;
  }
}

export default async function Image({ params }: { params: Promise<{ codigo: string }> }) {
  const code = parseCode((await params).codigo);
  const preview = code ? await loadInvite(code) : null;
  const details = preview && preview !== 'unknown' ? preview : null;
  const art = await publicImage(INVITE_ART[details?.practice ?? 'custom'], 'image/jpeg');
  const icon = await publicImage('/images/app-icon-512.png', 'image/png');
  const from = details?.creatorName ? `Convite de ${details.creatorName}` : 'Convite para rezar';
  const meta = details ? inviteMetaLine(details, false) : '';

  // Lida pequena no telemóvel (cerca de 1/3 do tamanho): pouco texto e grande.
  // O título da oração vai no cartão do WhatsApp, por baixo da imagem.
  return new ImageResponse(
    (
      <div style={{ background: '#0B0C0F', display: 'flex', height: '100%', position: 'relative', width: '100%' }}>
        <img alt="" height={630} src={art} style={{ height: 630, left: 0, objectFit: 'cover', objectPosition: 'center 12%', position: 'absolute', top: 0, width: 1200 }} width={1200} />
        <div style={{ backgroundImage: 'linear-gradient(90deg, rgba(11,12,15,0.92) 0%, rgba(11,12,15,0.7) 45%, rgba(11,12,15,0.05) 80%)', display: 'flex', height: '100%', left: 0, position: 'absolute', top: 0, width: '100%' }} />
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between', padding: '56px 64px', position: 'relative', width: '100%' }}>
          <div style={{ alignItems: 'center', display: 'flex' }}>
            <img alt="" height={72} src={icon} style={{ borderRadius: 17, marginRight: 20 }} width={72} />
            <div style={{ color: '#FFFFFF', display: 'flex', fontSize: 40 }}>Garabandal+</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ color: 'rgba(255,255,255,0.8)', display: 'flex', fontSize: 44 }}>{from}</div>
            <div style={{ color: '#FFFFFF', display: 'flex', fontSize: 104, letterSpacing: -3, lineHeight: 1.02, marginTop: 10 }}>Vamos rezar</div>
            <div style={{ color: '#FFFFFF', display: 'flex', fontSize: 104, letterSpacing: -3, lineHeight: 1.02 }}>juntos</div>
            {meta ? <div style={{ color: 'rgba(255,255,255,0.8)', display: 'flex', fontSize: 40, marginTop: 18 }}>{meta}</div> : null}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
