import React, { useEffect, useRef, useState } from 'react';
import { useMediaQuery } from '../../hooks/useMediaQuery';

const VERTEX_SRC = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

// 與左側展示之 GLSL 程式碼片段完全對應的即時光譜著色器（使用 highp 防止 Apple GPU FP16 65504 溢位 NaN 變黑）
const FRAGMENT_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_uv;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_pointer;
uniform vec3 u_channels;

float hash(vec2 p) {
  p = mod(p, 289.0);
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

const mat2 FBM_ROT = mat2(0.80, -0.60, 0.60, 0.80);

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = FBM_ROT * p * 2.05 + vec2(1.9, 7.3);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 p = vec2(uv.x * aspect, uv.y);

  vec2 origin = vec2(-0.08 * aspect, -0.04) + (u_pointer - vec2(0.5)) * 0.14;
  vec2 dir = normalize(vec2(0.76, 0.65));
  vec2 perp = vec2(-dir.y, dir.x);

  vec2 rel = p - origin;
  float along = dot(rel, dir);
  float across = dot(rel, perp);

  float t = u_time * 0.22;
  float waveBend = sin(along * 1.6 - t * 0.85) * 0.08 + cos(along * 1.05 + t * 0.55) * 0.05;
  float warpedAcross = across + waveBend * smoothstep(0.0, 1.0, along);

  float broadStream = fbm(vec2(along * 0.6 - t * 0.75, warpedAcross * 4.4 + t * 0.15));
  float midStreak = fbm(vec2(along * 0.92 - t * 1.15, warpedAcross * 9.8 - t * 0.20));
  float fineFilaments = noise(vec2(along * 1.4 - t * 1.65, warpedAcross * 24.0 + broadStream * 1.8));

  float rawMask = broadStream * 0.50 + midStreak * 0.33 + fineFilaments * 0.17;
  float sm = smoothstep(0.24, 0.86, rawMask);
  float streakMask = sm * mix(1.0, sm, 0.32);
  float forwardFade = smoothstep(-0.25, 0.15, along) * exp(-max(along, 0.0) * 0.72);

  float rDist = (warpedAcross - 0.13 - sin(t * 0.6 + along * 1.1) * 0.065) * 3.4;
  float mDist = (warpedAcross - 0.01 + cos(t * 0.48 + along * 1.2) * 0.055) * 3.9;
  float cDist = (warpedAcross + 0.14 - sin(t * 0.42 - along * 0.95) * 0.075) * 2.8;

  float rBand = exp(-(rDist * rDist));
  float mBand = exp(-(mDist * mDist));
  float cBand = exp(-(cDist * cDist));

  vec3 colCrimson = vec3(0.95, 0.27, 0.16);
  vec3 colCoral   = vec3(1.00, 0.57, 0.42);
  vec3 colMagenta = vec3(0.84, 0.19, 0.46);
  vec3 colCyan    = vec3(0.06, 0.52, 0.86);
  vec3 colIce     = vec3(0.42, 0.78, 1.00);

  vec3 spectral = vec3(0.0);
  spectral += mix(colCrimson, colCoral, fineFilaments) * rBand * streakMask * 1.65 * u_channels.x;
  spectral += colMagenta * mBand * streakMask * 1.35 * u_channels.y;
  spectral += mix(colCyan, colIce, fineFilaments * 0.55) * cBand * streakMask * 1.85 * u_channels.z;
  spectral *= forwardFade;

  float activeAny = clamp(u_channels.x + u_channels.y + u_channels.z, 0.0, 1.0);
  float coreDist = length(vec2(max(along, -0.1) * 1.15, warpedAcross * 2.0));
  float whiteBurn = exp(-coreDist * 3.1) * (0.45 + 0.65 * streakMask) * activeAny;

  vec3 baseVoid = vec3(0.014, 0.018, 0.032);
  vec3 color = baseVoid + spectral + vec3(0.98, 0.99, 1.0) * whiteBurn * 0.85;
  color = 1.0 - exp(-color * 1.28);

  // 12fps 輕量 35mm 電影底片銀鹽顆粒
  float grainFrame = floor(u_time * 12.0);
  vec2 grainShift = vec2(fract(grainFrame * 0.1373) * 197.3, fract(grainFrame * 0.2719) * 263.7);
  float filmGrain = (hash(gl_FragCoord.xy + grainShift) + hash(gl_FragCoord.xy * 0.78 + grainShift.yx)) - 1.0;
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  float grainMask = mix(0.3, 1.0, smoothstep(0.015, 0.18, luma));
  color += filmGrain * 0.034 * grainMask;

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

const CHANNEL_DEFS = [
  { key: 'r', label: 'Crimson', dotClass: 'bg-[#EB4A2E]' },
  { key: 'm', label: 'Magenta', dotClass: 'bg-[#D0346C]' },
  { key: 'c', label: 'Cyan', dotClass: 'bg-[#1276B8]' },
];

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

const LiveShaderPreview = React.memo(function LiveShaderPreview() {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const rectRef = useRef({ left: 0, top: 0, width: 1, height: 1 });
  const pointerRef = useRef({ x: 0.42, y: 0.38, targetX: 0.42, targetY: 0.38 });
  const channelsRef = useRef({ r: 1, m: 1, c: 1 });
  const drawOnceRef = useRef(null);

  const prefersReduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [shouldInit, setShouldInit] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );
  const [channels, setChannels] = useState({ r: true, m: true, c: true });
  const [webglReady, setWebglReady] = useState(true);

  // 接近實驗室視窗前 360px 才初始化 WebGL Context，避免首屏與主背景搶佔主執行緒
  useEffect(() => {
    if (shouldInit) return undefined;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldInit(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldInit(true);
          io.disconnect();
        }
      },
      { rootMargin: '360px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shouldInit]);

  useEffect(() => {
    channelsRef.current = {
      r: channels.r ? 1 : 0,
      m: channels.m ? 1 : 0,
      c: channels.c ? 1 : 0,
    };
    // 減少動態模式下切換光譜通道時即時重繪單一靜態幀
    drawOnceRef.current?.();
  }, [channels]);

  useEffect(() => {
    if (!shouldInit) return undefined;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return undefined;

    let gl = null;
    try {
      gl = canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
        powerPreference: 'low-power',
      });
    } catch {
      gl = null;
    }
    if (!gl) {
      setWebglReady(false);
      return undefined;
    }

    let vs = null;
    let fs = null;
    let program = null;
    let buffer = null;
    let uTime = null;
    let uRes = null;
    let uPtr = null;
    let uCh = null;

    const cleanupGl = () => {
      try {
        if (buffer) gl.deleteBuffer(buffer);
        if (program) gl.deleteProgram(program);
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
      } catch {
        // 忽略 Context Lost 期間的釋放例外
      }
      buffer = null;
      program = null;
      vs = null;
      fs = null;
    };

    const setupPipeline = () => {
      cleanupGl();
      vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SRC);
      fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SRC);
      program = gl.createProgram();
      if (!vs || !fs || !program) {
        cleanupGl();
        return false;
      }

      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        cleanupGl();
        return false;
      }

      buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      // 3 頂點全螢幕三角形，消除 6 頂點雙三角形對角線 2x2 Quad Overdraw
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      );

      const posLoc = gl.getAttribLocation(program, 'a_position');
      uTime = gl.getUniformLocation(program, 'u_time');
      uRes = gl.getUniformLocation(program, 'u_resolution');
      uPtr = gl.getUniformLocation(program, 'u_pointer');
      uCh = gl.getUniformLocation(program, 'u_channels');

      gl.useProgram(program);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      return true;
    };

    if (!setupPipeline()) {
      setWebglReady(false);
      return undefined;
    }

    let rafId = null;
    let settledTimerId = null;
    let isVisible = true;
    let isModalLocked = document.body.classList.contains('modal-open');
    const startAt = performance.now();
    let lastActiveAt = startAt;

    const clearSettledTimer = () => {
      if (settledTimerId !== null) {
        window.clearTimeout(settledTimerId);
        settledTimerId = null;
      }
    };

    // 僅在 ResizeObserver 觸發時更新畫布尺寸，消除每幀 getBoundingClientRect 造成的強制同步重排
    const syncSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const rect = container.getBoundingClientRect();
      rectRef.current = {
        left: rect.left,
        top: rect.top,
        width: Math.max(1, rect.width),
        height: Math.max(1, rect.height),
      };
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    syncSize();

    const drawScene = (elapsedSec) => {
      if (!program || !buffer) return;
      const p = pointerRef.current;
      p.x += (p.targetX - p.x) * 0.08;
      p.y += (p.targetY - p.y) * 0.08;

      gl.uniform1f(uTime, elapsedSec);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uPtr, p.x, p.y);
      gl.uniform3f(uCh, channelsRef.current.r, channelsRef.current.m, channelsRef.current.c);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    drawOnceRef.current = () => {
      if (prefersReduced) {
        drawScene(2.4);
      } else {
        lastActiveAt = performance.now();
        startLoop();
      }
    };

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncSize();
            if (prefersReduced) drawScene(2.4);
          })
        : null;
    ro?.observe(container);

    if (prefersReduced) {
      drawScene(2.4);
      return () => {
        drawOnceRef.current = null;
        ro?.disconnect();
        cleanupGl();
      };
    }

    function renderFrame(now) {
      if (!isVisible || document.hidden || isModalLocked) {
        rafId = null;
        return;
      }
      drawScene((now - startAt) / 1000);

      const p = pointerRef.current;
      const ptrSettled =
        Math.abs(p.targetX - p.x) < 0.002 && Math.abs(p.targetY - p.y) < 0.002;
      const isIdle = ptrSettled && now - lastActiveAt > 2200;

      // 無游標牽引互動滿 2.2s 後自動以 setTimeout 降頻至 ~12fps（貼合底片顆粒幀率，與主背景同屏時省下 80% 雙畫布 GPU 功耗，絕不在 rAF 內空轉跳幀）
      if (isIdle) {
        rafId = null;
        settledTimerId = window.setTimeout(() => {
          settledTimerId = null;
          if (rafId === null && isVisible && !document.hidden && !isModalLocked) {
            rafId = window.requestAnimationFrame(renderFrame);
          }
        }, 83);
      } else {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    }

    function startLoop() {
      clearSettledTimer();
      if (rafId === null && isVisible && !document.hidden && !isModalLocked) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    }

    pointerRef.current.wake = () => {
      lastActiveAt = performance.now();
      startLoop();
    };

    let io = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          isVisible = entries.some((entry) => entry.isIntersecting);
          if (isVisible) startLoop();
          else clearSettledTimer();
        },
        { rootMargin: '100px 0px' }
      );
      io.observe(container);
    }

    const bodyObserver = new MutationObserver(() => {
      isModalLocked = document.body.classList.contains('modal-open');
      if (isModalLocked) {
        clearSettledTimer();
      } else {
        startLoop();
      }
    });
    bodyObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    const handleVis = () => {
      if (document.hidden) {
        clearSettledTimer();
      } else {
        lastActiveAt = performance.now();
        startLoop();
      }
    };
    const handleContextLost = (e) => {
      e.preventDefault();
      clearSettledTimer();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      program = null;
      buffer = null;
      setWebglReady(false);
    };
    const handleContextRestored = () => {
      if (setupPipeline()) {
        syncSize();
        setWebglReady(true);
        lastActiveAt = performance.now();
        startLoop();
      }
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);
    document.addEventListener('visibilitychange', handleVis);
    startLoop();

    return () => {
      drawOnceRef.current = null;
      pointerRef.current.wake = null;
      clearSettledTimer();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      io?.disconnect();
      ro?.disconnect();
      bodyObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      document.removeEventListener('visibilitychange', handleVis);
      cleanupGl();
    };
  }, [shouldInit, prefersReduced]);

  // 行動觸控端滑動經過畫布時直接略過，杜絕滾動熱路徑觸發 getBoundingClientRect 同步重排與誤拉光束
  const handlePointerEnter = (e) => {
    if (e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    rectRef.current = {
      left: rect.left,
      top: rect.top,
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height),
    };
    pointerRef.current.wake?.();
  };

  const handlePointerMove = (e) => {
    if (e.pointerType === 'touch') return;
    const { left, top, width, height } = rectRef.current;
    pointerRef.current.targetX = Math.max(0, Math.min(1, (e.clientX - left) / width));
    pointerRef.current.targetY = Math.max(0, Math.min(1, 1 - (e.clientY - top) / height));
    pointerRef.current.wake?.();
  };

  const handlePointerLeave = (e) => {
    if (e.pointerType === 'touch') return;
    pointerRef.current.targetX = 0.42;
    pointerRef.current.targetY = 0.38;
    pointerRef.current.wake?.();
  };

  const toggleChannel = (key) => {
    setChannels((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div
      ref={containerRef}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative w-full min-h-[220px] h-full border border-white/10 bg-[#04060B] flex flex-col justify-between overflow-hidden"
    >
      {webglReady && shouldInit ? (
        <canvas
          ref={canvasRef}
          aria-label="GLSL 背景光場即時渲染畫布"
          className="absolute inset-0 w-full h-full block"
        />
      ) : (
        <div
          aria-label="光譜背景預覽"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_18%_82%,rgba(235,74,46,0.55),rgba(208,52,108,0.32)_42%,rgba(18,118,184,0.28)_68%,transparent_88%)]"
        />
      )}

      {/* 頂部操作提示 */}
      <div className="relative z-10 flex items-center justify-end px-3.5 py-2.5 pointer-events-none">
        <span className="text-xs text-zinc-400 tracking-wide hidden sm:inline">移動游標可牽引光束</span>
      </div>

      {/* 底部三色光譜通道開關（Crimson / Magenta / Cyan） */}
      <div className="relative z-10 flex flex-wrap items-center gap-1.5 px-3.5 py-2.5 bg-gradient-to-t from-black/75 via-black/35 to-transparent">
        {CHANNEL_DEFS.map((ch) => {
          const active = channels[ch.key];
          return (
            <button
              key={ch.key}
              type="button"
              onClick={() => toggleChannel(ch.key)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 mono text-[11px] sm:text-xs border transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-spectral-crimson ${
                active
                  ? 'border-white/25 bg-black/60 text-zinc-100'
                  : 'border-white/10 bg-black/30 text-zinc-500 line-through'
              }`}
            >
              <span className={`w-1.5 h-1.5 ${ch.dotClass} ${active ? 'opacity-100' : 'opacity-30'}`} />
              <span>{ch.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
});

export default LiveShaderPreview;
