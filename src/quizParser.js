/**
 * Common Quiz Parser & Document Utilities
 * Decoupled parsing engine for CareersCloud daily & monthly quiz source documents.
 */

const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const { XMLParser } = require('fast-xml-parser');
const { safeWriteFileSync } = require('./docxXmlHelpers');
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  BorderStyle,
  PageBreak,
  ShadingType
} = require('docx');

const ROOT_DIR = path.join(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'Generated PDFs');

// Ensure output directories exist
fs.mkdirSync(path.join(OUTPUT_DIR, 'Daily'), { recursive: true });
fs.mkdirSync(path.join(OUTPUT_DIR, 'Monthly'), { recursive: true });
fs.mkdirSync(path.join(OUTPUT_DIR, 'Parsed'), { recursive: true });


const SECTION_HEADERS = [
  'NATIONAL AFFAIRS', 'INTERNATIONAL AFFAIRS', 'BANKING AND FINANCE', 'BANKING & FINANCE',
  'ECONOMY AND BUSINESS', 'ECONOMY & BUSINESS', "MoU'S AND AGREEMENTS", 'MoU AND AGREEMENTS',
  'APPOINTMENTS AND RESIGNATIONS', 'APPOINTMENTS & RESIGNATIONS',
  'APPOINTMENTS AND RESIGNATION', 'APPOINTMENTS & RESIGNATION',
  'AWARDS AND RECOGNITIONS', 'AWARDS & RECOGNITIONS',
  'SUMMITS, CONFERENCES', 'SUMMITS AND CONFERENCES', 'COMMITTEE AND MEETING',
  'INDEX', 'ACQUISITION AND MERGERS', 'ACQUISITIONS & MERGERS',
  'DEFENCE', 'SCIENCE AND TECHNOLOGY', 'SCIENCE & TECHNOLOGY',
  'SPORTS', 'BOOKS AND AUTHORS', 'BOOKS & AUTHORS',
  'OBITUARY', 'IMPORTANT DAYS',
  'ENVIRONMENT', 'CURRENT STATIC BANKING', 'CA STATIC GK', 'GOVT SCHEMES',
  'VISITS', 'STATIC', 'STATE NEWS', 'RANKINGS AND REPORTS', 'APP & WEB PORTAL', 'APPS & WEB PORTALS', 'APP AND WEB PORTAL'
];

let globalTableCounter = 0;

function isSectionHeader(line) {
  if (!line) return false;
  const clean = String(line)
    .replace(/&amp;/gi, '&')
    .replace(/\*\*/g, '')
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035`]/g, "'")
    .trim();
  const upper = clean.toUpperCase();
  return SECTION_HEADERS.some(h => {
    const hUpper = h.toUpperCase().replace(/[\u2018\u2019\u201A\u201B\u2032\u2035`]/g, "'");
    return upper === hUpper || (upper.startsWith(hUpper) && clean.length <= 45);
  });
}

// ─── CANONICAL SECTION ORDERS ────────────────────────────────────────────────
// DAILY Section Order (15 canonical sections)
const DAILY_SECTION_ORDER = [
  'NATIONAL AFFAIRS',
  'INTERNATIONAL AFFAIRS',
  'BANKING & FINANCE',
  'ECONOMY & BUSINESS',
  'AWARDS & RECOGNITIONS',
  'APPOINTMENTS & RESIGNATIONS',
  'ACQUISITIONS & MERGERS',
  'SCIENCE & TECHNOLOGY',
  'ENVIRONMENT',
  'SPORTS',
  'OBITUARY',
  'BOOKS & AUTHORS',
  'IMPORTANT DAYS',
  'STATE NEWS',
  'STATIC'
];

// MONTHLY Section Order (23 canonical sections, preserving full magazine granularity)
const MONTHLY_SECTION_ORDER = [
  'NATIONAL AFFAIRS',
  'INTERNATIONAL AFFAIRS',
  'GOVT SCHEMES',
  'VISITS',
  'BANKING AND FINANCE',
  'ECONOMY AND BUSINESS',
  "MoU's AND AGREEMENTS",
  'APPOINTMENTS AND RESIGNATIONS',
  'AWARDS AND RECOGNITIONS',
  'SUMMITS, CONFERENCES',
  'COMMITTEE AND MEETING',
  'INDEX',
  'ACQUISITION AND MERGERS',
  'DEFENCE',
  'SCIENCE AND TECHNOLOGY',
  'SPORTS',
  'BOOKS AND AUTHORS',
  'OBITUARY',
  'IMPORTANT DAYS',
  'ENVIRONMENT',
  'APP & WEB PORTAL',
  'CURRENT STATIC BANKING',
  'CA STATIC GK'
];

const CANONICAL_SECTION_ORDER = DAILY_SECTION_ORDER;

/**
 * Normalizes section headers for Daily Quizzes (15 sections)
 */
function normalizeDailySection(rawSection) {
  if (!rawSection) return 'NATIONAL AFFAIRS';
  const clean = String(rawSection).replace(/&amp;/gi, '&').replace(/\*\*/g, '').trim();
  const upper = clean.toUpperCase();

  if (upper.includes('STATIC') || upper === 'GK' || upper.endsWith(' GK')) {
    return 'STATIC';
  }
  if (upper.includes('INTERNATIONAL') || upper.includes('SUMMIT') || upper.includes('MOU')) {
    return 'INTERNATIONAL AFFAIRS';
  }
  if (upper.includes('NATIONAL') || upper.includes('GOVT') || upper.includes('SCHEME') || upper.includes('VISIT')) {
    return 'NATIONAL AFFAIRS';
  }
  if (upper.includes('BANKING') || upper.includes('FINANCE')) {
    return 'BANKING & FINANCE';
  }
  if (upper.includes('ECONOMY') || upper.includes('BUSINESS')) {
    return 'ECONOMY & BUSINESS';
  }
  if (upper.includes('AWARD') || upper.includes('RECOGNITION')) {
    return 'AWARDS & RECOGNITIONS';
  }
  if (upper.includes('APPOINTMENT') || upper.includes('RESIGNATION')) {
    return 'APPOINTMENTS & RESIGNATIONS';
  }
  if (upper.includes('ACQUISITION') || upper.includes('MERGER')) {
    return 'ACQUISITIONS & MERGERS';
  }
  if (upper.includes('SCIENCE') || upper.includes('TECHNOLOGY') || upper.includes('DEFENCE')) {
    return 'SCIENCE & TECHNOLOGY';
  }
  if (upper.includes('ENVIRONMENT')) {
    return 'ENVIRONMENT';
  }
  if (upper.includes('SPORT')) {
    return 'SPORTS';
  }
  if (upper.includes('OBITUARY') || upper.includes('PASSED AWAY') || upper.includes('DEMISE')) {
    return 'OBITUARY';
  }
  if (upper.includes('BOOK') || upper.includes('AUTHOR')) {
    return 'BOOKS & AUTHORS';
  }
  if (upper.includes('DAY') || upper.includes('WEEK') || upper.includes('YEAR')) {
    return 'IMPORTANT DAYS';
  }
  if (upper.includes('STATE')) {
    return 'STATE NEWS';
  }

  return upper;
}

