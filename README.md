# Lord Qaliba Official Website + Backend

This version adds a private content dashboard and a small Node.js backend.

## What you can manage
- Edit the artist biography.
- Upload a logo (PNG with transparent background is recommended).
- Upload photos, music videos and audio to the public visual archive.
- Save social profile links: YouTube, YouTube Topic, Instagram, TikTok, Facebook, X, Spotify, Apple Music and Audiomack.
- Add releases with listening links and post captions.
- Prepare a copy-ready caption for sharing a release.

## Run on Windows
1. Install Node.js LTS from https://nodejs.org/ if it is not already installed.
2. Extract this ZIP.
3. Open the extracted `Lord-Qaliba-Backend` folder in VS Code.
4. In VS Code choose Terminal -> New Terminal. Confirm the terminal is inside this folder (the same folder as `package.json`).
5. Run `npm install`.
6. Copy `.env.example` and rename the copy to `.env`.
7. Open `.env`. Change `ADMIN_PASSWORD` to a strong password you have not used elsewhere. Change `SESSION_SECRET` to a long random value. Do not share this file.
8. Run `npm start`.
9. Open the public website at http://localhost:3000 and the admin dashboard at http://localhost:3000/admin.
10. Sign in with username `admin` and the password you set in `.env`.

## Publish the full site for free
GitHub Pages serves static files only. The `render.yaml` Blueprint runs the Node.js website and admin on Render Free, while Supabase Free stores content and uploads persistently. Render's free service may sleep when idle, so the first visit after inactivity can take longer.

1. Create a Supabase project on its free plan.
2. In Supabase **SQL Editor**, run the schema in [`supabase/schema.sql`](./supabase/schema.sql).
3. In Render, choose **New → Blueprint** and connect `maximumgold314-stack/Lord-_Qaliba` on the `main` branch.
4. When prompted, set a unique `ADMIN_PASSWORD`, and provide the Supabase project URL and server-only service role key. Render generates `SESSION_SECRET`. Never put the service role key in frontend code or commit it.
5. Apply the Blueprint and wait for the deployment. The first startup creates a public `site-uploads` bucket and imports the current site content and media to Supabase.
6. Open the Render service URL. The website is at `/`; the admin dashboard is at `/admin`.

The GitHub Pages URL remains a static copy; use the Render URL for the working backend and admin. Supabase's free tier has storage and usage limits that may change.

## Important publishing note
Adding social links lets visitors open the artist's profiles and lets you prepare posts. This starter does NOT automatically publish one upload to every social network. Each platform has its own API rules, developer app approval, permissions and tokens. Instagram, TikTok, Facebook, YouTube and X have different publishing requirements. Never paste social passwords into this website. A later integration phase can add official API connections where the artist's account and platform approvals permit it.

## Storage and backups
Without Supabase settings, local uploads are stored in `uploads/` and content in `data/content.json`. When Supabase is configured, content is stored in the `site_content` table and uploaded media in the `site-uploads` Storage bucket. Back up both regularly. Production requires `ADMIN_PASSWORD`, `SESSION_SECRET`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`; the server refuses to start if any are missing.

## Existing social channels
- Lord Qaliba: https://www.youtube.com/@lordqaliba9433
- Lord Qaliba – Topic: https://www.youtube.com/channel/UC3v14sHPndl4SMOxycYrjUQ
- Audiomack: https://audiomack.com/lordqaliba


## Visual redesign
The public website now uses a reggae-inspired editorial direction: deep charcoal/forest tones, warm gold and green accents, oversized condensed headings, image-led sections, and a music-first layout. It takes broad inspiration from the content structure of modern artist websites, while retaining Lord Qaliba's own name, content, images, and identity.
\n## Merch store\nUse Admin dashboard → Merch store to add product names, descriptions, prices, image URLs, and external shop/order links. Products appear on the public Merch page at `/merch.html`. This starter links customers to your chosen shop/payment provider; it does not process payments itself.\n
### Uploading merchandise pictures
In Admin → Merch store, use **Upload product picture** to choose a JPG, PNG, WEBP, or GIF from your computer. The server stores it in `uploads/` and uses that uploaded image on the public Merch page. An external image URL remains optional. Keep the `uploads/` folder when backing up the site.

## Updated visual design
The public pages now use an original cinematic black, ivory and crimson artist-site style, with the supplied Lord Qaliba portrait as a full-page background image. The photo is stored at `public/images/lord-qaliba-background.jpg`. Keep this file when deploying or backing up the website.
