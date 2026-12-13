/**
 * Monthly Study PDF Template Injector Module
 * Consolidates topic-wise study notes into the official CareersCloud Monthly Study PDF
 * template (cover, Important Notice, Table of Contents and Aspirant Queries are preserved).
 */

const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const {
  escapeXml,
  renderRunsWithBold,
  safeWriteFileSync
} = require('./docxXmlHelpers');
const {
  getStudyOrderIndex,
  getSubtopicOrderIndex
} = require('./studyTopicClassifier');
const {
  normalizeSection
} = require('./monthlyTemplateInjector');

const ROOT_DIR = path.join(__dirname, '..');
const TEMPLATE_MONTHLY_STUDY = path.join(
  ROOT_DIR,
  'Templates',
  'MonthlyStudy',
  'Current Affairs English Study PDF - January 2027 by AffairsCloud.docx'
);
const SAMPLE_MONTHLY_STUDY = path.join(
  ROOT_DIR,
  'Monthly Study PDF Sample',
  'Current Affairs English Study PDF - January 2027 by AffairsCloud.docx'
);
const DEFAULT_MONTHLY_STUDY_TEMPLATE_PATH = fs.existsSync(TEMPLATE_MONTHLY_STUDY)
  ? TEMPLATE_MONTHLY_STUDY
  : SAMPLE_MONTHLY_STUDY;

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

function getParagraphText(pXml) {
  const textMatches = pXml.match(/<w:t(?:\s+[^>]*)?>([^<]*)<\/w:t>/g) || [];
  return textMatches
    .map(t => t.replace(/<[^>]+>/g, ''))
    .join('')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

function getParagraphStyle(pXml) {
  const m = pXml.match(/<w:pStyle w:val="([^"]+)"/);
  return m ? m[1] : '';
}

function isHeadingParagraph(pXml, level) {
  return getParagraphStyle(pXml) === `Heading${level}`;
}

/**
 * Extract paragraphs with a nesting-aware scanner. Unlike a simple regex, this keeps
 * paragraphs that contain text boxes (<w:txbxContent>) or nested paragraphs balanced.
 */
function extractParagraphs(xml) {
  const paragraphs = [];
  let searchFrom = 0;

  const isValidPStart = (idx) => {
    if (idx === -1) return false;
    const ch = xml[idx + 4];
    return ch === '>' || ch === ' ' || ch === '/';
  };

  while (searchFrom < xml.length) {
    const start = xml.indexOf('<w:p', searchFrom);
    if (start === -1) break;
    if (!isValidPStart(start)) {
      searchFrom = start + 4;
      continue;
    }

    const openGt = xml.indexOf('>', start);
    if (openGt === -1) break;

    // Self-closing <w:p .../>
    if (xml[openGt - 1] === '/') {
      const pXml = xml.slice(start, openGt + 1);
      paragraphs.push({
        index: paragraphs.length,
        start,
        end: openGt + 1,
        text: getParagraphText(pXml),
        xml: pXml
      });
      searchFrom = openGt + 1;
      continue;
    }

    let depth = 1;
    let pos = openGt + 1;
    let end = -1;

    while (pos < xml.length && depth > 0) {
      const nextOpen = xml.indexOf('<w:p', pos);
      const nextClose = xml.indexOf('</w:p>', pos);
      if (nextClose === -1) break;

      if (isValidPStart(nextOpen) && nextOpen < nextClose) {
        const gt = xml.indexOf('>', nextOpen);
        if (gt === -1) break;
        if (xml[gt - 1] !== '/') depth++;
        pos = gt + 1;
      } else {
        depth--;
        pos = nextClose + '</w:p>'.length;
        if (depth === 0) end = pos;
      }
    }

    if (end === -1) break;
    const pXml = xml.slice(start, end);
    paragraphs.push({
      index: paragraphs.length,
      start,
      end,
      text: getParagraphText(pXml),
      xml: pXml
    });
    searchFrom = end;
  }

  return paragraphs;
}

/**
 * Clean an explanation block into study-note lines.
 */
