# Kora: Jigme Thupten's personal website

A browser-based, third-person, walkable Tibetan monastery that works as Jigme's personal website. Visitors explore it as Jigme, and each building holds part of his story. A plain fallback site sits alongside it.

## Goals

- Share Tibetan Buddhist culture accurately and respectfully while presenting Jigme's work.
- Load fast, run on laptops and phones, and never block someone who only wants the plain information.
- The first milestone is a small playable slice, not the whole world.

## Tech stack

- Three.js for rendering, with Rapier (`@dimforge/rapier3d-compat`) for physics and character collision.
- Vite + TypeScript. Deploy to GitHub Pages under the `jigm3` account.
- glTF/GLB models (Blender or free low-poly packs), compressed with Draco or meshopt. Keep the first-load download small and stream the rest.
- Howler.js for ambient sound (wind, bells, distant chanting) with a mute toggle.
- Controls: WASD/arrows plus sprint on desktop; an on-screen joystick on touch devices. Third-person follow camera.
- Reuse patterns from Jigme's Clinic World open-world code where helpful (joystick, movement, camera).

## Art direction

Target look: low-poly, flat-shaded stylized world at a lavender dusk, with heavy atmospheric fog. Jigme supplied a reference image (stylized hooded character running through a misty low-poly forest); match its ambience.

