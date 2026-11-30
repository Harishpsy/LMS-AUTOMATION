/**
 * Weekly DOCX Generator UI Module
 * Handles loading files from Uploaded Documents/Weekly, uploading .docx files,
 * triggering Weekly Topic-Wise DOCX/PDF generation, and rendering generated outputs.
 */

import { appendLog } from './logger.js';
import { showError } from './error.js';

let weeklyState = {
  weeklySources: [],
  weeklyGroups: [],
  generatedWeekly: [],
  currentGenerated: []
};

export function initWeeklyGenerator() {
  const btnGenerate = document.getElementById('btnGenerateWeeklyDoc');
  const btnRefresh = document.getElementById('btnRefreshWeeklyList');
  const btnQuickUpload = document.getElementById('btnQuickWeeklyUpload');
  const quickFileInput = document.getElementById('quickWeeklyFileInput');
  const sourceSelect = document.getElementById('weeklySourceSelect');
  const weekLabelInput = document.getElementById('weeklyLabelInput');

  if (btnGenerate) {
    btnGenerate.addEventListener('click', onGenerateWeekly);
  }
  if (btnRefresh) {
    btnRefresh.addEventListener('click', loadWeeklyFiles);
  }

  if (sourceSelect && weekLabelInput) {
    sourceSelect.addEventListener('change', () => {
      const opt = sourceSelect.options[sourceSelect.selectedIndex];
      if (opt && opt.dataset.label) {
        weekLabelInput.value = opt.dataset.label;
      }
    });
  }

  if (btnQuickUpload && quickFileInput) {
    btnQuickUpload.addEventListener('click', () => quickFileInput.click());
    quickFileInput.addEventListener('change', async () => {
      const files = quickFileInput.files;
      if (!files || files.length === 0) return;

      btnQuickUpload.disabled = true;
      btnQuickUpload.textContent = '⏳ Uploading...';
      try {
        const weekSub = (weekLabelInput && weekLabelInput.value.trim()) || '';
        const formData = new FormData();
        for (const f of files) {
          formData.append('files', f);
        }
        const url = `/api/pdf-gen/upload?folder=weekly${weekSub ? `&week=${encodeURIComponent(weekSub)}` : ''}`;
        const res = await fetch(url, { method: 'POST', body: formData });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload failed');

        appendLog(`📥 Uploaded ${data.files.length} file(s) to ${data.folder}`, 'success');
        await loadWeeklyFiles();

        if (sourceSelect && data.folderPath) {
          const match = Array.from(sourceSelect.options).find(o => o.value === data.folderPath || o.value === data.path);
          if (match) sourceSelect.value = match.value;
        }
      } catch (err) {
        showError('Weekly Upload Failed', err.message);
        appendLog(`❌ Upload error: ${err.message}`, 'error');
      } finally {
        btnQuickUpload.disabled = false;
        btnQuickUpload.textContent = '📤 Upload to Weekly Folder';
        quickFileInput.value = '';
      }
    });
  }

  loadWeeklyFiles();
}

export async function loadWeeklyFiles() {
  try {
    const res = await fetch('/api/pdf-gen/files');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load files');

    weeklyState.weeklySources = data.weeklySources || [];
    weeklyState.weeklyGroups = data.weeklyGroups || [];
    weeklyState.generatedWeekly = (data.generated && data.generated.weekly) || [];
    if (data.mode === 'weekly' && Array.isArray(data.currentGenerated)) {
      weeklyState.currentGenerated = data.currentGenerated;
    }

    renderSourceSelect();
    renderGeneratedWeeklyFiles();
  } catch (err) {
    showError('Failed to Load Weekly Files', err.message);
  }
}

export function setCurrentWeeklyGenerated(files) {
  if (Array.isArray(files)) {
    weeklyState.currentGenerated = files.filter(f => f && f.name && f.name.endsWith('.docx'));
    renderGeneratedWeeklyFiles();
  }
}

