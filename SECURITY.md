# Security Policy

## Scope

Gammon is a static single-page app with no backend, no accounts, and no server-side
state. All game state lives in the browser's `localStorage`. There is no user data
to breach and nothing to authenticate against.

That narrows the realistic attack surface to:

- The published site at <https://gammon.beta-site.us> and the AWS infrastructure
  that serves it (`infra/gammon-pwa.yaml`).
- Supply-chain issues in the dependency tree.
- Client-side flaws — XSS via persisted state, service-worker or cache-poisoning
  behaviour, or anything that lets a crafted `localStorage` payload execute code.

Reports outside that scope are welcome but are likely to be closed as not
applicable.

## Supported versions

Only the current release on `master`, deployed to the URL above, is supported.
Older tags receive no fixes — this is a single-developer project and there are no
maintenance branches.

## Reporting a vulnerability

Email **th@wdogsystems.com** with enough detail to reproduce the issue. A minimal
proof of concept helps more than a scanner report.

Please do not open a public issue for anything exploitable against the live site.

Expect an acknowledgement within about a week. This is a personal project worked
on in spare time, so fixes are best-effort and there is no bounty program. You are
welcome to disclose publicly once a fix ships, or after 90 days if nothing has
happened.

## Non-issues

The following are known and intentional, and are not treated as vulnerabilities:

- Game state in `localStorage` is unsigned and trivially editable. Anyone can
  hand-edit their own board or statistics. There is nothing to cheat _against_ in
  a single-player game against a local AI.
- The AI runs entirely client-side, so its evaluation logic is fully readable.
  That is by design; see `docs/extending-ai-engines.md`.
