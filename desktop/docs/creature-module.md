# Creature atelier — initial design and roster

The Creatures module is selected in the left sidebar. It shares the local image library and immutable version workflow with Scenes, and has its own drawing guide, reference discussions and style weights.

## Drawing contract

- One adult identity per sheet, repeated in three equal cells, ordered **north (back), east (right profile), south (front)**. The supplied reference collage uses another order and multiple subjects; generation explicitly follows this single-subject contract.
- No arms, legs, feet or paws, including wild animals and monsters. Hands are omitted by default; a positive Hands feature control permits compact detached hands on humanoid pawns or humanoid monsters. No weapons, shields, quivers or ammunition. Readable heads and compact body masses carry species identity.
- The bundled character-style-sheet.png is the master style reference. Muted earthy colors, dark outer contours, selective interior lines and matte cel shading anchor every request.
- Male and female variants use restrained face, hair and silhouette changes. Base bodies are smooth sexless doll forms, with no anatomical nudity.
- Transparent PNGs, no scenery, ground, shadows, text, labels, or drawn cell borders.

## Creation and refinement

New random creature chooses pawn/wild/monster, race/species/archetype, adult gender and (for pawns) profession. The creation dialog lets the user specify any combination and leave other choices random. It has no biome control. The roster opens that dialog with a species already selected. Family filters apply to both the library and roster. **Creatures → Monsters** exposes **New monster** and **Random monster**; either stays within the monster family. Switching family clears incompatible species and profession choices.

Monsters use the same creature art guide, weights, reference learning and version workflow as pawns and wild creatures. The 20 archetypes supply their own outfit or natural features instead of a random pawn profession. Design notes can customize them. The four supplied sample collages are bundled under `resources/references/monsters/`. A matching sample is frozen into the first request for relevant archetypes as identity/material evidence only. It does not define a separate art style: prompts favor readable compact forms, earthy colors and restrained ornament, and explicitly reject sample backgrounds, collages, front-first order and limbs. Refinements and derived assets use their selected parent/source instead of resupplying those concept collages. Unmatched archetypes use the shared master reference and their written design.

Every generation freezes its prompt, structured creature specification, guide revisions, reference images and weights. Refinements can start from any earlier version. Keep/Discard, scoring, region comments, independent visual checks, automatic correction, retry, cancellation, PNG import and export reuse the established version workflow. Creature score and highlight lessons save only to the creature guide. Creature reference learning is separate from scene learning, including discussions, visual examples, confirmed preferences and guide history.

Creature style controls retain the original eight: silhouette simplicity, face detail, outline emphasis, shading depth, palette saturation, surface texture, clothing layers and ornament. New controls add **Head-to-body ratio**, **Expression intensity**, **Facial angularity**, **Eye treatment**, **Natural covering structure**, **Natural markings**, and **Material wear**. Eye treatment starts at **Current / inherit**, then offers solid dark shapes, outlined eyes with pupils, hollow sockets, pale eyes without glow, or a contained soft glow without halo or spill. A head-to-body change keeps the same adult identity, assigned compact body template, anchor and garment fit across all three views.

**Interior-line emphasis**, **Accent-color amount**, **Line cleanliness**, and **Matte color transitions** are optional signed offsets. Each starts at **Current / inherit** (zero) and has a one-click inherit action. These controls change their own named properties; outline strength, eye treatment, shading depth, face detail, material colors and fine texture remain independent. Every weight button adds or subtracts one absolute unit without bounds. Hover or focus a control to compare local samples; Escape, mouse leave, scrolling or resizing dismisses them. These previews make no provider requests. Clothing layers affect existing pawn and monster outfits only. The controls, artwork settings and learned guide remain shared by all creature families. Scene-only shadow, ground, rock and water controls are excluded.

### Per-art creature features

Nine additional controls sit under **Per-art experiments**: **Nose**, **Mouth**, **Teeth and fangs**, **Eyebrows**, **Ears**, **Hands**, **Scars**, **Tattoos** and **Waist definition**. They start at **0 · None**, including in older artwork. Zero omits the feature entirely, even if present in the parent or source. **1** draws a very subtle visible feature; larger positive integers increase prominence and definition, without an upper bound. Negative values are unavailable. Teeth require a positive Mouth value and keep species-appropriate teeth, fangs or tusks without gore. Hover or focus shows local schematic examples at 0, 1 and 6; these previews make no provider requests.

