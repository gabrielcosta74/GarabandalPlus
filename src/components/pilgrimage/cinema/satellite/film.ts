// Motor do mapa por satélite: terreno, câmara, linha e nomes. Não conhece o React;
// a página recebe o que mudou por callbacks. Só é descarregado perto da secção.
// Coordenadas: 1 unidade = 1 bloco (≈ 228 km, ou `metros` em caminho.json); x para leste, z para sul.
import * as THREE from './vendor/three-slim';
import type { SatelliteRoute } from './routes';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Ponto = [number, number];
type Dados = { n: number; m: number; pontos: Ponto[]; paragens: number[]; blocos: Ponto[]; detalhe: [number, number, number][]; metros?: number; voos?: [number, number][] };
type Vista = { s: number; x: number; y: number; d: number; p: number; b: number; luz: number; r?: number };
type Caixa = [number, number, number, number];
type Bloco = { cx: number; cy: number; u: any; estado: 0 | 1 | 2; tex: any };

export type FilmState = { status: 'playing' | 'paused' | 'ended'; canShowAll: boolean };
export type FilmOptions = {
        route: SatelliteRoute;
        isEn: boolean;
        stage: HTMLElement;
        canvas: HTMLCanvasElement;
        labels: HTMLElement;
        /** Título e cartão da foto: os nomes desviam-se deles. */
        heading: HTMLElement;
        card: HTMLElement;
        onReady: () => void;
        /** Lugar a mostrar (-1 = nenhum) e até onde o caminho já foi feito. */
        onPlace: (index: number, visited: number) => void;
        onState: (state: FilmState) => void;
};
export type Film = { toggle: () => void; showAll: () => void; goTo: (index: number) => void; destroy: () => void };

const METROS_BLOCO = 228000, FPS = 60, PERTO = 1;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const suave = (t: number) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };

/* ------------------------------------------------------------ percurso */
function prepararPercurso(d: Dados) {
    const P: Ponto[] = [], S: number[] = [], paragens: number[] = [], voo: Ponto = [-1, -1];
    let acc = 0;
    d.pontos.forEach((p, i) => {
        if (i) {
            const q = d.pontos[i - 1], L = Math.hypot(p[0] - q[0], p[1] - q[1]);
            if (L > 1e-7) {
                const n = Math.ceil(L / 0.008);
                for (let k = 1; k <= n; k++) { P.push([mix(q[0], p[0], k / n), mix(q[1], p[1], k / n)]); S.push(acc + L * k / n); }
                acc += L;
            }
        } else { P.push(p); S.push(0); }
        const j = d.paragens.indexOf(i);
        if (j >= 0) paragens[j] = acc;
        if (d.voos?.[0]?.[0] === i) voo[0] = acc;
        if (d.voos?.[0]?.[1] === i) voo[1] = acc;
    });
    const em = (s: number): Ponto => {
        let a = 0, b = S.length - 1;
        while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; }
        const t = clamp((s - S[a]) / (S[b] - S[a] || 1));
        return [mix(P[a][0], P[b][0], t), mix(P[a][1], P[b][1], t)];
    };
    return { P, S, paragens, voo, total: acc, em };
}

type Percurso = ReturnType<typeof prepararPercurso>;
const CANAIS = ['s', 'x', 'y', 'd', 'p', 'b', 'luz'] as const;
type Canal = (typeof CANAIS)[number];

