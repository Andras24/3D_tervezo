// Egyszerű vonalas ikonok (24×24, currentColor).
const P = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const Icon = {
  drawShelf: () => (
    <svg {...P}>
      <rect x="3" y="3" width="18" height="18" rx="1" />
      <path d="M3 13h13" strokeWidth="2.6" />
      <path d="m17 16 3-3-3-3" />
    </svg>
  ),
  drawDivider: () => (
    <svg {...P}>
      <rect x="3" y="3" width="18" height="18" rx="1" />
      <path d="M11 21V8" strokeWidth="2.6" />
      <path d="m8 7 3-3 3 3" />
    </svg>
  ),
  shapeEdit: () => (
    <svg {...P}>
      <path d="M4 20V4h10l6 6v10z" />
      <circle cx="11" cy="13" r="3" />
      <circle cx="14" cy="4" r="1.3" fill="currentColor" />
      <circle cx="20" cy="10" r="1.3" fill="currentColor" />
    </svg>
  ),
  hinge: () => (
    <svg {...P}>
      <circle cx="8" cy="12" r="4" />
      <path d="M12 12h6M18 8v8" />
    </svg>
  ),
  cursor: () => (
    <svg {...P}>
      <path d="m5 3 14 7-6 2-2 6z" />
    </svg>
  ),
  wallDraw: () => (
    <svg {...P}>
      <path d="M4 20V6h10" strokeWidth="3.2" />
      <path d="m15 3 6 6-8 8H7v-6z" strokeWidth="1.6" />
    </svg>
  ),
  wallAdd: () => (
    <svg {...P}>
      <rect x="3" y="9" width="13" height="5" rx="0.5" />
      <path d="M19 6v6M16 9h6" />
    </svg>
  ),
  window: () => (
    <svg {...P}>
      <rect x="4" y="4" width="16" height="14" rx="1" />
      <path d="M12 4v14M4 11h16M3 21h18" />
    </svg>
  ),
  doorOpening: () => (
    <svg {...P}>
      <path d="M5 21V3h12v18" />
      <path d="M3 21h18" />
      <circle cx="14" cy="12" r="1" fill="currentColor" />
    </svg>
  ),
  arch: () => (
    <svg {...P}>
      <path d="M5 21V10a7 7 0 0 1 14 0v11" />
      <path d="M3 21h18" />
    </svg>
  ),
  header: () => (
    <svg {...P}>
      <rect x="5" y="3" width="14" height="5" fill="currentColor" fillOpacity="0.25" />
      <path d="M5 21V8h14v13" />
      <path d="M3 21h18" />
    </svg>
  ),
  split: () => (
    <svg {...P}>
      <path d="M3 12h7M14 12h7" strokeWidth="3" />
      <path d="M12 5v14" strokeDasharray="2 2" />
    </svg>
  ),
  flip: () => (
    <svg {...P}>
      <path d="M4 12h16" strokeWidth="3" />
      <path d="m8 5-3 3 3 3M16 13l3 3-3 3" />
    </svg>
  ),
  rectRoom: () => (
    <svg {...P}>
      <rect x="4" y="5" width="16" height="14" strokeWidth="2.6" />
    </svg>
  ),
  lRoom: () => (
    <svg {...P}>
      <path d="M4 4h16v9h-7v7H4z" strokeWidth="2.6" />
    </svg>
  ),
  magnet: () => (
    <svg {...P}>
      <path d="M6 4v8a6 6 0 0 0 12 0V4" />
      <path d="M6 4h4v8a2 2 0 0 0 4 0V4h4" />
      <path d="M6 8h4M14 8h4" />
    </svg>
  ),
  undo: () => (
    <svg {...P}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </svg>
  ),
  redo: () => (
    <svg {...P}>
      <path d="m15 14 5-5-5-5" />
      <path d="M20 9H10a6 6 0 0 0 0 12h3" />
    </svg>
  ),
  cube: () => (
    <svg {...P}>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" />
      <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
    </svg>
  ),
  sparkle: () => (
    <svg {...P}>
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />
    </svg>
  ),
  door: () => (
    <svg {...P}>
      <path d="M5 21V3h11v18" />
      <path d="M16 5l3 1v14l-3 1" />
      <circle cx="13" cy="12" r=".8" fill="currentColor" />
    </svg>
  ),
  eye: () => (
    <svg {...P}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
  list: () => (
    <svg {...P}>
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </svg>
  ),
  plus: () => (
    <svg {...P}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  copy: () => (
    <svg {...P}>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </svg>
  ),
  trash: () => (
    <svg {...P}>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  ),
  download: () => (
    <svg {...P}>
      <path d="M12 4v12M6 11l6 6 6-6M4 20h16" />
    </svg>
  ),
  upload: () => (
    <svg {...P}>
      <path d="M12 20V8M6 13l6-6 6 6M4 4h16" />
    </svg>
  ),
  camera: () => (
    <svg {...P}>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  ),
  file: () => (
    <svg {...P}>
      <path d="M14 3H6v18h12V7z" />
      <path d="M14 3v4h4" />
    </svg>
  ),
  merge: () => (
    <svg {...P}>
      <rect x="3" y="4" width="7.5" height="16" rx="1" strokeDasharray="2 1.6" />
      <rect x="13.5" y="4" width="7.5" height="16" rx="1" strokeDasharray="2 1.6" />
      <path d="M7 12h10M14 9l3 3-3 3" />
    </svg>
  ),
  splitV: () => (
    <svg {...P}>
      <rect x="4" y="4" width="16" height="16" rx="1.5" />
      <path d="M12 4v16" />
    </svg>
  ),
  splitH: () => (
    <svg {...P}>
      <rect x="4" y="4" width="16" height="16" rx="1.5" />
      <path d="M4 12h16" />
    </svg>
  ),
  up: () => (
    <svg {...P}>
      <path d="m6 15 6-6 6 6" />
    </svg>
  ),
  x: () => (
    <svg {...P}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  ),
  save: () => (
    <svg {...P}>
      <path d="M5 4h11l3 3v13H5z" />
      <path d="M8 4v5h7V4M8 20v-6h8v6" />
    </svg>
  ),
  chevron: () => (
    <svg {...P}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  ),
  chevronDown: () => (
    <svg {...P}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  ),
  back: () => (
    <svg {...P}>
      <path d="M15 6 9 12l6 6" />
    </svg>
  ),
  dividerV: () => (
    <svg {...P}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" />
      <path d="M9.5 3.5v17M14.5 3.5v17" strokeWidth={2.4} />
    </svg>
  ),
  dividerH: () => (
    <svg {...P}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" />
      <path d="M3.5 12h17" strokeWidth={2.4} />
    </svg>
  ),
  shelf: () => (
    <svg {...P}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" />
      <path d="M6 9.5h12M6 14.5h12" strokeDasharray="2 1.6" />
      <circle cx="6" cy="9.5" r=".6" fill="currentColor" />
      <circle cx="18" cy="9.5" r=".6" fill="currentColor" />
    </svg>
  ),
  drawer: () => (
    <svg {...P}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" />
      <path d="M3.5 9.2h17M3.5 14.8h17M10.5 6.4h3M10.5 12h3M10.5 17.6h3" />
    </svg>
  ),
  innerDrawer: () => (
    <svg {...P}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" opacity="0.5" />
      <path d="M6.5 12.5h11v3.5h-11zM6.5 17h11v2h-11z" strokeDasharray="2 1.4" />
      <path d="M17 7.5v2.5" />
    </svg>
  ),
  doorL: () => (
    <svg {...P}>
      <rect x="5" y="3" width="14" height="18" rx="1" />
      <path d="M5 7h-1M5 17h-1" />
      <path d="M16 11v2" />
    </svg>
  ),
  doorR: () => (
    <svg {...P}>
      <rect x="5" y="3" width="14" height="18" rx="1" />
      <path d="M19 7h1M19 17h1" />
      <path d="M8 11v2" />
    </svg>
  ),
  doorDouble: () => (
    <svg {...P}>
      <rect x="3.5" y="3" width="17" height="18" rx="1" />
      <path d="M12 3v18M10 11v2M14 11v2" />
    </svg>
  ),
  flap: () => (
    <svg {...P}>
      <rect x="3.5" y="5" width="17" height="14" rx="1" />
      <path d="M11 16h2M3.5 5l2-2h13l2 2" />
    </svg>
  ),
  edgeBand: () => (
    <svg {...P}>
      <rect x="4" y="7" width="16" height="10" rx="1" />
      <path d="M4 7h16" strokeWidth="3.2" />
    </svg>
  ),
  openBox: () => (
    <svg {...P}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" strokeDasharray="3 2" />
    </svg>
  ),
  plinth: () => (
    <svg {...P}>
      <rect x="4" y="3" width="16" height="14" rx="1" />
      <path d="M6 17v4h12v-4" />
    </svg>
  ),
  sheets: () => (
    <svg {...P}>
      <path d="M4 7.5 12 3l8 4.5-8 4.5z" />
      <path d="m4 12 8 4.5 8-4.5M4 16.5 12 21l8-4.5" />
    </svg>
  ),
  move: () => (
    <svg {...P}>
      <path d="M12 3v18M3 12h18" />
      <path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
    </svg>
  ),
  paste: () => (
    <svg {...P}>
      <rect x="6" y="5" width="12" height="16" rx="2" />
      <path d="M9 5V3h6v2M9 11h6M9 15h4" />
    </svg>
  ),
  eraser: () => (
    <svg {...P}>
      <path d="m7 21-4-4 10-10 6 6-8 8zM11 21h10" />
    </svg>
  ),
  mirror: () => (
    <svg {...P}>
      <path d="M12 3v18" strokeDasharray="2 2" />
      <path d="M9 7 4 17h5zM15 7l5 10h-5z" />
    </svg>
  ),
  rotate: () => (
    <svg {...P}>
      <path d="M20 12a8 8 0 1 1-2.3-5.7" />
      <path d="M20 4v5h-5" />
    </svg>
  ),
  viewFront: () => (
    <svg {...P}>
      <rect x="5" y="5" width="14" height="14" rx="1" />
      <path d="M12 9v6M9 12h6" opacity=".55" />
    </svg>
  ),
  viewTop: () => (
    <svg {...P}>
      <path d="M4 9l8-5 8 5-8 5z" />
      <path d="M4 9v1M20 9v1" opacity=".55" />
    </svg>
  ),
  viewSide: () => (
    <svg {...P}>
      <path d="M8 4h8v16H8z" />
      <path d="M8 4 5 6v14l3 0" opacity=".55" />
    </svg>
  ),
  solid: () => (
    <svg {...P}>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" fill="currentColor" fillOpacity=".25" />
      <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
    </svg>
  ),
  xray: () => (
    <svg {...P}>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" />
      <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
      <path d="M4 16.5 12 12l8 4.5M12 3v9" opacity=".4" strokeDasharray="2 2" />
    </svg>
  ),
  wire: () => (
    <svg {...P} strokeWidth={1.2}>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" />
      <path d="m4 7.5 8 4.5 8-4.5M12 12v9M4 16.5 12 12l8 4.5M12 3v9" />
    </svg>
  ),
  persp: () => (
    <svg {...P}>
      <path d="M3 19 9 6h6l6 13z" />
      <path d="M7 11h10" opacity=".55" />
    </svg>
  ),
  ortho: () => (
    <svg {...P}>
      <rect x="4" y="6" width="16" height="13" rx="1" />
      <path d="M4 11h16M10 6v13" opacity=".55" />
    </svg>
  ),
  ruler: () => (
    <svg {...P}>
      <path d="M3 17 17 3l4 4L7 21z" />
      <path d="m7 13 2 2M10 10l1.5 1.5M13 7l2 2" />
    </svg>
  ),
  explode: () => (
    <svg {...P}>
      <rect x="9" y="9" width="6" height="6" rx="1" />
      <path d="M4 4l3 3M20 4l-3 3M4 20l3-3M20 20l-3-3" />
    </svg>
  ),
  fit: () => (
    <svg {...P}>
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </svg>
  ),
  folder: () => (
    <svg {...P}>
      <path d="M3 6h7l2 2h9v11H3z" />
    </svg>
  ),
  room: () => (
    <svg {...P}>
      <path d="M3 20V8l9-5 9 5v12z" />
      <path d="M9 20v-6h6v6" />
    </svg>
  ),
  cabinet: () => (
    <svg {...P}>
      <rect x="5" y="3" width="14" height="18" rx="1" />
      <path d="M5 12h14M10 7.5h4M10 16.5h4" />
    </svg>
  ),
  zone: () => (
    <svg {...P}>
      <rect x="5" y="5" width="14" height="14" rx="1" strokeDasharray="2.5 2" />
    </svg>
  ),
  help: () => (
    <svg {...P}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01" />
    </svg>
  ),
  expand: () => (
    <svg {...P}>
      <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
    </svg>
  ),
  sliding: () => (
    <svg {...P}>
      <rect x="3" y="4" width="10" height="16" rx="1" />
      <rect x="11" y="4" width="10" height="16" rx="1" />
      <path d="M3 2h18M3 22h18" />
    </svg>
  ),
  rails: () => (
    <svg {...P}>
      <path d="M4 5h16v3H4zM4 16h16" />
      <path d="M5 8v13M19 8v13" />
    </svg>
  ),
  inset: () => (
    <svg {...P}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="1" />
      <rect x="7" y="7" width="10" height="10" rx=".5" />
    </svg>
  ),
};
