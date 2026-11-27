import { useEffect, useRef } from "react";

const VERT = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

// Domain-warped fbm "aurora". u_scroll (0..1 over the page) slowly shifts the palette from
// cool teal/violet (top: the product) towards warm apricot (childhood sections) and back.
const FRAG = `
precision highp float;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_scroll;
uniform float u_light;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = r * p * 2.0 + 0.11; a *= 0.5; }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  float t = u_time * 0.045;

  // Mouse gently pulls the field.
  vec2 m = (u_mouse - 0.5) * vec2(u_res.x / u_res.y, 1.0);
  p += (m - p) * 0.06;

  vec2 q = vec2(fbm(p * 1.4 + t), fbm(p * 1.4 - t + 3.1));
  vec2 r = vec2(fbm(p * 1.8 + 2.0 * q + vec2(1.7, 9.2) + t * 1.3), fbm(p * 1.8 + 2.0 * q + vec2(8.3, 2.8) - t));
  float f = fbm(p * 1.2 + 2.2 * r);

  vec3 ink = vec3(0.024, 0.024, 0.047);
  vec3 teal = vec3(0.37, 0.92, 0.83);
  vec3 violet = vec3(0.65, 0.55, 0.98);
  vec3 apricot = vec3(0.99, 0.73, 0.45);
  vec3 rose = vec3(0.98, 0.44, 0.52);

  float warm = smoothstep(0.15, 0.55, u_scroll) * (1.0 - smoothstep(0.7, 0.95, u_scroll));
  vec3 a = mix(teal, apricot, warm);
  vec3 b = mix(violet, rose, warm * 0.7);

  vec3 col = mix(ink, b, smoothstep(0.35, 0.95, f) * 0.55);
  col = mix(col, a, smoothstep(0.55, 1.05, length(q) * f) * 0.5);
  // Aurora ribbon across the upper third.
  float ribbon = exp(-pow((uv.y - 0.72 - 0.08 * sin(uv.x * 3.0 + t * 6.0) - 0.15 * (r.x - 0.5)) * 4.0, 2.0));
  col += mix(a, b, uv.x) * ribbon * 0.22;

  // Vignette + keep the bottom dark for text.
  col *= smoothstep(1.35, 0.25, length(p * vec2(0.9, 1.1)));
  col = mix(ink, col, 0.85);

  // Light mode: the same aurora, as watercolour on warm paper.
  vec3 paper = vec3(0.957, 0.945, 0.918);
  vec3 L = mix(paper, b, smoothstep(0.35, 0.95, f) * 0.30);
  L = mix(L, a, smoothstep(0.55, 1.05, length(q) * f) * 0.26);
  L = mix(L, mix(a, b, uv.x), ribbon * 0.20);
  L = mix(paper, L, smoothstep(1.7, 0.2, length(p * vec2(0.9, 1.1))));
  col = mix(col, L, u_light);
  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
  return s;
}

export function ShaderBackground() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return; // CSS gradient fallback stays visible underneath.

    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const u = (n: string) => gl.getUniformLocation(prog, n);
    const uRes = u("u_res"), uTime = u("u_time"), uMouse = u("u_mouse"), uScroll = u("u_scroll"), uLight = u("u_light");

    // Render at reduced resolution: it's a soft gradient, nobody can tell, and laptops stay cool.
    const scale = Math.min(window.devicePixelRatio, 1.5) * 0.5;
    const resize = () => {
      canvas.width = Math.floor(innerWidth * scale);
      canvas.height = Math.floor(innerHeight * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    addEventListener("resize", resize);

    // Reading scrollHeight forces a layout, so do it when the page changes size rather than on every frame.
    let max = 0;
    const measure = () => { max = document.documentElement.scrollHeight - innerHeight; };
    const watcher = new ResizeObserver(measure);
    watcher.observe(document.body);
    measure();

    const mouse = { x: 0.5, y: 0.6, tx: 0.5, ty: 0.6 };
    const onMove = (e: PointerEvent) => {
      mouse.tx = e.clientX / innerWidth;
      mouse.ty = 1 - e.clientY / innerHeight;
    };
    addEventListener("pointermove", onMove);

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const start = performance.now();
    const frame = (now: number) => {
      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, reduced ? 12 : (now - start) / 1000);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.uniform1f(uScroll, max > 0 ? scrollY / max : 0);
      gl.uniform1f(uLight, document.documentElement.dataset.theme === "light" ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!reduced) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduced) raf = requestAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      watcher.disconnect();
      removeEventListener("resize", resize);
      removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div aria-hidden className="fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_30%_20%,var(--color-glow),var(--color-ink-950)_60%)]">
      <canvas ref={ref} className="h-full w-full" />
    </div>
  );
}
