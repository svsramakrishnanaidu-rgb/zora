# Frontend

This directory holds the UI and client-side behavior for ZORA.

- `components/`: React components for Dashboard, Learn, Quests, RPG, Profile, World Hunters, admin, settings, studio and Professor Zora.
- `lib/`: browser-only helpers — code runner iframe bridge, IDE utilities, offline IndexedDB, bookmarks, profile save, Supabase browser client, performance preferences and Zora client state.
- `styles/globals.css`: global Tailwind and theme styles.

## Next.js routing

The route files remain in the root `app/` directory because Next.js App Router and the Vercel build require that location. Pages import UI/components and client helpers from `frontend/`. URL paths are unchanged.

## Asset rule

`public/` stays at the repository root because Next.js serves `/public/*` from the project root. Do not move it into `frontend/` without changing the deployment root.

## Conventions

- Add `"use client"` at the top of any component or helper that uses browser APIs, state or effects.
- Do not import server-only modules into `frontend/`.
- Keep shared pure types and engines in `packages/shared` and `packages/curriculum`.
