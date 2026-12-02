const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

/**
 * Converts a .docx file to a native .pdf using Microsoft Word COM via PowerShell
 * Preserves all layouts, graphics, borders, and margins exactly as rendered in Word.
 * 
 * @param {string} docxPath - Absolute or relative path to the .docx file
 * @param {string} [customPdfPath] - Optional custom destination path for the .pdf
 * @param {number} [optimizeFor=0] - 0 = wdExportOptimizeForPrint (full original crystal-clear image & logo resolution), 1 = wdExportOptimizeForOnScreen
 * @returns {Promise<string>} - Resolves with the absolute path of the converted .pdf
 */
async function convertDocxToPdf(docxPath, customPdfPath = null, optimizeFor = 0) {
  const resolvedDocx = path.resolve(docxPath);
  if (!fs.existsSync(resolvedDocx)) {
    throw new Error(`Source DOCX not found: ${resolvedDocx}`);
  }

  const resolvedPdf = customPdfPath
    ? path.resolve(customPdfPath)
    : resolvedDocx.replace(/\.docx$/i, '.pdf');

  // If PDF already exists and is newer than DOCX, we can return it directly
  if (fs.existsSync(resolvedPdf)) {
    const docxStat = fs.statSync(resolvedDocx);
    const pdfStat = fs.statSync(resolvedPdf);
    if (pdfStat.mtimeMs >= docxStat.mtimeMs && pdfStat.size > 0) {
      return resolvedPdf;
    }
  }

  const timeoutMs = 300000; // 5 minutes for large monthly DOCX files

  if (process.platform !== 'win32') {
    return convertWithLibreOffice(resolvedDocx, resolvedPdf, timeoutMs);
  }

  const scriptPath = path.join(__dirname, 'convert_to_pdf.ps1');
  const args = [
    '-NoProfile',
    '-ExecutionPolicy', 'Bypass',
    '-File', scriptPath,
    '-DocxPath', resolvedDocx,
    '-PdfPath', resolvedPdf,
    '-OptimizeFor', String(optimizeFor)
  ];

  return new Promise((resolve, reject) => {
    execFile('powershell.exe', args, { windowsHide: true, timeout: timeoutMs }, (error, stdout, stderr) => {
      if (error) {
        if (error.killed) {
          return reject(new Error(`PDF Conversion Error: Timed out after ${timeoutMs / 1000}s while converting ${path.basename(resolvedDocx)}`));
        }
        return reject(new Error(`PDF Conversion Error: ${stderr || error.message || stdout}`));
      }

      if (fs.existsSync(resolvedPdf) && fs.statSync(resolvedPdf).size > 0) {
        resolve(resolvedPdf);
      } else {
        reject(new Error(`PDF file was not created or is empty. Output: ${stdout}`));
      }
    });
  });
}

function findLibreOfficeBinary() {
  const candidates = ['soffice', 'libreoffice', '/usr/bin/soffice', '/usr/bin/libreoffice'];
  for (const bin of candidates) {
    if (!bin.includes('/') || fs.existsSync(bin)) {
      return bin;
    }
  }
  return 'soffice';
}

function convertWithLibreOffice(resolvedDocx, resolvedPdf, timeoutMs) {
  const outDir = path.dirname(resolvedPdf);
  fs.mkdirSync(outDir, { recursive: true });

  const expectedOut = path.join(outDir, path.basename(resolvedDocx).replace(/\.docx$/i, '.pdf'));
  const args = ['--headless', '--convert-to', 'pdf', '--outdir', outDir, resolvedDocx];
  const bin = findLibreOfficeBinary();

  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout: timeoutMs }, (error, stdout, stderr) => {
      if (error) {
        if (error.killed) {
          return reject(new Error(`LibreOffice PDF Conversion timed out after ${timeoutMs / 1000}s`));
        }
        if (error.code === 'ENOENT') {
          return reject(new Error('LibreOffice (soffice) is not installed. Make sure Render Runtime is set to Docker (using Dockerfile).'));
        }
        return reject(new Error(`LibreOffice PDF Conversion Error: ${stderr || error.message || stdout}`));
      }

      if (expectedOut !== resolvedPdf && fs.existsSync(expectedOut)) {
        fs.renameSync(expectedOut, resolvedPdf);
      }

      if (fs.existsSync(resolvedPdf) && fs.statSync(resolvedPdf).size > 0) {
        resolve(resolvedPdf);
      } else {
        reject(new Error(`LibreOffice PDF file was not created or is empty. Output: ${stdout}`));
      }
    });
  });
}

async function applyPageBorderOverlay(pdfPath) {
  if (process.platform === 'win32') return;
  const framePath = path.join(__dirname, '..', 'public', 'assets', 'modern', 'page_frame.png');
  if (!fs.existsSync(framePath) || !fs.existsSync(pdfPath)) return;

  const { PDFDocument, PDFName, PDFArray } = require('pdf-lib');
  const srcBytes = fs.readFileSync(pdfPath);
  const doc = await PDFDocument.load(srcBytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  if (pages.length <= 2) return;

  const frameBytes = fs.readFileSync(framePath);
  const borderImg = await doc.embedPng(frameBytes);

  for (let i = 0; i < pages.length; i++) {
    const isCoverOrPromo = i === 0 || i === 1;
    const isBackCover = i === pages.length - 1 && pages.length > 3;
    if (isCoverOrPromo || isBackCover) continue;

    const page = pages[i];
    const { width, height } = page.getSize();
    page.drawImage(borderImg, { x: 0, y: 0, width, height });

    // Move the newly appended border stream to index 0 so it renders behind page content
    const contents = page.node.get(PDFName.of('Contents'));
    if (contents instanceof PDFArray && contents.size() > 1) {
      const last = contents.get(contents.size() - 1);
      contents.remove(contents.size() - 1);
      contents.insert(0, last);
    }
  }

  const outBytes = await doc.save();
  fs.writeFileSync(pdfPath, outBytes);
}

module.exports = {
  convertDocxToPdf,
  applyPageBorderOverlay
};
