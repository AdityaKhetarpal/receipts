# Canon Report — Proof of Post (adityakhetarpal/receipts) — 2026-12-21

## Summary
- Sources scanned: 122 source files (scan complete, 0 skipped). That includes 1 token file (`src/app/globals.css`), 1 font setup (`src/app/layout.tsx`), 2 written docs (`AGENTS.md`, `README.md`) and 3 prior design artifacts in the project files (outside the repo). Git history is **shallow**: 54 commits, HEAD `127c256`.
- Canonical items found: 11, across colour, typography, spacing/layout and radius.
- Conflicts flagged: 3.
- Fragile (single-mention) canon: 2.
- Scope and limits: the audit covered `src/` at `origin/main` `127c256`. It did not cover `node_modules`, `public/` media or the generated example JSON. Because history is shallow, "first appeared" cells show `untraced`, and the oldest commit in the window is never given as a value's origin. Single app, not a monorepo.

## Decision register
| Finding ID | Scope | Decision status | Authority / exception | Source baseline |
| --- | --- | --- | --- | --- |
| font-family | app/all | approved | Token file plus `layout.tsx`. The blog infographics (Ember, 21 Dec) reuse it | sources.json |
| palette-core | app/all | observed | `globals.css:8-29` declares it, but no style doc names it as the standard | sources.json |
| ember-gradient | app/hero, bands | observed | `--ember` token, plus 6 hand-written copies of its stops | sources.json |
| ember-red-e8361f | app/fills, icons, Privy | unresolved | No token of its own, and it competes with `--acc-2` for the fill role | sources.json |
| success-green | app/status | unresolved | One token and two hand-coded greens | sources.json |
| muted-on-dark | app/dark and ember sections | unresolved | `--band-muted` token vs hard-coded `#ffe1cf` | sources.json |
| container-1180 | app/layout | observed | Repeated, with no token | sources.json |
| radius | app/components | observed | No radius tokens; many ad-hoc values | sources.json |
| mint-name | app/tokens | observed | Token name doesn't match its colour (comment says so) | sources.json |
| stamp-6px-168c50 | app/memo stamp | observed | One CSS rule | sources.json |

## Color
| Value | Role / decision | Lives in | First appeared | Confidence |
| --- | --- | --- | --- | --- |
| `#f5f1ec` | `--bg` "warm off-white page" | `src/app/globals.css:8`; scan file_count 3 (OG image, fx.ts) | untraced (shallow) | Explicit |
| `#141414` | `--fg` ink, and `--brand` buttons | `globals.css:13,15`; scan file_count 7 | untraced (shallow) | Explicit |
| `#5c524b` | `--muted` secondary text, "6.9:1 on --bg" | `globals.css:14`; file_count 3 | untraced (shallow) | Explicit |
| `#b3260f` | `--acc` ember text accent | `globals.css:18`; OG image | untraced (shallow) | Explicit |
| `#ff5a1f` | `--acc-2` "bright ember for fills and icons" | `globals.css:19`; file_count 6 (BrandMark, HowTimeline, ReceiptRun…) | untraced (shallow) | Conflicting (see C1) |
| `#e8361f` | (inferred) ember red: gradient stop, plus solid fills and icons | `globals.css:29,79,80,157,165,172,177,219,348`; `DemoVideo.tsx:58,63,74,79,85`; `AnswerTiles.tsx:58,66`; `HowTimeline.tsx:14,23`; `wallet/PrivyPayer.tsx:74` (Privy `accentColor`) | untraced (shallow) | Conflicting (see C1) |
| `radial-gradient(… #ff9a3d, #e8361f 42%, #1a0905 88%)` | `--ember` hero gradient | `globals.css:29`; copies of the same stops at `globals.css:79,157,165,172,177` | present by `b1d6fa0` (shallow) | Explicit (token) |
| `#0b6b34` / `#dcf3e3` | `--ok` / `--ok-bg` success | `globals.css:26`; OG image | untraced (shallow) | Conflicting (see C2) |
| `#1f8a4c` | (inferred) "live / connected" dot and tick | `HowTimeline.tsx:41`, `SiteChrome.tsx:34`, `NavBar.tsx:49` | untraced (shallow) | Conflicting (see C2) |
| `#168c50` | (inferred) Verified stamp and tick | `globals.css:312-313`, `ReceiptRun.tsx:52` | untraced (shallow) | Conflicting (see C2) |
| `#e8bfa9` | `--band-muted` "9.6:1 on --night" | `globals.css:24` | untraced (shallow) | Conflicting (see C3) |
| `#ffe1cf` | (inferred) muted text on ember/dark | `globals.css:83` (`.on-dark --muted`), `page.tsx:83,97,101,105`, `SiteChrome.tsx:77,79`, `Sections.tsx` | present by `b1d6fa0` (shallow) | Conflicting (see C3) |

