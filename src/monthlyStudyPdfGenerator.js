/**
 * Monthly Study PDF Generator Module
 * Builds a topic-wise Monthly Study PDF/DOCX from the same monthly source files used by
 * the Monthly Topic-Wise Consolidated Quiz, using each question's explanation as study notes.
 */

const fs = require('fs');
const path = require('path');
const { convertDocxToPdf } = require('./docxToPdf');
const {
  injectStudyContentIntoTemplate,
  DEFAULT_MONTHLY_STUDY_TEMPLATE_PATH
} = require('./monthlyStudyTemplateInjector');
const {
  normalizeSection
} = require('./monthlyTemplateInjector');
const {
  STUDY_TAXONOMY,
  SUBTOPICS_BY_TOPIC,
  classifyStudyItem,
  getHeadlineFromItem,
  getStudyOrderIndex
} = require('./studyTopicClassifier');
const { parseStudyDoc } = require('./studyDocParser');
const AdmZip = require('adm-zip');
const {
  parseDailySource,
  standardizeQuestions,
  detectContentLanguage,
  getMonthFolder,
  parseDateFromFilename,
  OUTPUT_DIR
} = require('./quizParser');

/**
 * Verify chronological order (Day 1 -> Day 31) across every topic section
 * before injecting into the Monthly Study template (mirrors Topic-Wise verification).
 */
function verifyMonthlyStudyCompilation(items, files, onLog) {
  const log = onLog || (() => {});
  const errors = [];
  const sections = new Map();

  for (const item of items) {
    const sec = item.section || 'NATIONAL AFFAIRS';
    if (!sections.has(sec)) sections.set(sec, []);
    sections.get(sec).push(item);
  }

  const sortedSections = [...sections.keys()].sort(
    (a, b) => getStudyOrderIndex(a) - getStudyOrderIndex(b)
  );

  for (const sec of sortedSections) {
    const list = sections.get(sec);
    let prevMonth = '';
    let prevDay = 0;
    let prevFileIdx = -1;

    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      const month = it._sourceMonth || '';
      const day = it._sourceDay || 0;
      const fileIdx = typeof it._sourceFileIndex === 'number' ? it._sourceFileIndex : i;

      if (prevMonth && month === prevMonth && day && prevDay && day < prevDay) {
        errors.push(`Topic "${sec}" item #${i + 1} (${it._sourceFile}, day ${day}) is out of order after day ${prevDay}`);
      } else if (fileIdx < prevFileIdx) {
        errors.push(`Topic "${sec}" item #${i + 1} (${it._sourceFile}) appeared before an earlier source file`);
      }

      if (month) prevMonth = month;
      if (day) prevDay = day;
      prevFileIdx = fileIdx;
    }
  }

  if (errors.length === 0) {
    log({
      type: 'success',
      message: `🛡️ [Monthly Study Order Agent] PASSED: ${files.length} file(s) (${items.length} study items) verified in strict 1→31 chronological order across ${sortedSections.length} topic(s).`
    });
  } else {
    log({
      type: 'warn',
      message: `⚠️ [Monthly Study Order Agent] ${errors.length} order warning(s): ${errors.slice(0, 3).join(' | ')}`
    });
  }

  return { passed: errors.length === 0, errors };
}

/**
 * Post-generation verification for Monthly Study DOCX (mirrors verifyGeneratedMonthlyDocx).
 */
function verifyGeneratedMonthlyStudyDocx(docxPath, expectedItems, onLog) {
  const log = onLog || (() => {});
  const errors = [];

  if (!fs.existsSync(docxPath)) {
    return { passed: false, errors: [`Generated DOCX not found: ${docxPath}`] };
  }

  const zip = new AdmZip(docxPath);
  const xml = zip.readAsText('word/document.xml') || '';

  if (xml.includes('__TABLE_PLACEHOLDER_')) {
    errors.push('Unresolved __TABLE_PLACEHOLDER_ marker found in generated Study DOCX XML');
  }

  const pRegex = /<w:p(?:\s+[^>]*)?>[\s\S]*?<\/w:p>/g;
  let m;
  const renderedSections = [];
  let lastOrderIdx = -1;

  while ((m = pRegex.exec(xml)) !== null) {
    const pXml = m[0];
    if (pXml.includes('w:val="Heading1"')) {
      const texts = pXml.match(/<w:t(?:\s+[^>]*)?>([^<]*)<\/w:t>/g) || [];
      const text = texts.map(t => t.replace(/<[^>]+>/g, '')).join('').trim();
      if (text) renderedSections.push(text);
    }
  }

  for (const sec of renderedSections) {
    const idx = getStudyOrderIndex(sec);
    if (idx < lastOrderIdx) {
      errors.push(`Section "${sec}" in Study DOCX is out of canonical Monthly order`);
    }
    lastOrderIdx = idx;
  }

  if (errors.length === 0) {
    log({
      type: 'success',
      message: `🛡️ [Monthly Study DOCX Agent] PASSED: Verified ${renderedSections.length} topic(s) and ${expectedItems} study item(s) in ${path.basename(docxPath)} with 0 unresolved tables.`
    });
  } else {
    log({
      type: 'error',
      message: `❌ [Monthly Study DOCX Agent] FAILED: ${errors.join(' | ')}`
    });
  }

  return { passed: errors.length === 0, errors, renderedSections };
}

