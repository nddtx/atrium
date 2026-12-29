# Authentication

This page is for developers. It explains how sign-in works, and where another method such as OIDC would fit. For users and roles, see [Users and permissions](users-and-permissions.md).

## Overview

Signing in has two steps that do not depend on each other:

1. **Who is it?** A provider turns something into a row of the `users` table. `LocalPasswordProvider` in [`auth/providers.ts`](../apps/server/src/auth/providers.ts) does this with a name and a password.
2. **Start a session.** `SessionManager` in [`auth/sessions.ts`](../apps/server/src/auth/sessions.ts) creates a random token, stores its hash, and sets the cookie.

Everything after that only looks at the session. `request.session.user` has the role, and `requirePermission(...)` in [`auth/guards.ts`](../apps/server/src/auth/guards.ts) checks it.

| File | Task |
| --- | --- |
| `auth/passwords.ts` | argon2id hashes. Also spends the same time on unknown names. |
| `auth/login-limiter.ts` | Limits failed attempts |
| `auth/sessions.ts` | Cookie, expiry, ending sessions |
| `auth/guards.ts` | Loads the session, checks for forged requests, checks permissions |
| `access.ts` | Which pages, services and bookmarks a visitor may read |
| `packages/shared/src/roles.ts` | Which role has which permission |

## Requests that change something

The browser gets a CSRF token from `GET /api/bootstrap` and sends it in the header `X-CSRF-Token`. The server also checks that the request comes from the same site. Both are required for every method except `GET` and `HEAD`.

## Adding OIDC

Not built yet, but the design leaves room for it:

1. Add two columns to `users`: `oidc_issuer` and `oidc_subject`. A user without a password hash cannot use the password form, which is already the case for users from `config.yaml`.
2. Add environment variables for the issuer, client id and client secret to `env.ts` and `.env.example`.
3. Add `GET /api/auth/oidc/start`, which creates the state, nonce and PKCE verifier, keeps them in a short-lived cookie, and redirects.
4. Add `GET /api/auth/oidc/callback`, which checks them, exchanges the code, and finds the user by issuer and subject. Never match by email address alone.
5. Decide what happens with unknown users: refuse them, or create a viewer.
6. Call `sessions.start`, as `/auth/login` does, and redirect to `/`.
7. Add a button to the sign-in page. `GET /api/bootstrap` can tell the web app whether OIDC is set up.

Roles, permissions, sessions and the audit log stay as they are. `countActiveAdmins` counts admins with a password. Extend it, so that an admin who uses OIDC counts too.
