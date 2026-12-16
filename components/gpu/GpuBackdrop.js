import { useEffect, useRef, useState } from "react";
import { FIELD_WGSL, SCENE_WGSL } from "./shaders.wgsl";
import { FALLBACK_VERT_GLSL, FALLBACK_FRAG_GLSL } from "./shaders.glsl";

const FIELD_SIZE = 192;
const MAX_CANVAS_PIXELS = 1920 * 1080 * 1.1;

function isInteractiveOrText(target) {
  if (!target || typeof target.closest !== "function") return false;
  return Boolean(
    target.closest(
      "a, button, input, textarea, select, label, p, h1, h2, h3, h4, li, pre, code, blockquote, article, [data-no-orbit]"
    )
  );
}

// Primary engine: native browser WebGPU with a 256x256 ping-pong wave field
// and ray-marched fullscreen WGSL pass (structured cleanly to mirror vgpu).
async function createWebGpuEngine(canvas, onLost) {
  if (typeof navigator === "undefined" || !navigator.gpu) return null;

  let adapter;
  try {
    adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
  } catch {
    return null;
  }
  if (!adapter) return null;

  let device;
  try {
    device = await adapter.requestDevice();
  } catch {
    return null;
  }

  let disposed = false;
  device.lost.then(() => {
    if (!disposed && typeof onLost === "function") onLost();
  });

  const context = canvas.getContext("webgpu");
  if (!context) {
    device.destroy();
    return null;
  }

  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({
    device,
    format,
    alphaMode: "opaque",
  });

  const fieldModule = device.createShaderModule({ code: FIELD_WGSL });
  const sceneModule = device.createShaderModule({ code: SCENE_WGSL });

  if (typeof fieldModule.getCompilationInfo === "function") {
    const [fInfo, sInfo] = await Promise.all([
      fieldModule.getCompilationInfo(),
      sceneModule.getCompilationInfo(),
    ]);
    const hasErr = (info) =>
      info.messages && info.messages.some((m) => m.type === "error");
    if (hasErr(fInfo) || hasErr(sInfo)) {
      device.destroy();
      return null;
    }
  }

  const fieldUniformBuf = device.createBuffer({
    size: 64, // 4 x vec4f
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const sceneUniformBuf = device.createBuffer({
    size: 64, // 4 x vec4f
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  const makeFieldTex = () =>
    device.createTexture({
      size: [FIELD_SIZE, FIELD_SIZE, 1],
      format: "rgba16float",
      usage:
        GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
    });

  const fieldTexA = makeFieldTex();
  const fieldTexB = makeFieldTex();
  const fieldViewA = fieldTexA.createView();
  const fieldViewB = fieldTexB.createView();

  // Clear both ping-pong buffers once so the wave field starts deterministically calm
  const initEnc = device.createCommandEncoder();
  for (const view of [fieldViewA, fieldViewB]) {
    const pass = initEnc.beginRenderPass({
      colorAttachments: [
        {
          view,
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });
    pass.end();
  }
  device.queue.submit([initEnc.finish()]);

  const sampler = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
  });

  const fieldLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
    ],
  });

  const fieldPipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [fieldLayout] }),
    vertex: { module: fieldModule, entryPoint: "vs_main" },
    fragment: {
      module: fieldModule,
      entryPoint: "fs_main",
      targets: [{ format: "rgba16float" }],
    },
    primitive: { topology: "triangle-list" },
  });

  const scenePipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [fieldLayout] }),
    vertex: { module: sceneModule, entryPoint: "vs_main" },
    fragment: {
      module: sceneModule,
      entryPoint: "fs_main",
      targets: [{ format }],
    },
    primitive: { topology: "triangle-list" },
  });

  const fieldBgFromA = device.createBindGroup({
    layout: fieldLayout,
    entries: [
      { binding: 0, resource: { buffer: fieldUniformBuf } },
      { binding: 1, resource: fieldViewA },
      { binding: 2, resource: sampler },
    ],
  });
  const fieldBgFromB = device.createBindGroup({
    layout: fieldLayout,
    entries: [
      { binding: 0, resource: { buffer: fieldUniformBuf } },
      { binding: 1, resource: fieldViewB },
      { binding: 2, resource: sampler },
    ],
  });

  const sceneBgFromA = device.createBindGroup({
    layout: fieldLayout,
    entries: [
      { binding: 0, resource: { buffer: sceneUniformBuf } },
      { binding: 1, resource: fieldViewA },
      { binding: 2, resource: sampler },
    ],
  });
  const sceneBgFromB = device.createBindGroup({
    layout: fieldLayout,
    entries: [
      { binding: 0, resource: { buffer: sceneUniformBuf } },
      { binding: 1, resource: fieldViewB },
      { binding: 2, resource: sampler },
    ],
  });

  const fieldData = new Float32Array(16);
  const sceneData = new Float32Array(16);
  let readA = true;

  return {
    backend: "webgpu",
    resize(width, height) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    },
    render(s, dt, dpr, stepField) {
      if (disposed) return;

      const encoder = device.createCommandEncoder();

      if (stepField) {
        fieldData[0] = 1 / FIELD_SIZE;
        fieldData[1] = 1 / FIELD_SIZE;
        fieldData[2] = s.time;
        fieldData[3] = dt;
        fieldData[4] = s.rawPtrU;
        fieldData[5] = s.rawPtrV;
        fieldData[6] = s.prevRawPtrU;
        fieldData[7] = s.prevRawPtrV;
        fieldData[8] = s.ptrSpeed;
        fieldData[9] = s.clickU;
        fieldData[10] = s.clickV;
        fieldData[11] = s.clickImpulse;
        fieldData[12] = 0;
        fieldData[13] = s.scrollVel;
        fieldData[14] = 0;
        fieldData[15] = 0;
        device.queue.writeBuffer(fieldUniformBuf, 0, fieldData);

        const writeView = readA ? fieldViewB : fieldViewA;
        const fPass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: writeView,
              clearValue: { r: 0, g: 0, b: 0, a: 1 },
              loadOp: "clear",
              storeOp: "store",
            },
          ],
        });
        fPass.setPipeline(fieldPipeline);
        fPass.setBindGroup(0, readA ? fieldBgFromA : fieldBgFromB);
        fPass.draw(3);
        fPass.end();
        readA = !readA;
      }

      sceneData[0] = canvas.width;
      sceneData[1] = canvas.height;
      sceneData[2] = s.time;
      sceneData[3] = s.theme;
      sceneData[4] = s.pointerX;
      sceneData[5] = s.pointerY;
      sceneData[6] = s.orbitX;
      sceneData[7] = s.orbitY;
      sceneData[8] = s.scroll;
      sceneData[9] = s.reading;
      sceneData[10] = s.focus;
      sceneData[11] = s.intro;
      sceneData[12] = s.pulse;
      sceneData[13] = s.pulsePhase;
      sceneData[14] = dpr;
      sceneData[15] = 0;
      device.queue.writeBuffer(sceneUniformBuf, 0, sceneData);

      let swapView;
      try {
        swapView = context.getCurrentTexture().createView();
      } catch {
        return;
      }

      const sPass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: swapView,
            clearValue: { r: 0, g: 0, b: 0, a: 1 },
            loadOp: "clear",
            storeOp: "store",
          },
        ],
      });
      sPass.setPipeline(scenePipeline);
      sPass.setBindGroup(0, readA ? sceneBgFromA : sceneBgFromB);
      sPass.draw(3);
      sPass.end();

      device.queue.submit([encoder.finish()]);
    },
    dispose() {
      disposed = true;
      fieldUniformBuf.destroy();
      sceneUniformBuf.destroy();
      fieldTexA.destroy();
      fieldTexB.destroy();
      device.destroy();
    },
  };
}