/**
 * Normalizes section headers for Monthly Topic-Wise Quizzes (23 sections)
 */
function normalizeMonthlySection(rawSection) {
  if (!rawSection) return 'NATIONAL AFFAIRS';
  const clean = String(rawSection)
    .replace(/&amp;/gi, '&')
    .replace(/\*\*/g, '')
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035`]/g, "'")
    .trim();
  const upper = clean.toUpperCase();

  if (upper.includes('CURRENT STATIC BANKING') || (upper.includes('STATIC') && upper.includes('BANKING'))) {
    return 'CURRENT STATIC BANKING';
  }
  if (upper.includes('CA STATIC GK') || upper.includes('STATIC GK') || upper === 'STATIC') {
    return 'CA STATIC GK';
  }
  if (upper.includes('APP') && (upper.includes('PORTAL') || upper.includes('WEB'))) {
    return 'APP & WEB PORTAL';
  }
  if (upper.includes('GOVT') || upper.includes('SCHEME')) {
    return 'GOVT SCHEMES';
  }
  if (upper.includes('VISIT')) {
    return 'VISITS';
  }
  if (upper.includes('MOU') || upper.includes('AGREEMENT')) {
    return "MoU's AND AGREEMENTS";
  }
  if (upper.includes('COMMITTEE') || upper.includes('MEETING')) {
    return 'COMMITTEE AND MEETING';
  }
  if (upper.includes('SUMMIT') || upper.includes('CONFERENCE')) {
    return 'SUMMITS, CONFERENCES';
  }
  if (upper.includes('ACQUISITION') || upper.includes('MERGER')) {
    return 'ACQUISITION AND MERGERS';
  }
  if (upper.includes('DEFENCE') || upper.includes('DEFENSE')) {
    return 'DEFENCE';
  }
  if (upper.includes('SCIENCE') || (upper.includes('TECH') && !upper.includes('BANKING'))) {
    return 'SCIENCE AND TECHNOLOGY';
  }
  if (upper.includes('INDEX') || upper.includes('RANKING') || upper.includes('REPORT')) {
    return 'INDEX';
  }
  if (upper.includes('BANKING') || upper.includes('FINANCE')) {
    return 'BANKING AND FINANCE';
  }
  if (upper.includes('ECONOMY') || upper.includes('BUSINESS')) {
    return 'ECONOMY AND BUSINESS';
  }
  if (upper.includes('APPOINTMENT') || upper.includes('RESIGNATION')) {
    return 'APPOINTMENTS AND RESIGNATIONS';
  }
  if (upper.includes('AWARD') || upper.includes('RECOGNITION')) {
    return 'AWARDS AND RECOGNITIONS';
  }
  if (upper.includes('ENVIRONMENT')) {
    return 'ENVIRONMENT';
  }
  if (upper.includes('SPORT')) {
    return 'SPORTS';
  }
  if (upper.includes('BOOK') || upper.includes('AUTHOR')) {
    return 'BOOKS AND AUTHORS';
  }
  if (upper.includes('OBITUARY') || upper.includes('DEMISE') || upper.includes('PASSED AWAY')) {
    return 'OBITUARY';
  }
  if (upper.includes('DAY') || upper.includes('WEEK') || upper.includes('YEAR')) {
    return 'IMPORTANT DAYS';
  }
  if (upper.includes('INTERNATIONAL')) {
    return 'INTERNATIONAL AFFAIRS';
  }
  if (upper.includes('NATIONAL') || upper.includes('STATE')) {
    return 'NATIONAL AFFAIRS';
  }

  return upper;
}

function normalizeSection(rawSection, mode = 'daily') {
  if (mode === 'monthly') return normalizeMonthlySection(rawSection);
  return normalizeDailySection(rawSection);
}

function getSectionOrderIndex(sectionTitle, mode = 'daily') {
  if (mode === 'monthly') {
    const norm = normalizeMonthlySection(sectionTitle);
    const idx = MONTHLY_SECTION_ORDER.indexOf(norm);
    return idx !== -1 ? idx : 999;
  }
  const norm = normalizeDailySection(sectionTitle);
  const idx = DAILY_SECTION_ORDER.indexOf(norm);
  return idx !== -1 ? idx : 999;
}

/**
 * Style an OpenXML table to match AffairsCloud standard:
 * - Signature blue header row (#1E73BE) with bold text
 * - Single borders (sz 4)
 * - 100% width (w:w="5000" w:type="pct") with center alignment
 */
function styleAffairsCloudTable(tblXml) {
  const standardBorders = '<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders>';

  let styled = tblXml.replace(/<w:tblBorders>[\s\S]*?<\/w:tblBorders>/, standardBorders);
  if (!styled.includes('<w:tblBorders>')) {
    styled = styled.replace(/<w:tblPr>/, `<w:tblPr>${standardBorders}`);
  }

  styled = styled.replace(/<w:tblW[^>]*\/>/, '<w:tblW w:w="5000" w:type="pct"/><w:jc w:val="center"/>');

  const trRegex = /<w:tr(?:\s+[^>]*)?>[\s\S]*?<\/w:tr>/g;
  let rowIndex = 0;
  styled = styled.replace(trRegex, (trXml) => {
    if (rowIndex === 0) {
      // Header row: apply AffairsCloud blue shading #1E73BE and bold text
      const styledTr = trXml.replace(/<w:tc(?:\s+[^>]*)?>[\s\S]*?<\/w:tc>/g, (tcXml) => {
        let styledTc = tcXml;
        if (styledTc.includes('<w:tcPr>')) {
          if (styledTc.includes('<w:shd')) {
            styledTc = styledTc.replace(/<w:shd[^>]*\/>/, '<w:shd w:val="clear" w:color="auto" w:fill="1E73BE"/>');
          } else {
            styledTc = styledTc.replace(/<w:tcPr>/, '<w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="1E73BE"/>');
          }
        } else {
          styledTc = styledTc.replace(/<w:tc>/, '<w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="1E73BE"/></w:tcPr>');
        }
        styledTc = styledTc.replace(/<w:rPr>([\s\S]*?)<\/w:rPr>/g, (rPrMatch, inner) => {
          if (!inner.includes('<w:b/>')) {
            return `<w:rPr><w:b/><w:bCs/>${inner}</w:rPr>`;
          }
          return rPrMatch;
        });
        return styledTc;
      });
      rowIndex++;
      return styledTr;
    }
    rowIndex++;
    return trXml;
  });

  return styled;
}

/**
 * Build a stateful numbering prefix resolver from word/numbering.xml so
 * decimal/letter/roman Word lists render as "1. ", "2. ", ... instead of "● ".
 */
function buildDocxNumberingResolver(zip) {
  const numXml = zip.readAsText('word/numbering.xml');
  const absMap = {};
  const numMap = {};
  if (numXml) {
    try {
      const xp = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });
      const root = xp.parse(numXml)['w:numbering'] || {};
      for (const a of [].concat(root['w:abstractNum'] || [])) {
        const lvls = {};
        for (const l of [].concat(a['w:lvl'] || [])) {
          lvls[String(l['@_w:ilvl'] ?? '0')] = {
            fmt: l['w:numFmt']?.['@_w:val'] || 'bullet',
            start: parseInt(l['w:start']?.['@_w:val'] || '1', 10) || 1,
            txt: l['w:lvlText']?.['@_w:val'] || '',
          };
        }
        absMap[String(a['@_w:abstractNumId'])] = lvls;
      }
      for (const nm of [].concat(root['w:num'] || [])) {
        const overrides = {};
        for (const ov of [].concat(nm['w:lvlOverride'] || [])) {
          const sv = ov['w:startOverride']?.['@_w:val'];
          if (sv !== undefined) overrides[String(ov['@_w:ilvl'] ?? '0')] = parseInt(sv, 10);
        }
        numMap[String(nm['@_w:numId'])] = {
          absId: String(nm['w:abstractNumId']?.['@_w:val'] ?? ''),
          overrides,
        };
      }
    } catch { /* fall back to bullet on malformed numbering.xml */ }
  }

  const toRoman = (n) => {
    const map = [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
    let out = '', rem = n;
    for (const [v, s] of map) { while (rem >= v) { out += s; rem -= v; } }
    return out || String(n);
  };

  const counters = {};
  return function nextPrefix(numId, ilvl = '0') {
    if (!numId || numId === '0') return '';
    const entry = numMap[String(numId)];
    const lvlInfo = entry ? absMap[entry.absId]?.[String(ilvl)] : null;
    const fmt = lvlInfo?.fmt || 'bullet';
    if (fmt === 'bullet') return '● ';

    const key = `${numId}:${ilvl}`;
    const start = entry?.overrides?.[String(ilvl)] ?? lvlInfo?.start ?? 1;
    const val = counters[key] === undefined ? start : counters[key] + 1;
    counters[key] = val;

    let label = String(val);
    if (fmt === 'lowerLetter') label = String.fromCharCode(97 + ((val - 1) % 26));
    else if (fmt === 'upperLetter') label = String.fromCharCode(65 + ((val - 1) % 26));
    else if (fmt === 'lowerRoman') label = toRoman(val).toLowerCase();
    else if (fmt === 'upperRoman') label = toRoman(val);

    const sep = (lvlInfo?.txt || '').trim().endsWith(')') ? ')' : '.';
    return `${label}${sep} `;
  };
}

/**
 * Extract body items (paragraphs and tables) from DOCX in document order.
 * - Preserves native Word tables as styled OpenXML <w:tbl> blocks with placeholder markers
 * - Preserves native Word numbered lists (<w:numPr>) as "1. ", "2. ", ... and bullets as "● "
 */
function extractElementsFromDocx(filePath) {
  try {
    const zip = new AdmZip(filePath);
    const xml = zip.readAsText('word/document.xml');
    if (!xml) return null;
    const nextNumPrefix = buildDocxNumberingResolver(zip);

    // Build hyperlink map from relationships
    const relsXml = zip.readAsText('word/_rels/document.xml.rels') || '';
    const hyperlinkMap = {};
    const relRegex = /<Relationship\s+([^>]+)\/?>/gi;
    let rm;
    while ((rm = relRegex.exec(relsXml)) !== null) {
      const attrs = rm[1];
      const idMatch = attrs.match(/Id="([^"]+)"/i);
      const targetMatch = attrs.match(/Target="([^"]+)"/i);
      const typeMatch = attrs.match(/Type="([^"]+)"/i);
      if (idMatch && targetMatch && typeMatch && typeMatch[1].includes('hyperlink')) {
        hyperlinkMap[idMatch[1]] = targetMatch[1];
      }
    }

    const bodyMatch = xml.match(/<w:body>([\s\S]*?)<\/w:body>/);
    if (!bodyMatch) return null;

    const bodyContent = bodyMatch[1];
    const itemRegex = /<w:(p|tbl)(?:\s+[^>]*)?>[\s\S]*?<\/w:\1>/g;
    let match;
    const lines = [];
    const tableMap = {};

    while ((match = itemRegex.exec(bodyContent)) !== null) {
      const tag = match[1];
      const rawXml = match[0];

      if (tag === 'tbl') {
        const tableId = `__TABLE_PLACEHOLDER_${++globalTableCounter}__`;
        tableMap[tableId] = styleAffairsCloudTable(rawXml);
        lines.push(tableId);
        continue;
      }

      // tag === 'p'
      const cleanPXml = rawXml
        .replace(/<w:tab(?:\s+[^>]*)?\/>/gi, ' ')
        .replace(/<w:br\s+[^>]*w:type="page"[^>]*\/>/gi, '') // ONLY page breaks
        .replace(/<w:br(?:\s+[^>]*)?\/>/gi, '<w:t xml:space="preserve">&#10;</w:t>')
        .replace(/<w:cr(?:\s+[^>]*)?\/>/gi, '<w:t xml:space="preserve">&#10;</w:t>');

      const childRegex = /<w:(r|hyperlink)(?:\s+[^>]*)?>[\s\S]*?<\/w:\1>/g;
      let cm;
      let text = '';

      while ((cm = childRegex.exec(cleanPXml)) !== null) {
        const cTag = cm[1];
        const itemXml = cm[0];

        if (cTag === 'hyperlink') {
          const ridMatch = itemXml.match(/r:id="([^"]+)"/i);
          const rid = ridMatch ? ridMatch[1] : '';
          const url = (rid && hyperlinkMap[rid]) ? hyperlinkMap[rid] : '';

          const runs = itemXml.match(/<w:r(?:\s+[^>]*)?>[\s\S]*?<\/w:r>/g) || [];
          let linkText = '';
          let isLinkBold = false;
          for (const r of runs) {
            if (/<w:b(?:\s+[^>]*|\/)?>/.test(r) && !/<w:b\s+w:val="(?:0|false|none)"/i.test(r)) {
              isLinkBold = true;
            }
            const tMatches = r.match(/<w:t(?:\s+[^>]*)?>([^<]*)<\/w:t>/g) || [];
            linkText += tMatches.map(t => t.replace(/<[^>]+>/g, '')).join('');
          }

          if (!linkText.trim()) {
            text += linkText;
            continue;
          }

          linkText = linkText
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'")
            .replace(/&#39;/g, "'")
            .replace(/&#10;/g, '\n');

          if (url) {
            text += isLinkBold ? `**[${linkText}](${url})**` : `[${linkText}](${url})`;
          } else {
            text += isLinkBold ? `**${linkText}**` : linkText;
          }
          continue;
        }

        // cTag === 'r'
        const isBold = /<w:b(?:\s+[^>]*|\/)?>/.test(itemXml) && !/<w:b\s+w:val="(?:0|false|none)"/i.test(itemXml);
        const tMatches = itemXml.match(/<w:t(?:\s+[^>]*)?>([^<]*)<\/w:t>/g) || [];
        let rText = tMatches.map(t => t.replace(/<[^>]+>/g, '')).join('');
        if (!rText) continue;

        rText = rText
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .replace(/&#39;/g, "'")
          .replace(/&#10;/g, '\n');

        if (isBold) {
          const segments = rText.split('\n');
          const bolded = segments.map(s => s.length > 0 ? `**${s}**` : '');
          text += bolded.join('\n');
        } else {
          text += rText;
        }
      }

      if (!text) {
        const textMatches = cleanPXml.match(/<w:t(?:\s+[^>]*)?>([^<]*)<\/w:t>/g) || [];
        const rawText = textMatches.map(t => t.replace(/<[^>]+>/g, '')).join('').trim();
        if (!rawText) continue;

        text = rawText
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .replace(/&#39;/g, "'")
          .replace(/&#10;/g, '\n');
      }

      if (!text) continue;

      const numIdMatch = rawXml.match(/<w:numId\s+w:val="(\d+)"/);
      const ilvlMatch = rawXml.match(/<w:ilvl\s+w:val="(\d+)"/);
      const hasNumPr = Boolean(numIdMatch && numIdMatch[1] !== '0') || rawXml.includes('<w:numPr');
      const numPrefix = hasNumPr ? nextNumPrefix(numIdMatch?.[1], ilvlMatch?.[1] || '0') : '';
      const subLines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
      for (let sIdx = 0; sIdx < subLines.length; sIdx++) {
        let lText = subLines[sIdx];
        if (hasNumPr && numPrefix && sIdx === 0) {
          const textWithoutBold = lText.replace(/^\*{1,2}/, '').trim();
          if (!/^[\u25CF\u2022\u25AA\u25B6\u2219\-]/.test(textWithoutBold)) {
            if (!/^\d{1,3}[.)]/.test(textWithoutBold) && !/^[A-E][.)]/.test(textWithoutBold)) {
              lText = numPrefix + lText;
            }
          }
        }
        lines.push(lText);
      }
    }
    return lines.length > 0 ? { lines, tableMap } : null;
  } catch (err) {
    console.warn(`[extractElementsFromDocx] Could not extract XML lines from ${filePath}:`, err.message);
    return null;
  }
}

const ANSWER_LABEL_RE = /^(?:\*\*)?(?:Answer|उत्तर|आंसर|अंसार|Ans)(?:\*\*)?\s*[\u2010-\u2015\u2212\-\:–—]/i;
const ANSWER_STRIP_RE = /^(?:\*\*)?(?:Answer|उत्तर|आंसर|अंसार|Ans)(?:\*\*)?\s*[\u2010-\u2015\u2212\-\:–—]\s*/i;

function isDotOptionsAhead(lines, idx) {
  const cur = (lines[idx] || '').replace(/\*\*/g, '').trim();
  const nxt = (idx + 1 < lines.length ? lines[idx + 1] : '').replace(/\*\*/g, '').trim();
  if (!/^1\s*\.\s+/.test(cur)) return false;
  if (/^2\s*[\)\]]\s*/.test(nxt)) return true;
  if (!/^2\s*\.\s*/.test(nxt)) return false;
  // If paren-numbered options (1), 2)...) appear ahead before the Answer line,
  // then 1., 2., ... are numbered statements, NOT options.
  for (let look = idx + 2; look < Math.min(idx + 15, lines.length); look++) {
    const lc = lines[look].replace(/\*\*/g, '').trim();
    if (ANSWER_LABEL_RE.test(lc) || isSectionHeader(lc)) break;
    if (/^[1-5]\s*[\)\]]\s*/.test(lc)) return false;
  }
  return true;
}

function isRealQuestionAhead(lines, startIdx, lastQNum = 0) {
  if (startIdx >= lines.length) return false;
  const line = lines[startIdx];
  const clean = line.replace(/\*\*/g, '').replace(/[\u2018\u2019\u201A\u201B\u2032\u2035`]/g, "'").trim();
  // A question in AffairsCloud MUST start with a number and a dot (e.g. "1. " or "1.Which"), NOT an option like "1) "!
  if (/^[1-5]\s*[\)\]]/.test(clean)) return false;

  const qStartMatch = clean.match(/^(\d{1,3})\.\s*(.+)/);
  if (!qStartMatch) return false;

  const qNum = parseInt(qStartMatch[1], 10);
  // Within the current section, subsequent questions must have a number strictly greater than lastQNum.
  // This prevents numbered list items inside an explanation (e.g. "1. Item...") from being mistaken as Question 1.
  if (lastQNum > 0 && qNum <= lastQNum) return false;
  if (lastQNum > 0 && qNum > lastQNum + 2) return false;

  let hasOption1 = false;
  let optionsCount = 0;
  let lastOptNum = 0;
  let hasAnswer = false;
  let expectedStmtNum = 1;
  const maxLook = Math.min(startIdx + 30, lines.length);

  for (let k = startIdx + 1; k < maxLook; k++) {
    const kClean = lines[k].replace(/\*\*/g, '').trim();
    if (isSectionHeader(kClean)) break;
    if (/^(Aspirant|Affairscloud:|GA Questions|Most Trusted)/i.test(kClean)) break;

    const isDotOpt1 = isDotOptionsAhead(lines, k);

    // If another question start is encountered BEFORE finding options/answer, break out.
    // However:
    // - If we are inside a numbered statements block (1., 2., 3., ... before options), do not break.
    // - If we are already inside the options block (hasOption1 is true), options 2-5
    //   might be formatted with dots (e.g. "2. Option"), so only break if number > 5.
    const qMatchAhead = kClean.match(/^(\d{1,3})\.\s*([A-Za-z\u0900-\u097F\d]|[\u201C\u201D"'])/);
    if (qMatchAhead && !isDotOpt1) {
      const numAhead = parseInt(qMatchAhead[1], 10);
      if (!hasOption1 && numAhead === expectedStmtNum) {
        expectedStmtNum++;
      } else if (!hasOption1 || numAhead > 5) {
        break;
      }
    }

    const optMatchAhead = kClean.match(/^([1-5])\s*[\)\]]\s*\S/);
    if (hasOption1 && optionsCount >= 2 && optMatchAhead && parseInt(optMatchAhead[1], 10) <= lastOptNum) {
      // Bare answer line without "Answer:" / "उत्तर -" prefix (e.g., "4 ) हैदराबाद, तेलंगाना" after option 5)
      hasAnswer = true;
      break;
    }

    if (/^1\s*[\)\]]\s*/.test(kClean) || isDotOpt1) {
      hasOption1 = true;
      optionsCount++;
      lastOptNum = 1;
    } else if (hasOption1 && /^[2-5]\s*[\)\]\.]\s*/.test(kClean)) {
      optionsCount++;
      lastOptNum = parseInt(kClean[0], 10);
    }

    if (ANSWER_LABEL_RE.test(kClean)) {
      hasAnswer = true;
      break;
    }
  }

  return hasOption1 && optionsCount >= 2 && hasAnswer;
}

