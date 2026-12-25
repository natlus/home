<img src="src/assets/natlus-logo.png" alt="natlus" width="480">

# home

My personal site, built with [Astro](https://astro.build), React and Tailwind CSS.

## Development

Requires [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev
```

The dev server runs at `localhost:4321`.

## Commands

| Command        | Action                    |
| :------------- | :------------------------ |
| `pnpm dev`     | Start the dev server      |
| `pnpm build`   | Build the site to `dist/` |
| `pnpm preview` | Preview the build locally |
| `pnpm format`  | Format with oxfmt         |
| `pnpm lint`    | Lint with oxlint          |

## Structure

- `src/pages`: home, projects, the concept, the nice-shot theme page and playground, and the 404
- `src/components`: shared components
- `src/layouts`: the page layout
- `src/styles`: global and nice-shot styles
- `wasm`: nice-shot's generator as WebAssembly, for the playground

The built module is committed as `src/assets/nice-shot.wasm`. To pick up a new version of nice-shot, change `rev` in `wasm/package.blood`, run `blood pkg lock` in `wasm`, then `wasm/build.sh`. It needs [Blood](https://blood-lang.org) 0.0.20 and Homebrew's `llvm@22` and `lld@22`.
