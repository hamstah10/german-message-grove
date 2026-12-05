import { MessageSquareText } from "lucide-react";

/** Logo files in /public/services, keyed by the service name the advisor shows. */
const LOGOS: Record<string, string> = {
  WhatsApp: "whatsapp",
  Telegram: "telegram",
  "Google / Gmail": "google",
  Instagram: "instagram",
  Facebook: "facebook",
  Discord: "discord",
  TikTok: "tiktok",
  Amazon: "amazon",
  Signal: "signal",
};

/** Brand logo of an OTP service. Decorative: the service name stands next to it. A service without a logo gets the SMS icon. */
export function ServiceLogo({ name }: { name: string }) {
  const file = LOGOS[name];
  if (!file) return <MessageSquareText className="size-6 shrink-0 text-primary" aria-hidden="true" />;
  return <img src={`/services/${file}.svg`} alt="" width={24} height={24} decoding="async" className="size-6 shrink-0" />;
}
