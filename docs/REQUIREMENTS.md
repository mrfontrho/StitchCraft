# Photo Cross Stitch Maker: requirements

Build an installable web app that turns a photo into a printable cross stitch pattern, hosted on GitHub Pages.

A working version already exists as a single HTML page: `reference/reference-app.html`. Port it. Do not redesign it or rewrite its algorithms from scratch. Where this document and the reference disagree, this document wins.

## 1. Instructions for Claude Code

1. Read this whole document and the reference file before writing code.
2. List any conflicts or open questions, then propose a short plan. Use the defaults in section 14 unless the owner says otherwise.
3. Work on a branch in the milestones from section 13. Keep each milestone working.
4. Check whether the repository already has content. Do not overwrite existing files without asking.
5. Do not add features that are not listed here. Suggest them instead.
6. Finish by reporting which acceptance criteria pass, which fail, and which need a real phone to check.

## 2. Goals

- Anyone can open a link, load a photo and get a printable pattern, with no account.
- It installs to a phone or computer and works offline after the first visit.
- Photos never leave the device.
- It costs nothing to run: static files only, no server, no API keys.

### Out of scope

- Drawing a picture from a text description. The reference has this; remove it (section 4).
- App Store or Google Play listings.
- Accounts, cloud sync, analytics, ads or payments.
- Editing single stitches, backstitch, half stitches or blended threads.

## 3. Users and devices

The main user is a hobby stitcher on an Android phone or an iPad, who may print from either.

| Platform | Support |
|---|---|
| Android, current Chrome | Full, including install |
| iPhone and iPad, current Safari | Full, including Add to Home Screen |
| Windows and Mac, current Chrome, Edge, Safari, Firefox | Full; install where the browser offers it |

The layout must work from 360 px wide upward with no sideways page scrolling.

## 4. What changes from the reference

| Area | In the reference | Required |
|---|---|---|
| Text drawing | `#words`, `#draw`, `#said`, `ask`, `toImage`, `WHY`, `claude.use('sample')`, `lh-words`, `lh-kind` | Remove completely |
| PDF saving | `claude.use('downloads')` | Normal browser download or share (section 8) |
| Any `claude` global | Used for the two features above | No references remain |
| Sample image | Fetches `photo.jpg`, a personal photo | An original sample illustration (section 5.1) |
| Names | "Lighthouse" in buttons, PDF title and filename | Generic names |
| Fonts | Loaded from Google Fonts | Self-hosted, so it works offline and contacts no third party |
| Code | One inline script | Separate modules (section 11) |
| Saved data | `localStorage` keys starting `lh-` | New keys, with the photo in IndexedDB (section 9) |
| Install and offline | None | Manifest and service worker (section 10) |

## 5. Functional requirements

### 5.1 Picture source

- **PIC-1** A "Choose a photo" button opens the device's photo picker (`accept="image/*"`).
- **PIC-2** Respect photo orientation. Flatten transparency onto white.
- **PIC-3** Shrink the picture so its longest side is at most 900 px before converting. Never enlarge it.
- **PIC-4** If the browser cannot open the file (some HEIC files, for example), keep the current picture and settings, and show: "This browser can't open that file. Choose a JPEG or PNG, or take a screenshot of the photo and choose that."
- **PIC-5** On first visit, show a bundled sample so the tool opens in a working state. It must be an original illustration made for this project, portrait 3:4, with a clear subject, smooth shading and at least 20 distinguishable colors.
- **PIC-6** Once a photo is loaded, show a "Use the sample" button that goes back.
- **PIC-7** Show "Your photo stays on this device."
- **PIC-8** Loading a new picture resets zoom to 1 and both positions to 50. Other settings stay.

### 5.2 Controls