function renderSourceSelect() {
  const select = document.getElementById('weeklySourceSelect');
  const countBadge = document.getElementById('weeklySourceCount');
  if (!select) return;

  const prev = select.value;
  select.innerHTML = '';

  const totalFiles = weeklyState.weeklySources.length;
  if (countBadge) {
    countBadge.textContent = `${totalFiles} file(s) · ~${totalFiles * 30} Qs`;
  }

  if (totalFiles === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = '⚠️ No .docx files in Uploaded Documents/Weekly (upload files first)';
    select.appendChild(opt);
    return;
  }

  const allOpt = document.createElement('option');
  allOpt.value = 'weekly-all';
  allOpt.textContent = `📁 All Files in Uploaded Documents/Weekly (${totalFiles} files, ~${totalFiles * 30} Qs)`;
  select.appendChild(allOpt);

  if (weeklyState.weeklyGroups.length > 0) {
    const grpHeader = document.createElement('optgroup');
    grpHeader.label = 'Weekly Folders';
    for (const grp of weeklyState.weeklyGroups) {
      const opt = document.createElement('option');
      opt.value = grp.path;
      opt.dataset.type = 'folder';
      opt.dataset.label = grp.label;
      opt.textContent = `📂 ${grp.label} (${grp.count} files, ~${grp.totalQuestions} Qs)`;
      grpHeader.appendChild(opt);
    }
    select.appendChild(grpHeader);
  }

  const filesHeader = document.createElement('optgroup');
  filesHeader.label = 'Individual .docx Files';
  for (const f of weeklyState.weeklySources) {
    const opt = document.createElement('option');
    opt.value = f.path;
    opt.dataset.type = 'file';
    opt.textContent = `📄 ${f.name}${f.displayDate && f.displayDate !== f.name.replace(/\.docx$/i, '') ? ` (${f.displayDate})` : ''}`;
    filesHeader.appendChild(opt);
  }
  select.appendChild(filesHeader);

  if (prev && Array.from(select.options).some(o => o.value === prev)) {
    select.value = prev;
  }
}

export function setWeeklyGeneratingState(state, message) {
  const btn = document.getElementById('btnGenerateWeeklyDoc');
  const banner = document.getElementById('weeklyStatusBanner');
  const icon = document.getElementById('weeklyStatusIcon');
  const text = document.getElementById('weeklyStatusText');

  if (banner) {
    banner.classList.remove('hidden');
    if (state === 'preparing') {
      banner.style.borderColor = 'rgba(14, 165, 233, 0.4)';
      banner.style.background = 'rgba(14, 165, 233, 0.12)';
      if (icon) icon.textContent = '⏳';
    } else if (state === 'done') {
      banner.style.borderColor = 'rgba(16, 185, 129, 0.45)';
      banner.style.background = 'rgba(16, 185, 129, 0.12)';
      if (icon) icon.textContent = '✅';
    } else if (state === 'error') {
      banner.style.borderColor = 'rgba(239, 68, 68, 0.45)';
      banner.style.background = 'rgba(239, 68, 68, 0.12)';
      if (icon) icon.textContent = '❌';
    }
    if (text && message) text.textContent = message;
  }

  if (btn) {
    if (state === 'preparing') {
      btn.disabled = true;
      btn.textContent = '⏳ Preparing Weekly DOCX...';
    } else {
      btn.disabled = false;
      btn.textContent = '📅 Generate Weekly Topic-Wise (DOCX)';
    }
  }
}

