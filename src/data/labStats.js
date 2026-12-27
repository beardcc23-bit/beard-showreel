/**
 * 實驗室「這個網站」開發數據與 3D 展示設定
 * - 程式修改總次數由 monthlyCommits 自動加總（825 次）
 * - 收錄作品數量由 portfolio.js 即時計算
 */
export const siteBuildStats = {
  startedAt: '2026.06',
  testCount: 93,
  testFiles: 29,
};

// 每月程式修改次數（2026 年 6～12 月）
export const monthlyCommits = [
  { month: '06', count: 243 },
  { month: '07', count: 158 },
  { month: '08', count: 121 },
  { month: '09', count: 89 },
  { month: '10', count: 75 },
  { month: '11', count: 94 },
  { month: '12', count: 45 },
];

// 節錄自 src/components/OpticalLightField.jsx 背景光場 GLSL 著色器
export const shaderExcerpt = `// 三道錯位流動的光譜：朱紅、洋紅、青藍
float rBand = exp(-(rDist * rDist));
float mBand = exp(-(mDist * mDist));
float cBand = exp(-(cDist * cDist));

vec3 colCrimson = vec3(0.95, 0.27, 0.16);
vec3 colMagenta = vec3(0.84, 0.19, 0.46);
vec3 colCyan    = vec3(0.06, 0.52, 0.86);

// 12fps 輕量 35mm 電影底片銀鹽顆粒
float grainFrame = floor(u_time * 12.0);
color += filmGrain * 0.034 * grainMask;`;

// Blender 3D 環境（平時連續播放）↔ 游標滑上預覽／點擊鎖定切換為最終合成成品影片
export const lab3dShowcases = [
  {
    id: '01',
    viewportVideo: 'lab/3d-a1.mp4',
    viewportPoster: 'lab/3d-a1.webp',
    finalVideo: 'lab/3d-b1.mp4',
    finalPoster: 'lab/3d-b1.webp',
  },
  {
    id: '02',
    viewportVideo: 'lab/3d-a2.mp4',
    viewportPoster: 'lab/3d-a2.webp',
    finalVideo: 'lab/3d-b2.mp4',
    finalPoster: 'lab/3d-b2.webp',
  },
  {
    id: '03',
    viewportVideo: 'lab/3d-a3.mp4',
    viewportPoster: 'lab/3d-a3.webp',
    finalVideo: 'lab/3d-b3.mp4',
    finalPoster: 'lab/3d-b3.webp',
  },
];