| Control | Type | Range | Default |
|---|---|---|---|
| Craft | Two choices | Cross stitch, Needlepoint | Cross stitch |
| Shape | Three choices | Full photo, Square, Tall (1:2) | Full photo |
| Zoom | Slider | 1 to 4, step 0.05 | 1 |
| Left to right | Slider | 0 to 100 | 50 |
| Top to bottom | Slider | 0 to 100 | 50 |
| Color palette | Color wheel with Color and Strength sliders (section 7) | Any color, 0 to 100% | True colors (0%) |
| Frame size | Menu | 4x4, 4x6, 5x7, 6x6, 8x8, 8x10, 9x12, 11x14, 12x12, 12x16, 16x16, 16x20 in | 5x7 |
| Aida count | Slider | 6, 8, 11, 14, 16, 18, 20, 22 | 14 |
| Thread colors | Slider | 4 to 40 | 20 |
| Smoothing | Slider | Off, Light, Medium, Strong | Light |
| Price per skein ($), in the Settings window | Number field | Above 0, below 1000 | 0.90, a typical US price |
| Canvas price per yard ($), in the Settings window | Number field | Above 0, below 1000 | 60.00, a typical US price |

- **CTL-1** Zoom and the two position sliders sit in a collapsible "Zoom and position" area.
- **CTL-2** Every slider shows its current value in plain words, such as "14 count" or "Light".
- **CTL-3** The price field accepts a dollar sign and a comma or a point as the decimal mark. Anything invalid counts as no price.
- **CTL-4** The finished pattern must never be longer than the chosen size on either side. It turns to suit the picture.

### 5.3 Live preview

- **PRE-1** The stitched preview updates while a slider is being dragged, with no Apply button.
- **PRE-2** Only the latest settings matter. Skip intermediate work if the device falls behind.
- **PRE-3** On a phone, the preview stays visible above the controls at a useful size, as in the reference.
- **PRE-4** Under the controls, show finished size, count, stitch grid, total stitches, actual color count and the number of lone stitches (stitches with no same-color neighbor in the eight squares around them).
- **PRE-5** Show a strip of the thread colors in use.

### 5.4 Thread and cost estimate

- **COST-1** Show skeins to buy, yards used and total cost, updated live.
- **COST-2** With no price, show skeins as the main figure and invite the user to add a price.
- **COST-3** Skeins are whole numbers per color, rounded up, then added together.
- **COST-4** Label the result as an estimate before tax.

### 5.5 Building the pattern

- **BLD-1** "Build pattern from this mix" freezes the current settings and shows the printable pages below.
- **BLD-2** If a setting changes afterward, keep the built pages and show a message saying they no longer match.
- **BLD-3** Changing the price does not count as a mismatch. It updates the built pages.
- **BLD-4** A menu switches the charts between "Color and symbols" and "Black and white symbols".
- **BLD-5** On-screen pages and PDF pages come from the same layout code, so they always match.

## 6. Conversion rules

Port these from `convert` in the reference and keep the constants.

1. **Grid.** `L = floor(inches * count)`, where `inches` is the longest side that lets the picture fit inside the frame size. The longer side is `L`. The shorter side is `round(L * aspect)`, with a minimum of 8.
2. **Sampling.** Each stitch is the average color of the photo area it covers.
3. **Color space.** Convert to CIELAB (D65). Multiply a* by 1.45 and b* by 1.2, which offsets the dullness of averaged colors.
4. **Palette.** If a palette color is chosen, move every cell toward it (section 7).
5. **Thread matching.** Match each cell to the nearest of the 206 threads in the reference table by squared Lab distance.
6. **Color reduction.** While more colors remain than the slider allows, remove the one with the lowest cost and merge it into its next nearest color. Cost is `weight^0.8 * squared distance`. Then match every cell again to the surviving threads.
7. **Smoothing.** Two passes. A stitch with fewer matching neighbors than the limit takes the most common neighboring color within the tolerance.

| Level | Neighbor limit | Squared Lab tolerance |
|---|---|---|
| Off | 0 | 0 |
| Light | 1 | 500 |
| Medium | 2 | 800 |
| Strong | 3 | 1200 |

8. **Symbols.** Sort threads by stitch count, highest first, and assign the 40 symbols in the reference order. No symbol repeats within a pattern.

The final color count can be lower than the slider value. Show the actual number.

