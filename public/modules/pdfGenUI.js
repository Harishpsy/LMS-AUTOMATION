/**
 * PDF & Quiz Document Generator Client Module
 * Provides controls for generating Daily & Monthly Quiz PDF & DOCX files in English & Hindi
 */

import { appendLog } from './logger.js';
import { showError } from './error.js';

let pdfGenState = {
  dailySources: [],
  monthlySources: [],
  quizDocSources: [],
  currentGenerated: [],
  generated: { daily: [], monthly: [], parsed: [] },
  tempDailyUpload: null,
  tempMonthlyUpload: null
};

let getParsedDataFn = null;

export function setCurrentGenerated(files) {
  if (Array.isArray(files)) {
    pdfGenState.currentGenerated = files.filter(f => f && f.name && f.name.endsWith('.docx'));
    renderGeneratedFiles();
  }
}

let selectedUploadFile = null;
let selectedMonthlyUploadFiles = [];

export function clearTempUploads(mode = 'all') {
  if (mode === 'all' || mode === 'daily') {
    pdfGenState.tempDailyUpload = null;
    selectedUploadFile = null;
    const genInput = document.getElementById('genFileUploadInput');
    if (genInput) genInput.value = '';
    const genName = document.getElementById('genUploadedFileName');
    if (genName) {
      genName.textContent = '';
      genName.classList.add('hidden');
    }
    const btnUploadGen = document.getElementById('btnUploadAndGenerate');
    if (btnUploadGen) btnUploadGen.disabled = true;
  }

  if (mode === 'all' || mode === 'monthly') {
    pdfGenState.tempMonthlyUpload = null;
    selectedMonthlyUploadFiles = [];
    const monthlyInput = document.getElementById('monthlyFileUploadInput');
    if (monthlyInput) monthlyInput.value = '';
    const monthlyName = document.getElementById('monthlyUploadedFileName');
    if (monthlyName) {
      monthlyName.textContent = '';
      monthlyName.classList.add('hidden');
    }
    const btnMonthlyUploadGen = document.getElementById('btnMonthlyUploadAndGenerate');
    if (btnMonthlyUploadGen) btnMonthlyUploadGen.disabled = true;
  }

  renderPdfSources();
}

