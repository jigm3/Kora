# Kora

Jigme Thupten's personal website: a small, walkable Tibetan monastery in the browser, with a plain [simple site](public/simple/index.html) one click away.

This is **milestone 1, the playable slice**: a loading screen, Jigme walking with a follow camera, a short stretch of the kora from the east gate to the south with mani stones and three prayer wheels, a butter lamp hall with four lamps that each reveal a project, two monks walking the kora, and a "Skip to the simple site" link that is always visible.

## Run it

```bash
npm install
npm run dev
```

`npm run build` type-checks and writes the static site to `dist/`. Pushing to `main` deploys it to GitHub Pages through `.github/workflows/deploy.yml` (in the repo, set Settings → Pages → Source to "GitHub Actions").

## Controls

- WASD or arrow keys to walk, Shift to hurry, drag to look, scroll to zoom.
- `E` to interact (hold it to keep a wheel turning), `I` to read about a nearby sacred object.
- Touch: joystick to walk, drag to look, on-screen buttons to interact.
- Drag across a prayer wheel to spin it. It only turns clockwise; dragging the other way slows it.

## Layout of the code

| File | What it does |
| --- | --- |
| `src/content.ts` | All visitor-facing text: bio, projects, sacred-object explanations |
| `src/layout.ts` | World positions and the direction conventions (north = −Z; clockwise = angle increasing) |
| `src/world/*` | Sky, mountains, wall, path, mani wall, prayer wheels, lamp hall, prayer flags |
| `src/player.ts`, `src/followCamera.ts`, `src/input.ts` | Rapier character controller, third-person camera, keyboard/touch input |
| `src/monks.ts`, `src/characters.ts` | Monks walking the kora clockwise; procedural placeholder figures |
| `public/simple/` | The fast static fallback site |

## Placeholders and to-dos

- Avatar and monks are simple procedural figures until real models exist.
- Prayer flags are plain colors in the traditional order; the wind horse print still needs public-domain woodblock art.
- Email, LinkedIn, CV, headshot and photos are not added yet. The simple site will move to the Editorial template in milestone 5.
- No sound yet (milestone 4), so there is no mute toggle yet.
