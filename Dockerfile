# smsFUX – Node-Server-Build für den eigenen VPS (Docker + Traefik).
# Lovable selbst baut weiterhin für Cloudflare; NITRO_PRESET gilt nur hier.

FROM oven/bun:1 AS build
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile
COPY . .
# VITE_* Werte (öffentlich) werden beim Build eingebacken. Ohne Build-Args gelten die
# Werte aus der eingecheckten .env (Lovable Cloud); mit Build-Args die eigene Supabase.
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_SUPABASE_PROJECT_ID
ARG VITE_PAYMENTS_CLIENT_TOKEN
ARG VITE_HIDE_OAUTH_LOGIN
RUN : > .env.production.local; \
    for name in VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY VITE_SUPABASE_PROJECT_ID VITE_PAYMENTS_CLIENT_TOKEN VITE_HIDE_OAUTH_LOGIN; do \
      value=$(printenv "$name" || true); \
      if [ -n "$value" ]; then echo "$name=$value" >> .env.production.local; fi; \
    done
ENV NITRO_PRESET=node-server
RUN bun run build

FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000
COPY --from=build /app/.output ./.output
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", ".output/server/index.mjs"]
