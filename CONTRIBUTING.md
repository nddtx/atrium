# Contributing

Thank you for helping. For a larger change, please open an issue first, so that we can agree on the direction before you spend time on it.

## Set up

You need Node.js 26 or newer. Docker is only needed to work on the image.

```sh
npm ci --ignore-scripts
npm run dev
```

This starts the API on port 3000 and the web app on `http://localhost:5173`. The database and a possible `config.yaml` live in `.dev/`. Delete that folder to start over.

`--ignore-scripts` is a precaution: no dependency needs its install script.

## Commands

| Command | What it does |
| --- | --- |
| `npm run check` | Lint, type check, and unit and integration tests. Run this before you push. |
| `npm run format` | Formats the code and applies safe lint fixes |
| `npm run test:watch` | Runs tests again while you edit |
| `npm run build && npm run test:e2e` | Browser tests against the built app |
| `npm run schema:generate` | Updates the JSON Schema after a change of the configuration format |
| `npm run db:generate` | Writes a migration after a change of `apps/server/src/db/schema.ts` |

The browser tests need a browser. Run `npx playwright install chromium` once, or use one that you have with `E2E_CHANNEL=chrome` or `E2E_CHANNEL=msedge`.

## Where things are

```
packages/shared    schemas, types, card and channel definitions: the contract between both sides
apps/server/src    API, scheduler, alerts, configuration file, backups
apps/web/src       the web app: ui (design system), features (screens), widgets (cards)
e2e                browser tests
docs               documentation, with the reasons for the design in DECISIONS.md
```

[docs/PLAN.md](docs/PLAN.md) has a diagram and the data model.

Common tasks:

- **A new card type:** follow [docs/developing-widgets.md](docs/developing-widgets.md).
- **A new notification channel:** add a definition to `packages/shared/src/channels.ts` and a sender in `apps/server/src/notifications`. TypeScript points at the places that are missing. The form in the UI is made from the definition.
- **A new setting:** add it to `packages/shared/src/settings.ts` with a default, then to a section in `apps/web/src/features/settings`.
- **A new check type:** add it to `packages/shared/src/checks.ts`, `apps/server/src/checks` and `apps/web/src/features/services/check-fields.tsx`.

## Guidelines

- Validate input with the shared schemas, and check permissions in the route. Hiding a button is not a permission check.
- Keep SQL in `apps/server/src/db/stores`.
- Never edit a migration that was released. Add a new one.
- Test behavior through the API or the UI where you can, rather than private details.
- Every control needs a label, a visible focus and enough contrast in both themes. The browser tests check the basics.
- Write comments that explain why. The code already says what.
- Record a choice that others may question in `docs/DECISIONS.md`.

## Releases

1. Update `CHANGELOG.md`.
2. Set the version: `npm version 1.2.0 --workspaces --include-workspace-root --no-git-tag-version --ignore-scripts`
3. Commit, then tag and push: `git tag v1.2.0 && git push origin main v1.2.0`

The release workflow runs all checks, publishes the image for amd64 and arm64 to the GitHub container registry, and creates the release.

To try the release process first, use a version such as `1.2.0-rc.1`. It becomes a pre-release and does not change the image tag `latest`.