export function initPdfGenerator(options = {}) {
  getParsedDataFn = options.getParsedData || null;

  const btnGenerateDaily = document.getElementById('btnGenerateDailyDoc');
  const btnGenerateMonthly = document.getElementById('btnGenerateMonthlyDoc');
  const btnRefreshPdfList = document.getElementById('btnRefreshPdfList');
  const btnExportParsedPdf = document.getElementById('btnExportParsedPdf');

  if (btnGenerateDaily) {
    btnGenerateDaily.addEventListener('click', () => onGenerateDaily());
  }

  const btnGenerateModern = document.getElementById('btnGenerateModernPdf');
  if (btnGenerateModern) {
    btnGenerateModern.addEventListener('click', () => onGenerateModernPdf());
  }

  if (btnGenerateMonthly) {
    btnGenerateMonthly.addEventListener('click', () => onGenerateMonthly());
  }

  if (btnRefreshPdfList) {
    btnRefreshPdfList.addEventListener('click', loadPdfGenFiles);
  }

  if (btnExportParsedPdf) {
    btnExportParsedPdf.addEventListener('click', onExportParsed);
  }

  initDailyBanners();

  // ── Source Tabs (Workspace Folder vs Upload from Computer) ──
  const tabGenFolder = document.getElementById('tabGenFolder');
  const tabGenUpload = document.getElementById('tabGenUpload');
  const panelGenFolder = document.getElementById('panelGenFolder');
  const panelGenUpload = document.getElementById('panelGenUpload');

  if (tabGenFolder && tabGenUpload) {
    tabGenFolder.addEventListener('click', () => {
      tabGenFolder.classList.add('active');
      tabGenUpload.classList.remove('active');
      panelGenFolder?.classList.remove('hidden');
      panelGenUpload?.classList.add('hidden');
    });

    tabGenUpload.addEventListener('click', () => {
      tabGenUpload.classList.add('active');
      tabGenFolder.classList.remove('active');
      panelGenUpload?.classList.remove('hidden');
      panelGenFolder?.classList.add('hidden');
    });
  }

  // ── Quick Upload in Workspace Tab ──
  const btnQuickUpload = document.getElementById('btnQuickUpload');
  const quickFileInput = document.getElementById('quickFileInput');
  if (btnQuickUpload && quickFileInput) {
    btnQuickUpload.addEventListener('click', () => quickFileInput.click());
    quickFileInput.addEventListener('change', async () => {
      const file = quickFileInput.files && quickFileInput.files[0];
      if (file) {
        btnQuickUpload.disabled = true;
        btnQuickUpload.innerText = '⏳ Uploading...';
        try {
          await uploadSourceFile(file, { autoSelect: true });
        } catch (err) {
          showError('Upload Failed', err.message);
        } finally {
          btnQuickUpload.disabled = false;
          btnQuickUpload.innerText = '📤 Upload .docx';
          quickFileInput.value = '';
        }
      }
    });
  }

  // ── Monthly Source Tabs (Workspace Files vs Upload Monthly .docx) ──
  const tabMonthlyFolder = document.getElementById('tabMonthlyFolder');
  const tabMonthlyUpload = document.getElementById('tabMonthlyUpload');
  const panelMonthlyFolder = document.getElementById('panelMonthlyFolder');
  const panelMonthlyUpload = document.getElementById('panelMonthlyUpload');

  if (tabMonthlyFolder && tabMonthlyUpload) {
    tabMonthlyFolder.addEventListener('click', () => {
      tabMonthlyFolder.classList.add('active');
      tabMonthlyUpload.classList.remove('active');
      panelMonthlyFolder?.classList.remove('hidden');
      panelMonthlyUpload?.classList.add('hidden');
    });

    tabMonthlyUpload.addEventListener('click', () => {
      tabMonthlyUpload.classList.add('active');
      tabMonthlyFolder.classList.remove('active');
      panelMonthlyUpload?.classList.remove('hidden');
      panelMonthlyFolder?.classList.add('hidden');
    });
  }

  // ── Quick Monthly Upload in Workspace Tab ──
  const btnQuickMonthlyUpload = document.getElementById('btnQuickMonthlyUpload');
  const quickMonthlyFileInput = document.getElementById('quickMonthlyFileInput');
  if (btnQuickMonthlyUpload && quickMonthlyFileInput) {
    btnQuickMonthlyUpload.addEventListener('click', () => quickMonthlyFileInput.click());
    quickMonthlyFileInput.addEventListener('change', async () => {
      const files = quickMonthlyFileInput.files;
      if (files && files.length > 0) {
        btnQuickMonthlyUpload.disabled = true;
        btnQuickMonthlyUpload.innerText = '⏳ Uploading...';
        try {
          const monthInput = document.getElementById('monthlyLabelInput');
          const monthLabel = (monthInput && monthInput.value.trim()) || 'November 2026';
          await uploadMonthlyFiles(files, { autoSelect: true, monthLabel });
        } catch (err) {
          showError('Monthly Upload Failed', err.message);
        } finally {
          btnQuickMonthlyUpload.disabled = false;
          btnQuickMonthlyUpload.innerText = '📤 Upload Monthly .docx';
          quickMonthlyFileInput.value = '';
        }
      }
    });
  }

  // ── Monthly Drag & Drop / Browse Upload in Upload Tab ──
  function handleMonthlyFiles(files) {
    if (!files || files.length === 0) return;
    const docxList = Array.from(files).filter(f => f.name.endsWith('.docx'));
    if (docxList.length === 0) {
      alert('Please select valid .docx file(s).');
      return;
    }
    selectedMonthlyUploadFiles = docxList;
    const monthlyUploadedFileName = document.getElementById('monthlyUploadedFileName');
    const btnMonthlyUploadAndGenerate = document.getElementById('btnMonthlyUploadAndGenerate');
    if (monthlyUploadedFileName) {
      if (docxList.length === 1) {
        monthlyUploadedFileName.textContent = `📄 ${docxList[0].name} (${Math.round(docxList[0].size / 1024)} KB)`;
      } else {
        monthlyUploadedFileName.textContent = `📄 ${docxList.length} files selected: ${docxList.map(f => f.name).join(', ')}`;
      }
      monthlyUploadedFileName.classList.remove('hidden');
    }
    if (btnMonthlyUploadAndGenerate) {
      btnMonthlyUploadAndGenerate.disabled = false;
    }
    appendLog(`📁 ${docxList.length} Monthly source file(s) selected`, 'info');
  }

  const monthlyDropZone = document.getElementById('monthlyDropZone');
  const monthlyFileUploadInput = document.getElementById('monthlyFileUploadInput');
  const btnBrowseMonthlyFile = document.getElementById('btnBrowseMonthlyFile');
  const btnMonthlyUploadAndGenerate = document.getElementById('btnMonthlyUploadAndGenerate');

  if (btnBrowseMonthlyFile && monthlyFileUploadInput) {
    btnBrowseMonthlyFile.addEventListener('click', () => monthlyFileUploadInput.click());
    monthlyFileUploadInput.addEventListener('change', () => {
      handleMonthlyFiles(monthlyFileUploadInput.files);
    });
  }

  if (monthlyDropZone) {
    ['dragenter', 'dragover'].forEach(evt => {
      monthlyDropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        monthlyDropZone.classList.add('drag-over');
      });
    });
    ['dragleave', 'drop'].forEach(evt => {
      monthlyDropZone.addEventListener(evt, () => monthlyDropZone.classList.remove('drag-over'));
    });
    monthlyDropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      handleMonthlyFiles(e.dataTransfer.files);
    });
  }

  if (btnMonthlyUploadAndGenerate) {
    btnMonthlyUploadAndGenerate.addEventListener('click', async () => {
      if (!selectedMonthlyUploadFiles || selectedMonthlyUploadFiles.length === 0) return;
      btnMonthlyUploadAndGenerate.disabled = true;
      btnMonthlyUploadAndGenerate.innerText = '⏳ Uploading & Generating...';
      try {
        const monthUploadInput = document.getElementById('monthlyUploadLabelInput');
        const monthLabel = (monthUploadInput && monthUploadInput.value.trim()) || 'November 2026';
        const uploadResult = await uploadMonthlyFiles(selectedMonthlyUploadFiles, { autoSelect: true, monthLabel });
        // Switch back to folder tab
        tabMonthlyFolder?.click();
        const targetPath = (selectedMonthlyUploadFiles && selectedMonthlyUploadFiles.length > 1)
          ? (uploadResult?.folder || 'Uploaded Documents/Monthly')
          : (uploadResult?.path || 'Uploaded Documents/Monthly');
        await onGenerateMonthly(targetPath, monthLabel);
      } catch (err) {
        showError('Monthly Upload & Generate Failed', err.message);
      } finally {
        btnMonthlyUploadAndGenerate.disabled = false;
        btnMonthlyUploadAndGenerate.innerText = '📚 Upload & Generate Monthly Quiz (DOCX)';
      }
    });
  }

  // ── Drag & Drop / Browse Upload in Upload Tab ──
  const genDropZone = document.getElementById('genDropZone');
  const genFileUploadInput = document.getElementById('genFileUploadInput');
  const btnBrowseGenFile = document.getElementById('btnBrowseGenFile');
  const genUploadedFileName = document.getElementById('genUploadedFileName');
  const btnUploadAndGenerate = document.getElementById('btnUploadAndGenerate');

  function handleGenFile(file) {
    if (!file || !file.name.endsWith('.docx')) {
      alert('Please select a valid .docx file.');
      return;
    }
    selectedUploadFile = file;
    if (genUploadedFileName) {
      genUploadedFileName.textContent = `📄 ${file.name} (${Math.round(file.size / 1024)} KB)`;
      genUploadedFileName.classList.remove('hidden');
    }
    if (btnUploadAndGenerate) {
      btnUploadAndGenerate.disabled = false;
    }
    appendLog(`📁 Source file selected: "${file.name}"`, 'info');
  }

  if (btnBrowseGenFile && genFileUploadInput) {
    btnBrowseGenFile.addEventListener('click', () => genFileUploadInput.click());
    genFileUploadInput.addEventListener('change', () => {
      const file = genFileUploadInput.files && genFileUploadInput.files[0];
      if (file) handleGenFile(file);
    });
  }

  if (genDropZone) {
    ['dragenter', 'dragover'].forEach(evt => {
      genDropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        genDropZone.classList.add('drag-over');
      });
    });
    ['dragleave', 'drop'].forEach(evt => {
      genDropZone.addEventListener(evt, () => genDropZone.classList.remove('drag-over'));
    });
    genDropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      const file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleGenFile(file);
    });
  }

  if (btnUploadAndGenerate) {
    btnUploadAndGenerate.addEventListener('click', async () => {
      if (!selectedUploadFile) return;
      btnUploadAndGenerate.disabled = true;
      btnUploadAndGenerate.innerText = '⏳ Uploading & Generating...';
      try {
        const uploadResult = await uploadSourceFile(selectedUploadFile, { autoSelect: true });
        if (uploadResult && uploadResult.path) {
          // Switch back to folder view tab
          tabGenFolder?.click();
          await onGenerateDaily(uploadResult.path);
        }
      } catch (err) {
        showError('Upload & Generate Failed', err.message);
      } finally {
        btnUploadAndGenerate.disabled = false;
        btnUploadAndGenerate.innerText = '⚡ Upload & Generate Daily Quiz (DOCX)';
      }
    });
  }

  // Load initial list
  loadPdfGenFiles();
}

/**
 * Upload a source docx file temporarily (auto-removed after generation)
 */
export async function uploadSourceFile(file, { autoSelect = true } = {}) {
  appendLog(`📤 Uploading "${file.name}" (temporary — will auto-remove after generate)...`, 'info');
  const formData = new FormData();
  formData.append('docxFile', file);

  const res = await fetch('/api/pdf-gen/upload?folder=daily', {
    method: 'POST',
    body: formData
  });

  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Failed to upload source file');

  pdfGenState.tempDailyUpload = {
    name: result.name,
    path: result.path,
    size: result.files?.[0]?.size || file.size,
    isTemp: true
  };

  appendLog(`✅ "${result.name}" ready! Click Generate to process (original will be removed afterward).`, 'success');
  await loadPdfGenFiles();

  if (autoSelect) {
    const select = document.getElementById('pdfSourceSelect');
    if (select) {
      select.value = result.path;
    }
  }

  return result;
}

/**
 * Upload source docx file(s) temporarily for Monthly generation (auto-removed after generation)
 */
