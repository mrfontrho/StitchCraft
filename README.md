# StitchCraft: photo stitch pattern maker

Turn a photo into a printable cross stitch or needlepoint pattern. Choose the size, Aida count or canvas mesh, number of thread colors and color palette, watch the stitched preview change, then save a PDF with a thread key, easy-to-follow chart pages to print, and one full chart to zoom in on with a tablet or computer.

- Free, with no account.
- Your photo never leaves your device.
- Share the app with a QR code or a text message.
- Installs to a phone, tablet or computer and works offline after the first visit.

Use it at <https://mrfontrho.github.io/StitchCraft/>.

## Install it on a phone or tablet

- **Android:** open the site in Chrome and press Install app.
- **iPhone or iPad:** open the site in Safari, tap Share, then Add to Home Screen.

## Run it on your computer

You need Node.js 22 or newer.

```
npm install
npm start
```

Then open <http://localhost:4173/StitchCraft/>. The app is the plain files in `site/`. There is no build step.

## Run the tests

```
npx playwright install chromium   # once
npm test
```

`npm run test:unit` checks conversion, estimates, page layout and the PDF. It also compares the converter with the original in `reference/`. `npm run test:browser` uses the app in a real browser, including offline.

## Change something

After changing any file in `site/`, run `npm run stamp`. It updates the file list and version in `site/sw.js`, which is how installed copies learn there is an update. A test fails if you forget.

`node tools/make-art.mjs` redraws the sample picture, icons and trims. The artwork is original to this project.

## Publish

One-time setup in the GitHub repository:

1. Open Settings, then Pages.
2. Under Build and deployment, set Source to GitHub Actions.
3. On a free GitHub plan, the repository must be public.

After that, every push to `main` runs the tests and publishes `site/`. Pull requests run the tests only.

## Notices

- Thread numbers refer to DMC stranded cotton. This project is not affiliated with or endorsed by DMC.
- Screen and printed colors are approximate. Match threads by number.
- The Overpass typeface is used under the SIL Open Font License (`site/fonts/OFL.txt`).
- No license has been chosen for the rest of this project yet.
