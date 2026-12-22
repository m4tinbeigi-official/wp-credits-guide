# WordPress Credits — Multilingual Student Guide

A lightweight, zero-build **GitHub Pages** learning portal and interactive checklist for **WordPress Credits** students (both **50-hour** and **150+ hour** tracks), curated by `@m4tinbeigi-official`.

## Features
- **Default English + 10 Major World Languages (11 Total):** `en` (default), `es`, `fa` (RTL), `zh`, `hi`, `ar` (RTL), `fr`, `pt`, `ru`, `de`, and `ja` — with automatic RTL/LTR switching.
- **GitHub Sign-In:**
  - **Quick GitHub Username sign-in** (saves progress & reading status locally per user, submits stage requests via pre-filled GitHub Issues).
  - **Verified GitHub Token sign-in** (verifies directly against `api.github.com/user`; enables direct Issue creation and Admin Panel writes).
  - **Optional 1-click GitHub OAuth** (set `OAUTH_PROXY_URL` in `config.js` if you deploy an OAuth proxy worker).
- **Sequential Learning Stages (Admin-Gated):** Students progress through Stages 1 → 4 one by one. Stages 2–4 stay locked until approved by the admin.
- **Study Content Library & Reader:** Built-in Markdown study guides for each stage (`data/content.json`), with reading time estimates, official resource links, and "Mark as Read" tracking.
- **Admin Panel (`@m4tinbeigi-official`):**
  - View students and unlock/step back stages.
  - Review and approve pending `[Stage Unlock Request]` GitHub Issues with one click.
  - Create, edit, and delete study modules directly in the browser and save to `data/content.json` via the GitHub Contents API (or export JSON).
- **Interactive Checklist, Track Comparison, Starter Teams, Pitfalls, Perks & Slack Intro Generator.**

## How the Zero-Backend GitHub Pages Architecture Works
1. **Student data & permissions** live in `data/students.json` inside the repository.
2. **Study guides & lessons** live in `data/content.json` inside the repository.
3. **Students** log in with GitHub, study their unlocked stage, track checklist tasks & hours (saved per GitHub username in `localStorage`), and click **Request Next Stage** to open a structured GitHub Issue (`stage-request`).
4. **Admin** logs in with their GitHub username (`ADMIN_LOGINS` in `config.js`) and a GitHub Personal Access Token with repository `contents:write` (and `issues:write` to auto-close approved requests) permission. Clicking **Approve & Unlock** or **Save to GitHub Repo** commits directly to `data/students.json` / `data/content.json`.

## Configuration
Edit `config.js` to customize:
- `REPO_OWNER` / `REPO_NAME` / `DEFAULT_BRANCH`
- `ADMIN_LOGINS` (lowercase GitHub usernames with admin access)
- `DEFAULT_LANG` (`"en"`)
- `OAUTH_PROXY_URL` (optional)
- `STAGES` and `LANGUAGES`

## Deploy on GitHub Pages
1. Push all files to the `main` branch of your public GitHub repository.
2. Go to **Repository → Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)`, then click **Save**.
4. Visit `https://m4tinbeigi-official.github.io/wp-credits-guide/`.
