import { describe, expect, it } from "vitest";

import { whitelabelInquirySchema } from "@/lib/secrets";

const valid = {
  name: "Max Mustermann",
  email: " Max@Example.de ",
  company: " Musterfirma ",
  domain: " Secrets.Example.de ",
  message: " Whitelabel für meine Kunden ",
  acceptedPrivacy: true,
  website: "",
};

describe("Whitelabel-Anfrage", () => {
  it("bereinigt und akzeptiert eine vollständige Anfrage", () => {
    expect(whitelabelInquirySchema.parse(valid)).toEqual({
      name: "Max Mustermann",
      email: "max@example.de",
      company: "Musterfirma",
      domain: "secrets.example.de",
      message: "Whitelabel für meine Kunden",
      acceptedPrivacy: true,
      website: "",
    });
  });

  it("verlangt Name, gültige E-Mail und Datenschutzbestätigung", () => {
    expect(whitelabelInquirySchema.safeParse({ ...valid, name: " " }).success).toBe(false);
    expect(whitelabelInquirySchema.safeParse({ ...valid, email: "keine-email" }).success).toBe(false);
    expect(whitelabelInquirySchema.safeParse({ ...valid, acceptedPrivacy: false }).success).toBe(false);
  });

  it("akzeptiert eine Wunschdomain nur ohne Protokoll oder Pfad", () => {
    expect(whitelabelInquirySchema.safeParse({ ...valid, domain: "secrets.meine-firma.de" }).success).toBe(true);
    expect(whitelabelInquirySchema.safeParse({ ...valid, domain: "https://secrets.meine-firma.de" }).success).toBe(false);
    expect(whitelabelInquirySchema.safeParse({ ...valid, domain: "secrets.meine-firma.de/pfad" }).success).toBe(false);
  });

  it("leere Optionalfelder werden zu null und der Köder muss leer bleiben", () => {
    const parsed = whitelabelInquirySchema.parse({ ...valid, company: " ", message: " " });
    expect(parsed.company).toBeNull();
    expect(parsed.message).toBeNull();
    expect(whitelabelInquirySchema.safeParse({ ...valid, website: "spam.example" }).success).toBe(false);
  });
});
