# Task: asset pipeline + procedural Tibetan monastery

Read CLAUDE.md first. This task replaces the placeholder geometry from milestone 1 with real, consistent models in the target low-poly lavender-dusk style.

## Part 0: Check the setup

1. Run `blender --version`. If Blender isn't found, stop and tell me to install it (the latest LTS), and tell me the path to add if needed.
2. Make sure these folders exist:
   - `assets/raw/` (downloaded originals, git-ignored)
   - `assets/blender/` (.blend work files)
   - `tools/blender/` (Python scripts run with `blender --background --python`)
   - `public/models/` (final compressed GLBs the game loads)
   - `previews/` (rendered PNG previews)
3. Add `assets/raw/` to `.gitignore`. Create `CREDITS.md` to log every third-party asset: name, author, source URL, license.

## Part 1: Fix the look before adding models

Placeholder boxes with good lighting should already look close to the reference. Confirm or set up:

- pmndrs `postprocessing`: bloom (threshold so only the sun, lamp flames and eyes glow), N8AO ambient occlusion, ACES filmic tone mapping, a slight vignette.
- `renderer.outputColorSpace = SRGBColorSpace`; soft shadows (PCFSoft or VSM) from one warm directional sun; a dim, cool hemisphere fill. The faces turned away from the sun should go deep blue-violet, not grey.
- Exponential *height* fog in lavender (around #aab1e2) that matches the sky horizon color: dense at ground level and in low areas, thinning quickly with height (see the Omno techniques in CLAUDE.md). Implement with `onBeforeCompile` on materials. Plain distance fog alone is what made milestone 1 look flat.
- A gradient sky dome with a dark blue zenith, slow falloff and a bright horizon, plus a bright sun disc.
- Color grading toward blue-violet with warm highlights, and subtle depth of field on distant scenery.
- Characters smooth-shaded; environment flat-shaded.

Take a screenshot of the scene from the player's starting view, save it to `previews/`, and compare it with `reference.png` (Jigme's reference image). List the three biggest differences and fix them before moving on.

## Part 2: Fetch free assets

Characters: if the AI route in Part 3 doesn't work out, use Quaternius's free CC0 character models as a base for Jigme's avatar and the monks, restyled with robes in Blender. Rig with Mixamo (free with an Adobe account; I'll do the browser part) or Blender's built-in Rigify.

Only use assets that are CC0, or CC-BY with attribution logged in CREDITS.md. Never use "editorial only", non-commercial or no-derivatives licenses.

1. Nature: Quaternius "Stylized Nature MegaKit" and/or KayKit "Forest Nature Pack" (trees, rocks, grass, bushes). Try to download them directly from their official source or GitHub. If a download needs a browser click or a login (itch.io often does), stop, give me the exact URL, and tell me where to save the file in `assets/raw/`.
2. Animations: Quaternius Universal Animation Library (CC0). Needed: idle, walk, run, a hand gesture usable for spinning a wheel, sitting, and a clap usable for monks debating.
3. Optional: Poly Pizza for one-off props. Use its API only if I provide `POLYPIZZA_API_KEY` in `.env`.

## Part 3: AI-generated props (free tiers only)

This project is $0. No paid plans, no paid credits and no API keys that require a paid plan.

Don't call any AI 3D API yourself. Instead, write the exact prompts for me to paste into the free tier of Meshy, Tripo or Hunyuan3D on their websites, tell me which files to download into `assets/raw/ai/`, and process whatever I bring back. Before I generate anything, tell me what each free tier's license says about using its outputs (for example, whether attribution is required or whether models are made public), so we can log it in CREDITS.md. If a free tier doesn't allow use on a personal website, skip that tool.

If AI props aren't usable, model them procedurally in Blender instead (Part 4 style): they're all simple shapes.

Props to make, in low-poly style, using `reference.png` as the style reference:

- hand prayer wheel (gold cylinder on a wooden handle with a small weight on a chain)
- large standing prayer wheel (copper/gold cylinder with Tibetan script relief, wooden frame)
- butter lamp (gold chalice shape)
- mani stone (flat carved stone)
- a seated monk and a standing monk (maroon and saffron robes, stylized, no facial detail beyond simple features)

