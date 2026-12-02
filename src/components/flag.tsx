import { cn } from "@/lib/utils";

/** National flag for an ISO country code, served from /flags. Decorative: the country name stands next to it. */
export function Flag({ code, className }: { code: string; className?: string }) {
  if (!/^[A-Za-z]{2}$/.test(code)) return null;
  return (
    <img
      src={`/flags/${code.toLowerCase()}.svg`}
      alt=""
      width={28}
      height={21}
      loading="lazy"
      decoding="async"
      className={cn(
        "inline-block h-[1.05em] w-[1.4em] shrink-0 rounded-[2px] object-cover ring-1 ring-foreground/10",
        className,
      )}
    />
  );
}
