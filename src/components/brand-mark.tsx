export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="14" className="fill-primary" />
      <path
        d="M14 20a6 6 0 0 1 6-6h24a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6H30l-10 9v-9a6 6 0 0 1-6-6z"
        className="fill-background"
      />
      <circle cx="24" cy="28" r="3.2" className="fill-primary" />
      <circle cx="32" cy="28" r="3.2" className="fill-primary" />
      <circle cx="40" cy="28" r="3.2" className="fill-signal" />
    </svg>
  );
}