/**
 * Parse an AffairsCloud Daily Source DOCX into structured questions
 */
async function parseDailySource(filePath) {
  if (!fs.existsSync(filePath)) throw new Error(`File not found: ${filePath}`);

  // Try XML-aware paragraph & table extraction first
  const extracted = extractElementsFromDocx(filePath);
  let lines = extracted ? extracted.lines : null;
  const tableMap = extracted ? extracted.tableMap : {};

  if (!lines || lines.length === 0) {
    const { value: rawText } = await mammoth.extractRawText({ path: filePath });
    lines = rawText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  }

  const questions = [];
  // Start with empty string; for daily files this gets set by the first red section header.
  // For monthly files that have no red headers (only "Topic Name –" metadata), this ensures
  // the per-question topicFromDoc fallback is used instead of defaulting to NATIONAL AFFAIRS.
  let currentSection = '';
  let lastQNum = 0;
  let i = 0;

  // Extract date string from filename or first few lines
  let dateString = '';
  const dateMatch = path.basename(filePath).match(/(\w+ \d+[,&\s\d]* \d{4})/i) ||
    lines.slice(0, 20).join(' ').match(/(\d+[,&\s\d]* \w+ \d{4})/i);
  if (dateMatch) dateString = dateMatch[1].trim();
  if (!dateString) dateString = path.basename(filePath, path.extname(filePath));

  while (i < lines.length) {
    const line = lines[i];
    const cleanLine = line.replace(/\*\*/g, '').replace(/[\u2018\u2019\u201A\u201B\u2032\u2035`]/g, "'").trim();

    if (isSectionHeader(cleanLine)) {
      currentSection = cleanLine.replace(/&amp;/gi, '&').trim();
      lastQNum = 0; // Reset question counter so topic-wise/monthly files parse all sections
      i++;
      continue;
    }

    // A question in Affairscloud starts with "N. " or "N.[Text]" (with dot), NOT "N) " which is used for options [1-5]).
    let qStartMatch = cleanLine.match(/^(\d{1,3})\.\s*(.+)/);
    if (!qStartMatch && !/^[1-5]\)\s*/i.test(cleanLine)) {
      qStartMatch = cleanLine.match(/^(\d{1,3})\)\s*(.+)/);
    }

    if (qStartMatch && isRealQuestionAhead(lines, i, lastQNum)) {
      const qNum = parseInt(qStartMatch[1], 10);
      lastQNum = qNum;
      let questionText = qStartMatch[2].trim();

      // Collect statements A), B), C)... or embedded tables/descriptive text before options
      const statements = [];
      i++;
      while (i < lines.length) {
        const sLine = lines[i];
        const cleanSLine = sLine.replace(/\*\*/g, '').replace(/[\u2018\u2019\u201A\u201B\u2032\u2035`]/g, "'").trim();
        if (/^[1-5]\s*[\)\]]\s*/i.test(cleanSLine)) break; // Reached options
        if (isDotOptionsAhead(lines, i)) break;
        if (ANSWER_LABEL_RE.test(cleanSLine)) break;
        if (isSectionHeader(cleanSLine)) break;
        if (statements.length === 0 && isRealQuestionAhead(lines, i, lastQNum)) break;

        // If it's a table placeholder or statement A), B) or numbered statement 1., 2....
        const isStatementItem = sLine.startsWith('__TABLE_PLACEHOLDER_') ||
          /^[A-E][).]/i.test(cleanSLine) ||
          /^[ivxldcm]+[).]/i.test(cleanSLine) ||
          /^\d+\.\s+/.test(cleanSLine) ||
          /^[●•\-]\s*/.test(cleanSLine);

        if (isStatementItem) {
          statements.push(cleanSLine);
          i++;
        } else if (statements.length === 0) {
          // If no statement item has started yet, this line is continuation of the question text
          questionText += ' ' + cleanSLine;
          i++;
        } else {
          // Check if upcoming lines have options [1-5])
          let hasOptionsAhead = false;
          for (let look = i; look < Math.min(i + 15, lines.length); look++) {
            const lookClean = lines[look].replace(/\*\*/g, '').trim();
            if (/^[1-5]\s*[\)\]]\s*/i.test(lookClean)) {
              hasOptionsAhead = true;
              break;
            }
            if (/^(?:Answer|उत्तर|आंसर|अंसार|Ans)/i.test(lookClean) || isSectionHeader(lookClean)) break;
          }
          if (hasOptionsAhead) {
            statements.push(cleanSLine);
            i++;
          } else {
            break;
          }
        }
      }

      // Collect options 1) 2) 3) 4) 5)
      // Options sit between question/statements and the Answer line (Answer / उत्तर / Ans).
      // Handles missing option numbers (e.g. unnumbered option 3) gracefully.
      const options = [];
      let expectedOptNum = 1;

      while (i < lines.length) {
        const optLine = lines[i];
        const cleanOptLine = optLine.replace(/\*\*/g, '').replace(/[\u2018\u2019\u201A\u201B\u2032\u2035`]/g, "'").trim();
        if (ANSWER_LABEL_RE.test(cleanOptLine)) break;
        if (isSectionHeader(cleanOptLine)) break;
        if (options.length >= 4 && isRealQuestionAhead(lines, i, lastQNum)) break;

        const optMatch = options.length === 0
          ? (cleanOptLine.match(/^1\s*[\)\]]\s*(.*)/) || (isDotOptionsAhead(lines, i) ? cleanOptLine.match(/^1\s*\.\s*(.*)/) : null))
          : cleanOptLine.match(/^([1-5])\s*[\)\]\.]\s*(.*)/);
        if (optMatch) {
          const num = parseInt(optMatch[1] || '1', 10);
          // Bare answer line repeating an earlier option number (e.g., "4 ) ..." after option 5)
          if (options.length >= 2 && num < expectedOptNum) break;
          expectedOptNum = num + 1;
          options.push(cleanOptLine);
          i++;
        } else if (options.length > 0 && options.length < 5) {
          // An unnumbered line sitting between options and the Answer line
          if (cleanOptLine) {
            options.push(`${expectedOptNum}) ${cleanOptLine}`);
            expectedOptNum++;
          }
          i++;
        } else {
          break;
        }
      }

      // Collect answer (supports English "Answer", "Ans", Hindi "उत्तर", "आंसर"/"अंसार", or bare "4 ) ..." fallback)
      let answerLine = '';
      if (i < lines.length && ANSWER_LABEL_RE.test(lines[i])) {
        answerLine = lines[i].replace(ANSWER_STRIP_RE, '').replace(/\*\*/g, '').trim();
        i++;
      } else if (i < lines.length && options.length >= 2) {
        const bareAns = lines[i].replace(/\*\*/g, '').trim();
        if (/^[1-5]\s*[\)\]]\s*\S/.test(bareAns)) {
          answerLine = bareAns;
          i++;
        }
      }

      // Skip "Explanation:" / "स्पष्टीकरण:" label (with or without markdown bold asterisks)
      while (i < lines.length && /^(?:\*\*)?(?:Explanation|स्पष्टीकरण|विवरण|हल)\s*[:.]?\s*(?:\*\*)?\s*[:.]?\s*$/i.test(lines[i])) {
        i++;
      }
      if (i < lines.length && /^(?:\*\*)?(?:Explanation|स्पष्टीकरण|विवरण|हल)\s*[:.]?\s*(?:\*\*)?\s*[:.]?\s*/i.test(lines[i])) {
        const stripped = lines[i].replace(/^(?:\*\*)?(?:Explanation|स्पष्टीकरण|विवरण|हल)\s*[:.]?\s*(?:\*\*)?\s*[:.]?\s*/i, '').trim();
        if (stripped) {
          lines[i] = stripped;
        } else {
          i++;
        }
      }
      // Also skip any standalone colon / delimiter / punctuation line following the label (e.g. "**: **" or ":")
      while (i < lines.length && /^(?:\*\*)?\s*[:.\-–—]\s*(?:\*\*)?$/.test(lines[i])) {
        i++;
      }
      // If the first explanation line starts with a leftover colon or punctuation delimiter, strip it
      if (i < lines.length && /^(?:\*\*)?\s*[:.\-–—]\s*(?:\*\*)?\s*(.+)$/.test(lines[i])) {
        lines[i] = lines[i].replace(/^(?:\*\*)?\s*[:.\-–—]\s*(?:\*\*)?\s*/, '').trim();
      }

      // Collect explanation lines
      const explanationLines = [];
      let topicFromDoc = '';
      let difficultyFromDoc = '';

      while (i < lines.length) {
        const nextLine = lines[i];
        const cleanNext = nextLine.replace(/\*\*/g, '').replace(/[\u2018\u2019\u201A\u201B\u2032\u2035`]/g, "'").trim();
        if (isSectionHeader(cleanNext)) break;
        if (isRealQuestionAhead(lines, i, lastQNum)) break;
        if (/^(Aspirant|Affairscloud:|GA Questions|Most Trusted)/i.test(cleanNext)) break;

        const tm = cleanNext.match(/^(?:Topic(?:\s*Name)?|विषय)\s*[-–:]\s*(.*)$/i);
        if (tm) {
          if (tm[1].trim()) topicFromDoc = tm[1].trim();
          i++;
          continue;
        }
        const dm = cleanNext.match(/^(?:Difficulty(?:\s*level)?|कठिनाई)\s*[-–:]\s*(.*)$/i);
        if (dm) {
          if (dm[1].trim()) difficultyFromDoc = dm[1].trim();
          i++;
          continue;
        }

        explanationLines.push(nextLine);
        i++;
      }

      // In AffairsCloud daily source documents, questions belong to their preceding
      // section heading (e.g. NATIONAL AFFAIRS, STATIC, etc.).
      // Section strictly follows currentSection from the document, only falling back to 'NATIONAL AFFAIRS' if missing.
      const finalSection = currentSection || 'NATIONAL AFFAIRS';

      questions.push({
        number: questions.length + 1,
        section: finalSection,
        topic: topicFromDoc || finalSection,
        topicFromDoc: topicFromDoc || '',
        difficulty: difficultyFromDoc || 'Moderate',
        questionText: questionText.trim(),
        statements,
        options,
        answer: answerLine.trim(),
        explanation: explanationLines.join('\n').trim(),
        date: dateString
      });
      continue;
    }

    i++;
  }

  return { questions, dateString, totalQuestions: questions.length, tableMap };
}

