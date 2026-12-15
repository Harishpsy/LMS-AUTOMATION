const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
require('dotenv').config();
const { ensureAuthenticatedSession } = require('./auth');
const { parseArticleDocx } = require('./articleParser');

const STORAGE_PATH = path.join(__dirname, '..', 'storageState.json');

/**
 * Safely set CKEditor 5 HTML data on an editable element
 */
async function setCkEditorData(page, htmlContent, timeoutMs = 30000) {
  const startTime = Date.now();
  while (Date.now() - startTime < timeoutMs) {
    const success = await page.evaluate((html) => {
      const editables = document.querySelectorAll('.ck-content');
      if (editables && editables[0] && editables[0].ckeditorInstance) {
        editables[0].ckeditorInstance.setData(html || '');
        return true;
      }
      return false;
    }, htmlContent);

    if (success) return true;
    await page.waitForTimeout(400);
  }
  return false;
}

/**
 * Upload an Article to LMS Course 104
 * @param {Object} options
 * @param {string} options.docxPath - Path to the article .docx file
 * @param {boolean} options.headless - Run browser in headless mode
 * @param {Function} options.onProgress - Callback function for real-time progress events
 */
async function uploadArticleToLms(options = {}) {
  const {
    docxPath,
    htmlContent,
    title,
    totalArticles,
    headless = true,
    onProgress = (msg, pct, type) => console.log(`[${pct}%] ${type || 'INFO'}: ${msg}`)
  } = options;

  onProgress('Starting Article processing...', 5, 'info');

  let parsedArticle;
  if (htmlContent && title) {
    parsedArticle = {
      title,
      fullArticleHtml: htmlContent,
      totalArticles: totalArticles || 0
    };
    onProgress(`Using pasted article: "${parsedArticle.title}"`, 25, 'success');
  } else {
    if (!docxPath || !fs.existsSync(docxPath)) {
      throw new Error(`Article docx file not found: ${docxPath}`);
    }

    // 1. Parse Document
    onProgress('Parsing Article Word Document...', 15, 'info');
    parsedArticle = await parseArticleDocx(docxPath);
    onProgress(`Parsed article: "${parsedArticle.title}" with ${parsedArticle.totalArticles} news cards`, 25, 'success');
  }

  // 2. Launch Browser
  onProgress('Launching browser...', 35, 'info');
  const browser = await chromium.launch({
    headless,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });

  const context = await browser.newContext({
    storageState: STORAGE_PATH,
    viewport: { width: 1440, height: 900 }
  });

  const page = await context.newPage();

  try {
    const targetUrl = 'https://lms.careerscloud.in/courses/104/article/add';
    onProgress(`Navigating to Course 104 Add Article page...`, 45, 'info');
    await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 45000 });
    await page.waitForTimeout(1500);

    // Ensure session is active, auto-login if expired
    await ensureAuthenticatedSession(page, context, (msg) => onProgress(msg, 50, 'info'));

    // 4. Fill Article Title
    onProgress(`Setting Article Title: "${parsedArticle.title}"...`, 65, 'info');
    const titleInput = page.locator('input[name="title"]');
    await titleInput.waitFor({ state: 'visible', timeout: 15000 });
    await titleInput.fill(parsedArticle.title);

    // 5. Injected Styled Template into CKEditor
    onProgress('Injecting formatted HTML template into CKEditor...', 75, 'info');
    const editorReady = await setCkEditorData(page, parsedArticle.fullArticleHtml);
    if (!editorReady) {
      throw new Error('CKEditor instance not ready or failed to set content data.');
    }
    onProgress('CKEditor content updated successfully', 85, 'success');

    // 6. Select Status: Active
    try {
      const activeRadio = page.locator('input[name="is_active"][value="1"]').or(page.locator('label:has-text("Active") input'));
      if (await activeRadio.count() > 0) {
        await activeRadio.first().check({ force: true });
      }
    } catch (e) {
      console.warn('Status radio button check skipped:', e.message);
    }

    onProgress('Ready for final submission.', 95, 'info');
    
    // Take a screenshot before submit for verification
    const screenshotDir = path.join(__dirname, '..', 'screenshots');
    if (!fs.existsSync(screenshotDir)) fs.mkdirSync(screenshotDir, { recursive: true });
    const screenshotPath = path.join(screenshotDir, `article_pre_submit_${Date.now()}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });

    onProgress('Article draft / form filled successfully! Check screenshot.', 100, 'success');

    return {
      success: true,
      title: parsedArticle.title,
      totalArticles: parsedArticle.totalArticles,
      screenshotPath
    };
  } catch (error) {
    onProgress(`Error during article upload: ${error.message}`, 100, 'error');
    throw error;
  } finally {
    await browser.close();
  }
}

module.exports = {
  uploadArticleToLms,
  setCkEditorData
};