- **Geometry:** faceted low-poly meshes, flat shading, solid colors or vertex colors, almost no textures. Chunky, stylized foliage (tall thin poplars/junipers with blocky leaf clusters). Tibetan architecture built from simple tapered blocks.
- **Atmosphere:** strong exponential fog tinted lavender-blue (around #aab1e2) so distant mountains fade into the sky. Floating light motes. Optional subtle light shafts through the haze.
- **Sky:** gradient dome from deep periwinkle at the top (around #4f5bb4) through #9aa3dc to a pale pink-lavender horizon (around #f2dce6), with a soft, bright sun disc.
- **Lighting:** hemisphere light (cool sky, green-tinted ground) plus one warm directional sun with soft shadows (PCF soft shadows). Bake ambient occlusion in Blender for static buildings.
- **Post-processing (required for the final look):** bloom on the sun, lamp flames and character eyes; ambient occlusion (N8AO or SSAO); ACES filmic tone mapping; gentle vignette; optional subtle depth of field on distant scenery. Use pmndrs `postprocessing`.
- **Characters:** simple stylized figures with readable silhouettes. Jigme's avatar: hooded maroon robe, saffron scarf, glowing eyes, carrying a hand prayer wheel that spins while walking (refine with his real features later). Monks in maroon and saffron robes.
- **Palette anchors:** monastery whitewash #f2ede4, maroon #7a2a22, gold #d4a23a, grass #5aab59 to #67b95a, worn kora path #c2b487, mountains #535ea4 to #5e69ae with snow caps #eef0fb, foliage teal #3f9e8a and #2f8a78, prayer flag blue, white, red, green and yellow.
- **Techniques from the reference game (Omno, by Jonas Manke; source: 80.lv/articles/omno):**
  - Height fog is the key to the look. Use exponential *height* fog, not only distance fog: dense near the ground and in low areas, thinning quickly with height, with a low fog origin so a misty layer pools below the play area and in valleys. Three.js has no built-in height fog; write it with `onBeforeCompile` on the shared materials (or a post-processing depth pass) and keep the color matched to the sky horizon.
  - Sky: keep the zenith dark blue with a slow falloff so dark blue dominates; make the horizon bright so it blends into the fog and clouds.
  - Post-processing from day one, not at the end: color grading (a LUT or a lift/gamma/gain pass that pushes everything toward blue-violet with warm highlights) and subtle depth of field on distant scenery.
  - Block out the whole kora and monastery layout with big placeholder shapes and get the interactions working before swapping in final meshes, then add foliage, animals and lights.
  - Restraint: super-stylized boxy trees, a few rocks, low-poly grass. Don't over-fill the scene.
  - Characters (Jigme's avatar and monks) are low-poly but *smooth-shaded*, to contrast with the faceted, flat-shaded environment.
  - Clouds: low-poly cloud meshes with a simple noise-based vertex animation shader; higher-poly near the player, simpler and lower-detail versions farther away.
  - Animation feel: shorten or skip anticipation poses so controls respond instantly; blend idle, walk and run by speed.
- **Mood:** calm, reverent, a little magical. Ambient wind, distant bells, faint chanting.
- **Asset sources (all free):** buildings generated procedurally in Blender with Python scripts; trees, rocks and grass from free CC0 packs (Quaternius, KayKit) recolored to the palette; props from free AI tiers or built in Blender; characters from free CC0 base models restyled in Blender; animations from the Quaternius Universal Animation Library (CC0) or Mixamo (free), retargeted.

## World layout (inspired by Samye's mandala plan)

A circular outer wall with gates at the four cardinal points, a kora path just inside the wall, and a central temple standing for Mount Meru.

| Place | Position | Holds |
| --- | --- | --- |
| Main gate | East | Arrival: greeting monk, name, short bio, Wheel of Life mural, "Skip to the simple site" sign |
| Prayer wheel kora | Ring inside the wall | Timeline: spinning wheels while walking clockwise advances the story |
| Butter lamp hall | South | Projects: lighting a lamp reveals a project; Anatomy Type playable on a screen |
| Medicine hall | North | Premed path toward surgery; Tibetan medical paintings; Sowa Rigpa presented respectfully |
| Library | West | Research: scrolls for each lab, topic-level only |
| Mandala hall (central temple) | Center | Roots: family of monks and nuns, Bodh Gaya pilgrimage, photos; sand mandala on the top floor, sweeping it ends the visit |
| Debate courtyard | Open air | Community: The Tibet Fund, Columbia Neuroscience Society, earlier organizing |
| Novice classroom | Open air | Mentoring: Rokpa (past, until Sept 2026), tutoring |
| Stupa terrace | Open air | Contact: ring the bell to open email, LinkedIn, GitHub, CV |

## Core interactions

- **Prayer wheels:** spin only clockwise (as seen from above), with momentum. Drag/press to spin; a counterclockwise input slows the wheel and never reverses it.
- **Butter lamps:** walk up and interact to light one; the flame flickers and casts light; the lamp stays lit for the visit.
- **Sand mandala:** particles assemble on entry; the visitor can sweep it into a pile at the center to end the visit.
- **Bell:** ringing it opens the contact panel.
- **108-bead mala:** progress indicator in place of achievements; beads fill as the visitor discovers things.
- Interact prompts appear when near an object ("Press E / tap to spin").

## Sacred elements

Jigme is Tibetan Buddhist, and accurate sacred content is wanted. It is how the culture is shared. Place things where a real monastery would have them:

- Om Mani Padme Hum in Tibetan script on prayer wheels, mani stones along the kora, and prayer flags with the wind horse.
- Statues and thangkas in the main hall with butter lamp offerings; protector imagery at the entrance; the Wheel of Life at the gate.
- Clicking a sacred object opens a short explanation of what it is and what it means.
- Behavior rules: no combat; monks cannot be knocked over or pushed; no climbing on altars or statues; all kora movement is clockwise.
- Art sourcing: use historical (public domain) thangkas and murals, Jigme's or his family's own art, or commissioned work. Do not copy a modern artist's thangka without permission.

## Monks (ambient life)

- Walk the kora clockwise and spin wheels as they pass.
- Pairs debate in the courtyard with the traditional clap.
- Novices study, chase each other, feed a dog.
- An elder monk at the gate greets the visitor.
- Simple waypoint AI with idle animations. Dignified, never comic.

## Content (use as written; leave private details out)

- Jigme Thupten, Columbia College '28, BA in Mathematics, Computer Science and East Asian Studies. First-generation college student from the Philadelphia area, Tibetan, preparing for medical school with a goal of surgery. Fluent in Tibetan. Grew up in a Buddhist family with monks and nuns among its members.
- Research: Tishkoff Lab, University of Pennsylvania (since Sep 2026, proteomics and high-altitude adaptation); Memorial Sloan Kettering, Radiation Oncology (since Oct 2026, global oncology and cancer disparities). Topic-level descriptions only; no data or results.
- Volunteer software developer, AI in Cancer program, Columbia hematology/oncology (since Nov 2026): Clinic World, an open-world version of the Blood Work hematology teaching game.
- Projects: Anatomy Type (3D anatomy typing game, repo jigm3/Anatomy-Type); COVE at IEX Exchange (LLM pipeline that writes, scores and revises its own software tests; present as AI engineering, not market tech); medical Tibetan terminology review of Monlam AI translation models.
- Experience: Morgan Stanley, Private Wealth Management intern, Beverly Hills (Aug–Oct 2026); IEX Exchange, software engineering intern, Options; Manglovo Health (now Tessering Biosciences); Compass Real Estate; Black Legend Capital. Dates still to be filled in.
- Community: The Tibet Fund technical volunteer (since Oct 2026); Columbia Neuroscience Society, Neuromentorship Team (Harlem outreach); Rokpa board member and Head of Mentorship (until Sept 2026); earlier Tibetan community organizing.
- Placeholders still needed: Bodh Gaya story, photos, headshot, avatar, email, LinkedIn URL, CV PDF.
- Never publish: GPA, pending applications, unpitched research ideas, confidential Blood Work scripts or code, IEX code.

## Accessibility and fallback

- A visible "Skip to the simple site" link on the loading screen and in the menu at all times.
- The simple site is a fast, static, single-page version of the same content (Editorial template).
- Respect `prefers-reduced-motion`; provide a mute toggle and graphics quality settings; all panels keyboard-navigable.

## Milestones

1. **Slice:** loading screen, avatar walking with a follow camera, a short kora segment with mani stones and 3 prayer wheels, a small butter lamp hall with 4 lamps that reveal projects, 2 walking monks, skip link. Deploy to GitHub Pages.
2. Full outer wall and kora, main gate with the greeting monk, mala progress.
3. Mandala hall with the sand mandala finale, library, medicine hall.
4. Debate courtyard, classroom, stupa terrace with the bell; ambient sound.
5. Polish: lighting, performance pass on mid-range phones, simple site. Host free at jigm3.github.io (no paid custom domain).

## Budget

The whole project is $0. Use only free tools, free assets (CC0, or CC-BY with attribution logged in CREDITS.md) and free hosting. Never buy assets, use paid AI credits or paid APIs. If something is only available paid, build it in Blender or find a free alternative.

## Working style

- Build milestone 1 first and keep it playable at every step.
- Keep the first load under about 10 MB; lazy-load other areas.
- Ask Jigme before adding new sacred content or new personal details not listed here.
