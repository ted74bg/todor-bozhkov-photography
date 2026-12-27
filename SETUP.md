# Todor Bozhkov Photography — Cloudflare starter

A bilingual (BG/EN) dark photography portfolio with a password-protected photo manager. The site uses Cloudflare Workers static assets and an R2 bucket.

## What is included
- Responsive black-and-white portfolio design
- Bulgarian / English language switch
- Portfolio gallery with lightbox
- Admin page at `/admin.html`
- Upload JPG, PNG and WebP images (up to 15 MB each)
- Delete and reorder photographs
- Image files stored in Cloudflare R2; no third-party CMS subscription

## Before publishing
1. Create a Cloudflare account: https://dash.cloudflare.com/sign-up
2. Install Node.js LTS and Wrangler: `npm install -g wrangler`
3. In this folder, run `wrangler login`.
4. Create the R2 bucket: `wrangler r2 bucket create todor-bozhkov-photos`.
5. Set two secrets (use a unique strong password and a random secret of at least 32 characters):
   - `wrangler secret put ADMIN_PASSWORD`
   - `wrangler secret put SESSION_SECRET`
6. Deploy: `wrangler deploy`.
7. Cloudflare will provide a `workers.dev` address. Test the public site and `/admin.html`.
8. Add `todorbozhkov.com` in the Worker > Settings > Domains & Routes > Add > Custom Domain. Follow Cloudflare's DNS instructions. Register the domain separately if not already owned.

## Important configuration notes
- Keep `ADMIN_PASSWORD` and `SESSION_SECRET` private. Never put them in the `public` folder or commit them to Git.
- The admin session expires after 8 hours.
- The R2 bucket is private; images are served through the Worker. Do not enable public bucket access.
- R2 free tier currently includes 10 GB-month storage, 1 million Class A operations and 10 million Class B operations per month. Usage above free allowances can incur charges.
- Workers Free currently includes 100,000 requests per day. Cloudflare plan limits and prices can change.
- The email address in `public/index.html` is a placeholder. Replace `hello@todorbozhkov.com` with the preferred public contact email before publishing.
- The hero uses a temporary Unsplash image. Replace it with one of your own landscape photographs before launch.

## Local development
Run `wrangler dev`. Configure a local R2 binding and local secrets in `.dev.vars` (do not commit `.dev.vars`).

## Domain and cost
The Cloudflare hosting and R2 usage may remain within the free allowances for a modest portfolio. The `.com` domain is a separate annual registration and renewal charge. No exact total is guaranteed until the domain registrar checkout and expected storage/traffic are known.