function getStudyLines(explanation) {
  if (!explanation) return [];
  let lines = String(explanation)
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  // Remove a standalone "Explanation:" label
  while (lines.length > 0 &&
    /^(?:\*\*)?(?:Explanation|स्पष्टीकरण|विवरण|हल)\s*[:.]?\s*(?:\*\*)?\s*[:.]?\s*$/i.test(lines[0])) {
    lines.shift();
  }
  if (lines.length > 0 &&
    /^(?:\*\*)?(?:Explanation|स्पष्टीकरण|विवरण|हल)\s*[:.]?\s*(?:\*\*)?\s*[:.]?\s*(.+)$/i.test(lines[0])) {
    lines[0] = lines[0].replace(
      /^(?:\*\*)?(?:Explanation|स्पष्टीकरण|विवरण|हल)\s*[:.]?\s*(?:\*\*)?\s*[:.]?\s*/i,
      ''
    ).trim();
  }
  while (lines.length > 0 && /^(?:\*\*)?\s*[:.\-–—]\s*(?:\*\*)?$/.test(lines[0])) {
    lines.shift();
  }

  // Drop parser metadata that is not study content
  lines = lines.filter(line => !/^(?:Topic(?:\s*Name)?|विषय|Difficulty(?:\s*level)?|कठिनाई)\s*[-–:]/i.test(line));
  return lines.filter(Boolean);
}

