// Modelo estático da fachada. A luz é calculada na exportação, não em cada fotograma.
// Cada plano contém N valores: XYZ em mm, UV em unidades de 1/512, luz e índice
// no atlas de 8 × 8. Os triângulos transparentes vêm no fim para a segunda passagem.
const vertex = `#version 300 es
in float x, y, z, u, v, light, tile;
uniform vec3 right, up, depth, centre;
uniform vec2 scale;
out vec2 uv, origin;
out float shade;
out vec3 shadow;
uniform bool sunlight;
void main() {
    vec3 world = vec3(x, y, z) * 0.001;
    vec3 q = world - vec3(7.0, -2.0, 3.0);
    vec3 sun = vec3(dot(q, vec3(0.898, 0.44, 0.0)),
                    dot(q, vec3(-0.282, 0.574, 0.769)),
                    dot(q, vec3(-0.338, 0.69, -0.64))) / 16.0;
    shadow = sun * 0.5 + 0.5;
    vec3 p = world - centre;
    float distance = dot(p, depth);
    float perspective = 1.0 - distance / 65.0;
    gl_Position = vec4(vec2(dot(p,right), dot(p,up)) * scale, -distance / 36.0, perspective);
    if (sunlight) gl_Position = vec4(sun, 1.0);
    uv = vec2(u, -v) / 512.0;
    origin = vec2(mod(tile,8.0), floor(tile/8.0));
    shade = light / 180.0;
}`;

const fragment = `#version 300 es
precision highp float;
uniform highp sampler2DShadow shadows;
uniform bool sunlight;
in vec3 shadow;
out vec4 colour;
uniform sampler2D atlas;
uniform float alpha;
in vec2 uv, origin;
in float shade;
void main() {
    if (sunlight) { colour = vec4(1.0); return; }
    vec2 coord = (origin + (2.0 + fract(uv) * 252.0) / 256.0) / 8.0;
    vec3 albedo = textureGrad(atlas, coord, dFdx(uv)/8.0, dFdy(uv)/8.0).rgb;
    float sun = texture(shadows, shadow - vec3(0.0, 0.0, 0.0018));
    colour = vec4(albedo * shade * mix(vec3(0.69,0.73,0.81),vec3(1.06,1.04,1.0),sun), alpha);
}`;

export type HouseView = { angle: number; elevation: number; zoom: number; centre: [number, number, number] };

async function geometry(signal: AbortSignal) {
    const response = await fetch('/images/donations/casa-v7.bin', { signal });
    if (!response.ok || !response.body) throw new Error('House geometry unavailable');
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const bytes = await new Response(stream).arrayBuffer();
    const [walls, glass] = new Uint32Array(bytes, 0, 2);
    const count = walls + glass;
    if (!count || count * 12 + 8 !== bytes.byteLength) throw new Error('Invalid house geometry');
    return { walls, glass, count, data: new Uint8Array(bytes, 8) };
}

async function texture(signal: AbortSignal) {
    const response = await fetch('/images/donations/casa-v7.webp', { signal });
    if (!response.ok) throw new Error('House texture unavailable');
    return createImageBitmap(await response.blob());
}

export async function createRenderer(canvas: HTMLCanvasElement, signal: AbortSignal) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL unavailable');

    const program = gl.createProgram();
    const buffer = gl.createBuffer();
    const atlas = gl.createTexture();
    const depthMap = gl.createTexture();
    const framebuffer = gl.createFramebuffer();
    signal.addEventListener('abort', () => {
        gl.deleteBuffer(buffer);
        gl.deleteTexture(atlas);
        gl.deleteTexture(depthMap);
        gl.deleteFramebuffer(framebuffer);
        gl.deleteProgram(program);
    }, { once: true });
    if (!program || !buffer || !atlas || !depthMap || !framebuffer) throw new Error('WebGL allocation failed');

    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
        const shader = gl.createShader(type);
        if (!shader) throw new Error('WebGL shader unavailable');
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('WebGL program unavailable');

    const [mesh, image] = await Promise.all([geometry(signal), texture(signal)]);
    try {
        signal.throwIfAborted();
        gl.bindTexture(gl.TEXTURE_2D, atlas);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } finally {
        image.close();
    }

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW);
    ['x', 'y', 'z', 'u', 'v', 'light', 'tile'].forEach((name, i) => {
        const index = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(index);
        if (i < 5) gl.vertexAttribPointer(index, 1, gl.SHORT, false, 0, 2 * i * mesh.count);
        else gl.vertexAttribPointer(index, 1, gl.UNSIGNED_BYTE, false, 2, 10 * mesh.count + i - 5);
    });
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const right = uniform('right'), up = uniform('up'), depth = uniform('depth');
    const centre = uniform('centre'), scale = uniform('scale'), alpha = uniform('alpha');
    gl.enable(gl.DEPTH_TEST);
    // A casa é estática. Uma só passagem calcula as sombras para todos os ângulos.
    const sunlight = uniform('sunlight');
    gl.uniform1i(uniform('shadows'), 1);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, depthMap);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, 1536, 1536);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthMap, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Shadow map unavailable');
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.viewport(0, 0, 1536, 1536);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(sunlight, 1);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.walls);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, depthMap);
    gl.uniform1i(sunlight, 0);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    return (view: HouseView) => {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h || signal.aborted) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 1.75, 1820 / Math.max(w, h));
        const width = Math.round(w * ratio), height = Math.round(h * ratio);
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }
        gl.viewport(0, 0, width, height);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const c = Math.cos(view.angle), s = Math.sin(view.angle);
        const a = Math.cos(view.elevation), b = Math.sin(view.elevation);
        gl.uniform3f(right, c, s, 0);
        gl.uniform3f(up, -s * b, c * b, a);
        gl.uniform3f(depth, s * a, -c * a, b);
        gl.uniform3fv(centre, view.centre);
        const fit = Math.min(w / 23.8, h / 15.6) * view.zoom;
        gl.uniform2f(scale, 2 * fit / w, 2 * fit / h);
        gl.uniform1f(alpha, 1);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.walls);
        gl.uniform1f(alpha, 0.47);
        gl.drawArrays(gl.TRIANGLES, mesh.walls, mesh.glass);
    };
}
