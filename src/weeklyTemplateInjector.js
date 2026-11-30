/**
 * Weekly Template Injector Module
 * Uses the official CareersCloud Weekly Sample DOCX (with Weekly cover, headers, footers,
 * Important Notice, and Aspirant Queries back cover) and injects either:
 *   1) Consolidated Weekly Content (HandWritten Notes + Detailed Content) from Toppers CA files, OR
 *   2) Consolidated Topic-Wise Weekly Quiz MCQs.
 */

const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const {
  buildAnswerXml,
  buildExplanationXml,
  buildOptionXml,
  buildQuestionXml,
  buildSectionHeaderXml,
  buildStatementXml,
  escapeXml,
  safeWriteFileSync
} = require('./docxXmlHelpers');
const {
  normalizeSection,
  getSectionOrderIndex
} = require('./monthlyTemplateInjector');

const ROOT_DIR = path.join(__dirname, '..');
const WEEKLY_SAMPLE_PATH = path.join(ROOT_DIR, 'Weekly PDF Sample', 'November 2026 3rd weekly content - English.docx');
const TEMPLATES_WEEKLY_PATH = path.join(ROOT_DIR, 'Templates', 'Weekly', 'November 2026 3rd weekly content - English.docx');
const DEFAULT_WEEKLY_TEMPLATE_PATH = fs.existsSync(TEMPLATES_WEEKLY_PATH)
  ? TEMPLATES_WEEKLY_PATH
  : WEEKLY_SAMPLE_PATH;

const KNOWN_CONTENT_TOPICS = new Set([
  'NATIONAL AFFAIRS',
  'INTERNATIONAL AFFAIRS',
  'GOVT SCHEMES',
  'VISITS',
  'BANKING AND FINANCE',
  'BANKING & FINANCE',
  'BANKING & FINANCIAL',
  'ECONOMY AND BUSINESS',
  'ECONOMY & BUSINESS',
  "MOU'S AND AGREEMENTS",
  'MOUS AND AGREEMENTS',
  'APPOINTMENTS AND RESIGNATIONS',
  'APPOINTMENTS & RESIGNATIONS',
  'AWARDS AND RECOGNITIONS',
  'AWARDS & RECOGNITIONS',
  'AWARDS & RECOGNITION',
  'SUMMITS, CONFERENCES',
  'COMMITTEE AND MEETING',
  'INDEX',
  'ACQUISITION AND MERGERS',
  'DEFENCE',
  'SCIENCE AND TECHNOLOGY',
  'SCIENCE & TECHNOLOGY',
  'SPORTS',
  'BOOKS AND AUTHORS',
  'OBITUARY',
  'IMPORTANT DAYS',
  'ENVIRONMENT',
  'APP & WEB PORTAL',
  'STATE NEWS',
  'CURRENT STATIC BANKING',
  'CA STATIC GK'
]);

class HyperlinkRegistry {
  constructor(initialMaxId = 500) {
    this.currentId = initialMaxId;
    this.links = [];
  }

  initFromRels(relsXml) {
    if (!relsXml) return;
    const ids = [...relsXml.matchAll(/Id="rId(\d+)"/g)].map(m => parseInt(m[1], 10));
    if (ids.length > 0) {
      this.currentId = Math.max(this.currentId, ...ids);
    }
  }

  nextId() {
    this.currentId++;
    return `rId${this.currentId}`;
  }

  add(url) {
    if (!url) return '';
    const cleanUrl = url.trim();
    const existing = this.links.find(l => l.url === cleanUrl);
    if (existing) return existing.rId;

    const rId = this.nextId();
    this.links.push({ rId, url: cleanUrl });
    return rId;
  }
}

