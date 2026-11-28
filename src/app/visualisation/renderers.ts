/**
 * The visualisation's renderers (ticket 04): WebGL draws domain-warped noise, slowly folding
 * forms of light; Canvas 2D is the fallback, soft drifting glows. Both draw one frame from
 * the visual parameters and two phases the caller integrates (flow and breath), so a change of
 * speed never makes the picture jump. Neither knows about the engine.
 */
import type { Rgb, VisualParams } from './visual-mapping.ts';

export interface FrameState {
  readonly params: VisualParams;
  /** Integrated flow, in arbitrary units: advances by `flowSpeed` per second. */
  readonly flow: number;
  /** The breathing cycle's phase, radians. */
  readonly breath: number;
}

export interface Renderer {
  readonly kind: 'webgl' | 'canvas';
  /** Draw into a drawing buffer of `width` × `height` pixels. */
  draw(frame: FrameState, width: number, height: number): void;
  dispose(): void;
}

const VERTEX = `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }
`;

const FRAGMENT = `
precision mediump float;
uniform vec2 uResolution;
uniform float uFlow;
uniform float uTurbulence;
uniform float uDensity;
uniform float uLight;
uniform float uSpread;
uniform float uGlowShift;
uniform vec3 uDeep;
uniform vec3 uBody;
uniform vec3 uGlow;
uniform vec3 uAccent;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  // Quintic easing: no visible grid where the lattice cells meet.
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    value += amplitude * noise(p);
    p = turn * p * 2.02;
    amplitude *= 0.5;
  }
  return value;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / min(uResolution.x, uResolution.y);
  uv /= mix(0.75, 1.5, uSpread);
  float t = uFlow;
  float warp = 1.0 + 2.5 * uTurbulence;
  vec2 q = vec2(fbm(uv * 1.1 + vec2(0.0, t * 0.5)), fbm(uv * 1.1 + vec2(5.2, 1.3) - t * 0.35));
  vec2 r = vec2(fbm(uv * 1.3 + warp * q + vec2(1.7, 9.2) + t * 0.22),
                fbm(uv * 1.3 + warp * q + vec2(8.3, 2.8) - t * 0.18));
  float f = fbm(uv * 1.0 + warp * r);
  // Forms gather low and towards the centre, leaving the top quiet for the words.
  float vignette = smoothstep(1.7, 0.15, length(uv * vec2(0.85, 1.15) - vec2(0.0, -0.3)));
  float form = smoothstep(0.42 - 0.22 * uDensity, 0.95, f + 0.2 * length(q)) * vignette;
  vec3 colour = uDeep;
  colour = mix(colour, uBody, clamp(f * 1.4 * vignette, 0.0, 1.0) * (0.55 + 0.6 * uLight));
  vec3 glow = mix(uGlow, uAccent, uGlowShift * 0.55);
  colour += glow * form * uLight * 1.25;
  colour += uAccent * pow(form * uLight, 2.5) * 0.5;
  // Dither below one step of 8-bit colour, so the dark gradients never band.
  colour += (hash(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0;
  gl_FragColor = vec4(colour, 1.0);
}
`;

const unit = (colour: Rgb): [number, number, number] => [
  colour[0] / 255,
  colour[1] / 255,
  colour[2] / 255,
];

/** Overall light from brightness and breathing. */
export const lightOf = ({ params, breath }: FrameState) =>
  params.brightness * (1 + params.breathingDepth * Math.sin(breath));

export function createWebGlRenderer(canvas: HTMLCanvasElement): Renderer | null {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };
  const vertex = compile(gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  // One triangle covering the screen.
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const uniforms = {
    resolution: at('uResolution'),
    flow: at('uFlow'),
    turbulence: at('uTurbulence'),
    density: at('uDensity'),
    light: at('uLight'),
    spread: at('uSpread'),
    glowShift: at('uGlowShift'),
    deep: at('uDeep'),
    body: at('uBody'),
    glow: at('uGlow'),
    accent: at('uAccent'),
  };

  return {
    kind: 'webgl',
    draw(frame, width, height) {
      const { params } = frame;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(uniforms.resolution, width, height);
      // Wrapped so float precision holds over a long session.
      gl.uniform1f(uniforms.flow, frame.flow % 1000);
      gl.uniform1f(uniforms.turbulence, params.turbulence);
      gl.uniform1f(uniforms.density, params.density);
      gl.uniform1f(uniforms.light, lightOf(frame));
      gl.uniform1f(uniforms.spread, params.spread);
      gl.uniform1f(uniforms.glowShift, params.glowShift);
      gl.uniform3fv(uniforms.deep, unit(params.palette.deep));
      gl.uniform3fv(uniforms.body, unit(params.palette.body));
      gl.uniform3fv(uniforms.glow, unit(params.palette.glow));
      gl.uniform3fv(uniforms.accent, unit(params.palette.accent));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

const css = (colour: Rgb, alpha = 1) =>
  `rgb(${colour.map((each) => Math.round(each)).join(' ')} / ${alpha.toFixed(3)})`;

/** Fallback: a few large soft glows drifting on slow, incommensurate paths. */
export function createCanvasRenderer(canvas: HTMLCanvasElement): Renderer | null {
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) return null;
  const glows = [
    { x: 0.5, y: 0.78, r: 0.75, sx: 0.13, sy: 0.07, phase: 0 },
    { x: 0.25, y: 0.62, r: 0.55, sx: 0.09, sy: 0.11, phase: 1.7 },
    { x: 0.78, y: 0.55, r: 0.5, sx: 0.07, sy: 0.05, phase: 3.1 },
    { x: 0.45, y: 0.4, r: 0.45, sx: 0.05, sy: 0.08, phase: 4.4 },
  ];
  return {
    kind: 'canvas',
    draw(frame, width, height) {
      const { params } = frame;
      const light = lightOf(frame);
      context.globalCompositeOperation = 'source-over';
      context.fillStyle = css(params.palette.deep);
      context.fillRect(0, 0, width, height);
      context.globalCompositeOperation = 'lighter';
      const size = Math.max(width, height) * (0.7 + 0.6 * params.spread);
      glows.forEach((glow, index) => {
        const wander = 0.06 + 0.1 * params.turbulence;
        const x = (glow.x + wander * Math.sin(frame.flow * glow.sx * 6 + glow.phase)) * width;
        const y = (glow.y + wander * Math.cos(frame.flow * glow.sy * 6 + glow.phase)) * height;
        const colour =
          index === 0
            ? params.palette.glow
            : index === 3
              ? params.palette.accent
              : params.palette.body;
        const gradient = context.createRadialGradient(x, y, 0, x, y, glow.r * size);
        const alpha = (index === 3 ? 0.12 : 0.35) * light * (0.6 + 0.6 * params.density);
        gradient.addColorStop(0, css(colour, alpha));
        gradient.addColorStop(1, css(colour, 0));
        context.fillStyle = gradient;
        context.fillRect(0, 0, width, height);
      });
    },
    dispose() {},
  };
}
