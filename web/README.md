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
- **Cloudflare Pages:** Same approach

Set your custom domain (e.g. pullup.app) in your host's dashboard.
