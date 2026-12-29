# Performance report

Measured locally on the production build (Lighthouse 13.9, headless Chromium),
home page /eg/ar, 2026-12-29. Local CPU throttling inflates mobile TBT;
re-measure on the deployed URL.

| Metric | Before mobile | After mobile | After desktop |
| --- | --- | --- | --- |
| Performance | 61 | 76 | 99 |
| Accessibility | 95 | 95 | 95 |
| Best Practices | 100 | 96 | 96 |
| SEO | 69 (demo noindex) | 100 | 100 |
| LCP | 3.6 s | 2.4 s | 0.7 s |
| CLS | 0 | 0 | 0 |
| TBT | 3160 ms | 1030 ms | 40 ms |
| FCP | 1.2 s | 1.1 s | 0.4 s |
| Total weight | 950 KiB | 669 KiB | - |

Changes: next/image everywhere (AVIF/WebP), hero priority, font weights trimmed and
English fonts not preloaded, lucide optimizePackageImports, tighter image sizes.
Remaining mobile cost is client JS (shell + store provider on every page) and fonts;
100/100 mobile is not claimed without deployed measurements.
