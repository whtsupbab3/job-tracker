/** App mark: paper plane on a violet-blue tile. */
export function Logo({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 drop-shadow-sm ${className}`} aria-hidden>
      <defs>
        <linearGradient id="jt-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b7cf6" />
          <stop offset=".55" stopColor="#4f7cf0" />
          <stop offset="1" stopColor="#1e63d6" />
        </linearGradient>
        <linearGradient id="jt-logo-shine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".35" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#jt-logo-bg)" />
      <rect x=".5" y=".5" width="31" height="31" rx="8.5" fill="none" stroke="url(#jt-logo-shine)" />
      <path
        d="M6.5 23.5c2.2-.4 4-1.6 5.3-3.4"
        fill="none"
        stroke="#fff"
        strokeOpacity=".55"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeDasharray=".1 3"
      />
      <path d="M24.6 7.4 7.4 14.3c-.7.3-.7 1.3.1 1.5l5.4 1.6z" fill="#fff" />
      <path d="m12.9 17.4 1.6 5.6c.2.8 1.2.9 1.6.2l8.5-15.8z" fill="#fff" fillOpacity=".78" />
    </svg>
  );
}