// Secondary engine: matching WebGL2 fallback for browsers without WebGPU
function createWebGl2Engine(canvas) {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "high-performance",
  });
  if (!gl) return null;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, FALLBACK_VERT_GLSL);
  const fs = compile(gl.FRAGMENT_SHADER, FALLBACK_FRAG_GLSL);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }

  const vao = gl.createVertexArray();
  const loc0 = gl.getUniformLocation(prog, "u0");
  const loc1 = gl.getUniformLocation(prog, "u1");
  const loc2 = gl.getUniformLocation(prog, "u2");
  const loc3 = gl.getUniformLocation(prog, "u3");

  return {
    backend: "webgl2",
    resize(width, height) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    render(s) {
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.uniform4f(loc0, canvas.width, canvas.height, s.time, s.theme);
      gl.uniform4f(loc1, s.pointerX, s.pointerY, s.orbitX, s.orbitY);
      gl.uniform4f(loc2, s.scroll, s.reading, s.focus, s.intro);
      gl.uniform4f(loc3, s.pulse, s.pulsePhase, s.clickU, s.clickV);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    },
    dispose() {
      gl.deleteVertexArray(vao);
      gl.deleteProgram(prog);
    },
  };
}

export default function GpuBackdrop({
  isLight,
  isReading,
  focusActive,
  externalPulse,
  onBackendChange,
  onInteract,
}) {
  const [canvasKey, setCanvasKey] = useState(0);
  const [useCssFallback, setUseCssFallback] = useState(false);
  const canvasRef = useRef(null);
  const forceGlRef = useRef(false);

  const targetThemeRef = useRef(isLight ? 1 : 0);
  const targetReadingRef = useRef(isReading ? 1 : 0);
  const targetFocusRef = useRef(focusActive ? 1 : 0);
  const pulseQueueRef = useRef(0);
  const onBackendRef = useRef(onBackendChange);
  const onInteractRef = useRef(onInteract);

  useEffect(() => {
    targetThemeRef.current = isLight ? 1 : 0;
  }, [isLight]);

  useEffect(() => {
    targetReadingRef.current = isReading ? 1 : 0;
  }, [isReading]);

  useEffect(() => {
    targetFocusRef.current = focusActive ? 1 : 0;
  }, [focusActive]);

  useEffect(() => {
    if (externalPulse > 0) {
      pulseQueueRef.current += 1;
    }
  }, [externalPulse]);

  useEffect(() => {
    onBackendRef.current = onBackendChange;
  }, [onBackendChange]);

  useEffect(() => {
    onInteractRef.current = onInteract;
  }, [onInteract]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let cancelled = false;
    let engine = null;
    let rafId = 0;

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = reducedMotionQuery.matches;
    let qualityScale = 1.0;
    let slowFrames = 0;
    let currentDpr = 1.0;

    const state = {
      time: 0,
      theme: targetThemeRef.current,
      reading: targetReadingRef.current,
      pointerX: 0,
      pointerY: 0,
      targetPointerX: 0,
      targetPointerY: 0,
      rawPtrU: -1,
      rawPtrV: -1,
      prevRawPtrU: -1,
      prevRawPtrV: -1,
      ptrSpeed: 0,
      orbitX: 0,
      orbitY: 0,
      orbitVelX: 0,
      orbitVelY: 0,
      scroll: 0,
      prevScroll: 0,
      scrollVel: 0,
      focus: 0,
      intro: reducedMotion ? 1 : 0,
      pulse: 0,
      pulsePhase: 0,
      clickU: 0.65,
      clickV: 0.5,
      clickImpulse: 0,
      dragging: false,
      dragMoved: false,
      dragStartX: 0,
      dragStartY: 0,
      lastDragX: 0,
      lastDragY: 0,
      notified: false,
    };

    // Cached scroll metrics updated on resize/scroll so rAF never triggers forced layout
    let cachedMaxScroll = 1;
    let cachedTargetScroll = 0;
    let cachedCovered = false;
    let fieldIdleFrames = 0;
    let frameParity = 0;

    const updateScrollMetrics = () => {
      const vh = Math.max(1, window.innerHeight);
      cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      cachedTargetScroll = Math.min(1, Math.max(0, window.scrollY / cachedMaxScroll));
      cachedCovered = window.scrollY > vh * 0.96;
    };

    const handleScroll = () => {
      const next = Math.min(1, Math.max(0, window.scrollY / cachedMaxScroll));
      cachedTargetScroll = next;
      cachedCovered = window.scrollY > window.innerHeight * 0.96;
      fieldIdleFrames = 0;
    };

    updateScrollMetrics();
    state.scroll = cachedTargetScroll;
    state.prevScroll = state.scroll;

    const notify = () => {
      if (!state.notified) {
        state.notified = true;
        if (typeof onInteractRef.current === "function") onInteractRef.current();
      }
    };

    const resize = () => {
      updateScrollMetrics();
      if (!engine) return;
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const baseDpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const rawPixels = vw * baseDpr * vh * baseDpr;
      const areaScale =
        rawPixels > MAX_CANVAS_PIXELS ? Math.sqrt(MAX_CANVAS_PIXELS / rawPixels) : 1;
      currentDpr = Math.max(0.55, baseDpr * areaScale * qualityScale);
      const w = Math.max(1, Math.floor(vw * currentDpr));
      const h = Math.max(1, Math.floor(vh * currentDpr));
      engine.resize(w, h);
    };

    const handlePointerMove = (e) => {
      const u = e.clientX / Math.max(1, window.innerWidth);
      const v = e.clientY / Math.max(1, window.innerHeight);
      if (state.rawPtrU < 0) {
        state.prevRawPtrU = u;
        state.prevRawPtrV = v;
      }
      state.ptrSpeed = Math.min(0.25, Math.hypot(u - state.rawPtrU, v - state.rawPtrV) * 1.4);
      state.rawPtrU = u;
      state.rawPtrV = v;
      state.targetPointerX = u * 2 - 1;
      state.targetPointerY = v * 2 - 1;
      fieldIdleFrames = 0;

      if (state.dragging) {
        const dx = e.clientX - state.lastDragX;
        const dy = e.clientY - state.lastDragY;
        state.lastDragX = e.clientX;
        state.lastDragY = e.clientY;
        if (
          !state.dragMoved &&
          Math.hypot(e.clientX - state.dragStartX, e.clientY - state.dragStartY) > 5
        ) {
          state.dragMoved = true;
          notify();
        }
        state.orbitVelX += dx * 0.0022;
        state.orbitVelY += dy * 0.0018;
      }
    };

    const handlePointerDown = (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (targetReadingRef.current > 0.5) return;
      if (isInteractiveOrText(e.target)) return;
      state.dragging = true;
      state.dragMoved = false;
      state.dragStartX = e.clientX;
      state.dragStartY = e.clientY;
      state.lastDragX = e.clientX;
      state.lastDragY = e.clientY;
      document.documentElement.classList.add("gpu-grabbing");
    };

    const handlePointerUp = (e) => {
      if (!state.dragging) return;
      state.dragging = false;
      document.documentElement.classList.remove("gpu-grabbing");
      if (!state.dragMoved && !reducedMotion && !isInteractiveOrText(e.target)) {
        state.clickU = e.clientX / Math.max(1, window.innerWidth);
        state.clickV = e.clientY / Math.max(1, window.innerHeight);
        state.clickImpulse = 1.0;
        state.pulse = 1.0;
        state.pulsePhase = 0;
        notify();
      }
    };

    const handlePointerLeave = () => {
      state.targetPointerX = 0;
      state.targetPointerY = 0;
      state.rawPtrU = -1;
      state.rawPtrV = -1;
      state.ptrSpeed = 0;
      if (state.dragging) {
        state.dragging = false;
        document.documentElement.classList.remove("gpu-grabbing");
      }
    };

    const handleReducedMotion = (e) => {
      reducedMotion = e.matches;
      if (reducedMotion && engine) {
        state.intro = 1;
        state.pulse = 0;
        engine.render(state, 0.016, currentDpr, false);
      }
    };

    const handleContextLost = (e) => {
      e.preventDefault();
      setUseCssFallback(true);
    };

    async function boot() {
      if (!forceGlRef.current) {
        try {
          engine = await createWebGpuEngine(canvas, () => {
            if (!cancelled) {
              forceGlRef.current = true;
              setCanvasKey((k) => k + 1);
            }
          });
        } catch {
          engine = null;
        }
        if (!cancelled && !engine && typeof navigator !== "undefined" && navigator.gpu) {
          // Remount a clean canvas before requesting webgl2 in case webgpu claimed this one
          forceGlRef.current = true;
          setCanvasKey((k) => k + 1);
          return;
        }
      }
      if (cancelled) {
        if (engine) engine.dispose();
        return;
      }
      if (!engine) {
        engine = createWebGl2Engine(canvas);
      }
      if (!engine) {
        if (typeof onBackendRef.current === "function") onBackendRef.current("css");
        setUseCssFallback(true);
        return;
      }
      if (typeof onBackendRef.current === "function") {
        onBackendRef.current(engine.backend);
      }

      resize();
      engine.render(state, 0.016, currentDpr, false);

      let lastTs = performance.now();
      const tick = (now) => {
        if (cancelled || !engine) return;
        rafId = requestAnimationFrame(tick);

        if (document.hidden) {
          lastTs = now;
          return;
        }

        const rawDt = (now - lastTs) / 1000;
        lastTs = now;
        const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

        const targetTheme = targetThemeRef.current;
        const targetReading = targetReadingRef.current;
        const targetScroll = cachedTargetScroll;
        const targetFocus = targetFocusRef.current;

        if (pulseQueueRef.current > 0) {
          pulseQueueRef.current = 0;
          fieldIdleFrames = 0;
          if (!reducedMotion) {
            state.clickU = 0.62;
            state.clickV = 0.56;
            state.clickImpulse = 0.9;
            state.pulse = 0.85;
            state.pulsePhase = 0;
          }
        }

        if (reducedMotion) {
          const changed =
            Math.abs(targetTheme - state.theme) > 0.001 ||
            Math.abs(targetReading - state.reading) > 0.001 ||
            Math.abs(targetScroll - state.scroll) > 0.001;
          if (changed) {
            state.theme = targetTheme;
            state.reading = targetReading;
            state.scroll = targetScroll;
            engine.render(state, dt, currentDpr, false);
          }
          return;
        }

        // Ignore tab-switch spikes (>250ms); otherwise step down quickly if < ~40fps
        if (rawDt > 0.025 && rawDt < 0.25 && qualityScale > 0.5) {
          slowFrames += 1;
          if (slowFrames >= 10) {
            qualityScale = Math.max(0.5, qualityScale - 0.15);
            slowFrames = 0;
            resize();
          }
        } else if (slowFrames > 0) {
          slowFrames -= 1;
        }

        state.time += dt;
        const easeSlow = 1 - Math.exp(-dt * 2.8);
        const easeMed = 1 - Math.exp(-dt * 4.6);
        const easeTheme = 1 - Math.exp(-dt * 3.8);

        state.intro = Math.min(1, state.intro + dt * 0.75);
        state.theme += (targetTheme - state.theme) * easeTheme;
        state.reading += (targetReading - state.reading) * easeSlow;
        state.scroll += (targetScroll - state.scroll) * easeMed;
        state.scrollVel = Math.min(1, Math.abs(state.scroll - state.prevScroll) * 28);
        state.prevScroll = state.scroll;
        state.focus += (targetFocus - state.focus) * easeSlow;

        state.pointerX += (state.targetPointerX - state.pointerX) * easeSlow;
        state.pointerY += (state.targetPointerY - state.pointerY) * easeSlow;

        state.orbitX += state.orbitVelX;
        state.orbitY = Math.max(-0.85, Math.min(0.85, state.orbitY + state.orbitVelY));
        const friction = Math.exp(-dt * 4.4);
        state.orbitVelX *= friction;
        state.orbitVelY *= friction;
        if (!state.dragging) {
          state.orbitY *= Math.exp(-dt * 0.22);
        }

        if (state.pulse > 0.0005) {
          state.pulse *= Math.exp(-dt * 1.55);
          state.pulsePhase += dt * 1.1;
          fieldIdleFrames = 0;
        } else {
          state.pulse = 0;
        }

        // Halve GPU submissions while scrolled under the mostly-opaque lower bands or on /blog
        // (unless a theme/route/pulse transition is actively running)
        const transitioning =
          Math.abs(targetTheme - state.theme) > 0.005 ||
          Math.abs(targetReading - state.reading) > 0.005 ||
          state.pulse > 0.01 ||
          state.intro < 0.99;
        frameParity = (frameParity + 1) & 1;
        if (!transitioning && (cachedCovered || state.reading > 0.98) && frameParity === 1) {
          return;
        }

        // Skip the ping-pong wave-field pass once resting impulses have fully decayed
        const stepField = fieldIdleFrames < 95 || state.clickImpulse > 0 || state.ptrSpeed > 0.001;
        if (stepField) {
          fieldIdleFrames += 1;
        }

        engine.render(state, dt, currentDpr, stepField);

        // Consume single-frame impulses after stepping the ping-pong field
        state.prevRawPtrU = state.rawPtrU;
        state.prevRawPtrV = state.rawPtrV;
        state.ptrSpeed *= 0.35;
        state.clickImpulse = 0;
      };

      rafId = requestAnimationFrame(tick);
    }

    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(updateScrollMetrics);
      resizeObserver.observe(document.documentElement);
    }

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("pointerup", handlePointerUp, { passive: true });
    window.addEventListener("pointercancel", handlePointerUp, { passive: true });
    document.addEventListener("pointerleave", handlePointerLeave, { passive: true });
    canvas.addEventListener("webglcontextlost", handleContextLost);
    reducedMotionQuery.addEventListener("change", handleReducedMotion);

    boot();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      document.documentElement.classList.remove("gpu-grabbing");
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      document.removeEventListener("pointerleave", handlePointerLeave);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      reducedMotionQuery.removeEventListener("change", handleReducedMotion);
      if (engine) engine.dispose();
    };
  }, [canvasKey]);

  if (useCssFallback) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none transition-colors duration-700"
        style={{
          background: isLight
            ? "linear-gradient(180deg, #E9EEF4 0%, #F4E0CF 52%, #F5F0E8 100%)"
            : "linear-gradient(180deg, #070910 0%, #151B30 42%, #472520 55%, #090C14 100%)",
        }}
      />
    );
  }

  return (
    <canvas
      key={canvasKey}
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 block h-full w-full select-none"
      style={{ transform: "translateZ(0)", contain: "strict" }}
    />
  );
}
