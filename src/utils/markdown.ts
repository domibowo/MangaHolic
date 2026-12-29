// Sebagian kecil markdown yang benar-benar muncul di deskripsi MangaDex.

export interface Span {
  text: string;
  bold?: boolean;
  italic?: boolean;
  url?: string;
}

export type Block = { type: 'text'; spans: Span[] } | { type: 'rule' };

type Style = Omit<Span, 'text'>;

// Urutannya penting: link lebih dulu, supaya `_` di dalam URL tidak dibaca miring.
const INLINE = new RegExp(
  [
    // [label](url), label boleh berkurung siku, url boleh berkurung biasa.
    /\[((?:[^[\]\n]|\[[^\]\n]*\])*)\]\(((?:[^()\s]|\([^()\s]*\))*(?:\([^\n]*?\))?)\)/,
    /\*\*(.+?)\*\*/,
    /__(.+?)__/,
    /\*(?![\s*])([^*\n]*?[^\s*])\*/,
    // `_` hanya di tepi kata, supaya nama_file_seperti_ini utuh.
    /(?<![\w/])_(?![\s_])([^_\n]*?[^\s_])_(?![\w/])/,
    // URL polos dilewati utuh sebagai teks.
    /(https?:\/\/\S+)/,
  ]
    .map((pattern) => pattern.source)
    .join('|'),
  'g',
);

function parseInline(source: string, style: Style): Span[] {
  const spans: Span[] = [];
  let end = 0;
  for (const match of source.matchAll(INLINE)) {
    const [whole, label, url, bold, boldAlt, italic, italicAlt, bareUrl] = match;
    spans.push({ ...style, text: source.slice(end, match.index) });
    end = match.index + whole.length;
    if (label !== undefined) {
      // Isinya ditulis siapa saja: selain web, cukup labelnya.
      spans.push(...parseInline(label, /^https?:\/\//i.test(url) ? { ...style, url } : style));
    } else if (bold ?? boldAlt) {
      spans.push(...parseInline(bold ?? boldAlt, { ...style, bold: true }));
    } else if (italic ?? italicAlt) {
      spans.push(...parseInline(italic ?? italicAlt, { ...style, italic: true }));
    } else {
      spans.push({ ...style, text: bareUrl });
    }
  }
  spans.push({ ...style, text: source.slice(end) });
  return spans;
}

/** Gabungkan potongan bersebelahan yang gayanya sama. */
function merge(spans: Span[]): Span[] {
  const merged: Span[] = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (!span.text) {
      continue;
    }
    if (last && last.bold === span.bold && last.italic === span.italic && last.url === span.url) {
      last.text += span.text;
    } else {
      merged.push({ ...span });
    }
  }
  return merged;
}

const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const HEADING = /^#{1,6}\s+/;
const BULLET = /^(\s*)[-*+]\s+/;

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  let lines: string[] = [];

  function flush() {
    const paragraph = lines.join('\n').trim();
    lines = [];
    if (!paragraph) {
      return;
    }
    const spans = paragraph.split('\n').flatMap((line, index) => {
      const heading = HEADING.test(line);
      const content = line.replace(HEADING, '').replace(BULLET, '$1• ');
      return [{ text: index ? '\n' : '' }, ...parseInline(content, heading ? { bold: true } : {})];
    });
    blocks.push({ type: 'text', spans: merge(spans) });
  }

  for (const line of source.replace(/\r\n?/g, '\n').split('\n')) {
    if (!RULE.test(line)) {
      lines.push(line);
      continue;
    }
    flush();
    // Tidak ada garis di awal, atau dua garis berurutan.
    if (blocks.length && blocks[blocks.length - 1].type !== 'rule') {
      blocks.push({ type: 'rule' });
    }
  }
  flush();

  if (blocks[blocks.length - 1]?.type === 'rule') {
    blocks.pop();
  }
  return blocks;
}
