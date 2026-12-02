export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="10" className="fill-primary" />
      <path
        d="M13 15a5 5 0 0 1 5-5h28a5 5 0 0 1 5 5v27a5 5 0 0 1-5 5H32L20 54v-12h-2a5 5 0 0 1-5-5z"
        className="fill-background"
      />
      <path d="M23 20h20v7H31v5h10v7H31v9h-8z" className="fill-primary" />
      <circle cx="46" cy="17" r="4" className="fill-signal" />
    </svg>
  );
}

export function BrandName({ className }: { className?: string }) {
  return (
    <span className={className} aria-label="smsFUX">
      sms<span className="text-primary">FUX</span>
    </span>
  );
}