## Typography
| Value | Role / decision | Lives in | First appeared | Confidence |
| --- | --- | --- | --- | --- |
| Sora (`--font-sora`) | `--font-sans`, all UI text | `src/app/layout.tsx:2,9,31`; `globals.css:56` | untraced (shallow) | Explicit |
| Geist Mono (`--font-geist-mono`) | `--font-mono`, figures and addresses | `layout.tsx:3,31`; `globals.css:57` | untraced (shallow) | Explicit |
| `15px` / `13px` / `22px` arbitrary sizes | (inferred) body-small, mono labels, sub-heads | `15px` in 10 files, `22px` in 8, `13px` in 5 (scan) | untraced (shallow) | Established by repetition (no type-scale token) |

## Spacing / Layout
| Value | Role / decision | Lives in | First appeared | Confidence |
| --- | --- | --- | --- | --- |
| `1180px` | (inferred) page container max-width | `page.tsx`, `NavBar.tsx`, `RecentChecks.tsx`, `Sections.tsx` and one more (scan file_count 5) | untraced (shallow) | Established by repetition |
| `880px` | (inferred) narrow reading column | `c/[id]/page.tsx`, `check/page.tsx`, `SiteChrome.tsx` (file_count 3) | untraced (shallow) | Established by repetition |
| `640px` | mobile breakpoint and narrow width | `globals.css:79` media query, `page.tsx`, `ReceiptsApp.tsx` (file_count 3) | untraced (shallow) | Established by repetition |
| Radius | pills `rounded-full` (33) and `999px` (14); cards `rounded-xl` (19); plus `rounded-[20px]`, `[22px]`, `[28px]`, `[36px]`, `6px`, `9px` | `grep` across `src/` (12 arbitrary `rounded-[…]` uses) | untraced (shallow) | Observed: no radius scale |

## Conflicts
- **C1 — Which red is the "fill" accent?** The token side is `globals.css:19`: `--acc-2: #ff5a1f`, documented as "bright ember for fills and icons", and used through `acc-2` classes in 4 places. The code side is `#e8361f`, hand-coded as a solid fill in `DemoVideo.tsx:63,74,85` and `AnswerTiles.tsx:66`, and as Privy's `accentColor` (`PrivyPayer.tsx:74`). In practice both ship: buttons and icons are `#ff5a1f`, while the play buttons, toggles and wallet modal are `#e8361f`. The audit makes no ruling.
- **C2 — Three greens for "OK / verified".** The token is `--ok: #0b6b34` (`globals.css:26`). The code also hand-codes `#1f8a4c` (`HowTimeline.tsx:41`, `SiteChrome.tsx:34`, `NavBar.tsx:49`) and `#168c50` (`globals.css:312-313` Verified stamp, `ReceiptRun.tsx:52`). In practice all three ship, and one "verified" meaning gets two greens on the memo and run screens.
- **C3 — Muted text on dark has two values.** The token is `--band-muted: #e8bfa9` ("9.6:1 on --night", `globals.css:24`). But `.on-dark` overrides `--muted` to `#ffe1cf` (`globals.css:83`), and `page.tsx`, `SiteChrome.tsx` and `Sections.tsx` hard-code `#ffe1cf`. In practice `#ffe1cf` wins on the ember hero (8 uses vs 1). The two may be meant for different backgrounds (night vs ember). That scope is unrecorded, so this is unresolved.

## Fragile / Single-Mention Canon
- **Verified stamp**: `2.5px solid #168c50`, `border-radius: 6px`, `rotate(-6deg)`. It lives only in `globals.css:312-313`. Its green matches no token (see C2).
- **`--mint` naming**: `globals.css:22` holds peach `#ffd2b8`, and its comment says "name kept for the shared classes". That's a leftover from an earlier palette, and it misleads anyone who reads the token name.

## Document Relevance
| Document | Status | Why | Proposed disposition |
| --- | --- | --- | --- |
| `src/app/globals.css` (`:root` tokens) | Current | The real source of truth. The contrast notes in the comments are useful | Keep. Add tokens for `#e8361f`, the radius scale and `1180px` if C1–C3 are settled |
| `AGENTS.md` | Current, no design content | Only Next.js agent boilerplate (`AGENTS.md:1-17`). Design canon is documented nowhere | Keep. Consider a short "Design standards" section or `DESIGN.md` |
| `README.md` | Current, no design content | Product and setup only (no palette or type rules found) | Keep |
| Project files `design-council-r8.md` (8 Dec) | Obsolete | Recommends the R8 "Two-tone" direction; the live site now uses the Ember palette (`--ember`, `globals.css:29`) | Supersede with a note pointing to `globals.css` |
| Project files `ux-copy-2026-12-08.md` (8 Dec) | Unverified | A copy word list, not visual canon. Not checked line by line in this audit | Re-check in a copy audit |
| Project files `writeup-2026-12-20/infographics/` (Ember, 21 Dec) | Current | They reuse `--ember`, `#b3260f`, `#ff5a1f`, Sora and Geist Mono, so blog assets match the site | Keep |
