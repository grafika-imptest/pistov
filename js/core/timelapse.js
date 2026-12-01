// House-on-plot visualisation with a construction timelapse.
//
// Contract (acceptance criteria):
//  - state "plot"  → the selected plot without a house
//  - state "house" → ALWAYS (re)starts the construction animation of the CURRENT house/variant from frame 0,
//                    and holds the final frame until the selection changes or the state goes back to "plot"
//  - any new request aborts the previous one (no overlapping playback, no stale frames)
//  - switching the house on the same plot while a house stands: the old house sinks into the ground (quick wipe)
//    and the new one is built from the bare-plot moment of its animation (timelapse.plotAt) – no fly-in again
//
// Players: VideoPlayer / FramesPlayer play the supplied animation (variant.timelapse);
// a variant without an animation shows the architect's render straight away (no placeholder build).
import { SiteDrawing } from "./schematic.js";
import { reducedMotion } from "./motion.js";

class VideoPlayer {
  constructor(host) { this.host = host; }
  async prepare(tl, signal, { keep, at } = {}) {
    const v = document.createElement("video");
    v.className = "tl__video"; v.muted = true; v.playsInline = true; v.preload = "auto"; v.setAttribute("aria-hidden", "true");
    if (tl.poster) v.poster = tl.poster;
    if (tl.srcWebm) { const s = document.createElement("source"); s.src = tl.srcWebm; s.type = "video/webm"; v.append(s); }
    const s = document.createElement("source"); s.src = tl.src; s.type = "video/mp4"; v.append(s);
    if (keep) keep.before(v); else this.host.replaceChildren(v); // the kept (old) video stays on top until it sinks
    this.v = v;
    await new Promise((res, rej) => {
      if (v.readyState >= 3) return res();
      v.addEventListener("canplay", res, { once: true });
      v.addEventListener("error", () => rej(new Error("video error")), { once: true });
      signal.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")), { once: true });
      v.load();
    });
    if (at) await new Promise((res) => { v.addEventListener("seeked", res, { once: true }); v.currentTime = at; });
  }
  /** the current (finished) house goes down into the ground: wipe from the top, revealing the video underneath */
  sink(signal) {
    const v = this.v; if (!v) return Promise.resolve();
    v.pause(); v.classList.add("is-sinking");
    return new Promise((res) => {
      const done = () => { v.remove(); res(); };
      v.addEventListener("animationend", done, { once: true });
      signal.addEventListener("abort", done, { once: true });
    });
  }
  async play(signal, from) {
    const v = this.v; if (from == null) v.currentTime = 0;
    await v.play();
    await new Promise((res, rej) => {
      v.addEventListener("ended", res, { once: true }); // video stays on its last frame
      signal.addEventListener("abort", () => { v.pause(); rej(new DOMException("aborted", "AbortError")); }, { once: true });
    });
  }
  showFinal() { if (this.v && this.v.duration) { this.v.pause(); this.v.currentTime = this.v.duration; } }
  dispose() { this.v?.pause(); this.v?.removeAttribute("src"); this.host.replaceChildren(); }
}

class FramesPlayer {
  constructor(host) { this.host = host; }
  async prepare(tl, signal) {
    const c = document.createElement("canvas"); c.className = "tl__canvas"; c.setAttribute("aria-hidden", "true");
    this.host.replaceChildren(c); this.c = c; this.fps = tl.fps || 24;
    this.imgs = await Promise.all(tl.frames.map((src) => { const i = new Image(); i.decoding = "async"; i.src = src; return i.decode().then(() => i); }));
    if (signal.aborted) throw new DOMException("aborted", "AbortError");
    c.width = this.imgs[0].naturalWidth; c.height = this.imgs[0].naturalHeight;
    this.draw(0);
  }
  draw(i) { const img = this.imgs?.[i]; if (img && !this.disposed) this.c.getContext("2d").drawImage(img, 0, 0); }
  play(signal) {
    return new Promise((res, rej) => {
      const t0 = performance.now(); let id;
      const step = (now) => {
        const i = Math.min(this.imgs.length - 1, Math.floor(((now - t0) / 1000) * this.fps));
        if (this.disposed) return;
        this.draw(i);
        if (i < this.imgs.length - 1) id = requestAnimationFrame(step); else res();
      };
      id = requestAnimationFrame(step);
      signal.addEventListener("abort", () => { cancelAnimationFrame(id); rej(new DOMException("aborted", "AbortError")); }, { once: true });
    });
  }
  showFinal() { this.draw(this.imgs.length - 1); }
  dispose() { this.disposed = true; this.imgs = null; this.host.replaceChildren(); }
}