**Waist definition = 0** keeps one continuous compact body mass; upper-body clothing covers the entire outfitted body, with the waist only implied below it. Higher values allow the garment to end at a defined waist above a distinct lower abdomen and compact pelvis. There are still no legs or feet. Base bodies remain smooth sexless dolls. Hands, when enabled on humanoids, are small detached shapes without arms. Equipment-only sheets remain garment-only; feature settings may affect fit but never introduce a creature.

Feature values stay in per-version drafts, frozen requests and exports, and follow derived body, clothing and gender variants. Ordinary saves and refinement never replace global feature defaults. Score, highlight and reference learning keep feature trials out of global rules. **Export features to global Art Direction** explicitly versions the creature guide and sets all nine current values, including zeros, as defaults for future creature artwork. Existing artwork keeps its own values; repeat exports replace the managed feature section while retaining guide history. The scene guide is unaffected.

## Initial sizes

The default saved sheet is **768 × 512**, giving three 256 × 512 cells. A **1536 × 1024** option gives three 512 × 1024 cells. The current provider path generates on its existing landscape canvas; the compact version is resized on import. This produces a smaller saved asset, but does not promise lower generation cost. Test in-game readability before settling on final sprite sizes.

## Assets from a selected version

- **Draw base body:** a new pawn or monster asset, removing all clothing and equipment while preserving the source identity and body anchor.
- **Separate clothing:** choose one visible item category (headwear, torso garment/armor, cloak/mantle, apron/outer vest, or belt/pouches). Each request creates its own north/east/south sheet with transparent body regions. Repeat for other pieces. An absent source item is requested as empty cells rather than invented equipment.
- **Draw male/female variant:** a new asset with the opposite adult gender, preserving species, profession, palette and outfit. Available for wild creatures too; changes can be subtle for species with little visible dimorphism.

Each derived asset has independent version history and records the exact source version. The source art remains accessible through Open source creature. Equipment exports include the asset identity, source relationship and north/east/south frame rectangles beside the PNG and frozen prompt.

These are generated overlay candidates. A shared cell layout and requested alignment do not guarantee a pixel-perfect fit on every race or gender. Review body anchors, hair/headwear overlap, cloak occlusion and garment edges before treating a piece as interchangeable game equipment. The first module does not yet implement a runtime equipment compositor, automatic inventory detection, or automatic fitting between body templates.

## 10 pawn races

Race is separate from profession. Keep the first pass broad; hair, skin/fur/scale colors, regional clothing and additional subtypes can be supplied through design notes without multiplying roster entries.

| Race | Silhouette and identity cues |
| --- | --- |
| Human | Rounded human head, varied hair and skin tones; adaptable medieval clothing. |
| High elf | Long pointed ears, narrow face, swept hair and restrained elegant trim. |
| Wood elf | Leaf-shaped ears, earthy coloring, braided hair and woodland cloth. |
| Dwarf | Broad face, heavy brows, compact barrel body and optional substantial beard. |
| Halfling | Small rounded silhouette, curly hair, warm face and practical homespun layers. |
| Gnome | Small narrow body, prominent nose and ears, expressive brows and intricate cloth. |
| Orc | Broad jaw, small lower tusks, olive skin and a sturdy compact body. |
| Goblin | Large pointed ears, sharp nose, green skin and a small tapered body. |
| Beastfolk | Feline muzzle, upright ears, tawny fur, mane-like hair and a pawn-shaped torso. |
| Lizardfolk | Scaled head, short muzzle, small crest, earthy scales and a tapered torso. |

## 18 professions

Combat and village roles share the same adult body rules. Class identity comes from outfit, collar, headwear and materials; no weapons are needed.