export async function uploadMonthlyFiles(files, { autoSelect = true, monthLabel = '' } = {}) {
  const fileArray = Array.isArray(files) ? files : Array.from(files || []);
  if (fileArray.length === 0) return null;

  const monthParam = monthLabel ? `&month=${encodeURIComponent(monthLabel)}` : '';
  appendLog(`📤 Uploading ${fileArray.length} file(s) (temporary — will auto-remove after generate)...`, 'info');
  const formData = new FormData();
  fileArray.forEach(f => formData.append('docxFiles', f));

  const res = await fetch(`/api/pdf-gen/upload?folder=monthly${monthParam}`, {
    method: 'POST',
    body: formData
  });

  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Failed to upload monthly file(s)');

  const targetVal = (fileArray.length === 1 && result.path) ? result.path : (result.folderPath || result.folder || result.path);
  const displayName = fileArray.length === 1 ? fileArray[0].name : `${fileArray.length} uploaded files`;

  pdfGenState.tempMonthlyUpload = {
    name: displayName,
    path: targetVal,
    files: result.files || [],
    monthLabel: result.monthLabel || monthLabel,
    count: fileArray.length,
    isTemp: true
  };

  const countStr = fileArray.length === 1 ? `"${fileArray[0].name}"` : `${fileArray.length} files`;
  const dateStr = result.date ? ` (Date: ${result.date})` : '';
  appendLog(`✅ ${countStr}${dateStr} ready! Click Generate to compile (originals will be removed afterward).`, 'success');

  await loadPdfGenFiles();

  if (autoSelect) {
    const monthlySelect = document.getElementById('monthlySourceSelect');
    if (monthlySelect) {
      const matchedOpt = Array.from(monthlySelect.options).find(o => o.value === targetVal);
      if (matchedOpt) {
        monthlySelect.value = matchedOpt.value;
        monthlySelect.dispatchEvent(new Event('change'));
      }
    }
  }

  return result;
}

/**
 * Fetch available source files and generated files from backend
 */
export async function loadPdfGenFiles() {
  try {
    const res = await fetch('/api/pdf-gen/files');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const prevTempDaily = pdfGenState.tempDailyUpload || null;
    const prevTempMonthly = pdfGenState.tempMonthlyUpload || null;
    pdfGenState = {
      ...data,
      tempDailyUpload: prevTempDaily,
      tempMonthlyUpload: prevTempMonthly
    };
    renderPdfSources();
    renderGeneratedFiles();
  } catch (err) {
    console.error('Failed to load pdf-gen files:', err);
  }
}

function renderPdfSources() {
  const select = document.getElementById('pdfSourceSelect');
  if (select) {
    const prevVal = select.value;
    select.innerHTML = '';

    if (pdfGenState.tempDailyUpload && pdfGenState.tempDailyUpload.path) {
      const optGroupTemp = document.createElement('optgroup');
      optGroupTemp.label = '⚡ Uploaded (Auto-removed after generate)';
      const optTemp = document.createElement('option');
      optTemp.value = pdfGenState.tempDailyUpload.path;
      optTemp.textContent = `📄 ${pdfGenState.tempDailyUpload.name}`;
      optGroupTemp.appendChild(optTemp);
      select.appendChild(optGroupTemp);
    }

    const optGroupDaily = document.createElement('optgroup');
    optGroupDaily.label = '📁 Daily PDF Folder';
    (pdfGenState.dailySources || []).forEach(f => {
      const opt = document.createElement('option');
      opt.value = f.path;
      opt.textContent = `Daily PDF / ${f.name}`;
      optGroupDaily.appendChild(opt);
    });
    select.appendChild(optGroupDaily);

    const optGroupQuiz = document.createElement('optgroup');
    optGroupQuiz.label = '📁 Quiz Document Folder';
    (pdfGenState.quizDocSources || []).forEach(f => {
      const opt = document.createElement('option');
      opt.value = f.path;
      opt.textContent = `Quiz Document / ${f.name}`;
      optGroupQuiz.appendChild(opt);
    });
    select.appendChild(optGroupQuiz);

    if (pdfGenState.tempDailyUpload && pdfGenState.tempDailyUpload.path) {
      select.value = pdfGenState.tempDailyUpload.path;
    } else if (prevVal && Array.from(select.options).some(o => o.value === prevVal)) {
      select.value = prevVal;
    }
  }

  const monthlySelect = document.getElementById('monthlySourceSelect');
  if (monthlySelect) {
    const prevVal = monthlySelect.value;
    monthlySelect.innerHTML = '';

    if (pdfGenState.tempMonthlyUpload && pdfGenState.tempMonthlyUpload.path) {
      const tempM = pdfGenState.tempMonthlyUpload;
      const optGroupTemp = document.createElement('optgroup');
      optGroupTemp.label = '⚡ Uploaded (Auto-removed after generate)';
      const optTemp = document.createElement('option');
      optTemp.value = tempM.path;
      optTemp.dataset.type = 'temp-upload';
      optTemp.dataset.monthLabel = tempM.monthLabel || '';
      optTemp.dataset.displayDate = tempM.name;
      optTemp.dataset.fileName = tempM.name;
      optTemp.dataset.count = String(tempM.count || 1);
      optTemp.textContent = `⚡ ${tempM.name} (${tempM.count || 1} file${(tempM.count || 1) > 1 ? 's' : ''})`;
      optGroupTemp.appendChild(optTemp);
      monthlySelect.appendChild(optGroupTemp);
    }

    const dailyCount = (pdfGenState.dailySources || []).length;

    // 1. Month-Specific Groups separated by Month & Date
    if (pdfGenState.monthlyGroups && pdfGenState.monthlyGroups.length > 0) {
      pdfGenState.monthlyGroups.forEach(g => {
        const optGroup = document.createElement('optgroup');
        const qCount = g.totalQuestions || (g.count * 30);
        optGroup.label = `📅 ${g.label} (${g.count} files – ${qCount} Questions)`;

        // Option A: Consolidate entire month
        const optG = document.createElement('option');
        optG.value = g.path;
        optG.dataset.type = 'month-folder';
        optG.dataset.monthLabel = g.label;
        optG.textContent = `📁 Consolidate All ${g.label} (${g.count} files – ${qCount} Qs)`;
        optGroup.appendChild(optG);

        // Option B: Individual files separated by date
        if (Array.isArray(g.files) && g.files.length > 0) {
          g.files.forEach(f => {
            const optF = document.createElement('option');
            optF.value = f.path;
            optF.dataset.type = 'single-file';
            optF.dataset.monthLabel = g.label;
            optF.dataset.displayDate = f.displayDate || f.name;
            optF.dataset.fileName = f.name;
            const dateLabel = f.displayDate ? `🗓️ ${f.displayDate}` : `📄 ${f.name}`;
            optF.textContent = `  ${dateLabel} (${f.name})`;
            optGroup.appendChild(optF);
          });
        }

        monthlySelect.appendChild(optGroup);
      });
    }

    // 2. Daily Uploads group with separate date options
    const dailyGroup = document.createElement('optgroup');
    dailyGroup.label = `📁 Daily Uploads (${dailyCount} files)`;
    const optDailyAll = document.createElement('option');
    optDailyAll.value = 'daily-all';
    optDailyAll.dataset.type = 'daily-all';
    optDailyAll.textContent = `📁 Consolidate all files in Daily Uploads (${dailyCount} files)`;
    dailyGroup.appendChild(optDailyAll);

    if (Array.isArray(pdfGenState.dailySources) && pdfGenState.dailySources.length > 0) {
      pdfGenState.dailySources.forEach(f => {
        const optDF = document.createElement('option');
        optDF.value = f.path;
        optDF.dataset.type = 'single-file';
        optDF.dataset.monthLabel = f.monthLabel || '';
        optDF.dataset.displayDate = f.displayDate || f.name;
        optDF.dataset.fileName = f.name;
        const dateLabel = f.displayDate ? `🗓️ ${f.displayDate}` : `📄 ${f.name}`;
        optDF.textContent = `  ${dateLabel} (${f.name})`;
        dailyGroup.appendChild(optDF);
      });
    }
    monthlySelect.appendChild(dailyGroup);

    // Restore previous selection if still valid, or default to temp upload / first month consolidation
    if (pdfGenState.tempMonthlyUpload && pdfGenState.tempMonthlyUpload.path) {
      monthlySelect.value = pdfGenState.tempMonthlyUpload.path;
    } else if (prevVal && Array.from(monthlySelect.options).some(o => o.value === prevVal)) {
      monthlySelect.value = prevVal;
    } else if (pdfGenState.monthlyGroups && pdfGenState.monthlyGroups.length > 0) {
      monthlySelect.value = pdfGenState.monthlyGroups[0].path;
    } else {
      monthlySelect.value = 'daily-all';
    }

    // Attach change listener once if not attached
    if (!monthlySelect.__hasChangeListener) {
      monthlySelect.__hasChangeListener = true;
      monthlySelect.addEventListener('change', () => {
        const selectedOpt = monthlySelect.options[monthlySelect.selectedIndex];
        if (!selectedOpt) return;
        const monthInput = document.getElementById('monthlyLabelInput');
        if (selectedOpt.dataset.monthLabel && monthInput) {
          monthInput.value = selectedOpt.dataset.monthLabel;
        }
        const btnGen = document.getElementById('btnGenerateMonthlyDoc');
        if (btnGen) {
          if (selectedOpt.dataset.type === 'single-file') {
            btnGen.innerHTML = `⚡ Generate Quiz for ${selectedOpt.dataset.displayDate || 'this Date'} (DOCX)`;
          } else {
            btnGen.innerHTML = '📚 Generate Monthly Topic-Wise (DOCX)';
          }
        }
      });
    }

    // Immediately trigger change to sync Month & Year Label input with active month
    monthlySelect.dispatchEvent(new Event('change'));

    // Render the expandable tree dropdown (month-only by default; click > expands files)
    renderMonthlyTreeDropdown();
  }
}