export class TimelapseStage {
  /** els: { drawing, media, final, loader, status }  – callbacks: onPhase(phase) */
  constructor(els, project, { onPhase } = {}) {
    this.els = els; this.project = project; this.onPhase = onPhase;
    this.drawing = new SiteDrawing(els.drawing, project);
    this.run = 0; this.ctrl = null; this.player = null;
  }

  /** ctx: { plot, type, layout, variant }, state: "plot" | "house" */
  async show(ctx, state) {
    // another material of the same house on the same plot, house already standing: no construction animation again,
    // the new render just crossfades over the current picture (the variants are registered onto the same frame)
    const prevCtx = this.ctx;
    const materialSwap = state === "house" && this.state === "house" && this.els.root.dataset.phase === "built" && prevCtx
      && ctx.plot === prevCtx.plot && ctx.type === prevCtx.type && ctx.variant && ctx.variant !== prevCtx.variant;
    if (materialSwap) return this._swapMaterial(ctx);
    this.ctrl?.abort();
    const ctrl = (this.ctrl = new AbortController());
    const run = ++this.run;
    const { signal } = ctrl;
    const root = this.els.root;
    const plotChanged = ctx.plot !== this.ctx?.plot;
    const nextTl = ctx.variant?.timelapse;
    // house → another house on the same plot: start from the bare plot, let the standing house sink first
    const fromPlot = state === "house" && this.state === "house" && !plotChanged && nextTl?.kind === "video" && nextTl.plotAt != null;
    const prev = fromPlot && this.player instanceof VideoPlayer && this.player.v ? this.player : null;
    this.ctx = ctx; this.state = state;
    if (plotChanged) this.drawing.setPlot(ctx.plot);
    if (!prev) this.player?.dispose();
    this.player = null;
    this._final(null);
    root.dataset.phase = state === "plot" ? "plot" : "building";

    if (state === "plot") {
      this.drawing.clearHouse();
      const tl = ctx.variant?.timelapse;
      root.dataset.source = tl?.poster ? "poster" : "drawing";
      if (tl?.poster) this._final(tl.poster, "empty");
      this._prefetch(tl);
      this.onPhase?.("plot");
      return;
    }

    const tl = ctx.variant?.timelapse;
    const render = ctx.variant ? this.project.img(ctx.variant.images[0], 1600) : null;
    const loaderTimer = setTimeout(() => run === this.run && root.classList.add("is-loading"), 160);
    try {
      if (tl && (tl.kind === "video" || tl.kind === "frames")) {
        root.dataset.source = tl.kind;
        this.drawing.clearHouse();
        const P = tl.kind === "video" ? VideoPlayer : FramesPlayer;
        this.player = new P(this.els.media);
        const from = fromPlot && tl.kind === "video" ? tl.plotAt : null;
        await this.player.prepare(tl, signal, from != null ? { keep: prev?.v, at: from } : {});
        clearTimeout(loaderTimer); root.classList.remove("is-loading");
        this.onPhase?.("building");
        if (prev) await prev.sink(signal);
        if (reducedMotion()) this.player.showFinal(); else await this.player.play(signal, from);
      } else {
        root.dataset.source = "render";
        this.drawing.clearHouse();
        if (render) await this._preload(render);
        clearTimeout(loaderTimer); root.classList.remove("is-loading");
        if (signal.aborted) return;
        if (render) this._final(render, "render", ctx.variant);
      }
      if (run !== this.run) return;
      root.dataset.phase = "built";
      this.onPhase?.("built");
    } catch (e) {
      clearTimeout(loaderTimer); root.classList.remove("is-loading");
      if (e.name === "AbortError" || run !== this.run) return;
      // asset failed → honest static fallback: show the render (or keep the drawing)
      console.warn("[timelapse] playback failed, showing static visualisation", e);
      if (render) this._final(render, "render", ctx.variant);
      root.dataset.phase = "built";
      this.onPhase?.("built");
    }
  }

