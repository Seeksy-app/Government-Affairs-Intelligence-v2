# Glossy 3D icons

The app's 3D icons (`client/public/icons/3d/*.webp`) are pre-rendered here with
three.js. The app itself only shows the images.

Each icon is built from simple shapes in `index.html` (the `B` object, one
function per icon) using five shared materials: primary (Signal Blue), dark
(Capitol Navy), light, accent (Civic Red) and muted. `FINISHES.glossy` holds
the colors; `FINISHES.capitol` is the darker alternative.

To change or add an icon:

1. Edit its builder in `index.html` (add the name to `ICONS` too).
2. Start the save server, pointing it at the output folder:
   `node script/icons-3d/server.mjs client/public/icons/3d`
3. Open http://localhost:5178 in a browser and run
   `await window.__exportIcons(192)` in the console. Every icon is rendered,
   trimmed, padded 4%, and saved as a 192px WebP.
4. Add the name to `ICON_3D` in `client/src/components/icon-3d.tsx`.
