import React, { useRef } from 'react';
import { m, useScroll, useTransform, useInView, useReducedMotion } from 'framer-motion';
import { useMediaQuery } from '../../hooks/useMediaQuery';

function DesktopScrubParagraph({ className, children }) {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 0.92', 'start 0.55'],
  });

  // 僅做純透明度光束顯影與極輕微位移，不動態切換 will-change 以杜絕 WebKit 滾動途中反覆建毀中文字體合成層
  const opacity = useTransform(scrollYProgress, [0, 1], [0.38, 1]);
  const y = useTransform(scrollYProgress, [0, 1], [4, 0]);

  return (
    <p ref={containerRef} className={className}>
      <m.span style={{ opacity, y }} className="block text-white">
        {children}
      </m.span>
    </p>
  );
}

function TouchRevealParagraph({ className, children }) {
  const containerRef = useRef(null);
  const inView = useInView(containerRef, { once: true, margin: '0px 0px -8% 0px' });

  return (
    <p ref={containerRef} className={className}>
      <span
        className={`block text-white transition-opacity duration-500 ease-out ${
          inView ? 'opacity-100' : 'opacity-45'
        }`}
      >
        {children}
      </span>
    </p>
  );
}

/**
 * ScrubText: 滾動光束顯影段落組件
 * - 純觸控行動端：採用零主執行緒滾動監聽、零逆向 Y 位移的單次原生合成器顯影，徹底消除手機上下滑動時與 GPU 原生捲動搶座標及網址列伸縮造成的文字抖動跳格
 * - 桌機端：於同一元件內持有 target ref 並保留平滑滾動耦合顯影，零 hydration 警告
 */
const ScrubText = React.memo(function ScrubText({ text, className = '', children }) {
  const prefersReduced = useReducedMotion();
  const isTouchDevice = useMediaQuery('(hover: none) and (pointer: coarse)');
  const content = children || text;
  const mergedClass = className ? `relative ${className}` : 'relative';

  if (prefersReduced) {
    return (
      <p className={mergedClass}>
        <span className="block text-white">{content}</span>
      </p>
    );
  }

  if (isTouchDevice) {
    return <TouchRevealParagraph className={mergedClass}>{content}</TouchRevealParagraph>;
  }

  return <DesktopScrubParagraph className={mergedClass}>{content}</DesktopScrubParagraph>;
});

export default ScrubText;