function buildRun(text, { bold = false, isHindi = false, color = '', size = '23' } = {}) {
  const font = isHindi ? 'Nirmala UI' : 'Cambria';
  const colorXml = color ? `<w:color w:val="${color}"/>` : '';
  const boldXml = bold ? '<w:b/><w:bCs/>' : '';
  return `<w:r><w:rPr><w:rFonts w:ascii="${font}" w:eastAsia="${font}" w:hAnsi="${font}" w:cs="${font}"/>${boldXml}${colorXml}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

function buildStudyParagraphXml(line, isHindi, hyperlinkRegistry, { firstLine = false, boldPrefix = true, inExamHints = false } = {}) {
  const content = line.replace(/\*\*/g, '').trim();
  if (!content) return '';

  // "Exam Hints:" label — red bold (#FF0000), matching official AffairsCloud Study PDF sample
  if (/^exam hints?:?$/i.test(content)) {
    return `<w:p><w:pPr><w:spacing w:before="60" w:after="20" w:line="276" w:lineRule="auto"/></w:pPr>${buildRun('Exam Hints:', { bold: true, isHindi, color: 'FF0000', size: '23' })}</w:p>`;
  }

  // Bullet line
  if (/^(?:●|•|▪|▶|∙|-(?!\*))\s*/.test(content)) {
    const bulletText = content.replace(/^(?:●|•|▪|▶|∙|-(?!\*))\s*/, '').trim();
    const runs = renderRunsWithBold(bulletText, false, hyperlinkRegistry, isHindi);
    return `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr><w:spacing w:before="10" w:after="25" w:line="276" w:lineRule="auto"/><w:ind w:left="720" w:hanging="360"/></w:pPr>${runs}</w:p>`;
  }

  // Numbered sub-item
  if (/^\d{1,2}[).]\s+/.test(content)) {
    const runs = renderRunsWithBold(content, false, hyperlinkRegistry, isHindi);
    return `<w:p><w:pPr><w:spacing w:before="10" w:after="20" w:line="276" w:lineRule="auto"/><w:ind w:left="720"/></w:pPr>${runs}</w:p>`;
  }

  // Key-value line (e.g. "Signatories: ..." / "Venue: ..." / "What? ...")
  const kvMatch = content.match(/^([^:\n]{1,70}:)\s*(.*)$/);
  const qvMatch = inExamHints ? content.match(/^(What\?)\s+(.+)$/i) : null;
  if (!firstLine && boldPrefix && kvMatch && kvMatch[2]) {
    const prefix = kvMatch[1].trim();
    const rest = kvMatch[2].trim();
    const numPr = inExamHints ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr><w:ind w:left="720" w:hanging="360"/>' : '';
    return `<w:p><w:pPr>${numPr}<w:spacing w:before="10" w:after="20" w:line="276" w:lineRule="auto"/></w:pPr>${buildRun(prefix + ' ', { bold: true, isHindi, color: '222222' })}${renderRunsWithBold(rest, false, hyperlinkRegistry, isHindi)}</w:p>`;
  }
  if (qvMatch) {
    return `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr><w:ind w:left="720" w:hanging="360"/><w:spacing w:before="10" w:after="20" w:line="276" w:lineRule="auto"/></w:pPr>${buildRun(qvMatch[1] + ' ', { bold: true, isHindi, color: '222222' })}${renderRunsWithBold(qvMatch[2], false, hyperlinkRegistry, isHindi)}</w:p>`;
  }

  const runs = renderRunsWithBold(content, firstLine, hyperlinkRegistry, isHindi);
  return `<w:p><w:pPr><w:spacing w:before="${firstLine ? '20' : '10'}" w:after="${firstLine ? '30' : '20'}" w:line="276" w:lineRule="auto"/></w:pPr>${runs}</w:p>`;
}

/**
 * Build the study article XML matching the official AffairsCloud Monthly Study PDF sample:
 *   - Blue bold article headline (#0000FF, 12pt / sz=24), no red number prefix
 *   - Red bold "Exam Hints:" label (#FF0000, 11.5pt / sz=23) with bulleted Key: Value items
 */
function buildStudyItemXml(num, question, isHindi, hyperlinkRegistry, tableMap = {}) {
  const lines = getStudyLines(question.explanation);
  if (lines.length === 0) return { xml: '', hasContent: false };

  let xml = '';
  let first = true;
  let inExamHints = false;

  for (const line of lines) {
    // Embedded source tables
    if (line.startsWith('__TABLE_PLACEHOLDER_') && tableMap && tableMap[line]) {
      xml += tableMap[line];
      first = false;
      inExamHints = false;
      continue;
    }

    const clean = line.replace(/\*\*/g, '').trim();

    if (first) {
      xml += `<w:p><w:pPr><w:keepNext/><w:spacing w:before="180" w:after="40" w:line="276" w:lineRule="auto"/></w:pPr>${buildRun(clean, { bold: true, isHindi, color: '0000FF', size: '24' })}</w:p>`;
      first = false;
      continue;
    }

    if (/^exam hints?:?$/i.test(clean)) {
      inExamHints = true;
      xml += buildStudyParagraphXml(line, isHindi, hyperlinkRegistry, { inExamHints: true });
      continue;
    }

    if (inExamHints) {
      const isHintLine = /^(?:●|•|▪|▶|∙|-(?!\*))\s*/.test(clean) || /^[^:\n]{1,70}:\s*\S/.test(clean) || /^What\?\s+\S/i.test(clean);
      if (!isHintLine) {
        inExamHints = false;
      }
    }

    xml += buildStudyParagraphXml(line, isHindi, hyperlinkRegistry, { inExamHints });
  }

  return { xml, hasContent: !first };
}

function buildHeadingXml(title, level, bookmarkName, bookmarkId, isHindi) {
  const font = isHindi ? 'Nirmala UI' : 'Cambria';
  const color = level === 1 ? 'FF0000' : '00B050';
  const size = level === 1 ? '44' : '28';
  const jc = level === 1 ? 'center' : 'left';
  const before = level === 1 ? '360' : '220';
  const after = level === 1 ? '160' : '100';
  return `<w:p><w:pPr><w:pStyle w:val="Heading${level}"/><w:keepNext/><w:keepLines/><w:spacing w:before="${before}" w:after="${after}" w:line="276" w:lineRule="auto"/><w:jc w:val="${jc}"/><w:rPr><w:rFonts w:ascii="${font}" w:eastAsia="${font}" w:hAnsi="${font}" w:cs="${font}"/><w:b/><w:bCs/><w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:pPr><w:bookmarkStart w:id="${bookmarkId}" w:name="${bookmarkName}"/><w:r><w:rPr><w:rFonts w:ascii="${font}" w:eastAsia="${font}" w:hAnsi="${font}" w:cs="${font}"/><w:b/><w:bCs/><w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t>${escapeXml(title)}</w:t></w:r><w:bookmarkEnd w:id="${bookmarkId}"/></w:p>`;
}

function buildTocEntryXml(title, anchor, level, isFirst, isHindi) {
  const font = isHindi ? 'Nirmala UI' : 'Cambria';
  const style = level === 1 ? 'TOC1' : 'TOC2';
  const tabs = level === 2
    ? '<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="10456"/></w:tabs>'
    : '';
  const entryRuns = `<w:hyperlink w:anchor="${anchor}" w:history="1"><w:r><w:rPr><w:rStyle w:val="Hyperlink"/><w:rFonts w:ascii="${font}" w:eastAsia="${font}" w:hAnsi="${font}" w:cs="${font}"/><w:b/><w:bCs/><w:noProof/></w:rPr><w:t>${escapeXml(title)}</w:t></w:r><w:r><w:rPr><w:noProof/><w:webHidden/></w:rPr><w:tab/></w:r><w:r><w:rPr><w:noProof/><w:webHidden/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:noProof/><w:webHidden/></w:rPr><w:instrText xml:space="preserve"> PAGEREF ${anchor} \\h </w:instrText></w:r><w:r><w:rPr><w:noProof/><w:webHidden/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:noProof/><w:webHidden/></w:rPr><w:t></w:t></w:r><w:r><w:rPr><w:noProof/><w:webHidden/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:hyperlink>`;

  const fieldStart = isFirst
    ? `<w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:b/><w:bCs/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:b/><w:bCs/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r><w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:b/><w:bCs/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>`
    : '';

  return `<w:p><w:pPr><w:pStyle w:val="${style}"/>${tabs}<w:rPr><w:noProof/><w:kern w:val="2"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-IN" w:eastAsia="en-IN"/></w:rPr></w:pPr>${fieldStart}${entryRuns}</w:p>`;
}

