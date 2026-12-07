/** CSS properties whose values are colours (kebab-case). */
export const COLOR_PROPERTIES = new Set([
  "color",
  "background",
  "background-color",
  "background-image",
  "border",
  "border-color",
  "border-top",
  "border-right",
  "border-bottom",
  "border-left",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "border-block-color",
  "border-inline-color",
  "outline",
  "outline-color",
  "fill",
  "stroke",
  "box-shadow",
  "text-shadow",
  "caret-color",
  "accent-color",
  "column-rule",
  "column-rule-color",
  "text-decoration",
  "text-decoration-color",
  "stop-color",
  "flood-color",
  "lighting-color",
  "scrollbar-color",
]);

export function kebab(camel: string): string {
  return camel.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

// prettier-ignore
const NAMED = ["aliceblue","antiquewhite","aqua","aquamarine","azure","beige","bisque","black","blanchedalmond","blue","blueviolet","brown","burlywood","cadetblue","chartreuse","chocolate","coral","cornflowerblue","cornsilk","crimson","cyan","darkblue","darkcyan","darkgoldenrod","darkgray","darkgreen","darkgrey","darkkhaki","darkmagenta","darkolivegreen","darkorange","darkorchid","darkred","darksalmon","darkseagreen","darkslateblue","darkslategray","darkslategrey","darkturquoise","darkviolet","deeppink","deepskyblue","dimgray","dimgrey","dodgerblue","firebrick","floralwhite","forestgreen","fuchsia","gainsboro","ghostwhite","gold","goldenrod","gray","green","greenyellow","grey","honeydew","hotpink","indianred","indigo","ivory","khaki","lavender","lavenderblush","lawngreen","lemonchiffon","lightblue","lightcoral","lightcyan","lightgoldenrodyellow","lightgray","lightgreen","lightgrey","lightpink","lightsalmon","lightseagreen","lightskyblue","lightslategray","lightslategrey","lightsteelblue","lightyellow","lime","limegreen","linen","magenta","maroon","mediumaquamarine","mediumblue","mediumorchid","mediumpurple","mediumseagreen","mediumslateblue","mediumspringgreen","mediumturquoise","mediumvioletred","midnightblue","mintcream","mistyrose","moccasin","navajowhite","navy","oldlace","olive","olivedrab","orange","orangered","orchid","palegoldenrod","palegreen","paleturquoise","palevioletred","papayawhip","peru","pink","plum","powderblue","purple","rebeccapurple","red","rosybrown","royalblue","saddlebrown","salmon","sandybrown","seagreen","seashell","sienna","silver","skyblue","slateblue","slategray","slategrey","snow","springgreen","steelblue","tan","teal","thistle","tomato","turquoise","violet","wheat","white","whitesmoke","yellow","yellowgreen"];
const NAMED_RE = new RegExp(`(?<![\\w-])(${NAMED.join("|")})(?![\\w-])`, "i");
const HEX_RE = /(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/;
const FN_RE = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;

/** Remove var(...) and url(...) so fallbacks and data URIs don't count as literals. */
function stripIndirections(value: string): string {
  let out = value;
  for (const fn of ["var(", "url(", "env("]) {
    let i = out.toLowerCase().indexOf(fn);
    while (i !== -1) {
      let depth = 0;
      let j = i + fn.length - 1;
      for (; j < out.length; j++) {
        if (out[j] === "(") depth++;
        else if (out[j] === ")" && --depth === 0) break;
      }
      out = out.slice(0, i) + out.slice(j + 1);
      i = out.toLowerCase().indexOf(fn);
    }
  }
  return out;
}

/** The first hard-coded colour literal in a CSS value, if any. */
export function findColorLiteral(value: string): string | undefined {
  const v = stripIndirections(value);
  const hex = HEX_RE.exec(v);
  if (hex) return hex[0];
  const fn = FN_RE.exec(v);
  if (fn) return v.slice(fn.index, v.indexOf(")", fn.index) + 1 || undefined);
  const named = NAMED_RE.exec(v);
  return named ? named[1] : undefined;
}

/** Tailwind arbitrary colour utilities: bg-[#fff], text-[rgb(0_0_0)], border-[oklch(...)]. */
export const TAILWIND_ARBITRARY_COLOR =
  /(?<![\w-])(?:[a-z0-9-]+:)*(?:bg|text|border(?:-[trblxy])?|ring|ring-offset|fill|stroke|from|via|to|outline|decoration|shadow|accent|caret|divide|placeholder)-\[(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch|oklab|lab|lch)\([^\]\s]*\))\]/g;
