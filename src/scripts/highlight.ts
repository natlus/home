// Just enough highlighting for the files nice-shot generates. The classes are
// the ones in CodeSample.astro.
type Rules = Record<string, RegExp>;

const string = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/;
// Leaves out what can start a string or a color
const punctuation = /[^\w\s"'#]+/;

const lua: Rules = {
  c: /--.*/,
  s: string,
  k: /\b(?:and|break|do|else|elseif|end|for|function|if|in|local|not|or|repeat|return|then|until|while)\b/,
  n: /\b(?:true|false|nil|\d+(?:\.\d+)?)\b/,
  b: /\b(?:error|ipairs|pairs|require|tostring|type)(?=\()/,
  f: /\b[a-z_]\w*(?=\()/i,
  p: punctuation,
};

const json: Rules = {
  v: /"(?:\\.|[^"\\\n])*"(?=\s*:)/,
  s: string,
  n: /\b(?:true|false|null|\d+(?:\.\d+)?)\b/,
  p: punctuation,
};

const css: Rules = {
  c: /\/\*[^]*?\*\//,
  s: string,
  v: /--[\w-]+/,
  f: /\b[\w-]+(?=\()/,
  n: /#[\da-f]{3,8}\b|\b\d+\b/,
  p: punctuation,
};

const xml: Rules = {
  c: /<!--[^]*?-->/,
  g: /(?<=<[/?!]?)[\w:]+/,
  a: /\b[\w:]+(?==")/,
  s: string,
  n: /#[\da-f]{6}\b/,
  p: /[<>/?!=]+/,
};

// TOML, YAML and plain key = value files. A # only starts a comment at the
// start of a line, since it can also be a color.
const config: Rules = {
  c: /^[ \t]*#.*/,
  t: /^\[.*\]$/,
  v: /(?:"[^"\n]*"|\w[\w.-]*)(?=\s*[:=])/,
  s: string,
  n: /#[\da-f]{6}\b|\b(?:true|false|\d+)\b/,
  p: punctuation,
};

const languages: Record<string, Rules> = { lua, json, css, tmTheme: xml };

export function escapeHtml(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
}

export function highlight(code: string, path: string) {
  const rules = languages[path.split(".").at(-1)!] ?? config;
  // Whole words come last, so nothing matches halfway into one
  const pattern = new RegExp(
    [
      ...Object.entries(rules).map(
        ([name, { source }]) => `(?<${name}>${source})`,
      ),
      String.raw`\w+`,
    ].join("|"),
    "gm",
  );
  let html = "";
  let end = 0;
  for (const match of code.matchAll(pattern)) {
    html += escapeHtml(code.slice(end, match.index));
    end = match.index + match[0].length;
    const text = escapeHtml(match[0]);
    const name = Object.entries(match.groups!).find(([, value]) => value)?.[0];
    html += name ? `<span class="${name}">${text}</span>` : text;
  }
  return html + escapeHtml(code.slice(end));
}