/**
 * Group study items into official Study PDF topic -> subtopic -> items order.
 */
function groupStudySections(questions) {
  const sectionMap = new Map();

  questions.forEach(q => {
    if (!q || !q.explanation || !q.explanation.trim()) return;

    const mainTitle = q.section ? String(q.section).trim() : 'NATIONAL AFFAIRS';
    let subTitle = (q.topicFromDoc && q.topicFromDoc.trim())
      ? q.topicFromDoc.trim()
      : (q.subtopic && q.subtopic.trim() ? q.subtopic.trim() : '');
    if (subTitle && subTitle === mainTitle) subTitle = '';

    if (!sectionMap.has(mainTitle)) {
      sectionMap.set(mainTitle, { title: mainTitle, subtopics: new Map() });
    }
    const section = sectionMap.get(mainTitle);
    const key = subTitle || '__direct__';
    if (!section.subtopics.has(key)) {
      section.subtopics.set(key, { title: subTitle, items: [] });
    }
    section.subtopics.get(key).items.push(q);
  });

  const sections = [...sectionMap.values()]
    .filter(s => [...s.subtopics.values()].some(sub => sub.items.length > 0))
    .sort((a, b) => getStudyOrderIndex(a.title) - getStudyOrderIndex(b.title));

  sections.forEach(section => {
    const direct = section.subtopics.get('__direct__');
    const named = [...section.subtopics.values()]
      .filter(sub => sub.title)
      .sort((a, b) => {
        const ai = getSubtopicOrderIndex(section.title, a.title);
        const bi = getSubtopicOrderIndex(section.title, b.title);
        if (ai !== bi) return ai - bi;
        return a.title.localeCompare(b.title);
      });
    section.subtopics = [
      ...(direct && direct.items.length > 0 ? [direct] : []),
      ...named
    ];
  });

  return sections;
}

/**
 * Build the full study body XML, TOC entries and item counts.
 */