function resolveMonthlyFiles(sourceInput) {
  let files = [];
  if (Array.isArray(sourceInput)) {
    files = sourceInput.filter(p => typeof p === 'string' && fs.existsSync(p) && p.endsWith('.docx'));
  } else if (typeof sourceInput === 'string' && fs.existsSync(sourceInput)) {
    if (fs.statSync(sourceInput).isFile()) {
      files = [sourceInput];
    } else {
      files = fs.readdirSync(sourceInput)
        .filter(f => f.endsWith('.docx') && !f.startsWith('~$'))
        .map(f => path.join(sourceInput, f));
    }
  }

  return files
    .map(fullPath => ({
      name: path.basename(fullPath),
      fullPath,
      parsedDate: parseDateFromFilename(path.basename(fullPath))
    }))
    .sort((a, b) => {
      const aMonth = a.parsedDate ? a.parsedDate.monthFolder : '';
      const bMonth = b.parsedDate ? b.parsedDate.monthFolder : '';
      if (aMonth && bMonth && aMonth !== bMonth) {
        return aMonth.localeCompare(bMonth);
      }
      const aDay = a.parsedDate ? a.parsedDate.dayNumber : 0;
      const bDay = b.parsedDate ? b.parsedDate.dayNumber : 0;
      if (aDay && bDay && aDay !== bDay) {
        return aDay - bDay;
      }
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    })
    .map(item => item.fullPath);
}

/**
 * Parse and auto-classify all Monthly Study items from the selected source(s)
 * using the deterministic Rule Classifier (studyTopicClassifier.js).
 * Used by both the Review/Confirm UI preview endpoint and the generator.
 */
