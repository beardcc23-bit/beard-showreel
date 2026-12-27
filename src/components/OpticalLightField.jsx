import React, { useEffect, useRef, useState } from 'react';

const VERTEX_SHADER_SRC = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `
precision highp float;
varying vec2 v_uv;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_pointer;
uniform float u_velocity;
uniform vec4 u_scrollWeights;
uniform vec2 u_dir;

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

  // 直向手機螢幕收束補償權重（桌機 aspect >= 1.15 時為 0.0，完全維持桌機原比例；手機直屏維持 ~60% 純黑留白）
  float portrait = smoothstep(1.15, 0.55, aspect);

  // 光源全程鎖定於左側／左下緣（由 CPU 每幀計算一次傳入，消除百萬像素重複三角函數與 smoothstep 開銷）
  float s1 = u_scrollWeights.x;
  float s2 = u_scrollWeights.y;
  float s3 = u_scrollWeights.z;

  vec2 origin = vec2(
    -0.10 * aspect,
    mix(-0.08, 0.14, s1 * (1.0 - s3))
  );

  // 滑鼠僅做極微幅折射偏角，不拉走左側光源
  origin += (vec2(u_pointer.x, u_pointer.y) - vec2(0.3, 0.3)) * 0.045;

  // 光束角度全程維持左下往右上斜射（約 40° ~ 45°），極慢速微幅呼吸
  vec2 dir = u_dir;
  vec2 perp = vec2(-dir.y, dir.x);

  vec2 rel = p - origin;
  float along = dot(rel, dir);
  float across = dot(rel, perp) * mix(1.0, 1.22, portrait);

  // 大幅放慢色彩與光絲流動速度，營造沉穩悠長的電影慢快門流動感（flow 由 CPU 單向平滑積分傳入，杜絕上下滑動鬆手時相位倒退抽搐）
  float t = u_time * 0.14;
  float flow = u_velocity;

  // 慢速流體光束擺動
  float waveBend = sin(along * 1.6 - t * 0.75) * 0.075 + cos(along * 1.0 + t * 0.48) * 0.05;
  float warpedAcross = across + waveBend * smoothstep(0.0, 1.0, along);

  // 多頻率 45° 方向性拉絲
  float broadStream = fbm(vec2(along * 0.56 - flow * 0.75, warpedAcross * 4.6 + t * 0.15));
  float midStreak = fbm(vec2(along * 0.88 - flow * 1.15, warpedAcross * 10.2 - t * 0.20));
  float fineFilaments = noise(vec2(along * 1.35 - flow * 1.65, warpedAcross * 25.0 + broadStream * 1.8));

  float rawMask = broadStream * 0.50 + midStreak * 0.33 + fineFilaments * 0.17;
  // 控制明暗切割與覆蓋範圍：以純代數曲線取代昂貴的 pow(x, 1.36) 超越函數指令，減輕行動端 GPU 負擔
  float sm = smoothstep(mix(0.27, 0.30, portrait), 0.88, rawMask);
  float streakMask = sm * mix(1.0, sm, 0.36);

  // 放寬延伸距離至對角中段，手機直屏收斂右上與上半部延伸量以保留 60% 深黑
  float forwardFade = smoothstep(-0.22, 0.18, along) * exp(-max(along, 0.0) * mix(0.94, 1.18, portrait));
  float stageMetric = p.x + uv.y * mix(0.30, 0.40, portrait) * aspect;
  float leftStageMask = smoothstep(mix(1.18, 1.08, portrait) * aspect, mix(0.30, 0.22, portrait) * aspect, stageMetric);

  // 錯位緩慢流動的光譜通道（使用硬體安全乘法取代負底數未定義的 pow(x, 2.0)，消除 NaN 風險與超越函數開銷）
  float rDist = (warpedAcross - 0.14 - sin(t * 0.55 + along * 1.1) * 0.065) * 3.6;
  float mDist = (warpedAcross - 0.01 + cos(t * 0.44 + along * 1.2) * 0.055) * 4.1;
  float cDist = (warpedAcross + 0.15 - sin(t * 0.40 - along * 0.95) * 0.075) * 2.9;
  float rBand = exp(-(rDist * rDist));
  float mBand = exp(-(mDist * mDist));
  float cBand = exp(-(cDist * cDist));

  // 畫面下方專屬深藍副光帶（呼應參考圖底部濃郁的藍色拉絲，並在滾動至頁面最下方時進一步增強）
  float bDist = (warpedAcross + 0.24) * 2.5;
  float bottomBlueZone = smoothstep(mix(0.58, 0.48, portrait), 0.0, uv.y) * exp(-(bDist * bDist));
  float bottomBlueStreak = smoothstep(0.30, 0.86, midStreak * 0.65 + fineFilaments * 0.35) * bottomBlueZone * forwardFade;

  // 滾動至頁面最下方 (s3) 時大幅拉高藍色光譜比重、收斂暖紅（archiveCalm 由 CPU 併入 u_scrollWeights.w 傳入）
  float warmWeight = mix(1.15, 1.30, s1 * (1.0 - s2)) * mix(1.0, 0.58, s3);
  float coolWeight = mix(1.22, 1.48, s2) * mix(1.0, 1.45, s3);
  float archiveCalm = u_scrollWeights.w;

  vec3 colCrimson = vec3(0.95, 0.27, 0.16);
  vec3 colCoral   = vec3(1.00, 0.57, 0.42);
  vec3 colMagenta = vec3(0.84, 0.19, 0.46);
  vec3 colCobalt  = vec3(0.05, 0.34, 0.78);
  vec3 colCyan    = vec3(0.06, 0.52, 0.86);
  vec3 colIce     = vec3(0.42, 0.78, 1.00);

  vec3 blueMix = mix(colCobalt, mix(colCyan, colIce, fineFilaments), midStreak);

  vec3 spectral = vec3(0.0);
  spectral += mix(colCrimson, colCoral, fineFilaments) * rBand * streakMask * warmWeight * 1.42;
  spectral += colMagenta * mBand * streakMask * 1.12;
  spectral += blueMix * (cBand * streakMask * 1.58 + bottomBlueStreak * (1.15 + s3 * 0.75)) * coolWeight;

  spectral *= forwardFade * leftStageMask;

  // 左下角純白高曝光核（隨慢呼吸微幅起伏）
  float corePresence = mix(1.0, 0.48, s1) + s3 * 0.45;
  float corePulse = 0.90 + 0.10 * sin(t * 1.1);
  float coreDist = length(vec2(max(along, -0.12) * 1.25, warpedAcross * 2.15));
  float whiteBurn = exp(-coreDist * mix(3.6, 3.95, portrait)) * (0.48 + 0.65 * streakMask) * corePresence * corePulse * leftStageMask;

  // 極深純黑底色 (#030407)，確保高反差暗房光影感
  vec3 baseVoid = vec3(0.011, 0.015, 0.026);
  vec3 color = baseVoid + spectral * archiveCalm + vec3(0.98, 0.99, 1.0) * whiteBurn * 0.95 * archiveCalm;

  color = 1.0 - exp(-color * 1.22);

  // 12fps 輕量 35mm 電影底片銀鹽顆粒（雙頻類高斯分佈 + 中間調加權，零新增圖層與額外耗能）
  float grainFrame = floor(u_time * 12.0);
  vec2 grainShift = vec2(
    fract(grainFrame * 0.1373) * 197.3,
    fract(grainFrame * 0.2719) * 263.7
  );
  float gFine = hash(gl_FragCoord.xy + grainShift);
  float gOrganic = hash(gl_FragCoord.xy * 0.78 + grainShift.yx + vec2(17.3, 31.7));
  float filmGrain = (gFine + gOrganic) - 1.0;

  // 純黑暗房區壓低不發灰，中段流光區呈現細膩銀鹽質感並消色帶，極高光自然收斂
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  float grainMask = mix(0.28, 1.0, smoothstep(0.015, 0.18, luma))
                  * mix(1.0, 0.45, smoothstep(0.58, 0.96, luma));
  color += filmGrain * 0.034 * grainMask;

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

function glSmoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function createShader(gl, type, source) {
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

/**
 * OpticalLightField: 高對比深黑暗房 × 左側固定 45° 流體光譜色散引擎
 * - 75%+ 畫面維持純粹深淵黑，光束緊緻集中於左側往右上流動穿梭，呈現強烈明暗光影切割感
 */
export const OpticalLightField = React.memo(function OpticalLightField() {
  const glCanvasRef = useRef(null);
  const [webglActive, setWebglActive] = useState(false);

  useEffect(() => {
    const canvas = glCanvasRef.current;
    if (!canvas || typeof window === 'undefined') return undefined;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const detectMobile = () =>
      Boolean(window.matchMedia?.('(max-width: 767px), (pointer: coarse)').matches);
    let isMobile = detectMobile();

    let gl = null;
    try {
      const ctxAttrs = {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        // 關鍵：保留 WebGL 繪圖緩衝區，防止 iOS WebKit (iPhone Chrome/Safari) 手指按住上下拖移時在 120Hz VSync 合成間隙取到被清空的全黑畫布造成頻閃抽搐
        preserveDrawingBuffer: true,
        powerPreference: isMobile ? 'low-power' : 'high-performance',
      };
      gl =
        canvas.getContext('webgl', ctxAttrs) ||
        canvas.getContext('experimental-webgl', ctxAttrs);
    } catch {
      gl = null;
    }
    if (!gl) return undefined;

    let vs = null;
    let fs = null;
    let program = null;
    let buffer = null;
    let posLoc = -1;
    let uTime = null;
    let uRes = null;
    let uPointer = null;
    let uVelocity = null;
    let uScrollWeights = null;
    let uDir = null;

    const cleanupGlResources = () => {
      try {
        if (buffer) gl.deleteBuffer(buffer);
        if (program) gl.deleteProgram(program);
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
      } catch {
        // 忽略 Context Lost 期間的釋放錯誤
      }
      buffer = null;
      program = null;
      vs = null;
      fs = null;
    };

    const setupGlPipeline = () => {
      cleanupGlResources();
      vs = createShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      fs = createShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      if (!vs || !fs) return false;

      program = gl.createProgram();
      if (!program) return false;
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        cleanupGlResources();
        return false;
      }

      buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      // 單一 3 頂點全螢幕三角形（Full-Screen Triangle），消除傳統 6 頂點雙三角形對角線的 2x2 Quad Overdraw
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      );

      posLoc = gl.getAttribLocation(program, 'a_position');
      uTime = gl.getUniformLocation(program, 'u_time');
      uRes = gl.getUniformLocation(program, 'u_resolution');
      uPointer = gl.getUniformLocation(program, 'u_pointer');
      uVelocity = gl.getUniformLocation(program, 'u_velocity');
      uScrollWeights = gl.getUniformLocation(program, 'u_scrollWeights');
      uDir = gl.getUniformLocation(program, 'u_dir');

      // 單一 Shader Program 與頂點緩衝於初始化及 Context Restored 時單次綁定，省去每幀重複狀態呼叫
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      return true;
    };

    if (!setupGlPipeline()) return undefined;

    setWebglActive(true);

    let lastViewportW = 0;
    let lastViewportH = 0;
    const resize = (force = false) => {
      isMobile = detectMobile();
      const vw = window.innerWidth;
      const vh = canvas.clientHeight || window.innerHeight;
      // 行動端上下滑動觸發瀏覽器網址列收放時（寬度未變且高度差 < 180px），鎖定畫布不重配 WebGL Framebuffer，消除掉幀與光束拉伸跳動
      if (
        !force &&
        isMobile &&
        lastViewportW > 0 &&
        vw === lastViewportW &&
        Math.abs(vh - lastViewportH) < 180
      ) {
        return;
      }
      lastViewportW = vw;
      lastViewportH = vh;
      // 行動端微降背景畫布採樣（0.55x），大幅節省 GPU 填充率並讓底片銀鹽顆粒比例更自然
      const scale = isMobile ? 0.55 : 0.7;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * scale;
      const w = Math.max(1, Math.floor(vw * dpr));
      const h = Math.max(1, Math.floor(vh * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };
    resize(true);

    let targetScroll = 0;
    let currentScroll = 0;
    let lastScrollY = window.scrollY;
    let velocity = 0;
    let flowPhase = 0;
    let targetPtrX = 0.25;
    let targetPtrY = 0.25;
    let currentPtrX = 0.25;
    let currentPtrY = 0.25;
    let rawClientX = 0;
    let rawClientY = 0;
    let hasPendingPointer = false;
    let rafId = null;
    let settledTimerId = null;
    let prevSimTime = 0;
    let cachedWeightScroll = -1;
    let s1 = 0;
    let s2 = 0;
    let s3 = 0;
    let calmWeight = 1;
    const startTime = performance.now();
    let lastInputTime = startTime;
    let isModalLocked = document.body.classList.contains('modal-open');
    let cachedMaxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - (lastViewportH || window.innerHeight)
    );

    const updateMaxScroll = () => {
      cachedMaxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - (lastViewportH || window.innerHeight)
      );
    };

    const clearSettledTimer = () => {
      if (settledTimerId !== null) {
        clearTimeout(settledTimerId);
        settledTimerId = null;
      }
    };

    const wakeFromIdle = () => {
      lastInputTime = performance.now();
      clearSettledTimer();
      if (rafId === null && !document.hidden && !isModalLocked && !prefersReduced) {
        prevSimTime = 0;
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const handleScroll = () => {
      if (isModalLocked) return;
      const sy = window.scrollY;
      velocity = Math.max(-2.5, Math.min(2.5, (sy - lastScrollY) * 0.02));
      lastScrollY = sy;
      targetScroll = Math.max(0, Math.min(1, sy / cachedMaxScroll));
      wakeFromIdle();
    };

    // 1000Hz 高回報率滑鼠下僅記錄原始整數座標，延後至 36fps renderFrame 才執行單次正規化除法；彈窗鎖定期間直接略過
    const handlePointerMove = (e) => {
      if (isModalLocked) return;
      rawClientX = e.clientX;
      rawClientY = e.clientY;
      hasPendingPointer = true;
      wakeFromIdle();
    };

    targetScroll = Math.max(0, Math.min(1, window.scrollY / cachedMaxScroll));
    currentScroll = targetScroll;

    function renderFrame(now) {
      if (document.hidden || document.body.classList.contains('modal-open')) {
        rafId = null;
        prevSimTime = 0;
        return;
      }

      const idleMs = now - lastInputTime;
      const isConverged =
        !hasPendingPointer &&
        Math.abs(targetScroll - currentScroll) < 0.0005 &&
        Math.abs(targetPtrX - currentPtrX) < 0.001 &&
        Math.abs(targetPtrY - currentPtrY) < 0.001;

      // 無滾動／滑鼠／觸控互動滿 6 秒後自動暫停 WebGL 迴圈（閒置 GPU 功耗降至 0.0%，畫面由 preserveDrawingBuffer 完整保留），任一微動 0ms 喚醒
      if (isConverged && idleMs > 6000 && !prefersReduced) {
        rafId = null;
        prevSimTime = 0;
        return;
      }

      const isSettled = isConverged && idleMs > 1200;

      if (hasPendingPointer) {
        hasPendingPointer = false;
        targetPtrX = rawClientX / Math.max(1, window.innerWidth);
        targetPtrY = 1.0 - rawClientY / Math.max(1, window.innerHeight);
      }

      // 時間無關指數衰減：確保不同幀率下滾動光影跟隨速率一致，並以單向積分推進流體相位
      const dt = prevSimTime ? Math.min(0.1, Math.max(0.001, (now - prevSimTime) * 0.001)) : 1 / 60;
      prevSimTime = now;
      const scrollAlpha = 1 - Math.exp(-3.2 * dt);
      const ptrAlpha = 1 - Math.exp(-2.6 * dt);
      currentScroll += (targetScroll - currentScroll) * scrollAlpha;
      flowPhase += dt * (0.14 + Math.min(Math.abs(velocity) * 0.08, 0.1));
      velocity *= Math.exp(-4.5 * dt);
      currentPtrX += (targetPtrX - currentPtrX) * ptrAlpha;
      currentPtrY += (targetPtrY - currentPtrY) * ptrAlpha;

      if (!program || !buffer) return;

      const elapsed = prefersReduced ? 2.5 : (now - startTime) * 0.001;
      if (Math.abs(currentScroll - cachedWeightScroll) >= 0.00005) {
        cachedWeightScroll = currentScroll;
        s1 = glSmoothstep(0.05, 0.4, currentScroll);
        s2 = glSmoothstep(0.4, 0.75, currentScroll);
        s3 = glSmoothstep(0.78, 0.98, currentScroll);
        const calmDist = (currentScroll - 0.74) / 0.11;
        calmWeight = 1.0 - 0.26 * Math.exp(-(calmDist * calmDist));
      }
      const angle = 0.76 + (0.7 - 0.76) * s1 + Math.sin(elapsed * 0.07) * 0.025;

      gl.uniform1f(uTime, elapsed);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uPointer, currentPtrX, currentPtrY);
      gl.uniform1f(uVelocity, prefersReduced ? 0.35 : flowPhase);
      gl.uniform4f(uScrollWeights, s1, s2, s3, calmWeight);
      gl.uniform2f(uDir, Math.cos(angle), Math.sin(angle));

      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // 絕不在 rAF 內跳幀空轉 return：互動期間每幀跟隨原生 VSync 繪製；靜止滿 1.2s 後以 setTimeout 降頻至 ~12fps 排程下一次 rAF
      if (!prefersReduced) {
        if (isSettled) {
          rafId = null;
          settledTimerId = setTimeout(() => {
            settledTimerId = null;
            if (rafId === null && !document.hidden && !isModalLocked) {
              rafId = requestAnimationFrame(renderFrame);
            }
          }, 83);
        } else {
          rafId = requestAnimationFrame(renderFrame);
        }
      }
    };

    const startLoop = () => {
      clearSettledTimer();
      if (rafId === null && !document.hidden) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        clearSettledTimer();
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        lastInputTime = performance.now();
        startLoop();
      }
    };

    let resizeRaf = null;
    const handleResize = () => {
      if (resizeRaf !== null) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = null;
        resize();
        updateMaxScroll();
      });
    };

    const bodyObserver = new MutationObserver(() => {
      isModalLocked = document.body.classList.contains('modal-open');
      if (!isModalLocked) {
        startLoop();
      }
    });
    bodyObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    const docResizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateMaxScroll) : null;
    docResizeObserver?.observe(document.documentElement);

    // 監聽 WebGL Context 遺失與恢復
    const handleContextLost = (e) => {
      e.preventDefault();
      clearSettledTimer();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      prevSimTime = 0;
      program = null;
      buffer = null;
      setWebglActive(false);
    };

    const handleContextRestored = () => {
      cachedWeightScroll = -1;
      if (setupGlPipeline()) {
        resize(true);
        setWebglActive(true);
        startLoop();
      }
    };

    const pointerListening = !isMobile;
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);
    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('touchstart', wakeFromIdle, { passive: true });
    if (pointerListening) {
      window.addEventListener('mousemove', handlePointerMove, { passive: true });
    }
    document.addEventListener('visibilitychange', handleVisibility);

    startLoop();

    return () => {
      clearSettledTimer();
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (resizeRaf !== null) cancelAnimationFrame(resizeRaf);
      bodyObserver.disconnect();
      docResizeObserver?.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('touchstart', wakeFromIdle);
      if (pointerListening) {
        window.removeEventListener('mousemove', handlePointerMove);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      cleanupGlResources();
    };
  }, []);

  const streakSrc = `${import.meta.env.BASE_URL}optical-streak.webp?v=2`;

  return (
    <div
      aria-hidden="true"
      className="optical-field pointer-events-none fixed top-0 left-0 right-0 h-[100lvh] z-0 overflow-hidden bg-[#030407] [transform:translateZ(0)]"
    >
      {/* 主引擎：高黑佔比即時 WebGL 流體色散畫布 */}
      <canvas
        ref={glCanvasRef}
        className={`absolute inset-0 w-full h-full block [transform:translateZ(0)] transition-opacity duration-700 ${
          webglActive ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* 無 WebGL 時的降級備援層 */}
      {!webglActive && (
        <>
          <div className="optical-blob optical-blob-warm" />
          <div className="optical-blob optical-blob-cool" />
          <div
            className="optical-reference-layer"
            style={{ backgroundImage: `url(${streakSrc})` }}
          />
        </>
      )}
    </div>
  );
});

export default OpticalLightField;
