import TurndownService from 'turndown';
import { parse } from 'node-html-parser';

// Configure Turndown to preserve paragraphs and <br> as newlines
const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  emDelimiter: '*',
});

// Preserve single <br> as newline and consecutive <br> as double newline
turndown.addRule('preserveBr', {
  filter: 'br',
  replacement: function () {
    return '\n';
  }
});

// Ensure block elements are separated by blank lines to avoid paragraph collapse
const blockTags = [
  'p','div','section','article','header','footer','aside',
  'h1','h2','h3','h4','h5','h6','ul','ol','li','pre','blockquote','figure','figcaption'
];
turndown.addRule('blockSeparation', {
  filter: (node) => blockTags.includes(node.nodeName.toLowerCase()),
  replacement: function (content, node) {
    // Trim but keep internal newlines; add blank lines around blocks
    const text = content.replace(/\s+$/g, '');
    // For list items, avoid extra dashes; Turndown will add list markers separately
    if (node.nodeName.toLowerCase() === 'li') {
      return text + '\n';
    }
    return '\n\n' + text + '\n\n';
  }
});

// node-html-parser serializes non-ASCII characters as numeric entities.
// Decode those back to UTF-8 so translated novel content stays readable on disk.
function decodeNonAsciiNumericEntities(html: string): string {
  return html
    .replace(/&#x([0-9a-f]+);/gi, (match, hex) => {
      const codePoint = parseInt(hex, 16);
      return codePoint >= 0x80 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    })
    .replace(/&#(\d+);/g, (match, decimal) => {
      const codePoint = parseInt(decimal, 10);
      return codePoint >= 0x80 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    });
}

export function sanitizeHtml(html: string): string {
  const root = parse(html);
  root.querySelectorAll('script, style, noscript, iframe, link, meta').forEach((node) => node.remove());

  // Remove Kakuyomu site furniture and ads by ids/classes and prefixes
  const furnitureSelectors = [
    '.ad', '.ads', '.advertisement',
    '.widget-ad', '.widget-ad-pcDoubleRectangle',
    '#episodeFooter', '#episode-bottomAd-PC',
    '#contentMain-previousEpisode', '#contentMain-nextEpisode',
    '.widget-work-episodeNavigation',
    '.next', '.prev',
    '.share', '.social',
    '.footer', '#worksBottomAd',
    '.comments', '.comment', '.loginPrompt', '.signup',
    '.related-works', '.related', '.recommend', '.pager',
    '[id^="js-ad-"]', '[id^="ad-"]'
  ].join(',');
  root.querySelectorAll(furnitureSelectors).forEach((node) => node.remove());

  // Remove inline event handlers
  root.querySelectorAll('[onload],[onclick],[onerror],[onmouseover],[onmouseout],[onchange],[onsubmit]').forEach((el) => {
    for (const name of Object.keys(el.attributes)) {
      if (name.toLowerCase().startsWith('on')) {
        el.removeAttribute(name);
      }
    }
  });

  // Normalize whitespace without collapsing paragraph boundaries
  root.querySelectorAll('p, div, li, section, article').forEach((el) => {
    const txt = el.textContent.replace(/\u00A0/g, ' ').replace(/[ \t]+/g, ' ').trim();
    if (txt.length) el.textContent = txt;
  });

  // Ensure <br> remain as explicit line breaks
  // no-op loop keeps them intact for downstream conversion
  root.querySelectorAll('br').forEach(() => { /* keep */ });

  // Prefer body inner HTML if present
  return decodeNonAsciiNumericEntities(root.querySelector('body')?.innerHTML || root.innerHTML || html);
}

export function htmlToText(html: string): string {
  const root = parse(html);
  // Convert <br> to newline tokens, then gather block texts with blank lines
  root.querySelectorAll('br').forEach((node) => node.replaceWith('\n'));
  const blocks = root
    .querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, pre, blockquote, div, section, article')
    .map(el => el.textContent.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim())
    .filter(Boolean);
  return blocks.join('\n\n');
}

export function htmlToMarkdown(html: string): string {
  // Let turndown handle with our rules; then normalize
  let md = turndown.turndown(html);

  // Convert stray <br> that may have serialized to <br> text into newlines (safety)
  md = md.replace(/<br\s*\/?>/gi, '\n');

  return md
    .replace(/\r\n/g, '\n')
    // collapse 3+ newlines to 2 to keep paragraph separation
    .replace(/\n{3,}/g, '\n\n')
    // trim excessive spaces on lines
    .split('\n').map(l => l.replace(/[ \t]+$/g, '')).join('\n')
    .trim();
}