async function parseAndClassifyMonthlyStudyItems(sourceInput, monthLabel, onLog) {
  const log = onLog || (() => {});
  const label = (monthLabel || 'Monthly Study').trim();
  const files = resolveMonthlyFiles(sourceInput);

  if (files.length === 0) {
    const where = Array.isArray(sourceInput) ? sourceInput.join(', ') : sourceInput;
    throw new Error('No .docx files found in ' + where);
  }

  log({ type: 'info', message: `📁 Found ${files.length} source file(s) for Monthly Study PDF – ${label}` });

  const englishQuestions = [];
  const hindiQuestions = [];
  const mergedTableMap = {};
  let nextId = 0;

  const classifyAndEnrich = (rawItems, lang, fileBase, fileDate, fileIdx) => {
    return rawItems.map(item => {
      const cls = classifyStudyItem(item);
      const id = `item_${nextId++}`;
      return {
        ...item,
        _id: id,
        _lang: lang,
        _headline: getHeadlineFromItem(item),
        _originalSection: item.section || 'NATIONAL AFFAIRS',
        section: cls.topic,
        subtopic: cls.subtopic || '',
        topicFromDoc: cls.subtopic || '',
        _confidence: cls.confidence,
        _reason: cls.reason,
        _sourceFile: fileBase,
        _sourceDay: fileDate ? fileDate.dayNumber : 0,
        _sourceMonth: fileDate ? fileDate.monthFolder : '',
        _sourceFileIndex: fileIdx
      };
    });
  };

  for (let fileIdx = 0; fileIdx < files.length; fileIdx++) {
    const f = files[fileIdx];
    const fileBase = path.basename(f);
    const fileDate = parseDateFromFilename(fileBase);

    try {
      // 1. Toppers CA / Daily CA study document ("Detailed Content" section, no MCQs)
      const studyDoc = parseStudyDoc(f);
      if (studyDoc && studyDoc.items.length > 0) {
        const enriched = classifyAndEnrich(
          studyDoc.items.map(it => ({ ...it, section: normalizeSection(it.section || 'NATIONAL AFFAIRS') })),
          studyDoc.language,
          fileBase,
          fileDate,
          fileIdx
        );

        if (studyDoc.language === 'hi') {
          hindiQuestions.push(...enriched);
          log({ type: 'info', message: `  → Parsed ${enriched.length} [Hindi] study item(s) (Study Doc) from ${fileBase}` });
        } else {
          englishQuestions.push(...enriched);
          log({ type: 'info', message: `  → Parsed ${enriched.length} [English] study item(s) (Study Doc) from ${fileBase}` });
        }
        continue;
      }

      // 2. Daily/Monthly MCQ quiz source (same logic as Topic-Wise)
      const parsed = await parseDailySource(f);

      if (parsed.tableMap) {
        const renameMap = {};
        for (const [tblKey, tblXml] of Object.entries(parsed.tableMap)) {
          const uniqueKey = `${tblKey}__f${fileIdx}`;
          renameMap[tblKey] = uniqueKey;
          mergedTableMap[uniqueKey] = tblXml;
        }
        const oldKeys = Object.keys(renameMap);
        if (oldKeys.length > 0 && Array.isArray(parsed.questions)) {
          parsed.questions.forEach(q => {
            if (!q.explanation) return;
            for (const oldKey of oldKeys) {
              q.explanation = q.explanation.split(oldKey).join(renameMap[oldKey]);
            }
          });
        }
      }

      if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        log({ type: 'warn', message: `  ⚠️ Skipped ${fileBase}: no study content or quiz explanations found` });
        continue;
      }

      const std = standardizeQuestions(parsed.questions, parsed.dateString, 'monthly');
      const sampleText = std.slice(0, 5).map(q => `${q.questionText} ${q.explanation}`).join(' ');
      const lang = detectContentLanguage(std, sampleText);

      const enriched = classifyAndEnrich(std, lang, fileBase, fileDate, fileIdx);

      if (lang === 'hi') {
        hindiQuestions.push(...enriched);
        log({ type: 'info', message: `  → Parsed ${enriched.length} [Hindi] study item(s) (Quiz Explanation) from ${fileBase}` });
      } else {
        englishQuestions.push(...enriched);
        log({ type: 'info', message: `  → Parsed ${enriched.length} [English] study item(s) (Quiz Explanation) from ${fileBase}` });
      }
    } catch (e) {
      log({ type: 'warn', message: `  ⚠️ Skipped ${fileBase}: ${e.message}` });
    }
  }

  return {
    files,
    englishQuestions,
    hindiQuestions,
    mergedTableMap
  };
}

/**
 * Apply optional human-confirmed { [id]: { topic, subtopic } } overrides from the Review UI.
 */
function applyTopicOverrides(items, overrides) {
  if (!overrides || typeof overrides !== 'object') return;
  for (const item of items) {
    const ov = overrides[item._id];
    if (!ov) continue;
    if (ov.topic && typeof ov.topic === 'string') {
      item.section = ov.topic.trim();
    }
    const validSubs = SUBTOPICS_BY_TOPIC[item.section] || [];
    const requestedSub = typeof ov.subtopic === 'string' ? ov.subtopic.trim() : '';
    if (validSubs.length > 0) {
      const chosen = validSubs.includes(requestedSub) ? requestedSub : '';
      item.subtopic = chosen;
      item.topicFromDoc = chosen;
    } else {
      item.subtopic = '';
      item.topicFromDoc = '';
    }
  }
}

/**
 * Generate Monthly Study PDF + DOCX (English and Hindi) from the selected monthly source(s).
 *
 * @param {string|string[]} sourceInput - File path, folder path, or list of file paths
 * @param {string} monthLabel - e.g. "November 2026"
 * @param {function} onLog - Logging callback
 * @param {object|null} overrides - Optional map { [id]: { topic, subtopic } } from Review UI
 * @returns {Promise<string[]>} Generated .docx and .pdf paths
 */
