# Portfolio site (szariity.github.io)

Szariity's personal portfolio: one polished, fast site that shows off the projects they've built. It's hosted on GitHub Pages from the `main` branch root at https://szariity.github.io.

## Goal and feel
- It should be **visually impressive, fun and interactive to explore**, not a plain list of links. Think a playful, polished experience: scroll-driven animation, smooth transitions, hover/drag interactions, and 3D or WebGL moments (Three.js is fine) where they fit the project being shown.
- Each project section should *feel* like that project. For example: glassy panels for Glass Shell, a projector/light-mapping effect for WallMap, a tabletop/dice moment for Delve, a chat-window UI for ChatDeck.
- It must still feel smooth: load quickly, keep animations at 60fps, work on phones, and respect `prefers-reduced-motion`.

## Stack
- "Static" here only means there's no server or database. GitHub Pages serves the files as-is. It can still be as interactive as we like with JS, animation libraries (e.g. GSAP) and Three.js.
- Prefer a no-build setup (plain HTML/CSS/JS with ES modules). If the site outgrows that, a Vite build that outputs to `docs/` or deploys via a GitHub Action is fine.
- Media: compress images (WebP/AVIF) and use short looping MP4/WebM clips instead of huge GIFs. Lazy-load anything below the fold.
- Preview locally with `npx serve .` and open http://localhost:3000.

## Content rules (important)
- **This repo is PUBLIC.** Never commit secrets, tokens, personal addresses or phone numbers, or the user's personal email.
- Most project repos are private. Show screenshots, clips and write-ups, never source code. ChatDeck is all rights reserved.
- Work projects (e.g. the app-packaging tool) are described generically. Never name the employer or any clients, and never show client data. (The real names are kept out of this public repo on purpose.)
- Per project: name, one-line pitch, a visual, 2–3 sentences on what it does and what was hard, the tech, and links where public.

## Candidate projects
Glass Shell (Windows shell overlay), WallMap (projection mapping), Delve (iPad tactics RPG), ChatDeck (Minecraft chat mod), MouseBridge (software KVM), Tandem / FamilyApp / Declare (iOS apps), Discord server tooling, and the app-packaging tool (work, generic).
