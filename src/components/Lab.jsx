import React, { useRef, useState, useEffect, useCallback } from 'react';
import { m, useInView, useReducedMotion } from 'framer-motion';
import RefractionCard from './RefractionCard';
import RevealHeading from './common/RevealHeading';
import AnimatedCounter from './common/AnimatedCounter';
import LiveShaderPreview from './common/LiveShaderPreview';
import { useOffscreenPause } from '../hooks/useOffscreenPause';
import { categories } from '../data/portfolio';
import {
  siteBuildStats,
  monthlyCommits,
  shaderExcerpt,
  lab3dShowcases,
} from '../data/labStats';

const TOTAL_WORKS = categories.reduce((sum, cat) => sum + cat.items.length, 0);
const TOTAL_CHANGES = monthlyCommits.reduce((sum, d) => sum + d.count, 0);
const MAX_MONTHLY = Math.max(...monthlyCommits.map((d) => d.count));
const MAX_CATEGORY = Math.max(...categories.map((c) => c.items.length));

const BUILD_STATS = [
  { key: 'changes', value: TOTAL_CHANGES, isNumber: true, unit: '次', label: '程式修改次數' },
  { key: 'started', value: siteBuildStats.startedAt, isNumber: false, unit: '', label: '開始製作' },
  { key: 'tests', value: siteBuildStats.testCount, isNumber: true, unit: '項', label: '自動化測試' },
  { key: 'works', value: TOTAL_WORKS, isNumber: true, unit: '支', label: '收錄作品' },
];

const BAR_EASE = [0.22, 1, 0.36, 1];
const SHADER_LINES = shaderExcerpt.split('\n');

const StatTile = React.memo(function StatTile({ value, isNumber, unit, label, trigger }) {
  return (
    <div className="p-5 sm:p-6 flex flex-col gap-2">
      <div className="flex items-baseline gap-1">
        <span className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] leading-none text-title-white tabular-nums">
          {isNumber ? <AnimatedCounter value={value} trigger={trigger} duration={1.15} /> : value}
        </span>
        {unit && <span className="text-xs text-zinc-400">{unit}</span>}
      </div>
      <span className="text-xs text-zinc-400 font-medium tracking-[0.14em]">{label}</span>
    </div>
  );
});

// 每月程式修改次數長條圖（滑入視窗 38% 時由 0 依序展開，暖橘 -> 朱紅橘 -> 洋紅漸層）
const MonthlyCommitChart = React.memo(function MonthlyCommitChart({ prefersReduced }) {
  const chartRef = useRef(null);
  const inView = useInView(chartRef, { once: true, amount: 0.38 });

  return (
    <figure ref={chartRef} className="flex flex-col gap-4">
      <figcaption className="text-xs sm:text-sm text-zinc-300 font-medium tracking-wide">
        每月程式修改次數（2026）
      </figcaption>
      <div
        role="img"
        aria-label={`2026 年每月程式修改次數：${monthlyCommits
          .map((d) => `${Number(d.month)} 月 ${d.count} 次`)
          .join('、')}`}
        className="h-44 flex items-end gap-2 sm:gap-3 border-b border-white/15 pb-0"
      >
        {monthlyCommits.map((d, idx) => (
          <div key={d.month} className="flex-1 h-full flex flex-col justify-end items-center gap-1.5">
            <span className="mono text-[10px] sm:text-xs text-zinc-300 tabular-nums">
              <AnimatedCounter value={d.count} trigger={inView} duration={0.95 + idx * 0.06} />
            </span>
            <m.div
              initial={prefersReduced ? { scaleY: 1 } : { scaleY: 0 }}
              animate={prefersReduced || inView ? { scaleY: 1 } : { scaleY: 0 }}
              transition={{
                duration: 0.88,
                delay: prefersReduced ? 0 : idx * 0.075,
                ease: BAR_EASE,
              }}
              style={{ height: `${Math.max(4, (d.count / MAX_MONTHLY) * 100)}%`, originY: 1 }}
              className="relative w-full bg-gradient-to-b from-[#FF8A4C]/95 via-[#EB4A2E]/90 to-[#B8255F]/85 shadow-[0_0_18px_rgba(235,74,46,0.16)]"
            >
              <span aria-hidden="true" className="block w-full h-[1.5px] bg-[#FFC29E]/90" />
            </m.div>
          </div>
        ))}
      </div>
      <div className="flex gap-2 sm:gap-3">
        {monthlyCommits.map((d) => (
          <span key={d.month} className="flex-1 text-center mono text-[10px] sm:text-xs text-zinc-500">
            {Number(d.month)}月
          </span>
        ))}
      </div>
    </figure>
  );
});