/* ------------------------------------------------------------ guião da câmara */
function gauss(a: number[], sigma: number) {
    const r = Math.ceil(sigma * 3), k: number[] = []; let s = 0;
    for (let i = -r; i <= r; i++) { const w = Math.exp(-i * i / (2 * sigma * sigma)); k.push(w); s += w; }
    return a.map((_, i) => { let v = 0; for (let j = -r; j <= r; j++) v += k[j + r] * a[clamp(i + j, 0, a.length - 1)]; return v / s; });
}
function escreverGuiao(rota: Percurso, vista: number, geral: { x: number; y: number }, GARA: number) {
    const T: Record<Canal, number[]> = { s: [], x: [], y: [], d: [], p: [], b: [], luz: [] };
    const chegada: number[] = [];
    const quadro = (o: Vista) => { for (const k of CANAIS) T[k].push(o[k]); };
    const seg = (dur: number, f: (t: number) => Vista) => { const n = Math.round(dur * FPS); for (let i = 0; i < n; i++) quadro(f(i / n)); };
    const at = rota.paragens, L0 = rota.em(0);
    const longe = { x: geral.x, y: geral.y, d: vista, p: 64, b: 0 };
    seg(1.8, () => ({ s: 0, ...longe, luz: 0 }));
    seg(2.3, (t) => { const e = suave(t); return { s: 0, x: mix(longe.x, L0[0], e), y: mix(longe.y, L0[1], e), d: Math.exp(mix(Math.log(vista), Math.log(PERTO), e)), p: mix(64, 50, e), b: 0, luz: 0 }; });
    let rumo = 0;
    for (let i = 0; i < at.length; i++) {
        const g = i === GARA, pos = rota.em(at[i]);
        chegada[i] = T.s.length;
        const giro = g ? 16 : 0;
        seg(g ? 3.6 : 1.5, (t) => ({ s: at[i], x: pos[0], y: pos[1], d: g ? .36 : PERTO, p: g ? 38 : 48, b: rumo + giro * t, luz: g ? suave(t * 2) : i > GARA ? 1 : 0 }));
        rumo += giro;
        if (i === at.length - 1) break;
        const L = at[i + 1] - at[i], q = rota.em(at[i + 1]), de = rumo;
        const dx = q[0] - pos[0], dy = q[1] - pos[1];
        const novo = clamp(Math.atan2(dx, -dy) * 180 / Math.PI * .22, -18, 18);
        const alto = clamp(Math.hypot(dx, dy) * 1.15, PERTO, 2);
        seg(.75 + .4 * L, (t) => { const s = at[i] + L * suave(t), h = rota.em(s); return { s, x: h[0], y: h[1], d: alto, p: 51, b: mix(de, novo, suave(t)), luz: i >= GARA ? 1 : 0 }; });
        rumo = novo;
    }
    const focoNoFim = GARA === at.length - 1, fim = T.s.length, F = rota.em(at[at.length - 1]);
    seg(2.6, (t) => { const e = suave(t); return { s: rota.total, x: mix(F[0], longe.x, e), y: mix(F[1], longe.y, e), d: Math.exp(mix(Math.log(focoNoFim ? .36 : PERTO), Math.log(vista), e)), p: mix(focoNoFim ? 38 : 48, 64, e), b: mix(rumo, 0, e), luz: 1 }; });
    seg(.6, () => ({ s: rota.total, ...longe, luz: 1 }));
    T.d = gauss(T.d.map(Math.log), .36 * FPS).map(Math.exp);
    T.x = gauss(T.x, .24 * FPS); T.y = gauss(T.y, .24 * FPS);
    T.p = gauss(T.p, .45 * FPS); T.b = gauss(T.b, .7 * FPS);
    const n = T.s.length;
    const ler = (seg_: number): Vista => {
        const f = clamp(seg_ * FPS, 0, n - 1), i = Math.floor(f), j = Math.min(n - 1, i + 1), o = {} as Vista;
        for (const k of CANAIS) o[k] = mix(T[k][i], T[k][j], f - i);
        return o;
    };
    return { ler, dur: (n - 1) / FPS, chegada: chegada.map((c) => c / FPS), fim: fim / FPS };
}

