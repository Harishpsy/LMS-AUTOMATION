const fs = require('fs');
const path = require('path');
const mammoth = require('mammoth');
const { preserveDocxColors, restoreHtmlColors } = require('./colorPreserver');

/**
 * Standard templates parts
 */
function getTemplateIntro(dateText = '29 October 2026', year = '2026', month = 'October', customPromoLinksHtml = null) {
  const promoLinksHtml = customPromoLinksHtml !== null
    ? customPromoLinksHtml
    : `<p style="text-align:center;margin:0 0 16px 0;">
    <a target="_blank" rel="noopener noreferrer nofollow external" href="https://bit.ly/AffairsCloudHiring" data-wpel-link="external"><span style="color:#e74c3c;"><span style="font-size:16px;"><strong>We are Hiring – Subject Matter Expert – English | CA Video Creator | Content Developers(Pondicherry)</strong></span></span></a>
</p>
<p style="text-align:center;margin:0 0 16px 0;">
    <a target="_blank" rel="noopener noreferrer nofollow external" href="https://t.me/affairscloudhinduvocabs" data-wpel-link="external"><span style="color:#e74c3c;"><span style="font-size:16px;"><strong>Click here for Affairscloud Hindu Free Vocabs telegram channel</strong></span></span></a>
</p>`;

  return `<p>
    <span style="font-size:16px;">We are here for you to provide the important Recent and Latest&nbsp;<strong>Current Affairs ${dateText}</strong>, which have unique updates of&nbsp;</span><a target="_blank" rel="noopener noreferrer" href="https://affairscloud.com/current-affairs/"><span style="font-size:16px;">Latest Current Affairs ${year}&nbsp;events</span></a><span style="font-size:16px;">&nbsp;from all newspapers such as The Hindu, The Economic Times, PIB, Times of India, PTI, Indian Express, Business Standard and all Government official websites.</span>
</p>
<p>
    <span style="font-size:16px;">Our Current Affairs ${month} ${year}&nbsp;events will help you to get more marks in Banking, Insurance, SSC, Railways, UPSC, CLAT and all State Government Exams.</span>
</p>
<div style="background:linear-gradient(to bottom, #e8f0fe, #f7f7f7);border-radius:10px;border-top:4px solid #2980b9;box-shadow:0 3px 15px rgba(0,0,0,0.08);margin:20px 0;padding:20px;text-align:center;">
    <span style="color:#2980b9;"><span style="font-size:16px;"><strong>Important Notice:CareersCloud Content Sharing and Legal Compliance</strong></span></span><span style="font-size:16px;"><br>
    We kindly request our aspirants&nbsp;<strong>not to share or distribute our content, PDFs, videos, or any other materials under our ownership to individuals or through any social media platforms</strong>.&nbsp;Please note that we have implemented a tracking system to monitor such activities. Any violation of this policy may result in the immediate termination of access to our services, and we will not be held responsible for any loss or inconvenience caused due to such actions. Furthermore, we also reserve the right to take strict legal action, including filing complaints under applicable laws, against individuals or entities found violating this policy.</span>
</div>
${promoLinksHtml}`;
}

function getTemplateFooter(dateText = '29 October 2026', tableHtml = '') {
  return `<p style="-webkit-text-stroke-width:0px;background-color:rgb(255, 255, 255);color:rgb(34, 34, 34);font-family:Verdana, BlinkMacSystemFont, -apple-system, &quot;Segoe UI&quot;, Roboto, Oxygen, Ubuntu, Cantarell, &quot;Open Sans&quot;, &quot;Helvetica Neue&quot;, sans-serif;font-size:15px;font-style:normal;font-variant-caps:normal;font-variant-ligatures:normal;font-weight:400;letter-spacing:normal;margin-bottom:26px;margin-top:0px;orphans:2;overflow-wrap:break-word;text-align:center;text-decoration-color:initial;text-decoration-style:initial;text-decoration-thickness:initial;text-indent:0px;text-transform:none;white-space:normal;widows:2;word-spacing:0px;">
    *******
</p>
<p style="-webkit-text-stroke-width:0px;background-color:rgb(255, 255, 255);color:rgb(34, 34, 34);font-family:Verdana, BlinkMacSystemFont, -apple-system, &quot;Segoe UI&quot;, Roboto, Oxygen, Ubuntu, Cantarell, &quot;Open Sans&quot;, &quot;Helvetica Neue&quot;, sans-serif;font-size:15px;font-style:normal;font-variant-caps:normal;font-variant-ligatures:normal;font-weight:400;letter-spacing:normal;margin-bottom:26px;margin-top:0px;orphans:2;overflow-wrap:break-word;text-align:center;text-decoration-color:initial;text-decoration-style:initial;text-decoration-thickness:initial;text-indent:0px;text-transform:none;white-space:normal;widows:2;word-spacing:0px;">
    <strong style="box-sizing:border-box;">Current Affairs Today (AffairsCloud Today)</strong>
</p>
${tableHtml}
<p>
    <span style="color:#e74c3c;"><span style="font-size:16px;"><strong>Aspirant:</strong></span></span><span style="font-size:16px;">&nbsp;Does Affairscloud covers all the Current affairs topics related to examinations?<br>
    </span><span style="color:#2980b9;"><span style="font-size:16px;"><strong>Affairscloud:</strong></span></span><span style="font-size:16px;">&nbsp;We Guaranteed All the Important topics related to examination are covered in Our Daily CA content and Daily CA Quizzes.<br>
    </span><span style="color:#e74c3c;"><span style="font-size:16px;"><strong>Aspirant:</strong></span></span><span style="font-size:16px;">&nbsp;Why is there a delayal in news?<br>
    </span><span style="color:#2980b9;"><span style="font-size:16px;"><strong>Affairscloud:</strong></span></span><span style="font-size:16px;">&nbsp;As some of the major news sites doesn’t provide the required data on the exact day, we take extra time for important data to be presented to the aspirants on the examination basis to ensure nothing is missed.<br>
    </span><span style="color:#16a085;"><span style="font-size:16px;"><strong>Example:</strong></span></span><span style="font-size:16px;">&nbsp;&nbsp;In ‘Important Days’ topics the International Organisations publish their reports and Rankings in the evenings, to make sure every data is covered, we delay the topics to the next day.</span>
</p>
<div style="animation:slideIn 0.6s ease-out;background:radial-gradient(circle, rgba(0,0,0,0.05) 1px, transparent 1px) 0% 0% / 10px 10px #e6f0fa;border-radius:5px;border:2px dashed #1e73be;box-shadow:0 3px 10px rgba(0,0,0,0.1);margin:20px 0;padding:20px;">
    <p style="color:#2c3e50;font-size:1.2rem;font-weight:500;margin:0;text-align:center;">
        <span style="font-size:16px;">Candidates appearing for Competitive Exams: Kindly share the General Awareness questions asked in your respective exams to </span><span style="color:#e74c3c;"><span style="font-size:16px;"><strong>support@careerscloud.in</strong></span></span>
    </p>
</div>
<p>
    <style type="text/css">@media (max-width: 1024px) {
                .responsive-image {
                  float: none !important;
                  width: 100% !important;
                  margin: 0 auto 15px auto !important;
                  display: block;
                }
              }
            </style>
</p>`;
}

/**
 * Format a Summary Table to match the template styling
 */
