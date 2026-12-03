export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#5a45e0" />
      <path d="M7 17.5 16 9l9 8.5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 16v7h10v-7" fill="none" stroke="#c9c2ff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      {!compact && (
        <span className={`leading-tight ${light ? "text-white" : "text-ink"}`}>
          <span className="block text-[15px] font-semibold tracking-tight">Clarivance</span>
          <span className={`block text-[11px] ${light ? "text-brand-200" : "text-muted"}`}>Roofing Platform</span>
        </span>
      )}
    </span>
  );
}