The same picture and settings must always give the same pattern. Random effects use a fixed seed.

### Thread data

- Keep the table of thread number, name and screen color in its own data file.
- The screen colors are approximations. Say so in the app and the PDF, and tell users to match by thread number.
- Flag any duplicate or malformed entry in an automated test.

### Strands, skeins and yards

`stitches per skein = round(1800 * (count / 14) * (2 / strands) / 50) * 50`

| Aida count | Strands | Stitches per skein |
|---|---|---|
| 6 | 6 | 250 |
| 8 | 4 | 500 |
| 11 | 3 | 950 |
| 14 | 2 | 1,800 |
| 16 | 2 | 2,050 |
| 18 | 2 | 2,300 |
| 20 | 1 | 5,150 |
| 22 | 1 | 5,650 |

### Needlepoint

The grid, thread matching and charts are the same. These differ:

| Canvas mesh | Strands of floss | Yards per square inch | Stitches per skein |
|---|---|---|---|
| 10 | 10 | 1.0 | 450 |
| 12 | 8 | 1.2 | 700 |
| 13 | 7 | 1.3 | 850 |
| 14 | 6 | 1.4 | 1,050 |
| 18 | 4 | 1.9 | 1,950 |
| 24 | 2 | 2.5 | 5,250 |

`stitches per skein = round(mesh^2 * 8.7 * 6 / (strands * yards per square inch * 1.15) / 50) * 50`

- **NDL-1** The count slider offers the mesh sizes above and is labeled "Canvas mesh".
- **NDL-2** Needlepoint starts at 18 mesh, 16 colors and Medium smoothing. Cross stitch starts at 14 count, 20 colors and Light. Changing craft moves sliders still at their starting value, and moves a chosen count to the nearest one offered.
- **NDL-4** Needlepoint offers its own sizes: 3x3, 4x4, 4x5, 5x7, 8x8, 8x10, 10x10, 12x12, 12x16, 14x14, 16x16 and 16x20 in. A size the other craft lacks becomes the closest in area.
- **NDL-5** Needlepoint cost is thread plus canvas. `canvas = cut width * cut height * price per yard / 1440`, for canvas 36 x 40 in to the yard. With no canvas price, count thread only.
- **NDL-3** The preview shows tent stitch on open canvas. The PDF names canvas, mesh and tent stitch, and its filename starts with `needlepoint-`.

`yards used = max(1, round(total stitches / stitches per skein * 8.7))`, where 8.7 yd is the length of one skein.

`cost = total skeins * price per skein`

## 7. Color palette

A color wheel replaces the reference's style menu.

- **PAL-1** Dragging or pressing the wheel moves every color toward the color at that point, more strongly farther from the center. The center keeps the picture's true colors.
- **PAL-2** Two sliders, Color and Strength, do the same job for keyboards and fine changes. "Back to true colors" turns the change off.
- **PAL-3** The change happens in Lab before threads are matched, so the pattern still uses only real threads. Black and white hardly move.
- **PAL-4** It works with every shape, size, count and color setting.

## 8. Printable PDF

US Letter, portrait, 0.5 in side margins. Port `draw`, `split`, `Paper` and `toPDF`. The reference writes the PDF itself, with no library; keep that unless there is a clear reason to change, and explain the reason first.

### Page 1: cover

Title, finished size, fabric to cut (pattern size plus 4 in each way, rounded up), colors, strands, total stitches, palette change if any, skeins, yards and cost if a price is set. Below that, the stitched preview with red section lines and numbers.

### Page 2: full chart for screens

- **FUL-1** One page shows the whole pattern with every symbol, the grid, heavy lines and numbers every 10 stitches on all sides, and the center lines.
- **FUL-2** It is vector, and the page grows with the pattern so symbols stay sharp and readable when zoomed in on a tablet or computer.
- **FUL-3** It follows the chosen chart style, and says to print the section pages instead.

### Page 3: thread key

For each thread: symbol on its color, number, name, stitch count and skeins. Up to 40 threads in two columns of 20. State the stitches-per-skein assumption.