/**
 * Expandable Tree Dropdown for Monthly Source:
 * Shows only the month row (e.g. October 2026 >). Clicking [>] expands all files in that month.
 */
function renderMonthlyTreeDropdown() {
  const trigger = document.getElementById('monthlyDropdownTrigger');
  const menu = document.getElementById('monthlyDropdownMenu');
  const selectedTextEl = document.getElementById('monthlySelectedText');
  const chevron = document.getElementById('monthlyTriggerChevron');
  const monthlySelect = document.getElementById('monthlySourceSelect');
  if (!trigger || !menu || !monthlySelect) return;

  menu.innerHTML = '';

  const groups = pdfGenState.monthlyGroups || [];
  const dailyCount = (pdfGenState.dailySources || []).length;

  function syncTriggerText() {
    const selOpt = monthlySelect.options[monthlySelect.selectedIndex];
    if (!selOpt || !selectedTextEl) return;

    if (selOpt.dataset.type === 'temp-upload') {
      const count = parseInt(selOpt.dataset.count || '1', 10);
      selectedTextEl.innerHTML = `
        <span style="font-weight: 700; color: #34d399;">⚡ ${escapeHtml(selOpt.dataset.fileName || 'Uploaded File')}</span>
        <span style="font-size: 11px; font-weight: 700; background: rgba(16,185,129,0.18); color: #34d399; border: 1px solid rgba(16,185,129,0.35); padding: 2px 8px; border-radius: 12px; margin-left: 6px; white-space: nowrap; flex-shrink: 0;">
          ${count} file${count > 1 ? 's' : ''} · Temp
        </span>
      `;
    } else if (selOpt.dataset.type === 'month-folder') {
      const g = groups.find(grp => grp.path === selOpt.value);
      const count = g ? g.count : (selOpt.dataset.count || '');
      const qCount = g ? (g.totalQuestions || g.count * 30) : '';
      selectedTextEl.innerHTML = `
        <span style="font-weight: 700;">📁 ${escapeHtml(selOpt.dataset.monthLabel || selOpt.textContent)}</span>
        <span style="font-size: 11px; font-weight: 700; background: rgba(139,92,246,0.22); color: var(--accent-purple, #a855f7); border: 1px solid rgba(139,92,246,0.4); padding: 2px 8px; border-radius: 12px; margin-left: 6px; white-space: nowrap; flex-shrink: 0;">
          ${count} files · ${qCount} Qs
        </span>
      `;
    } else if (selOpt.value === 'daily-all') {
      const qCount = dailyCount * 30;
      selectedTextEl.innerHTML = `
        <span style="font-weight: 700;">📁 Daily Uploads</span>
        <span style="font-size: 11px; font-weight: 700; background: rgba(37,99,235,0.2); color: #60a5fa; border: 1px solid rgba(37,99,235,0.35); padding: 2px 8px; border-radius: 12px; margin-left: 6px; white-space: nowrap; flex-shrink: 0;">
          ${dailyCount} files · ${qCount} Qs
        </span>
      `;
    } else if (selOpt.dataset.type === 'single-file') {
      const dLabel = selOpt.dataset.displayDate || selOpt.dataset.fileName || 'Selected Date';
      selectedTextEl.innerHTML = `
        <span style="font-weight: 600;">🗓️ ${escapeHtml(dLabel)}</span>
        <span style="font-size: 11px; font-weight: 700; background: rgba(16,185,129,0.18); color: #34d399; border: 1px solid rgba(16,185,129,0.35); padding: 2px 6px; border-radius: 10px; margin-left: 6px; white-space: nowrap; flex-shrink: 0;">
          30 Qs
        </span>
      `;
    } else {
      selectedTextEl.textContent = selOpt.textContent.trim();
    }
  }

  // Helper functions for opening / closing
  function openDropdown() {
    menu.classList.remove('hidden');
    trigger.setAttribute('aria-expanded', 'true');
    if (chevron) chevron.style.transform = 'rotate(180deg)';
  }

  function closeDropdown() {
    menu.classList.add('hidden');
    trigger.setAttribute('aria-expanded', 'false');
    if (chevron) chevron.style.transform = 'rotate(0deg)';
  }

  function toggleDropdown() {
    if (menu.classList.contains('hidden')) {
      openDropdown();
    } else {
      closeDropdown();
    }
  }

  // 0. Temporary Uploaded Monthly File(s)
  if (pdfGenState.tempMonthlyUpload && pdfGenState.tempMonthlyUpload.path) {
    const tempM = pdfGenState.tempMonthlyUpload;
    const tempRow = document.createElement('div');
    tempRow.className = 'tree-month-row';
    if (monthlySelect.value === tempM.path) tempRow.classList.add('selected');
    tempRow.style.borderLeft = '3px solid #10b981';
    tempRow.innerHTML = `
      <div style="flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 8px; overflow: hidden;">
        <span style="font-weight: 700; font-size: 13px; color: #34d399; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
          ⚡ ${escapeHtml(tempM.name)}
        </span>
        <span style="font-size: 10px; font-weight: 700; background: rgba(16,185,129,0.18); color: #34d399; border: 1px solid rgba(16,185,129,0.35); padding: 2px 8px; border-radius: 10px; white-space: nowrap; flex-shrink: 0;">
          ${tempM.count || 1} file${(tempM.count || 1) > 1 ? 's' : ''} · Auto-clean
        </span>
      </div>
    `;
    tempRow.addEventListener('click', () => {
      monthlySelect.value = tempM.path;
      monthlySelect.dispatchEvent(new Event('change'));
      syncTriggerText();
      closeDropdown();
    });
    menu.appendChild(tempRow);
  }

  // 1. Month Groups (e.g. October 2026, November 2026)
  groups.forEach(g => {
    const qCount = g.totalQuestions || (g.count * 30);
    const groupWrap = document.createElement('div');
    groupWrap.className = 'tree-group';

    // Header Row: Month title + distinct count/question badge + expand icon [▶]
    const headerRow = document.createElement('div');
    headerRow.className = 'tree-month-row';
    if (monthlySelect.value === g.path) headerRow.classList.add('selected');

    const selectMonthBtn = document.createElement('div');
    selectMonthBtn.style.cssText = 'flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 8px; overflow: hidden; cursor: pointer; padding-right: 4px;';
    selectMonthBtn.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px; overflow: hidden;">
        <span style="font-size: 15px;">📁</span>
        <span style="font-weight: 700; font-size: 13px; color: var(--text-main); white-space: nowrap;">
          ${escapeHtml(g.label)}
        </span>
      </div>
      <span style="font-size: 11px; font-weight: 700; background: rgba(139,92,246,0.22); color: var(--accent-purple, #a855f7); border: 1px solid rgba(139,92,246,0.4); padding: 2px 8px; border-radius: 12px; white-space: nowrap; flex-shrink: 0;">
        ${g.count} files · ${qCount} Qs
      </span>
    `;
    selectMonthBtn.addEventListener('click', () => {
      monthlySelect.value = g.path;
      monthlySelect.dispatchEvent(new Event('change'));
      syncTriggerText();
      closeDropdown();
    });

    // Expand icon button: clicking it reveals all files for this month
    const expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.className = 'tree-expand-btn';
    expandBtn.title = `Click to view all ${g.count} files in ${g.label}`;
    expandBtn.innerHTML = '▶';

    const subList = document.createElement('div');
    subList.className = 'tree-sub-list hidden';
    subList.id = `treeSub-${g.folder}`;

    expandBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isHidden = subList.classList.contains('hidden');
      if (isHidden) {
        subList.classList.remove('hidden');
        expandBtn.innerHTML = '▼';
        expandBtn.classList.add('expanded');
      } else {
        subList.classList.add('hidden');
        expandBtn.innerHTML = '▶';
        expandBtn.classList.remove('expanded');
      }
    });

    headerRow.appendChild(selectMonthBtn);
    headerRow.appendChild(expandBtn);
    groupWrap.appendChild(headerRow);

    // Populate individual files inside subList (collapsed by default)
    if (Array.isArray(g.files) && g.files.length > 0) {
      g.files.forEach(f => {
        const fileRow = document.createElement('div');
        fileRow.className = 'tree-file-row';
        if (monthlySelect.value === f.path) fileRow.classList.add('selected');
        const dLabel = f.displayDate ? escapeHtml(f.displayDate) : escapeHtml(f.name);
        fileRow.innerHTML = `
          <span>🗓️</span>
          <span style="flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
            <strong>${dLabel}</strong> <span style="font-size: 11px; opacity: 0.75;">(${escapeHtml(f.name)})</span>
          </span>
          <span style="font-size: 10px; font-weight: 700; background: rgba(16,185,129,0.15); color: #34d399; padding: 1px 6px; border-radius: 8px; flex-shrink: 0;">
            30 Qs
          </span>
        `;
        fileRow.addEventListener('click', () => {
          monthlySelect.value = f.path;
          monthlySelect.dispatchEvent(new Event('change'));
          syncTriggerText();
          closeDropdown();
        });
        subList.appendChild(fileRow);
      });
    }

    groupWrap.appendChild(subList);
    menu.appendChild(groupWrap);
  });

  // 2. Daily Uploads Group
  const dailyWrap = document.createElement('div');
  dailyWrap.className = 'tree-group';

  const dailyHeader = document.createElement('div');
  dailyHeader.className = 'tree-month-row';
  if (monthlySelect.value === 'daily-all') dailyHeader.classList.add('selected');

  const selectDailyBtn = document.createElement('div');
  selectDailyBtn.style.cssText = 'flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 8px; overflow: hidden; cursor: pointer; padding-right: 4px;';
  selectDailyBtn.innerHTML = `
    <div style="display: flex; align-items: center; gap: 8px; overflow: hidden;">
      <span style="font-size: 15px;">📁</span>
      <span style="font-weight: 700; font-size: 13px; color: var(--text-main); white-space: nowrap;">
        Daily Uploads
      </span>
    </div>
    <span style="font-size: 11px; font-weight: 700; background: rgba(37,99,235,0.2); color: #60a5fa; border: 1px solid rgba(37,99,235,0.35); padding: 2px 8px; border-radius: 12px; white-space: nowrap; flex-shrink: 0;">
      ${dailyCount} files · ${dailyCount * 30} Qs
    </span>
  `;
  selectDailyBtn.addEventListener('click', () => {
    monthlySelect.value = 'daily-all';
    monthlySelect.dispatchEvent(new Event('change'));
    syncTriggerText();
    closeDropdown();
  });

  const dailyExpandBtn = document.createElement('button');
  dailyExpandBtn.type = 'button';
  dailyExpandBtn.className = 'tree-expand-btn';
  dailyExpandBtn.title = `Click to view all ${dailyCount} daily files`;
  dailyExpandBtn.innerHTML = '▶';

  const dailySubList = document.createElement('div');
  dailySubList.className = 'tree-sub-list hidden';

  dailyExpandBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = dailySubList.classList.contains('hidden');
    if (isHidden) {
      dailySubList.classList.remove('hidden');
      dailyExpandBtn.innerHTML = '▼';
      dailyExpandBtn.classList.add('expanded');
    } else {
      dailySubList.classList.add('hidden');
      dailyExpandBtn.innerHTML = '▶';
      dailyExpandBtn.classList.remove('expanded');
    }
  });

  dailyHeader.appendChild(selectDailyBtn);
  dailyHeader.appendChild(dailyExpandBtn);
  dailyWrap.appendChild(dailyHeader);

  if (Array.isArray(pdfGenState.dailySources) && pdfGenState.dailySources.length > 0) {
    pdfGenState.dailySources.forEach(f => {
      const fileRow = document.createElement('div');
      fileRow.className = 'tree-file-row';
      if (monthlySelect.value === f.path) fileRow.classList.add('selected');
      const dLabel = f.displayDate ? escapeHtml(f.displayDate) : escapeHtml(f.name);
      fileRow.innerHTML = `
        <span>🗓️</span>
        <span style="flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
          <strong>${dLabel}</strong> <span style="font-size: 11px; opacity: 0.75;">(${escapeHtml(f.name)})</span>
        </span>
        <span style="font-size: 10px; font-weight: 700; background: rgba(16,185,129,0.15); color: #34d399; padding: 1px 6px; border-radius: 8px; flex-shrink: 0;">
          30 Qs
        </span>
      `;
      fileRow.addEventListener('click', () => {
        monthlySelect.value = f.path;
        monthlySelect.dispatchEvent(new Event('change'));
        syncTriggerText();
        closeDropdown();
      });
      dailySubList.appendChild(fileRow);
    });
  }

  dailyWrap.appendChild(dailySubList);
  menu.appendChild(dailyWrap);

  // Sync initial trigger text
  syncTriggerText();

  // Bind trigger click once
  if (!trigger.__hasTreeClick) {
    trigger.__hasTreeClick = true;
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDropdown();
    });

    document.addEventListener('click', (e) => {
      if (!trigger.contains(e.target) && !menu.contains(e.target)) {
        closeDropdown();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeDropdown();
    });
  }

  if (!monthlySelect.__hasTreeSync) {
    monthlySelect.__hasTreeSync = true;
    monthlySelect.addEventListener('change', () => {
      syncTriggerText();
    });
  }
}

function renderFileListSection(title, files, color, emptyMsg) {
  if (!files || files.length === 0) return '';
  let html = `<strong style="font-size:12px; color:${color}; text-transform:uppercase; letter-spacing:0.5px; margin-top:10px; display:block;">${title}:</strong>`;
  html += '<div style="display:flex; flex-direction:column; gap:6px; margin-top:4px;">';

  files.slice(0, 20).forEach(f => {
    const sizeKb = Math.round(f.size / 1024);
    html += `
      <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-card-subtle); padding:8px 12px; border-radius:6px; border:1px solid var(--border-color);">
        <div style="display:flex; align-items:center; gap:8px; overflow:hidden;">
          <span style="font-size:16px;">📘</span>
          <span style="font-size:10px; font-weight:800; background:#dbeafe; color:#1e40af; padding:2px 6px; border-radius:4px;">DOCX</span>
          ${f.dateFolder ? `<span style="font-size:10px; font-weight:700; background:rgba(139,92,246,0.18); color:var(--accent-purple, #8b5cf6); border:1px solid rgba(139,92,246,0.3); padding:2px 6px; border-radius:4px; flex-shrink:0;">📁 ${escapeHtml(f.dateFolder)}</span>` : ''}
          <span style="font-size:13px; font-weight:600; color:var(--text-main); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span>
          <span style="color:var(--text-muted); font-size:11px; flex-shrink:0;">(${sizeKb} KB)</span>
        </div>
        <div style="display:flex; gap:8px; align-items:center; flex-shrink:0; margin-left:8px;">
          <a href="/api/pdf-gen/download?path=${encodeURIComponent(f.path)}" class="btn btn-secondary" style="padding:4px 10px; font-size:12px; display:inline-flex; align-items:center; gap:4px;" download title="Download Word DOCX file">
            ⬇️ Download
          </a>
          <a href="/api/pdf-gen/download-pdf?path=${encodeURIComponent(f.path)}" class="btn btn-primary" onclick="window.__onDownloadPdfClick && window.__onDownloadPdfClick(this)" style="padding:4px 10px; font-size:12px; display:inline-flex; align-items:center; gap:4px; background:linear-gradient(135deg, #dc2626, #b91c1c); border-color:#ef4444; color:#fff; font-weight:600;" download title="Download / Export as PDF">
            📕 Download PDF
          </a>
        </div>
      </div>
    `;
  });
  html += '</div>';
  return html;
}

window.__onDownloadPdfClick = function(btn) {
  const originalText = btn.innerHTML;
  btn.innerHTML = '⏳ Preparing PDF...';
  btn.style.pointerEvents = 'none';
  setTimeout(() => {
    btn.innerHTML = originalText;
    btn.style.pointerEvents = '';
  }, 4000);
};

function renderGeneratedFiles() {
  const listEl = document.getElementById('generatedFilesList');
  if (!listEl) return;

  const currentFiles = (pdfGenState.currentGenerated || []).filter(f => f && f.name && f.name.endsWith('.docx'));

  if (currentFiles.length === 0) {
    listEl.innerHTML = `
      <div style="color:var(--text-muted); font-size:13px; padding:16px; text-align:center; background:var(--bg-card-subtle); border-radius:8px; border:1px dashed var(--border-color);">
        ✨ No document generated yet in this session.<br>
        <span style="font-size:12px; color:var(--text-muted); margin-top:4px; display:inline-block;">Select a source file above and click <strong>Generate Daily Quiz (DOCX)</strong> or <strong>Generate Monthly</strong> to produce your document.</span>
      </div>
    `;
    return;
  }

  let html = '';
  html += `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
      <span style="font-size:12px; font-weight:700; color:#10b981; text-transform:uppercase; letter-spacing:0.5px; display:inline-flex; align-items:center; gap:6px;">
        ✨ Current Generated Document${currentFiles.length > 1 ? 's' : ''} (${currentFiles.length}):
      </span>
      <span style="font-size:11px; color:var(--text-muted);">Ready to download (.docx or native PDF)</span>
    </div>
  `;

  html += '<div style="display:flex; flex-direction:column; gap:8px;">';

  currentFiles.forEach(f => {
    const sizeKb = Math.round((f.size || 0) / 1024);
    html += `
      <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-card-subtle); padding:10px 14px; border-radius:8px; border:1.5px solid rgba(16,185,129,0.5); box-shadow:0 2px 8px rgba(0,0,0,0.08);">
        <div style="display:flex; align-items:center; gap:10px; overflow:hidden;">
          <span style="font-size:20px;">📘</span>
          <span style="font-size:10px; font-weight:800; background:#dbeafe; color:#1e40af; padding:2px 6px; border-radius:4px;">DOCX</span>
          ${f.dateFolder ? `<span style="font-size:10px; font-weight:700; background:rgba(139,92,246,0.18); color:var(--accent-purple, #8b5cf6); border:1px solid rgba(139,92,246,0.3); padding:2px 6px; border-radius:4px; flex-shrink:0;">📁 ${escapeHtml(f.dateFolder)}</span>` : ''}
          <span style="font-size:13px; font-weight:600; color:var(--text-main); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span>
          <span style="color:var(--text-muted); font-size:11px; flex-shrink:0;">(${sizeKb} KB)</span>
        </div>
        <div style="display:flex; gap:8px; align-items:center; flex-shrink:0; margin-left:12px;">
          <a href="/api/pdf-gen/download?path=${encodeURIComponent(f.path)}" class="btn btn-secondary" style="padding:6px 12px; font-size:12px; font-weight:600; display:inline-flex; align-items:center; gap:6px;" download title="Download Word DOCX file">
            ⬇️ Download
          </a>
          <a href="/api/pdf-gen/download-pdf?path=${encodeURIComponent(f.path)}" class="btn btn-primary" onclick="window.__onDownloadPdfClick && window.__onDownloadPdfClick(this)" style="padding:6px 12px; font-size:12px; display:inline-flex; align-items:center; gap:6px; background:linear-gradient(135deg, #dc2626, #b91c1c); border-color:#ef4444; color:#fff; font-weight:600;" download title="Download / Export as PDF">
            📕 Download PDF
          </a>
        </div>
      </div>
    `;
  });
  html += '</div>';

  // Collapsed history accordion for older documents so they never clutter the screen
  const allPastFiles = [
    ...(pdfGenState.generated?.daily || []),
    ...(pdfGenState.generated?.monthly || []),
    ...(pdfGenState.generated?.parsed || [])
  ].filter(pf => !currentFiles.some(cf => cf.name === pf.name));

  if (allPastFiles.length > 0) {
    html += `
      <details style="margin-top:14px; padding-top:10px; border-top:1px dashed var(--border-color);">
        <summary style="font-size:12px; color:var(--text-muted); cursor:pointer; user-select:none; outline:none;">
          📁 View previous generated documents (${allPastFiles.length} archived files)
        </summary>
        <div style="margin-top:8px;">
          ${renderFileListSection('Archived Daily Documents', pdfGenState.generated?.daily?.filter(pf => !currentFiles.some(cf => cf.name === pf.name)), 'var(--accent-green)')}
          ${renderFileListSection('Archived Monthly Compilations', pdfGenState.generated?.monthly?.filter(pf => !currentFiles.some(cf => cf.name === pf.name)), 'var(--accent-purple)')}
          ${renderFileListSection('Archived Parsed Exports', pdfGenState.generated?.parsed?.filter(pf => !currentFiles.some(cf => cf.name === pf.name)), '#ef4444')}
        </div>
      </details>
    `;
  }

  listEl.innerHTML = html;
}

async function onGenerateDaily(customPath = null) {
  const select = document.getElementById('pdfSourceSelect');
  const filePath = (typeof customPath === 'string' && customPath) ? customPath : (select ? select.value : '');
  if (!filePath) {
    alert('Please select a source document first');
    return;
  }

  const btn = document.getElementById('btnGenerateDailyDoc');
  btn.disabled = true;
  btn.innerText = '⏳ Generating Daily Word DOCs...';

  const listEl = document.getElementById('generatedFilesList');
  if (listEl) {
    listEl.innerHTML = `
      <div style="background:rgba(37,99,235,0.08); border:1px solid rgba(37,99,235,0.25); border-radius:8px; padding:16px; text-align:center;">
        <span style="font-size:18px;">⏳</span>
        <div style="font-size:14px; font-weight:600; margin-top:6px; color:var(--accent-blue);">Generating Daily Quiz DOCX...</div>
        <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">Your download links will appear here immediately once ready.</div>
      </div>
    `;
  }

  appendLog(`🚀 Requesting Daily Generation (DOCX) for: ${filePath}`, 'info');

  try {
    const res = await fetch('/api/pdf-gen/generate-daily', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filePath })
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Server error');
    appendLog('⏳ Daily generation running. Creating DOCX files...', 'info');
  } catch (err) {
    showError('Daily Generation Failed', err.message);
    appendLog(`❌ Error: ${err.message}`, 'error');
  } finally {
    setTimeout(() => {
      btn.disabled = false;
      btn.innerText = '⚡ Generate Daily Quiz (DOCX)';
      loadPdfGenFiles();
    }, 2500);
  }
}

async function onGenerateModernPdf() {
  const select = document.getElementById('pdfSourceSelect');
  const filePath = select ? select.value : '';
  if (!filePath) {
    alert('Please select a source document first');
    return;
  }

  const btn = document.getElementById('btnGenerateModernPdf');
  btn.disabled = true;
  btn.innerText = '⏳ Generating Modern PDF...';

  const listEl = document.getElementById('generatedFilesList');
  if (listEl) {
    listEl.innerHTML = `
      <div style="background:rgba(37,99,235,0.08); border:1px solid rgba(37,99,235,0.25); border-radius:8px; padding:16px; text-align:center;">
        <span style="font-size:18px;">⏳</span>
        <div style="font-size:14px; font-weight:600; margin-top:6px; color:var(--accent-blue);">Generating Modern Daily PDF...</div>
        <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">This takes around 20-40 seconds. The download link will appear here.</div>
      </div>
    `;
  }

  appendLog(`🚀 Requesting Modern PDF for: ${filePath}`, 'info');

  try {
    const res = await fetch('/api/pdf-gen/generate-daily-modern', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filePath })
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Server error');

    const href = `/api/pdf-gen/download?path=${encodeURIComponent(result.path)}`;
    if (listEl) {
      listEl.innerHTML = `
        <div style="background:rgba(16,185,129,0.08); border:1px solid rgba(16,185,129,0.3); border-radius:8px; padding:16px;">
          <div style="font-size:14px; font-weight:600; margin-bottom:8px;">✅ ${result.name}</div>
          <a class="btn btn-primary" href="${href}" download style="text-decoration:none; display:inline-block;">⬇ Download Modern PDF</a>
        </div>
      `;
    }
    appendLog(`🎉 Modern PDF ready: ${result.name}`, 'success');
  } catch (err) {
    showError('Modern PDF Failed', err.message);
    appendLog(`❌ Error: ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.innerText = '✨ Generate Modern PDF';
    clearTempUploads('daily');
    loadPdfGenFiles();
  }
}

