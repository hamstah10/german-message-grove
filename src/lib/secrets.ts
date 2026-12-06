import { z } from "zod";

const DOMAIN_PATTERN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

const optionalText = (maximum: number) =>
  z.string().trim().max(maximum).transform((value) => value.length > 0 ? value : null);

export const whitelabelInquirySchema = z.object({
  name: z.string().trim().min(1, "Bitte gib deinen Namen ein.").max(100, "Der Name darf höchstens 100 Zeichen lang sein."),
  email: z.string().trim().toLowerCase().email("Bitte gib eine gültige E-Mail-Adresse ein.").max(255, "Die E-Mail-Adresse ist zu lang."),
  company: optionalText(120),
  domain: z.string().trim().toLowerCase().min(4, "Bitte gib deine Wunschdomain ein.").max(253).regex(
    DOMAIN_PATTERN,
    "Bitte gib eine gültige Domain ohne https:// ein, zum Beispiel secrets.deine-domain.de.",
  ),
  message: optionalText(2000),
  acceptedPrivacy: z.literal(true, { error: "Bitte bestätige den Datenschutzhinweis." }),
  // Honeypot: genuine visitors leave this invisible field empty.
  website: z.literal("").optional(),
});

export type WhitelabelInquiryInput = z.output<typeof whitelabelInquirySchema>;

export interface WhitelabelInquiry {
  id: string;
  createdAt: string;
  name: string;
  email: string;
  company: string | null;
  domain: string;
  message: string | null;
}
