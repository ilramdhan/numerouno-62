# M1-E4-S07 signoff
Evidence: `offline-match.png` — dist/ served over http, service worker installed, context.setOffline(true), page reloaded
from cache (menu over the Warung scene renders with network off); a full match was then played to roundOver via
`tests/integration/pwa.spec.ts`. Gaps: no real browser install prompt tried (fields verified, not the UI);
arena packs are runtime-cached only after first online use; screenshot-signoff by lead pending.
