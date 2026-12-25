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

- `src/pages`: home, projects, the concept, the nice-shot theme page and the 404
- `src/components`: shared components
- `src/layouts`: the page layout
- `src/styles`: global and nice-shot styles