async function onGenerateMonthly(customTarget = null, customLabel = null) {
  const monthlySelect = document.getElementById('monthlySourceSelect');
  const targetVal = customTarget || (monthlySelect ? monthlySelect.value : 'monthly-all');

  const monthInput = document.getElementById('monthlyLabelInput');
  const selectedOpt = monthlySelect ? monthlySelect.options[monthlySelect.selectedIndex] : null;
  const inferredLabel = (selectedOpt && selectedOpt.dataset.monthLabel) || (monthInput && monthInput.value.trim()) || 'November 2026';
  const monthLabel = customLabel || inferredLabel;

  const btn = document.getElementById('btnGenerateMonthlyDoc');
  if (btn) {
    btn.disabled = true;
    btn.innerText = '⏳ Compiling Monthly Topic-Wise DOCs...';
  }

  const listEl = document.getElementById('generatedFilesList');
  if (listEl) {
    listEl.innerHTML = `
      <div style="background:rgba(139,92,246,0.08); border:1px solid rgba(139,92,246,0.25); border-radius:8px; padding:16px; text-align:center;">
        <span style="font-size:18px;">⏳</span>
        <div style="font-size:14px; font-weight:600; margin-top:6px; color:var(--accent-purple);">Compiling Monthly Topic-Wise DOCX...</div>
        <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">Your download links will appear here immediately once ready.</div>
      </div>
    `;
  }

  const includeCountEl = document.getElementById('monthlyIncludeCountCheckbox');
  const includeCount = includeCountEl ? includeCountEl.checked : true;

  let reqBody = { monthLabel, includeCount };
  if (targetVal === 'monthly-all') {
    reqBody.folderPath = 'monthly-all';
  } else if (targetVal === 'daily-all') {
    reqBody.folderPath = 'daily-all';
  } else {
    // Individual file or specific folder
    reqBody.filePath = targetVal;
  }

  appendLog(`🚀 Requesting Monthly Compilation for target: ${targetVal} (${monthLabel})`, 'info');

  try {
    const res = await fetch('/api/pdf-gen/generate-monthly', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reqBody)
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Server error');
    appendLog('⏳ Monthly compilation running. Creating topic-wise DOCX files...', 'info');
  } catch (err) {
    showError('Monthly Generation Failed', err.message);
    appendLog(`❌ Error: ${err.message}`, 'error');
  } finally {
    setTimeout(() => {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '📚 Generate Monthly Topic-Wise (DOCX)';
      }
      loadPdfGenFiles();
    }, 3000);
  }
}

