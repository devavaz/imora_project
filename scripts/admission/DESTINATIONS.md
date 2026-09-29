# Destination plates — the image brief

> **Superseded 2026-09-29.** The shelf is now one painted set: soft gouache,
> golden-hour light from the upper left, generated as a single ChatGPT series
> (1536 × 1024 transparent PNG, subject on the bottom 60%, top 40% empty) and
> built with `build-destination-plates.mjs`. The card sky is a shared
> golden-hour gradient (`scene-tones.ts`), not the flag wash described below,
> and the primers have plates of their own (`foundation`, `application-path`).
> The rest of this brief records the earlier flat, flag-coloured set.

Thirty **transparent PNGs**, one per `/admission` destination. Each is three
things standing together — the country's **flag**, its **landmark**, and **one
more thing worth knowing it for** — cut out, with no background of any kind,
and painted in that flag's own colours and no others.

Three, because a landmark alone is a postcard. A flag beside it says which
country without the reader having to recognise the building, and the third
object is the one that makes a student stop: Türkiye is Hagia Sophia *and a
tulip glass of çay*, Lithuania is Gediminas Tower *and a basketball*, Sweden is
the City Hall tower *and a Dala horse*. Two of those three are things you could
not get from a map.

That is the whole difference between these and the course covers, and it is
worth stating before anything else. A course plate (`scripts/courses/
build-cover-plates.mjs`) is the *entire board* — it arrives carrying its own
ground, its own light and its own edges, and the build script has to measure
what came back before it dares set type on it. A destination plate is only the
**subject**. The sky behind it and the sun beside it are generated in code from
the country's own flag accent (`src/lib/admission/scene-tones.ts`), on every
card, identically.

The card is a 3:4 board printed in its country's own colour: **strongest at the
top**, where the name is set large in a darkened version of the same hue, and
fading to a pale hint of the flag's *second* colour at the foot, where your
group stands. No plate, no scrim, no veil, and no sun — that was one amber disc
in the same corner of all thirty cards, and once the plates arrived it was
landing on the artwork as often as beside it.

Two things follow for the artwork. The foot of the card is nearly white on
purpose, so **the plate is the saturated thing on the card** — do not fight it
with a pale illustration. And the top third is the strongest colour on the
card, which is where the title is, so nothing in the drawing belongs up there.

Three things follow, and they are the reasons to do it this way:

1. **The series holds.** Thirty separately generated pictures cannot agree on a
   horizon height, a light direction or a sky colour, and a wall of thirty that
   disagree reads as output rather than as a series — the exact failure the
   course shelf spent a rewrite escaping. Thirty subjects standing on one
   generated sky have nothing left to disagree about.
2. **The contrast guarantee survives.** The title is set in `deep` on `sky1`,
   both derived from the flag, and no illustration can move either.
   `src/lib/admission/scene-tones.test.ts` holds that pair — and `deep` on
   `sky2`, since the title block runs down into the gradient — to 4.5:1 for
   every country in the registry. The worst is Hong Kong at 5.43:1. No plate
   can ship a title nobody can read, and none of the veil machinery the course
   shelf needs exists here at all.
3. **They land one at a time.** A country with no plate keeps its drawn scene
   (`src/components/admission/destination-art.tsx`), which is built to the same
   geometry. Nine plates in, the shelf looks like a series, not like a job
   half done.

## The format

| | |
|---|---|
| File | **PNG with alpha.** Not JPEG, not "white background", not a PNG of a framed picture. |
| Size | 1536 × 1024 or larger. Downsized to fit **720 × 460** on build — the widest any screen actually paints — and encoded as AVIF plus a WebP fallback. |
| Background | **Fully transparent.** No sky, no ground, no shadow, no vignette, no frame, no card. |
| Subject | One landmark, complete, front elevation, eye level. |
| Margin | ~6% of clear pixels all round, so nothing is clipped. The build trims it off. |
| Text | None. No lettering, no signage, no watermark, no country name. |
| Also none of | People, vehicles, birds, clouds, trees in the foreground, borders, drop shadows, reflections. |

**The base sits flat on the bottom of the drawing.** Every subject stands on
the bottom edge of the card itself — there is no ground drawn under it, because
the card's own edge is the ground. A plate drawn hovering, tilted, or standing
on its own little patch of grass breaks that on one card out of thirty, which
is the one everybody notices.

## The style