function buildFormattedSummaryTable(title, headlines) {
  const rowsHtml = headlines.map((hl, idx) => {
    const bg = idx % 2 === 0 ? 'background-color:rgb(247, 247, 247);' : '';
    return `<tr style="${bg}box-sizing:border-box;">
        <td style="border:1px solid rgb(204, 204, 204);box-sizing:border-box;padding:0.5em 1em;text-align:center;word-break:initial;" width="681">
            ${hl}
        </td>
    </tr>`;
  }).join('\n');

  return `<figure class="table" style="width:710px; margin: 0 auto 20px auto;">
    <table style="-webkit-text-stroke-width:0px;background-color:rgb(255, 255, 255);border-collapse:collapse;border-spacing:0px;border:1px solid rgb(204, 204, 204);box-sizing:border-box;color:rgb(34, 34, 34);font-family:Verdana, BlinkMacSystemFont, -apple-system, &quot;Segoe UI&quot;, Roboto, Oxygen, Ubuntu, Cantarell, &quot;Open Sans&quot;, &quot;Helvetica Neue&quot;, sans-serif;font-size:15px;font-style:normal;font-variant-caps:normal;font-variant-ligatures:normal;font-weight:400;letter-spacing:normal;margin-bottom:1em;orphans:2;table-layout:auto;text-align:start;text-decoration-color:initial;text-decoration-style:initial;text-decoration-thickness:initial;text-transform:none;white-space:normal;widows:2;word-spacing:0px;" width="681">
        <thead>
            <tr style="box-sizing:border-box;">
                <th style="background-color:rgb(30, 115, 190);border:1px solid rgb(204, 204, 204);box-sizing:border-box;color:rgb(255, 255, 255);padding:15px;text-align:center;word-break:initial;" width="681">
                    <strong style="box-sizing:border-box;">${title}<br>
                    </strong>&nbsp;
                </th>
            </tr>
        </thead>
        <tbody style="box-sizing:border-box;">
            ${rowsHtml}
        </tbody>
    </table>
</figure>`;
}

/**
 * Normalize and strictly balance inline formatting tags (<b>, <strong>, <span>) per block
 * so CKEditor 5 never leaks bold formatting across following paragraphs.
 */
function sanitizeInlineBoldHtml(html = '') {
  let s = String(html);
  s = s.replace(/<b\b[^>]*>/gi, '<strong>').replace(/<\/b>/gi, '</strong>');
  s = s.replace(/<span\s+style="[^"]*font-weight\s*:\s*(?:400|normal)[^"]*"[^>]*>([\s\S]*?)<\/span>/gi, '$1');
  s = s.replace(/<strong>\s*(?:<br\s*\/?>\s*)*<\/strong>/gi, '');
  s = s.replace(/<span\b[^>]*>\s*<\/span>/gi, '');
  s = s.replace(/<strong>\s*<strong>/gi, '<strong>').replace(/<\/strong>\s*<\/strong>/gi, '</strong>');

  s = s.replace(/(<(?:p|li)\b[^>]*>)([\s\S]*?)(<\/(?:p|li)>)/gi, (match, openTag, inner, closeTag) => {
    let depth = 0;
    let balanced = inner.replace(/<\/?strong\b[^>]*>/gi, (tag) => {
      if (tag.startsWith('</')) {
        if (depth === 0) return '';
        depth--;
        return '</strong>';
      }
      if (depth >= 1) return '';
      depth++;
      return '<strong>';
    });
    while (depth > 0) {
      balanced += '</strong>';
      depth--;
    }
    return `${openTag}${balanced}${closeTag}`;
  });

  let cardDepth = 0;
  s = s.replace(/<\/?strong\b[^>]*>/gi, (tag) => {
    if (tag.startsWith('</')) {
      if (cardDepth === 0) return '';
      cardDepth--;
      return '</strong>';
    }
    cardDepth++;
    return '<strong>';
  });
  while (cardDepth > 0) {
    s += '</strong>';
    cardDepth--;
  }

  return s;
}

/**
 * Format a single article card matching the exact LMS typography and layout:
 * - Red bold category header
 * - Blue bold headline with margin
 * - Paragraphs with font-family Verdana, 15px, and margin-bottom
 * - Indented bullet points matching LMS style (no dark bullet dots)
 * - Green bold subheadings like "Key Details:" and "About ...:"
 */
function buildArticleCard(article) {
  let categoryBlock = '';
  if (article.showCategoryHeader) {
    categoryBlock = `<h2 style="color:#e74c3c;font-size:16px;font-weight:bold;margin-bottom:16px;text-align:center;font-family:Verdana, BlinkMacSystemFont, -apple-system, &quot;Segoe UI&quot;, Roboto, Oxygen, Ubuntu, Cantarell, &quot;Open Sans&quot;, &quot;Helvetica Neue&quot;, sans-serif;">
        <strong style="color:rgb(255, 0, 0);">${article.category.toUpperCase()}</strong>
    </h2>`;
  }

  // Headline in blue with clean single <strong> (CKEditor 5 safe — no triple-nested <span><b><strong>)
  const headlineBlock = `<p style="font-family:Verdana, BlinkMacSystemFont, -apple-system, &quot;Segoe UI&quot;, Roboto, Oxygen, Ubuntu, Cantarell, &quot;Open Sans&quot;, &quot;Helvetica Neue&quot;, sans-serif; font-size:15px; font-weight:400; margin-bottom:14px; margin-top:0px; line-height: 1.6;">
      <strong style="color:rgb(0,0,255);">${article.title}</strong>
  </p>`;

  let formattedContent = sanitizeInlineBoldHtml(article.contentHtml || '');

  // Style subheadings like "Key Details:", "About MoRTH:", etc. in green
  formattedContent = formattedContent.replace(/<(?:strong|b)>(About [^:]+:|Key Details[^:]*:|Key Highlights[^:]*:)<\/(?:strong|b)>/gi, (match, p1) => {
    return `<strong style="color:rgb(51,153,102);">${p1}</strong>`;
  });

  // Keep real semantic <ul>/<li> bullet lists cleanly aligned inside the card border (depth-aware for nested lists)
  {
    let ulDepth = 0;
    formattedContent = formattedContent.replace(/<\/?ul\b[^>]*>/gi, (tag) => {
      if (tag.startsWith('</')) {
        ulDepth = Math.max(0, ulDepth - 1);
        return '</ul>';
      }
      const isNested = ulDepth > 0;
      ulDepth++;
      return isNested
        ? '<ul style="margin: 6px 0 6px 22px; padding: 0; list-style-type: circle;">'
        : '<ul style="margin: 0 0 14px 24px; padding: 0; list-style-type: disc;">';
    });
  }
  formattedContent = formattedContent.replace(/<li\b[^>]*>/gi, '<li style="margin-bottom: 8px; line-height: 1.6; font-weight: 400; font-family:Verdana, BlinkMacSystemFont, -apple-system, &quot;Segoe UI&quot;, Roboto, Oxygen, Ubuntu, Cantarell, &quot;Open Sans&quot;, &quot;Helvetica Neue&quot;, sans-serif; font-size:15px;">');
  // Unwrap stray <p> directly inside <li> so bullets align flush with the first line of text
  formattedContent = formattedContent.replace(/(<li\b[^>]*>)\s*<p\b[^>]*>([\s\S]*?)<\/p>\s*(<\/li>)/gi, '$1$2$3');

  // Format embedded tables nicely matching LMS design with blue header, white text, and clean borders
  formattedContent = formattedContent.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (match, inner) => {
    // Clean any unwanted <p> tags inside table cells
    let cleanedInner = inner.replace(/<th[^>]*>\s*<p[^>]*>([\s\S]*?)<\/p>\s*<\/th>/gi, '<th>$1</th>');
    cleanedInner = cleanedInner.replace(/<td[^>]*>\s*<p[^>]*>([\s\S]*?)<\/p>\s*<\/td>/gi, '<td>$1</td>');

    // Split rows and format: first row is the blue header
    let rowIdx = 0;
    cleanedInner = cleanedInner.replace(/<tr[^>]*>([\s\S]*?)<\/tr>/gi, (rowMatch, rowCells) => {
      const isHeaderRow = (rowIdx === 0);
      rowIdx++;

      if (isHeaderRow) {
        // Style header cells in blue with white bold text
        const headerCells = rowCells.replace(/<(?:th|td)[^>]*>([\s\S]*?)<\/(?:th|td)>/gi, (m, cellContent) => {
          return '<th style="background-color:rgb(30, 115, 190); color:#ffffff; padding:12px 14px; border:1px solid rgb(204, 204, 204); text-align:center; font-weight:600;">' + cellContent.trim() + '</th>';
        });
        return '<tr style="box-sizing:border-box;">' + headerCells + '</tr>';
      } else {
        // Data row with alternating background or clean white
        const dataCells = rowCells.replace(/<(?:th|td)[^>]*>([\s\S]*?)<\/(?:th|td)>/gi, (m, cellContent) => {
          return '<td style="border:1px solid rgb(204, 204, 204); padding:10px 14px; text-align:center; color:#222222; font-size:14px;">' + cellContent.trim() + '</td>';
        });
        return '<tr style="box-sizing:border-box;">' + dataCells + '</tr>';
      }
    });

    // Remove stray thead/tbody wrapper tags so the table structure is clean
    cleanedInner = cleanedInner.replace(/<\/?(thead|tbody)[^>]*>/gi, '');

    return '<figure class="table" style="width:100%; max-width:680px; margin:18px auto;"><table style="width:100%; border-collapse:collapse; border:1px solid rgb(204, 204, 204); font-family:Verdana, BlinkMacSystemFont, -apple-system, sans-serif; font-size:14px; background:#ffffff;"><tbody>' + cleanedInner + '</tbody></table></figure>';
  });

  // Standardize paragraph styling for font size, normal weight, and line spacing
  formattedContent = formattedContent.replace(/<p>/gi, '<p style="margin-bottom: 14px; line-height: 1.6; font-weight:400; font-family:Verdana, BlinkMacSystemFont, -apple-system, &quot;Segoe UI&quot;, Roboto, Oxygen, Ubuntu, Cantarell, &quot;Open Sans&quot;, &quot;Helvetica Neue&quot;, sans-serif; font-size:15px;">');

  return `<div style="border-radius:8px;border:1px solid #ddd;margin-bottom:20px;padding:20px;background-color:#ffffff;color:#222222;font-weight:400;font-family:Verdana, BlinkMacSystemFont, -apple-system, &quot;Segoe UI&quot;, Roboto, Oxygen, Ubuntu, Cantarell, &quot;Open Sans&quot;, &quot;Helvetica Neue&quot;, sans-serif;font-size:15px;">
    ${categoryBlock}
    ${headlineBlock}
    ${formattedContent}
</div>`;
}

