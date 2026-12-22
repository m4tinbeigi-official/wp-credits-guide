# WordPress Credits — Multilingual Student Guide

A lightweight, zero-build **GitHub Pages** handbook and interactive checklist for **WordPress Credits** students (both **50-hour** and **150+ hour** tracks), curated by `@matinbeigi`.

## Features
- **Multilingual with automatic RTL/LTR switching:** Persian (`fa`), English (`en`), and Spanish (`es`) built in.
- **Interactive checklist (`50h` vs `150h+`):** Progress is saved automatically in `localStorage`.
- **Official track comparison table:** Highlights every difference between the 50-hour and 150+ hour programs.
- **Starter contribution teams:** Direct links to Polyglots, WordPress.tv, Photos, Core/Developer Track, Documentation, Training, Community, and Accessibility.
- **Real `#wpcredits` troubleshooting tips:** Prevents common pitfalls (like the `@` username error on WordPress.tv subtitle uploads, translation review bottlenecks, and 96% certificate pending status).
- **Sponsor perks & ready-to-post Slack intro generator.**

## Deploy on GitHub Pages
1. Create a new public repository on GitHub (e.g. `wp-credits-guide`).
2. Push the files in this directory to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Initial WordPress Credits multilingual student guide"
   git branch -M main
   git remote add origin https://github.com/m4tinbeigi-official/wp-credits-guide.git
   git push -u origin main
   ```
3. Go to **Repository → Settings → Pages**.
4. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)`, then click **Save**.
5. Your guide will be live at `https://m4tinbeigi-official.github.io/wp-credits-guide/`.

## Adding a New Language
1. Open `i18n.js` and copy the `en` object under a new language code (e.g. `bn`, `ro`, `id`, `it`).
2. Set `dir: "rtl"` (for RTL languages like Arabic/Persian/Urdu) or `dir: "ltr"`.
3. Add a matching button inside `.lang-switcher` in `index.html`:
   ```html
   <button type="button" class="lang-btn" data-lang="bn">বাংলা</button>
   ```
4. Commit and push — GitHub Pages updates automatically!