Flat vector travel poster. Bold geometric shapes, three or four flat colour
areas plus one warm cream (`#FBEDCB`) for windows, arches and snow — that cream
is shared by all thirty and is what makes lit openings read as one system.
No gradients, no texture, no photographic detail, no line-art outlines.

**Draw it dark.** The generated sky behind the subject is a pale wash of the
country's accent, and the title above it is set in the deep tone, so the plate
has to belong to the dark half of that pairing. Aim for tones at or below the
accent's own lightness; a pale or pastel landmark disappears into its own sky
and leaves the card looking like type on an empty gradient.

**Leave the top of the frame alone.** The subject occupies the lower part of
the card and the title occupies the top. A spire drawn tall and thin is fine —
that is what `--height` is for — but nothing should spread across the top of
the drawing, because that is where the country's name goes.

The test that matters: **is the silhouette still that landmark at 360 pixels
wide?** That is the size the card actually renders. Detail below that is spend
with no return, and the model will happily give you as much of it as you ask
for.

## The prompt

Each row's filled-in version is in the brief page; this is the shape.
`{FLAG COLOURS}` is that country's exact palette, listed in the table below.

```
Flat vector travel-poster illustration: three objects standing together on one
invisible ground line — the flag of {COUNTRY}, {LANDMARK}, and {THE SECOND THING}.

Left to right: the flag on a short staff, gently waving, about 45% the height of
the landmark; the landmark in the centre, the tallest of the three; {THE SECOND
THING} in front on the right, about 35% the landmark's height. They overlap
slightly so the three read as one group, wider than it is tall, and every one of
them sits flat on the bottom edge of the image.

Colour: the flag's own colours and no others — {FLAG COLOURS} — plus warm cream
#FBEDCB for windows, arches and highlights. Flat areas only: no gradients, no
texture, no outlines, no shading.

Transparent background. PNG with alpha: no sky, no ground, no shadow, no frame,
nothing at all behind the objects.
Front elevation, eye level, no perspective vanishing point.
Roughly 6% clear margin on all four sides.
Bold silhouettes — each object still recognisable at 360 pixels wide.
No text, no lettering, no numbers, no people, no logos, no border, no drop shadow,
no reflection.
```

**The colour line is the one that ties the plate to the card.** The card's sky
fades from the flag's first colour into its second (`accent` and `wash` in
`src/components/admission/country-meta.ts`), and the title is set in a darkened
`accent`. A plate painted from the same list sits on that sky as though it were
printed there; a plate painted from anything else is a sticker.

**Three objects, not four.** A fourth turns the composition into a souvenir
shelf, and at 266 px of card width nothing in it is legible.

## Building one

```bash
npm run admission:plates -- ~/Desktop/italy.png --country=it
npm run admission:plates -- ~/Desktop/moher.png --country=ie --height=0.55
npm run admission:plates -- --all --from=~/Desktop      # after a constant moves
```

It trims the artwork to its own ink, sizes it, encodes it **twice — AVIF and
WebP** — and writes the country's entry in
`src/data/admission/destination-plates.json`. The card reads that file; nothing
else has to be touched.

**Both formats, because AVIF wins here and does not elsewhere.** Measured over
four plates at output size, AVIF is **60% of the WebP** (Italy: 17.6KB against
29.1KB). `CLAUDE.md` records the opposite for the course covers — AVIF at 98%
of WebP, not worth the trouble — and both findings are right: a course plate is
*texture*, which no codec can cheapen, while a destination plate is flat colour
with clean edges, which is exactly AVIF's best case. The WebP stays as the
`<img src>`, so a browser that cannot read AVIF still gets a card.

**The output size is measured off the grid, not guessed.** `/admission` is a
`max-w-[1200px]` shell on `grid-cols-2 md:grid-cols-3 lg:grid-cols-4`, so the
widest a plate is ever painted is 656 device px — a 768px tablet, three across,
at DPR 3. Output caps at **720 x 460**. It was 900 x 620, which is 1.4x more
pixel than any screen asks for, on a decode the cheapest phone pays for.

Twenty-eight plates come to **580KB of AVIF**, and only the first row is
fetched eagerly: a first paint costs four plates, about 84KB. Everything below
stays `loading="lazy"`, so thirty plates never decode at once.

**Do not "optimise" the source PNGs with sharp.** Re-encoding through it is not
lossless — measured on `italia.png`, 236,783 pixels come back with a different
alpha and 483,467 *visible* pixels with different RGB, up to a full 255 off.
Palette quantisation is smaller again (27KB against 321KB) and bands every
anti-aliased edge in the artwork. If the sources ever need shrinking, use a
real lossless PNG optimiser (`oxipng`, `zopflipng`) that rewrites the stream
without decoding it. And remember what they are: rebuild inputs. Nothing in
that folder is ever served to anybody.

