# Zaid Shaikh, portfolios

This repository holds two versions of my portfolio. Both are plain HTML, CSS and JavaScript, and the dragon one uses three.js for its 3D.

| Professional | Dragon |
| --- | --- |
| [![Professional portfolio: a black BMW M4 driving past a city under the headline I build software for Windows, Android and the web](professional/images/share.jpg)](https://awakenzombie42.github.io/portfolio/professional/) | [![Dragon portfolio: a dragon flying through a purple cave behind the name Zaid Shaikh](dragon/images/share.jpg)](https://awakenzombie42.github.io/portfolio/dragon/) |
| For clients and employers. My work, certifications and experience, with a BMW M4 driving from a city through mountains and a beach into space. | For fun. A dragon flies around a cave, follows your mouse and breathes fire when you click. |
| **[Open the professional portfolio](https://awakenzombie42.github.io/portfolio/professional/)** | **[Open the dragon portfolio](https://awakenzombie42.github.io/portfolio/dragon/)** |
| Code: [`professional/`](professional) | Code: [`dragon/`](dragon) |

The main link, https://awakenzombie42.github.io/portfolio/, opens the professional one.

## Working on them

- Content is in each folder's `index.html`.
- The drive is drawn in `professional/js/main.js` and needs no build step.
- The dragon is in `dragon/src/dragon.js`. After changing it, run `npm install` and `npm run build` in `dragon`.
- To preview, run `python -m http.server` in the folder above this one and open `/portfolio/`.
- After changing a CSS or JS file, raise the `?v=` numbers in that site's files so browsers fetch the new one.
- A push to `main` updates both sites in about a minute.

## Credits

The car on the professional portfolio is drawn from the 3D model [BMW M4](https://sketchfab.com/3d-models/bmw-m4-4f23f654344945e2b291a957e5d2025a) by SABLE, based on [BMW M4 Modified Widebody](https://sketchfab.com/3d-models/bmw-m4-modified-widebody-knitro-builds-6e325ec23a0f41c08366472b34b8f8c8) by keyframesvisual, both under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). I turned it into a flat side view and changed the colours.
