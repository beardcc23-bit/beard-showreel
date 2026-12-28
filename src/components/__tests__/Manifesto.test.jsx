import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Manifesto from '../Manifesto';

describe('Manifesto 元件懸浮預覽與互動測試', () => {
  it('滑鼠懸停 Autodesk Flame 時應於 Portal 以獨立 fixed 容器顯示預覽圖（不被 optical-surface relative 覆蓋）', () => {
    render(<Manifesto onPlayVideo={vi.fn()} />);

    const trigger = screen.getByRole('button', { name: /Autodesk Flame/i });
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });

    const previewWrapper = screen.getByTestId('flame-hover-preview');
    expect(previewWrapper).toBeInTheDocument();
    expect(previewWrapper.style.position).toBe('fixed');
    expect(previewWrapper.className).not.toContain('optical-surface');
    expect(previewWrapper.querySelector('.optical-surface')).not.toBeNull();

    fireEvent.pointerLeave(trigger);
  });

  it('01 / 02 / 03 三層分鏡卡在手機與桌機皆應以獨立 sticky 容器依序疊壓且不被 optical-surface 覆蓋', () => {
    render(<Manifesto onPlayVideo={vi.fn()} />);

    const s1 = screen.getByTestId('manifesto-stack-01');
    const s2 = screen.getByTestId('manifesto-stack-02');
    const s3 = screen.getByTestId('manifesto-stack-03');

    [s1, s2, s3].forEach((wrapper) => {
      expect(wrapper).toHaveClass('sticky');
      expect(wrapper.className).not.toContain('optical-surface');
      expect(wrapper.querySelector('.optical-surface')).not.toBeNull();
    });

    expect(Number(s2.style.zIndex)).toBeGreaterThan(Number(s1.style.zIndex));
    expect(Number(s3.style.zIndex)).toBeGreaterThan(Number(s2.style.zIndex));
  });

  it('人物修膚與美體案例應顯示 Epop 輕鬆學英文（保留原描述）並於點擊時開啟站內 YouTube 播放器', () => {
    const onPlayVideo = vi.fn();
    render(<Manifesto onPlayVideo={onPlayVideo} />);

    expect(screen.queryByText('TKLAB')).not.toBeInTheDocument();
    expect(
      screen.getByText('修飾小 S 的膚質和臉部輪廓，保留真實感，另外擦掉手部和腿上的刺青。')
    ).toBeInTheDocument();

    const epopBtn = screen.getByRole('button', { name: 'Epop 輕鬆學英文' });
    fireEvent.click(epopBtn);
    expect(onPlayVideo).toHaveBeenCalledWith(
      'wk0KW-rdQFs',
      undefined,
      undefined,
      undefined,
      'Epop 輕鬆學英文'
    );

    // 驗證 LUX 髮的補給外部案例與其他案例統一僅顯示單一左側播放 icon，右側不多出額外斜箭頭 icon
    const luxLink = screen.getByRole('link', { name: 'LUX 髮的補給' });
    expect(luxLink.querySelectorAll('svg')).toHaveLength(1);
    expect(epopBtn.querySelectorAll('svg')).toHaveLength(1);
    expect(luxLink.querySelector('svg')?.innerHTML).toBe(epopBtn.querySelector('svg')?.innerHTML);
  });
});