function decodeXmlEntities(str) {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function getParagraphText(pXml) {
  const textMatches = pXml.match(/<w:t(?:\s+[^>]*)?>([^<]*)<\/w:t>/g) || [];
  return decodeXmlEntities(textMatches.map(t => t.replace(/<[^>]+>/g, '')).join('')).trim();
}

/**
 * Extract top-level <w:p> and <w:tbl> blocks from <w:body> XML.
 */
function extractTopLevelBlocks(docXml) {
  const bodyStart = docXml.indexOf('<w:body>');
  const bodyEnd = docXml.lastIndexOf('</w:body>');
  if (bodyStart === -1 || bodyEnd === -1) return [];
  const body = docXml.slice(bodyStart + 8, bodyEnd);

  const blocks = [];
  let i = 0;
  while (i < body.length) {
    const nextP = body.indexOf('<w:p', i);
    const nextTbl = body.indexOf('<w:tbl', i);
    if (nextP === -1 && nextTbl === -1) break;

    let isTable = false;
    let start = -1;
    if (nextTbl !== -1 && (nextP === -1 || nextTbl < nextP)) {
      // Ensure it's <w:tbl> or <w:tbl ...>, not <w:tblPr> etc.
      const ch = body[nextTbl + 6];
      if (ch === '>' || ch === ' ') {
        isTable = true;
        start = nextTbl;
      } else {
        i = nextTbl + 6;
        continue;
      }
    } else {
      const ch = body[nextP + 4];
      if (ch === '>' || ch === ' ') {
        start = nextP;
      } else {
        i = nextP + 4;
        continue;
      }
    }

    const openTag = isTable ? '<w:tbl' : '<w:p';
    const closeTag = isTable ? '</w:tbl>' : '</w:p>';

    // Find matching closing tag accounting for nesting (especially tables/textboxes)
    let depth = 0;
    let pos = start;
    let end = -1;
    while (pos < body.length) {
      const o = body.indexOf(openTag, pos);
      const c = body.indexOf(closeTag, pos);
      if (c === -1) break;

      if (o !== -1 && o < c) {
        const nextCh = body[o + openTag.length];
        if (nextCh === '>' || nextCh === ' ') {
          const gtIdx = body.indexOf('>', o + openTag.length);
          if (gtIdx !== -1 && body[gtIdx - 1] === '/') {
            // Self-closing tag (e.g. <w:p w:rsidR="..."/>)
            if (depth === 0) {
              end = gtIdx + 1;
              break;
            }
          } else {
            depth++;
          }
        }
        pos = o + openTag.length;
      } else {
        depth--;
        pos = c + closeTag.length;
        if (depth === 0) {
          end = pos;
          break;
        }
      }
    }

    if (end === -1) break;
    const xml = body.slice(start, end);
    const text = isTable ? '' : getParagraphText(xml);
    blocks.push({ isTable, xml, text });
    i = end;
  }

  return blocks;
}

function isTopicTitle(text) {
  if (!text) return null;
  const clean = text.replace(/\s+/g, ' ').trim().toUpperCase();
  if (KNOWN_CONTENT_TOPICS.has(clean)) {
    return clean === 'STATE NEWS' ? 'STATE NEWS' : normalizeSection(clean);
  }
  return null;
}

function parseRelsMap(relsXml) {
  const map = {};
  if (!relsXml) return map;
  const relRegex = /<Relationship\s+([^>]+?)\/>/g;
  let m;
  while ((m = relRegex.exec(relsXml)) !== null) {
    const attrs = m[1];
    const idM = attrs.match(/Id="([^"]+)"/);
    const typeM = attrs.match(/Type="([^"]+)"/);
    const targetM = attrs.match(/Target="([^"]+)"/);
    const modeM = attrs.match(/TargetMode="([^"]+)"/);
    if (idM && typeM && targetM) {
      map[idM[1]] = {
        id: idM[1],
        type: typeM[1],
        target: targetM[1],
        targetMode: modeM ? modeM[1] : null
      };
    }
  }
  return map;
}

/**
 * Remap all rId references in a block's XML so media and hyperlinks from multiple
 * source DOCX files never collide when merged into the Weekly template.
 */
function remapBlockRelationships(blockXml, fileIdx, srcZip, srcRelsMap, idMapper, hyperlinkRegistry, extraRels, extraMedia) {
  const rIdAttrRegex = /\b(r:(?:embed|id|link))="(rId\d+)"/g;
  return blockXml.replace(rIdAttrRegex, (full, attrName, oldId) => {
    const rel = srcRelsMap[oldId];
    if (!rel) return full;

    if (!idMapper[oldId]) {
      const newId = hyperlinkRegistry.nextId();
      idMapper[oldId] = newId;

      if (rel.targetMode === 'External') {
        extraRels.push(
          `<Relationship Id="${newId}" Type="${escapeXml(rel.type)}" Target="${escapeXml(rel.target)}" TargetMode="External"/>`
        );
      } else if (rel.target && rel.target.startsWith('media/')) {
        const srcEntryName = `word/${rel.target}`;
        const entry = srcZip.getEntry(srcEntryName);
        if (entry) {
          const ext = path.extname(rel.target) || '.png';
          const newMediaRelPath = `media/wsrc_${fileIdx}_${oldId}${ext}`;
          extraMedia.push({
            entryName: `word/${newMediaRelPath}`,
            data: entry.getData(),
            ext: ext.replace(/^\./, '').toLowerCase()
          });
          extraRels.push(
            `<Relationship Id="${newId}" Type="${escapeXml(rel.type)}" Target="${newMediaRelPath}"/>`
          );
        }
      }
    }
    return `${attrName}="${idMapper[oldId]}"`;
  });
}

/**
 * Check if a .docx file is a Daily/Weekly Content file (HandWritten Notes + Detailed Content)
 * rather than an MCQ Quiz file.
 */
function isWeeklyContentDocx(filePath) {
  try {
    const zip = new AdmZip(filePath);
    const xml = zip.readAsText('word/document.xml');
    return /HandWritten Notes/i.test(xml) && (/Detailed Content/i.test(xml) || /Weekly Content/i.test(xml));
  } catch {
    return false;
  }
}

/**
 * Extract HandWritten Notes & Detailed Content blocks grouped by topic from a list of Daily/Weekly Content DOCX files.
 */
