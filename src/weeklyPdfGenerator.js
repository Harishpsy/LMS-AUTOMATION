/**
 * Weekly Topic-Wise Consolidated PDF & DOCX Generator Module
 * Consolidates Daily Quiz .docx files for a selected week into Topic-Wise English & Hindi DOCX/PDF files.
 */

const fs = require('fs');
const path = require('path');
const { convertDocxToPdf } = require('./docxToPdf');
const {
  injectQuestionsIntoWeeklyTemplate,
  injectWeeklyContentIntoTemplate,
  previewWeeklyBreakdown,
  isWeeklyContentDocx,
  DEFAULT_WEEKLY_TEMPLATE_PATH
} = require('./weeklyTemplateInjector');
const {
  parseDailySource,
  standardizeQuestions,
  detectContentLanguage,
  buildDocxFile,
  getMonthFolder,
  parseDateFromFilename,
  OUTPUT_DIR
} = require('./quizParser');
const { verifyQuizIntegrity } = require('./agents/questionVerifier');
const { verifyGeneratedMonthlyDocx } = require('./agents/monthlyOrderVerifier');

/**
 * Resolve and sort source .docx files from a folder path, single file path, or array of paths.
 */
function resolveWeeklyFiles(sourceInput) {
  let rawPaths = [];
  if (Array.isArray(sourceInput)) {
    rawPaths = sourceInput.filter(p => typeof p === 'string' && fs.existsSync(p) && p.endsWith('.docx') && !path.basename(p).startsWith('~$'));
  } else if (typeof sourceInput === 'string' && fs.existsSync(sourceInput)) {
    if (fs.statSync(sourceInput).isFile()) {
      rawPaths = [sourceInput];
    } else {
      rawPaths = fs.readdirSync(sourceInput)
        .filter(f => f.endsWith('.docx') && !f.startsWith('~$'))
        .map(f => path.join(sourceInput, f));
    }
  }

  return rawPaths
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
 * Generate Weekly Topic-Wise Quiz (creates English weekly from English files, Hindi weekly from Hindi files)
 */
async function generateWeeklyQuiz(sourceFolderPath, weekLabel, onLog, options = {}) {
  const log = onLog || console.log;
  const label = (weekLabel || 'Weekly Quiz').trim();
  const files = resolveWeeklyFiles(sourceFolderPath);
  const topicContentFiles = options.topicContentSource ? resolveWeeklyFiles(options.topicContentSource) : [];

  if (files.length === 0 && topicContentFiles.length === 0) {
    throw new Error('No .docx files found in ' + (Array.isArray(sourceFolderPath) ? sourceFolderPath.join(', ') : sourceFolderPath));
  }
  log({ type: 'info', message: `📁 Found ${files.length} HandWritten/Quiz file(s) and ${topicContentFiles.length} Topic Content file(s) for ${label}` });

  const englishQuestions = [];
  const hindiQuestions = [];
  const englishContentFiles = [];
  const hindiContentFiles = [];
  const mergedTableMap = {};

  for (let fileIdx = 0; fileIdx < files.length; fileIdx++) {
    const f = files[fileIdx];
    const fileBase = path.basename(f);
    const fileDate = parseDateFromFilename(fileBase);
    try {
      if (isWeeklyContentDocx(f)) {
        const isHiFile = /hindi|हिन्दी|हिंदी/i.test(fileBase);
        if (isHiFile) {
          hindiContentFiles.push(f);
          log({ type: 'info', message: `  → Detected [Hindi] Weekly/Daily Content in ${fileBase}` });
        } else {
          englishContentFiles.push(f);
          log({ type: 'info', message: `  → Detected [English] Weekly/Daily Content in ${fileBase}` });
        }
        continue;
      }

      const parsed = await parseDailySource(f);
      if (parsed.tableMap) {
        for (const [tblKey, tblXml] of Object.entries(parsed.tableMap)) {
          mergedTableMap[tblKey] = tblXml;
        }
      }
      const std = standardizeQuestions(parsed.questions, parsed.dateString, 'monthly').map(q => ({
        ...q,
        _sourceFile: fileBase,
        _sourceDay: fileDate ? fileDate.dayNumber : 0,
        _sourceMonth: fileDate ? fileDate.monthFolder : '',
        _sourceFileIndex: fileIdx
      }));

      const auditReport = verifyQuizIntegrity(f, std, log);
      if (!auditReport.passed) {
        log({
          type: 'warn',
          message: `  ⚠️ Integrity Warning in ${fileBase}: ${auditReport.anomalies.length} question anomalies detected!`
        });
      }

      const sampleText = std.slice(0, 5).map(q => `${q.questionText} ${q.explanation}`).join(' ');
      const lang = detectContentLanguage(std, sampleText);

      if (lang === 'hi') {
        hindiQuestions.push(...std);
        log({ type: 'info', message: `  → Parsed ${std.length} [Hindi] questions from ${fileBase}` });
      } else {
        englishQuestions.push(...std);
        log({ type: 'info', message: `  → Parsed ${std.length} [English] questions from ${fileBase}` });
      }
    } catch (e) {
      log({ type: 'warn', message: `  ⚠️ Skipped ${fileBase}: ${e.message}` });
    }
  }

  const totalVerified = englishQuestions.length + hindiQuestions.length;
  const totalContentFiles = englishContentFiles.length + hindiContentFiles.length + topicContentFiles.length;
  if (totalVerified === 0 && totalContentFiles === 0) {
    throw new Error('No valid questions or weekly content could be parsed from the selected source file(s).');
  }

  if (totalVerified > 0) {
    log({
      type: 'success',
      message: `🎯 Weekly Quiz Compilation Verified: ${files.length} source file(s) processed, ${totalVerified} total questions (${englishQuestions.length} English, ${hindiQuestions.length} Hindi).`
    });
  }
  if (totalContentFiles > 0) {
    log({
      type: 'success',
      message: `🎯 Weekly Content Compilation Ready: ${totalContentFiles} content file(s) (${englishContentFiles.length} English, ${hindiContentFiles.length} Hindi).`
    });
  }

  const generatedFiles = [];
  const monthFolder = getMonthFolder(label);
  const weeklyDir = path.join(OUTPUT_DIR, 'Weekly', monthFolder);
  if (!fs.existsSync(weeklyDir)) fs.mkdirSync(weeklyDir, { recursive: true });
  const safeName = label.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');

  const weeklyTemplate = fs.existsSync(DEFAULT_WEEKLY_TEMPLATE_PATH)
    ? DEFAULT_WEEKLY_TEMPLATE_PATH
    : null;

  const enTopicContentFiles = topicContentFiles.filter(f => !/hindi|हिन्दी|हिंदी/i.test(path.basename(f)));
  const hiTopicContentFiles = topicContentFiles.filter(f => /hindi|हिन्दी|हिंदी/i.test(path.basename(f)));

  const contentOutputs = [
    { files: englishContentFiles, topicFiles: enTopicContentFiles, isHindi: false, langLabel: 'English', outPath: path.join(weeklyDir, `Weekly_Content_${safeName}_English.docx`) },
    { files: hindiContentFiles, topicFiles: hiTopicContentFiles, isHindi: true, langLabel: 'Hindi', outPath: path.join(weeklyDir, `Weekly_Content_${safeName}_Hindi.docx`) }
  ];

  for (const out of contentOutputs) {
    if (out.files.length === 0 && out.topicFiles.length === 0) continue;
    log({ type: 'info', message: `📝 Consolidating ${out.langLabel} Weekly DOCX (${out.files.length} HandWritten, ${out.topicFiles.length} Topic Content)...` });
    const stats = injectWeeklyContentIntoTemplate({
      templatePath: weeklyTemplate,
      filePaths: out.files,
      topicContentFilePaths: out.topicFiles,
      weekLabel: label,
      outputPath: out.outPath,
      isHindi: out.isHindi,
      includeDetailedContent: false
    });
    log({
      type: 'success',
      message: `✅ ${out.langLabel} Weekly DOCX: ${path.basename(out.outPath)} (${stats.hwTopics} HandWritten topics: ${stats.hwTotal} items, ${stats.dcTopics} Topic Content topics: ${stats.dcTotal} items)`
    });
    log({
      type: 'weekly-breakdown',
      breakdown: {
        handwritten: { total: stats.hwTotal, topics: stats.hwBreakdown },
        topicContent: { total: stats.dcTotal, topics: stats.dcBreakdown }
      }
    });
    generatedFiles.push(out.outPath);

    const pdfPath = out.outPath.replace(/\.docx$/i, '.pdf');
    try {
      log({ type: 'info', message: `📕 Converting ${out.langLabel} Weekly Content DOCX to PDF...` });
      await convertDocxToPdf(out.outPath, pdfPath);
      log({ type: 'success', message: `✅ PDF created: ${path.basename(pdfPath)}` });
      generatedFiles.push(pdfPath);
    } catch (pdfErr) {
      log({ type: 'warn', message: `⚠️ Note: PDF will be generated on download (${pdfErr.message})` });
    }
  }

  const outputs = [
    {
      questions: englishQuestions,
      isHindi: false,
      langLabel: 'English',
      fallbackTitle: `Weekly Current Affairs Q&A – ${label}`,
      fallbackSubtitle: 'Weekly Topic-Wise Consolidated Edition',
      outPath: path.join(weeklyDir, `Weekly_TopicWise_${safeName}_English.docx`)
    },
    {
      questions: hindiQuestions,
      isHindi: true,
      langLabel: 'Hindi',
      fallbackTitle: `साप्ताहिक करेंट अफेयर्स प्रश्नोत्तरी – ${label}`,
      fallbackSubtitle: 'साप्ताहिक विषयवार संकलन (Weekly Topic-Wise Compilation)',
      outPath: path.join(weeklyDir, `Weekly_TopicWise_${safeName}_Hindi.docx`)
    }
  ];

  for (const out of outputs) {
    if (out.questions.length === 0) continue;

    log({ type: 'info', message: `📝 Generating ${out.langLabel} Weekly Topic-Wise DOCX (${out.questions.length} Qs)...` });
    const pdfPath = out.outPath.replace(/\.docx$/i, '.pdf');

    if (weeklyTemplate) {
      log({ type: 'info', message: `📝 Injecting into CareersCloud Weekly template: ${path.basename(weeklyTemplate)}...` });
      injectQuestionsIntoWeeklyTemplate({
        templatePath: weeklyTemplate,
        questions: out.questions,
        weekLabel: label,
        outputPath: out.outPath,
        isTopicWise: true,
        isHindi: out.isHindi,
        tableMap: mergedTableMap
      });
      verifyGeneratedMonthlyDocx(out.outPath, out.questions, log);
    } else {
      await buildDocxFile({
        title: out.fallbackTitle,
        subtitle: out.fallbackSubtitle,
        questions: out.questions,
        isTopicWise: true,
        outputPath: out.outPath
      });
    }

    log({ type: 'success', message: `✅ ${out.langLabel} Weekly DOCX: ${path.basename(out.outPath)}` });
    generatedFiles.push(out.outPath);

    try {
      log({ type: 'info', message: `📕 Converting ${out.langLabel} Weekly DOCX to PDF...` });
      await convertDocxToPdf(out.outPath, pdfPath);
      log({ type: 'success', message: `✅ PDF created: ${path.basename(pdfPath)}` });
      generatedFiles.push(pdfPath);
    } catch (pdfErr) {
      log({ type: 'warn', message: `⚠️ Note: PDF will be generated on download (${pdfErr.message})` });
    }
  }

  return generatedFiles;
}

function getWeeklyPreview(sourceFolderPath, options = {}) {
  const files = sourceFolderPath ? resolveWeeklyFiles(sourceFolderPath) : [];
  const topicContentFiles = options.topicContentSource ? resolveWeeklyFiles(options.topicContentSource) : [];
  const contentFiles = files.filter(f => isWeeklyContentDocx(f));
  const breakdown = previewWeeklyBreakdown({
    filePaths: contentFiles,
    topicContentFilePaths: topicContentFiles
  });
  return {
    sourceFileCount: files.length,
    topicContentFileCount: topicContentFiles.length,
    ...breakdown
  };
}

module.exports = {
  generateWeeklyQuiz,
  getWeeklyPreview
};
