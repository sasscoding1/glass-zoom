// <glass-zoom>: a glass lens for product photos. No dependencies.

/* ---------- Pure functions, covered by the tests ---------- */

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

// Where the picture sits inside its box, following CSS object-fit (centred).
export function pictureRect(box, natural, fit = "fill") {
  if (!natural.width || !natural.height || (fit !== "contain" && fit !== "cover")) {
    return { x: 0, y: 0, width: box.width, height: box.height };
  }
  const ratios = [box.width / natural.width, box.height / natural.height];
  const scale = fit === "contain" ? Math.min(...ratios) : Math.max(...ratios);
  const width = natural.width * scale, height = natural.height * scale;
  return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
}

// New lens position after an arrow key. Positions run from 0 to 1.
export function moveBy(pos, key, step = 0.04) {
  const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key] || [0, 0];
  return { x: clamp(pos.x + dx * step, 0, 1), y: clamp(pos.y + dy * step, 0, 1) };
}

// Attribute text to a number inside its limits
export function readNumber(text, fallback, min, max) {
  const n = parseFloat(text);
  return Number.isFinite(n) ? clamp(n, min, max) : fallback;
}

/* ---------- The lens, drawn with WebGL 2 ---------- */

const VERTEX = `#version 300 es
in vec2 a; out vec2 p;
void main() { p = vec2(a.x, -a.y); gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 p; out vec4 colour;
uniform sampler2D photo;
uniform vec2 centre, reach;   // both in picture units, 0 to 1
uniform float zoom, pixel;

vec3 at(float bend) {
  vec2 uv = centre + p * reach * bend;
  vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
  return mix(vec3(0.93), texture(photo, uv).rgb, inside.x * inside.y);
}
void main() {
  float r = length(p);
  float edge = pow(min(r, 1.0), 7.0);
  float flat_ = 1.0 / zoom;                      // plain magnifying in the middle
  float bend = flat_ + edge * (1.15 - flat_);    // the rim squeezes in what lies around it
  vec3 c = vec3(at(bend - edge * 0.05).r, at(bend).g, at(bend + edge * 0.05).b);
  vec2 n = p / max(r, 0.001);
  float light = dot(n, normalize(vec2(-0.6, -0.8)));
  c *= 1.0 - 0.28 * pow(r, 12.0) * (1.0 - light * light);
  c += pow(min(r, 1.0), 16.0) * light * light * 0.85;
  float a = clamp((1.0 - r) / pixel, 0.0, 1.0);
  colour = vec4(min(c, 1.0) * a, a);
}`;

function createLens(canvas, image) {
  const gl = canvas.getContext("webgl2", { premultipliedAlpha: true });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

  // Very large photos are scaled down to what the graphics card accepts
  const max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 4096);
  const w = image.naturalWidth, h = image.naturalHeight, k = Math.min(1, max / Math.max(w, h));
  const copy = Object.assign(document.createElement("canvas"), { width: Math.round(w * k), height: Math.round(h * k) });
  copy.getContext("2d").drawImage(image, 0, 0, copy.width, copy.height);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, copy);   // throws if the photo has no CORS header
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const at = (name) => gl.getUniformLocation(program, name);
  const u = { centre: at("centre"), reach: at("reach"), zoom: at("zoom"), pixel: at("pixel") };
  return ({ centre, reach, zoom }) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.centre, ...centre);
    gl.uniform2f(u.reach, ...reach);
    gl.uniform1f(u.zoom, zoom);
    gl.uniform1f(u.pixel, 2 / canvas.width);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/* ---------- The element ---------- */

const TEMPLATE = `<style>
  :host { display: block; position: relative; cursor: crosshair; }
  :host([open]) { touch-action: none; }
  ::slotted(img) { display: block; width: 100%; }
  .lens { position: absolute; left: 0; top: 0; border-radius: 50%; overflow: hidden; pointer-events: none;
    opacity: 0; scale: 0.6; transition: opacity 0.16s, scale 0.16s; box-shadow: 0 14px 34px -8px #0008; background-repeat: no-repeat; }
  .lens.on { opacity: 1; scale: 1; }
  .lens.plain { border: 3px solid #fff; box-sizing: border-box; }
  canvas { display: block; width: 100%; height: 100%; }
  button { position: absolute; right: 12px; bottom: 12px; width: 48px; height: 48px; padding: 0; border: 0; border-radius: 50%;
    background: #fff; color: #1c1c24; box-shadow: 0 2px 10px #0004; cursor: pointer; display: grid; place-items: center; }
  button[aria-pressed="true"] { background: #1c1c24; color: #fff; }
  button:focus-visible { outline: 3px solid #1c1c24; outline-offset: 3px; }
  @media (prefers-reduced-motion: reduce) { .lens { transition: none; } }
</style>
<slot></slot>
<div class="lens" part="lens"><canvas></canvas></div>
<button type="button" part="button" aria-pressed="false">
  <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="6.5"/><path d="M14 14l5.5 5.5"/></svg>
</button>`;

class GlassZoom extends (globalThis.HTMLElement || class {}) {
  static observedAttributes = ["zoom", "size", "src", "label"];

