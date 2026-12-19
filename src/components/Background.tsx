import { useEffect, useRef } from "react";

/**
 * A slow, flowing wash of the cover art's colours.
 *
 * The art is shrunk and blurred once per show into a tiny texture. A shader then
 * bends and drifts it on a canvas of about 128px, which the browser stretches to
 * fill the screen. Nothing is re-blurred per frame.
 */

const TEXTURE_SIZE = 32;
const CANVAS_LONG_SIDE = 128;
const FRAME_MS = 1000 / 30;
const FADE_MS = 2500;

const VERTEX = `
attribute vec2 point;
varying vec2 uv;
void main() {
  uv = point * 0.5 + 0.5;
  gl_Position = vec4(point, 0.0, 1.0);
}`;

const FRAGMENT = `
precision mediump float;
varying vec2 uv;
uniform sampler2D previous;
uniform sampler2D next;
uniform float fade;
uniform float time;
uniform vec2 aspect;

vec2 warp(vec2 p, float t) {
  p += 0.22 * vec2(sin(p.y * 2.3 + t * 0.9), cos(p.x * 1.9 - t * 0.7));
  p += 0.12 * vec2(sin(p.y * 4.1 - t * 0.6 + p.x), cos(p.x * 3.7 + t * 0.8));
  return p;
}

vec3 wash(sampler2D art, vec2 p, float t) {
  float a = t * 0.11;
  mat2 turn = mat2(cos(a), -sin(a), sin(a), cos(a));
  vec3 one = texture2D(art, warp(turn * p * 0.65, t) + 0.5).rgb;
  vec3 two = texture2D(art, warp(p.yx * 0.5 - 0.3, -t * 0.8) + 0.5).rgb;
  return mix(one, two, 0.5 + 0.35 * sin(t * 0.4 + p.x * 2.0 - p.y * 1.5));
}

void main() {
  vec2 p = (uv - 0.5) * aspect;
  float t = time * 0.12;
  vec3 colour = mix(wash(previous, p, t), wash(next, p, t), fade);
  // Keep white text readable, a little darker towards the edges
  colour *= 0.65 - 0.2 * dot(uv - 0.5, uv - 0.5) * 2.0;
  gl_FragColor = vec4(colour, 1.0);
}`;

/** Shrinks and box-blurs an image. Canvas filters are not in every browser */
const blurred = (image: HTMLImageElement) => {
  const size = TEXTURE_SIZE;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, size, size);
  const art = context.getImageData(0, 0, size, size);
  let pixels = art.data;

  const radius = 3;
  for (let pass = 0; pass < 4; pass++) {
    const out = new Uint8ClampedArray(pixels.length);
    const [dx, dy] = pass % 2 ? [0, 1] : [1, 0];
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        for (let c = 0; c < 4; c++) {
          let sum = 0;
          for (let i = -radius; i <= radius; i++) {
            const sx = Math.min(size - 1, Math.max(0, x + i * dx));
            const sy = Math.min(size - 1, Math.max(0, y + i * dy));
            sum += pixels[(sy * size + sx) * 4 + c];
          }
          out[(y * size + x) * 4 + c] = sum / (radius * 2 + 1);
        }
    pixels = out;
  }

  // Blurring greys things out, and many covers are mostly black, so lift both
  // the saturation and the brightness
  let total = 0;
  for (let i = 0; i < pixels.length; i += 4)
    total += (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
  const gain = Math.min(2.5, Math.max(1, 110 / (total / (size * size) + 1)));
  for (let i = 0; i < pixels.length; i += 4) {
    const grey = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
    for (let c = 0; c < 3; c++)
      art.data[i + c] = (grey + (pixels[i + c] - grey) * 1.6) * gain;
    art.data[i + 3] = 255;
  }
  return art;
};

const createRenderer = (canvas: HTMLCanvasElement) => {
  const gl = canvas.getContext("webgl", {
    antialias: false,
    alpha: false,
    powerPreference: "low-power",
  });
  if (!gl) return undefined;

  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    return undefined;
  }
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const point = gl.getAttribLocation(program, "point");
  gl.enableVertexAttribArray(point);
  gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const fadeAt = uniform("fade");
  const timeAt = uniform("time");
  const aspectAt = uniform("aspect");
  gl.uniform1i(uniform("previous"), 0);
  gl.uniform1i(uniform("next"), 1);

  const textures = [0, 1].map((unit) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, side, gl.MIRRORED_REPEAT);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 255]),
    );
    return texture;
  });

  let shown: ImageData | undefined;
  const upload = (unit: number, art: ImageData) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
  };

  return {
    /** Puts new art up to be faded in over whatever is showing */
    setArt(art: ImageData) {
      if (shown) upload(0, shown);
      upload(1, art);
      shown = art;
    },
    draw(seconds: number, fade: number) {
      const { clientWidth: width, clientHeight: height } = canvas;
      const scale = CANVAS_LONG_SIDE / Math.max(width, height, 1);
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform2f(aspectAt, w / Math.max(w, h), h / Math.max(w, h));
      gl.uniform1f(timeAt, seconds);
      gl.uniform1f(fadeAt, fade);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
};

export const Background = ({ src }: { src: string }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<ReturnType<typeof createRenderer>>();
  const fadeStart = useRef(0);
  const redraw = useRef(() => {});

  useEffect(() => {
    renderer.current = createRenderer(canvas.current!);
    if (!renderer.current) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    // Start somewhere different on each visit
    const offset = Math.random() * 600;
    let frame = 0;
    let last = 0;

    const draw = (now: number) => {
      const fade = still.matches
        ? 1
        : Math.min(1, (now - fadeStart.current) / FADE_MS);
      renderer.current!.draw(
        still.matches ? offset : offset + now / 1000,
        fade,
      );
    };
    // The browser stops these callbacks while the tab is hidden
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (still.matches || now - last < FRAME_MS - 2) return;
      last = now;
      draw(now);
    };
    redraw.current = () => draw(performance.now());
    frame = requestAnimationFrame(loop);
    window.addEventListener("resize", redraw.current);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", redraw.current);
    };
  }, []);

  useEffect(() => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      renderer.current?.setArt(blurred(image));
      fadeStart.current = performance.now();
      redraw.current();
    };
    image.src = src;
    return () => {
      image.onload = null;
    };
  }, [src]);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
    />
  );
};