| Group | Profession | Initial outfit |
| --- | --- | --- |
| Combat | Town guard | Padded gambeson, simple mail collar, plain cap and leather belt. |
| Combat | Knight | Layered plate torso, heraldic cloth and a simple open helmet. |
| Combat | Ranger | Hooded green cloak, leather jerkin and travel belt; no quiver. |
| Combat | Scout | Light leather vest, short earth-toned cloak and a practical belt. |
| Combat | Battlemage | Layered dark robes, reinforced collar and restrained arcane embroidery. |
| Combat | Cleric | Heavy cream robes, small unlettered medallion and a broad cloth collar. |
| Combat | Rogue | Close dark hood, leather tunic and a simple utility belt. |
| Combat | Barbarian | Fur mantle, rough leather torso covering and a broad belt. |
| Village | Farmer | Homespun tunic, straw hat and a plain work belt. |
| Village | Blacksmith | Soot-dark tunic, thick leather apron and a plain belt. |
| Village | Herbalist | Muted green robe, small cloth hood and herb-colored trim. |
| Village | Merchant | Layered wool tunic, soft cap and a tidy belt pouch. |
| Village | Innkeeper | Warm brown waistcoat, plain shirt and linen apron. |
| Village | Scholar | Simple long robe, soft cap and a narrow embroidered collar. |
| Village | Miner | Dusty work tunic, plain leather cap and reinforced apron. |
| Village | Tailor | Well-cut cloth tunic, short vest and a neat belt. |
| Village | Baker | Cream linen cap, flour-dusted tunic and a short apron. |
| Village | Noble | Rich muted wool, decorative collar and restrained metal fastenings. |

## 40 wild creatures

The first 25 provide familiar readable silhouettes; the final 15 extend that vocabulary into fantasy. All use the same limb-free compact-body interpretation. Winged creatures keep folded wing masses inside the body silhouette.

| # | Creature | Identity cues |
| --- | --- | --- |
| 1 | Grey wolf | Tapered canine muzzle, pointed ears, grey coat and a compact fur body. |
| 2 | Dire wolf | Broad lupine skull, heavy neck ruff and charcoal fur. |
| 3 | Red fox | Narrow muzzle, large triangular ears and russet-and-cream fur. |
| 4 | Brown bear | Rounded ears, broad snout, heavy brown fur and a bulky oval body. |
| 5 | Cave bear | Massive brow, small ears, dark shaggy pelt and a heavy body mass. |
| 6 | Wild boar | Blunt snout, short curved tusks and a bristled brown back ridge. |
| 7 | Red stag | Long deer muzzle, branching antlers, pointed ears and chestnut coat. |
| 8 | Great elk | Broad antlers, long face, pale neck ruff and a heavy compact body. |
| 9 | Mountain goat | Backward horns, narrow face, short beard and shaggy pale coat. |
| 10 | Wild horse | Long equine head, upright ears, dark mane and a compact chestnut body. |
| 11 | Aurochs | Heavy bovine head, sweeping horns and a dark shoulder hump. |
| 12 | Woolly ram | Spiral horns, blunt muzzle and a round cream wool mass. |
| 13 | Hare | Long upright ears, small muzzle and a soft brown oval body. |
| 14 | Badger | Black-and-white striped face, small ears and a dense grey coat. |
| 15 | Giant rat | Round ears, pointed muzzle, whiskers and a hunched brown body. |
| 16 | Cave bat | Large ears, small face and a compact body; folded wing shapes merge into the body. |
| 17 | Raven | Heavy black beak, glossy-matte dark feather masses and folded wings within the body. |
| 18 | Great owl | Round facial disc, small hooked beak, ear tufts and layered brown feathers. |
| 19 | Mountain eagle | Hooked beak, pale brow, ochre feathers and folded wings within the body. |
| 20 | Vulture | Bare angular head, hooked beak, pale neck ruff and dark folded feathers. |
| 21 | Giant toad | Wide mouth, high-set eyes and a squat mottled olive body. |
| 22 | Adder | Broad triangular head and a compact coiled body with muted diamond markings. |
| 23 | Marsh crocodile | Long toothed snout, raised eyes and a compact armored body ridge. |
| 24 | Ancient tortoise | Blunt beaked head and a domed weathered shell. |
| 25 | Fire salamander | Broad smooth head, black-and-ochre skin and a compact rounded body; no flames. |
| 26 | Drake | Horned reptile head, heavy neck scales and folded leathery wing masses. |
| 27 | Wyvern | Long narrow dragon muzzle, backward horns and a compact folded-wing silhouette. |
| 28 | Griffin | Eagle beak and brow, tawny neck ruff and folded feather masses. |
| 29 | Hippogriff | Equine ears blended with an avian beak and a feathered brown body. |
| 30 | Owlbear | Owl facial disc and beak above a bulky shaggy bear-shaped body. |
| 31 | Basilisk | Broad reptile head, stone-colored scales, short crown spines and alert eyes. |
| 32 | Cockatrice | Chicken-like beak and comb with a scaled neck and folded ragged feathers. |
| 33 | Manticore | Broad leonine face, dark mane, small horns and a compact tawny body. |
| 34 | Unicorn | Pale equine head, one spiral horn and a softly flowing mane. |
| 35 | Warg | Heavy canine jaw, short ears, coarse black fur and a hunched neck ridge. |
| 36 | Slime | Simple translucent-looking olive blob with a clean outer contour and matte shading. |
| 37 | Mushroom beast | Broad mushroom cap above a compact stalk-like body and simple face. |
| 38 | Thorn beast | Animal-like bark face, short thorn crown and a compact layered woody body. |
| 39 | Stone beast | Broad animal-like stone head and an oval body of a few interlocking rock planes. |
| 40 | Spectral hound | Canine silhouette with pale grey fur and hollow dark eyes; matte, without glow. |