/* ------------------------------------------------------------ shaders */
const ALTURA = (metros: number) => /* glsl */`
uniform sampler2D tAlt, tAltG; uniform vec3 rG1; uniform vec2 regiao; uniform float exagero;
float pena(vec2 q){ vec2 a = smoothstep(vec2(0.), vec2(.12), q) * smoothstep(vec2(0.), vec2(.12), 1. - q); return a.x * a.y; }
float altura(vec2 p){
    float a = texture2D(tAlt, p / regiao).r; a = a * a * 4800.;
    vec2 q = (p - rG1.xy) / rG1.z;
    if (q.x > 0. && q.y > 0. && q.x < 1. && q.y < 1.) { float g = texture2D(tAltG, q).r; a = mix(a, g * g * 4800., pena(q)); }
    return a * exagero / ${metros.toFixed(1)};
}`;
const RUIDO = /* glsl */`float ruido(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - .5; }`;
const chaoV = (metros: number) => /* glsl */`
${ALTURA(metros)}
varying vec2 vP; varying float vD;
void main(){ vP = position.xz; vec4 m = viewMatrix * vec4(position.x, altura(vP), position.z, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }`;
const chaoF = /* glsl */`
precision highp float;
uniform sampler2D tBase, tBloco, tRasto;
#ifdef DETALHE
uniform sampler2D tG1, tG2; uniform vec3 rG1, rG2; uniform float mG;
#endif
uniform vec3 fundo; uniform vec2 regiao, bloco, cabeca, gara; uniform float mBloco, luzG, dist, raio;
varying vec2 vP; varying float vD;
${RUIDO}
float pena(vec2 q){ vec2 a = smoothstep(vec2(0.), vec2(.2), q) * smoothstep(vec2(0.), vec2(.2), 1. - q); return a.x * a.y; }
void main(){
    vec2 uv = vP / regiao;
    vec3 c = mix(texture2D(tBase, uv).rgb, texture2D(tBloco, vP - bloco).rgb, mBloco);
#ifdef DETALHE
    vec2 q1 = (vP - rG1.xy) / rG1.z, q2 = (vP - rG2.xy) / rG2.z;
    c = mix(c, texture2D(tG1, q1).rgb, mG * pena(clamp(q1, 0., 1.)));
    c = mix(c, texture2D(tG2, q2).rgb, mG * pena(clamp(q2, 0., 1.)));
#endif
    vec2 h = (vP - cabeca) / raio, g = (vP - gara) / dist;
    // a cor vê-se sempre; junto ao caminho feito e à volta da luz fica mais viva
    c *= .88 + texture2D(tRasto, uv).r * .14 + .14 * exp(-dot(h, h) * 1.4);
    c += luzG * (vec3(1., .99, .96) * .10 * exp(-dot(g, g) * 900.) + c * .26 * exp(-dot(g, g) * 60.));
    // as bordas da região e o horizonte dissolvem-se no fundo da página
    float b = smoothstep(.0, 1.1, vP.y) * smoothstep(.0, .5, vP.x) * (1. - smoothstep(regiao.x - 1.4, regiao.x - .1, vP.x)) * (1. - smoothstep(regiao.y - 1.3, regiao.y - .3, vP.y));
    c *= b * (1. - smoothstep(dist * 1.3, dist * 2.5, vD));
    gl_FragColor = vec4(fundo + c * (1. - fundo) + ruido(gl_FragCoord.xy) / 255. * min(1., c.b * 60.), 1.);
}`;
const linhaV = (metros: number) => /* glsl */`
${ALTURA(metros)}
attribute vec2 dir; attribute float lado, s;
uniform vec2 ecra; uniform float larg, folga;
varying float vL, vS;
vec4 proj(vec2 p){ return projectionMatrix * viewMatrix * vec4(p.x, altura(p) + folga, p.y, 1.); }
void main(){
    vec4 a = proj(position.xz), b = proj(position.xz + dir * folga * 1.5);
    vec2 n = (b.xy / b.w - a.xy / a.w) * ecra; float l = length(n); n = l > 1e-5 ? vec2(-n.y, n.x) / l : vec2(0., 1.);
    a.xy += n * lado * larg / ecra * a.w * 2.;
    vL = lado; vS = s; gl_Position = a;
}`;
const linhaF = /* glsl */`
precision highp float;
uniform float ate, fila, dist; uniform vec2 voo; varying float vL, vS;
void main(){
    float a = 1. - smoothstep(.6, 1., abs(vL)), feito = step(vS, ate);
    // de avião o caminho vai a tracejado
    if (vS > voo.x && vS < voo.y) { float t = fract((vS - voo.x) / (dist * .034)); a *= smoothstep(0., .08, t) * (1. - smoothstep(.55, .63, t)); }
    // contorno escuro por baixo; por cima, branco no caminho feito e ténue no que falta
    gl_FragColor = fila < .5 ? vec4(.02, .03, .04, a * mix(.18, .55, feito)) : vec4(1., 1., 1., a * mix(.34, 1., feito));
}`;
const pontoV = (metros: number) => /* glsl */`
${ALTURA(metros)}
uniform vec2 ecra; uniform float tam, folga; uniform vec2 onde; varying vec2 vQ;
void main(){ vQ = position.xy; vec4 a = projectionMatrix * viewMatrix * vec4(onde.x, altura(onde) + folga, onde.y, 1.); a.xy += position.xy * tam / ecra * a.w * 2.; gl_Position = a; }`;
const pontoF = /* glsl */`
precision highp float; uniform float forca; varying vec2 vQ;
void main(){ float r = length(vQ); if (r > 1.) discard; float n = exp(-r * r * 220.); float h = pow(1. - r, 3.2) * .42; gl_FragColor = vec4(vec3(n + h) * forca, 1.); }`;

