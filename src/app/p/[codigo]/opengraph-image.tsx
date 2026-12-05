import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { APP_URL } from '../../../lib/config';
import { loadParish, PARISH_ART, parseParishCode } from './parish';

// A imagem que o WhatsApp mostra com o link da paróquia: a foto da igreja (ou a
// pintura), quem convida e o nome da paróquia, em letra grande.
export const alt = 'Convite para a paróquia · Garabandal+';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

async function publicImage(path: string, type: string) {
  try {
    const file = await readFile(join(process.cwd(), 'public', path));
    return `data:${type};base64,${file.toString('base64')}`;
  } catch {
    return `${APP_URL}${path}`;
  }
}

export default async function Image({ params }: { params: Promise<{ codigo: string }> }) {
  const code = parseParishCode((await params).codigo);
  const parish = code ? await loadParish(code) : null;
  const details = parish && parish !== 'unknown' ? parish : null;
  const art = details?.photoUrl ?? await publicImage(PARISH_ART, 'image/jpeg');
  const icon = await publicImage('/images/app-icon-512.png', 'image/png');
  const from = details?.priestName ? `${details.priestName} convida você` : 'Convite para a paróquia';
  const name = details?.name ?? 'Sua paróquia no app';
  const long = name.length > 28;

  return new ImageResponse(
    (
      <div style={{ background: '#0B0C0F', display: 'flex', height: '100%', position: 'relative', width: '100%' }}>
        <img alt="" height={630} src={art} style={{ height: 630, left: 0, objectFit: 'cover', position: 'absolute', top: 0, width: 1200 }} width={1200} />
        <div style={{ backgroundImage: 'linear-gradient(90deg, rgba(11,12,15,0.94) 0%, rgba(11,12,15,0.75) 50%, rgba(11,12,15,0.1) 85%)', display: 'flex', height: '100%', left: 0, position: 'absolute', top: 0, width: '100%' }} />
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between', padding: '56px 64px', position: 'relative', width: '100%' }}>
          <div style={{ alignItems: 'center', display: 'flex' }}>
            <img alt="" height={72} src={icon} style={{ borderRadius: 17, marginRight: 20 }} width={72} />
            <div style={{ color: '#FFFFFF', display: 'flex', fontSize: 40 }}>Garabandal+</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 900 }}>
            <div style={{ color: 'rgba(255,255,255,0.8)', display: 'flex', fontSize: 44 }}>{from}</div>
            <div style={{ color: '#FFFFFF', display: 'flex', fontSize: long ? 76 : 96, letterSpacing: -2, lineHeight: 1.04, marginTop: 10 }}>{name}</div>
            {details?.place ? <div style={{ color: 'rgba(255,255,255,0.8)', display: 'flex', fontSize: 40, marginTop: 16 }}>{details.place}</div> : null}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
