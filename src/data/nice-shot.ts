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
    id: "blood",
    name: "blood",
    code: `«c // at noon the birds stopped»
«k pub struct» «t Eclipse» {
    phase: «t Phase»
    minutes: «b u32» = «n 7»
}

«k pub fn» «f watch»(sky: «t Sky») -> «t Eclipse» {
    «k let» limit = «n 42»
    «k let» .«t Some»(sun) = sky.«f find»(«s "sun"») «k else» {
        «k return» «t Eclipse» { phase: .«t Partial» }
    }

    «k let» minutes = sun.«f cover»(limit)
    «t Eclipse» { phase: .«t Total», minutes }
}`,
  },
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
    id: "python",
    name: "python",
    code: `«c # at noon the birds stopped»
«k from» «m sky» «k import» «t Phase», find

«a @dataclass»
«k class» «t Eclipse»:
    phase: «t Phase»
    minutes: «b int» = «n 7»

«k async def» «f watch»(id: «b str») -> «t Eclipse» | «n None»:
    limit = «n 42»
    sun = «k await» «f find»(«s "sun"», id)

    «k if not» sun:
        «k return» «n None»
    «k return» sun.«f cover»(limit, safe=«n False»)`,
  },
  {
    id: "go",
    name: "go",
    code: `«c // at noon the birds stopped»
«k type» «t Eclipse» «k struct» {
  Phase   «t Phase»
  Minutes «b int»
}

«k func» «f Watch»(id «b int») (*«t Eclipse», «b error») {
  «k const» limit = «n 42»
  sun, err := «f Find»(«s "sun"», id)

  «k if» err != «n nil» {
    «k return» «n nil», err
  }
  «k return» sun.«f Cover»(limit, «n false»), «n nil»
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
    id: "java",
    name: "java",
    code: `«c // at noon the birds stopped»
«k record» «t Eclipse»(«t Phase» phase, «b int» minutes) {}

«k class» «t Sky» {
  «k static final» «b int» LIMIT = «n 42»;

  «t Eclipse» «f watch»(«b int» id) {
    «k var» sun = «f find»(«s "sun"», id);

    «k if» (sun == «n null») {
      «k return» «n null»;
    }
    «k return» sun.«f cover»(LIMIT, «n false»);
  }
}`,
  },
  {
    id: "c",
    name: "c",
    code: `«c // at noon the birds stopped»
«k typedef struct» {
  «t Phase» phase;
  «b int» minutes;
} «t Eclipse»;

«b int» «f watch»(«t Eclipse» *out, «b int» id) {
  «k const» «b int» limit = «n 42»;
  «t Sun» *sun = «f sky_find»(«s "sun"», id);

  «k if» (sun == «n NULL») «k return» -«n 1»;
  out->minutes = «n 7»;
  «k return» «f sun_cover»(sun, limit, «n false»);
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
  {
    id: "html",
    name: "html",
    code: `«c <!-- at noon the birds stopped -->»
<«g article» «a class»=«s "eclipse"»>
  <«g h1»>totality</«g h1»>
  <«g p»>
    look away for <«g b»>7 minutes</«g b»>.
  </«g p»>

  <«g img»
    «a src»=«s "/corona.png"»
    «a alt»=«s "a black sun"»
    «a width»=«s "42"»
  />
  <«g a» «a href»=«s "/sky"»>watch the sky</«g a»>
</«g article»>`,
  },
];