/**
 * Standardize questions array whether coming from parseDailySource or parseQuizDocx
 * Supports both Daily (15 sections) and Monthly (23 sections) modes.
 */
function standardizeQuestions(rawQuestions, defaultDate = '', mode = 'daily') {
  return rawQuestions.map((q, idx) => {
    // Format options as string array "1) Text"
    let options = [];
    if (Array.isArray(q.options)) {
      options = q.options.map(opt => {
        if (typeof opt === 'string') return opt;
        return `${opt.label || ''}) ${opt.text || ''}`.trim();
      });
    }

    // Format answer
    let answer = q.answer || '';
    if (!answer && q.answerKey) {
      answer = `${q.answerKey}) ${q.answerText || ''}`.trim();
    }

    // For monthly mode, prioritize specific "Topic Name – ..." extracted from the question explanation
    // (e.g. Defence, MoUs, Index, Govt Schemes, Visits, Banking, etc.) over broad daily section headers.
    let rawSectionToNormalize = q.section || 'NATIONAL AFFAIRS';
    if (mode === 'monthly') {
      const candidate = (q.topicFromDoc && q.topicFromDoc.trim()) ||
        (q.topic && q.topic !== q.section ? q.topic : '');
      if (candidate && !/^(?:Easy|Moderate|Difficult)$/i.test(candidate)) {
        rawSectionToNormalize = candidate;
      }
    }

    const section = mode === 'monthly'
      ? normalizeMonthlySection(rawSectionToNormalize)
      : (q.section || 'NATIONAL AFFAIRS');

    return {
      number: q.number || idx + 1,
      section,
      topic: q.topic || section,
      difficulty: q.difficulty || 'Moderate',
      questionText: q.questionText || '',
      statements: q.statements || [],
      options,
      answer,
      explanation: q.explanation || q.explanationText || '',
      date: q.date || defaultDate
    };
  });
}

