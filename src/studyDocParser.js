/**
 * Study Document Parser
 * Parses CareersCloud "Toppers CA" / AFFAIRSCLOUD TODAY study documents into
 * topic-wise study articles. These documents contain no MCQs, they have a
 * "HandWritten Notes" section and a "Detailed Content" section.
 *
 * We use the "Detailed Content" section only:
 *   - Red bold all-caps paragraphs  -> section headings (NATIONAL AFFAIRS, ...)
 *   - Blue bold paragraphs          -> article headings (news item titles)
 *   - Remaining paragraphs / lists  -> study article body
 */

const AdmZip = require('adm-zip');

const RED_COLORS = new Set(['FA0000', 'FF0000', 'EE0000', 'C00000', 'E30000', 'DC0000']);
const BLUE_COLORS = new Set(['0000FF', '0057B8', '0070C0']);

function decodeXml(value) {
  return String(value || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&amp;/g, '&');
}

/**
 * Parse a single <w:p> element into text + first-run formatting.
 */
function parseParagraph(pXml) {
  const pPrMatch = pXml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/);
  const pPr = pPrMatch ? pPrMatch[0] : '';
  const isList = /<w:numPr>/.test(pPr);

  const runs = [...pXml.matchAll(/<w:r\b[^>]*>[\s\S]*?<\/w:r>/g)].map(m => m[0]);
  let text = '';
  let firstFormat = null;

  for (const runXml of runs) {
    const rPrMatch = runXml.match(/<w:rPr>[\s\S]*?<\/w:rPr>/);
    const rPr = rPrMatch ? rPrMatch[0] : '';

    let runText = '';
    const chunkRe = /<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>|<w:br\s*\/>|<w:tab\s*\/>/g;
    let chunk;
    while ((chunk = chunkRe.exec(runXml)) !== null) {
      if (chunk[0].startsWith('<w:br')) runText += '\n';
      else if (chunk[0].startsWith('<w:tab')) runText += ' ';
      else runText += decodeXml(chunk[1]);
    }

    if (runText.trim() && !firstFormat) {
      const bMatch = rPr.match(/<w:b(?:\s+w:val="([^"]*)")?\/>/);
      const bold = !!bMatch && !/^(?:0|false|off)$/i.test(bMatch[1] || '1');
      firstFormat = {
        bold,
        color: (rPr.match(/<w:color w:val="([0-9A-Fa-f]+)"/) || [])[1]?.toUpperCase() || '',
        font: (rPr.match(/w:ascii="([^"]+)"/) || [])[1] || ''
      };
    }

    text += runText;
  }

  return {
    text: text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(),
    isList,
    bold: !!(firstFormat && firstFormat.bold),
    color: firstFormat ? firstFormat.color : '',
    font: firstFormat ? firstFormat.font : ''
  };
}

/**
 * Extract paragraphs in document order. Text-box contents are removed first so the
 * paragraph scan cannot be thrown off by nested <w:p> elements on the cover page.
 */
function extractParagraphs(xml) {
  const cleaned = xml.replace(/<w:txbxContent>[\s\S]*?<\/w:txbxContent>/g, '');
  return [...cleaned.matchAll(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)].map(m => parseParagraph(m[0]));
}

function isSectionHeading(para) {
  const text = para.text;
  if (!para.bold || !RED_COLORS.has(para.color)) return false;
  if (text.length < 3 || text.length > 60) return false;
  if (text.includes(':')) return false;
  if (!/[A-Z]{3}/.test(text)) return false;
  if (text !== text.toUpperCase()) return false;
  if (/^DETAILED CONTENT$|^HANDWRITTEN NOTES$/.test(text)) return false;
  return true;
}

function isArticleHeading(para) {
  const text = para.text;
  if (!para.bold || !BLUE_COLORS.has(para.color)) return false;
  if (text.length < 3 || text.length > 250) return false;
  if (/^Current Affairs\b.*\bHeadlines$/i.test(text)) return false;
  if (/^Aspirant Queries$/i.test(text)) return false;
  return true;
}

const STOP_RE = /^(?:Aspirant Queries|Aspirant|Disclaimer|GA Questions Asked in Exams|Most Trusted Source)/i;

function detectLanguage(text) {
  const devanagari = (text.match(/[\u0900-\u097F]/g) || []).length;
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  const total = devanagari + latin;
  if (total === 0) return 'en';
  return devanagari / total > 0.2 ? 'hi' : 'en';
}

/**
 * Parse a Toppers CA style study document.
 * @param {string} filePath
 * @returns {{items: Array, language: string, sectionCount: number}|null}
 */
function parseStudyDoc(filePath) {
  let xml;
  try {
    const zip = new AdmZip(filePath);
    const entry = zip.getEntry('word/document.xml');
    if (!entry) return null;
    xml = entry.getData().toString('utf8');
  } catch {
    return null;
  }

  const paragraphs = extractParagraphs(xml);
  const detailIndex = paragraphs.findIndex(p => /^Detailed Content$/i.test(p.text.trim()));
  if (detailIndex === -1) return null;

  const items = [];
  const seenSections = new Set();
  let currentSection = '';
  let currentItem = null;

  for (let i = detailIndex + 1; i < paragraphs.length; i++) {
    const para = paragraphs[i];
    const text = para.text;
    if (!text) continue;
    if (STOP_RE.test(text)) break;

    // Start-of-day headlines block (rare inside a single file, but possible in merged docs)
    if (/^Current Affairs\b.*\bHeadlines$/i.test(text)) {
      currentItem = null;
      continue;
    }

    if (isSectionHeading(para)) {
      currentSection = text.replace(/\s+/g, ' ').trim();
      seenSections.add(currentSection);
      currentItem = null;
      continue;
    }

    if (isArticleHeading(para)) {
      if (!currentSection) continue;
      currentItem = {
        section: currentSection,
        topicFromDoc: '',
        explanationLines: [text],
        _studyDoc: true
      };
      items.push(currentItem);
      continue;
    }

    if (!currentItem) continue;

    if (/^exam hints?:?$/i.test(text.replace(/\s+/g, ' '))) {
      currentItem.explanationLines.push('Exam Hints:');
      continue;
    }

    // Convert list items into bullet lines; keep "Key: value" hints as bold-prefix lines.
    const isKeyValue = /^[^:\n]{1,60}:\s*\S/.test(text);
    const line = para.isList && !isKeyValue ? `● ${text}` : text;
    currentItem.explanationLines.push(line);
  }

  const finishedItems = items
    .map(item => ({
      section: item.section,
      topicFromDoc: '',
      explanation: item.explanationLines.join('\n').trim(),
      _studyDoc: true
    }))
    .filter(item => item.explanation.replace(/^[^\n]*\n?/, '').trim().length > 0);

  if (finishedItems.length === 0) return null;

  const fullText = finishedItems.map(item => item.explanation).join('\n');
  return {
    items: finishedItems,
    language: detectLanguage(fullText),
    sectionCount: seenSections.size
  };
}

module.exports = {
  parseStudyDoc
};