// 作品分類分布橫條圖（滑入時同步從 0 向右依序展開，暖橘 -> 洋紅一致色系）
const CategoryDistributionChart = React.memo(function CategoryDistributionChart({ prefersReduced }) {
  const chartRef = useRef(null);
  const inView = useInView(chartRef, { once: true, amount: 0.38 });

  return (
    <figure ref={chartRef} className="flex flex-col gap-4">
      <figcaption className="text-xs sm:text-sm text-zinc-300 font-medium tracking-wide">
        收錄作品分類分布
      </figcaption>
      <ul className="flex flex-col gap-2.5">
        {categories.map((cat, idx) => (
          <li key={cat.id} className="grid grid-cols-[5.5rem_1fr_2rem] items-center gap-3">
            <span className="text-xs text-zinc-300 truncate">{cat.name}</span>
            <div className="h-2.5 bg-white/[0.06] overflow-hidden">
              <m.div
                initial={prefersReduced ? { scaleX: 1 } : { scaleX: 0 }}
                animate={prefersReduced || inView ? { scaleX: 1 } : { scaleX: 0 }}
                transition={{
                  duration: 0.85,
                  delay: prefersReduced ? 0 : idx * 0.065,
                  ease: BAR_EASE,
                }}
                style={{ width: `${(cat.items.length / MAX_CATEGORY) * 100}%`, originX: 0 }}
                className="h-full bg-gradient-to-r from-[#FF8A4C]/90 via-spectral-crimson/90 to-[#D0346C]/85"
              />
            </div>
            <span className="mono text-xs text-zinc-400 tabular-nums text-right">
              <AnimatedCounter value={cat.items.length} trigger={inView} duration={0.9 + idx * 0.05} />
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
});

// 左側 GLSL 程式碼 × 右側即時 WebGL 光場渲染對照
const ShaderCodeAndRenderSplit = React.memo(function ShaderCodeAndRenderSplit() {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs sm:text-sm text-zinc-300 font-medium tracking-wide">
        你現在看到的背景光，是這段程式即時算出來的
      </p>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 flex flex-col">
          <pre className="flex-1 overflow-x-auto bg-black/55 border border-white/10 p-4 sm:p-5 text-[11px] sm:text-xs leading-[1.78] mono">
            <code>
              {SHADER_LINES.map((line, idx) => (
                <span key={idx} className="flex">
                  <span className="select-none w-7 shrink-0 text-zinc-600 tabular-nums">{idx + 1}</span>
                  <span className={line.trim().startsWith('//') ? 'text-zinc-500' : 'text-zinc-200'}>
                    {line || ' '}
                  </span>
                </span>
              ))}
            </code>
          </pre>
        </div>
        <div className="lg:col-span-5 min-h-[228px]">
          <LiveShaderPreview />
        </div>
      </div>
    </div>
  );
});

function safePlay(videoEl) {
  if (!videoEl) return;
  const p = videoEl.play?.();
  if (p && typeof p.catch === 'function') p.catch(() => {});
}

// Blender 3D 模型環境連續播放 ↔ 游標滑上預覽／點擊鎖定成品影片（單軌解碼省電 ＋ 近視口懶掛載零首屏搶頻寬）
const ShowcaseVideoCard = React.memo(function ShowcaseVideoCard({ item, prefersReduced }) {
  const cardRef = useRef(null);
  const viewportVideoRef = useRef(null);
  const finalVideoRef = useRef(null);
  const [hasLoadedSrc, setHasLoadedSrc] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );
  const [shouldLoadFinalSrc, setShouldLoadFinalSrc] = useState(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches)
  );
  const [showFinal, setShowFinal] = useState(false);
  const [pinned, setPinned] = useState(false);
  const isVisibleRef = useRef(false);
  const showFinalRef = useRef(false);

  const baseUrl = import.meta.env?.BASE_URL || '/';
  const viewportSrc = `${baseUrl}${item.viewportVideo}`;
  const viewportPosterSrc = item.viewportPoster ? `${baseUrl}${item.viewportPoster}` : undefined;
  const finalSrc = `${baseUrl}${item.finalVideo}`;
  const finalPosterSrc = item.finalPoster ? `${baseUrl}${item.finalPoster}` : undefined;

  const syncPlayback = useCallback(
    (nextShowFinal, visible = isVisibleRef.current) => {
      showFinalRef.current = nextShowFinal;
      if (!visible || prefersReduced) {
        viewportVideoRef.current?.pause?.();
        finalVideoRef.current?.pause?.();
        return;
      }
      // 同一張卡同一時間僅開啟 1 條視訊解碼管線，省下 50% GPU 硬體解碼與耗電
      if (nextShowFinal) {
        viewportVideoRef.current?.pause?.();
        safePlay(finalVideoRef.current);
      } else {
        finalVideoRef.current?.pause?.();
        safePlay(viewportVideoRef.current);
      }
    },
    [prefersReduced]
  );

  // 雙階段 IntersectionObserver：距視窗 420px 時才掛載影片 src（不搶首屏 Hero 頻寬），進入 120px 時啟動單軌播放
  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;

    const preloadIo = !hasLoadedSrc
      ? new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              setHasLoadedSrc(true);
              preloadIo.disconnect();
            }
          },
          { rootMargin: '420px 0px' }
        )
      : null;
    preloadIo?.observe(el);

    const playIo = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        isVisibleRef.current = visible;
        syncPlayback(showFinalRef.current, visible);
      },
      { rootMargin: '120px 0px' }
    );
    playIo.observe(el);

    return () => {
      preloadIo?.disconnect();
      playIo.disconnect();
    };
  }, [hasLoadedSrc, syncPlayback]);

  // src 懶掛載完成（含手機版首次點擊掛載成品影片 src）且卡片已在可見範圍時，自動啟動當前軌道播放
  useEffect(() => {
    if (hasLoadedSrc && isVisibleRef.current) {
      syncPlayback(showFinalRef.current, true);
    }
  }, [hasLoadedSrc, shouldLoadFinalSrc, syncPlayback]);

  const activateFinal = () => {
    setShouldLoadFinalSrc(true);
    if (finalVideoRef.current && !showFinalRef.current) {
      try {
        finalVideoRef.current.currentTime = 0;
      } catch {
        // metadata 尚未就緒時忽略
      }
    }
    setShowFinal(true);
    requestAnimationFrame(() => {
      syncPlayback(true);
    });
  };

  const deactivateFinal = () => {
    setShowFinal(false);
    syncPlayback(false);
  };

  const handlePointerEnter = (e) => {
    if (e.pointerType === 'mouse' && !pinned) {
      activateFinal();
    }
  };

  const handlePointerLeave = (e) => {
    if (e.pointerType === 'mouse' && !pinned) {
      deactivateFinal();
    }
  };

  const handleClick = () => {
    const nextPinned = !pinned;
    setPinned(nextPinned);
    if (nextPinned) {
      activateFinal();
    } else {
      deactivateFinal();
    }
  };

  return (
    <button
      ref={cardRef}
      type="button"
      aria-pressed={showFinal}
      aria-label={`3D 與成品對照 ${item.id}：目前顯示${showFinal ? '成品畫面' : 'Blender 3D 模型環境'}`}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onClick={handleClick}
      className={`group relative w-full text-left flex flex-col border bg-[#05070C] transition-colors duration-300 cursor-pointer touch-manipulation focus:outline-none focus-visible:ring-1 focus-visible:ring-spectral-crimson ${
        pinned ? 'border-spectral-crimson/60' : 'border-white/[0.14] hover:border-white/[0.32]'
      }`}
    >
      {/* 16:9 純淨無遮擋雙層影片銀幕 */}
      <div className="relative w-full aspect-video overflow-hidden bg-[#04060A] pointer-events-none">
        <video
          ref={viewportVideoRef}
          src={hasLoadedSrc ? viewportSrc : undefined}
          poster={viewportPosterSrc}
          muted
          loop
          playsInline
          preload="metadata"
          className="w-full h-full object-cover"
        />
        <video
          ref={finalVideoRef}
          src={hasLoadedSrc && shouldLoadFinalSrc ? finalSrc : undefined}
          poster={finalPosterSrc}
          muted
          loop
          playsInline
          preload="metadata"
          onLoadedData={() => {
            if (showFinalRef.current && isVisibleRef.current && !prefersReduced) {
              safePlay(finalVideoRef.current);
            }
          }}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ease-out ${
            showFinal ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <div
          aria-hidden="true"
          className={`absolute bottom-0 left-0 right-0 h-[1.5px] z-20 transition-transform duration-300 origin-left spectral-bar-h ${
            showFinal ? 'scale-x-100' : 'scale-x-0'
          }`}
        />
      </div>

      {/* 下方暗房狀態欄（零遮擋影片內的 Logo 與文字） */}
      <div className="w-full border-t border-white/[0.12] px-3.5 py-2.5 flex items-center justify-between bg-[#0B0F18]/90 pointer-events-none">
        <span className="inline-flex items-center gap-2 mono text-[11px] sm:text-xs tracking-wider">
          <span
            className={`w-1.5 h-1.5 rounded-full transition-colors duration-200 ${
              showFinal
                ? 'bg-spectral-crimson shadow-[0_0_8px_rgba(235,74,46,0.9)]'
                : 'bg-zinc-500'
            }`}
          />
          <span className={showFinal ? 'text-white font-medium' : 'text-zinc-300'}>
            {showFinal ? '成品畫面' : 'BLENDER 3D · 模型環境'}
          </span>
        </span>
        <span className="mono text-[11px] sm:text-xs text-zinc-500 tabular-nums">{item.id}</span>
      </div>
    </button>
  );
});

