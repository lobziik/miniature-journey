# Miniature journey. Yet another PWA.

A minimal, Progressive Web App template.
I'm using it to make tiny games like things for a small kiddo with a huge engagement of AI agents.

Inside:

- **Offline support** via Service Worker (Workbox)
- **Content hashing** for automatic cache invalidation
- **Toddler protections** (wake lock, back gesture prevention, image protection)
- **Bun-based build pipeline** with fast bundling and content hashing
- **Some E2E tests** for Service Worker functionality

## Quick Start

### Prerequisites

- [Bun](https://bun.sh) 1.3 or later

### Installation

```bash
# Clone or copy this template
cd pwa-template

# Install dependencies
bun install

# Build and serve locally
bun run dev

# Open http://localhost:3000
```

## Commands

| Command            | Description                   |
|--------------------|-------------------------------|
| `bun run dev`      | Build + serve locally         |
| `bun run build`    | Production build to `dist/`   |
| `bun run serve`    | Serve `dist/` on port 3000    |
| `bun run check`    | TypeScript + Biome validation |
| `bun run test:e2e` | Run Playwright E2E tests      |
| `bun run lint:fix` | Auto-fix lint issues          |
| `bun run format`   | Auto-format code              |

## Project Structure

```
pwa-template/
├── package.json              # Dependencies and scripts
├── tsconfig.json             # TypeScript config (strict mode)
├── biome.json                # Linting and formatting rules
├── playwright.config.ts      # E2E test configuration
│
├── scripts/
│   ├── build.ts              # Build pipeline (bundle, hash, SW generation)
│   └── serve.ts              # Development server
│
├── src/
│   ├── index.html            # HTML template with {{placeholders}}
│   ├── styles.css            # PWA-optimized styles
│   ├── main.ts               # App entry point
│   │
│   ├── sw/                   # Service Worker module
│   │   ├── sw.ts             # SW with Workbox caching strategies
│   │   ├── client.ts         # SW registration and version polling
│   │   ├── types.ts          # Shared types for SW communication
│   │   └── index.ts          # Public exports
│   │
│   └── locks/                # Toddler protections
│       ├── back-gesture.ts   # Prevent swipe-back navigation
│       ├── wake-lock.ts      # Keep screen awake
│       ├── image-protection.ts # Disable context menu on images
│       └── index.ts          # Public exports
│
├── public/
│   ├── manifest.webmanifest  # PWA manifest
│   └── precache/             # Assets cached at install time
│       ├── icons/            # PWA icons (192, 512, 32)
│       └── images/           # Demo image (hello.png)
│
└── tests/                    # E2E tests
    ├── fixtures.ts           # Test utilities (waitForSW, cache helpers)
    ├── global-setup.ts       # Build before tests
    ├── sw-lifecycle.spec.ts  # SW registration tests
    ├── offline.spec.ts       # Offline functionality tests
    ├── precache.spec.ts      # Precaching verification tests
    └── cache-invalidation.spec.ts # Cache update tests
```

## Architecture

### Build Pipeline (`scripts/build.ts`)

1. **Clean** - Remove old `dist/` directory
2. **Copy** - Copy `public/` assets to `dist/`
3. **Bundle** - Build TypeScript with Bun, output `main.[hash].js`
4. **Hash CSS** - Copy CSS with content hash: `styles.[hash].css`
5. **Generate HTML** - Replace `{{placeholders}}` with hashed filenames
6. **Generate SW** - Inject precache manifest into Service Worker
7. **Generate version.json** - For remote cache invalidation

### Service Worker Strategy

**Precached assets** (installed with SW, available offline immediately):

- Everything in `public/precache/` directory
- `index.html`, hashed JS/CSS, `manifest.webmanifest`

**Runtime-cached assets** (cached on first request):

- Images: Cache-first, 30 days, max 50 entries
- Fonts: Cache-first, 1 year, max 10 entries
- Audio: Cache-first, 30 days, max 50 entries

**Never cached:**

- `version.json` - Always fetches fresh for remote invalidation

**Navigation:**

- Network-first with 3s timeout
- Falls back to cached `index.html` for SPA routing

### Cache Invalidation

**Per-file content hashing:**

- Each precached asset gets its own MD5 hash as revision
- Changing one file only invalidates that file's cache entry

**Remote cache invalidation:**

- `version.json` is fetched every 5 minutes (when tab visible)
- Set `forceRefresh: true` to force all users to clear caches
- `FORCE_CLEAR_CACHES` message to SW for emergency clearing

### Device Protections (`src/locks/`)

| Protection       | Purpose                                 | Usage                 |
|------------------|-----------------------------------------|-----------------------|
| Back gesture     | Prevent swipe-back on screen edges      | Auto-initialized      |
| Image protection | Disable context menu and drag on images | Auto-initialized      |
| Wake lock        | Keep screen awake                       | Requires user gesture |

## Customization Guide

### Changing Branding

1. **Manifest** (`public/manifest.webmanifest`):
    - Update `name`, `short_name`, `description`
    - Change `theme_color` and `background_color`

2. **Icons** (`public/precache/icons/`):
    - Replace with your icons (192x192, 512x512, 32x32)
    - Icons should be square PNG files

3. **HTML** (`src/index.html`):
    - Update `<title>` and `apple-mobile-web-app-title`
    - Change theme-color meta tag

4. **Styles** (`src/styles.css`):
    - Update colors in `body` and `.splash`

### Adding Precached Assets

Place files in `public/precache/` directory:

- Supports nested directories
- Automatically added to SW manifest at build time
- Available offline immediately after SW installation

```
public/precache/
├── icons/        # PWA icons
├── images/       # Critical images
├── sounds/       # Critical audio
└── fonts/        # Custom fonts
```

### Adding Runtime-Cached Assets

Place files anywhere else in `public/`:

- Cached on first request
- Subject to expiration and entry limits
- Good for non-critical assets

### Adding Orientation Lock

This template uses `orientation: "any"`. To add orientation lock:

1. Create `src/locks/orientation.ts`:

```typescript
export async function lockOrientation(): Promise<void> {
    try {
        await screen.orientation.lock("landscape");
    } catch (e) {
        console.warn("Orientation lock not supported:", e);
    }
}
```

2. Export from `src/locks/index.ts`:

```typescript
export {lockOrientation} from "./orientation";
```

3. Call from splash dismiss handler in `main.ts`

4. Update `manifest.webmanifest`:

```json
"orientation": "landscape"
```

## Testing

### Running Tests

```bash
# Run all E2E tests
bun run test:e2e

# Run with UI
bunx playwright test --ui

# Run specific test file
bunx playwright test sw-lifecycle
```

### Test Coverage

| Test File                    | What It Tests                                   |
|------------------------------|-------------------------------------------------|
| `sw-lifecycle.spec.ts`       | SW registration, activation, persistence        |
| `offline.spec.ts`            | Offline page load, CSS, JS, navigation fallback |
| `precache.spec.ts`           | App shell caching, icons, demo image            |
| `cache-invalidation.spec.ts` | Hash changes, version.json, FORCE_CLEAR_CACHES  |

### Testing Notes

- Tests use Chromium only (SW support)
- Tests run sequentially for SW state isolation
- 3-second timeout for SW operations
- Global setup builds project before tests

## Deployment

### Static Hosting

Build and deploy the `dist/` folder to any static host:

```bash
bun run build
# Deploy dist/ to Netlify, Vercel, GitHub Pages, etc.
```

### HTTPS Requirement

Service Workers require HTTPS in production. Most hosting platforms provide this automatically.

**Exceptions:**

- `localhost` works without HTTPS (for development)
- `127.0.0.1` works without HTTPS

### Cache Headers

For optimal caching, configure your server:

```
# Hashed assets (immutable)
/main.*.js    Cache-Control: public, max-age=31536000, immutable
/styles.*.css Cache-Control: public, max-age=31536000, immutable

# Non-hashed assets
/sw.js        Cache-Control: no-cache
/version.json Cache-Control: no-store

# HTML
/index.html   Cache-Control: no-cache
```

## Troubleshooting

### Cache Not Updating

1. **Hard refresh**: Cmd+Shift+R (Mac) or Ctrl+Shift+R (Windows)
2. **Clear site data**: DevTools → Application → Clear Storage
3. **Force clear via code**: Call `clearAllCachesAndReload()` from console

### SW Not Registering

1. Check HTTPS (required in production)
2. Check DevTools → Application → Service Workers for errors
3. Verify `sw.js` exists in `dist/`
4. Check browser console for registration errors

### Tests Failing

1. Ensure `bun install` has been run
2. Run `bun run build` before tests
3. Check if port 3000 is available
4. Install Playwright browsers: `bunx playwright install`

## License

MIT

---

Built with [Bun](https://bun.sh) and [Workbox](https://developer.chrome.com/docs/workbox)