function extractWeeklyContentFromFiles(filePaths, hyperlinkRegistry, { includeDetailedContent = false } = {}) {
  const hwByTopic = {};
  const dcByTopic = {};
  const extraRels = [];
  const extraMedia = [];

  filePaths.forEach((filePath, fileIdx) => {
    const zip = new AdmZip(filePath);
    const docXml = zip.readAsText('word/document.xml');
    const relsEntry = zip.getEntry('word/_rels/document.xml.rels');
    const srcRelsMap = parseRelsMap(relsEntry ? relsEntry.getData().toString('utf8') : '');
    const idMapper = {};

    const blocks = extractTopLevelBlocks(docXml);

    // Locate body section indices (skipping Table of Contents mentions)
    let hwIdx = -1;
    let dcIdx = -1;
    let aqIdx = blocks.length;

    for (let i = 0; i < blocks.length; i++) {
      const t = blocks[i].text;
      if (!t) continue;
      if (hwIdx === -1 && /^HandWritten Notes$/i.test(t) && i > 10) {
        hwIdx = i;
      } else if (dcIdx === -1 && (/^Detailed Content$/i.test(t) || /^Weekly Content/i.test(t)) && i > 15) {
        dcIdx = i;
      } else if (/^Aspirant Queries$/i.test(t) && i > 20) {
        aqIdx = i;
        break;
      }
    }

    // Fallback if HandWritten Notes / Detailed Content appear earlier
    if (hwIdx === -1) {
      hwIdx = blocks.findIndex((b, idx) => idx > 5 && /^HandWritten Notes$/i.test(b.text));
    }
    if (dcIdx === -1) {
      dcIdx = blocks.findIndex((b, idx) => idx > hwIdx && (/^Detailed Content$/i.test(b.text) || /^Weekly Content/i.test(b.text)));
    }

    const processSlice = (startIdx, endIdx, targetMap) => {
      if (startIdx < 0 || endIdx <= startIdx) return;
      let currentTopic = null;
      for (let i = startIdx + 1; i < endIdx; i++) {
        const blk = blocks[i];
        const t = blk.text;
        if (/Please Let us Know your Feedback/i.test(t)) continue;

        const topic = isTopicTitle(t || (blk.isTable && !blk.xml.includes('<w:drawing>') ? getParagraphText(blk.xml) : ''));
        if (topic) {
          currentTopic = topic;
          if (!targetMap[currentTopic]) targetMap[currentTopic] = [];
          continue;
        }

        // Skip headline summary block before the first topic header in Detailed Content
        if (!currentTopic) continue;

        const remappedXml = remapBlockRelationships(
          blk.xml,
          fileIdx,
          zip,
          srcRelsMap,
          idMapper,
          hyperlinkRegistry,
          extraRels,
          extraMedia
        );
        targetMap[currentTopic].push(remappedXml);
      }
    };

    if (hwIdx !== -1 && dcIdx !== -1) {
      processSlice(hwIdx, dcIdx, hwByTopic);
      if (includeDetailedContent) {
        processSlice(dcIdx, aqIdx, dcByTopic);
      }
    } else if (dcIdx !== -1 && includeDetailedContent) {
      processSlice(dcIdx, aqIdx, dcByTopic);
    }
  });

  return { hwByTopic, dcByTopic, extraRels, extraMedia };
}

function preserveBodyHeaderFooterRefs(originalXml, finalXml) {
  const finalSectIdx = finalXml.lastIndexOf('<w:sectPr');
  if (finalSectIdx === -1) return finalXml;
  const finalSectSlice = finalXml.slice(finalSectIdx);
  if (/<w:headerReference\b/.test(finalSectSlice) && /<w:footerReference\b/.test(finalSectSlice)) {
    return finalXml;
  }

  const sectMatches = [...originalXml.matchAll(/<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>/g)];
  let headerRef = '';
  let footerRef = '';
  for (const m of sectMatches) {
    const h = m[0].match(/<w:headerReference\b[^>]*\/>/);
    const f = m[0].match(/<w:footerReference\b[^>]*\/>/);
    if (h && f) {
      headerRef = h[0];
      footerRef = f[0];
      break;
    }
  }
  if (!headerRef && !footerRef) return finalXml;

  const insertStr = `${headerRef}${footerRef}`;
  return finalXml.replace(/(<w:sectPr\b[^>]*>)(?![\s\S]*<w:sectPr\b)/, `$1${insertStr}`);
}

function sortTopicKeys(keys) {
  return [...keys].sort((a, b) => {
    if (a === 'STATE NEWS' && b !== 'STATE NEWS') return 1;
    if (b === 'STATE NEWS' && a !== 'STATE NEWS') return -1;
    return getSectionOrderIndex(a) - getSectionOrderIndex(b);
  });
}