/**
 * 實驗室 Lab：開發數據與光場著色器 × Blender 3D 與成品互動展示
 */
export default function Lab() {
  const sectionRef = useRef(null);
  const statsGridRef = useRef(null);
  const statsInView = useInView(statsGridRef, { once: true, amount: 0.4 });
  const prefersReduced = useReducedMotion();
  useOffscreenPause(sectionRef);

  return (
    <section
      ref={sectionRef}
      id="lab"
      className="w-full relative py-28 md:py-40 px-5 md:px-12 section-hairline"
    >
      <div className="max-w-7xl mx-auto">
        <div className="mb-12 md:mb-16">
          <RevealHeading className="font-display text-[clamp(1.8rem,6.8vw,5.8rem)] whitespace-nowrap font-extrabold uppercase leading-[0.92] tracking-[-0.035em] text-title-white">
            THE LAB
          </RevealHeading>
        </div>

        <div className="flex flex-col gap-5 md:gap-6">
          {/* 這個網站 */}
          <RefractionCard className="p-6 sm:p-10 !bg-[#060911]/[0.92]">
            <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
              <div className="absolute top-0 left-0 right-0 h-[2px] spectral-flow-line" />
            </div>
            <div className="relative z-10 flex flex-col gap-10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
                <div className="lg:col-span-5">
                  <h3 className="text-xl sm:text-2xl font-semibold text-title-white tracking-tight mb-2.5">
                    這個網站
                  </h3>
                  <p className="text-sm sm:text-[15px] text-zinc-100 font-normal">
                    React + WebGL，和 AI agent 一起寫
                  </p>
                </div>
                <div className="lg:col-span-7">
                  <p className="text-sm sm:text-[15px] text-zinc-300 font-light leading-[1.85]">
                    設計、動態到上線測試都自己來，想知道 AI 能把一個不寫程式的人帶到哪裡。
                  </p>
                </div>
              </div>

              {/* 開發數據 */}
              <div
                ref={statsGridRef}
                className="grid grid-cols-2 lg:grid-cols-4 border border-white/10 divide-x divide-y lg:divide-y-0 divide-white/10"
              >
                {BUILD_STATS.map((s) => (
                  <StatTile
                    key={s.key}
                    value={s.value}
                    isNumber={s.isNumber}
                    unit={s.unit}
                    label={s.label}
                    trigger={statsInView}
                  />
                ))}
              </div>

              {/* 圖表 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14">
                <MonthlyCommitChart prefersReduced={prefersReduced} />
                <CategoryDistributionChart prefersReduced={prefersReduced} />
              </div>

              {/* 左側程式碼 × 右側即時渲染 */}
              <ShaderCodeAndRenderSplit />
            </div>
          </RefractionCard>

          {/* AI 與 3D 製作：Blender 3D 模型環境連續播放 ↔ 滑上切換成品影片 */}
          <RefractionCard className="p-6 sm:p-10 !bg-[#060911]/[0.92]">
            <div className="relative z-10 flex flex-col gap-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
                <div className="lg:col-span-5">
                  <h3 className="text-xl sm:text-2xl font-semibold text-title-white tracking-tight mb-2.5">
                    AI 與 3D 製作
                  </h3>
                  <p className="text-sm sm:text-[15px] text-zinc-100 font-normal">
                    Blender、AI 影像生成
                  </p>
                </div>
                <div className="lg:col-span-7">
                  <p className="text-sm sm:text-[15px] text-zinc-300 font-light leading-[1.85]">
                    先用 AI 拆解概念與參考圖，進 Blender 建模、打光，再結合 AI 算圖生成質感，最後回到合成對齊實拍。這樣做的好處是角度、結構和光線都抓在手裡，物件做得準，遇到修改也能很快重出，不用反覆抽卡碰運氣。
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <p
                  data-testid="lab-3d-touch-hint"
                  className="flex [@media(min-width:768px)_and_(hover:hover)]:hidden items-center gap-2 text-xs sm:text-sm text-zinc-300 font-medium tracking-wide"
                >
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-spectral-crimson shadow-[0_0_8px_rgba(235,74,46,0.85)] shrink-0"
                  />
                  <span>點擊畫面可切換 3D 環境與成品</span>
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
                  {lab3dShowcases.map((item) => (
                    <ShowcaseVideoCard key={item.id} item={item} prefersReduced={prefersReduced} />
                  ))}
                </div>
              </div>
            </div>
          </RefractionCard>
        </div>
      </div>
    </section>
  );
}
