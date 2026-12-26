# Changelog

## PrintWorks 2.24 — 2026-12-26

### Added
- **Cards from one PDF that goes front, back, front, back…** Drop it on the new "Fronts + backs (one PDF)" space in Cards, or choose "Front, back, front, back…" under Pages are when using a printer's PDF. Each card gets its own back. Up to 12 cards (60 when scattered).

## PrintWorks 2.23 — 2026-12-21

### Changed
- The PRINTWORKS logo in the top bar is now a link to the PrintWorks home page.

## PrintWorks 2.22 — 2026-12-18

### Added
- **Undo and redo.** In the Panels on the page editor (move or resize a panel, then Undo), for the box panel list, and in a Scene (moving, turning, tilting, lifting, nudging, laying flat, tidying up, deleting and duplicating items). Buttons are in the editor and at the top of the scene controls. Ctrl/Cmd+Z undoes and Ctrl/Cmd+Shift+Z redoes. Up to 100 steps. Text boxes keep their own undo.

## PrintWorks 2.21 — 2026-12-18

### Added
- **Endless floor** (on by default). The floor fades into the distance in its own colour and the background takes the same colour, so there is no horizon line, even from a low or wide view. Untick it to see the edge of the floor. Saved scenes remember the setting.

### Fixed
- In 2.20 the Dark, Felt, Wood and Linen tables stopped showing their textures (they came out plain). They are back.

## PrintWorks 2.20 — 2026-12-18

### Added
- **Backdrop layouts.** Your own image can now be **One image** (shown once with soft edges on a floor of its own colour, for photos), **Tiled** (a repeating texture, in its true proportions) or **Tiled, mirrored** (hides seams). The slider sets the width or tile size. Single images open at 300 cm wide.

### Changed
- Backdrop images can be up to 4096 px (was 2048). Saved scenes remember the layout.

## PrintWorks 2.19 — 2026-12-18

### Added
- **Click a figurine's name in the Figurines list to zoom in on it** in the scene. The camera swings in smoothly. Use the Front, Back and other view buttons to pull back.

## PrintWorks 2.18 — 2026-12-18

### Added
- The Bag of Dungeon **elf** (52 mm) joins the dwarf (47 mm) in the opening scene.

### Fixed
- A figurine added with the button came in at the default 30 mm, not its real size. The height is now read from the file name when it ends in a size, such as "-52mm.stl". Otherwise it uses the new-figure height box.

## PrintWorks 2.17 — 2026-12-18

### Changed
- The opening scene (example box and dwarf, white floor) now has a **Strong** reflection. Strong is the default for new scenes.

## PrintWorks 2.16 — 2026-12-18

### Changed
- 3D World now opens on the example Bag of Dungeon box and dwarf together in a Scene, on a white floor with a soft reflection. The white floor is the default table.
- The Scene camera leaves room under the items so the reflection is not cut off.

## PrintWorks 2.15 — 2026-12-18

### Changed
- Reflection is now on (Soft) by default in a Scene. It was set to Off, so it looked like it had gone.

## PrintWorks 2.14 — 2026-12-18

### Added
- **Arrange items for pack shots.** Select an item in a Scene (click it, or pick it from the list) and use **Stand up**, **Lay flat** and **On its side**, plus **Turn**, **Tilt**, **Lean** and **Lift** sliders. Items keep their middle where they are and rest on whatever is under them. The soft shadow stays flat on the surface, and things standing on an item move with it.
- **Nudge** arrows (and the arrow keys, Shift for bigger steps) move the selected item relative to how you are looking.
- **Your own backdrop.** Choose "Your own image…" as the table and upload any wood, fabric, paper or photo. A tile-size slider repeats it or shows it once. It is saved in the scene file.
- **More figurines.** Add as many .glb or .stl models as you like, each with its own height and a remove button, and a "how many of each" count. A Bag of Dungeon dwarf is there as an example.

### Changed
- Saved scenes now keep each item's tilt, lean and lift.

## PrintWorks 2.13 — 2026-12-18

### Fixed
- The view buttons under the 3D picture (Front, Back, Front right and so on) could not be clicked, because the 3D picture sat on top of them. They work again.

### Changed
- The intro text now talks about adding artwork to the panels.

