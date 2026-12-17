// Kis vonalas előnézeti rajz a szekrénymintákhoz.
export function PresetThumb({ k }: { k: string }) {
  const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4 } as const;
  const shapes: Record<string, React.ReactNode> = {
    'base-door': (
      <>
        <rect x="8" y="10" width="24" height="24" {...s} />
        <circle cx="28" cy="22" r="1" fill="currentColor" />
      </>
    ),
    'base-drawers': (
      <>
        <rect x="8" y="10" width="24" height="24" {...s} />
        <path d="M8 18h24M8 26h24M18 14h4M18 22h4M18 30h4" {...s} />
      </>
    ),
    'base-combo': (
      <>
        <rect x="6" y="10" width="28" height="24" {...s} />
        <path d="M6 16h28M20 16v18M18 13h4" {...s} />
      </>
    ),
    wall: (
      <>
        <rect x="8" y="4" width="24" height="18" {...s} />
        <path d="M4 36h32" {...s} strokeDasharray="2 2" />
      </>
    ),
    tall: (
      <>
        <rect x="12" y="2" width="16" height="36" {...s} />
        <path d="M12 28h16M12 33h16" {...s} />
      </>
    ),
    wardrobe: (
      <>
        <rect x="6" y="2" width="28" height="36" {...s} />
        <path d="M20 2v36" {...s} />
      </>
    ),
    board: (
      <>
        <path d="M6 24 L24 17 L36 21 L18 28 Z" {...s} />
        <path d="M6 24 v3 L18 31 v-3 M18 31 L36 24 v-3" {...s} />
      </>
    ),
    empty: <rect x="8" y="10" width="24" height="24" {...s} strokeDasharray="3 2" />,
  };
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden>
      {shapes[k]}
    </svg>
  );
}