**It refuses a source that is not a cut-out.** An image model asked for a PNG
will quite often return a picture with a background, and pasted onto a
generated sky that lands as a hard rectangle in the middle of the poster. The
script counts fully-transparent pixels and fails below 4%, which is the cheap
place to catch it. `--force` overrides, for the rare plate that really is that
solid.

`--height` is how much of the scene's height the subject fills — the column in
the table. It is a decision, not a measurement: a tower wants nearly the whole
frame, and a cliff line or an opera house wants half of it or it reads as
looming rather than as a horizon.

## The thirty-four

A ↻ marks a plate already in the app that predates this brief — it is the
landmark alone, with no flag and no second object, so it wants re-generating to
match the rest. Every `--height` here is a starting point: a
three-object group is *wide*, so it is usually the card's width that binds and
the figure barely matters. Build it, look at it beside its neighbours, adjust,
build again.

That gap is worth knowing before you build the first one. A drawn scene fills
its 16:10 frame *including its own sky*, so a landmark occupying three quarters
of that frame is 0.75. A plate is trimmed to its ink, so the same landmark at
0.75 renders three quarters as tall as the frame and correspondingly narrow —
Germany came out at half the card's width and looked like a different series
until it went from 0.62 to 0.92. Build it, look at it beside its neighbours,
raise it, build again; the run takes a second and the registry records the
answer.

| Code | Destination | Flag | `--height` | Landmark | And |
|---|---|---|---|---|---|
| `foundation` | Tanlashdan oldin ↻ | `#4A6D8C` `#FBEDCB` `#1F3242` | `0.70` | A mariner's compass rose | an open passport and a folded map |
| `it` | Italy ↻ | `#008C45` `#FFFFFF` `#CD212A` | `0.75` | The Colosseum | a Vespa scooter parked in front of it |
| `ch` | Switzerland ↻ | `#D52B1E` `#FFFFFF` | `0.80` | The Matterhorn | an open pocket watch on a chain |
| `de` | Germany ↻ | `#000000` `#DD0000` `#FFCE00` | `0.80` | The Brandenburg Gate | a soft pretzel |
| `gb` | United Kingdom ↻ | `#012169` `#FFFFFF` `#C8102E` | `0.85` | Elizabeth Tower — Big Ben | a red double-decker bus |
| `kr` | South Korea ↻ | `#FFFFFF` `#CD2E3A` `#0047A0` `#000000` | `0.85` | N Seoul Tower | a stone bowl of bibimbap with chopsticks laid across it |
| `tr` | Türkiye ↻ | `#E30A17` `#FFFFFF` | `0.78` | Hagia Sophia | a tulip-shaped Turkish tea glass on its saucer |
| `us` | United States ↻ | `#B31942` `#FFFFFF` `#0A3161` | `0.85` | The Statue of Liberty | a yellow taxi |
| `ca` | Canada | `#D80621` `#FFFFFF` | `0.88` | The CN Tower | a jug of maple syrup |
| `au` | Australia ↻ | `#00247D` `#FFFFFF` `#C8102E` | `0.70` | Sydney Opera House | a kangaroo mid-hop |
| `at` | Austria ↻ | `#ED2939` `#FFFFFF` | `0.88` | St Stephen's Cathedral, Vienna | a violin resting on its bow |
| `pl` | Poland ↻ | `#FFFFFF` `#DC143C` | `0.88` | The Palace of Culture and Science, Warsaw | a white stork standing on one leg |
| `hu` | Hungary | `#CD2A3E` `#FFFFFF` `#436F4D` | `0.75` | The Hungarian Parliament | a bowl of goulash beside two red paprika pods |
| `cn` | China | `#DE2910` `#FFDE00` | `0.78` | The Temple of Heaven | a giant panda sitting with a bamboo stem |
| `jp` | Japan | `#FFFFFF` `#BC002D` | `0.78` | Mount Fuji with a torii gate at its foot | a sprig of cherry blossom |
| `nl` | Netherlands | `#AE1C28` `#FFFFFF` `#21468B` | `0.80` | A Dutch polder windmill | a bunch of tulips |
| `fr` | France | `#002395` `#FFFFFF` `#ED2939` | `0.88` | The Eiffel Tower | a baguette leaning against a croissant |
| `es` | Spain | `#AA151B` `#F1BF00` | `0.85` | The spires of the Sagrada Família | a flamenco guitar |
| `ie` | Ireland | `#169B62` `#FFFFFF` `#FF883E` | `0.70` | The Cliffs of Moher with O'Brien's Tower on the headland | a Celtic harp |
| `cz` | Czechia | `#FFFFFF` `#D7141A` `#11457E` | `0.85` | The Old Town bridge tower of Charles Bridge | a tall glass of pilsner |
| `lv` | Latvia | `#9E3039` `#FFFFFF` | `0.85` | The House of the Blackheads, Riga | a pair of patterned Latvian mittens |
| `lt` | Lithuania | `#FDB913` `#006A44` `#C1272D` | `0.78` | Gediminas Tower, Vilnius | a basketball |
| `ae` | United Arab Emirates | `#FF0000` `#00732F` `#FFFFFF` `#000000` | `0.92` | The Burj Khalifa | a camel standing beside it |
| `no` | Norway | `#BA0C2F` `#FFFFFF` `#00205B` | `0.80` | A Norwegian stave church | a Viking longship |
| `se` | Sweden | `#006AA7` `#FECC00` | `0.85` | Stockholm City Hall's tower | a Dala horse |
| `hk` | Hong Kong | `#DE2910` `#FFFFFF` | `0.85` | The Bank of China Tower among the harbour towers | a stacked bamboo dim sum steamer |
| `tw` | Taiwan | `#FE0000` `#000095` `#FFFFFF` | `0.90` | Taipei 101 | a cup of bubble tea with a wide straw |
| `nz` | New Zealand | `#00247D` `#FFFFFF` `#CC142B` | `0.88` | Auckland's Sky Tower | a kiwi bird |
| `fi` | Finland | `#FFFFFF` `#003580` | `0.78` | Helsinki Cathedral | a wooden sauna bucket with its ladle |
| `my` | Malaysia | `#CC0001` `#FFFFFF` `#010066` `#FFCC00` | `0.88` | The Petronas Twin Towers and their skybridge | a hibiscus flower |
| `sg` | Singapore | `#ED2939` `#FFFFFF` | `0.80` | Marina Bay Sands — three towers under one skypark | the Merlion, spouting |
| `dk` | Denmark | `#C8102E` `#FFFFFF` | `0.82` | Rosenborg Castle, Copenhagen | a Viking longship under sail |
| `be` | Belgium | `#000000` `#FFD100` `#FF0F21` | `0.82` | The Atomium, Brussels | a Belgian waffle |
| `sa` | Saudi Arabia | `#006C35` `#FFFFFF` | `0.90` | The Kingdom Centre, Riyadh | a dallah coffee pot |