## PrintWorks 2.12 — 2026-12-18

### Added
- **An upload space for every part.** The box has Front, Back, Left, Right, Top and Bottom. Cards have fronts and a back. Booklets have covers and inside pages. Dice have six faces. Boards and tokens have their own spaces. Drop in or click to choose a PNG, JPG or PDF. The box shape follows your front image, and each face shows the size it should be. The box faces can be turned 90 degrees.
- **An example box** (Bag of Dungeon, six separate face images) opens every time, so people can see how it works. Press Clear all artwork to remove it.

### Changed
- The one-PDF route (printer's dieline or pages) is still there, tucked under "Or use one printer's PDF".

## PrintWorks 2.11 — 2026-12-18

### Added
- **Reflection** in scenes. A soft mirror image under everything that fades out with height, like a glossy studio floor. Works on a transparent PNG, on the new **White floor**, and on the tables. Off, Soft, Medium or Strong.
- **White floor** table style for clean product shots (choosing it turns on a soft reflection).
- **Tidy up** lays everything out neatly (tall things at the back, boards in the middle, small things at the front). **Around the board** puts the board in the middle and arranges the rest around it. Things standing on another item move with it.

### Fixed
- Duplicating an item in a scene is faster (it no longer copies the whole model's images).

## PrintWorks 2.10 — 2026-12-18

### Added
- **Save scene / Open scene.** Save a scene as a .pw3d file and bring it back later exactly as you left it: every item's position and turn, duplicates, each product's settings (such as which booklet spread you turned to), the table, finish, lighting and camera angle. The file also contains the PDFs and 3D files the scene was made from, so reopening needs nothing else (the file can be large if your PDFs are).

## PrintWorks 2.9 — 2026-12-18

### Added
- **Stacking in scenes.** Items rest on whatever is under them, so cards, meeples and dice sit on a board or a box lid instead of floating at table height. Things standing on an item move and turn with it when you drag or rotate it.
- **Tokens and coins.** Round, square or hexagonal tokens in one stack, several stacks, scattered or in a grid. Plain colour with optional text (coins and counters need no artwork) or your own artwork from a PDF, with a metallic or plain edge.
- **Meeples** in one colour or mixed player colours, in a row, standing together or scattered.
- **Your own figurines.** Load a .glb or .stl (such as the file you 3D print from), set the height and how many, and place them in a row, cluster or scattered. STL models can be coloured; GLB models keep their own colours. Everything stays in your browser.

## PrintWorks 2.8 — 2026-12-18

### Added
- **Open booklets.** Rule booklets now show as a real open booklet: curved pages, a stapled spine, page thickness and a soft shadow in the gutter. Turn to any spread with ◀ ▶ (or the arrow keys), or pick the left and right pages yourself. Works with single-page PDFs or printer spreads. The pages under each side follow where you have turned to. A closed booklet is still available.
- **Add to scene** tick box on every product. Tick it and the item joins your Scene and stays up to date as you change it. Each product now remembers its own PDF, so the box, cards and rule booklet can all come from different files.

### Fixed
- The soft floor shadow no longer ends in a hard edge, and PNG exports are cropped tighter around the product.

## PrintWorks 2.7 — 2026-12-18

### Added
- **Scene** in 3D World. Build a box, cards, dice, booklet or board, press "Add this to the scene", and lay several items out together on a table. Drag items to move them, turn them, duplicate or delete them. Choose a dark table, green felt, wood or light linen (or none, for a transparent PNG with soft shadows).
- **Board** product: a flat game board or mat from a PDF page, with thickness.
- **Scattered cards**: drop any number of cards (up to 60) on the table at random angles, some face up and some face down.
- Scene PNG export crops round the items with the table behind them.

### Fixed
- Thin card layers no longer flicker (better depth precision).

## PrintWorks 2.6 — 2026-12-18

### Added
- **3D World** tab. Upload an InDesign box PDF and get a realistic 3D view you can turn, light and export as a hi-res transparent PNG for the team or social media. Printer dielines (die cut / bleed / safety spot colours) are detected automatically, the front, sides and top/bottom panels are cut out, and the dieline is hidden. Other box sizes work, and panels can be adjusted by hand.
- Downloadable blank panel template PDF for any box size (front, back and sides), which reads back in automatically.
- Also visualises playing cards (fan, spread, stack), dice and rule booklets.
- Finishes (matte, satin, gloss, soft-touch), lighting presets, camera angles, turntable, soft floor shadow, transparent or coloured background.
- Everything runs in the browser; three.js is bundled locally (js/vendor).

## PrintWorks 2.5 — 2026-11-15

### Added
- Find similar free fonts in Explore Typography. Curated Google Fonts suggestions compare an original PDF excerpt with alternatives, highlighting the closest look and closest estimated width when available. Previews do not change the PDF.

## PrintWorks 2.4.1 — 2026-11-15

### Fixed
- Explore Typography now shows PDF font names and keeps renderer IDs hidden. Embedded subset prefixes are removed from labels, and unnamed fonts show an Unknown font label.

## PrintWorks 2.4 — 2026-11-15

### Changed
- PDF is now the primary upload path. Removed the InDesign/IDML upload option and InDesign-only tools from the user-facing workflow; retained PDF preflight and Grid Maker.
- Explore Typography analyses selectable PDF text across every page, listing internal font IDs, apparent font families, text sizes and page usage. Filter by page or font and highlight matching text on the rendered pages.
- Scanned, flattened and outlined text is clearly identified as not extractable rather than guessing a font. Font embedding checks remain in PDF Preflight.
- All analysis runs locally in the browser.

All notable changes to Printworks are recorded here.

## PrintWorks 2.3 — 2026-11-09

### Changed
- Unified the version number across PrintWorks and its integrated Grid Maker tab.
- Show the dimmed Loading overlay while changes to layout, dimensions, quantities, or printing options rebuild the preview.
- Page reference numbers are off by default, with the option labelled "Show page reference numbers".
- Previously saved projects still honour their stored page-reference setting.


## 1.9 — 2026-10-18

### Added
- **Page popup shows where the problems are.** Click a page and the checker outlines what it found: images with low resolution or RGB colour, shapes in RGB, spot or registration colour, over-limit ink, text start points, plus trim and bleed lines. Red is a problem, amber is a check, green is OK.
- **Green ticks**: "All good!" banner, a visible "What is working" list, tick marks on clean pages in the page map, and an "All good on this page!" line in the popup. Problems get a red cross and checks an amber mark.
- Page images in the results are clickable and open the same popup.
- The checker now records where things sit on each page (images, filled and stroked shapes, text start).

### Notes
- Text is marked at the point where it starts, not around the whole line. Gradients and whole-page settings (such as the blending space) are listed under the page rather than outlined.

## 1.8.3 — 2026-10-18

### Changed
- Footer now reads "Printworks © Gunpowder Studios 2026".

## 1.8.2 — 2026-10-18

### Added
- Footer link to the Gunpowder Studios apps page.

## 1.8.1 — 2026-10-18

### Added
- "What does this mean?" under each group in Colours used (spot, registration, RGB, gradients, CMYK builds), and a "How to read this section" note, written in plain language with analogies.

## 1.8 — 2026-10-18

### Added
- **"How to fix it" under every problem and check** in the PDF preflight, with plain InDesign steps (bleed, RGB, Pantone to CMYK, total ink, resolution, fonts, registration).
- **"What to do next"** checklist: fix the artwork, export again, check again, then commit to your repo.

### Fixed
- A separation named Black, Cyan, Magenta or Yellow is now treated as process colour, not a spot colour.
- Registration colour on pages with space outside the trim is reported as a note (probably printer's marks). It stays a warning when there is no room for marks.
- The "Not checked" note no longer says total ink is unchecked.

## 1.7 — 2026-10-05

### Added
- **PDF preflight**: check a PDF on its own, before it goes to your printer. Reads page size and trim and bleed boxes, font embedding (and Type 3 fonts), image colour space and effective resolution for every placement, RGB colour in text and artwork, spot colours and PDF/X output intent. Findings are grouped as problem, check, note and passed, with page links and page images for each problem.
- **PDF-first entry**: the start screen now offers "Check a PDF" first and "Explore typography" (IDML) second. With an IDML open as well, the preflight also checks page count and trim size against the layout.
- **One shared printer profile** (bleed, minimum image resolution, RGB policy, plus the existing text rules). Results update instantly as you change it.
- **Copy summary** and **Download report (JSON)** for the preflight, to send to a printer or keep.
- Practical hint for missing bleed: where to switch it on in InDesign's PDF export.

- **Colours used**: swatches of every colour actually painted (a colour that is set but never used is not counted), grouped as spot, registration, RGB and Lab, gradients, CMYK builds, grays and images by colour space. Spot swatches are worked out from the colour's own tint transform (including PostScript and sampled functions). Colours over your ink limit are marked.
- **One colour verdict**: "All colour is CMYK or grayscale", or exactly where RGB or Lab is hiding: images, text and artwork, gradients and patterns, and the page blending space.
- **Spot colours and registration**: spot colours listed with tints and pages (flagged unless your profile says the job uses them); registration colour flagged; overprint reported.
- **Total ink** in text and artwork, against a new "maximum total ink" setting.
- **Page map**: every page at a glance, marking spot, RGB and registration colour.
- **Colours in the layout** (IDML): swatches used on objects and text, with pages, plus warnings for RGB swatches and registration.
- Profile gains "maximum total ink" and "this job uses spot colours".
- `tests/fixtures/colour-test.pdf`: a small PDF with spot, registration, RGB, gradients and overprint, to try the checker.

### Changed
- Start-screen wording now says what the app is: a PDF preflight and typography checker. New page title, topbar subtitle, introduction and "What it does" cards.

### Notes
- Checked against poppler on a 320-page PDF: 656 of 656 image placements matched, resolution within 1%, font embedding agreed. The minified browser build of pdf-lib gives the same results.
- New CDN script: pdf-lib from jsDelivr.
- Not checked: ink coverage inside images, trapping, transparency flattening, image content. Overprint is reported, not previewed.

## 1.6 — 2026-10-05

### Added
- **Font map**: choose a new font family and style for each font in the file, or fill the table from a typography direction as a starting point. It is applied to paragraph styles, character styles and to text where the font was set directly, so no text keeps the old font. Only font family and style are changed.
- **Inheritance protection**: a style that inherits its font from a remapped parent is held at its original font unless it is mapped itself.
- **Verified export**: the new IDML is re-read and checked before download (only font settings changed, text and structure identical, every run resolves to the intended font, `mimetype` first and stored). A failed check withholds the download.
- **Print checks** with a saved printer profile: minimum text size, thin or light weights at small sizes, small text in more than one ink, small reversed-out text, and text frames past the trim or inside the safe margin. Checks run live against the new fonts as you edit the map.
- **Swatch handling**: colours are read from `Resources/Graphic.xml` (CMYK, tints, gradients, registration) so ink count and reversed-out text can be detected. Colours are never changed in the export; on-screen RGB is an approximation.
- Page explorer now draws the file's bleed and your safe margin.
- Document bleed and page margins are read from the file.

### Notes
- Distance to the trim edge is measured from the text frame, not the text inside it. Measuring text needs the page renderer.
- The existing Style Lab roles and typography-direction export are unchanged.

## 1.5 — 2026-10-05

### Added
- **Structure inspector**: a new section that follows every page to its text frames, every frame to its story, and every story to its styles. It works on any IDML (cards, boxes, books), not just one design.
- **Renderer readiness report**: each text frame is rated Ready, Approximate or Not supported yet for the upcoming page renderer, with the reason (threaded text, multiple columns, non-rectangular frames, tables, footnotes, anchored objects, scaled or skewed frames).
- **Page explorer**: a wireframe of each page's frames (with real rotation and position) beside a table of frame, story, paragraph styles, text, angle and vertical alignment.
- **PDF text check**: when a companion PDF is added, Printworks checks that each frame's text appears on the matching PDF page and flags text that is already cut off (overset) in InDesign, so a new font is not blamed for it later.
- **Download structure JSON** for debugging or for use in other tools.
- New `js/idml-model.js`: a UI-free IDML model (designmap order, page rectangles, transform composition through groups, stories, style cascade, `Fonts.xml`). It also loads in Node; see `tests/`.

### Fixed
- Font detection found no fonts in files where InDesign writes `AppliedFont` as a child element. Fonts are now read from styles, text and `Fonts.xml`, with their save-time status (installed, substituted, missing).
- Page order now follows `designmap.xml` instead of sorting by page name, which breaks when sections restart numbering or use labels such as `i` or `A-1`.

### Known limitations
- Text whose font is set directly on the text (not through a paragraph style) is not changed by Apply typography. The inspector reports how much of a document this affects. A font-mapping approach is planned.
- Style Lab still hides the default paragraph styles.
- Nothing is rendered from IDML text yet; that is the next step.

## 1.4 — 2026-10-05

### Added
- **Live Preview**: selecting Editorial, Modern, Humanist or Classic immediately changes the IDML thumbnail typography.
- Style Lab samples now reflect the currently selected typography direction before export.
- Added a visible Live Preview badge and **Show original** control.
- PDF thumbnails remain untouched as the original reference.

### Fixed
- Connected the existing IDML page-geometry parser to document analysis, so real page aspect ratios are now actually used.


## 1.3.4 — 2026-10-05

### Fixed
- Read `AppliedFont` and `Leading` from the real IDML paragraph-style `Properties` block.
- Selecting a typography direction can now update the actual existing paragraph styles assigned in Style Lab, instead of mostly adding unused Printworks styles.
- Existing point sizes, colours, alignment, spacing and other layout settings are preserved when changing typography.
- Reworked IDML page-bound parsing to read `GeometricBounds` directly from each `<Page>` tag.
- Strengthened thumbnail aspect-ratio styling so 50 × 50 mm Deck of Dungeon cards display square.

### Verified
- Deck of Dungeon uses styles including `item title`, `card text small`, `rules`, `rules heading` and `item tile description`.
- Its card pages report 141.732 × 141.732 pt, equivalent to 50 × 50 mm.


## 1.3.3 — 2026-10-05

### Added
- IDML page thumbnails now use each page's real `GeometricBounds` aspect ratio.
- Detected page dimensions are shown on IDML-only thumbnails in millimetres.
- Supports square cards, portrait pages, landscape pages and mixed page sizes.

### Verified
- Tested against the uploaded Deck of Dungeon IDML: 141.732 × 141.732 pt = 50 × 50 mm square cards.


## 1.3.2 — 2026-10-05

### Improved
- Switched both export paths to a safer IDML packager.
- Preserved the IDML/UCF requirement that the `mimetype` entry is written first and uncompressed.
- Made Style Lab tidy export more conservative by keeping original style definitions while remapping usage to canonical Printworks styles.


## 1.3.1 — 2026-10-05

### Fixed
- Improved **Auto tidy** so it visibly classifies more real-world InDesign style names.
- Added typography-based heuristics using size and boldness.
- Auto tidy now resets and rebuilds Master selections correctly.
- Added visible feedback showing how many styles were assigned.

### Maintenance
- Formalised versioning and changelog policy.
- Cleaned README formatting.

## 1.3 — 2026-10-05

### Added
- **Style Lab** for inspecting existing paragraph styles as typography samples.
- Semantic roles including Card Heading, Item Heading, Item Description, Body, Caption, Rules Note and Section Heading.
- Master-style selection for each role.
- Tidied IDML export with canonical Printworks Clean Styles.
- Style-reference remapping across IDML XML files.
- Removal of deliberately unified duplicate paragraph-style definitions.

### Fixed
- Repaired JavaScript syntax issues that blocked uploads during development.

## 1.2 — 2026-10-05

### Added
- **Page Lab** for page-specific typography exploration.
- PDF text extraction using PDF.js.
- Headline, kicker and body inference from selected PDF pages.
- Side-by-side original page and typography-treatment views.

## 1.1 — 2026-10-05

### Added
- Optional companion PDF upload.
- Accurate PDF page thumbnails rendered in-browser.
- Large page preview.
- PDF/IDML page-count mismatch warning.

### Fixed
- Removed literal newline escape characters that prevented the app from loading.

## 1.0 — 2026-10-05

### Added
- Initial browser-only IDML analysis app.
- IDML structure, font and paragraph-style inspection.
- Basic page approximations.
- Four typography mood-board directions.
- Export of new IDML files with Printworks paragraph styles.