function buildWeeklyHandwrittenTopicHeaderXml(title, isFirst = false) {
  const before = isFirst ? 0 : 240;
  return `<w:p><w:pPr><w:keepNext/><w:spacing w:before="${before}" w:after="100" w:line="240" w:lineRule="auto"/><w:jc w:val="left"/><w:rPr><w:rFonts w:ascii="Segoe Print" w:eastAsia="Times New Roman" w:hAnsi="Segoe Print" w:cs="Times New Roman"/><w:b/><w:bCs/><w:color w:val="FF0000"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Segoe Print" w:eastAsia="Times New Roman" w:hAnsi="Segoe Print" w:cs="Times New Roman"/><w:b/><w:bCs/><w:color w:val="FF0000"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr><w:t>${escapeXml(title)}</w:t></w:r></w:p>`;
}

function buildHandwrittenItemNumberXml(numLabel, spaceBefore = 160) {
  return `<w:p><w:pPr><w:keepNext/><w:spacing w:before="${spaceBefore}" w:after="40" w:line="240" w:lineRule="auto"/><w:jc w:val="left"/><w:rPr><w:rFonts w:ascii="Segoe Print" w:eastAsia="Times New Roman" w:hAnsi="Segoe Print" w:cs="Calibri"/><w:b/><w:bCs/><w:color w:val="ED7D31"/><w:lang w:val="en-US" w:eastAsia="en-IN"/></w:rPr></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Segoe Print" w:eastAsia="Times New Roman" w:hAnsi="Segoe Print" w:cs="Calibri"/><w:b/><w:bCs/><w:color w:val="ED7D31"/><w:lang w:val="en-US" w:eastAsia="en-IN"/></w:rPr><w:t>${escapeXml(numLabel)}</w:t></w:r></w:p>`;
}

function cleanAndRenumberHandwrittenBlocks(blockXmls) {
  let itemNum = 1;
  const cleaned = [];

  for (let xml of blockXmls) {
    if (xml.startsWith('<w:p')) {
      const hasMedia = xml.includes('<w:drawing>') || xml.includes('<w:pict>') || xml.includes('<w:object>');
      const text = getParagraphText(xml);

      // Skip empty spacer paragraphs and standalone page breaks
      if (!hasMedia && !text) continue;

      // Remove inherited lastRenderedPageBreak / hard page breaks that cause blank gaps
      xml = xml.replace(/<w:lastRenderedPageBreak\/>/g, '');
      xml = xml.replace(/<w:br\s+w:type="page"\s*\/>/g, '');

      if (hasMedia && /^\d+\)$/.test(text)) {
        // Image and item number (e.g. "2)") were in the same paragraph:
        // emit the renumbered item number BEFORE the image paragraph.
        const nextNum = `${itemNum++})`;
        const spaceBefore = itemNum === 2 ? 40 : 160;
        cleaned.push(buildHandwrittenItemNumberXml(nextNum, spaceBefore));

        // Remove the number text from the image paragraph so it doesn't appear below the image
        const imgOnlyXml = xml.replace(/<w:t(?:\s+[^>]*)?>\s*\d+\)\s*<\/w:t>/g, '');
        cleaned.push(imgOnlyXml);
        continue;
      }

      if (/^\d+\)$/.test(text)) {
        const nextNum = `${itemNum++})`;
        const spaceBefore = itemNum === 2 ? 40 : 160;
        cleaned.push(buildHandwrittenItemNumberXml(nextNum, spaceBefore));
        continue;
      }
    }
    cleaned.push(xml);
  }

  return cleaned;
}

function countHandwrittenItems(cleanedBlocks) {
  let count = 0;
  for (const xml of cleanedBlocks) {
    if (!xml.startsWith('<w:p')) continue;
    const text = getParagraphText(xml);
    if (/^\d+\)$/.test(text)) count++;
  }
  return count;
}

function countTopicContentItems(blockXmls) {
  let examHintsCount = 0;
  let numberedCount = 0;
  for (const xml of blockXmls) {
    if (!xml.startsWith('<w:p')) continue;
    const text = getParagraphText(xml);
    if (/^Exam Hints\s*:?/i.test(text) || /^परीक्षा\s*(?:संकेत|तथ्य)\s*:?/i.test(text)) {
      examHintsCount++;
    } else if (/^\d+[\).]/.test(text)) {
      numberedCount++;
    }
  }
  if (examHintsCount > 0) return examHintsCount;
  if (numberedCount > 0) return numberedCount;
  return blockXmls.length > 0 ? 1 : 0;
}

/**
 * Preview per-topic item counts for HandWritten Notes and Topic Content before generation.
 */
