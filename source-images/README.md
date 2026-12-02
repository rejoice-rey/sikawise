# Hero image for the SikaWise landing page

The landing page currently shows a **placeholder** (clearly labelled). `npm run ship` refuses to deploy until a real image replaces it, so the live page at https://sikawise.pages.dev/ stays as it is until then.

## Image brief

**Subject.** A Ghanaian woman selling secondhand clothes from an ordinary market stall, in the middle of a sale: she holds up a shirt toward a customer. She is busy with the customer and the shirt, not posing or looking at the camera. The customer is at the edge of the frame (back or three-quarter view is fine; a face is not needed).

**Setting.** A normal open-air market stall in a Ghanaian town such as Konongo. Ordinary clothes (T-shirts, dresses, jeans, children's wear) hang on a rack behind her and sit folded on a table. Nothing staged, glamorous or "traditional costume" unless it is simply what she is wearing. No readable brand names, logos or signs. No text or graphics in the image.

**Light and camera.** Natural daylight (open shade or soft overcast, no flash, no heavy HDR or orange grading). Eye-level framing: camera at about adult chest height, level, no dramatic angles. Documentary feel, natural colour, moderate depth of field so the stall is readable.

**Composition.** Landscape, 3:2, at least 3600 x 2400 px. Keep the trader, the raised shirt and the customer inside the **central 55% of the width**, and away from the top 12%. The phone crop is a 4:5 portrait cut from the middle of this image, so anything near the left or right edge may disappear on phones.
If one wide image cannot hold all three, also supply a portrait **hero-mobile.jpg** (4:5, at least 2000 x 2500) used only on phones.

**Caption.** AI-generated or AI-assisted image: leave `"isGenerated": true` in `images.config.json`; the page captions it "Illustrative image". A real, consented photograph: set `"isGenerated": false` and put the credit in `"captionWhenReal"`, for example "Photo: Name, with permission". Keep the written consent on file.

### Prompt for an image generator

> Photorealistic documentary photograph of a Ghanaian woman selling secondhand clothes at an everyday open-air market stall in a Ghanaian town, mid-sale, holding up a plain shirt toward a customer who stands at the edge of the frame. She is focused on the sale and the customer, not looking at the camera. Ordinary mixed clothes hang on a rack behind her and are folded on a wooden table. Natural soft daylight, open shade, eye-level camera, level framing, natural colour, moderate depth of field. Landscape 3:2. Subject centred, trader, shirt and customer within the middle of the frame. No text, no logos, no watermark, no staged or costume styling, no extra fingers or distorted hands.

## Replacing the placeholder

1. Save the image as `source-images/hero.jpg` (and optionally `source-images/hero-mobile.jpg`).
2. `npm run images` builds the phone, tablet and desktop crops (AVIF, WebP and JPEG) and the social-share image, and marks the hero as real.
3. Check the crops: `npm run build && npm run preview`, then open http://127.0.0.1:4173/ at 360px, 390px and 1440px. If a crop cuts the shirt or the customer, move that crop's `focal` point in `images.config.json` (x and y from 0 to 1) and run `npm run images` again.
4. Optional second image: only add one if it shows something the hero cannot. The page does not need it.
5. `npm run ship` builds, refuses to continue while the hero is still a placeholder, then deploys to the existing `sikawise` Pages project.
6. Weight check: each hero crop should be roughly 150 KB or less as AVIF. The browser downloads one crop only (the one for its screen).
