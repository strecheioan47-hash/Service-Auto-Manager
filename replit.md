# Service Auto Manager

Aplicație pentru service-uri auto care centralizează clienții, autovehiculele, problemele, lucrările și istoricul de service.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)
- Auth: Replit-managed Clerk for web sign-in, sign-up, sessions, and protected API access

## Where things live

- `artifacts/service-auto-manager` — aplicația web pentru dashboard, autovehicule, clienți și istoricul de service
- `artifacts/api-server/src/routes/garage.ts` — rutele API pentru datele service-ului
- `lib/api-spec/openapi.yaml` — contractul sursă pentru API și clientul generat
- `lib/db/src/schema/garage.ts` — schema PostgreSQL pentru clienți, autovehicule și vizite

## Architecture decisions

- OpenAPI este sursa unică pentru contractul API; hook-urile React sunt generate și folosite în interfață.
- Datele de service sunt modelate separat de autovehicule pentru a păstra istoricul complet al intervențiilor.
- Statusurile autovehiculelor sunt controlate prin enum-ul `in_service`, `ready`, `waiting_parts`, `completed`.
- Pagina principală rămâne publică, iar zona de administrare și rutele API pentru datele atelierului cer o sesiune Clerk validă.
- Autentificarea web folosește cookie-urile de sesiune Clerk; nu se adaugă token-uri Bearer în clientul web.

## Product

Dashboard-ul arată rapid mașinile active, cele gata de ridicare, problemele deschise și activitatea recentă. Echipa poate adăuga și căuta autovehicule după client, marcă, model, număr sau VIN, poate actualiza statusul și poate administra clienții și vizitele de service.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- După orice schimbare în `lib/api-spec/openapi.yaml`, rulează codegen înainte de verificarea aplicațiilor.
- Schema locală se aplică în baza de dezvoltare cu `pnpm --filter @workspace/db run push`.
- Cheile Clerk sunt provisionate automat prin autentificarea gestionată de Replit și nu se cer manual utilizatorului.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