If there's no key, write the exact prompts for me to paste into the Meshy or Tripo website instead, and tell me which files to download into `assets/raw/ai/`.

## Part 4: Procedural monastery in Blender

Write `tools/blender/build_monastery.py`, run it headless, and export GLBs. It should be parametric (functions with arguments) so pieces can be reused and resized.

Real Tibetan architecture details to model:

- **Walls:** thick, whitewashed and battered, meaning they lean inward as they rise, about 6–8°. Slightly irregular corners in the low-poly style, not perfectly sharp.
- **Parapet band:** a deep maroon or red-brown band just below the roofline (traditionally made of packed twigs), about 0.8–1.2 m tall on the main temple, with a row of small round gold ornaments set along it.
- **Windows:** trapezoid black frames, wider at the bottom than at the top, around each window. Above each window, a small projecting lintel with a row of tiny protruding beam ends (painted red, green and blue), and a short pleated cloth valance hanging below the lintel (white, red and blue stripes). Windows are small on the ground floor and larger on the upper floors.
- **Roof:** flat roofs with a slight lip. On the main temple, a small gilded roof with upturned eaves on top. Gold cylindrical victory banners at the roof corners. Above the entrance on the roof edge, a golden Dharma wheel flanked by two deer.
- **Entrance:** a recessed portico with two to four red columns with simple capitals, a few steps up, maroon or red double doors with brass ring handles, and a space for a mural on the side walls.
- **Main temple scale:** about 20 m × 20 m footprint and 3 stories, about 13 m to the flat roof. Upper stories step back from the ones below.
- **Other pieces (separate GLBs):** a kora wall segment with a covered gallery of 8 prayer wheels in a row; a white stupa (square stepped base, dome, spire with rings, gold top); a small residence block for monks (2 stories, the same style); a large standing prayer wheel house (small square chapel with one big wheel inside).

Style rules:

- Low-poly, flat shading, solid colors only, no image textures except one small palette texture if needed.
- Palette from CLAUDE.md: whitewash #f2ede4, maroon #7a2a22, gold #d4a23a, black frames #1f1a17, accents red #c0392b, green #2f7d4b, blue #1d4e89.
- A small bevel (2–5 cm) on large edges so edges catch light.
- Bake ambient occlusion into vertex colors with Cycles, so corners and the bases of walls darken softly.
- Triangle budgets: main temple 6k or less, other buildings 2k or less each, stupa 1k or less, prayer wheel gallery 2k or less.
- Units in meters, origin at ground center, front facing +X (east, toward the main gate in the world layout).

Pipeline:

1. Run the script: `blender --background --python tools/blender/build_monastery.py`
2. Render previews with Eevee from 3 angles (front, three-quarter, low hero angle at dusk lighting) into `previews/`. Look at them yourself and fix anything that reads wrong (proportions, floating parts, z-fighting) before showing me.
3. Export each piece to `public/models/*.glb`, then compress with `gltf-transform` (meshopt or draco, plus dedup and prune). Report the final file sizes.

## Part 5: Make everything match

Write `tools/blender/unify_assets.py` to process the downloaded and AI assets:

- Import → recolor materials to the nearest palette color (or apply palette overrides I approve) → flat shading → decimate to budget if needed → bake AO to vertex colors → export compressed GLB.
- Trees should use the foliage teals and trunk browns from CLAUDE.md; rocks should use the blue-violet stone tones.
- Put a contact sheet of all processed assets side by side in `previews/contact-sheet.png` so I can check they look like one world.

## Part 6: Place them in the scene

Replace the placeholders in the milestone 1 scene with the new models, keep the lighting from Part 1, and save new screenshots to `previews/`. Then tell me:

- what you downloaded and its license
- what I still need to download, buy or approve
- the before-and-after screenshots
- total first-load size

## Ground rules

- Free resources only. Never buy anything, never use paid plans, paid credits or paid APIs. If something is only available paid, find a free alternative or build it in Blender.
- If a free download needs a login or a browser click, don't try to get around it: give me the link and tell me where to save the file.
- Don't use any asset whose license you can't confirm.
- Ask before adding new sacred imagery beyond what's listed here or in CLAUDE.md.
