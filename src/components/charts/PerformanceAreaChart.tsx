'use client';

import React from 'react';

interface PerformanceAreaChartProps {
  dataPoints?: number[];
  height?: number;
  className?: string;
}

export const PerformanceAreaChart: React.FC<PerformanceAreaChartProps> = ({
  dataPoints = [],
  height = 100,
  className = '',
}) => {
  if (!dataPoints || dataPoints.length === 0) {
    return (
      <div className="h-[85px] flex items-center justify-center text-xs text-sumi-muted italic bg-washi/70 rounded-xl border border-dashed border-sumi-border px-3 text-center">
        Belum ada skor latihan — selesaikan sesi pertama untuk melihat kurva perkembanganmu.
      </div>
    );
  }

  const safePoints = dataPoints.length === 1 ? [dataPoints[0], dataPoints[0]] : dataPoints;
  const width = 400;
  const maxVal = 100;
  const minVal = 0;

  const pts = safePoints.map((val, idx) => {
    const clamped = Math.max(minVal, Math.min(maxVal, val));
    const x = (idx / (safePoints.length - 1)) * width;
    const y = height - ((clamped - minVal) / (maxVal - minVal)) * (height - 20) - 10;
    return { x, y, val: clamped };
  });

  let pathD = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const curr = pts[i];
    const next = pts[i + 1];
    const cpX1 = curr.x + (next.x - curr.x) / 2;
    const cpY1 = curr.y;
    const cpX2 = curr.x + (next.x - curr.x) / 2;
    const cpY2 = next.y;
    pathD += ` C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${next.x} ${next.y}`;
  }

  const areaD = `${pathD} L ${width} ${height} L 0 ${height} Z`;

  return (
    <div className={`w-full overflow-hidden ${className}`}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="crimsonGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#B91C1C" stopOpacity="0.35" />
            <stop offset="50%" stopColor="#DC2626" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#B91C1C" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        <path d={areaD} fill="url(#crimsonGradient)" />

        <path
          d={pathD}
          fill="none"
          stroke="#B91C1C"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {pts.map((pt, i) => (
          <g key={i}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r="3.5"
              fill="#FFFFFF"
              stroke="#B91C1C"
              strokeWidth="2"
              className="transition-transform hover:scale-150"
            />
          </g>
        ))}
      </svg>
    </div>
  );
};