function buildStudyBody(sections, isHindi, hyperlinkRegistry, tableMap) {
  let bodyXml = '';
  let tocXml = '';
  let tocCount = 0;
  let bookmarkId = 5000;
  let totalItems = 0;
  const breakdown = [];

  sections.forEach((section, sIdx) => {
    if (sIdx === 0) {
      bodyXml += '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>';
    }

    const sectionAnchor = `_TocStudySec${sIdx + 1}`;
    bodyXml += buildHeadingXml(section.title, 1, sectionAnchor, bookmarkId++, isHindi);
    tocXml += buildTocEntryXml(section.title, sectionAnchor, 1, tocCount === 0, isHindi);
    tocCount++;

    let itemNum = 0;
    let sectionCount = 0;

    section.subtopics.forEach((sub, subIdx) => {
      if (sub.title) {
        const subAnchor = `_TocStudySub${sIdx + 1}_${subIdx + 1}`;
        bodyXml += buildHeadingXml(sub.title, 2, subAnchor, bookmarkId++, isHindi);
        tocXml += buildTocEntryXml(sub.title, subAnchor, 2, tocCount === 0, isHindi);
        tocCount++;
      }

      sub.items.forEach(q => {
        itemNum++;
        const item = buildStudyItemXml(itemNum, q, isHindi, hyperlinkRegistry, tableMap);
        if (item.hasContent) {
          bodyXml += item.xml;
          sectionCount++;
        }
      });
    });

    totalItems += sectionCount;
    breakdown.push({ topic: section.title, count: sectionCount });
  });

  const pageBreakBeforeAspirant = '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>';

  return {
    bodyXml: bodyXml + pageBreakBeforeAspirant,
    tocXml,
    totalItems,
    breakdown,
    hasContent: totalItems > 0
  };
}

/**
 * Inject topic-wise study notes into the Monthly Study PDF template.
 */
