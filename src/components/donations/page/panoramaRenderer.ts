import type { HouseView } from './houseRenderer';

// Um panorama esférico por divisão. A imagem só é pedida ao entrar na divisão.
export async function createPanorama(canvas: HTMLCanvasElement, signal: AbortSignal, url: string) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL unavailable');

    const program = gl.createProgram();
    const texture = gl.createTexture();
    if (!program || !texture) throw new Error('WebGL allocation failed');
    signal.addEventListener('abort', () => {
        gl.deleteTexture(texture);
        gl.deleteProgram(program);
    }, { once: true });
    const vertex = `#version 300 es
    out vec2 uv;
    void main() {
        uv = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
        gl_Position = vec4(uv, 0.0, 1.0);
    }`;
    const fragment = `#version 300 es
    precision highp float;
    uniform sampler2D panorama;
    uniform vec2 angles, scale;
    in vec2 uv;
    out vec4 colour;
    void main() {
        vec2 p = uv * scale;
        float c = cos(angles.y), s = sin(angles.y);
        vec3 ray = normalize(vec3(p.x, c * p.y + s, c - s * p.y));
        float lon = (atan(ray.x, ray.z) + angles.x) / 6.2831853;
        float lat = asin(clamp(ray.y, -1.0, 1.0)) / 3.1415926;
        colour = texture(panorama, vec2(0.5 + lon, 0.5 - lat));
    }`;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
        const shader = gl.createShader(type);
        if (!shader) throw new Error('WebGL shader unavailable');
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Panorama program unavailable');

    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('Panorama unavailable');
    const bitmap = await createImageBitmap(await response.blob());
    try {
        signal.throwIfAborted();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bitmap);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    } finally {
        bitmap.close();
    }

    gl.useProgram(program);
    const angles = gl.getUniformLocation(program, 'angles');
    const scale = gl.getUniformLocation(program, 'scale');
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
        const focal = Math.max(w / 1.21, h / 1.08) * view.zoom;
        gl.uniform2f(scale, w / focal, h / focal);
        gl.uniform2f(angles, view.angle, view.elevation);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
}
