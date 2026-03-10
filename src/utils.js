const NAMED_ENTITIES = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
};

const FORMATTING_TAGS = [
  "strong",
  "em",
  "b",
  "i",
  "mark",
  "small",
  "del",
  "ins",
  "sub",
  "sup",
];

export function decodeHtmlEntities(value) {
  if (typeof value !== "string") {
    return value;
  }

  return value.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    }

    if (entity.startsWith("#")) {
      return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
    }

    return NAMED_ENTITIES[entity] ?? match;
  });
}

export function stripHtml(value, preserveFormatting = false) {
  const htmlRegex = preserveFormatting
    ? new RegExp(
        `<\\/?(?!\\/?(?:${FORMATTING_TAGS.join("|")})\\b)[^>]*>`,
        "gi",
      )
    : /<[^>]*>/gi;

  return value.replace(htmlRegex, "");
}

export function parseXmlAttributes(rawAttributes) {
  const attributes = {};
  const attributeRegex = /(\w+)="([^"]*)"/g;
  let match = attributeRegex.exec(rawAttributes);

  while (match) {
    attributes[match[1]] = match[2];
    match = attributeRegex.exec(rawAttributes);
  }

  return attributes;
}

export function parseTranscriptXml(rawXml, preserveFormatting = false) {
  const snippets = [];
  const textRegex = /<text\b([^>]*)>([\s\S]*?)<\/text>/gi;
  let match = textRegex.exec(rawXml);

  while (match) {
    const attributes = parseXmlAttributes(match[1]);
    const text = stripHtml(decodeHtmlEntities(match[2]), preserveFormatting);

    snippets.push({
      text,
      start: Number.parseFloat(attributes.start ?? "0"),
      duration: Number.parseFloat(attributes.dur ?? "0"),
    });

    match = textRegex.exec(rawXml);
  }

  return snippets;
}

export function formatLanguageDescription(lines) {
  if (lines.length === 0) {
    return "None";
  }

  return lines.map((line) => ` - ${line}`).join("\n");
}