function standardizeDailyQuestions(rawQuestions, defaultDate = '') {
  return standardizeQuestions(rawQuestions, defaultDate, 'daily');
}

function standardizeMonthlyQuestions(rawQuestions, defaultDate = '') {
  return standardizeQuestions(rawQuestions, defaultDate, 'monthly');
}

// ─── HTML BUILDER FOR PDF RENDERING ──────────────────────────────────────────


/**
 * Render HTML string into an authentic PDF file via Chromium
 */

function makeHeading(text, level = 1) {
  return new Paragraph({
    children: [new TextRun({ text, bold: true, color: BRAND_COLOR, size: level === 1 ? 32 : 24 })],
    heading: level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2,
    alignment: AlignmentType.CENTER,
    spacing: { after: 200, before: 200 }
  });
}

function makeSectionHeader(text) {
  return new Paragraph({
    children: [new TextRun({ text: `  ${text}  `, bold: true, color: 'ffffff', size: 22 })],
    alignment: AlignmentType.CENTER,
    shading: { type: ShadingType.SOLID, color: BRAND_COLOR },
    spacing: { before: 280, after: 140 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: BRAND_COLOR } }
  });
}

function questionsToDocxParagraphs(questions, startNumber = 1) {
  const paragraphs = [];
  let num = startNumber;
  const isHindi = detectContentLanguage(questions) === 'hi';
  const ansLabel = isHindi ? 'उत्तर – ' : 'Answer: ';
  const expLabel = isHindi ? 'स्पष्टीकरण:' : 'Explanation:';

  for (const q of questions) {
    paragraphs.push(new Paragraph({
      children: [
        new TextRun({ text: `${num++}. `, bold: true, color: BRAND_COLOR, size: 21 }),
        new TextRun({ text: q.questionText, color: QUESTION_COLOR, size: 21 })
      ],
      spacing: { before: 240, after: 60 }
    }));

    if (q.statements && q.statements.length > 0) {
      for (const s of q.statements) {
        paragraphs.push(new Paragraph({
          children: [new TextRun({ text: `    ${s}`, color: QUESTION_COLOR, size: 19 })],
          spacing: { before: 30, after: 30 },
          indent: { left: 400 }
        }));
      }
    }

    if (q.options && q.options.length > 0) {
      for (const o of q.options) {
        paragraphs.push(new Paragraph({
          children: [new TextRun({ text: `    ${o}`, color: '374151', size: 19 })],
          spacing: { before: 30, after: 30 },
          indent: { left: 400 }
        }));
      }
    }

    if (q.answer) {
      paragraphs.push(new Paragraph({
        children: [
          new TextRun({ text: ansLabel, bold: true, color: ANSWER_COLOR, size: 20 }),
          new TextRun({ text: q.answer, bold: true, color: ANSWER_COLOR, size: 20 })
        ],
        spacing: { before: 80, after: 50 }
      }));
    }

    if (q.explanation && q.explanation.trim()) {
      paragraphs.push(new Paragraph({
        children: [new TextRun({ text: expLabel, bold: true, color: '6b7280', size: 18 })],
        spacing: { before: 50, after: 30 }
      }));
      const lines = q.explanation.split('\n').filter(l => l.trim());
      for (const l of lines) {
        paragraphs.push(new Paragraph({
          children: [new TextRun({ text: l, color: '4b5563', size: 18, italics: true })],
          spacing: { before: 20, after: 20 },
          indent: { left: 300 }
        }));
      }
    }

    paragraphs.push(new Paragraph({
      children: [],
      border: { bottom: { style: BorderStyle.SINGLE, size: 2, color: 'e2e8f0' } },
      spacing: { before: 80, after: 80 }
    }));
  }

  return paragraphs;
}

