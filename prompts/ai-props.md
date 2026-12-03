# AI props: prompts and licenses (Part 3)

Free tiers only. Jigme generates these on the website, downloads the files, and Claude processes them.
Claude never calls an AI 3D API.

## Which tool

| Tool | Free-tier license for what you generate | Personal website? | Verdict |
| --- | --- | --- | --- |
| **Meshy** (meshy.ai) | CC BY 4.0. Meshy's own help center and GitHub guide say free-plan models may be used, even commercially, if Meshy is credited. Their sample credit: "Model created with Meshy – CC BY 4.0 License". Free generations may be visible on Meshy. | Yes, with credit | **Use this one** |
| **Tripo** (tripo3d.ai) | Tripo's site says free-plan models are public and CC BY 4.0. Some third-party write-ups say the terms keep rights with Tripo for free users or limit them to non-commercial use. The sources conflict. | Probably, but unconfirmed | Backup only. Use it only if the terms you see when signing up clearly say CC BY 4.0. |
| **Hunyuan3D** (Tencent) | The community license excludes the EU, UK and South Korea, and covers generated outputs too, including *displaying* them there. | No: the site is visible worldwide, including the EU and UK | **Skip** |

Checked December 2026 via search; the official pages couldn't be opened from the build machine.
Before generating, take a quick look at Meshy's pricing/terms page. If the free plan is still CC BY 4.0, go ahead.
Each Meshy model we keep gets a CC BY line in `CREDITS.md`.

Free Meshy credits are limited (about 100–200 a month, with a cap on downloads), so generate in the priority order below and stop when you run out.
Anything left over gets built in Blender in Part 4.

## Settings (Meshy, Text to 3D)

- Art style: the stylized/cartoon option if offered; otherwise the default.
- Polycount: low or medium. We decimate anyway.
- Characters: turn on the **A-pose** option. It's needed for rigging to the animation skeleton.
- Texture: on, but plain colors. Claude bakes the colors to flat vertex colors.
- Download: **GLB**.
- If a "negative prompt" box exists, paste the Avoid line there. If not, leave it out.

Optional: use **Image to 3D** with `reference.png` for style only if Text to 3D results look too realistic. Text to 3D is the main route.

## Sacred text

Don't ask the AI for Tibetan script. It invents fake letters, and wrong mantras on sacred objects are disrespectful.
The prompts ask for **plain bands / a smooth face** instead, and Claude adds the correct ཨོཾ་མ་ཎི་པདྨེ་ཧཱུྃ (Om Mani Padme Hum) afterwards with the Noto Serif Tibetan font, as the site already does.

## Prompts, in priority order

Save each download as `assets/raw/ai/<file name>.glb`, or attach it in the chat and Claude will put it there.

### 1. Standing monk: `monk_standing.glb`
> Stylized low poly Tibetan Buddhist monk, standing in A-pose, full body. Chunky cute proportions: large head, compact body, short legs. Shaved head, calm simple face with small closed-line eyes, no beard. Deep maroon shamthab skirt to the ankles, sleeveless saffron-yellow shirt with thin blue trim, long maroon zen shawl wrapped over the left shoulder leaving the right arm bare. Bare simple hands, plain brown sandals. Smooth clean surfaces, solid colors, game-ready.
>
> Avoid: realistic skin detail, wrinkles, weapons, text, logos, jewelry, extra fingers.

### 2. Seated monk: `monk_seated.glb`
> Stylized low poly Tibetan Buddhist monk sitting cross-legged in meditation, hands resting in the lap. Chunky cute proportions: large head, compact body. Shaved head, calm simple face with closed eyes. Deep maroon robe and maroon zen shawl over the left shoulder, saffron-yellow sleeveless shirt with thin blue trim visible at the chest. Smooth clean surfaces, solid colors, game-ready, flat base.
>
> Avoid: realistic skin detail, wrinkles, text, cushions with patterns, extra fingers.

### 3. Large standing prayer wheel: `prayer_wheel_large.glb`
> Stylized low poly Tibetan prayer wheel house: a tall copper and gold cylinder about 2 meters high, standing upright on a vertical wooden axle inside a simple square dark-red wooden frame with a small flat roof. The cylinder has raised horizontal bands at the top and bottom and a wide smooth middle band (no lettering), with a gold lotus-petal rim. Clean faceted shapes, solid colors, game-ready.
>
> Avoid: text, letters, symbols, rust, grime, photorealism.

### 4. Butter lamp: `butter_lamp.glb`
> Stylized low poly Tibetan butter lamp: a small gold chalice with a wide shallow bowl on a short stem and a round stepped foot, filled with pale yellow butter and a single short cotton wick in the center. Simple faceted shapes, polished gold, solid colors, game-ready, no flame.
>
> Avoid: text, engravings, glass, candles, smoke.

### 5. Hand prayer wheel: `prayer_wheel_hand.glb`
> Stylized low poly Tibetan hand prayer wheel: a small gold cylinder drum with a domed cap and a finial on top, mounted on a straight wooden handle about 25 cm long, with a small round gold weight hanging from a short chain on the side of the drum. Smooth middle band on the drum with no lettering. Clean shapes, solid colors, game-ready.
>
> Avoid: text, letters, symbols, photorealism, extra handles.

### 6. Mani stone: `mani_stone.glb`
> Stylized low poly flat carved stone slab, roughly rectangular with rounded chipped edges, about 40 cm wide and 8 cm thick, slate grey-blue color with a smooth recessed panel on the front face for carving (left blank, no lettering). Faceted, solid colors, game-ready.
>
> Avoid: text, letters, moss, cracks, photorealism.

### Optional 7. Jigme's avatar: `jigme_avatar.glb`
Only if credits remain. Otherwise this stays a Blender build on the same skeleton.
> Stylized low poly hooded traveler in A-pose, full body. Chunky cute proportions: large head, compact body. A deep maroon hooded robe with a pointed hood fully shading the face, which is a dark shadow with two small glowing white eyes. A saffron-yellow scarf wrapped around the neck with one loose tail. Maroon sleeves, dark brown simple boots. Smooth clean surfaces, solid colors, game-ready.
>
> Avoid: realistic face, weapons, staff, backpack, text, logos.

## What Claude does with the files

1. Check scale and orientation; set real-world size in meters with the origin at the ground.
2. Decimate if heavy (target: props under 3k triangles, characters under 8k).
3. Bake textures to flat vertex colors in the Kora palette (maroon #7a2a22, saffron/gold #d4a23a, whitewash #f2ede4).
4. Add the correct Tibetan mantra where noted.
5. Monks (and the avatar if made): rig to the Universal Animation Library skeleton so idle, walk and sit work.
6. Render previews to `previews/` and log the CC BY credit in `CREDITS.md`.
