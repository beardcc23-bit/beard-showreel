import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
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

  it('3D 影片卡應在手機／觸控版顯示點擊切換提示，並支援桌機滑鼠懸停預覽與點擊鎖定／解除鎖定成品畫面', () => {
    render(<Lab />);

    const touchHint = screen.getByTestId('lab-3d-touch-hint');
    expect(touchHint).toHaveTextContent('點擊畫面可切換 3D 環境與成品');
    expect(touchHint.className).toContain('[@media(min-width:768px)_and_(hover:hover)]:hidden');

    const card01 = screen.getByRole('button', { name: /3D 與成品對照 01/i });
    expect(card01).toHaveAttribute('aria-pressed', 'false');
    expect(card01).toHaveTextContent('BLENDER 3D · 模型環境');

    // 1. 滑鼠懸停：即時預覽成品畫面
    fireEvent.pointerEnter(card01, { pointerType: 'mouse' });
    expect(card01).toHaveAttribute('aria-pressed', 'true');
    expect(card01).toHaveTextContent('成品畫面');

    // 2. 未鎖定時滑鼠移開：恢復 Blender 3D 模型環境
    fireEvent.pointerLeave(card01, { pointerType: 'mouse' });
    expect(card01).toHaveAttribute('aria-pressed', 'false');
    expect(card01).toHaveTextContent('BLENDER 3D · 模型環境');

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