function injectStudyContentIntoTemplate({
  templatePath = DEFAULT_MONTHLY_STUDY_TEMPLATE_PATH,
  questions,
  monthLabel,
  outputPath,
  isHindi = false,
  tableMap = {}
}) {
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Monthly Study template DOCX not found at: ${templatePath}`);
  }
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error('No questions with explanations were found for the Monthly Study PDF.');
  }

  const sections = groupStudySections(questions);
  if (sections.length === 0) {
    throw new Error('No explanations were found to build the Monthly Study PDF.');
  }

  const zip = new AdmZip(templatePath);
  let xml = zip.readAsText('word/document.xml');

  const relsEntry = zip.getEntry('word/_rels/document.xml.rels');
  let relsXml = relsEntry ? relsEntry.getData().toString('utf8') : '';
  const hyperlinkRegistry = new HyperlinkRegistry(1000);
  hyperlinkRegistry.initFromRels(relsXml);

  const cleanLabel = (monthLabel || 'Monthly Study').trim();
  const studyTitle = isHindi
    ? `Current Affairs Hindi Study PDF – ${escapeXml(cleanLabel)}`
    : `Current Affairs Study PDF – ${escapeXml(cleanLabel)}`;

  // 1. Replace the main title paragraph ("Current Affairs Study PDF ...")
  const initialParagraphs = extractParagraphs(xml);
  const titlePara = initialParagraphs.find(p =>
    p.text.length < 200 &&
    /^Current Affairs\b/i.test(p.text) &&
    /\bStudy\b/i.test(p.text) &&
    /\bPDF\b/i.test(p.text)
  );
  if (titlePara) {
    const font = isHindi ? 'Nirmala UI' : 'Cambria';
    const newTitlePara = `<w:p><w:pPr><w:jc w:val="center"/><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:b/><w:bCs/><w:color w:val="FF0000"/><w:sz w:val="44"/><w:szCs w:val="44"/></w:rPr></w:pPr><w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:b/><w:bCs/><w:color w:val="FF0000"/><w:sz w:val="44"/><w:szCs w:val="44"/></w:rPr><w:t>${studyTitle}</w:t></w:r></w:p>`;
    xml = xml.slice(0, titlePara.start) + newTitlePara + xml.slice(titlePara.end);
  }

  // 2. Build the study body + TOC
  const study = buildStudyBody(sections, isHindi, hyperlinkRegistry, tableMap);
  if (!study.hasContent) {
    throw new Error('No explanation content could be converted into study notes.');
  }

  // 3. Replace TOC entries (keep the terminating field-end paragraph intact)
  let paragraphs = extractParagraphs(xml);

  const tocHeading = paragraphs.find(p => getParagraphStyle(p.xml) === 'TOCHeading');
  if (tocHeading) {
    const afterToc = paragraphs.filter(p => p.index > tocHeading.index);
    const firstNonToc = afterToc.find(p => {
      const style = getParagraphStyle(p.xml);
      return style !== 'TOC1' && style !== 'TOC2';
    });
    const tocEnd = firstNonToc ? firstNonToc.start : xml.length;
    xml = xml.slice(0, tocHeading.end) + study.tocXml + xml.slice(tocEnd);
  }

  // 4. Locate the content region (first Heading1 -> Aspirant Queries)
  paragraphs = extractParagraphs(xml);

  const firstHeading1 = paragraphs.find(p => isHeadingParagraph(p.xml, 1));
  const aspirantPara = paragraphs.find(p => /Aspirant Queries/i.test(p.text));
  if (!firstHeading1 || !aspirantPara) {
    throw new Error('Could not locate study content boundaries in the Monthly Study template DOCX.');
  }
  if (aspirantPara.start <= firstHeading1.start) {
    throw new Error('Invalid content boundaries in the Monthly Study template DOCX.');
  }

  xml = xml.slice(0, firstHeading1.start) + study.bodyXml + xml.slice(aspirantPara.start);

  // 5. Write the updated document.xml back into the template zip
  zip.updateFile('word/document.xml', Buffer.from(xml, 'utf8'));

  // 6. Patch numbering.xml – ensure bullets use canonical Word Symbol font (&#xF0B7;) at 10pt (w:val="20")
  //    with standard 0.5 inch (720 twips) indent, matching Monthly Topic-Wise & AffairsCloud documents
  try {
    let numXml = zip.readAsText('word/numbering.xml');
    if (numXml) {
      const targetBulletsRegex = /(<w:lvl\s+w:ilvl="0">[\s\S]*?<w:numFmt\s+w:val="bullet"\/>)[\s\S]*?(<\/w:lvl>)/g;
      numXml = numXml.replace(
        targetBulletsRegex,
        `$1<w:lvlText w:val="&#xF0B7;"/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="720"/></w:tabs><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Symbol" w:hAnsi="Symbol" w:hint="default"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>$2`
      );
      zip.updateFile('word/numbering.xml', Buffer.from(numXml, 'utf8'));
    }
  } catch (e) {
    console.warn('[monthlyStudyTemplateInjector] Could not patch numbering.xml:', e.message);
  }

  // 7. Patch styles.xml – remove intermediate tab stop (pos="1560") from TOC1 so all topic entries
  //    align dot leaders uniformly to the right margin (matches Monthly Topic-Wise)
  try {
    let stylesXml = zip.readAsText('word/styles.xml');
    if (stylesXml) {
      stylesXml = stylesXml.replace(/<w:tab\s+w:val="left"\s+w:pos="1560"\/>/g, '');
      zip.updateFile('word/styles.xml', Buffer.from(stylesXml, 'utf8'));
    }
  } catch (e) {
    console.warn('[monthlyStudyTemplateInjector] Could not patch styles.xml:', e.message);
  }

  // 7b. Patch settings.xml – instruct Word to auto-refresh TOC page numbers on open
  try {
    let settingsXml = zip.readAsText('word/settings.xml');
    if (settingsXml && !settingsXml.includes('w:updateFields')) {
      settingsXml = settingsXml.replace(
        '</w:settings>',
        '<w:updateFields w:val="true"/></w:settings>'
      );
      zip.updateFile('word/settings.xml', Buffer.from(settingsXml, 'utf8'));
    }
  } catch (e) {
    console.warn('[monthlyStudyTemplateInjector] Could not patch settings.xml:', e.message);
  }

  // 8. Register any new hyperlinks from explanation text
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

  return {
    totalItems: study.totalItems,
    topics: study.breakdown.length,
    breakdown: study.breakdown
  };
}

module.exports = {
  injectStudyContentIntoTemplate,
  groupStudySections,
  DEFAULT_MONTHLY_STUDY_TEMPLATE_PATH
};
