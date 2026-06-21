import React, { useEffect, useRef, useState } from 'react';

export default function CursorGlow() {
  const glowRef = useRef(null);
  const dotRef = useRef(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isMobile, setIsMobile] = useState(true);

  // 記錄真實的滑鼠位置
  const mouseCoords = useRef({ x: 0, y: 0 });
  // 記錄帶有物理延遲（Lerp）的游標位置
  const glowCoords = useRef({ x: 0, y: 0 });
  const dotCoords = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const checkMobile = () => {
      const isMobileDevice = window.innerWidth < 768;
      setIsMobile(isMobileDevice);
      if (!isMobileDevice) {
        document.body.classList.add('custom-cursor');
      } else {
        document.body.classList.remove('custom-cursor');
      }
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);

    let animationFrameId = null;

    // 線性插值公式 (Lerp)，用來模擬物理慣性與鏡頭折射滯後感
    const lerp = (start, end, amt) => (1 - amt) * start + amt * end;

    const updateCursorPosition = () => {
      const { x: targetX, y: targetY } = mouseCoords.current;

      // 核心點 (dot)：跟隨速度較快，幾乎即時
      dotCoords.current.x = lerp(dotCoords.current.x, targetX, 0.25);
      dotCoords.current.y = lerp(dotCoords.current.y, targetY, 0.25);

      // 外層折射光斑 (glow)：跟隨速度較慢，產生漂浮與鏡頭拉鏡時的光學長尾延遲 (Lagging)
      glowCoords.current.x = lerp(glowCoords.current.x, targetX, 0.07);
      glowCoords.current.y = lerp(glowCoords.current.y, targetY, 0.07);

      if (glowRef.current && dotRef.current) {
        glowRef.current.style.transform = `translate3d(${glowCoords.current.x}px, ${glowCoords.current.y}px, 0) translate(-50%, -50%)`;
        dotRef.current.style.transform = `translate3d(${dotCoords.current.x}px, ${dotCoords.current.y}px, 0) translate(-50%, -50%)`;
      }
      animationFrameId = requestAnimationFrame(updateCursorPosition);
    };

    const handleMouseMove = (e) => {
      mouseCoords.current.x = e.clientX;
      mouseCoords.current.y = e.clientY;
    };

    animationFrameId = requestAnimationFrame(updateCursorPosition);

    const handleMouseOver = (e) => {
      const target = e.target;
      if (!target) return;
      if (
        target.closest('a') ||
        target.closest('button') ||
        target.closest('.tech-card') ||
        target.closest('.glow-title') ||
        target.closest('[role="button"]') ||
        target.closest('.group')
      ) {
        setIsHovered(true);
      }
    };

    const handleMouseOut = (e) => {
      const target = e.target;
      if (!target) return;
      if (
        target.closest('a') ||
        target.closest('button') ||
        target.closest('.tech-card') ||
        target.closest('.glow-title') ||
        target.closest('[role="button"]') ||
        target.closest('.group')
      ) {
        setIsHovered(false);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseover', handleMouseOver);
    window.addEventListener('mouseout', handleMouseOut);

    return () => {
      window.removeEventListener('resize', checkMobile);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseover', handleMouseOver);
      window.removeEventListener('mouseout', handleMouseOut);
      cancelAnimationFrame(animationFrameId);
      document.body.classList.remove('custom-cursor');
    };
  }, []);

  if (isMobile) return null;

  return (
    <>
      {/* 模擬鏡頭折射光圈 (Lens Flare Glow) */}
      <div
        ref={glowRef}
        className="fixed top-0 left-0 rounded-full pointer-events-none z-[100] transition-all duration-500 ease-out will-change-transform"
        style={{
          width: isHovered ? '900px' : '650px',
          height: isHovered ? '900px' : '650px',
          // 模擬透鏡色散折射感：使用非對稱的漸層偏心，搭配極微弱的冷暖彩虹邊緣
          background: isHovered
            ? 'radial-gradient(circle at 45% 45%, rgba(62, 161, 220, 0.16) 0%, rgba(196, 132, 165, 0.08) 45%, rgba(62, 161, 220, 0.02) 60%, transparent 70%)'
            : 'radial-gradient(circle at 45% 45%, rgba(62, 161, 220, 0.1) 0%, rgba(196, 132, 165, 0.04) 40%, rgba(62, 161, 220, 0.01) 55%, transparent 70%)',
        }}
      />
      {/* 游標核心中心點 */}
      <div
        ref={dotRef}
        id="cursor-dot"
        className="fixed top-0 left-0 pointer-events-none z-[101] will-change-transform rounded-none" // 直角化
        style={{
          width: '5px',
          height: '5px',
          backgroundColor: '#ef4444', // 改為紅色核心，呼應 Play 的紅色三角，建立強烈的視覺關聯
          transform: `translate3d(0,0,0) translate(-50%, -50%) scale(${isHovered ? 2.2 : 1})`,
          transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      />
    </>
  );
}
