import type { CSSProperties } from 'react';

const P: Record<string, string> = {
  select: 'M4 3l7 17 2.5-7.5L21 10z',
  wall: 'M3 20h18M5 20V8l7-4 7 4v12M9 20v-6h6v6',
  room: 'M4 4h16v16H4zM4 12h7v8',
  measure: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2',
  calibrate: 'M4 12h16M4 8v8M20 8v8M12 4v4M12 16v4',
  trace: 'M3 21l3-1L19 7l-2-2L4 18zM14 6l4 4M15 21h6',
  movePlan: 'M12 2v20M2 12h20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3',
  rotatePlan: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5',
  moveScan: 'M12 2v20M2 12h20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3',
  rotateScan: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  redo: 'M15 14l5-5-5-5M20 9H9a5 5 0 0 0 0 10h3',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  plus: 'M12 5v14M5 12h14',
  download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  panel: 'M3 4h18v16H3zM15 4v16',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12l5 5 9-10',
  magic: 'M5 19L19 5M15 3v4M13 5h4M7 13v4M5 15h4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  top: 'M12 3v18M3 12h18M7 7h10v10H7z',
  upload: 'M12 21V9M7 14l5-5 5 5M4 3h16',
};

export function Icon({ name, size = 20, style }: { name: keyof typeof P | string; size?: number; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden>
      <path d={P[name] ?? P.select} />
    </svg>
  );
}