### Pages 4 onward: one section per page

- **PDF-1** Sections are at most 40 stitches wide and 50 tall, and break on multiples of 10 where possible.
- **PDF-2** Each section also shows 3 rows or columns from every neighboring section.
- **PDF-3** Neighboring stitches have a gray background, gray symbols and no thread color, in both chart styles.
- **PDF-4** A thick red outline surrounds the active section.
- **PDF-5** The header says: "Gray squares are NOT part of this section. Use them only to line up with the next page." It then names the neighboring section on each side.
- **PDF-6** The header gives the section number, the total, and the columns and rows to stitch. A small map highlights the current section.
- **PDF-7** Heavy grid lines and numbers mark every 10 stitches, counted across the whole pattern.
- **PDF-8** Blue lines mark the center of the whole design.
- **PDF-9** All section pages use the same square size. Symbols stay readable when printed.
- **PDF-10** Text and grid are vector, not a picture.

Expected section splits:

| Stitches | Limit | Result |
|---|---|---|
| 32 wide | 40 | 1-32 |
| 74 wide | 40 | 1-40, 41-74 |
| 98 wide | 40 | 1-40, 41-80, 81-98 |
| 116 wide | 40 | 1-40, 41-80, 81-116 |
| 56 tall | 50 | 1-30, 31-56 |
| 98 tall | 50 | 1-50, 51-98 |
| 154 tall | 50 | 1-40, 41-80, 81-120, 121-154 |

### Saving

- **SAV-1** "Save printable PDF" creates the file and downloads it. No network needed.
- **SAV-2** Filename: `cross-stitch-{width}x{height}-{colors}-colors.pdf`.
- **SAV-3** In an installed iPhone or iPad app, downloads can be unreliable. Where the browser can share files (`navigator.canShare`), offer the share sheet there, with a normal download as the fallback.
- **SAV-4** A cancelled share is not an error. A real failure shows a plain message and lets the user try again.
- **SAV-5** After saving, show: "Print at 100% or Fit to page on Letter paper."

## 9. Saved settings and privacy

- **PRV-1** Remember the last settings and price in `localStorage`, and the shrunken photo in IndexedDB.
- **PRV-2** If storage is blocked, full or cleared, the app still works with defaults.
- **PRV-3** "Use the sample" deletes the saved photo.
- **PRV-4** Prefix every key and database name with a project name. All projects on one `github.io` address share the same storage.
- **PRV-5** Send no data anywhere. No analytics, no third-party requests, no cookies.
- **PRV-6** Set a Content Security Policy in a meta tag that allows only the site's own files, plus `blob:` and `data:` images where the code needs them.
- **PRV-7** Photo location data must not end up in the saved copy or the PDF. Redrawing through a canvas removes it; cover this with a test.

## 10. Install and offline

- **PWA-1** Web app manifest with name, short name, description, `display: standalone`, theme and background colors, and icons at 192 and 512 px, including a maskable version. Add a 180 px Apple touch icon.
- **PWA-2** The icon is original artwork, such as a simple stitched motif. No third-party characters or logos.
- **PWA-3** The site lives under a subpath (`https://<owner>.github.io/<repo>/`). Use relative paths everywhere, including the manifest `start_url`, `scope` and the service worker.
- **PWA-4** A service worker stores every app file on first visit. After that, all features work in airplane mode.
- **PWA-5** When a new version is available, show a small "Update ready" message with a button. Never reload without asking, and keep the user's settings.
- **PWA-6** Old caches are deleted after an update. Cache names include a version and the project name.
- **PWA-7** Where the browser supports an install prompt, show a modest "Install app" button. On iPhone and iPad, show a short hint: Share, then Add to Home Screen. Hide both once installed.

## 11. Technical approach

- Plain HTML, CSS and JavaScript modules. No framework and no build step for the deployed site.
- No runtime dependencies. Development tools for testing are fine.
- Run the conversion in a Web Worker if slider dragging feels slow on a mid-range phone. The reference took about half a second at 22 count and 7 in on a fast machine, so measure this early.

