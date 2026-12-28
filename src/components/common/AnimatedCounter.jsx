import React, { useEffect, useRef } from 'react';
import { useMediaQuery } from '../../hooks/useMediaQuery';

/**
 * 公用元件: 緩動數字累積動畫計數器
 * 採用 DOM textContent 直寫（僅在整數值改變時更新），消除滾動進場時數百次 React setState 與重渲染
 */
const AnimatedCounter = React.memo(function AnimatedCounter({ value, trigger, duration = 0.65 }) {
  const spanRef = useRef(null);
  const prefersReduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const targetValue = typeof value === 'number' && !isNaN(value) ? value : 0;

  useEffect(() => {
    if (prefersReduced) {
      if (spanRef.current) spanRef.current.textContent = String(targetValue);
      return undefined;
    }
    if (!trigger) {
      if (spanRef.current) spanRef.current.textContent = '0';
      return undefined;
    }

    let startTime = null;
    let animationFrameId = null;
    let lastRendered = -1;

    const step = (timestamp) => {
      if (document.hidden) {
        if (spanRef.current) spanRef.current.textContent = String(targetValue);
        return;
      }
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / (duration * 1000), 1);
      const inv = 1 - progress;
      const easeProgress = 1 - inv * inv * inv * inv; // easeOutQuart：0.3s 內即快速逼近終值，防快速捲動看錯數字
      const nextValue = progress < 1 ? Math.floor(easeProgress * targetValue) : targetValue;

      if (nextValue !== lastRendered && spanRef.current) {
        spanRef.current.textContent = String(nextValue);
        lastRendered = nextValue;
      }

      if (progress < 1) {
        animationFrameId = window.requestAnimationFrame(step);
      }
    };

    animationFrameId = window.requestAnimationFrame(step);

    return () => {
      if (animationFrameId) {
        window.cancelAnimationFrame(animationFrameId);
      }
    };
  }, [trigger, targetValue, duration, prefersReduced]);

  return (
    <span aria-label={String(targetValue)}>
      <span ref={spanRef} aria-hidden="true">0</span>
    </span>
  );
});

export default AnimatedCounter;
