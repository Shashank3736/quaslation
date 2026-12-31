import { parse, HTMLElement } from 'node-html-parser';

export type TocEpisode = {
  episodeId: string;
  url: string;
  title: string;
  publishedAt?: string;
};

export type TocVolume = {
  number: number;
  title: string;
  episodes: TocEpisode[];
};

export type WorkParseResult = {
  workId: string;
  title: string;
  synopsisHtml: string | null;
  synopsisText: string | null;
  synopsisMarkdown: string | null; // to be filled by convert util later if needed
  volumes: TocVolume[];
};

export type EpisodeParseResult = {
  title: string;
  html: string;        // cleaned inner HTML
  publishedAt?: string;
  updatedAt?: string;
};

function textOf(root: HTMLElement, selector: string): string {
  return root.querySelector(selector)?.textContent.trim() || '';
}

export function extractWorkIdFromUrl(url: string): string {
  const m = url.match(/works\/(\d+)/);
  if (!m) throw new Error('Unable to determine workId from URL');
  return m[1];
}

export function parseWorkPage(html: string, workUrl: string): WorkParseResult {
  const root = parse(html);
  const workId = extractWorkIdFromUrl(workUrl);

  // Title from og:title or main heading
  const title = root.querySelector('meta[property="og:title"]')?.getAttribute('content')
    || textOf(root, 'h1')
    || textOf(root, 'title')
    || 'Unknown Title';

  // Synopsis: prioritize long-form introduction blocks; exclude catchphrases/short blurbs
  let synopsisHtml: string | null = null;

  // Remove known short tagline/catchphrase blocks to avoid false synopsis
  root.querySelectorAll('.catchphrase, .work-catchphrase, .tagline, .lead, .summary-short').forEach((node) => node.remove());

  // Common Kakuyomu introduction containers (long-form)
  const introCandidates: string[] = [
    '#work-introduction',
    '.work-introduction',
    '.widget-work-introduction',
    'section#introduction',
    'section.work-introduction',
    'article .introduction',
    'article .work-introduction',
    // Sometimes inside main content
    'main .work-introduction',
    'main [class*="introduction"]'
  ];

  function cleanIntro(node: HTMLElement) {
    node.querySelectorAll('script, style, noscript, iframe, link, meta').forEach((el) => el.remove());
    node.querySelectorAll(
      [
        '.share','.social','.footer','.next','.prev','.ad','.ads','.advertisement',
        '.widget-ad', '#worksBottomAd', '[id^="js-ad-"]', '[id^="ad-"]'
      ].join(',')
    ).forEach((el) => el.remove());
  }

  for (const sel of introCandidates) {
    const node = root.querySelector(sel);
    if (node) {
      cleanIntro(node);
      // Require some minimum length to ensure we didn't pick a short blurb
      const html = node.innerHTML.trim();
      const textLen = node.textContent.trim().length;
      if (html && textLen >= 80) {
        synopsisHtml = html;
        break;
      }
    }
  }

  // If not found, try a "概要" or "あらすじ" header section capturing until next header
  if (!synopsisHtml) {
    const overviewHeader = root.querySelectorAll('h1,h2,h3,h4')
      .find((el) => /概要|あらすじ|紹介|イントロダクション/.test(el.textContent.trim()));
    if (overviewHeader) {
      let content = '';
      let cur = overviewHeader.nextElementSibling;
      while (cur && !/^H[1-4]$/i.test(cur.tagName || '')) {
        // stop if we hit obvious non-content widgets
        if (cur.matches('.share, .social, .footer, .ad, .ads, .advertisement')) break;
        content += cur.outerHTML;
        cur = cur.nextElementSibling;
      }
      const html = content.trim();
      const txt = parse(`<div>${html}</div>`).querySelector('div')?.textContent.trim() || '';
      synopsisHtml = txt.length >= 80 ? html : null;
    }
  }

  // Meta description fallbacks (og:description preferred) if still missing
  if (!synopsisHtml) {
    const ogDesc = root.querySelector('meta[property="og:description"]')?.getAttribute('content') || '';
    const metaDesc = root.querySelector('meta[name="description"]')?.getAttribute('content') || '';
    const desc = ogDesc || metaDesc;
    synopsisHtml = desc ? `<p>${desc}</p>` : null;
  }

  // Preserve multi-paragraph text by reading block elements with breaks
  let synopsisText: string | null = null;
  if (synopsisHtml) {
    const synopsisRoot = parse(`<div id="synopsis-root">${synopsisHtml}</div>`).querySelector('#synopsis-root');
    const blocks: string[] = [];
    synopsisRoot?.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, pre, blockquote, div, section, article')
      .forEach((el) => {
        const txt = el.textContent.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
        if (txt) blocks.push(txt);
      });
    synopsisText = blocks.length ? blocks.join('\n\n') : synopsisRoot?.textContent.trim() || null;
  }

  // TOC parsing: sections under "目次" that group chapters by volumes like "第一章 ..."
  // Strategy: find links matching /works/{workId}/episodes/{episodeId} and group them by the nearest preceding chapter header containing "章"
  const allEpisodeLinks = root.querySelectorAll(`a[href*="/works/${workId}/episodes/"]`);

  type Group = { headerTitle: string; episodes: TocEpisode[] };
  const groups: Group[] = [];

  // Build a map of header positions
  const headers = root.querySelectorAll('h2, h3, h4').filter((el) => el.textContent.includes('章'));

  function findNearestHeaderTitle(el: HTMLElement): string {
    // Walk backwards to find the closest header above this link
    let sibling = el.previousElementSibling;
    while (sibling) {
      if (/^H[234]$/i.test(sibling.tagName) && sibling.textContent.includes('章')) {
        return sibling.textContent.trim();
      }
      sibling = sibling.previousElementSibling;
    }
    // If not found in siblings, walk up to parent and repeat
    let parent = el.parentNode;
    while (parent) {
      // Check previous siblings at this level
      let parentSibling = parent.previousElementSibling;
      while (parentSibling) {
        if (/^H[234]$/i.test(parentSibling.tagName) && parentSibling.textContent.includes('章')) {
          return parentSibling.textContent.trim();
        }
        parentSibling = parentSibling.previousElementSibling;
      }
      parent = parent.parentNode;
    }
    return '未分類';
  }

  const seenEpisodeIds = new Set<string>();
  for (const a of allEpisodeLinks) {
    const href = a.getAttribute('href');
    if (!href) continue;
    const em = href.match(/episodes\/(\d+)/);
    if (!em) continue;
    const episodeId = em[1];

    // Skip if we've already processed this episode ID
    if (seenEpisodeIds.has(episodeId)) {
      continue;
    }
    seenEpisodeIds.add(episodeId);

    const url = new URL(href, 'https://kakuyomu.jp').toString();
    const epTitle = a.textContent.trim() || `Episode ${episodeId}`;

    const headerTitle = headers.length ? findNearestHeaderTitle(a) : '未分類';

    // find or create group
    let group = groups.find(g => g.headerTitle === headerTitle);
    if (!group) {
      group = { headerTitle, episodes: [] };
      groups.push(group);
    }
    group.episodes.push({ episodeId, url, title: epTitle });
  }

  // Normalize groups order as they appear on page: using the index in DOM by first episode appearance
  groups.sort((g1, g2) => {
    const first1 = g1.episodes[0]?.episodeId || '';
    const first2 = g2.episodes[0]?.episodeId || '';
    return first1.localeCompare(first2);
  });

  // Assign volume numbers incrementally; attempt to parse "第NN章" numeric
  function parseVolumeNumber(title: string, idx: number): number {
    const m = title.match(/第\s*([一二三四五六七八九十百\d]+)\s*章/);
    if (!m) return idx + 1;
    const token = m[1];
    if (/^\d+$/.test(token)) return parseInt(token, 10);
    // Basic kanji numerals conversion for 1-10 and combinations up to 20
    const map: Record<string, number> = { '一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10 };
    let val = 0;
    if (token.length === 1 && map[token]) return map[token];
    // simple forms like 十一, 十二, 二十, 二十一
    if (token.includes('十')) {
      const parts = token.split('十');
      const tens = parts[0] === '' ? 1 : (map[parts[0]] || 0);
      const ones = parts[1] === '' ? 0 : (map[parts[1]] || 0);
      val = tens * 10 + ones;
      if (val > 0) return val;
    }
    return idx + 1;
  }

  const volumes = groups.map((g, idx) => ({
    number: parseVolumeNumber(g.headerTitle, idx),
    title: g.headerTitle,
    episodes: g.episodes
  }));

  return {
    workId,
    title,
    synopsisHtml,
    synopsisText,
    synopsisMarkdown: null,
    volumes
  };
}

export function parseEpisodePage(html: string): EpisodeParseResult {
  const root = parse(html);

  const title =
    textOf(root, '#contentMain-header .chapter-title') || // Kakuyomu specific
    textOf(root, '#contentMain-header .js-episode-title') || // Kakuyomu specific
    textOf(root, '#contentMain-header') || // Kakuyomu specific
    root.querySelector('meta[property="og:title"]')?.getAttribute('content') ||
    textOf(root, 'h1') ||
    textOf(root, 'title') ||
    'Untitled';

  // timestamps
  const published = root.querySelector('meta[property="article:published_time"]')?.getAttribute('content')
    || root.querySelector('time[datetime]')?.getAttribute('datetime')
    || undefined;

  const updated = root.querySelector('meta[property="article:modified_time"]')?.getAttribute('content')
    || root.querySelectorAll('time[datetime]')[1]?.getAttribute('datetime')
    || undefined;

  // article body: try most specific inner content first, then widen
  let container = root.querySelector('#contentMain-inner .widget-episodeBody, #contentMain-inner [class*="episodeBody"]');
  if (!container) container = root.querySelector('#contentMain-inner');
  if (!container) container = root.querySelector('article [itemprop="articleBody"]');
  if (!container) container = root.querySelector('article');
  if (!container) container = root.querySelector('[itemprop="articleBody"]');
  if (!container) container = root.querySelector('[role="main"]');
  if (!container) container = root.querySelector('main');

  function stripFurniture(scope: HTMLElement) {
    scope.querySelectorAll('script, style, noscript, iframe, link, meta').forEach((el) => el.remove());
    // Remove Kakuyomu furniture IDs/classes
    scope.querySelectorAll([
      '#episodeFooter',
      '#episode-bottomAd-PC',
      '#contentMain-previousEpisode',
      '#contentMain-nextEpisode',
      '.widget-work-episodeNavigation',
      '.widget-ad', '.widget-ad-pcDoubleRectangle',
      '[id^="js-ad-"]', '[id^="ad-"]',
      '.ad', '.ads', '.advertisement',
      '.share', '.social', '.footer',
      '.comments', '.comment', '.signup', '.loginPrompt',
      '.related-works', '.related', '.recommend', '.pager'
    ].join(',')).forEach((el) => el.remove());
  }

  let innerHtml = '';
  if (container) {
    // Clone to avoid mutating original DOM
    const clone = container.clone() as HTMLElement;
    stripFurniture(clone);
    innerHtml = clone.innerHTML || '';
  } else {
    // fallback to body content
    const body = root.querySelector('body');
    if (body) {
      const clone = body.clone() as HTMLElement;
      stripFurniture(clone);
      innerHtml = clone.innerHTML || '';
    }
  }

  return {
    title,
    html: innerHtml.trim(),
    publishedAt: published,
    updatedAt: updated
  };
}
