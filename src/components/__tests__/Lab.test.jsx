import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Lab from '../Lab';
import { monthlyCommits, lab3dShowcases } from '../../data/labStats';
import { categories } from '../../data/portfolio';

describe('Lab 實驗室區塊互動、數據與實體素材守門測試', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  });

  it('應渲染 THE LAB 標題，並由資料單一來源自動加總 825 次程式修改次數與全站作品數', () => {
    render(<Lab />);

    expect(screen.getByRole('heading', { level: 2, name: /THE LAB/i })).toBeInTheDocument();
    expect(screen.getByText('這個網站')).toBeInTheDocument();
    expect(screen.getByText('AI 與 3D 製作')).toBeInTheDocument();

    const expectedChanges = monthlyCommits.reduce((sum, d) => sum + d.count, 0);
    const expectedWorks = categories.reduce((sum, c) => sum + c.items.length, 0);
    expect(expectedChanges).toBe(825);
    expect(screen.getByText('程式修改次數')).toBeInTheDocument();
    expect(screen.getByLabelText(String(expectedChanges))).toBeInTheDocument();
    expect(screen.getByLabelText(String(expectedWorks))).toBeInTheDocument();
  });

  it('應渲染每月程式修改長條圖、分類分布圖與左側 GLSL 程式碼及右側光譜通道開關', () => {
    render(<Lab />);

    expect(screen.getByText('每月程式修改次數（2026）')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /2026 年每月程式修改次數：6 月 243 次/i })
    ).toBeInTheDocument();
    expect(screen.getByText('收錄作品分類分布')).toBeInTheDocument();

    const crimsonToggle = screen.getByRole('button', { name: 'Crimson' });
    expect(crimsonToggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(crimsonToggle);
    expect(crimsonToggle).toHaveAttribute('aria-pressed', 'false');

    // 行動觸控滑動經過畫布時應直接略過，不觸發 getBoundingClientRect 強制同步重排
    const shaderBox = crimsonToggle.closest('div')?.parentElement;
    const rectSpy = vi.spyOn(shaderBox, 'getBoundingClientRect');
    fireEvent.pointerEnter(shaderBox, { pointerType: 'touch', clientX: 40, clientY: 50 });
    fireEvent.pointerMove(shaderBox, { pointerType: 'touch', clientX: 60, clientY: 80 });
    expect(rectSpy).not.toHaveBeenCalled();
  });

  it('3D 影片卡應於電腦網頁版顯示游標切換說明、手機版隱藏說明並支援滑入螢幕中央自動橫向光刀擦除與點擊往返', () => {
    vi.useFakeTimers();
    const originalIo = window.IntersectionObserver;
    const originalMatchMedia = window.matchMedia;
    const observers = [];

    class TrackingIo {
      constructor(callback, options = {}) {
        this.callback = callback;
        this.options = options;
        this.elements = new Set();
        observers.push(this);
      }
      observe(el) {
        this.elements.add(el);
      }
      unobserve(el) {
        this.elements.delete(el);
      }
      disconnect() {
        this.elements.clear();
      }
    }

    window.IntersectionObserver = TrackingIo;
    global.IntersectionObserver = TrackingIo;

    try {
      // A. 手機／觸控視口（isDesktopHover = false）：驗證滑入中央聚光區自動擦除 ＋ 點擊手動往返
      window.matchMedia = vi.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));

      const { unmount } = render(<Lab />);

      expect(screen.queryByTestId('lab-3d-touch-hint')).toBeNull();
      const desktopHint = screen.getByTestId('lab-3d-desktop-hint');
      expect(desktopHint).toHaveTextContent('游標移至畫面可切換 3D 環境與成品');
      expect(desktopHint.className).toContain('hidden');
      expect(desktopHint.className).toContain('[@media(min-width:768px)_and_(hover:hover)]:flex');

      const mobileCard01 = screen.getByRole('button', { name: /3D 與成品對照 01/i });
      // 驗證說明文字位於三張 3D 影片網格下方
      expect(
        Boolean(mobileCard01.compareDocumentPosition(desktopHint) & Node.DOCUMENT_POSITION_FOLLOWING)
      ).toBe(true);
      const mobileWipeLayer = mobileCard01.querySelector('[data-testid="final-wipe-layer"]');
      const mobileBlade = mobileCard01.querySelector('[data-testid="optical-wipe-blade"]');
      expect(mobileWipeLayer.style.clipPath).toBe('inset(0% 100% 0% 0%)');
      expect(mobileBlade).not.toBeNull();

      const focalIo01 = observers.find(
        (io) =>
          io.options?.rootMargin === '-28% 0px -30% 0px' && io.elements.has(mobileCard01)
      );
      expect(focalIo01).toBeDefined();

      // 1. 滑入螢幕中央黃金帶：120ms 後自動由左向右橫向光刀擦除為「成品畫面」
      act(() => {
        focalIo01.callback([{ target: mobileCard01, isIntersecting: true, intersectionRatio: 0.6 }]);
      });
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(mobileCard01).toHaveAttribute('aria-pressed', 'true');
      expect(mobileCard01).toHaveTextContent('成品畫面');
      expect(mobileWipeLayer.style.clipPath).toBe('inset(0% 0% 0% 0%)');

      // 2. 手動點擊第一下：立即往返擦回「BLENDER 3D · 模型環境」
      fireEvent.click(mobileCard01);
      expect(mobileCard01).toHaveAttribute('aria-pressed', 'false');
      expect(mobileCard01).toHaveTextContent('BLENDER 3D · 模型環境');
      expect(mobileWipeLayer.style.clipPath).toBe('inset(0% 100% 0% 0%)');

      // 3. 單一聚光燈中心仲裁：當 02 以更高佔比進入螢幕中央時，應自動切換由 02 擦除為成品、01 自動退回 3D 環境（杜絕同屏雙卡同擦）
      const mobileCard02 = screen.getByRole('button', { name: /3D 與成品對照 02/i });
      fireEvent.click(mobileCard01);
      expect(mobileCard01).toHaveAttribute('aria-pressed', 'true');
      act(() => {
        focalIo01.callback([
          { target: mobileCard01, isIntersecting: true, intersectionRatio: 0.38 },
          { target: mobileCard02, isIntersecting: true, intersectionRatio: 0.88 },
        ]);
      });
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(mobileCard01).toHaveAttribute('aria-pressed', 'false');
      expect(mobileCard02).toHaveAttribute('aria-pressed', 'true');

      // 4. 全部滑離螢幕中央區後應自動擦回「BLENDER 3D · 模型環境」
      act(() => {
        focalIo01.callback([
          { target: mobileCard01, isIntersecting: false, intersectionRatio: 0 },
          { target: mobileCard02, isIntersecting: false, intersectionRatio: 0 },
        ]);
      });
      expect(mobileCard02).toHaveAttribute('aria-pressed', 'false');
      expect(mobileWipeLayer.style.clipPath).toBe('inset(0% 100% 0% 0%)');

      unmount();

      // B. 桌機寬螢幕滑鼠模式（isDesktopHover = true）：驗證滑鼠懸停光刀擦除預覽與點擊鎖定／解除鎖定
      window.matchMedia = vi.fn().mockImplementation((query) => ({
        matches: query === '(min-width: 768px) and (hover: hover)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));

      render(<Lab />);

      const card01 = screen.getByRole('button', { name: /3D 與成品對照 01/i });
      const wipeLayer = card01.querySelector('[data-testid="final-wipe-layer"]');
      expect(card01).toHaveAttribute('aria-pressed', 'false');
      expect(wipeLayer.style.clipPath).toBe('inset(0% 100% 0% 0%)');

      // 1. 滑鼠懸停：由左向右光刀擦除預覽成品畫面
      fireEvent.pointerEnter(card01, { pointerType: 'mouse' });
      expect(card01).toHaveAttribute('aria-pressed', 'true');
      expect(card01).toHaveTextContent('成品畫面');
      expect(wipeLayer.style.clipPath).toBe('inset(0% 0% 0% 0%)');

      // 2. 未鎖定時滑鼠移開：由右向左收回 Blender 3D 模型環境
      fireEvent.pointerLeave(card01, { pointerType: 'mouse' });
      expect(card01).toHaveAttribute('aria-pressed', 'false');
      expect(card01).toHaveTextContent('BLENDER 3D · 模型環境');
      expect(wipeLayer.style.clipPath).toBe('inset(0% 100% 0% 0%)');

      // 3. 點擊鎖定成品：此時即使滑鼠移開也應保持在成品畫面
      fireEvent.click(card01);
      expect(card01).toHaveAttribute('aria-pressed', 'true');
      fireEvent.pointerLeave(card01, { pointerType: 'mouse' });
      expect(card01).toHaveAttribute('aria-pressed', 'true');
      expect(card01).toHaveTextContent('成品畫面');

      // 4. 再次點擊解除鎖定：切回 Blender 3D 模型環境
      fireEvent.click(card01);
      expect(card01).toHaveAttribute('aria-pressed', 'false');
      expect(card01).toHaveTextContent('BLENDER 3D · 模型環境');
    } finally {
      vi.useRealTimers();
      window.IntersectionObserver = originalIo;
      global.IntersectionObserver = originalIo;
      window.matchMedia = originalMatchMedia;
    }
  });

  it('public/lab 目錄下全部 6 支影片與 6 張首幀封面圖皆應真實存在且單檔小於 5MB（無多餘孤兒檔）', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    const labDir = path.join(publicDir, 'lab');
    const referenced = new Set();

    for (const item of lab3dShowcases) {
      for (const rel of [
        item.viewportVideo,
        item.viewportPoster,
        item.finalVideo,
        item.finalPoster,
      ]) {
        const cleanRel = rel.split('?')[0];
        referenced.add(cleanRel);
        const abs = path.join(publicDir, cleanRel);
        expect(fs.existsSync(abs), `缺少檔案 ${cleanRel}`).toBe(true);
        const size = fs.statSync(abs).size;
        expect(size).toBeGreaterThan(0);
        expect(size).toBeLessThan(5 * 1024 * 1024);
      }
    }

    const diskFiles = fs
      .readdirSync(labDir)
      .map((name) => `lab/${name}`);
    expect(diskFiles.filter((f) => !referenced.has(f))).toEqual([]);
    expect(diskFiles).toHaveLength(12);
  });
});
