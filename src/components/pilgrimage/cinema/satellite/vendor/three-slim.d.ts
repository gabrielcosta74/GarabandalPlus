// three.js 0.187.0 (MIT), só com as classes que o mapa usa. Para refazer:
//   esbuild entry.js --bundle --minify --format=esm --legal-comments=inline --outfile=three-slim.js
// em que entry.js é um `export { … } from 'three'` com os nomes abaixo.
/* eslint-disable @typescript-eslint/no-explicit-any */
export const WebGLRenderer: any, Scene: any, PerspectiveCamera: any, Texture: any, DataTexture: any, CanvasTexture: any;
export const BufferGeometry: any, BufferAttribute: any, PlaneGeometry: any, Mesh: any, ShaderMaterial: any;
export const Vector2: any, Vector3: any, Color: any, Sphere: any;
export const NoColorSpace: any, LinearSRGBColorSpace: any, NoToneMapping: any, LinearFilter: any, LinearMipmapLinearFilter: any;
export const DoubleSide: any, CustomBlending: any, AddEquation: any, OneFactor: any;
