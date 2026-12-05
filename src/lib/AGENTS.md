## Rules for this folder

- **eSIM plan settings.** The owner's per-plan visibility and own sale price live in `esim_plan_settings` (public read, admin-only write, no purchase cost); `shopEsimPlan` in `esim-rules.ts` applies them and the public catalogue shows nothing when they cannot be read. Why: a hidden plan or an overridden price must never slip out.
