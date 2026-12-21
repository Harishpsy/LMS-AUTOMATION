const {
  getTemplateIntro,
  getTemplateFooter,
  buildFormattedSummaryTable,
  buildArticleCard,
  sanitizeInlineBoldHtml
} = require('./articleParser');

/**
 * Decode common HTML entities cleanly
 */
function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#0?38;/g, '&')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#8217;|&rsquo;/gi, '’')
    .replace(/&#8216;|&lsquo;/gi, '‘')
    .replace(/&#8220;|&ldquo;/gi, '“')
    .replace(/&#8221;|&rdquo;/gi, '”')
    .replace(/&#8211;|&ndash;/gi, '–')
    .replace(/&#8212;|&mdash;/gi, '—')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function stripTags(html = '') {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

/**
 * Extract the main article HTML container from a fetched page
 */
function extractMainContentHtml(pageHtml) {
  const markers = [
    /class="[^"]*td-post-content[^"]*"[^>]*>/i,
    /class="[^"]*entry-content[^"]*"[^>]*>/i,
    /<article[^>]*>/i
  ];

  let startIdx = -1;
  for (const re of markers) {
    const m = pageHtml.match(re);
    if (m && m.index !== undefined) {
      startIdx = m.index + m[0].length;
      break;
    }
  }
  if (startIdx === -1) {
    throw new Error('Could not locate article body container on the page.');
  }

  let body = pageHtml.slice(startIdx);

  // Stop at common post-body trailers (footer separator, amp-table summary, comments, sidebar)
  const stopPatterns = [
    /<p[^>]*>\s*(?:<[^>]+>\s*)*\*{4,}/i,
    /Current Affairs Today\s*\(AffairsCloud Today\)/i,
    /<div[^>]*class="[^"]*td-post-source-tags[^"]*"/i,
    /<div[^>]*class="[^"]*sharedaddy[^"]*"/i,
    /<\/article>/i
  ];

  let endIdx = body.length;
  for (const re of stopPatterns) {
    const m = body.match(re);
    if (m && m.index !== undefined && m.index < endIdx) {
      endIdx = m.index;
    }
  }

  body = body.slice(0, endIdx);

  // Remove non-content elements
  body = body
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<div[^>]*class="[^"]*td-post-featured-image[^"]*"[\s\S]*?<\/div>/gi, '');

  return body;
}

/**
 * Detect whether a fragment is an ALL-CAPS red category header
 */
function extractCategoryFromBlock(blockHtml) {
  const isRed = /color\s*:\s*(?:#ff0000|#f00|#e74c3c|rgb\(\s*255\s*,\s*0\s*,\s*0\s*\))/i.test(blockHtml);
  const text = stripTags(blockHtml);
  if (!text || text.length < 3 || text.length > 48) return null;
  const wordCount = text.split(/[\s&/-]+/).filter(Boolean).length;
  const hasDevanagari = /\p{Script=Devanagari}/u.test(text);
  // Accept red Devanagari category headers (Hindi has no uppercase)
  if (isRed && hasDevanagari && wordCount <= 5 && !/[.?!।॥:]$/.test(text)) {
    return text;
  }
  if (text.length < 4) return null;
  if (text !== text.toUpperCase()) return null;
  if (!/^[A-Z][A-Z\s&/-]*[A-Z]$/.test(text)) return null;
  if (isRed || wordCount <= 5) {
    return text;
  }
  return null;
}

/**
 * Dynamically extract centered red promotional / navigation links appearing before the first category header
 * (e.g. Hiring link, previous day Current Affairs link, Telegram channel link) directly from the source page.
 */
function extractPromoLinksHtml(bodyHtml) {
  // Find the first actual ALL-CAPS red category header so we don't stop early at red promo links
  const redPRegex = /<p[^>]*>\s*<span[^>]*color\s*:\s*(?:#ff0000|#f00|rgb\(\s*255\s*,\s*0\s*,\s*0\s*\))[^>]*>[\s\S]*?<\/span>\s*<\/p>/gi;
  let firstCatIdx = bodyHtml.length;
  let rm;
  while ((rm = redPRegex.exec(bodyHtml)) !== null) {
    if (extractCategoryFromBlock(rm[0])) {
      firstCatIdx = rm.index;
      break;
    }
  }
  const introSection = bodyHtml.slice(0, Math.min(firstCatIdx, bodyHtml.length));

  const pRegex = /<p[^>]*text-align\s*:\s*center[^>]*>([\s\S]*?)<\/p>/gi;
  const links = [];
  let m;
  while ((m = pRegex.exec(introSection)) !== null) {
    const inner = m[1];
    const hrefMatch = inner.match(/<a[^>]*href\s*=\s*"(https?:\/\/[^"]+)"[^>]*>/i);
    if (!hrefMatch) continue;
    const href = hrefMatch[1].trim();
    const label = stripTags(inner);
    if (!label || label.length < 6) continue;
    links.push(
      `<p style="text-align:center;margin:0 0 16px 0;">\n    <a target="_blank" rel="noopener noreferrer" href="${href}"><span style="color:#e74c3c;"><span style="font-size:16px;"><strong>${label}</strong></span></span></a>\n</p>`
    );
  }

  return links.length > 0 ? links.join('\n') : null;
}

/**
 * Split a fetched article HTML body into structured { category, showCategoryHeader, title, contentHtml } cards.
 * Uses the page's own semantic markers (#ff0000 categories, #0000ff headlines) with zero hardcoded topics.
 */
function parseStructuredArticleHtml(bodyHtml) {
  // Find all red category markers & blue headline markers in document order
  const tokenRegex = /<p[^>]*>\s*<span[^>]*color\s*:\s*(?:#ff0000|#f00|rgb\(\s*255\s*,\s*0\s*,\s*0\s*\))[^>]*>([\s\S]*?)<\/span>\s*<\/p>|<span[^>]*color\s*:\s*(?:#0000ff|#00f|rgb\(\s*0\s*,\s*0\s*,\s*255\s*\))[^>]*>([\s\S]*?)<\/span>/gi;

  const events = [];
  let m;
  while ((m = tokenRegex.exec(bodyHtml)) !== null) {
    if (m[1] !== undefined) {
      const cat = extractCategoryFromBlock(m[0]);
      if (cat) {
        events.push({ type: 'category', value: cat, start: m.index, end: tokenRegex.lastIndex });
      }
    } else if (m[2] !== undefined) {
      const title = stripTags(m[2]);
      // Skip tiny stray blue spans (e.g. single words/links inside paragraphs)
      if (title.length >= 16) {
        events.push({ type: 'headline', value: title, start: m.index, end: tokenRegex.lastIndex });
      }
    }
  }

  const cardArticles = [];
  const headlines = [];
  let currentCat = 'CURRENT AFFAIRS';
  let lastShownCat = '';

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type === 'category') {
      currentCat = ev.value;
      continue;
    }

    // Headline found — collect body HTML until the next event (category or headline)
    const nextEv = events[i + 1];
    let rawContent = bodyHtml.slice(ev.end, nextEv ? nextEv.start : bodyHtml.length).trim();

    // Remove stray leading closing tags or <br> left after splitting inside <p>
    rawContent = rawContent.replace(/^(\s*(?:<br\s*\/?>|<\/b>|<\/strong>|<\/span>)\s*)+/i, '').trim();

    // If it starts with inline text instead of a block tag, wrap leading text in <p>
    const firstBlockMatch = rawContent.match(/<(?:p|ul|ol|div|table|figure)\b/i);
    if (firstBlockMatch && firstBlockMatch.index > 0) {
      const leading = rawContent.slice(0, firstBlockMatch.index).replace(/<\/p>\s*$/i, '').trim();
      const trailing = rawContent.slice(firstBlockMatch.index);
      rawContent = (leading ? `<p>${leading}</p>\n` : '') + trailing;
    } else if (!firstBlockMatch && rawContent) {
      rawContent = `<p>${rawContent}</p>`;
    }

    // Remove trailing empty <p style="text-align: center;"> wrappers before the next category
    rawContent = rawContent.replace(/<p[^>]*>\s*$/i, '').trim();
    // Clean dangling unmatched opening/closing <p> tags
    rawContent = rawContent.replace(/<\/p>\s*<\/p>/gi, '</p>');
    // Convert green #339966 spans inside <p> to consistent template green
    rawContent = rawContent.replace(/color\s*:\s*#339966;?/gi, 'color:rgb(51,153,102);');
    // Normalize relative or noisy link attributes cleanly
    rawContent = rawContent.replace(/<a\b([^>]*)>/gi, (tag, attrs) => {
      const hrefMatch = attrs.match(/href\s*=\s*"([^"]+)"/i);
      if (!hrefMatch) return tag;
      return `<a href="${hrefMatch[1]}" target="_blank" rel="noopener noreferrer">`;
    });

    // Strictly balance & normalize <b>/<strong>/<span> tags for CKEditor 5 safety
    rawContent = sanitizeInlineBoldHtml(rawContent);

    const showCategoryHeader = currentCat !== lastShownCat;
    lastShownCat = currentCat;
    cardArticles.push({
      category: currentCat,
      showCategoryHeader,
      title: ev.value,
      contentHtml: rawContent
    });
    headlines.push(ev.value);
  }

  return { cardArticles, headlines };
}

/**
 * Fetch an article URL and convert it directly into the formatted LMS HTML template.
 * @param {string} rawUrl
 * @param {object} options - Optional { title }
 */
async function parseArticleFromUrl(rawUrl, options = {}) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('A valid article URL is required.');
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format. Please include https://');
  }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error('Only http:// and https:// URLs are supported.');
  }

  const response = await fetch(parsedUrl.href, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
    }
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch URL (HTTP ${response.status}). You can copy and paste the content manually instead.`);
  }

  const pageHtml = await response.text();
  if (/cf-challenge|turnstile|just a moment/i.test(pageHtml)) {
    throw new Error('This website requires browser verification. Please copy and paste the article content manually.');
  }

  // Extract title & date metadata from <title> or <h1>
  const titleMatch = pageHtml.match(/<title[^>]*>([^<]+)<\/title>/i);
  const h1Match = pageHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const detectedTitle = stripTags(h1Match ? h1Match[1] : (titleMatch ? titleMatch[1] : 'Current Affairs'));
  const docTitle = (options.title || '').trim() || detectedTitle;

  const dateMatch = docTitle.match(/(\d{1,2}(?:\s*[,&]\s*\d{1,2})*\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i)
    || docTitle.match(/((?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:\s*[,&]\s*\d{1,2})*,?\s+\d{4})/i);
  const now = new Date();
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dateText = dateMatch ? dateMatch[1] : `${now.getDate()} ${monthNames[now.getMonth()]} ${now.getFullYear()}`;
  const monthMatch = docTitle.match(/(January|February|March|April|May|June|July|August|September|October|November|December)/i);
  const monthText = monthMatch ? monthMatch[1] : monthNames[now.getMonth()];
  const yearMatch = docTitle.match(/\b(20\d\d)\b/);
  const yearText = yearMatch ? yearMatch[1] : String(now.getFullYear());

  const mainContentHtml = extractMainContentHtml(pageHtml);
  const promoLinksHtml = extractPromoLinksHtml(mainContentHtml);
  const { cardArticles, headlines } = parseStructuredArticleHtml(mainContentHtml);

  if (cardArticles.length === 0) {
    throw new Error('No structured articles found at this URL. Try copying and pasting the content using the Paste Text tab.');
  }

  const introHtml = getTemplateIntro(dateText, yearText, monthText, promoLinksHtml);
  const formattedCardsHtml = cardArticles.map(buildArticleCard).join('\n');
  const summaryTableHtml = buildFormattedSummaryTable(docTitle, headlines);
  const footerHtml = getTemplateFooter(dateText, summaryTableHtml);

  const fullArticleHtml = `${introHtml}\n${formattedCardsHtml}\n${footerHtml}`;

  return {
    sourceUrl: parsedUrl.href,
    title: docTitle,
    dateText,
    monthText,
    yearText,
    totalArticles: cardArticles.length,
    articles: cardArticles,
    headlines,
    fullArticleHtml
  };
}

module.exports = {
  parseArticleFromUrl
};
