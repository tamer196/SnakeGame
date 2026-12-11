# Design assets (PORT-49)

UI direction for the web build polish (PORT-18). Spec: Paca Docs › 04 Design › UX Spec — Neon Serpent.

`prototype/index.html` shows the target look in the 1280×720 design space: loading states (`#boot` in `web/index.html`), menu focus ring, title-screen and pause-menu links to the portfolio and the code, pause overlay with sound control, HUD sound/pause buttons, touch coach line and reduced motion. It is a static mock: the game draws its menus with Pixi.

View locally: `docker run --rm -p 4500:80 -v "$PWD/design:/usr/share/nginx/html:ro" nginx:1.27-alpine` → http://localhost:4500/prototype/