  connectedCallback() {
    if (this.shadowRoot) return;
    this.attachShadow({ mode: "open" }).innerHTML = TEMPLATE;
    this.lens = this.shadowRoot.querySelector(".lens");
    this.button = this.shadowRoot.querySelector("button");
    this.pos = { x: 0.5, y: 0.5 };
    this.pinned = false;
    this.attributeChangedCallback("label");

    this.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && this.show(e));
    this.addEventListener("pointermove", (e) => (e.pointerType === "mouse" || this.pinned) && this.follow(e));
    this.addEventListener("pointerdown", (e) => this.pinned && this.follow(e));
    this.addEventListener("pointerleave", () => !this.pinned && this.lens.classList.remove("on"));
    this.button.addEventListener("click", () => this.pin(!this.pinned));
    this.button.addEventListener("keydown", (e) => this.key(e));
  }

  attributeChangedCallback(name) {
    if (!this.shadowRoot) return;
    if (name === "label") this.button.setAttribute("aria-label", this.getAttribute("label") || "Zoom in. Arrow keys move the lens, plus and minus change the zoom.");
    if (name === "src") this.loading = null;
    this.draw();
  }

  get zoom() { return readNumber(this.getAttribute("zoom"), 2.5, 1.2, 8); }
  get size() {                                   // never wider than half the photo, so phones keep an overview
    const size = readNumber(this.getAttribute("size"), 200, 80, 480), img = this.querySelector("img");
    return img?.offsetWidth ? Math.min(size, Math.max(80, img.offsetWidth / 2)) : size;
  }

  // The photo is loaded and the lens built only when someone first uses it
  load() {
    return (this.loading ??= new Promise((done) => {
      const img = this.querySelector("img");
      const url = this.getAttribute("src") || img.currentSrc || img.src;
      const plain = () => {                      // no WebGL or no CORS: an ordinary round magnifier
        this.render = null;
        this.lens.classList.add("plain");
        this.lens.style.backgroundImage = `url("${url.replaceAll('"', "%22")}")`;
        done();
      };
      const photo = new Image();
      photo.crossOrigin = "anonymous";
      photo.onerror = plain;
      photo.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          this.lens.replaceChildren(canvas);
          this.lens.classList.remove("plain");
          this.lens.style.backgroundImage = "";
          this.render = createLens(canvas, photo);
          this.render ? done() : plain();
        } catch { plain(); }
      };
      photo.src = url;
    }));
  }

  async show(e) {
    this.hovering = true;
    this.addEventListener("pointerleave", () => (this.hovering = false), { once: true });
    this.follow(e);
    await this.load();
    if (!this.hovering && !this.pinned) return;
    this.draw();
    this.lens.classList.add("on");
  }

  async pin(on) {
    this.pinned = on;
    this.toggleAttribute("open", on);
    this.button.setAttribute("aria-pressed", on);
    if (!on) return this.lens.classList.remove("on");
    this.pos = { x: 0.5, y: 0.5 };
    await this.load();
    this.draw();
    this.lens.classList.toggle("on", this.pinned);
  }

  follow(e) {
    if (e.composedPath().includes(this.button)) return;
    const box = this.querySelector("img").getBoundingClientRect();
    const lift = e.pointerType === "touch" ? this.size * 0.6 : 0;   // keep the lens clear of the finger
    this.pos = { x: clamp((e.clientX - box.left) / box.width, 0, 1), y: clamp((e.clientY - lift - box.top) / box.height, 0, 1) };
    this.draw();
  }

  key(e) {
    if (!this.pinned) return;
    if (e.key === "Escape") this.pin(false);
    else if (e.key.startsWith("Arrow")) this.pos = moveBy(this.pos, e.key);
    else if (e.key === "+" || e.key === "=") this.setAttribute("zoom", clamp(this.zoom + 0.5, 1.2, 8));
    else if (e.key === "-") this.setAttribute("zoom", clamp(this.zoom - 0.5, 1.2, 8));
    else return;
    e.preventDefault();
    this.draw();
  }

  draw() {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      const img = this.querySelector("img");
      if (!img || !this.loading) return;
      const { size, zoom, pos } = this;
      const width = img.offsetWidth, height = img.offsetHeight;
      const x = pos.x * width, y = pos.y * height;
      const pic = pictureRect({ width, height }, { width: img.naturalWidth, height: img.naturalHeight }, getComputedStyle(img).objectFit);
      Object.assign(this.lens.style, { width: size + "px", height: size + "px", translate: `${img.offsetLeft + x - size / 2}px ${img.offsetTop + y - size / 2}px` });
      if (this.render) {
        const canvas = this.lens.firstElementChild, px = Math.round(size * Math.min(devicePixelRatio || 1, 2));
        if (canvas.width !== px) canvas.width = canvas.height = px;
        this.render({ centre: [(x - pic.x) / pic.width, (y - pic.y) / pic.height], reach: [size / 2 / pic.width, size / 2 / pic.height], zoom });
      } else {
        this.lens.style.backgroundSize = `${pic.width * zoom}px ${pic.height * zoom}px`;
        this.lens.style.backgroundPosition = `${size / 2 - 3 - (x - pic.x) * zoom}px ${size / 2 - 3 - (y - pic.y) * zoom}px`;
      }
    });
  }
}

globalThis.customElements?.get("glass-zoom") || globalThis.customElements?.define("glass-zoom", GlassZoom);
