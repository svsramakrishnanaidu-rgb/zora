# ZORA Privacy Policy (Draft for Owner Review)

Last updated: 2026-12-26. This is a working draft. The account owner must fill in the bracketed fields and have it reviewed before publishing.

## Who we are

ZORA is a learning platform for programming, databases and related skills. Data controller: [LEGAL ENTITY NAME], [ADDRESS]. Contact: [PRIVACY EMAIL].

## What we collect

- Account data: email address, name, hashed password (never plain text), role, email verification time.
- Profile and progress: display name, avatar/banner image, XP, level, rank, streak, badges, submissions, drafts, certificates, game progress.
- Security data: session records (device user agent, IP-derived key, time), audit events (sign-in, MFA changes, sessions revoked, exports, admin actions). IP addresses are stored only in hashed or truncated form in rate-limit and audit keys where implemented.
- AI conversations: messages sent to the mentor and replies, stored with the account.
- Optional MFA data: encrypted TOTP secret and hashed recovery codes, stored only if you turn on two-step verification.
- Payment data: [NONE / DESCRIBE IF ADDED LATER].

We do not sell personal data. We do not use personal data for advertising.

## Why we use it

- Provide the account, sync progress across devices, show leaderboards and certificates (contract/legitimate use).
- Keep the service secure: sign-in limits, fraud and abuse prevention, audit of admin actions (legitimate interests and legal obligations).
- Answer support requests (contract or consent).

## Who helps us run it

- Hosting and edge network: Vercel.
- Database and authentication provider: Supabase.
- AI and voice providers and web search provider, only when those features are enabled: [LIST CONFIGURED PROVIDERS].
- Email delivery provider, only when configured: [LIST PROVIDER].
- Shared cache/rate-limit store, only when configured: [LIST PROVIDER].

Each provider processes data only to provide its service. Check their data locations and transfer terms before publishing.

## Your rights

Under India's Digital Personal Data Protection Act, 2023 and (where it applies) the EU/UK GDPR, you can ask to:

- see a copy of your data (the account page has "Export my data"),
- correct your data (edit your profile or contact us),
- delete your account and data (account page "Delete account"), or withdraw consent,
- nominate a person to act for you in case of death or incapacity (DPDP),
- complain to the Data Protection Board of India or your local supervisory authority.

We answer verified requests within the time the law requires ([30 days suggested]). To use a right that is not self-service, email [PRIVACY EMAIL] from your account address.

## How long we keep data

See `docs/data-retention.md`. In short: account data stays while the account exists, then is deleted or scheduled for deletion within [30] days. Backups expire on their own schedule. Audit and security logs stay up to [180] days.

## Security

Passwords are hashed with scrypt. Sessions use signed HTTP-only cookies. Two-step verification is available. SQL grading runs in temporary schemas that roll back. Access to admin tools needs an admin role and two-step verification. No method is fully secure; report problems to [SECURITY EMAIL].

## Children

The service is not directed at children under [18 / age set by owner]. If we learn a child gave us data without valid consent, we delete it.

## Changes

We will post changes here and update the date. Material changes will be shown in the app or sent by email.