  replay() { if (this.ctx) { this.state = "replay"; this.show(this.ctx, "house"); } }

  /** crossfade to another material variant – the old picture (video's last frame or render) stays under it */
  async _swapMaterial(ctx) {
    this.ctrl?.abort();
    const ctrl = (this.ctrl = new AbortController()), run = ++this.run;
    this.ctx = ctx;
    const root = this.els.root, img = this.els.final, variant = ctx.variant;
    const src = this.project.img(variant.images[0], 1600);
    // finish a crossfade still running: its picture becomes the base
    const running = root.querySelector(".tl__final--next");
    if (running) { img.style.transition = "none"; img.srcset = running.srcset; img.src = running.src; img.classList.add("is-on"); void img.offsetWidth; img.style.transition = ""; running.remove(); }
    const next = img.cloneNode();
    next.removeAttribute("data-tl-final"); next.classList.remove("is-on"); next.classList.add("tl__final--next");
    next.srcset = this.project.imgSet(variant.images[0], [480, 960, 1600]); next.sizes = img.sizes || "(min-width: 1000px) 62vw, 100vw";
    next.src = src; next.alt = `Vizualizace: ${ctx.type?.name}, ${variant.name}`;
    await next.decode().catch(() => {});
    if (ctrl.signal.aborted || run !== this.run) return;
    img.after(next);
    requestAnimationFrame(() => requestAnimationFrame(() => next.classList.add("is-on")));
    const done = () => {
      if (run !== this.run || !next.isConnected) return;
      // the base takes over the new picture instantly (no fade of its own), then the top layer goes
      img.style.transition = "none";
      img.srcset = next.srcset; img.sizes = next.sizes; img.src = next.src; img.alt = next.alt; img.dataset.kind = "render";
      img.classList.add("is-on"); void img.offsetWidth;
      requestAnimationFrame(() => { img.style.transition = ""; });
      this.player?.dispose(); this.player = null; root.dataset.source = "render";
      next.remove();
    };
    next.addEventListener("transitionend", done, { once: true });
    setTimeout(done, 1200); // no transition (reduced motion) → still settle
    root.dataset.phase = "built";
    this.onPhase?.("built");
  }

  /** warm the cache while the visitor looks at the empty plot, so the toggle starts without delay */
  _prefetch(tl) {
    if (!tl || this._prefetched === tl) return;
    this._prefetched = tl;
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
    idle(() => {
      if (tl.kind === "frames") tl.frames.forEach((src) => { const i = new Image(); i.src = src; });
      else if (tl.kind === "video") { const l = document.createElement("link"); l.rel = "preload"; l.as = "video"; l.href = tl.src; document.head.append(l); }
    });
  }
  _preload(src) { const i = new Image(); i.decoding = "async"; i.src = src; return i.decode().catch(() => {}); }
  _final(src, kind, variant) {
    const img = this.els.final;
    if (!src) { img.classList.remove("is-on"); img.removeAttribute("data-kind"); return; }
    if (variant) { img.srcset = this.project.imgSet(variant.images[0], [480, 960, 1600]); img.sizes = "(min-width: 1000px) 62vw, 100vw"; } else { img.removeAttribute("srcset"); }
    img.src = src; img.dataset.kind = kind;
    img.alt = kind === "render" ? `Vizualizace: ${this.ctx.type?.name}, ${variant?.name}` : "Prázdná parcela";
    requestAnimationFrame(() => img.classList.add("is-on"));
  }
}