## 20 monster archetypes

| Archetype | Main identity cues |
| --- | --- |
| Revenant | Weathered skull, pale hair, aged helmet, worn leather and fur |
| Ghoul | Gaunt pale face, pointed ears, ragged charcoal collar |
| Skeleton warrior | Bone skull, iron helmet, faded mail tabard |
| Zombie | Olive-grey skin, clouded eyes, worn tunic |
| Lich | Pale face, silver hair, dark robe, sparse bone clasps |
| Crowned wraith | Empty hood, narrow crown, compact layered shroud |
| Vampire | Pale face, small fangs, dark hair, high-collared mantle |
| Death knight | Skull face, iron crown-helmet, dark torso armor |
| Orc marauder | Olive face, tusks, hair ridge, worn torso armor |
| Cave goblin | Pointed ears, speckled head, simple hide wrap |
| Troll | Moss-green hide, blunt tusks, large selective warts |
| Ogre | Heavy brow, blunt nose, broad body, rough hide vest |
| Horned demon | Swept horns, rust-red face, dark hooded robe |
| Imp | Small adult form, curved horns, ragged hood and tunic |
| Beast demon | Goat-like skull face, ram horns, heavy mane |
| Forest spirit | Bark face, branch antlers, leaf and wood masses |
| Treant | Weathered wood face, antlers, moss and leaf torso |
| Masked horror | Aged brass mask, short horns, charcoal feather mantle |
| Gargoyle | Stone horns, bat-like ears, folded stone wing masses |
| Fungal horror | Split mushroom crown, dark face, woody stalk torso |

All follow the shared adult, no-limbs, no-weapons, transparent three-view contract. Monster records remain in the existing Creatures module and export their kind, archetype, asset, source relationships and directional metadata. Existing pawn/wild libraries require no schema conversion.

## Suggested art evaluation order

Start with a human blacksmith and ranger of both genders, a dwarf, a lizardfolk, a wolf, an owl and a drake. This exposes most likely problems early: layer alignment, facial differentiation, profile consistency, horns/ears, quadruped recognition without paws, and folded wings.

Approve a small shared set of body anchors before generating a large wardrobe. After that, consider fitting families (standard, broad, small and scaled) instead of expecting every garment to fit every body automatically. Defer youth, weapons, pose animation and additional directions until these three-view assets are reliable.

## Verification

Automated checks use mocked provider output and isolated temporary libraries. They verify the creation, persistence and refinement workflows, transparent request settings, output dimensions, source relationships, guide separation and export metadata. They do not establish live image quality, anatomical compliance, direction consistency or cross-race clothing fit. Live generated art has not been evaluated in this implementation task.

The transparent background option follows the [official OpenAI image tool documentation](https://developers.openai.com/api/docs/guides/tools-image-generation).