/* ------------------------------------------------------------ cena */
/** Prepara o mapa. Devolve null se entretanto a página saiu; lança erro se não houver WebGL. */
export async function createSatelliteFilm(o: FilmOptions, sinal: AbortSignal): Promise<Film | null> {
    const { route, stage: palco, canvas: tela } = o, GARA = route.focus, ULTIMO = route.places.length - 1;
    const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const movel = matchMedia('(max-width: 767px), (pointer: coarse)').matches;

    // guarda o ficheiro comprimido: voltar a um lugar não descarrega outra vez
    const ficheiros = new Map<string, Promise<Blob>>();
    const ficheiro = (nome: string) => {
        let f = ficheiros.get(nome);
        if (!f) {
            f = fetch(`${route.base}/${nome}.webp`, { signal: sinal }).then((r) => { if (!r.ok) throw new Error(`${nome}: ${r.status}`); return r.blob(); });
            f.catch(() => ficheiros.delete(nome));
            ficheiros.set(nome, f);
        }
        return f;
    };
    const imagem = async (nome: string, mip = true) => {
        const bmp = await createImageBitmap(await ficheiro(nome), { colorSpaceConversion: 'none' });
        const t = new THREE.Texture(bmp);
        t.flipY = false; t.colorSpace = THREE.NoColorSpace;
        t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
        t.anisotropy = movel ? 4 : 8; t.needsUpdate = true;
        return t;
    };

    const resposta = await fetch(`${route.base}/caminho.json`, { signal: sinal });
    if (!resposta.ok) throw new Error(`caminho.json: ${resposta.status}`);
    const d: Dados = await resposta.json();
    const [tBase, tAlt, tAltG] = await Promise.all([imagem(movel ? 'base_m' : 'base'), imagem('alt', false), imagem('g_alt', false)]);
    if (sinal.aborted) return null;
    const rota = prepararPercurso(d), metros = d.metros ?? METROS_BLOCO;
    const R = new THREE.WebGLRenderer({ canvas: tela, antialias: false, powerPreference: 'high-performance' });
    R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping;
    const cinza = 12 / 255;
    R.setClearColor(new THREE.Color().setRGB(cinza, cinza, cinza, THREE.LinearSRGBColorSpace), 1);
    const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, .01, 60);
    const vazio = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); vazio.needsUpdate = true;

    // rasto de luz: carimbos suaves ao longo do caminho, sem arestas
    const RW = 256, RH = Math.round(256 * d.m / d.n), rc = document.createElement('canvas'); rc.width = RW; rc.height = RH;
    const rx = rc.getContext('2d')!, tRasto = new THREE.CanvasTexture(rc); tRasto.flipY = false; tRasto.colorSpace = THREE.NoColorSpace; tRasto.generateMipmaps = false; tRasto.minFilter = THREE.LinearFilter;
    const carimbo = document.createElement('canvas'); carimbo.width = carimbo.height = 64;
    { const c = carimbo.getContext('2d')!, g = c.createRadialGradient(32, 32, 0, 32, 32, 32); for (let i = 0; i <= 12; i++) { const r = i / 12, v = Math.round(255 * (Math.exp(-r * r * 3.4) - Math.exp(-3.4)) / (1 - Math.exp(-3.4))); g.addColorStop(r, `rgb(${v},${v},${v})`); } c.fillStyle = g; c.fillRect(0, 0, 64, 64); }
    let rastoAte = -1;
    function pintarRasto(s: number) {
        if (Math.abs(s - rastoAte) < .004) return;
        if (s < rastoAte || rastoAte < 0) { rx.globalCompositeOperation = 'source-over'; rx.fillStyle = '#000'; rx.fillRect(0, 0, RW, RH); rastoAte = 0; if (s <= .001) { tRasto.needsUpdate = true; return; } }
        rx.globalCompositeOperation = 'lighten';
        const k = RW / d.n, r = .62 * k;
        for (let u = Math.floor(rastoAte / .06) * .06; u <= s; u += .06) { const [x, y] = rota.em(u); rx.drawImage(carimbo, x * k - r, y * k - r, r * 2, r * 2); }
        rastoAte = s; tRasto.needsUpdate = true;
    }

    const U = {
        tBase: { value: tBase }, tAlt: { value: tAlt }, tAltG: { value: tAltG }, tRasto: { value: tRasto }, tG1: { value: vazio }, tG2: { value: vazio },
        rG1: { value: new THREE.Vector3(...d.detalhe[0]) }, rG2: { value: new THREE.Vector3(...d.detalhe[1]) }, regiao: { value: new THREE.Vector2(d.n, d.m) },
        fundo: { value: new THREE.Vector3(cinza, cinza, cinza) }, cabeca: { value: new THREE.Vector2() }, gara: { value: new THREE.Vector2(...rota.em(rota.paragens[GARA])) },
        mG: { value: 0 }, luzG: { value: 0 }, dist: { value: 5 }, raio: { value: .5 }, exagero: { value: 3 }, voo: { value: new THREE.Vector2(...rota.voo) },
        ecra: { value: new THREE.Vector2(1, 1) }, ate: { value: 0 }, folga: { value: .002 },
    };

    // chão: um bloco por mosaico; grelha mais fina no lugar em destaque
    const eixo = (o: number, det: number) => {
        const a = new Set<number>(); const n = movel ? 36 : 48;
        for (let i = 0; i <= n; i++) a.add(+(o + i / n).toFixed(6));
        const f = movel ? 160 : 256; const [i0, i1] = [Math.max(o, det), Math.min(o + 1, det + d.detalhe[0][2])];
        for (let v = i0; v <= i1; v += d.detalhe[0][2] / f * 2) a.add(+v.toFixed(6));
        return [...a].sort((p, q) => p - q);
    };
    const blocos = new Map<string, Bloco>(), comDetalhe = new Set(d.blocos.map((b) => b.join('_')));
    for (let cx = 0; cx < d.n; cx++) for (let cy = 0; cy < d.m; cy++) {
        const xs = eixo(cx, d.detalhe[0][0]), ys = eixo(cy, d.detalhe[0][1]);
        const v = new Float32Array(xs.length * ys.length * 3), idx: number[] = []; let k = 0;
        for (const y of ys) for (const x of xs) { v[k] = x; v[k + 2] = y; k += 3; }
        for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i, b = a + xs.length; idx.push(a, b, a + 1, a + 1, b, b + 1); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setIndex(idx);
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx + .5, .03, cy + .5), .75);
        const u = { ...U, tBloco: { value: vazio }, mBloco: { value: 0 }, bloco: { value: new THREE.Vector2(cx, cy) } };
        const [gx, gy, gl] = d.detalhe[0], tem = cx < gx + gl && cx + 1 > gx && cy < gy + gl && cy + 1 > gy;
        cena.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: chaoV(metros), fragmentShader: chaoF, defines: tem ? { DETALHE: 1 } : {} })));
        blocos.set(`${cx}_${cy}`, { cx, cy, u, estado: 0, tex: null });
    }

    // linha
    const n = rota.P.length, pos = new Float32Array(n * 6), dir = new Float32Array(n * 4), lado = new Float32Array(n * 2), ss = new Float32Array(n * 2), li: number[] = [];
    for (let i = 0; i < n; i++) {
        const a = rota.P[Math.max(0, i - 1)], b = rota.P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        for (let k = 0; k < 2; k++) { const j = i * 2 + k; pos[j * 3] = rota.P[i][0]; pos[j * 3 + 2] = rota.P[i][1]; dir[j * 2] = (b[0] - a[0]) / l; dir[j * 2 + 1] = (b[1] - a[1]) / l; lado[j] = k ? 1 : -1; ss[j] = rota.S[i]; }
        if (i < n - 1) li.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); lg.setAttribute('dir', new THREE.BufferAttribute(dir, 2)); lg.setAttribute('lado', new THREE.BufferAttribute(lado, 1)); lg.setAttribute('s', new THREE.BufferAttribute(ss, 1)); lg.setIndex(li);
    const linha = (larg: number, fila: number) => {
        const m = new THREE.Mesh(lg, new THREE.ShaderMaterial({ uniforms: { ...U, larg: { value: larg }, fila: { value: fila } }, vertexShader: linhaV(metros), fragmentShader: linhaF, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
        m.frustumCulled = false; m.renderOrder = 2 + fila; cena.add(m);
    };
    linha(3.6, 0); linha(2, 1);

    const quad = new THREE.PlaneGeometry(2, 2);
    const ponto = (onde: any, tam: number) => {
        const u = { ...U, onde: { value: onde }, tam: { value: tam }, forca: { value: 0 } };
        const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: u, vertexShader: pontoV(metros), fragmentShader: pontoF, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
        m.frustumCulled = false; m.renderOrder = 6; cena.add(m); return u;
    };
    const cabeca = ponto(U.cabeca.value, 44), estrela = ponto(U.gara.value, 120);

    /* detalhe por blocos: só os que a câmara vai ver; os antigos saem da memória */
    const MAX = movel ? 6 : 9; let ocupados = 0, gEstado = 0;
    function gerirBlocos(agora: Vista, dt: number) {
        const quer: [number, Bloco][] = [];
        if (agora.d < 3) for (const a of [0, 1.2, 2.6]) {
            const v = a && tocando ? guiao.ler(tempo + a) : agora;
            if (v.d > 3) continue;
            for (const b of blocos.values()) if (comDetalhe.has(`${b.cx}_${b.cy}`)) {
                const f = v.b * Math.PI / 180, ax = v.x + Math.sin(f) * v.d * .3, ay = v.y - Math.cos(f) * v.d * .3;
                const dd = Math.hypot(Math.max(Math.abs(ax - b.cx - .5) - .5, 0), Math.max(Math.abs(ay - b.cy - .5) - .5, 0));
                if (dd < v.d * .6) quer.push([dd + a * .3, b]);
            }
        }
        quer.sort((p, q) => p[0] - q[0]);
        const lista = [...new Set(quer.map((q) => q[1]))].slice(0, MAX);
        for (const b of blocos.values()) {
            const sim = lista.includes(b);
            if (b.tex) { b.u.mBloco.value = clamp(b.u.mBloco.value + (sim ? dt / .4 : -dt / .4)); if (!sim && b.u.mBloco.value === 0) { b.tex.image.close?.(); b.tex.dispose(); b.tex = null; b.u.tBloco.value = vazio; b.estado = 0; } }
            else if (sim && b.estado === 0 && ocupados < 4) {
                b.estado = 1; ocupados++;
                imagem(`${movel ? 'm' : 'c'}_${b.cx}_${b.cy}`).then((t) => { if (morto) { t.dispose(); return; } R.initTexture(t); b.tex = t; b.u.tBloco.value = t; if (parado) b.u.mBloco.value = 1; }).catch(() => { b.estado = 2; }).finally(() => { ocupados--; pedir(); });
            }
        }
        if (!gEstado && agora.s > rota.paragens[2] - .01) {
            gEstado = 1;
            Promise.all([imagem('g1'), imagem('g2')]).then(([a, b]) => { if (morto) { a.dispose(); b.dispose(); return; } R.initTexture(a); R.initTexture(b); U.tG1.value = a; U.tG2.value = b; gEstado = 2; pedir(); }).catch(() => {});
        }
        if (gEstado === 2) { U.mG.value = clamp(U.mG.value + dt / .5); }
    }

    /* ------------------------------------------------------------ estado e desenho */
    let nitidez = 1.5, lentos = 0, medidos = 0, tempo = 0, tocando = false, visivel = false, completo = false, pausaDoUtilizador = false, antes = 0, pedido = 0, morto = false, desvio = [0, 0], vistaGeral = 5;
    let guiao: ReturnType<typeof escreverGuiao>, salto: { de: Vista; t: number; dur: number } | null = null, atual: Vista;
    function medir() {
        const w = palco.clientWidth, h = palco.clientHeight; if (!w || !h) return;
        R.setPixelRatio(Math.min(devicePixelRatio, nitidez)); R.setSize(w, h, false);
        cam.aspect = w / h; cam.fov = w < h ? 44 : 34;
        const topo = o.heading.getBoundingClientRect().bottom - palco.getBoundingClientRect().top;
    // no desktop a imagem fica um pouco à direita, para o texto respirar; no telemóvel, os lugares
    // ficam acima do cartão e a vista geral ao centro do espaço livre por baixo do título
        if (w > 900) cam.setViewOffset(w, h, -w * .13, 0, w, h); else cam.setViewOffset(w, h, 0, 0, w, h);
    desvio = w > 900 ? [0, 0] : [h * .05, (60 - topo) / 2];
    U.ecra.value.set(w, h);
        // distância para caber a Europa inteira na largura ou na altura
        const t = Math.tan(cam.fov * Math.PI / 360);
        vistaGeral = Math.max((w > 900 ? route.overview.height : route.overview.height * .75 * h / Math.max(120, h - 60 - topo)) / (2 * t), route.overview.width / (2 * t * cam.aspect));
    guiao = escreverGuiao(rota, vistaGeral, route.overview, GARA);
        pedir();
    }
    function aplicar(v: Vista) {
        atual = v;
        const f = v.b * Math.PI / 180, p = v.p * Math.PI / 180;
        U.exagero.value = mix(1.35, 3.2, clamp((v.d - .3) / 1.1));
        U.dist.value = v.d; U.luzG.value = v.luz * mix(1, .55, clamp((v.d - .5) / 3)); U.raio.value = clamp(v.d * .36, .16, 1.1);
        U.cabeca.value.set(...rota.em(v.s)); U.ate.value = v.s; U.folga.value = v.d * .0022;
        const alt = v.d < 1.2 ? .012 * (1.2 - v.d) : 0;
        cam.position.set(v.x - Math.sin(f) * v.d * Math.cos(p), v.d * Math.sin(p) + alt, v.y + Math.cos(f) * v.d * Math.cos(p));
        cam.view.offsetY = mix(desvio[0], desvio[1], clamp(Math.log(v.d / 1.2) / Math.log(vistaGeral / 1.2)));
    cam.near = v.d * .05; cam.far = v.d * 5; cam.updateProjectionMatrix();
        cam.lookAt(v.x, alt, v.y);
        cabeca.forca.value = v.s > 0 && v.s < rota.total - 1e-4 ? 1 : 0;
        estrela.forca.value = v.luz * .85; estrela.tam.value = clamp(100 / Math.sqrt(v.d / .4), 40, 100);
        pintarRasto(v.s);
    }
    // nomes sobre a imagem: ficam presos ao lugar; se dois chocam, ganha o atual e depois os mais importantes
    const sitios = rota.paragens.map((s, i) => {
        const el = document.createElement('div'); el.className = 'pg-sat-label'; const nome = document.createElement('span'); nome.textContent = (o.isEn && route.places[i].nameEn) || route.places[i].name; el.append(document.createElement('i'), nome); o.labels.append(el);
        const [x, y] = rota.em(s); return { el, nome, x, y, s, i, h: 0, px: 0, py: 0, larg: 0, alt: 0, lado: null as number | null, eu: false, eu2: false };
    });
    const pv = new THREE.Vector3();
    const LADOS = [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1.25], [1, 1.25], [-1, -1.25], [-1, 1.25]];
    const PREF = route.places.map((p) => p.side as number);
    const alturaDe = (() => { const c = document.createElement('canvas'), im = tAlt.image; c.width = im.width; c.height = im.height; const q = c.getContext('2d', { willReadFrequently: true })!; q.drawImage(im, 0, 0); return (x: number, y: number) => { const a = q.getImageData(Math.round(x / d.n * im.width), Math.round(y / d.m * im.height), 1, 1).data[0] / 255; return a * a * 4800 / metros; }; })();
    sitios.forEach((o) => { o.h = alturaDe(o.x, o.y); });
    function nomes(v: Vista) {
        const w = palco.clientWidth, h = palco.clientHeight, postos: Caixa[] = [], perto = v.d < 3;
        let atualI = -1; sitios.forEach((o, i) => { if (v.r! >= o.s - .03) atualI = i; });
        cam.updateMatrixWorld();
        const ordem = sitios.map((o) => { pv.set(o.x, o.h * U.exagero.value + U.folga.value, o.y).project(cam); o.px = (pv.x + 1) / 2 * w; o.py = (1 - pv.y) / 2 * h; return o; })
            .sort((a, b) => (b.i === atualI && perto ? 99 : route.places[b.i].weight) - (a.i === atualI && perto ? 99 : route.places[a.i].weight));
        const cab = o.heading.getBoundingClientRect(), L = o.card.getBoundingClientRect(), T0 = palco.getBoundingClientRect(), tapado: Caixa = mostrado >= 0 ? [L.left - T0.left - 8, L.top - T0.top - 8, L.right - T0.left + 8, h] : [0, h - 60, 260, h];
        postos.push([0, 0, cab.right - T0.left + 10, cab.bottom - T0.top + 4]);
        for (const o of ordem) {
            const eu = o.i === atualI && perto && tempo > 3.4;
            if (o.eu !== eu) { o.eu = eu; o.el.classList.toggle('is-current', eu); o.larg = 0; }
            if (!o.larg) { o.larg = o.nome.offsetWidth; o.alt = o.nome.offsetHeight; }
            let ok: [number, number, number, Caixa] | null = null;
            if (o.px > 4 && o.px < w - 4 && o.py > 24 && o.py < h - 24) for (const k of perto ? [o.lado ?? PREF[o.i], PREF[o.i], 0, 1, 2, 3, 4, 5, 6, 7] : [w < 700 ? route.places[o.i].sideMobile ?? PREF[o.i] : PREF[o.i], 0, 1, 2, 3, 4, 5, 6, 7]) {
                const [a, b] = LADOS[k], cx = o.px + a * (o.larg / 2 + 13), cy = o.py + b * (o.alt / 2 + 11);
                const c: Caixa = [cx - o.larg / 2 - 4, cy - o.alt / 2 - 1, cx + o.larg / 2 + 4, cy + o.alt / 2 + 1];
                if (c[0] < 6 || c[2] > w - 6 || [...postos, tapado].some((p) => c[0] < p[2] && c[2] > p[0] && c[1] < p[3] && c[3] > p[1]) || sitios.some((q) => q !== o && q.px > c[0] - 2 && q.px < c[2] + 2 && q.py > c[1] - 2 && q.py < c[3] + 2)) continue;
                ok = [k, cx - o.px, cy - o.py, c]; break;
            }
            o.el.classList.toggle('is-shown', !!ok || eu);
            o.el.style.transform = `translate(${o.px.toFixed(1)}px,${o.py.toFixed(1)}px)`;
            if (!ok) continue;
            if (o.lado !== ok[0] || eu !== o.eu2) { o.lado = ok[0]; o.eu2 = eu; }
            o.nome.style.transform = `translate(-50%,-50%) translate(${ok[1].toFixed(1)}px,${ok[2].toFixed(1)}px)`;
            postos.push(ok[3], [o.px - 7, o.py - 7, o.px + 7, o.py + 7]);
        }
    }
    document.fonts?.ready.then(() => { if (morto) return; sitios.forEach((o) => { o.larg = 0; }); pedir(); });
    let mostrado = -2, feitos = -1;
    function legenda(v: Vista) {
        // o nome fica até meio do trajeto seguinte; à chegada entra o novo
        let i = -1;
        if (tempo > 2 && tempo < guiao.fim && !(salto && salto.t < .7)) rota.paragens.forEach((s, k) => { if (v.r! >= mix(k ? rota.paragens[k - 1] : 0, s, .8) - 1e-6) i = k; });
        if (i >= 0 && i < ULTIMO && v.r! > mix(rota.paragens[i], rota.paragens[i + 1], .22)) i = -1;
        const f = completo ? ULTIMO : tempo > 3 ? rota.paragens.filter((s) => v.s >= s - 1e-6).length - 1 : -1;
        if (i === mostrado && f === feitos) return;
        mostrado = i; feitos = f; o.onPlace(i, f);
    }
    function botoes() {
        const fim = tempo >= guiao.dur - .01;
        o.onState({ status: tocando ? 'playing' : fim ? 'ended' : 'paused', canShowAll: !fim || !!salto });
    }
    function quadro(ms: number) {
        pedido = 0; if (morto) return;
        if (ms - antes < 10.5 && (tocando || salto)) { pedir(); return; }   // chega 60 a 90 imagens por segundo
        const dt = Math.min(.05, (ms - antes) / 1000 || 0); antes = ms;
        if (tocando && !salto) { tempo = Math.min(guiao.dur, tempo + dt); if (tempo >= guiao.dur) { tocando = false; completo = true; botoes(); } }
        let v = guiao.ler(tempo);
        v.r = v.s;   // lugar atual; a linha pode já estar toda desenhada
        if (completo && !tocando) v = { ...v, s: rota.total, luz: 1 };
        if (salto) {
            salto.t = Math.min(1, salto.t + dt / salto.dur); const e = suave(salto.t), w = {} as Vista;
            for (const k of CANAIS) w[k] = mix(salto.de[k], v[k], e);
            const arco = clamp(Math.hypot(v.x - salto.de.x, v.y - salto.de.y) * .55, 0, 2);
            w.d = Math.exp(mix(Math.log(salto.de.d), Math.log(v.d), e)) + arco * Math.sin(Math.PI * e);
            w.r = v.r; v = w; if (salto.t >= 1) { salto = null; botoes(); }
        }
        aplicar(v); gerirBlocos(v, dt); legenda(v); nomes(v); R.render(cena, cam);
        // em aparelhos lentos baixa a nitidez para manter o movimento fluido
        if (tocando && dt > 0) { medidos++; if (dt > .026) lentos++; if (medidos >= 45) { if (lentos > 18 && nitidez > .8) { nitidez = Math.max(.8, Math.min(nitidez, devicePixelRatio) - .25); R.setPixelRatio(nitidez); } medidos = lentos = 0; } }
        // parado não gasta bateria: só continua a desenhar enquanto algo se mexe
        const aMudar = (gEstado === 2 && U.mG.value < 1) || [...blocos.values()].some((b) => b.tex && b.u.mBloco.value < 1);
        if (visivel && (tocando || salto || aMudar)) pedir();
    }
    const pedir = () => { if (!pedido && !morto) pedido = requestAnimationFrame(quadro); };
    function irPara(t: number, continua: boolean) {
        if (parado) { tempo = t; tocando = false; completo = true; pedir(); botoes(); return; }
        const de = { ...atual }; tempo = t; tocando = continua;
        salto = { de, t: 0, dur: clamp(1.4 + Math.hypot(guiao.ler(t).x - de.x, guiao.ler(t).y - de.y) * .35, 1.6, 3) }; botoes(); pedir();
    }

    medir();
    if (parado) { tempo = guiao!.dur; completo = true; }
    aplicar(guiao!.ler(tempo)); botoes(); o.onReady();
    const tamanho = new ResizeObserver(medir); tamanho.observe(palco);
    const vista = new IntersectionObserver(([e]) => {
        visivel = e.isIntersecting; antes = performance.now();
        if (visivel) pedir();
        if (!parado && !pausaDoUtilizador && !completo) { if (e.intersectionRatio > .45) tocando = true; else if (!visivel) tocando = false; botoes(); }
    }, { threshold: [0, .45, .6] });
    vista.observe(palco);

    return {
        toggle() {
            if (tocando) { tocando = false; pausaDoUtilizador = true; }
            else {
                const doFim = tempo >= guiao.dur - .01;
                pausaDoUtilizador = false; completo = false;
                if (doFim) { tempo = 0; salto = null; }
                tocando = true;
            }
            antes = performance.now(); botoes(); pedir();
        },
        showAll() { completo = true; pausaDoUtilizador = true; irPara(guiao.dur, false); },
        goTo(i) { pausaDoUtilizador = true; irPara(guiao.chegada[i] + (i === GARA ? 1.8 : .4), false); },
        destroy() {
            morto = true; cancelAnimationFrame(pedido); tamanho.disconnect(); vista.disconnect();
            sitios.forEach((x) => x.el.remove());
            cena.traverse((x: any) => { x.geometry?.dispose(); x.material?.dispose(); });
            for (const b of blocos.values()) { b.tex?.image.close?.(); b.tex?.dispose(); }
            for (const t of [tBase, tAlt, tAltG, tRasto, vazio, U.tG1.value, U.tG2.value]) t.dispose();
            R.dispose();
        },
    };
}