// ─── HIGH-LEVEL GENERATION METHODS ────────────────────────────────────────────

/**
 * Automatically detect whether content is Hindi or English based on Devanagari character frequency
 */
function detectContentLanguage(questions = [], rawText = '') {
  let combined = rawText;
  if (!combined && Array.isArray(questions)) {
    combined = questions.slice(0, 5).map(q => `${q.questionText || ''} ${q.explanation || ''}`).join(' ');
  }
  const hindiMatches = combined.match(/[\u0900-\u097F]/g);
  const hindiCount = hindiMatches ? hindiMatches.length : 0;
  return hindiCount > 40 ? 'hi' : 'en';
}

/**
 * Generate Daily Quiz DOCX matching the EXACT language of the source document
 */

async function buildDocxFile({ title, subtitle, questions, isTopicWise = false, outputPath }) {
  const topicMap = {};
  questions.forEach(q => {
    const sec = q.section || 'NATIONAL AFFAIRS';
    if (!topicMap[sec]) topicMap[sec] = [];
    topicMap[sec].push(q);
  });

  const bodyChildren = [];
  bodyChildren.push(makeHeading(title, 1));
  if (subtitle) {
    bodyChildren.push(new Paragraph({
      children: [new TextRun({ text: subtitle, bold: true, color: '64748b', size: 20 })],
      alignment: AlignmentType.CENTER,
      spacing: { after: 240 }
    }));
  }

  if (isTopicWise) {
    const totalCount = questions.length;
    bodyChildren.push(makeHeading(`Table of Contents (Total: ${totalCount} Questions)`, 2));
    for (const [topic, qs] of Object.entries(topicMap)) {
      bodyChildren.push(new Paragraph({
        children: [
          new TextRun({ text: `${topic}`, bold: true, color: BRAND_COLOR, size: 20 }),
          new TextRun({ text: `  —  ${qs.length} questions`, color: '64748b', size: 20 })
        ],
        spacing: { before: 50, after: 50 }
      }));
    }
    bodyChildren.push(new Paragraph({ children: [new PageBreak()] }));
  }

  let globalNum = 1;
  for (const [topic, qs] of Object.entries(topicMap)) {
    bodyChildren.push(makeSectionHeader(topic));
    const paras = questionsToDocxParagraphs(qs, isTopicWise ? 1 : globalNum);
    globalNum += qs.length;
    bodyChildren.push(...paras);
    if (isTopicWise) {
      bodyChildren.push(new Paragraph({ children: [new PageBreak()] }));
    }
  }

  const doc = new Document({
    sections: [{
      properties: { page: { margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } } },
      children: bodyChildren
    }]
  });

  const buffer = await Packer.toBuffer(doc);
  return safeWriteFileSync(outputPath, buffer);
}

