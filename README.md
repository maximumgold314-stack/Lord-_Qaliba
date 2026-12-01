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

## Publish the full site on Render
GitHub Pages serves static files only, so its copy of the site cannot run the admin login, API, or uploads. The `render.yaml` Blueprint publishes the Node.js app and its admin dashboard together, with a persistent disk for edited content and uploaded media.

1. In Render, choose **New → Blueprint** and connect `maximumgold314-stack/Lord-_Qaliba` on the `main` branch.
2. Apply the detected `render.yaml` configuration. It uses a paid Starter web service and a 1 GB persistent disk so admin changes survive restarts and deployments.
3. Set a strong, unique `ADMIN_PASSWORD` when prompted. Render generates `SESSION_SECRET`; neither secret should be committed to the repository.
4. After the first deploy succeeds, open the Render service URL. The public website is at `/` and the admin dashboard is at `/admin`.

On its first startup, the service copies the existing site content and uploaded media to the persistent disk. The GitHub Pages URL remains a static copy; use the Render URL for the functional admin dashboard.

## Important publishing note
Adding social links lets visitors open the artist's profiles and lets you prepare posts. This starter does NOT automatically publish one upload to every social network. Each platform has its own API rules, developer app approval, permissions and tokens. Instagram, TikTok, Facebook, YouTube and X have different publishing requirements. Never paste social passwords into this website. A later integration phase can add official API connections where the artist's account and platform approvals permit it.

## Storage and backups
Locally, uploaded files are stored in `uploads/` and editable website content in `data/content.json`. The Render Blueprint stores both under `/var/data` on its persistent disk. Back up these files regularly. Production requires `ADMIN_PASSWORD` and `SESSION_SECRET`; the server refuses to start if either is missing.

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