Suggested layout:

```
README.md
LICENSE                     (after the owner chooses one)
docs/REQUIREMENTS.md
reference/reference-app.html
site/
  index.html
  manifest.webmanifest
  sw.js
  css/app.css
  js/app.js                 controls, state, page wiring
  js/convert.js             grid, color matching, smoothing
  js/wheel.js               color wheel
  js/threads.js             thread table
  js/estimate.js            strands, skeins, yards, cost
  js/layout.js              sections and page drawing
  js/surfaces.js            screen canvas and PDF writer
  js/store.js               saved settings and photo
  fonts/  icons/  sample/
tests/
.github/workflows/
```

Keep conversion, estimate and layout code free of page access, so tests can run it directly.

### Design

- Keep the reference's look: blue page, white control panel, dark preview frame, brick red main buttons, white pattern section.
- The typeface is Overpass (SIL Open Font License). Include its license file.
- Meet WCAG 2.2 AA for contrast. Everything works by keyboard, with visible focus and labeled controls.
- Touch targets are at least 44 px. Respect reduced-motion settings.
- Write plain, short text in sentence case.

## 12. Testing and deployment

### Automated tests

1. Grid sizes for a 3:4 portrait picture in a 7 x 7 in space:

| Aida count | Stitches |
|---|---|
| 6 | 32 x 42 |
| 14 | 74 x 98 |
| 22 | 116 x 154 |

2. Stitches per skein for all eight counts (section 6).
3. Section splits (section 8).
4. Cost: 20 skeins at $0.99 is $19.80.
5. Color limits: never more colors than the slider, for 4, 20 and 40.
6. Same input twice gives the same pattern.
7. Thread table: 206 unique entries, valid colors. Symbols: 40, all unique.
8. Palette changes at the smallest and largest settings, with no errors.
9. PDF opens in a standard reader, has the right page count, and its text can be extracted.
10. In a browser: import landscape, rotated and broken files; change every control; build; save; reload; go offline and repeat.
11. No requests to any other site.

Use generated test pictures. Do not commit personal photos.

### Deployment

- A GitHub Actions workflow runs the tests on every pull request.
- On a push to the default branch, it runs the tests, then publishes only the `site/` folder to GitHub Pages.
- The README covers what the app does, running it locally, running tests, publishing and installing it on a phone.

### Owner setup, once

1. In the repository, open Settings, then Pages.
2. Under Build and deployment, set Source to GitHub Actions.
3. On a free GitHub plan, the repository must be public to use Pages.

## 13. Milestones

1. **Port.** The app runs locally with the text drawing and all `claude` code removed, and matches the reference.
2. **PDF.** Saving works in normal browsers and the PDF tests pass.
3. **Installable.** Manifest, icons, offline use and update message.
4. **Ship.** Workflow, README, accessibility check, live site.

### Done when

- [ ] All controls update the preview live on a phone.
- [ ] A photo can be imported, adjusted, built and saved as a PDF with no account.
- [ ] Printed section pages make the gray overlap impossible to mistake for the active section.
- [ ] Skeins, yards and cost match section 6.
- [ ] The app installs on Android and iPad and works in airplane mode.
- [ ] The network log shows no requests to other sites.
- [ ] No code mentions `claude`, and no personal photo is in the repository or its history.
- [ ] All automated tests pass and the site is live.

These need a real device: installing on Android, adding to an iPad Home Screen, saving from the installed iPad app, and one printed page.

## 14. Owner decisions

Claude Code should use the default unless told otherwise.

| Decision | Default |
|---|---|
| App name | StitchCraft |
| Sample picture | New original illustration, not the owner's lighthouse photo |
| License | None added until the owner chooses |
| Custom domain | None |
| Paper size | US Letter only |
| Currency | US dollars only |

## 15. Notices

Put these in a small About section:

- Thread numbers refer to DMC stranded cotton. This project is not affiliated with or endorsed by DMC.
- Screen and printed colors are approximate.
- Use pictures you own or have permission to use.
