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
  weeklyContentSources: [],
  weeklyContentGroups: [],
  generatedWeekly: [],
  currentGenerated: []
};

function bindWeeklyUploadButton(btnId, inputId, folderParam, selectId, defaultLabel) {
  const btn = document.getElementById(btnId);
  const input = document.getElementById(inputId);
  const weekLabelInput = document.getElementById('weeklyLabelInput');
  if (!btn || !input) return;

  btn.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const files = input.files;
    if (!files || files.length === 0) return;

    btn.disabled = true;
    btn.textContent = '⏳ Uploading...';
    try {
      const weekSub = (weekLabelInput && weekLabelInput.value.trim()) || '';
      const formData = new FormData();
      for (const f of files) {
        formData.append('files', f);
      }
      const url = `/api/pdf-gen/upload?folder=${encodeURIComponent(folderParam)}${weekSub ? `&week=${encodeURIComponent(weekSub)}` : ''}`;
      const res = await fetch(url, { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      appendLog(`📥 Uploaded ${data.files.length} file(s) to ${data.folder}`, 'success');
      await loadWeeklyFiles();

      const select = document.getElementById(selectId);
      if (select && data.folderPath) {
        const match = Array.from(select.options).find(o => o.value === data.folderPath || o.value === data.path);
        if (match) {
          select.value = match.value;
          await loadWeeklyBreakdownPreview();
        }
      }
    } catch (err) {
      showError('Weekly Upload Failed', err.message);
      appendLog(`❌ Upload error: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = defaultLabel;
      input.value = '';
    }
  });
}

export function initWeeklyGenerator() {
  const btnGenerate = document.getElementById('btnGenerateWeeklyDoc');
  const btnRefresh = document.getElementById('btnRefreshWeeklyList');
  const sourceSelect = document.getElementById('weeklySourceSelect');
  const weekLabelInput = document.getElementById('weeklyLabelInput');

  if (btnGenerate) {
    btnGenerate.addEventListener('click', onGenerateWeekly);
  }
  if (btnRefresh) {
    btnRefresh.addEventListener('click', loadWeeklyFiles);
  }

  const topicSelect = document.getElementById('weeklyContentSourceSelect');

  if (sourceSelect && weekLabelInput) {
    sourceSelect.addEventListener('change', () => {
      const opt = sourceSelect.options[sourceSelect.selectedIndex];
      if (opt && opt.dataset.label) {
        weekLabelInput.value = opt.dataset.label;
      }
      loadWeeklyBreakdownPreview();
    });
  }

  if (topicSelect) {
    topicSelect.addEventListener('change', () => {
      loadWeeklyBreakdownPreview();
    });
  }

  bindWeeklyUploadButton('btnQuickWeeklyUpload', 'quickWeeklyFileInput', 'weekly', 'weeklySourceSelect', '📤 Upload HandWritten .docx');
  bindWeeklyUploadButton('btnQuickWeeklyContentUpload', 'quickWeeklyContentFileInput', 'weekly-content', 'weeklyContentSourceSelect', '📤 Upload Topic Content .docx');

  loadWeeklyFiles();
}

export async function loadWeeklyFiles() {
  try {
    const res = await fetch('/api/pdf-gen/files');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load files');

    weeklyState.weeklySources = data.weeklySources || [];
    weeklyState.weeklyGroups = data.weeklyGroups || [];
    weeklyState.weeklyContentSources = data.weeklyContentSources || [];
    weeklyState.weeklyContentGroups = data.weeklyContentGroups || [];
    weeklyState.generatedWeekly = (data.generated && data.generated.weekly) || [];
    if (Array.isArray(data.weeklyCurrentGenerated)) {
      weeklyState.currentGenerated = data.weeklyCurrentGenerated;
    }

    renderSourceSelect();
    renderTopicContentSelect();
    renderGeneratedWeeklyFiles();
    await loadWeeklyBreakdownPreview();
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

function renderTopicContentSelect() {
  const select = document.getElementById('weeklyContentSourceSelect');
  if (!select) return;

  const prev = select.value;
  select.innerHTML = '';

  const noneOpt = document.createElement('option');
  noneOpt.value = '';
  noneOpt.textContent = 'None (HandWritten Notes only)';
  select.appendChild(noneOpt);

  const totalFiles = weeklyState.weeklyContentSources.length;
  if (totalFiles === 0) return;

  const allOpt = document.createElement('option');
  allOpt.value = 'weekly-content-all';
  allOpt.textContent = `📁 All Files in Uploaded Documents/WeeklyContent (${totalFiles} file(s))`;
  select.appendChild(allOpt);

  if (weeklyState.weeklyContentGroups.length > 0) {
    const grpHeader = document.createElement('optgroup');
    grpHeader.label = 'Topic Content Folders';
    for (const grp of weeklyState.weeklyContentGroups) {
      const opt = document.createElement('option');
      opt.value = grp.path;
      opt.dataset.type = 'folder';
      opt.textContent = `📂 ${grp.label} (${grp.count} file(s))`;
      grpHeader.appendChild(opt);
    }
    select.appendChild(grpHeader);
  }

  const filesHeader = document.createElement('optgroup');
  filesHeader.label = 'Individual Topic Content .docx Files';
  for (const f of weeklyState.weeklyContentSources) {
    const opt = document.createElement('option');
    opt.value = f.path;
    opt.dataset.type = 'file';
    opt.textContent = `📄 ${f.name}`;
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
      btn.textContent = '📅 Generate Weekly DOCX (Merge Selected)';
    }
  }
}

function getSelectedPayloads() {
  const select = document.getElementById('weeklySourceSelect');
  const topicSelect = document.getElementById('weeklyContentSourceSelect');
  const selectedVal = select ? select.value : '';
  const selectedTopicVal = topicSelect ? topicSelect.value : '';

  const selectedOpt = select && select.options[select.selectedIndex];
  const isFile = selectedOpt && selectedOpt.dataset.type === 'file';
  const topicOpt = topicSelect && topicSelect.options[topicSelect.selectedIndex];
  const isTopicFile = topicOpt && topicOpt.dataset.type === 'file';

  const payload = {};
  if (selectedVal) {
    if (isFile) payload.filePath = selectedVal;
    else payload.folderPath = selectedVal;
  }
  if (selectedTopicVal) {
    if (isTopicFile) payload.topicContentFilePath = selectedTopicVal;
    else payload.topicContentFolderPath = selectedTopicVal;
  }
  return { payload, selectedVal, selectedTopicVal };
}

export async function loadWeeklyBreakdownPreview() {
  const hwEl = document.getElementById('weeklyHwTopicCounts');
  const dcEl = document.getElementById('weeklyDcTopicCounts');
  const { payload, selectedVal, selectedTopicVal } = getSelectedPayloads();

  if (!selectedVal && !selectedTopicVal) {
    if (hwEl) hwEl.textContent = 'No source selected';
    if (dcEl) dcEl.textContent = 'None selected';
    return;
  }

  if (hwEl) hwEl.textContent = 'Counting topics...';
  if (dcEl) dcEl.textContent = selectedTopicVal ? 'Counting topics...' : 'None selected';

  try {
    const res = await fetch('/api/pdf-gen/weekly-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Preview failed');
    renderWeeklyBreakdown(data, 'before');
  } catch (err) {
    if (hwEl) hwEl.textContent = 'Preview unavailable';
    if (dcEl) dcEl.textContent = 'Preview unavailable';
  }
}

export function renderWeeklyBreakdown(breakdown, stage = 'before') {
  const badge = document.getElementById('weeklyBreakdownStageBadge');
  const totalsEl = document.getElementById('weeklyBreakdownTotals');
  const hwEl = document.getElementById('weeklyHwTopicCounts');
  const dcEl = document.getElementById('weeklyDcTopicCounts');
  if (!breakdown || !hwEl || !dcEl) return;

  if (badge) {
    if (stage === 'after') {
      badge.textContent = '✅ Confirmed After Generation';
      badge.style.background = 'rgba(16, 185, 129, 0.18)';
      badge.style.color = '#10b981';
    } else {
      badge.textContent = 'Before Generation';
      badge.style.background = 'rgba(14, 165, 233, 0.15)';
      badge.style.color = '#38bdf8';
    }
  }

  const hw = breakdown.handwritten || { total: 0, topics: [] };
  const dc = breakdown.topicContent || { total: 0, topics: [] };

  if (totalsEl) {
    totalsEl.textContent = `HandWritten: ${hw.total} item(s) · Topic Content: ${dc.total} item(s)`;
  }

  const renderPills = (topics, emptyText, accentBg, accentColor) => {
    if (!topics || topics.length === 0) return `<span style="color: var(--text-muted);">${emptyText}</span>`;
    return topics.map(t =>
      `<span style="padding: 3px 9px; border-radius: 999px; background: ${accentBg}; color: ${accentColor}; font-weight: 600;">${escapeHtml(t.topic)}: ${t.count}</span>`
    ).join('');
  };

  hwEl.innerHTML = renderPills(hw.topics, 'No HandWritten items found', 'rgba(14, 165, 233, 0.12)', '#38bdf8');
  dcEl.innerHTML = renderPills(dc.topics, 'None selected', 'rgba(139, 92, 246, 0.12)', '#a78bfa');
}

async function onGenerateWeekly() {
  const weekLabelInput = document.getElementById('weeklyLabelInput');
  const { payload, selectedVal, selectedTopicVal } = getSelectedPayloads();

  if (!selectedVal && !selectedTopicVal) {
    showError('No Source Selected', 'Please select at least a HandWritten Notes or Topic Content .docx source.');
    return;
  }

  const weekLabel = (weekLabelInput && weekLabelInput.value.trim()) || 'November 2026 - 3rd Week';
  payload.weekLabel = weekLabel;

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
