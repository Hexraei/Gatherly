# Deployment

The app deploys to Vercel from `main` (framework: Vite, no build settings
needed beyond `npm run build`).

Environment variables (project settings):

- `GEMINI_API_KEY` - required for live plans.
- `GEMINI_API_KEY_2` - optional backup key used on rate limits.

Local development: `npm install`, `cp .env.example .env`, `npx vercel dev`.

CI must be green before merging: typecheck, lint, unit tests with coverage
gate, build, npm audit, and the e2e job.
