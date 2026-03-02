# PullUp Landing Page

Static landing page for pullup.app.

## Local preview

```bash
# From project root, use any static server
npx serve web
# or
cd web && python -m http.server 8080
```

Then open http://localhost:3000 (serve) or http://localhost:8080 (python).

## Deploy

Before deploying, add `og-image.png` (1200×630) to the `web/` folder for Open Graph/Twitter card previews. The meta tags reference `https://pullup.app/og-image.png`.

Deploy the `web/` folder to any static host:

- **Vercel:** `vercel web`
- **Netlify:** Drag and drop the `web` folder or connect the repo
- **GitHub Pages:** Push to a branch; configure to serve from `web` directory
- **Cloudflare Pages:** See below

### Cloudflare Pages (Workaround for monorepo)

Cloudflare runs `npm install` on the repo root before build, which fails due to Expo dependency conflicts. Two options:

**Option A: Environment variable (easiest)**  
In Cloudflare Pages → Settings → Environment variables, add:
- **NPM_FLAGS** = `--legacy-peer-deps`

This lets npm install complete despite peer dependency conflicts. The build will succeed and deploy the `web` folder.

**Build settings must be:**
- Root directory: `web`
- Build command: *(empty)*
- Build output directory: `.` (dot — NOT `web`; with Root=web, output is the current dir)

**Option B: Deploy from `pages` branch (no npm)**  
Use a branch containing only the web files:

```bash
# One-time setup: create and push the pages branch
git subtree split --prefix=web -b pages
git push origin pages

# After changes to web/, update the branch:
git subtree split --prefix=web -b pages
git push origin pages --force
```

Then in Cloudflare: connect to the `pages` branch, set Root directory to `.` (or leave empty), Build command empty.

### Custom domain

Set your custom domain (e.g. pullup.app) in your host's dashboard.
