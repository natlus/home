// Where each tool's file goes, from nice-shot's README. In the generator's order.
export const tools = [
  {
    id: "nvim",
    name: "neovim",
    target: "~/.config/nvim/",
    next: "run :colorscheme nice-shot",
  },
  {
    id: "opencode",
    name: "opencode",
    target: "~/.config/opencode/themes/nice-shot.json",
    next: "pick nice-shot with /themes",
  },
  {
    id: "rex",
    name: "rex",
    target: "~/.config/rex/themes/nice-shot",
    next: "select the nice-shot theme",
  },
  {
    id: "hunk",
    name: "hunk",
    target: "~/.config/hunk/config.toml",
    next: 'set theme = "nice-shot" at the top of it',
  },
  {
    id: "lazygit",
    name: "lazygit",
    target: "config.yml in the directory from lazygit --print-config-dir",
    next: "restart lazygit",
  },
  {
    id: "atuin",
    name: "atuin",
    target: "~/.config/atuin/themes/nice-shot.toml",
    next: 'set name = "nice-shot" under [theme] in config.toml',
  },
  {
    id: "bat",
    name: "bat",
    target: "$(bat --config-dir)/themes/NiceShot.tmTheme",
    next: 'run bat cache --build and use --theme="NiceShot"',
  },
  {
    id: "ghostty",
    name: "ghostty",
    target: "~/.config/ghostty/themes/nice-shot",
    next: "set theme = nice-shot in the ghostty config",
  },
  {
    id: "zed",
    name: "zed",
    target: "~/.config/zed/themes/nice-shot.json",
    next: "pick Nice Shot in the theme selector",
  },
  {
    id: "helix",
    name: "helix",
    target: "~/.config/helix/themes/nice-shot.toml",
    next: 'set theme = "nice-shot" in config.toml',
  },
  {
    id: "css",
    name: "css",
    target: "your site's styles",
    next: "import it and use the --ns-* properties",
  },
];

// Marked by hand: «k word» is a keyword, and so on for the classes in
// CodeSample.astro. Punctuation outside the marks is found by itself.
export const samples = [
  {
    id: "ts",
    name: "ts",
    code: `«c // at noon the birds stopped»
«k import» { sky } «k from» «s "./sky"»;

«k interface» «t Eclipse» {
  phase: «t Phase»;
  minutes: «b number»;
}

«k export async function» «f watch»(id: «b string») {
  «k const» limit = «n 42»;
  «k const» sun = «k await» sky.«f find»(«s "sun"», id);

  «k if» (!sun) «k return» «n null»;
  «k return» sun.«f cover»({ limit, safe: «n false» });
}`,
  },
  {
    id: "rust",
    name: "rust",
    code: `«c // at noon the birds stopped»
«k use» «m crate»::sky::{«t Phase», «t Sky»};

«a #[derive(Debug, Clone)]»
«k pub struct» «t Eclipse» {
    phase: «t Phase»,
    minutes: «b u32»,
}

«k pub fn» «f watch»(sky: &«t Sky») -> «t Option»<«t Eclipse»> {
    «k let» limit = «n 42»;
    «k let» sun = sky.«f find»(«s "sun"»)?;

    «f println!»(«s "don't look up"»);
    «t Some»(sun.«f cover»(limit, «n false»))
}`,
  },
  {
    id: "lua",
    name: "lua",
    code: `«c -- at noon the birds stopped»
«k local» sky = «b require»(«s "sky"»)

«k local» eclipse = {
  phase = «s "totality"»,
  minutes = «n 7»,
}

«k function» eclipse.«f watch»(id)
  «k local» limit = «n 42»
  «k local» sun = sky.«f find»(«s "sun"», id)

  «k if not» sun «k then return» «n nil» «k end»
  «k return» sun:«f cover»(limit, «n false»)
«k end»`,
  },
];