The primer (`foundation`) is the one plate that is not a place: it is the card
for "before you choose", so it gets an instrument rather than a landmark.

**Canada took two goes, and that is the guard working.** `toronto.png` came
back on a flat grey ground with no alpha channel at all and the build refused
it; the card kept its drawn CN Tower until a cut-out replaced it, which is the
whole point of the fallback. **Austria and Hungary are the two still drawn.**
Nothing is wrong with them — they are the only two rows of this table without
a plate, and the shelf does not look unfinished while they wait.

## Two that need a word

**Ireland and Australia are landscapes, not buildings.** The Cliffs of Moher
and the Opera House are wide and low; at the default height they would loom
over their own sky. Their `--height` is roughly half, and the subject should be
drawn wide — filling the frame's width, using little of its height.

**Hong Kong is a skyline, not one building.** The Bank of China Tower leads,
but a single tower is not that city. Draw the cluster; keep the braced
triangles legible, since that is the shape the silhouette is recognised by.

## Page banners

The wide painted header on `/admission/packages/<slug>` is a separate set:
a full scene at 4:1, open sky on the left third for the title, the country's
university setting on the right. Built with `build-package-banners.mjs`, which
centre-crops to 4:1 and writes `public/admission/packages/<slug>-hero` as a
1920/960 pair in AVIF and WebP. A package without the file keeps the plain
header, so banners land one at a time.

```bash
npm run admission:banners -- --from=~/Desktop/country          # a folder named by package ("UNITED KINGDOM.png")
npm run admission:banners -- ~/Desktop/italy.png --slug=italy  # one file
npm run admission:banners -- --hero=public/admission/universities-hero.webp   # AVIF pair for an older banner
```

Still to paint: Italy, Latvia, Lithuania, Finland, and the application-path primer.
