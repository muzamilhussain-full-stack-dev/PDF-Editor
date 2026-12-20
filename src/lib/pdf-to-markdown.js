/**
 * PDF -> Markdown conversion core.
 *
 * Reuses the block extraction from pdf-to-word.js (headings detected from
 * font size, bold/italic runs kept) and renders those blocks as clean
 * Markdown: `#`/`##` headings, `**bold**`, `*italic*`, bullet and
 * numbered lists, and a `---` rule between PDF pages.
 */

function escapeMarkdown(text) {
  // Escape characters that would change meaning at the start of a line or
  // inside emphasis. Keep it light so ordinary prose stays readable.
  return text
    .replace(/\\/g, "\\\\")
    .replace(/([`*_[\]])/g, "\\$1")
    .replace(/^(\s*)([#>])(\s)/, "$1\\$2$3");
}

function runToMarkdown(run) {
  const core = run.text.trim();
  if (!core) return "";
  const escaped = escapeMarkdown(core);
  if (run.bold && run.italic) return `***${escaped}***`;
  if (run.bold) return `**${escaped}**`;
  if (run.italic) return `*${escaped}*`;
  return escaped;
}

function blockText(block) {
  return block.runs
    .map(runToMarkdown)
    .filter(Boolean)
    .join(" ")
    .replace(/\s+([,.;:!?%)\]])/g, "$1")
    .replace(/([([])\s+/g, "$1")
    .trim();
}

const BULLET = /^[•·▪◦*-]\s+(.*)$/;
const NUMBERED = /^(\d+)[.)]\s+(.*)$/;

/** blocks from pagesToBlocks() -> a Markdown string. */
export function blocksToMarkdown(blocks) {
  const parts = [];
  for (const block of blocks) {
    if (block.style === "PageBreak") {
      parts.push("---");
      continue;
    }
    const text = blockText(block);
    if (!text) continue;
    if (block.style === "Heading1") {
      parts.push(`# ${text.replace(/\*\*/g, "")}`);
    } else if (block.style === "Heading2") {
      parts.push(`## ${text.replace(/\*\*/g, "")}`);
    } else {
      const bullet = text.match(BULLET);
      const numbered = text.match(NUMBERED);
      if (bullet) parts.push(`- ${bullet[1]}`);
      else if (numbered) parts.push(`${numbered[1]}. ${numbered[2]}`);
      else parts.push(text);
    }
  }
  return parts.join("\n\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export function markdownToBlob(markdown) {
  return new Blob([markdown], { type: "text/markdown;charset=utf-8" });
}
