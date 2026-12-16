# Garage contribution instructions

- Read README.md and the assigned task before editing.
- Keep changes scoped to your feature branch; Ryan reviews and merges feature PRs.
- Use the shared domain types and repository interface through hooks; do not import fixtures directly into pages or components.
- Use fictional development data only. Do not connect to production RRC or introduce secrets.
- Coordinate changes to shared contracts, CI, hosting, backend, authentication and database settings with Ryan.
- Run `npm run lint`, `npm run typecheck`, `npm run test:run` and `npm run build`; report actual results and any missing checks. Do not disable failing checks.
- Do not claim unimplemented features or unverified deployment results.