async function onGenerateWeekly() {
  const select = document.getElementById('weeklySourceSelect');
  const weekLabelInput = document.getElementById('weeklyLabelInput');

  const selectedVal = select ? select.value : '';
  if (!selectedVal) {
    showError('No Source Selected', 'Please add or select a .docx file in Uploaded Documents/Weekly first.');
    return;
  }

  const selectedOpt = select.options[select.selectedIndex];
  const isFile = selectedOpt && selectedOpt.dataset.type === 'file';
  const weekLabel = (weekLabelInput && weekLabelInput.value.trim()) || 'November 2026 - 3rd Week';

  const payload = isFile
    ? { filePath: selectedVal, weekLabel }
    : { folderPath: selectedVal, weekLabel };

  setWeeklyGeneratingState('preparing', `Preparing Weekly DOCX for "${weekLabel}"... Please wait.`);

  try {
    const res = await fetch('/api/pdf-gen/generate-weekly', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to start weekly generation');
    appendLog(`📅 Weekly Topic-Wise generation started for "${weekLabel}"...`, 'info');
  } catch (err) {
    setWeeklyGeneratingState('error', `Weekly generation failed: ${err.message}`);
    showError('Weekly Generation Failed', err.message);
    appendLog(`❌ Weekly generation failed: ${err.message}`, 'error');
  }
}

function renderGeneratedWeeklyFiles() {
  const container = document.getElementById('weeklyGeneratedList');
  if (!container) return;

  const files = weeklyState.generatedWeekly || [];
  if (files.length === 0) {
    container.innerHTML = '<p style="color: var(--text-muted); font-size: 13px;">No Weekly DOCX files generated yet.</p>';
    return;
  }

  const currentNames = new Set((weeklyState.currentGenerated || []).map(f => f.name));

  container.innerHTML = files.map(f => {
    const sizeKb = Math.max(1, Math.round((f.size || 0) / 1024));
    const isNew = currentNames.has(f.name);
    const docxUrl = `/api/pdf-gen/download?path=${encodeURIComponent(f.path)}`;
    const pdfUrl = `/api/pdf-gen/download-pdf?path=${encodeURIComponent(f.path)}`;

    return `
      <div class="gen-file-item" style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px; border: 1px solid var(--border-color); border-radius: var(--radius-md); background: var(--bg-card-subtle); margin-bottom: 8px;">
        <div style="min-width: 0; flex: 1;">
          <div style="font-weight: 600; font-size: 13px; color: var(--text-main); word-break: break-word;">
            📄 ${escapeHtml(f.displayName || f.name)}
            ${isNew ? '<span style="margin-left: 8px; padding: 2px 7px; font-size: 10px; font-weight: 700; border-radius: 999px; background: rgba(16, 185, 129, 0.18); color: #10b981;">NEW</span>' : ''}
          </div>
          <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">${sizeKb} KB · Topic-Wise Weekly DOCX</div>
        </div>
        <div style="display: flex; gap: 8px; flex-shrink: 0;">
          <a href="${docxUrl}" class="btn btn-primary" style="padding: 6px 12px; font-size: 12px; text-decoration: none;">⬇ DOCX</a>
          <a href="${pdfUrl}" class="btn btn-secondary" style="padding: 6px 12px; font-size: 12px; text-decoration: none;">📕 PDF</a>
          <button type="button" class="btn btn-secondary btn-delete-weekly" data-path="${escapeHtml(f.path)}" data-name="${escapeHtml(f.name)}" style="padding: 6px 12px; font-size: 12px; color: #ef4444; border-color: rgba(239, 68, 68, 0.35);">🗑️ Delete</button>
        </div>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.btn-delete-weekly').forEach(btn => {
    btn.addEventListener('click', () => onDeleteWeeklyFile(btn.dataset.path, btn.dataset.name, btn));
  });
}

async function onDeleteWeeklyFile(filePath, fileName, btn) {
  if (!filePath) return;
  if (!confirm(`Delete "${fileName}" (and its PDF)?`)) return;

  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳...';
  }

  try {
    const res = await fetch('/api/pdf-gen/delete', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: filePath })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Delete failed');
    appendLog(`🗑️ Deleted: ${fileName}`, 'info');
    await loadWeeklyFiles();
  } catch (err) {
    showError('Delete Failed', err.message);
    appendLog(`❌ Delete failed: ${err.message}`, 'error');
    if (btn) {
      btn.disabled = false;
      btn.textContent = '🗑️ Delete';
    }
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