function previewWeeklyBreakdown({ filePaths = [], topicContentFilePaths = [] }) {
  const dummyRegistry = new HyperlinkRegistry(1000);

  const hwExtracted = filePaths.length > 0
    ? extractWeeklyContentFromFiles(filePaths, dummyRegistry, { includeDetailedContent: false })
    : { hwByTopic: {} };
  const hwTopics = sortTopicKeys(Object.keys(hwExtracted.hwByTopic).filter(k => hwExtracted.hwByTopic[k].length > 0));
  const hwBreakdown = hwTopics.map(topic => ({
    topic,
    count: countHandwrittenItems(cleanAndRenumberHandwrittenBlocks(hwExtracted.hwByTopic[topic]))
  }));

  const topicExtracted = topicContentFilePaths.length > 0
    ? extractTopicContentFromFiles(topicContentFilePaths, dummyRegistry, 1000)
    : { dcByTopic: {} };
  const dcTopics = sortTopicKeys(Object.keys(topicExtracted.dcByTopic).filter(k => topicExtracted.dcByTopic[k].length > 0));
  const dcBreakdown = dcTopics.map(topic => ({
    topic,
    count: countTopicContentItems(cleanTopicContentBlocks(topicExtracted.dcByTopic[topic]))
  }));

  return {
    handwritten: {
      total: hwBreakdown.reduce((sum, t) => sum + t.count, 0),
      topics: hwBreakdown
    },
    topicContent: {
      total: dcBreakdown.reduce((sum, t) => sum + t.count, 0),
      topics: dcBreakdown
    }
  };
}

function cleanTopicContentBlocks(blockXmls) {
  const cleaned = [];
  for (let xml of blockXmls) {
    if (xml.startsWith('<w:p')) {
      const hasMedia = xml.includes('<w:drawing>') || xml.includes('<w:pict>') || xml.includes('<w:object>');
      const text = getParagraphText(xml);
      if (!hasMedia && !text) continue;
      xml = xml.replace(/<w:lastRenderedPageBreak\/>/g, '');
      xml = xml.replace(/<w:br\s+w:type="page"\s*\/>/g, '');
    }
    cleaned.push(xml);
  }
  return cleaned;
}

/**
 * Extract standalone Topic Content blocks (from shortened/edited Weekly Content .docx files
 * or Detailed Content sections) grouped by canonical topic.
 */
function extractTopicContentFromFiles(filePaths, hyperlinkRegistry, fileIdxOffset = 1000) {
  const dcByTopic = {};
  const extraRels = [];
  const extraMedia = [];

  filePaths.forEach((filePath, idx) => {
    const fileIdx = fileIdxOffset + idx;
    const zip = new AdmZip(filePath);
    const docXml = zip.readAsText('word/document.xml');
    const relsEntry = zip.getEntry('word/_rels/document.xml.rels');
    const srcRelsMap = parseRelsMap(relsEntry ? relsEntry.getData().toString('utf8') : '');
    const idMapper = {};

    const blocks = extractTopLevelBlocks(docXml);

    let dcIdx = blocks.findIndex((b, i) => i > 10 && (/^Detailed Content$/i.test(b.text) || /^Weekly Content/i.test(b.text)));
    if (dcIdx === -1) {
      dcIdx = blocks.findIndex(b => /^Detailed Content$/i.test(b.text) || /^Weekly Content/i.test(b.text));
    }

    let aqIdx = blocks.findIndex((b, i) => i > Math.max(dcIdx, 0) && /^Aspirant Queries$/i.test(b.text));
    if (aqIdx === -1) aqIdx = blocks.length;

    // If the uploaded Topic Content doc doesn't have a Detailed Content / Weekly Content wrapper,
    // start from the beginning of the document (first topic header will start collection).
    const startIdx = dcIdx !== -1 ? dcIdx + 1 : 0;

    let currentTopic = null;
    for (let i = startIdx; i < aqIdx; i++) {
      const blk = blocks[i];
      const t = blk.text;
      if (/Please Let us Know your Feedback/i.test(t)) continue;

      const topic = isTopicTitle(t || (blk.isTable && !blk.xml.includes('<w:drawing>') ? getParagraphText(blk.xml) : ''));
      if (topic) {
        currentTopic = topic;
        if (!dcByTopic[currentTopic]) dcByTopic[currentTopic] = [];
        continue;
      }

      if (!currentTopic) continue;

      const remappedXml = remapBlockRelationships(
        blk.xml,
        fileIdx,
        zip,
        srcRelsMap,
        idMapper,
        hyperlinkRegistry,
        extraRels,
        extraMedia
      );
      dcByTopic[currentTopic].push(remappedXml);
    }
  });

  return { dcByTopic, extraRels, extraMedia };
}

/**
 * Inject consolidated Weekly Content (HandWritten Notes + optional Topic Content) into the Weekly Sample template.
 */