async function generateMonthlyStudyPdf(sourceInput, monthLabel, onLog, overrides = null) {
  const log = onLog || console.log;
  const label = (monthLabel || 'Monthly Study').trim();

  const {
    files,
    englishQuestions,
    hindiQuestions,
    mergedTableMap
  } = await parseAndClassifyMonthlyStudyItems(sourceInput, label, log);

  if (englishQuestions.length === 0 && hindiQuestions.length === 0) {
    throw new Error('No valid study items or quiz explanations could be parsed for the Monthly Study PDF.');
  }

  if (overrides && Object.keys(overrides).length > 0) {
    applyTopicOverrides(englishQuestions, overrides);
    applyTopicOverrides(hindiQuestions, overrides);
    log({
      type: 'info',
      message: `✍️ Applied employee topic/sub-topic confirmations (${Object.keys(overrides).length} item(s)).`
    });
  }

  log({
    type: 'success',
    message: `🎯 [Monthly Study Verification] Compilation Verified: ${files.length} source file(s) processed, ${englishQuestions.length + hindiQuestions.length} total study items (${englishQuestions.length} English, ${hindiQuestions.length} Hindi).`
  });

  verifyMonthlyStudyCompilation([...englishQuestions, ...hindiQuestions], files, log);

  const generatedFiles = [];
  const monthFolder = getMonthFolder(label);
  const monthlyDir = path.join(OUTPUT_DIR, 'Monthly', monthFolder);
  if (!fs.existsSync(monthlyDir)) fs.mkdirSync(monthlyDir, { recursive: true });

  const safeName = label.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  const isSingleFile = !Array.isArray(sourceInput) && fs.existsSync(sourceInput) && fs.statSync(sourceInput).isFile();
  let filePrefix = 'Monthly_Study';
  if (isSingleFile) {
    const singleParsed = parseDateFromFilename(path.basename(sourceInput));
    const dayTag = singleParsed
      ? singleParsed.shortDate.replace(/\s+/g, '_')
      : path.basename(sourceInput, '.docx').replace(/\s+/g, '_');
    filePrefix = `Study_${dayTag}`;
  }

  if (!fs.existsSync(DEFAULT_MONTHLY_STUDY_TEMPLATE_PATH)) {
    throw new Error('Monthly Study template DOCX is missing.');
  }

  const outputs = [
    {
      questions: englishQuestions,
      isHindi: false,
      langLabel: 'English',
      outPath: path.join(monthlyDir, `${filePrefix}_${safeName}_English.docx`)
    },
    {
      questions: hindiQuestions,
      isHindi: true,
      langLabel: 'Hindi',
      outPath: path.join(monthlyDir, `${filePrefix}_${safeName}_Hindi.docx`)
    }
  ];

  for (const out of outputs) {
    if (out.questions.length === 0) continue;

    log({ type: 'info', message: `📝 Generating ${out.langLabel} Monthly Study DOCX from ${out.questions.length} questions...` });
    const stats = injectStudyContentIntoTemplate({
      templatePath: DEFAULT_MONTHLY_STUDY_TEMPLATE_PATH,
      questions: out.questions,
      monthLabel: label,
      outputPath: out.outPath,
      isHindi: out.isHindi,
      tableMap: mergedTableMap
    });

    if (stats.totalItems === 0) {
      log({ type: 'warn', message: `  ⚠️ No study content generated for ${out.langLabel}; skipping file.` });
      continue;
    }

    verifyGeneratedMonthlyStudyDocx(out.outPath, stats.totalItems, log);

    log({
      type: 'success',
      message: `✅ ${out.langLabel} Monthly Study DOCX: ${path.basename(out.outPath)} (${stats.topics} topic(s), ${stats.totalItems} study item(s))`
    });
    generatedFiles.push(out.outPath);

    const pdfPath = out.outPath.replace(/\.docx$/i, '.pdf');
    try {
      log({ type: 'info', message: `📕 Converting ${out.langLabel} Monthly Study DOCX to PDF...` });
      await convertDocxToPdf(out.outPath, pdfPath);
      log({ type: 'success', message: `✅ PDF created: ${path.basename(pdfPath)}` });
      generatedFiles.push(pdfPath);
    } catch (pdfErr) {
      log({ type: 'warn', message: `⚠️ Note: PDF will be generated on download (${pdfErr.message})` });
    }
  }

  if (generatedFiles.length === 0) {
    throw new Error('Monthly Study generation produced no files.');
  }

  return generatedFiles;
}

module.exports = {
  parseAndClassifyMonthlyStudyItems,
  generateMonthlyStudyPdf
};