async function onExportParsed() {
  const parsedData = typeof getParsedDataFn === 'function' ? getParsedDataFn() : null;
  if (!parsedData || !parsedData.questions || parsedData.questions.length === 0) {
    showError('No Parsed Data', 'Please select and parse a document in Step 2 first.');
    return;
  }

  const btn = document.getElementById('btnExportParsedPdf');
  if (btn) {
    btn.disabled = true;
    btn.innerText = '⏳ Generating DOCX...';
  }

  const listEl = document.getElementById('generatedFilesList');
  if (listEl) {
    listEl.innerHTML = `
      <div style="background:rgba(239,68,68,0.08); border:1px solid rgba(239,68,68,0.25); border-radius:8px; padding:16px; text-align:center;">
        <span style="font-size:18px;">⏳</span>
        <div style="font-size:14px; font-weight:600; margin-top:6px; color:#ef4444;">Exporting Parsed Quiz to DOCX...</div>
        <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">Your download links will appear here immediately once ready.</div>
      </div>
    `;
  }

  appendLog(`🚀 Generating DOCX for parsed document: "${parsedData.quizTitle || 'Quiz'}" (${parsedData.questions.length} questions)...`, 'info');

  try {
    const res = await fetch('/api/pdf-gen/generate-from-parsed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quizData: parsedData })
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Server error');
    appendLog('⏳ Document creation in progress...', 'info');
  } catch (err) {
    showError('Export Failed', err.message);
    appendLog(`❌ Error: ${err.message}`, 'error');
  } finally {
    setTimeout(() => {
      if (btn) {
        btn.disabled = false;
        btn.innerText = '📄 Export to DOCX';
      }
      loadPdfGenFiles();
    }, 2000);
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Daily Promotion Banners Management ──

function initDailyBanners() {
  const btnToggle = document.getElementById('btnToggleDailyBanners');
  const grid = document.getElementById('dailyBannersGrid');
  if (btnToggle && grid) {
    btnToggle.addEventListener('click', () => {
      const hidden = grid.classList.toggle('hidden');
      btnToggle.innerText = hidden ? '▼ Show' : '▲ Hide';
    });
  }
  loadDailyBanners();
}

async function loadDailyBanners() {
  const grid = document.getElementById('dailyBannersGrid');
  if (!grid) return;

  try {
    const res = await fetch('/api/pdf-gen/daily-banners');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load banners');
    renderDailyBanners(data.banners || []);
  } catch (err) {
    grid.innerHTML = `<div style="font-size:12px; color:#f87171;">Could not load promotion banners: ${escapeHtml(err.message)}</div>`;
  }
}

function renderDailyBanners(banners) {
  const grid = document.getElementById('dailyBannersGrid');
  if (!grid) return;

  if (!banners.length) {
    grid.innerHTML = '<div style="font-size:12px; color:var(--text-muted);">No promotion banners configured.</div>';
    return;
  }

  grid.innerHTML = '';
  banners.forEach((b) => {
    const card = document.createElement('div');
    card.style.cssText = 'background:rgba(15, 23, 42, 0.55); border:1px solid rgba(148, 163, 184, 0.2); border-radius:8px; padding:10px; display:flex; flex-direction:column; gap:8px;';

    const isOptional = Boolean(b.optional);
    const badgeBg = b.isCustom
      ? 'rgba(16, 185, 129, 0.18)'
      : isOptional
        ? 'rgba(148, 163, 184, 0.16)'
        : 'rgba(59, 130, 246, 0.16)';
    const badgeColor = b.isCustom ? '#34d399' : (isOptional ? '#94a3b8' : '#60a5fa');
    const badgeText = isOptional ? (b.exists ? 'Added' : 'Optional') : (b.isCustom ? 'Custom' : 'Default');

    const previewHtml = b.previewUrl
      ? `<a href="${b.previewUrl}" target="_blank" title="Click to view full banner image" style="display:flex; align-items:center; justify-content:center; height:110px; background:rgba(2, 6, 23, 0.65); border-radius:6px; overflow:hidden; border:1px solid rgba(148, 163, 184, 0.15);">
           <img src="${b.previewUrl}" alt="${escapeHtml(b.label)}" style="max-width:100%; max-height:100%; object-fit:contain; display:block;" />
         </a>`
      : `<div style="display:flex; align-items:center; justify-content:center; text-align:center; padding:8px; height:110px; background:rgba(2, 6, 23, 0.45); border-radius:6px; border:1px dashed rgba(148, 163, 184, 0.25); font-size:11px; color:var(--text-muted);">${isOptional ? 'No extra page added' : 'No image'}</div>`;

    const primaryBtnLabel = isOptional && !b.exists ? '➕ Add Image' : '🔄 Replace';
    const removeOrResetLabel = isOptional ? '🗑️ Remove' : '↺ Reset';
    const removeOrResetTitle = isOptional ? 'Remove this extra page from Daily PDF' : 'Restore previous default banner';

    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
        <span style="font-size:12px; font-weight:600; color:var(--text-primary);">${escapeHtml(b.label)}</span>
        <span style="font-size:10px; font-weight:700; padding:2px 7px; border-radius:999px; background:${badgeBg}; color:${badgeColor}; white-space:nowrap;">${badgeText}</span>
      </div>
      ${previewHtml}
      <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary btn-replace-banner" style="flex:1; font-size:11px; padding:5px 8px; font-weight:600;">
          ${primaryBtnLabel}
        </button>
        ${!isOptional && b.isCustom ? `<button type="button" class="btn btn-secondary btn-make-default-banner" style="font-size:11px; padding:5px 8px; border-color:rgba(16,185,129,0.45); color:#34d399;" title="Save this image as the new default">⭐ Make Default</button>` : ''}
        ${b.isCustom ? `<button type="button" class="btn btn-secondary btn-reset-banner" style="font-size:11px; padding:5px 8px;" title="${removeOrResetTitle}">${removeOrResetLabel}</button>` : ''}
        ${!isOptional && !b.isCustom && b.isPromotedDefault ? `<button type="button" class="btn btn-secondary btn-restore-original-banner" style="font-size:11px; padding:5px 8px; border-color:rgba(245,158,11,0.45); color:#fbbf24;" title="Restore original AffairsCloud banner">↺ Restore Original</button>` : ''}
        <input type="file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" class="hidden-file-input banner-file-input" />
      </div>
    `;

    const replaceBtn = card.querySelector('.btn-replace-banner');
    const fileInput = card.querySelector('.banner-file-input');
    const makeDefaultBtn = card.querySelector('.btn-make-default-banner');
    const resetBtn = card.querySelector('.btn-reset-banner');
    const restoreOrigBtn = card.querySelector('.btn-restore-original-banner');

    if (replaceBtn && fileInput) {
      replaceBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        if (!file) return;
        replaceBtn.disabled = true;
        replaceBtn.innerText = '⏳ Saving...';
        try {
          await replaceDailyBanner(b.id, file);
        } catch (err) {
          showError('Banner Replace Failed', err.message);
        } finally {
          fileInput.value = '';
        }
      });
    }

    if (makeDefaultBtn) {
      makeDefaultBtn.addEventListener('click', async () => {
        makeDefaultBtn.disabled = true;
        makeDefaultBtn.innerText = '⏳';
        try {
          await makeDailyBannerDefault(b.id);
        } catch (err) {
          showError('Make Default Failed', err.message);
          makeDefaultBtn.disabled = false;
          makeDefaultBtn.innerText = '⭐ Make Default';
        }
      });
    }

    if (restoreOrigBtn) {
      restoreOrigBtn.addEventListener('click', async () => {
        restoreOrigBtn.disabled = true;
        restoreOrigBtn.innerText = '⏳';
        try {
          await resetDailyBanner(b.id, { original: true });
        } catch (err) {
          showError('Restore Original Failed', err.message);
          restoreOrigBtn.disabled = false;
          restoreOrigBtn.innerText = '↺ Restore Original';
        }
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', async () => {
        resetBtn.disabled = true;
        resetBtn.innerText = '⏳';
        try {
          await resetDailyBanner(b.id);
        } catch (err) {
          showError('Banner Reset Failed', err.message);
          resetBtn.disabled = false;
          resetBtn.innerText = '↺ Reset';
        }
      });
    }

    grid.appendChild(card);
  });
}

async function replaceDailyBanner(slotId, file) {
  const formData = new FormData();
  formData.append('bannerImage', file);
  const res = await fetch(`/api/pdf-gen/daily-banners/${encodeURIComponent(slotId)}`, {
    method: 'POST',
    body: formData
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Failed to replace banner');
  appendLog(`🖼️ Updated promotion banner: ${result.banner.label} (${file.name})`, 'success');
  await loadDailyBanners();
}

async function makeDailyBannerDefault(slotId) {
  const res = await fetch(`/api/pdf-gen/daily-banners/${encodeURIComponent(slotId)}/make-default`, {
    method: 'POST'
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Failed to make banner default');
  appendLog(`⭐ Saved promotion banner as default: ${result.banner.label}`, 'success');
  await loadDailyBanners();
}

async function resetDailyBanner(slotId, { original = false } = {}) {
  const qs = original ? '?original=1' : '';
  const res = await fetch(`/api/pdf-gen/daily-banners/${encodeURIComponent(slotId)}${qs}`, {
    method: 'DELETE'
  });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Failed to reset banner');
  appendLog(
    original
      ? `↺ Restored original promotion banner: ${result.banner.label}`
      : result.banner.optional
        ? `🗑️ Removed optional extra page: ${result.banner.label}`
        : `↺ Restored default promotion banner: ${result.banner.label}`,
    'info'
  );
  await loadDailyBanners();
}