function injectWeeklyContentIntoTemplate({
  templatePath = DEFAULT_WEEKLY_TEMPLATE_PATH,
  filePaths = [],
  topicContentFilePaths = [],
  weekLabel,
  outputPath,
  isHindi = false,
  includeDetailedContent = false
}) {
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Weekly template DOCX not found at: ${templatePath}`);
  }

  const zip = new AdmZip(templatePath);
  let xml = zip.readAsText('word/document.xml');

  const relsEntry = zip.getEntry('word/_rels/document.xml.rels');
  let relsXml = relsEntry ? relsEntry.getData().toString('utf8') : '';
  const hyperlinkRegistry = new HyperlinkRegistry(1000);
  hyperlinkRegistry.initFromRels(relsXml);

  const hwExtracted = filePaths.length > 0
    ? extractWeeklyContentFromFiles(filePaths, hyperlinkRegistry, { includeDetailedContent })
    : { hwByTopic: {}, dcByTopic: {}, extraRels: [], extraMedia: [] };

  const topicExtracted = topicContentFilePaths.length > 0
    ? extractTopicContentFromFiles(topicContentFilePaths, hyperlinkRegistry, 1000)
    : { dcByTopic: {}, extraRels: [], extraMedia: [] };

  const hwByTopic = hwExtracted.hwByTopic;
  const mergedDcByTopic = topicContentFilePaths.length > 0 ? topicExtracted.dcByTopic : hwExtracted.dcByTopic;
  const extraRels = [...hwExtracted.extraRels, ...topicExtracted.extraRels];
  const extraMedia = [...hwExtracted.extraMedia, ...topicExtracted.extraMedia];

  const hwTopics = sortTopicKeys(Object.keys(hwByTopic).filter(k => hwByTopic[k].length > 0));
  const hasTopicContent = topicContentFilePaths.length > 0 || includeDetailedContent;
  const dcTopics = hasTopicContent
    ? sortTopicKeys(Object.keys(mergedDcByTopic).filter(k => mergedDcByTopic[k].length > 0))
    : [];

  if (hwTopics.length === 0 && dcTopics.length === 0) {
    throw new Error('Could not extract HandWritten Notes or Topic Content from the selected file(s).');
  }

  const cleanLabel = (weekLabel || 'Weekly Content').trim();
  const newTitle = isHindi
    ? `Current Affairs Hindi Weekly PDF – ${escapeXml(cleanLabel)}`
    : `Current Affairs Weekly PDF – ${escapeXml(cleanLabel)}`;

  // 1. Update TOC label ("Weekly Content – ...")
  xml = xml.replace(
    /(<w:t[^>]*>)\s*Weekly Content[^<]*(<\/w:t>)/i,
    `$1Weekly Content – ${escapeXml(cleanLabel)}$2`
  );

  // 2. Replace main title paragraph ("Current Affairs Weekly PDF – ...")
  const pRegex = /<w:p(?:\s+[^>]*)?>[\s\S]*?<\/w:p>/g;
  const paragraphs = [];
  let match;
  while ((match = pRegex.exec(xml)) !== null) {
    const pXml = match[0];
    paragraphs.push({
      index: paragraphs.length,
      start: match.index,
      end: match.index + pXml.length,
      text: getParagraphText(pXml),
      xml: pXml
    });
  }

  const titlePara = paragraphs.find(p => /Current Affairs\s+Weekly\s+PDF/i.test(p.text));
  if (titlePara) {
    const pPrMatch = titlePara.xml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/);
    const pPr = pPrMatch ? pPrMatch[0] : '<w:pPr><w:jc w:val="center"/></w:pPr>';
    const replacementTitlePara = `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:b/><w:bCs/><w:color w:val="FF0000"/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr><w:t>${newTitle}</w:t></w:r></w:p>`;
    xml = xml.slice(0, titlePara.start) + replacementTitlePara + xml.slice(titlePara.end);
  }

  // 3. Re-index paragraphs to locate injection boundaries
  paragraphs.length = 0;
  pRegex.lastIndex = 0;
  while ((match = pRegex.exec(xml)) !== null) {
    const pXml = match[0];
    paragraphs.push({
      index: paragraphs.length,
      start: match.index,
      end: match.index + pXml.length,
      text: getParagraphText(pXml),
      xml: pXml
    });
  }

  const updatedTitlePara = paragraphs.find(p => /Current Affairs(?:\s+Hindi)?\s+Weekly\s+PDF/i.test(p.text));
  const firstTopicPara = paragraphs.find(p => updatedTitlePara && p.index > updatedTitlePara.index && /^NATIONAL AFFAIRS$/i.test(p.text));
  const injectStartIdx = firstTopicPara
    ? firstTopicPara.start
    : (updatedTitlePara ? updatedTitlePara.end : xml.indexOf('<w:body>') + 8);

  const aspirantPara = paragraphs.find(p => p.index > (updatedTitlePara ? updatedTitlePara.index : 0) && /Aspirant Queries/i.test(p.text));
  const sectPrIdx = xml.lastIndexOf('<w:sectPr');
  const injectEndIdx = aspirantPara ? aspirantPara.start : sectPrIdx;

  if (injectStartIdx <= 0 || injectEndIdx <= injectStartIdx) {
    throw new Error('Could not locate content boundaries in Weekly template DOCX.');
  }

  // 4. Build consolidated HandWritten Notes XML (left-aligned Segoe Print headers, clean spacing, renumbered 1..N per topic)
  let bodyXml = '';
  const hwBreakdown = [];
  hwTopics.forEach((topic, idx) => {
    bodyXml += buildWeeklyHandwrittenTopicHeaderXml(topic, idx === 0);
    const cleanedHw = cleanAndRenumberHandwrittenBlocks(hwByTopic[topic]);
    hwBreakdown.push({ topic, count: countHandwrittenItems(cleanedHw) });
    bodyXml += cleanedHw.join('');
  });

  // 5. Merge uploaded Topic Content right after HandWritten Notes (on a fresh page)
  const dcBreakdown = [];
  if (dcTopics.length > 0) {
    if (hwTopics.length > 0) {
      bodyXml += '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>';
    }
    bodyXml += `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="120" w:after="200"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:b/><w:bCs/><w:color w:val="FF0000"/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr><w:t>Weekly Content – ${escapeXml(cleanLabel)}</w:t></w:r></w:p>`;
    dcTopics.forEach((topic, idx) => {
      bodyXml += buildWeeklyHandwrittenTopicHeaderXml(topic, idx === 0);
      const cleanedDc = cleanTopicContentBlocks(mergedDcByTopic[topic]);
      dcBreakdown.push({ topic, count: countTopicContentItems(cleanedDc) });
      bodyXml += cleanedDc.join('');
    });
  }

  const finalXml = preserveBodyHeaderFooterRefs(xml, xml.slice(0, injectStartIdx) + bodyXml + xml.slice(injectEndIdx));
  zip.updateFile('word/document.xml', Buffer.from(finalXml, 'utf8'));

  // 5. Add media files, relationships, and content types
  for (const media of extraMedia) {
    zip.addFile(media.entryName, media.data);
  }

  if (extraRels.length > 0 && relsXml) {
    relsXml = relsXml.replace('</Relationships>', `${extraRels.join('')}</Relationships>`);
    zip.updateFile('word/_rels/document.xml.rels', Buffer.from(relsXml, 'utf8'));
  }

  const ctEntry = zip.getEntry('[Content_Types].xml');
  if (ctEntry && extraMedia.length > 0) {
    let ctXml = ctEntry.getData().toString('utf8');
    const mimeByExt = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      webp: 'image/webp'
    };
    const seenExts = new Set();
    for (const m of extraMedia) {
      if (seenExts.has(m.ext)) continue;
      seenExts.add(m.ext);
      if (!new RegExp(`Extension="${m.ext}"`, 'i').test(ctXml) && mimeByExt[m.ext]) {
        ctXml = ctXml.replace('</Types>', `<Default Extension="${m.ext}" ContentType="${mimeByExt[m.ext]}"/></Types>`);
      }
    }
    zip.updateFile('[Content_Types].xml', Buffer.from(ctXml, 'utf8'));
  }

  const outDir = path.dirname(outputPath);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  safeWriteFileSync(outputPath, zip.toBuffer());

  return {
    hwTopics: hwTopics.length,
    dcTopics: dcTopics.length,
    hwBreakdown,
    dcBreakdown,
    hwTotal: hwBreakdown.reduce((sum, t) => sum + t.count, 0),
    dcTotal: dcBreakdown.reduce((sum, t) => sum + t.count, 0)
  };
}

function buildWeeklyQuestionsBodyXml(questions, hyperlinkRegistry, isTopicWise = true, isHindi = false, tableMap = {}) {
  const sections = {};
  questions.forEach(q => {
    const rawSec = q.section || q.topic || 'NATIONAL AFFAIRS';
    const sec = normalizeSection(rawSec);
    if (!sections[sec]) sections[sec] = [];
    sections[sec].push(q);
  });

  const sortedSectionTitles = Object.keys(sections).sort((a, b) => {
    return getSectionOrderIndex(a) - getSectionOrderIndex(b);
  });

  let xml = '';
  let globalNum = 1;
  let sectionIndex = 0;

  for (const sectionTitle of sortedSectionTitles) {
    const qs = sections[sectionTitle];
    if (!qs || qs.length === 0) continue;

    const cleanTitle = sectionTitle.replace(/\s*\(\d+\s*(?:Questions|Q|प्रश्न)\)/gi, '').trim();
    const bId = 2000 + sectionIndex + 1;
    const bName = `_Sec_${sectionIndex + 1}`;
    sectionIndex++;

    const headerXml = buildSectionHeaderXml(cleanTitle, 360, 180, 44);
    const headerWithBookmark = headerXml.replace(
      /(<w:pPr>[\s\S]*?<\/w:pPr>)/,
      `$1<w:bookmarkStart w:id="${bId}" w:name="${bName}"/><w:bookmarkEnd w:id="${bId}"/>`
    );
    xml += headerWithBookmark;

    qs.forEach((q, qIndex) => {
      const qNum = isTopicWise ? (qIndex + 1) : globalNum++;
      const spaceBefore = (qIndex === 0) ? 0 : 300;
      xml += buildQuestionXml(qNum, q.questionText, hyperlinkRegistry, spaceBefore, isHindi);

      if (q.statements && q.statements.length > 0) {
        for (const st of q.statements) {
          xml += buildStatementXml(st, tableMap, hyperlinkRegistry, false, isHindi);
        }
      }

      if (q.options && q.options.length > 0) {
        q.options.forEach(opt => {
          xml += buildOptionXml(opt, false, '', isHindi);
        });
      }

      if (q.answer) {
        xml += buildAnswerXml(q.answer, isHindi);
      }

      if (q.explanation) {
        xml += buildExplanationXml(q.explanation, isHindi, tableMap, hyperlinkRegistry);
      }
    });
  }

  return xml;
}

/**
 * Inject consolidated weekly questions into the CareersCloud Weekly Sample template DOCX.
 */
function injectQuestionsIntoWeeklyTemplate({
  templatePath = DEFAULT_WEEKLY_TEMPLATE_PATH,
  questions,
  weekLabel,
  outputPath,
  isTopicWise = true,
  isHindi = false,
  tableMap = {}
}) {
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Weekly template DOCX not found at: ${templatePath}`);
  }

  const zip = new AdmZip(templatePath);
  let xml = zip.readAsText('word/document.xml');

  const cleanLabel = (weekLabel || 'Weekly Quiz').trim();
  const newTitle = isHindi
    ? `Current Affairs Hindi Weekly PDF – ${escapeXml(cleanLabel)}`
    : `Current Affairs Weekly PDF – ${escapeXml(cleanLabel)}`;

  xml = xml.replace(
    /(<w:t[^>]*>)\s*Weekly Content[^<]*(<\/w:t>)/i,
    `$1Weekly Content – ${escapeXml(cleanLabel)}$2`
  );

  const pRegex = /<w:p(?:\s+[^>]*)?>[\s\S]*?<\/w:p>/g;
  const paragraphs = [];
  let match;
  while ((match = pRegex.exec(xml)) !== null) {
    const pXml = match[0];
    paragraphs.push({
      index: paragraphs.length,
      start: match.index,
      end: match.index + pXml.length,
      text: getParagraphText(pXml),
      xml: pXml
    });
  }

  const titlePara = paragraphs.find(p => /Current Affairs\s+Weekly\s+PDF/i.test(p.text));
  if (titlePara) {
    const pPrMatch = titlePara.xml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/);
    const pPr = pPrMatch ? pPrMatch[0] : '<w:pPr><w:jc w:val="center"/></w:pPr>';
    const replacementTitlePara = `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:b/><w:bCs/><w:color w:val="FF0000"/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr><w:t>${newTitle}</w:t></w:r></w:p>`;
    xml = xml.slice(0, titlePara.start) + replacementTitlePara + xml.slice(titlePara.end);
  }

  paragraphs.length = 0;
  pRegex.lastIndex = 0;
  while ((match = pRegex.exec(xml)) !== null) {
    const pXml = match[0];
    paragraphs.push({
      index: paragraphs.length,
      start: match.index,
      end: match.index + pXml.length,
      text: getParagraphText(pXml),
      xml: pXml
    });
  }

  const updatedTitlePara = paragraphs.find(p => /Current Affairs(?:\s+Hindi)?\s+Weekly\s+PDF/i.test(p.text));
  const firstTopicPara = paragraphs.find(p => updatedTitlePara && p.index > updatedTitlePara.index && /^NATIONAL AFFAIRS$/i.test(p.text));
  const injectStartIdx = firstTopicPara
    ? firstTopicPara.start
    : (updatedTitlePara ? updatedTitlePara.end : xml.indexOf('<w:body>') + 8);

  const aspirantPara = paragraphs.find(p => p.index > (updatedTitlePara ? updatedTitlePara.index : 0) && /Aspirant Queries/i.test(p.text));
  const sectPrIdx = xml.lastIndexOf('<w:sectPr');
  const injectEndIdx = aspirantPara ? aspirantPara.start : sectPrIdx;

  if (injectStartIdx <= 0 || injectEndIdx <= injectStartIdx) {
    throw new Error('Could not locate content boundaries in Weekly template DOCX.');
  }

  const relsEntry = zip.getEntry('word/_rels/document.xml.rels');
  let relsXml = relsEntry ? relsEntry.getData().toString('utf8') : '';
  const hyperlinkRegistry = new HyperlinkRegistry();
  hyperlinkRegistry.initFromRels(relsXml);

  const bodyXml = buildWeeklyQuestionsBodyXml(questions, hyperlinkRegistry, isTopicWise, isHindi, tableMap);
  const finalXml = preserveBodyHeaderFooterRefs(xml, xml.slice(0, injectStartIdx) + bodyXml + xml.slice(injectEndIdx));

  zip.updateFile('word/document.xml', Buffer.from(finalXml, 'utf8'));

  if (hyperlinkRegistry.links.length > 0 && relsXml) {
    const newRels = hyperlinkRegistry.links.map(l =>
      `<Relationship Id="${l.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXml(l.url)}" TargetMode="External"/>`
    ).join('');
    relsXml = relsXml.replace('</Relationships>', `${newRels}</Relationships>`);
    zip.updateFile('word/_rels/document.xml.rels', Buffer.from(relsXml, 'utf8'));
  }

  const outDir = path.dirname(outputPath);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  safeWriteFileSync(outputPath, zip.toBuffer());
}

module.exports = {
  injectQuestionsIntoWeeklyTemplate,
  injectWeeklyContentIntoTemplate,
  previewWeeklyBreakdown,
  isWeeklyContentDocx,
  DEFAULT_WEEKLY_TEMPLATE_PATH
};
