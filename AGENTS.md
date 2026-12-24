<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- **eSIM reseller.** eSIMs are sold under the smsFUX name only; the provider is never named on public pages. All provider calls live in `src/lib/esim-provider.server.ts` (connector gateway); without a connected token `listProviderPlans` returns example plans in the provider's format and the page marks them as a preview. Why: one switch from mock to live, and no supplier branding in the shop.
- **Zweiter eSIM-Provider.** Firsty (connector gateway `udc_firsty`) läuft parallel zum Legacy-Partner. Provider-Namen erscheinen nur in der Verwaltung, nie im Shop. Firsty-Orders gehen immer als `sandbox`, außer `FIRSTY_ALLOW_LIVE === "true"` und der Owner wählt explizit `travel_ota`. Sandbox-Pflichtplan: `SG050GB030DGLN`. Jede Firsty-Call-Antwort an den Admin zeigt die `FIRSTY_SANDBOX_WARNING` mit Top-up-URL.

- **Temp Number access.** All provider calls live in `src/lib/temp-number.server.ts` and go through the connector gateway (`udc_temp_number`). Why: the credential must never reach browser code.
- **Who may buy a number.** Only the signature-verified payment webhook (`src/routes/api/public/payments/webhook.ts`) or an admin action may call the fulfillment code; the buyer's return page never does. Why: nothing is bought for an unpaid order.
- **One purchase per order.** `fulfillPaidOrder` claims the order with a conditional status update before buying, and the provider idempotency key is stored on the order. Rotate the key only after a definitive provider refusal, keep it after an unknown outcome. Why: repeated webhooks or retries must never charge twice.
- **Test payments never auto-buy.** Orders paid in the test payment environment stop at "needs review"; only the owner's explicit confirmation buys. Why: the provider has no test mode and the balance is real money.
- **Prices.** Checkout takes the amount from the `offers` table on the server; purchase cost and country name come from the provider's live price list when an offer is saved. Why: the browser must not set prices.
- **Buyer access.** Buyers have no accounts. The private link token is stored only as a SHA-256 hash and checked in a server function; `orders` has no anonymous policy. Why: order data and SMS stay reachable only through the secret link.
- **Public catalogue.** Visitors read `offers` through a column-level grant that leaves out the purchase cost. Why: margins stay private.
- **Admin.** Trusted operators grant roles; checks are self-only and actions use `assertAdmin`. Why: no self-promotion or role leaks.
- **SMS content is never stored.** Inboxes are read from the provider on demand. Why: no duplicate copy of private messages.
- **Business rules.** Pure rules (cancel window, poll pace, price parsing, link state) live in `src/lib/sms-rules.ts` with tests in `src/test/sms-rules.test.ts`. Why: one tested place for what the app allows.
- **Checkout form fields are read on submit, not mirrored in state.** Why: text typed before the page becomes interactive must not be lost.
- **Bulk offer import.** `importAllOffers` takes every package from the provider's live price list; the suggested sale price comes from `suggestSalePriceCents` in `sms-rules.ts`, and existing offers keep their price and shop visibility unless the owner asks to recalculate. Why: a re-import must not silently overwrite prices the owner set by hand.
- **Flags and country names.** Flags are static SVGs in `public/flags/<iso2>.svg` shown through `src/components/flag.tsx`; German country names come from `countryLabel` in `src/lib/format.ts`. Why: emoji flags do not render on Windows, and the provider only sends English names.
- **Number picker state.** The picker on the home page keeps country, step, type and tariff in the URL search (`land`, `schritt`, `typ`, `tarif`) and switches with links. Why: it works before the page is interactive and a choice can be shared or reloaded.
- **Admin sections.** `/admin` is one route; the section and the inbox number live in the URL search (`bereich`, `nummer`), and the site header and footer are hidden there. Why: the owner's area has its own sidebar and sections must be linkable.
- **Owner inbox.** `loadNumberInbox` reads SMS live per number; the browser asks for at most `MAX_INBOX_NUMBERS` numbers and no faster than `INBOX_POLL_MS`. Why: the provider limits inbox checks, and SMS are never stored.
- **Private e-mail.** Mailboxes and e-mails are read live through owner-only server functions (`loadMailbox`, `loadMailList`, `loadMailBody`); an HTML body is shown only in a sandboxed iframe whose policy blocks scripts and remote loading. Why: mail is never stored, and mail HTML is untrusted.
- **Offer margin.** `offerMargin` in `sms-rules.ts` is the one place that computes it, from the purchase cost in euros (converted with `usdToEur`, counted 1:1 only when no rate is known; no payment fees); an existing offer's sale price changes through `setOfferPrice`, purchase cost only through the provider's price list. Why: the owner edits prices, never costs.
- **Owner purchase.** `buyOwnerNumber` buys a number for the owner outside any order: admin-only, behind an explicit confirmation, with the confirmed price re-checked against the live price list and one idempotency key per opened confirmation. Why: it spends real balance, so a price change or a repeated click must never charge unseen or twice.
- **Rampex payments.** Rampex is a second payment method beside Stripe: links are created through the connector gateway (`udc_rampex`) in `src/lib/rampex.server.ts`, orders carry `payment_provider` and `rampex_link_id`, and the webhook `src/routes/api/public/payments/rampex.ts` checks the HMAC signature and then confirms status and amount with Rampex (`rampexPaymentMatches`) before fulfilment. Why: a notification alone must never buy a number.
- **Rampex orders are always live.** Rampex has no test mode, so its orders are stored with environment `live`; the buyer gets the private link on the checkout page before leaving for Rampex. Why: no return address carrying the private token is sent to a third party.
- **Responsive admin.** Below `lg` the admin sidebar is replaced by a menu button in the sticky top bar that opens the same section list in a `Sheet`; both render from one `sectionLinks` function. Why: one list to maintain, no sideways-scrolling navigation.
- **Admin tables.** Tables in the owner's area use `stack-table-wrap` / `stack-table` (in `src/styles.css`) with a `data-label` on every cell and `stack-actions` on the action cell; a container query turns them into a labelled list when the box is narrower than 48rem. Why: one set of rows (inputs keep their state) and no sideways scrolling at any width.
- **Owner menu links.** External addresses the owner sets for the admin menu (Service Verify) live in `admin_links` (admin-only RLS), are checked by `parseExternalLink` in `sms-rules.ts` and saved through `setServiceVerifyLinkFn`. Why: the provider's API has no Service Verify, so the menu only links out, and only to an https address the owner chose.
- **Euro display in admin.** Provider dollar amounts are stored and charged in USD and only shown in euros through `formatProviderEur` with the daily rate from `loadUsdToEurRate` (`AdminDashboard.usdToEur`); without a rate they show in dollars, and the purchase confirmation always names the dollar amount too. The sale-price suggestion still uses the dollar price 1:1. Why: a euro sign on an unconverted dollar value would misstate the balance.
- **Legal pages.** `/impressum` and `/datenschutz` take the operator's name, address and e-mail from `OPERATOR` in `src/lib/legal.ts`; a missing value renders as a visible "noch offen" marker. Why: one place for the details, and no invented address on a legal page.
- **Card payments switch.** `CARD_PAYMENTS_ENABLED` in `sms-rules.ts` turns Stripe on or off: the checkout page hides the card button and `startCheckout` refuses a card checkout through `paymentMethodAllowed`; the Stripe webhook stays active. Why: the owner can pause cards in one place without losing payments already made.
- **Wizard and hero state.** `esim-wizard.tsx` keeps its choices in the URL search of `/esim` (`ziel`, `art`, `tarif`), the home hero its product in `produkt`. Why: same as the number picker.
- **Advisor.** `/berater` uses public catalogues and `advisor-rules.ts`, then links to the picker, never purchases. Service choices describe OTP use, not verified compatibility. Why: no duplicate checkout or guarantees.
- **Service logos.** Static SVGs in `public/services/` via `src/components/service-logo.tsx`; no file means the SMS icon. Why: no broken images.

- Paysafe: see src/components/admin/AGENTS.md.
- **Aliases without an end.** Only the owner can create them (`ALIAS_UNLIMITED`); they are stored with an empty `expires_at` and `valid_until` 9999-12-31, and every reader takes the end from `aliasEnd`. Why: the daily cleanup deletes by `expires_at`, so it never touches them, and no schema change is needed.
- **Alias names.** The owner picks an alias name or lets the server make one up; a chosen name always goes out with the signed ending from `fetchAliasEndings`, and the dialog shows the full address before it is created. Shop bookings stay random. Why: the alias server decides which endings exist and may add a random word.