/**
 * Clean a raw segment of text for an individual article card
 */
function cleanSegmentContent(segmentHtml, headline) {
  let contentHtml = segmentHtml;

  // Strip leading headline if present
  if (contentHtml.startsWith(headline.slice(0, 20))) {
    const pEnd = contentHtml.indexOf('</p>');
    if (pEnd !== -1 && pEnd < 350) {
      contentHtml = contentHtml.slice(pEnd + 4);
    } else {
      const strongEnd = contentHtml.indexOf('</strong>');
      if (strongEnd !== -1 && strongEnd < 250) {
        contentHtml = contentHtml.slice(strongEnd + 9);
      }
    }
  } else {
    // If it starts with some partial wrapper before </p>, advance past the first </p>
    const firstClosingP = contentHtml.indexOf('</p>');
    if (firstClosingP !== -1 && firstClosingP < 300) {
      contentHtml = contentHtml.slice(firstClosingP + 4);
    }
  }

  // Clean any stray leading closing tags or whitespace
  contentHtml = contentHtml.replace(/^(\s*<\/(?:p|strong|span|b|div)>\s*)+/i, '').trim();

  // Strip category headings that might be trapped at the end of the contentHtml
  contentHtml = contentHtml.replace(/<p[^>]*><strong>(?:<span[^>]*>)?\s*(?:NATIONAL AFFAIRS|INTERNATIONAL AFFAIRS|BANKING &amp; FINANCE|BANKING & FINANCE|ECONOMY &amp; BUSINESS|ECONOMY & BUSINESS|APPOINTMENTS &amp; RESIGNATIONS|APPOINTMENTS & RESIGNATIONS|AWARDS &amp; RECOGNITIONS|AWARDS & RECOGNITIONS|ENVIRONMENT|SPORTS|OBITUARY|BOOKS &amp; AUTHORS|BOOKS & AUTHORS|IMPORTANT DAYS|STATE NEWS|DEFENCE|SCIENCE &amp; TECHNOLOGY|SCIENCE & TECHNOLOGY)\s*(?:<\/span>)?<\/strong><\/p>\s*$/gi, '');

  // Strip broken trailing tags
  contentHtml = contentHtml.replace(/<p>\s*<strong>\s*$/i, '').trim();

  // If text starts without opening HTML container tag, wrap leading text in <p>
  if (!contentHtml.startsWith('<p>') && !contentHtml.startsWith('<p ') && !contentHtml.startsWith('<ul>') && !contentHtml.startsWith('<figure>') && !contentHtml.startsWith('<table')) {
    const firstTag = contentHtml.indexOf('<');
    if (firstTag > 0) {
      contentHtml = `<p>${contentHtml.slice(0, firstTag)}</p>` + contentHtml.slice(firstTag);
    } else if (firstTag === -1 && contentHtml.length > 0) {
      contentHtml = `<p>${contentHtml}</p>`;
    }
  }

  return contentHtml;
}

/**
 * Main parser function: Converts an article .docx into complete formatted LMS HTML
 */
