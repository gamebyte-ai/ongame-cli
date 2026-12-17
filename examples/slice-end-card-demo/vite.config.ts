import { defineConfig } from 'vite';

// The preview/dev server binds loopback by default so a scaffolded game is
// never exposed on the local network from a developer's machine. Vite serves
// the project filesystem and has had host-header / DNS-rebinding issues, so a
// `0.0.0.0` bind would let anyone on the same Wi-Fi reach the running game and
// dev server. The preview flow already reads the "Local:" URL, not "Network:",
// so loopback is the aligned default. Opt into LAN exposure explicitly
// (e.g. on-device testing) with ONGAME_PREVIEW_HOST=0.0.0.0.
const host = process.env.ONGAME_PREVIEW_HOST ?? '127.0.0.1';

export default defineConfig({
  // A published game is served from a SUB-PATH, not from the domain root. With the default
  // `base: '/'` every emitted asset URL starts with a leading slash, so the built page asks the
  // host's root for files that live several segments down and every one of them 404s — a game that
  // runs perfectly on `vite preview` and is a black screen the moment it is published. Relative
  // base makes the bundle location-independent.
  //
  // The one thing that must STAY root-absolute is a reference to a file in `public/` written by
  // hand (`/favicon.svg`, and the `/src/main.ts` in index.html): Vite only recognises those as
  // public assets when the URL starts with `/`, and rewrites them against `base` itself. Do not
  // "fix" them to match this setting, and never prepend `import.meta.env.BASE_URL` on top of a
  // path that Vite has already resolved.
  base: './',

  // Answers "is the page I am looking at actually the build I just made?" without guesswork.
  // Read it from the diagnostics surface; a stale dev server is otherwise indistinguishable from
  // a change that did not take.
  define: { __BUILD_STAMP__: JSON.stringify(new Date().toISOString()) },

  optimizeDeps: {
    // gamelabs.js resolves its own bundled skin assets with `new URL(..., import.meta.url)`.
    // Pre-bundling rewrites that module's location, so the URLs resolve against the wrong
    // directory and every framework-supplied texture 404s — which renders as missing art rather
    // than as an error.
    exclude: ['@gamebyte/gamelabsjs'],
    include: ['pixi.js', '@pixi/layout', '@pixi/ui', 'three', 'typed-signals', 'eventemitter3'],
  },

  resolve: {
    // Two copies of three.js in one graph is not a duplicate dependency, it is two different
    // classes with the same name: `instanceof` fails across the boundary and the symptoms are
    // absurd (a mesh that cannot be added to a scene, a crash inside the layout engine). Same for
    // pixi.js, which additionally registers renderer systems by import side effect.
    dedupe: ['three', 'pixi.js', '@pixi/layout', '@pixi/ui'],
  },

  build: {
    rollupOptions: {
      output: {
        // DO NOT DELETE THIS RULE. It is the load-bearing half of the fix for the silent
        // black-screen failure described at the top of `src/main.ts`.
        //
        // Pixi v8 registers its renderer systems by IMPORT SIDE EFFECT, and `Application.init()`
        // pulls its browser-environment extension in through a dynamic `import()`. Left to itself
        // Rollup splits pixi.js into dozens of chunks (`browserAll`, `WebGLRenderer`,
        // `CanvasRenderer`, `BitmapFont`, …) and init ends up awaiting a promise nothing settles.
        //
        // MEASURED on production bundles of this template: with this rule removed, the `hud2d`
        // canvas is never created, `window.__game` stays undefined, and THE CONSOLE IS CLEAN —
        // there is no error to search for. The dev server is unaffected, so the only way to see
        // it is `npm run build && npm run preview`.
        //
        // `inlineDynamicImports` is NOT an alternative: it reorders evaluation and trades this
        // for a temporal-dead-zone error instead.
        manualChunks: (id: string) => (id.includes('node_modules/pixi.js') ? 'pixi' : undefined),
      },
    },
  },

  server: { port: 5173, host },
  // The build is what ships, so the build is what gets verified. Anything asserted only against
  // the dev server is an assertion about a bundle nobody will ever load.
  preview: { port: 4173, host },
});
