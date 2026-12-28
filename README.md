# Zaid Shaikh, portfolios

This repository holds two versions of my portfolio. Both are plain HTML, CSS and JavaScript, with 3D made in three.js.

| Professional | Dragon |
| --- | --- |
| [![Professional portfolio: a camera lens beside the headline Software for Windows, Android and the web](professional/images/share.jpg)](https://awakenzombie42.github.io/portfolio/professional/) | [![Dragon portfolio: a dragon flying through a purple cave behind the name Zaid Shaikh](dragon/images/share.jpg)](https://awakenzombie42.github.io/portfolio/dragon/) |
| For clients and employers. The camera lens on the first screen has working exposure, white balance and focus controls. | For fun. A dragon flies around a cave, follows your mouse and breathes fire when you click. |
| **[Open the professional portfolio](https://awakenzombie42.github.io/portfolio/professional/)** | **[Open the dragon portfolio](https://awakenzombie42.github.io/portfolio/dragon/)** |
| Code: [`professional/`](professional) | Code: [`dragon/`](dragon) |

The main link, https://awakenzombie42.github.io/portfolio/, opens the professional one.

## Working on them

- Content is in each folder's `index.html`.
- The 3D is in `professional/src/lens.js` and `dragon/src/dragon.js`. After changing one, run `npm install` and `npm run build` in that folder.
- To preview, run `python -m http.server` in the folder above this one and open `/portfolio/`.
- After changing a CSS or JS file, raise the `?v=` numbers in that site's files so browsers fetch the new one.
- A push to `main` updates both sites in about a minute.