async function parseArticleDocx(docxPath) {
  if (!fs.existsSync(docxPath)) {
    throw new Error(`File not found: ${docxPath}`);
  }

  // 1. Convert Word doc to HTML
  const bufferWithColors = preserveDocxColors(docxPath);
  const { value: rawMammothHtml } = await mammoth.convertToHtml({ buffer: bufferWithColors });
  const rawHtml = restoreHtmlColors(rawMammothHtml);

  // 2. Extract Document Title and Date
  const h1Match = rawHtml.match(/<h1[^>]*>(.*?)<\/h1>/i);
  let docTitle = h1Match ? h1Match[1].replace(/<[^>]+>/g, '').trim() : 'Current Affairs';
  if (!docTitle || docTitle.toLowerCase() === 'current affairs') {
    const base = path.basename(docxPath, path.extname(docxPath));
    docTitle = base;
  }

  // Extract date components from title e.g. "Current Affairs 29 October 2026"
  const dateMatch = docTitle.match(/(\d{1,2}\s+[A-Za-z]+\s+\d{4})/);
  const dateText = dateMatch ? dateMatch[1] : 'Today';
  const monthMatch = docTitle.match(/(January|February|March|April|May|June|July|August|September|October|November|December)/i);
  const monthText = monthMatch ? monthMatch[1] : 'Current Affairs';
  const yearMatch = docTitle.match(/\b(20\d\d)\b/);
  const yearText = yearMatch ? yearMatch[1] : new Date().getFullYear().toString();

  // 3. Extract Categories
  const standardCategories = [
    'NATIONAL AFFAIRS',
    'INTERNATIONAL AFFAIRS',
    'BANKING & FINANCE',
    'ECONOMY & BUSINESS',
    'APPOINTMENTS & RESIGNATIONS',
    'AWARDS & RECOGNITIONS',
    'DEFENCE',
    'SCIENCE & TECHNOLOGY',
    'ENVIRONMENT',
    'SPORTS',
    'OBITUARY',
    'BOOKS & AUTHORS',
    'IMPORTANT DAYS',
    'STATE NEWS'
  ];

  // Match category headers: <p><strong><span>CATEGORY NAME</span></strong></p>
  const catRegex = /<p[^>]*><strong>(?:<span[^>]*>)?\s*([A-Z\s&amp;]{3,35})\s*(?:<\/span>)?<\/strong><\/p>/gi;
  let catMatch;
  const catPositions = [];
  while ((catMatch = catRegex.exec(rawHtml)) !== null) {
    const rawName = catMatch[1].replace(/&amp;/g, '&').trim();
    if (standardCategories.includes(rawName)) {
      catPositions.push({ name: rawName, pos: catMatch.index });
    }
  }

  // 4. Extract Summary Table Headlines
  const tableIdx = rawHtml.lastIndexOf('<table');
  const headlines = [];
  if (tableIdx !== -1) {
    const tableHtml = rawHtml.slice(tableIdx);
    const rowMatches = tableHtml.matchAll(/<tr><th><p>(.*?)<\/p><\/th><\/tr>/gi);
    for (const m of rowMatches) {
      const text = m[1].replace(/<[^>]+>/g, '').trim();
      if (!text.toLowerCase().includes('current affairs')) {
        headlines.push(text);
      }
    }
  }

  // 5. Slice and build each article card
  const hlPositions = headlines.map(hl => {
    const snippet = hl.slice(0, Math.min(30, hl.length));
    const textPos = rawHtml.indexOf(snippet);
    if (textPos === -1) return null;
    const pStart = rawHtml.lastIndexOf('<p', textPos);
    return {
      hl,
      textPos,
      pStart: (pStart !== -1 && textPos - pStart < 150) ? pStart : textPos
    };
  }).filter(Boolean);

  const cardArticles = [];
  let lastCat = '';

  hlPositions.forEach((item, i) => {
    const nextHl = (i + 1 < hlPositions.length) ? hlPositions[i + 1] : null;
    let nextBoundary = nextHl ? nextHl.pStart : (tableIdx !== -1 ? tableIdx : rawHtml.length);

    // If there is any category header between this headline and the next,
    // cut BEFORE that category header so it never leaks into this card's content
    for (const cat of catPositions) {
      if (cat.pos > item.textPos && cat.pos < nextBoundary) {
        nextBoundary = cat.pos;
        break;
      }
    }

    let rawSlice = rawHtml.slice(item.textPos, nextBoundary);

    // Strip trailing 'Main Page:' tag if present before next headline
    rawSlice = rawSlice.replace(/<p[^>]*><strong>(?:<span[^>]*>)?\s*Main Page:?\s*(?:<\/span>)?<\/strong><\/p>\s*$/gi, '');

    // Strip ending asterisks or affairscloud today trailer
    rawSlice = rawSlice.replace(/<p[^>]*>\s*\*{3,}\s*<\/p>[\s\S]*$/gi, '');

    // If 'Full News:' exists in this slice, keep only the 'Main Page:' part before 'Full News:'
    const fnIdx = rawSlice.indexOf('Full News:');
    if (fnIdx !== -1) {
      rawSlice = rawSlice.slice(0, fnIdx);
    }

    // Determine category based on document position
    let currentCat = 'CURRENT AFFAIRS';
    for (let c = catPositions.length - 1; c >= 0; c--) {
      if (item.textPos >= catPositions[c].pos) {
        currentCat = catPositions[c].name;
        break;
      }
    }

    // Check if the exact headline repeats inside this slice (e.g. WJP Rule of Law Index has 2 parts)
    const hlSnippet = item.hl.slice(0, 30);
    const secondHlPos = rawSlice.indexOf(hlSnippet, 30);

    if (secondHlPos !== -1) {
      // Split into 2 separate cards
      let pBefore = rawSlice.lastIndexOf('<p', secondHlPos);
      let cutPoint = (pBefore !== -1 && secondHlPos - pBefore < 100) ? pBefore : secondHlPos;
      let part0 = rawSlice.slice(0, cutPoint);
      let part1 = rawSlice.slice(secondHlPos);

      // Clean part 0 (strip leading headline tag if it merged with br)
      part0 = part0.replace(/^.*?<br\s*\/?>\s*(?:<\/strong>)?/i, '<p>');
      part0 = part0.replace(/<p[^>]*>(?:(?!<p[^>]*>)[\s\S])*?Exam Hints[\s\S]*?<\/p>\s*(?:<ul>[\s\S]*?<\/ul>)?/gi, '');

      // Clean part 1 (strip leading headline paragraph)
      const pEnd1 = part1.indexOf('</p>');
      if (pEnd1 !== -1 && pEnd1 < 300) {
        part1 = part1.slice(pEnd1 + 4);
      }
      part1 = part1.replace(/<p[^>]*>(?:(?!<p[^>]*>)[\s\S])*?Exam Hints[\s\S]*?<\/p>\s*(?:<ul>[\s\S]*?<\/ul>)?/gi, '');

      const cleanedPart0 = cleanSegmentContent(part0, item.hl);
      const cleanedPart1 = cleanSegmentContent(part1, item.hl);

      if (cleanedPart0.length > 30) {
        const showHeader = (currentCat !== lastCat);
        lastCat = currentCat;
        cardArticles.push({
          category: currentCat,
          showCategoryHeader: showHeader,
          title: item.hl,
          contentHtml: cleanedPart0
        });
      }

      if (cleanedPart1.length > 30) {
        const showHeader = (currentCat !== lastCat);
        lastCat = currentCat;
        cardArticles.push({
          category: currentCat,
          showCategoryHeader: showHeader,
          title: item.hl,
          contentHtml: cleanedPart1
        });
      }
    } else {
      // Single card
      // Strip "Exam Hints:" section and its bullet points as requested
      rawSlice = rawSlice.replace(/<p[^>]*>(?:(?!<p[^>]*>)[\s\S])*?Exam Hints[\s\S]*?<\/p>\s*(?:<ul>[\s\S]*?<\/ul>)?/gi, '');
      rawSlice = rawSlice.replace(/<p[^>]*>\s*<strong>\s*Exam Hints:?\s*<\/strong>\s*<\/p>\s*(?:<ul>[\s\S]*?<\/ul>)?/gi, '');
      rawSlice = rawSlice.replace(/<p[^>]*>\s*Exam Hints:?\s*<\/p>\s*(?:<ul>[\s\S]*?<\/ul>)?/gi, '');

      const showCategoryHeader = (currentCat !== lastCat);
      lastCat = currentCat;
      const contentHtml = cleanSegmentContent(rawSlice, item.hl);

      cardArticles.push({
        category: currentCat,
        showCategoryHeader,
        title: item.hl,
        contentHtml
      });
    }
  });

  // 6. Build the Full Template
  const introHtml = getTemplateIntro(dateText, yearText, monthText);
  const formattedCardsHtml = cardArticles.map(buildArticleCard).join('\n');
  const summaryTableHtml = buildFormattedSummaryTable(docTitle, headlines);
  const footerHtml = getTemplateFooter(dateText, summaryTableHtml);

  const fullArticleHtml = `${introHtml}\n${formattedCardsHtml}\n${footerHtml}`;

  return {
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

const MONTHS_RE = '(?:January|February|March|April|May|June|July|August|September|October|November|December)';

/**
 * Escape HTML special characters safely
 */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Strip markdown bold markers (**...**) for structural detection
 */
function stripBoldMarkers(str) {
  return String(str).replace(/\*\*/g, '');
}

/**
 * Detect whether a line is a bullet item (e.g. "• text", "· text", "- text", "* text", Word Symbol bullets, "**• text**").
 * Returns { level, text } or null.
 */
function matchBulletLine(rawLine) {
  const s = String(rawLine);
  // Handle unambiguous bullet glyphs (with or without space after, and optional leading ** bold wrapper)
  const glyphMatch = s.match(/^([ \t]*)(?:\*\*)?[•●○▪▫◦‣⁃∙·■□▸\uf0b7\uf0a7\uf0d8]\s*(.+)$/);
  if (glyphMatch) {
    const leadingSpaces = glyphMatch[1].replace(/\t/g, '  ').length;
    const level = Math.floor(leadingSpaces / 2);
    const hasLeadingBold = /^[ \t]*\*\*/.test(s);
    let text = glyphMatch[2].trim();
    if (hasLeadingBold && text.startsWith('**')) {
      text = text.slice(2).trim();
    } else if (hasLeadingBold && !text.startsWith('**')) {
      // Preserve opening bold marker if it wrapped both the bullet and following text
      text = `**${text}`;
    }
    return text ? { level, text } : null;
  }

  // Handle ASCII/dash bullet markers only when followed by whitespace (avoids "**bold**" or hyphenated text)
  const dashMatch = s.match(/^([ \t]*)(?:-|\*|–|—)\s+(.+)$/);
  if (!dashMatch) return null;
  const leadingSpaces = dashMatch[1].replace(/\t/g, '  ').length;
  const level = Math.floor(leadingSpaces / 2);
  return { level, text: dashMatch[2].trim() };
}

/**
 * Convert inline markdown links [text](url) and **bold** markers, escaping unsafe HTML
 */
function formatInlineText(text) {
  const links = [];
  const withPlaceholders = String(text).replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (match, label, url) => {
      const idx = links.length;
      const safeLabel = escapeHtml(label.trim()).replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>');
      const safeUrl = url.trim().replace(/"/g, '&quot;');
      links.push(`<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeLabel}</a>`);
      return `__LMS_LINK_${idx}__`;
    }
  );

  let html = escapeHtml(withPlaceholders).replace(/\*{4}/g, '');
  // Apply **bold** across text and link placeholders (handles **[link](url)** too)
  html = html.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
  // Restore anchor tags
  html = html.replace(/__LMS_LINK_(\d+)__/g, (_, idx) => links[Number(idx)] || '');
  return html;
}

/**
 * Dynamically detect whether a line is an ALL-CAPS category header (English) or a Hindi CA category header.
 * e.g. "NATIONAL AFFAIRS", "BANKING & FINANCE", "राष्ट्रीय मामले", "खेल", etc.
 */
const HINDI_CATEGORIES = new Set([
  'राष्ट्रीय मामले', 'राष्ट्रीय समाचार',
  'अंतर्राष्ट्रीय मामले', 'अंतरराष्ट्रीय मामले', 'अंतर्राष्ट्रीय समाचार',
  'बैंकिंग और वित्त', 'बैंकिंग एवं वित्त',
  'अर्थव्यवस्था और व्यापार', 'अर्थव्यवस्था एवं व्यापार',
  'नियुक्तियां और इस्तीफे', 'नियुक्तियाँ और इस्तीफे', 'नियुक्तियां', 'नियुक्तियाँ',
  'पुरस्कार और सम्मान', 'पुरस्कार एवं सम्मान', 'पुरस्कार',
  'रक्षा', 'रक्षा समाचार',
  'विज्ञान और प्रौद्योगिकी', 'विज्ञान एवं प्रौद्योगिकी', 'विज्ञान एवं तकनीक',
  'पर्यावरण', 'पर्यावरण समाचार',
  'खेल', 'खेल समाचार',
  'निधन', 'पुस्तकें और लेखक', 'पुस्तकें एवं लेखक',
  'महत्वपूर्ण दिवस', 'राज्य समाचार', 'समझौता ज्ञापन', 'समझौते और समझौता ज्ञापन',
  'शिखर सम्मेलन और सम्मेलन', 'रिपोर्ट और सूचकांक', 'रैंक और रिपोर्ट'
]);

function matchCategoryLine(line) {
  const cleaned = stripBoldMarkers(line).replace(/\s+/g, ' ').trim().replace(/&amp;/gi, '&');
  if (HINDI_CATEGORIES.has(cleaned)) return cleaned;
  if (cleaned.length < 4 || cleaned.length > 42) return null;
  if (cleaned !== cleaned.toUpperCase()) return null;
  if (!/^[A-Z][A-Z\s&/-]*[A-Z]$/.test(cleaned)) return null;
  const words = cleaned.split(/[\s&/-]+/).filter(Boolean);
  if (words.length > 5) return null;
  if (!words.some(w => w.length >= 4)) return null;
  return cleaned;
}

/**
 * Split a merged "Headline + First Sentence" line into { headline, rest }.
 * Uses generic linguistic/date boundaries — no hardcoded topics.
 */
function splitMergedHeadline(line) {
  // Never split bullet lines or typical body-sentence/subheading prefixes
  if (matchBulletLine(line)) return null;
  const plain = stripBoldMarkers(line);
  if (/^(?:About|Key|Highlights|Background|Objective|Note|On\s+\d|In\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)|During|Since|As\s+per|According\s+to)\b/i.test(plain)) {
    return null;
  }

  const openerPatterns = [
    new RegExp(`^(.{18,210}?[a-z0-9’'")\\]])\\s*((?:In|During|Since)\\s+${MONTHS_RE}\\s+20\\d{2},\\s+.+)$`),
    new RegExp(`^(.{18,210}?[a-z0-9’'")\\]])\\s*(On\\s+\\d{1,2}\\s+${MONTHS_RE}\\s+20\\d{2},\\s+.+)$`),
    new RegExp(`^(.{18,210}?[a-z0-9’'")\\]])\\s*(On\\s+${MONTHS_RE}\\s+\\d{1,2},\\s+20\\d{2},\\s+.+)$`),
    // "The <Capitalized>" glued with NO space after lowercase/digit/punctuation OR a multi-letter acronym (e.g. "WIPOThe World...")
    new RegExp(`^(.{15,210}?(?:[a-z0-9’'")\\]]|[A-Z]{2,}))(The\\s+[A-Z][A-Za-z0-9’'-]*\\s+.+)$`),
    // "A / An <Capitalized>" ONLY after lowercase/digit/closing punctuation (never splits "USA ")
    new RegExp(`^(.{18,210}?[a-z0-9’'")\\]])((?:A|An)\\s+[A-Z][A-Za-z0-9’'-]*\\s+.+)$`),
    new RegExp(`^(.{18,210}?[a-z0-9’'")\\]])\\s*((?:As\\s+per|According\\s+to)\\s+.+)$`)
  ];

  for (const re of openerPatterns) {
    const m = plain.match(re);
    if (m) {
      const candidateHl = m[1].trim();
      const rest = m[2].trim();
      if (!candidateHl.endsWith('.') && candidateHl.length >= 15) {
        return { headline: candidateHl, rest };
      }
    }
  }
  return null;
}

const SUBHEADING_STOPWORDS = new Set([
  'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'with', 'from',
  'and', 'or', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'its', 'it',
  'this', 'that', 'under', 'over', 'into', 'after', 'before', 'up', 'also',
  'rs', 'usd', 'inr', 'eur', 'gbp'
]);

function getTitleTokens(text) {
  return stripBoldMarkers(text)
    .toLowerCase()
    .replace(/[’'"(),;:!?–—\-/.]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 2 && !SUBHEADING_STOPWORDS.has(t));
}

function isSubheadingOfActiveArticle(candidateLine, activeArticle) {
  if (!activeArticle || !activeArticle.title || !activeArticle.bodyLines.length) {
    return false;
  }
  const candPlain = stripBoldMarkers(candidateLine).trim();
  const activePlain = stripBoldMarkers(activeArticle.title).trim();
  if (!candPlain || candPlain.toLowerCase() === activePlain.toLowerCase()) {
    return false;
  }
  if (candPlain.length > Math.max(95, activePlain.length)) {
    return false;
  }
  const candTokens = new Set(getTitleTokens(candPlain));
  const activeTokens = new Set(getTitleTokens(activePlain));
  if (candTokens.size < 2 || activeTokens.size < 3) {
    return false;
  }
  let shared = 0;
  for (const tok of candTokens) {
    if (activeTokens.has(tok)) shared++;
  }
  const ratio = shared / candTokens.size;
  return (shared >= 3 && ratio >= 0.45) || (shared >= 2 && ratio >= 0.65);
}

/**
 * Determine if a standalone short line looks like a news headline (when body follows on next line)
 */
const HEADING_LABEL_RE = /^(?!.*\.\s)(?:[A-Z\p{Script=Devanagari}][A-Za-z0-9\p{Script=Devanagari}\p{M}. &/(),’'–—-]{1,75}):$/u;
const INLINE_LABEL_RE = /^([A-Z\p{Script=Devanagari}][A-Za-z0-9\p{Script=Devanagari}\p{M} &/(),’'–—-]{1,65}:)\s+(.+)$/u;

function isLikelyStandaloneHeadline(line) {
  if (matchBulletLine(line)) return false;
  const trimmed = String(line).trim();
  const plain = stripBoldMarkers(trimmed).trim();
  if (plain.length < 18 || plain.length > 220) return false;
  if (/[.?!:।॥]$/.test(plain)) return false;
  if (matchCategoryLine(plain)) return false;
  if (/^\*{3,}$/.test(plain)) return false;
  if (/^Current Affairs Today\b/i.test(plain)) return false;

  // Inline body labels like "**Label:** description" (only label bolded) are never headlines
  if (/^\*\*[^*]+:\*\*\s+\S/.test(trimmed)) return false;

  // Explicit body-subheading prefixes are never headlines
  if (/^(?:About|Key|Highlights|Background|Objective|Note|Exam\s+Hints)\b[^:]{0,60}:/i.test(plain)) {
    return false;
  }

  // Allow colon-containing headlines ("Topic 2026: Summary") while still rejecting short "Label: value" body lines
  const colonMatch = plain.match(INLINE_LABEL_RE);
  if (colonMatch) {
    const isFullyBolded = /^\*\*[^*]+\*\*$/.test(trimmed);
    if (!isFullyBolded) {
      const prefixWords = colonMatch[1].replace(/:$/, '').trim().split(/\s+/).filter(Boolean);
      const restWords = colonMatch[2].trim().split(/\s+/).filter(Boolean);
      const hasYearOrLongPrefix = prefixWords.length >= 3 || /\b20\d{2}\b/.test(colonMatch[1]);
      if (!hasYearOrLongPrefix || restWords.length < 4) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Generically expand merged subheadings and inline labels inside body text.
 * Supports English, Hindi (Devanagari), and mixed English+Hindi labels.
 */
function expandMergedSubheadings(text) {
  if (matchBulletLine(text)) return [text];

  let s = text;

  // 1. Insert newline before a capitalized English, Hindi, or mixed "Label: Text" glued right after sentence-ending punctuation
  s = s.replace(/([.?!।॥])\s*(?=[A-Z\p{Script=Devanagari}][A-Za-z0-9\p{Script=Devanagari}\p{M} &/(),’'–—-]{1,60}:\s+)/gu, '$1\n');

  // 2. Insert newline when a "Label:" is glued immediately to the next capitalized "SubLabel:" or word (e.g. "Key Details:Background:")
  s = s.replace(/([A-Za-z0-9)\p{Script=Devanagari}\p{M}]):(?=[A-Z][a-z]|[\p{Script=Devanagari}])/gu, (match, prevChar, offset, full) => {
    // Avoid splitting URLs (http:, https:) or times
    const before = full.slice(Math.max(0, offset - 5), offset + 1).toLowerCase();
    if (before.endsWith('http') || before.endsWith('https')) return match;
    return `${prevChar}:\n`;
  });

  // 3. Split glued label-value dash pairs like "...NameCapital – City"
  s = s.replace(/([a-z)])(?=[A-Z][a-z]{2,20}\s*[–—-]\s+[A-Z])/g, '$1\n');

  return s.split('\n').map(l => l.trim()).filter(Boolean);
}

/**
 * Format a single body line into template-styled HTML using generic structural rules.
 * Supports English, Hindi (Devanagari), and mixed English+Hindi headings and inline labels.
 */
function formatBodyLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return '';
  const plain = stripBoldMarkers(trimmed).trim();

  // Standalone short heading ending with colon (e.g. "Key Details:", "IGNITE के बारे में:", "प्रमुख विवरण:") -> green bold heading
  if (HEADING_LABEL_RE.test(plain)) {
    return `<p><span style="color:rgb(51,153,102);"><b style="box-sizing:border-box;"><span style="box-sizing:border-box;"><strong>${escapeHtml(plain)}</strong></span></b></span></p>`;
  }

  // Helper: keep **bold** balanced when source HTML wrapped both "Label:" and the next word(s) in one <strong>
  const extractBalancedRest = (raw, label) => {
    const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = raw.match(new RegExp(`^(\\*\\*)?${escapedLabel}(\\*\\*)?\\s*([\\s\\S]+)$`));
    if (!m) return null;
    const openedBeforeLabel = Boolean(m[1]);
    const closedAfterLabel = Boolean(m[2]);
    let rest = m[3].trim();
    if (openedBeforeLabel && !closedAfterLabel && rest) {
      rest = `**${rest}`;
    }
    return rest;
  };

  // Line starting with an English green section label ("About ...:", "Key ...:", "Highlights of ...:") + body
  const greenInlineMatch = plain.match(/^((?:About|Key|Highlights\s+of)\s+[^:]{1,60}:)\s*(.+)$/i);
  if (greenInlineMatch) {
    const label = greenInlineMatch[1].trim();
    const rest = extractBalancedRest(trimmed, label) ?? greenInlineMatch[2].trim();
    return `<p><span style="color:rgb(51,153,102);"><b style="box-sizing:border-box;"><span style="box-sizing:border-box;"><strong>${escapeHtml(label)}</strong></span></b></span> ${formatInlineText(rest)}</p>`;
  }

  // Generic inline sub-label line ("Label: description" / "BRO के बारे में: विवरण" / "पृष्ठभूमि: विवरण") -> flush-left bold label
  const subLabelMatch = plain.match(INLINE_LABEL_RE);
  if (subLabelMatch && !/^https?:/i.test(plain)) {
    const label = subLabelMatch[1].trim();
    const rest = extractBalancedRest(trimmed, label) ?? subLabelMatch[2].trim();
    return `<p style="margin-bottom: 14px; line-height: 1.6; font-family:Verdana, BlinkMacSystemFont, -apple-system, &quot;Segoe UI&quot;, Roboto, Oxygen, Ubuntu, Cantarell, &quot;Open Sans&quot;, &quot;Helvetica Neue&quot;, sans-serif; font-size:15px;"><strong>${escapeHtml(label)}</strong> ${formatInlineText(rest)}</p>`;
  }

  return `<p>${formatInlineText(trimmed)}</p>`;
}

/**
 * Convert a sequence of expanded body lines (including nested bullet lines) into HTML.
 */
function formatBodyLinesToHtml(expandedLines) {
  const output = [];
  let openDepth = 0;

  const closeListsTo = (targetDepth) => {
    while (openDepth > targetDepth) {
      output.push('</li></ul>');
      openDepth--;
    }
  };

  for (const rawLine of expandedLines) {
    const bullet = matchBulletLine(rawLine);
    if (bullet) {
      const targetDepth = bullet.level + 1;
      if (targetDepth > openDepth) {
        while (openDepth < targetDepth) {
          output.push('<ul>');
          openDepth++;
        }
      } else if (targetDepth < openDepth) {
        closeListsTo(targetDepth);
        output.push('</li>');
      } else {
        output.push('</li>');
      }
      output.push(`<li>${formatInlineText(bullet.text)}`);
    } else {
      closeListsTo(0);
      const formatted = formatBodyLine(rawLine);
      if (formatted) output.push(formatted);
    }
  }

  closeListsTo(0);
  return output.join('\n');
}

/**
 * Normalize text for reliable headline matching (ignores bold markers, markdown hashes, quotes, dashes, case).
 */
function normalizeHeadlineKey(text) {
  return stripBoldMarkers(String(text || ''))
    .replace(/^#{1,4}\s+/, '')
    .toLowerCase()
    .replace(/[’‘'“”"`]/g, '')
    .replace(/[–—\-]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extract authoritative summary-table headlines from the pasted footer (after ******* or "Current Affairs Today").
 * Returns { bodyText, tableHeadlines }.
 */
function extractFooterSummaryTable(rawNormalized) {
  let splitIdx = -1;
  const starMatch = rawNormalized.match(/(?:^|\n)[ \t]*\*{3,}[ \t]*(?:\n|$)/);
  if (starMatch && typeof starMatch.index === 'number') {
    splitIdx = starMatch.index;
  } else {
    const caMatch = rawNormalized.match(/(?:^|\n)[ \t]*(?:\*\*)?Current Affairs Today\b[^\n]*/i);
    if (caMatch && typeof caMatch.index === 'number') {
      splitIdx = caMatch.index;
    }
  }

  if (splitIdx === -1) {
    return { bodyText: rawNormalized.trim(), tableHeadlines: [] };
  }

  const bodyText = rawNormalized.slice(0, splitIdx).trim();
  const footerText = rawNormalized.slice(splitIdx);
  const footerLines = footerText.split('\n').map(l => l.trim()).filter(Boolean);
  const tableHeadlines = [];
  let insideTable = false;

  for (const rawLine of footerLines) {
    const plain = stripBoldMarkers(rawLine).replace(/^#{1,4}\s+/, '').trim();
    if (!plain || /^\*{3,}$/.test(plain) || /^Current Affairs Today\b/i.test(plain)) continue;
    if (/^(?:Aspirant\s*:|Affairscloud\s*:|Example\s*:|Candidates appearing for|Click here for)/i.test(plain)) {
      break;
    }
    if (/^Current Affairs\s+\d{1,2}\s+[A-Za-z]+\s+\d{4}\b/i.test(plain)) {
      insideTable = true;
      continue;
    }
    if (insideTable && plain.length >= 15 && plain.length <= 260 && !matchCategoryLine(plain)) {
      tableHeadlines.push(plain);
    }
  }

  return { bodyText, tableHeadlines };
}

/**
 * Match a candidate body line against the authoritative footer summary table headlines.
 */
function matchAuthoritativeHeadline(line, authEntries, matchedSet) {
  const lineKey = normalizeHeadlineKey(line);
  if (lineKey.length < 15) return null;

  for (let idx = 0; idx < authEntries.length; idx++) {
    if (matchedSet.has(idx)) continue;
    const { raw, key } = authEntries[idx];
    if (lineKey === key) return { idx, raw, isMerged: false };
    if (lineKey.startsWith(key + ' ')) return { idx, raw, isMerged: true };
    if (key.length >= 35 && lineKey.length >= 35 && Math.abs(lineKey.length - key.length) <= 12) {
      if (lineKey.slice(0, 35) === key.slice(0, 35)) return { idx, raw, isMerged: false };
    }
  }
  return null;
}

/**
 * Parse raw pasted Current Affairs text into the exact LMS HTML template format.
 * @param {string} rawText - Pasted plain text (supports markdown [text](url) links, **bold**, and bullet lines)
 * @param {object} options - Optional { title, dateText }
 */
function parseArticleText(rawText, options = {}) {
  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Please paste article content before formatting.');
  }

  // Normalize line endings and extract any authoritative summary table from the footer BEFORE stripping it
  const rawNormalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  const { bodyText, tableHeadlines } = extractFooterSummaryTable(rawNormalized);
  let normalized = bodyText.replace(/\n?\s*Current Affairs Today\s*\(AffairsCloud Today\)\s*$/i, '').trim();

  // Extract date metadata
  const now = new Date();
  const defaultMonthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const defaultDateText = `${now.getDate()} ${defaultMonthNames[now.getMonth()]} ${now.getFullYear()}`;

  const rawTitle = (options.title || '').trim();
  const dateSource = options.dateText || rawTitle || defaultDateText;
  const dateMatch = dateSource.match(/(\d{1,2}\s+[A-Za-z]+\s+\d{4})/);
  const dateText = dateMatch ? dateMatch[1] : (options.dateText || defaultDateText);
  const monthMatch = dateText.match(/(January|February|March|April|May|June|July|August|September|October|November|December)/i);
  const monthText = monthMatch ? monthMatch[1] : defaultMonthNames[now.getMonth()];
  const yearMatch = dateText.match(/\b(20\d\d)\b/);
  const yearText = yearMatch ? yearMatch[1] : String(now.getFullYear());
  const docTitle = rawTitle || `Current Affairs ${dateText}`;

  // Split into non-empty lines while preserving leading indentation on bullet items
  const rawLines = normalized.split('\n').filter(l => l.trim());
  const lines = rawLines.map(l => (matchBulletLine(l) ? l.replace(/\s+$/, '') : l.trim()));
  const hasExplicitHeadings = lines.filter(l => /^#{1,4}\s+\S/.test(l)).length >= 2;
  const authEntries = tableHeadlines.map(raw => ({ raw, key: normalizeHeadlineKey(raw) })).filter(e => e.key.length >= 15);
  const matchedAuth = new Set();
  const hasAuthoritativeTable = authEntries.length >= 2;

  const cardArticles = [];
  const headlines = [];
  let currentCat = 'CURRENT AFFAIRS';
  let lastShownCat = '';
  let currentArticle = null;
  const extractedPromoLinks = [];

  const flushArticle = () => {
    if (!currentArticle) return;
    const expandedLines = [];
    for (const bl of currentArticle.bodyLines) {
      expandedLines.push(...expandMergedSubheadings(bl));
    }
    const contentHtml = formatBodyLinesToHtml(expandedLines);
    const showCategoryHeader = currentArticle.category !== lastShownCat;
    lastShownCat = currentArticle.category;
    const cleanTitle = stripBoldMarkers(currentArticle.title)
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
      .trim();
    cardArticles.push({
      category: currentArticle.category,
      showCategoryHeader,
      title: cleanTitle,
      contentHtml
    });
    headlines.push(cleanTitle);
    currentArticle = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 1. Category header?
    const cat = matchCategoryLine(line);
    if (cat) {
      flushArticle();
      currentCat = cat;
      continue;
    }

    // 2. Skip separator lines
    if (/^\*{3,}$/.test(line) || /^Current Affairs Today\b/i.test(line)) {
      continue;
    }

    // 2.1 Handle pasted intro boilerplate & promotional red links before the first article starts
    if (!currentArticle && cardArticles.length === 0) {
      const plainIntro = stripBoldMarkers(line).replace(/^#{1,4}\s+/, '').trim();
      const mdLinkMatch = plainIntro.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      const labelOnly = mdLinkMatch ? mdLinkMatch[1].trim() : plainIntro;
      if (/^(?:We are Hiring|Click here for)\b/i.test(labelOnly)) {
        let resolvedUrl = mdLinkMatch ? mdLinkMatch[2].trim() : null;
        if (!resolvedUrl) {
          if (/^We are Hiring\b/i.test(labelOnly)) {
            resolvedUrl = 'https://bit.ly/AffairsCloudHiring';
          } else if (/hindu.*vocab/i.test(labelOnly) && /telegram/i.test(labelOnly)) {
            resolvedUrl = 'https://t.me/affairscloudhinduvocabs';
          }
        }
        extractedPromoLinks.push({ label: labelOnly, url: resolvedUrl });
        continue;
      }
      if (/^(?:We are here for you to provide|Our Current Affairs\b|Important Notice\s*:|We kindly request our aspirants)/i.test(labelOnly)) {
        continue;
      }
    }

    // 2a. Authoritative summary-table mode: ONLY lines matching the source table can start a new card.
    // This guarantees subheadings inside an article NEVER split into duplicate/fake summary rows.
    if (hasAuthoritativeTable) {
      const authMatch = matchAuthoritativeHeadline(line, authEntries, matchedAuth);
      if (authMatch) {
        matchedAuth.add(authMatch.idx);
        flushArticle();
        const plainLine = stripBoldMarkers(line).replace(/^#{1,4}\s+/, '').trim();
        const rest = authMatch.isMerged && plainLine.length > authMatch.raw.length
          ? plainLine.slice(authMatch.raw.length).trim()
          : '';
        currentArticle = {
          category: currentCat,
          title: authMatch.raw,
          bodyLines: rest ? [rest] : []
        };
        continue;
      }

      if (currentArticle) {
        // Keep any accidental "## " subheading as bold text inside the current article body
        const mdSub = line.match(/^#{1,4}\s+(.+)$/);
        currentArticle.bodyLines.push(mdSub ? `**${stripBoldMarkers(mdSub[1]).trim()}**` : line);
        continue;
      }
    }

    // 2b. Explicit Markdown heading ("## Headline") preserved from rich-HTML paste (blue bold / H1-H2)
    const mdHeadingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (mdHeadingMatch) {
      const headingText = stripBoldMarkers(mdHeadingMatch[1]).trim();
      const catFromHeading = matchCategoryLine(headingText);
      if (catFromHeading) {
        flushArticle();
        currentCat = catFromHeading;
        continue;
      }
      if (headingText && !/[.:]$/.test(headingText)) {
        if (currentArticle && isSubheadingOfActiveArticle(headingText, currentArticle)) {
          currentArticle.bodyLines.push(`**${headingText}**`);
          continue;
        }
        flushArticle();
        currentArticle = {
          category: currentCat,
          title: headingText,
          bodyLines: []
        };
        continue;
      }
    }

    // 3. Merged "Headline + First Sentence" line?
    const merged = splitMergedHeadline(line);
    if (merged) {
      flushArticle();
      currentArticle = {
        category: currentCat,
        title: merged.headline,
        bodyLines: [merged.rest]
      };
      continue;
    }

    // 4. Standalone headline line (no active article, OR short title line between two paragraphs)
    if (isLikelyStandaloneHeadline(line)) {
      if (currentArticle && (hasExplicitHeadings || isSubheadingOfActiveArticle(line, currentArticle))) {
        currentArticle.bodyLines.push(line);
        continue;
      }
      const nextLine = lines[i + 1] || '';
      const isFullyBoldHeadline = /^\*\*[^*]+\*\*$/.test(line.trim());
      const nextLooksLikeBody = Boolean(nextLine)
        && !matchCategoryLine(nextLine)
        && (nextLine.length > 60 || (isFullyBoldHeadline && (Boolean(matchBulletLine(nextLine)) || /[.!?)।॥\]]$/.test(stripBoldMarkers(nextLine).trim()))));
      const prevLine = currentArticle && currentArticle.bodyLines.length > 0
        ? stripBoldMarkers(currentArticle.bodyLines[currentArticle.bodyLines.length - 1]).trim()
        : '';
      const prevEndedCleanly = /[.!?)।॥\]]$/.test(prevLine)
        || (prevLine.length >= 40 && !/[,:;(\-–—]$/.test(prevLine));

      if (!currentArticle || (nextLooksLikeBody && (isFullyBoldHeadline || prevEndedCleanly))) {
        flushArticle();
        currentArticle = {
          category: currentCat,
          title: line,
          bodyLines: []
        };
        continue;
      }
    }

    // 5. Fallback: if no article started yet, start one with this line as body or title
    if (!currentArticle) {
      currentArticle = {
        category: currentCat,
        title: line.slice(0, 120),
        bodyLines: [line]
      };
      continue;
    }

    // 6. Regular body line inside active article
    currentArticle.bodyLines.push(line);
  }

  flushArticle();

  if (cardArticles.length === 0) {
    throw new Error('Could not detect any articles in the pasted text. Please include category headings and news items.');
  }

  const customPromoLinksHtml = extractedPromoLinks.length > 0
    ? extractedPromoLinks.map(({ label, url }) => {
        const inner = `<span style="color:#e74c3c;"><span style="font-size:16px;"><strong>${escapeHtml(label)}</strong></span></span>`;
        if (url) {
          const safeUrl = url.replace(/"/g, '&quot;');
          return `<p style="text-align:center;margin:0 0 16px 0;">\n    <a target="_blank" rel="noopener noreferrer" href="${safeUrl}" style="color:#e74c3c;text-decoration:underline;">${inner}</a>\n</p>`;
        }
        return `<p style="text-align:center;margin:0 0 16px 0;">\n    ${inner}\n</p>`;
      }).join('\n')
    : null;

  const introHtml = getTemplateIntro(dateText, yearText, monthText, customPromoLinksHtml);
  const formattedCardsHtml = cardArticles.map(buildArticleCard).join('\n');
  const summaryTableHtml = buildFormattedSummaryTable(docTitle, headlines);
  const footerHtml = getTemplateFooter(dateText, summaryTableHtml);

  const fullArticleHtml = `${introHtml}\n${formattedCardsHtml}\n${footerHtml}`;

  return {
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
  parseArticleDocx,
  parseArticleText,
  sanitizeInlineBoldHtml,
  getTemplateIntro,
  getTemplateFooter,
  buildFormattedSummaryTable,
  buildArticleCard
};
