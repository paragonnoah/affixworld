# AffixWorld

**Full-stack booking and commerce application**

A React and TypeScript project spanning accommodation, ride-booking and commerce workflows, with customer, host, vendor and administration interfaces.

## Project scope

- Accommodation and ride listings and detail pages
- Booking communications and customer dashboards
- Host and vendor management interfaces
- Cart, checkout, order tracking and invoice screens
- Account registration, login and password-reset workflows

These describe the code's application areas; operational integrations and deployment readiness depend on configuration and testing.

## Technology

React · TypeScript · Vite · Tailwind CSS · Node.js · Express · tRPC · Drizzle ORM · MySQL

## Local development

Use a recent Node.js version compatible with Vite 7 and pnpm 10.4.1. Commands below assume Bash (or WSL on Windows).

```bash
pnpm install --frozen-lockfile
cp .env.example .env
```

Fill in `.env` with your own development database and service settings. Never commit credentials. External authentication, storage or payment features require their corresponding configuration; source code alone does not provision those services.

For a new, disposable development database, review the migration files before applying them:

```bash
pnpm exec drizzle-kit migrate
pnpm dev
```

Open the local address printed by the server. Keep `.env` when pulling future updates.

## Development checks

```bash
pnpm check
pnpm test
pnpm build
```

These are the project's available checks, not a claim that they pass on every environment. This documentation refresh did not rerun application tests or validate deployment.

## Code map

- `client/src/pages/` — application screens
- `server/` — backend procedures and services
- `drizzle/` — schema and database migrations
- `shared/` — shared types and configuration

## Engineering notes

The original scaffold documentation is preserved in [docs/TEMPLATE_REFERENCE.md](docs/TEMPLATE_REFERENCE.md). It describes the starting template and may not match every current integration. Inspect the implementation and `.env.example` when configuring this application.

## Security work

My contribution also includes web penetration testing. Client assessment details and credentials are not part of this repository. A source-code portfolio is not a guarantee that an application has no vulnerabilities.