/**
 * Date folder helpers for date-wise organization
 */
function getDateFolder(dateString) {
  if (dateString) {
    const d = new Date(dateString);
    if (!isNaN(d.getTime())) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }
    const m = dateString.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/) || dateString.match(/([A-Za-z]+)\s+(\d{1,2})[,\s]+(\d{4})/);
    if (m) {
      const months = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
      const monthName = (m[2].match(/^[A-Za-z]+$/) ? m[2] : m[1]).slice(0, 3).toLowerCase();
      const day = (m[1].match(/^\d+$/) ? m[1] : m[2]).padStart(2, '0');
      const year = m[3];
      const month = months[monthName] || '01';
      return `${year}-${month}-${day}`;
    }
  }
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getMonthFolder(monthLabel) {
  if (monthLabel) {
    const trimmed = String(monthLabel).trim();
    if (/^\d{4}-\d{2}$/.test(trimmed)) return trimmed;
    const m = trimmed.match(/([A-Za-z]+)\s+(\d{4})/) || trimmed.match(/(\d{4})[-_\s]+([A-Za-z]+)/);
    if (m) {
      const months = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
      const monthName = (m[1].match(/^[A-Za-z]+$/) ? m[1] : m[2]).slice(0, 3).toLowerCase();
      const year = m[1].match(/^\d{4}$/) ? m[1] : m[2];
      const mm = months[monthName] || '01';
      return `${year}-${mm}`;
    }
  }
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

function parseDateFromFilename(filename) {
  if (!filename) return null;
  const months = {
    jan: { num: '01', name: 'January' },
    feb: { num: '02', name: 'February' },
    mar: { num: '03', name: 'March' },
    apr: { num: '04', name: 'April' },
    may: { num: '05', name: 'May' },
    jun: { num: '06', name: 'June' },
    jul: { num: '07', name: 'July' },
    aug: { num: '08', name: 'August' },
    sep: { num: '09', name: 'September' },
    oct: { num: '10', name: 'October' },
    nov: { num: '11', name: 'November' },
    dec: { num: '12', name: 'December' }
  };

  const rawName = String(filename).replace(/\.docx$/i, '');
  
  // Year match (e.g. 2026, 2027); default to current year or 2026
  const yearMatch = rawName.match(/20\d{2}/);
  const currentYear = new Date().getFullYear();
  const year = yearMatch ? yearMatch[0] : (currentYear >= 2024 ? String(currentYear) : '2026');

  // Strip year from name temporarily for day matching so year doesn't get captured as day
  const nameWithoutYear = rawName.replace(/20\d{2}/g, ' ');

  // Month match
  const monthMatch = nameWithoutYear.match(/(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)/i);
  if (!monthMatch) return null;

  const mKey = monthMatch[1].slice(0, 3).toLowerCase();
  const mInfo = months[mKey];
  if (!mInfo) return null;

  // Day match: e.g. 20th Oct, Oct -01, Oct 02&03, Nov 7,8&9, 28th Oct, 24 November, Quiz_Nov_15
  let dayPart = '';
  const beforeRegex = new RegExp('(\\d{1,2}(?:st|nd|rd|th)?(?:[\\s,&-]+(?:and\\s*)?\\d{1,2}(?:st|nd|rd|th)?)*)\\s*[-_\\s]*' + monthMatch[1], 'i');
  const beforeMatchExact = nameWithoutYear.match(beforeRegex);

  const afterRegex = new RegExp(monthMatch[1] + '[-_\\s]*(\\d{1,2}(?:st|nd|rd|th)?(?:[\\s,&-]+(?:and\\s*)?\\d{1,2}(?:st|nd|rd|th)?)*)', 'i');
  const afterMatch = nameWithoutYear.match(afterRegex);

  if (beforeMatchExact && beforeMatchExact[1].trim()) {
    dayPart = beforeMatchExact[1].trim();
  } else if (afterMatch && afterMatch[1].trim()) {
    dayPart = afterMatch[1].trim();
  }

  // Clean up dayPart
  if (dayPart) {
    dayPart = dayPart.replace(/^[-_,\s]+|[-_,\s]+$/g, '');
  }

  // numeric day for sorting (first number found)
  const firstNum = dayPart ? (dayPart.match(/\d+/) ? parseInt(dayPart.match(/\d+/)[0], 10) : 0) : 0;

  const monthFolder = `${year}-${mInfo.num}`;
  const monthLabel = `${mInfo.name} ${year}`;
  const displayDate = dayPart ? `${mInfo.name} ${dayPart}, ${year}` : monthLabel;
  const shortDate = dayPart ? `${mInfo.name.slice(0, 3)} ${dayPart}` : mInfo.name.slice(0, 3);

  return {
    year,
    monthNum: mInfo.num,
    monthName: mInfo.name,
    monthFolder,
    monthLabel,
    dayPart,
    dayNumber: firstNum,
    displayDate,
    shortDate
  };
}

/**
 * Automatically organizes loose .docx files in Uploaded Documents/Monthly into separate date/month subfolders (e.g. 2026-10, 2026-11)
 */
function organizeMonthlyFiles(rootDir = path.join(__dirname, '..')) {
  const uploadedMonthlyDir = path.join(rootDir, 'Uploaded Documents', 'Monthly');
  if (!fs.existsSync(uploadedMonthlyDir)) return;
  const entries = fs.readdirSync(uploadedMonthlyDir, { withFileTypes: true });
  for (const ent of entries) {
    if (ent.isFile() && ent.name.endsWith('.docx') && !ent.name.startsWith('~$')) {
      const parsed = parseDateFromFilename(ent.name);
      const targetSub = parsed ? parsed.monthFolder : getMonthFolder(new Date());
      const targetDir = path.join(uploadedMonthlyDir, targetSub);
      if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
      const oldPath = path.join(uploadedMonthlyDir, ent.name);
      const newPath = path.join(targetDir, ent.name);
      try {
        fs.renameSync(oldPath, newPath);
      } catch (err) {
        console.warn(`Could not move ${ent.name} to ${targetDir}:`, err.message);
      }
    }
  }
}

/**
 * List files helper enriched with date parsing and file stats
 */
function listSourceFiles(folderPath) {
  if (!fs.existsSync(folderPath)) return [];
  return fs.readdirSync(folderPath)
    .filter(f => f.endsWith('.docx') && !f.startsWith('~$'))
    .map(f => {
      const fullPath = path.join(folderPath, f);
      let stat = null;
      try { stat = fs.statSync(fullPath); } catch {}
      const parsedDate = parseDateFromFilename(f);
      return {
        name: f,
        path: fullPath,
        folder: path.basename(folderPath),
        size: stat ? stat.size : 0,
        mtime: stat ? stat.mtimeMs : 0,
        mtimeDate: stat ? stat.mtime : null,
        date: parsedDate ? parsedDate.displayDate : null,
        displayDate: parsedDate ? parsedDate.displayDate : f.replace(/\.docx$/i, ''),
        shortDate: parsedDate ? parsedDate.shortDate : null,
        dayPart: parsedDate ? parsedDate.dayPart : '',
        dayNumber: parsedDate ? parsedDate.dayNumber : 0,
        monthFolder: parsedDate ? parsedDate.monthFolder : '',
        monthLabel: parsedDate ? parsedDate.monthLabel : ''
      };
    })
    .sort((a, b) => {
      if (a.dayNumber && b.dayNumber && a.dayNumber !== b.dayNumber) {
        return a.dayNumber - b.dayNumber;
      }
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    });
}

function listGeneratedFiles() {
  const result = { daily: [], monthly: [], parsed: [] };
  const dailyDir = path.join(OUTPUT_DIR, 'Daily');
  const monthlyDir = path.join(OUTPUT_DIR, 'Monthly');
  const parsedDir = path.join(OUTPUT_DIR, 'Parsed');

  const getFiles = (dir) => {
    if (!fs.existsSync(dir)) return [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const allFiles = [];

    for (const entry of entries) {
      if (entry.isFile() && entry.name.endsWith('.docx') && !entry.name.startsWith('~$')) {
        const fp = path.join(dir, entry.name);
        const pdfFp = fp.replace(/\.docx$/i, '.pdf');
        const hasPdf = fs.existsSync(pdfFp) && fs.statSync(pdfFp).size > 0;
        const stat = fs.statSync(fp);
        allFiles.push({
          name: entry.name,
          dateFolder: '',
          displayName: entry.name,
          path: fp,
          ext: 'docx',
          size: stat.size,
          mtimeMs: stat.mtimeMs,
          hasPdf,
          pdfPath: hasPdf ? pdfFp : null,
          pdfSize: hasPdf ? fs.statSync(pdfFp).size : null
        });
      } else if (entry.isDirectory()) {
        const subDir = path.join(dir, entry.name);
        const subFiles = fs.readdirSync(subDir)
          .filter(f => f.endsWith('.docx') && !f.startsWith('~$'))
          .map(f => {
            const fp = path.join(subDir, f);
            const pdfFp = fp.replace(/\.docx$/i, '.pdf');
            const hasPdf = fs.existsSync(pdfFp) && fs.statSync(pdfFp).size > 0;
            const stat = fs.statSync(fp);
            return {
              name: f,
              dateFolder: entry.name,
              displayName: `${entry.name} / ${f}`,
              path: fp,
              ext: 'docx',
              size: stat.size,
              mtimeMs: stat.mtimeMs,
              hasPdf,
              pdfPath: hasPdf ? pdfFp : null,
              pdfSize: hasPdf ? fs.statSync(pdfFp).size : null
            };
          });
        allFiles.push(...subFiles);
      }
    }

    return allFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
  };

  result.daily = getFiles(dailyDir);
  result.monthly = getFiles(monthlyDir);
  result.parsed = getFiles(parsedDir);

  return result;
}

module.exports = {
  parseDailySource,
  standardizeQuestions,
  standardizeDailyQuestions,
  standardizeMonthlyQuestions,
  detectContentLanguage,
  normalizeSection,
  normalizeDailySection,
  normalizeMonthlySection,
  DAILY_SECTION_ORDER,
  MONTHLY_SECTION_ORDER,
  CANONICAL_SECTION_ORDER,
  isSectionHeader,
  getSectionOrderIndex,
  buildDocxFile,
  listSourceFiles,
  listGeneratedFiles,
  getDateFolder,
  getMonthFolder,
  parseDateFromFilename,
  organizeMonthlyFiles,
  OUTPUT_DIR
};

module.exports.extractElementsFromDocx = extractElementsFromDocx;