/* ═══════════════════════════════════════════════════════
   SENTINEL — Dashboard Interactions
   ═══════════════════════════════════════════════════════ */

// ── Tab Switching ──────────────────────────────────────
function switchTab(tabName) {
  document.querySelectorAll('.dash-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.tab === tabName);
  });
  document.querySelectorAll('.dash-panel').forEach(p => {
    p.classList.toggle('active', p.id === 'panel-' + tabName);
  });
  if (tabName === 'personnel') loadPersonnel();
}

document.querySelectorAll('.dash-tab').forEach(tab => {
  tab.addEventListener('click', () => switchTab(tab.dataset.tab));
});

// ── Clock ──────────────────────────────────────────────
function updateClock() {
  const el = document.getElementById('panel-time');
  if (el) {
    const now = new Date();
    el.textContent = now.toLocaleString('en-US', {
      hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit',
      year: 'numeric', month: 'short', day: '2-digit'
    });
  }
}
setInterval(updateClock, 1000);
updateClock();

// ── Active Personnel ────────────────────────────────────
function loadPersonnel() {
  fetch('/api/active-users')
    .then(r => r.json())
    .then(users => {
      const grid = document.getElementById('personnel-grid');
      const countEl = document.getElementById('ov-active-users');
      if (countEl) countEl.textContent = users.length;

      if (!grid) return;
      if (users.length === 0) {
        grid.innerHTML = '<p class="empty-text">No active personnel currently online.</p>';
        return;
      }
      grid.innerHTML = users.map(u => `
        <div class="person-card">
          <div class="person-avatar">${u.military_id.substring(0, 2).toUpperCase()}</div>
          <div class="person-info">
            <span class="person-id">${u.military_id}</span>
            <span class="person-post">${u.post}</span>
            <span class="person-time">Last login: ${u.last_login}</span>
          </div>
          <div class="person-dot"></div>
        </div>
      `).join('');
    })
    .catch(() => {
      const grid = document.getElementById('personnel-grid');
      if (grid) grid.innerHTML = '<p class="empty-text">Unable to load personnel data.</p>';
    });
}
loadPersonnel();

// ── File Upload ──────────────────────────────────────────
const videoInput   = document.getElementById('video-input');
const browseBtn    = document.getElementById('browse-btn');
const dropZone     = document.getElementById('upload-drop');
const selectedBox  = document.getElementById('upload-selected');
const startBtn     = document.getElementById('start-analysis');
const removeBtn    = document.getElementById('remove-file');
const uploadZone   = document.getElementById('upload-zone');
let selectedFile   = null;

if (browseBtn) browseBtn.addEventListener('click', () => videoInput.click());
if (dropZone) {
  dropZone.addEventListener('click', () => videoInput.click());
  dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop', e => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files.length) {
      selectFile(e.dataTransfer.files[0]);
    }
  });
}

if (videoInput) videoInput.addEventListener('change', () => {
  if (videoInput.files.length) selectFile(videoInput.files[0]);
});

if (removeBtn) removeBtn.addEventListener('click', () => {
  selectedFile = null;
  if (selectedBox) selectedBox.style.display = 'none';
  if (uploadZone) uploadZone.style.display = 'block';
  videoInput.value = '';
});

function selectFile(file) {
  selectedFile = file;
  document.getElementById('selected-name').textContent = file.name;
  document.getElementById('selected-size').textContent = formatBytes(file.size);
  if (uploadZone) uploadZone.style.display = 'none';
  if (selectedBox) selectedBox.style.display = 'block';
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024, sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

// ── Image Selection Logic ────────────────────────────────
const imageInput   = document.getElementById('image-input');
const browseImgBtn = document.getElementById('browse-img-btn');
const dropZoneImg  = document.getElementById('upload-drop-img');
const selectedBoxImg = document.getElementById('upload-selected-img');
const startImgBtn  = document.getElementById('start-image-analysis');
const removeImgBtn = document.getElementById('remove-img-btn');
const uploadZoneImg = document.getElementById('upload-zone-img');
let selectedImageFile = null;

if (browseImgBtn) browseImgBtn.addEventListener('click', () => imageInput.click());
if (dropZoneImg) {
  dropZoneImg.addEventListener('click', () => imageInput.click());
  dropZoneImg.addEventListener('dragover', e => { e.preventDefault(); dropZoneImg.classList.add('drag-over'); });
  dropZoneImg.addEventListener('dragleave', () => dropZoneImg.classList.remove('drag-over'));
  dropZoneImg.addEventListener('drop', e => {
    e.preventDefault();
    dropZoneImg.classList.remove('drag-over');
    if (e.dataTransfer.files.length) selectImageFile(e.dataTransfer.files[0]);
  });
}
if (imageInput) imageInput.addEventListener('change', () => {
  if (imageInput.files.length) selectImageFile(imageInput.files[0]);
});
if (removeImgBtn) removeImgBtn.addEventListener('click', () => {
  selectedImageFile = null;
  if (selectedBoxImg) selectedBoxImg.style.display = 'none';
  if (uploadZoneImg) uploadZoneImg.style.display = 'block';
  imageInput.value = '';
});

function selectImageFile(file) {
  selectedImageFile = file;
  document.getElementById('selected-name-img').textContent = file.name;
  document.getElementById('selected-size-img').textContent = formatBytes(file.size);
  if (uploadZoneImg) uploadZoneImg.style.display = 'none';
  if (selectedBoxImg) selectedBoxImg.style.display = 'block';
}

if (startImgBtn) startImgBtn.addEventListener('click', () => {
  if (!selectedImageFile) return;
  uploadImageAndAnalyze(selectedImageFile);
});

function uploadImageAndAnalyze(file) {
  const progressArea = document.getElementById('progress-area-img');
  const selectedBox  = document.getElementById('upload-selected-img');
  const progressFill = document.getElementById('progress-fill-img');
  const progressPct  = document.getElementById('progress-pct-img');
  const progressLabel= document.getElementById('progress-label-img');
  const progressSub  = document.getElementById('progress-sub-img');

  if (selectedBox) selectedBox.style.display = 'none';
  if (progressArea) progressArea.style.display = 'block';
  progressLabel.textContent = 'Uploading mission photo…';
  progressFill.style.width  = '0%';
  progressPct.textContent   = '0%';

  const formData = new FormData();
  formData.append('image', file);

  const xhr = new XMLHttpRequest();
  xhr.upload.addEventListener('progress', e => {
    if (e.lengthComputable) {
      const pct = Math.round((e.loaded / e.total) * 100);
      progressFill.style.width = pct + '%';
      progressPct.textContent  = pct + '%';
    }
  });

  xhr.onload = () => {
    if (xhr.status === 200) {
      const data = JSON.parse(xhr.responseText);
      progressLabel.textContent = 'Analyzing image…';
      progressSub.textContent   = 'AI classification engine active';
      pollProgress(data.analysis_id);
    } else {
      progressLabel.textContent = 'Upload failed';
      progressFill.style.background = '#a63d2f';
    }
  };
  xhr.open('POST', '/api/upload-image');
  xhr.send(formData);
}

// ── Upload & Analyze ────────────────────────────────────
if (startBtn) startBtn.addEventListener('click', () => {
  if (!selectedFile) return;
  uploadAndAnalyze(selectedFile);
});

function uploadAndAnalyze(file) {
  const progressArea = document.getElementById('progress-area');
  const selectedBox  = document.getElementById('upload-selected');
  const progressFill = document.getElementById('progress-fill');
  const progressPct  = document.getElementById('progress-pct');
  const progressLabel= document.getElementById('progress-label');
  const progressSub  = document.getElementById('progress-sub');

  if (selectedBox) selectedBox.style.display = 'none';
  if (progressArea) progressArea.style.display = 'block';
  progressLabel.textContent = 'Uploading video…';
  progressSub.textContent   = 'Sending file to server';
  progressFill.style.width  = '0%';
  progressPct.textContent   = '0%';

  const formData = new FormData();
  formData.append('video', file);

  const xhr = new XMLHttpRequest();
  xhr.upload.addEventListener('progress', e => {
    if (e.lengthComputable) {
      const pct = Math.round((e.loaded / e.total) * 100);
      progressFill.style.width = pct + '%';
      progressPct.textContent  = pct + '%';
    }
  });

  xhr.onload = () => {
    if (xhr.status === 200) {
      const data = JSON.parse(xhr.responseText);
      progressLabel.textContent = 'Analyzing frames…';
      progressSub.textContent   = 'AI detection pipeline running';
      pollProgress(data.analysis_id);
    } else {
      progressLabel.textContent = 'Upload failed';
      progressSub.textContent   = 'Please try again';
      progressFill.style.width  = '0%';
      progressFill.style.background = '#a63d2f';
    }
  };

  xhr.onerror = () => {
    progressLabel.textContent = 'Connection error';
    progressSub.textContent   = 'Please check your network';
  };

  xhr.open('POST', '/api/upload-video');
  xhr.send(formData);
}

// ── Poll Analysis Progress ────────────────────────────────
function pollProgress(analysisId) {
  const progressFill = document.getElementById('progress-fill');
  const progressPct  = document.getElementById('progress-pct');
  const progressLabel= document.getElementById('progress-label');
  const progressSub  = document.getElementById('progress-sub');

  const interval = setInterval(() => {
    fetch('/api/analysis/' + analysisId + '/progress')
      .then(r => r.json())
      .then(data => {
        if (data.status === 'processing') {
          progressFill.style.width = data.progress + '%';
          progressPct.textContent  = data.progress + '%';
          progressSub.textContent  = `Processed ${data.frames_done} of ${data.total_frames} frames`;
        }
        if (data.status === 'done') {
          clearInterval(interval);
          progressFill.style.width = '100%';
          progressPct.textContent  = '100%';
          progressLabel.textContent = 'Analysis Complete';
          progressSub.textContent   = 'Loading results…';
          setTimeout(() => viewAnalysis(analysisId), 800);
        }
        if (data.status === 'error') {
          clearInterval(interval);
          progressLabel.textContent = 'Analysis Failed';
          progressSub.textContent   = 'An error occurred during processing';
          progressFill.style.background = '#a63d2f';
        }
      })
      .catch(() => {});
  }, 2000);
}

// ── View Analysis Results ────────────────────────────────
function viewAnalysis(analysisId) {
  switchTab('results');
  const emptyEl   = document.getElementById('results-empty');
  const contentEl = document.getElementById('results-content');

  if (emptyEl) emptyEl.style.display = 'none';
  if (contentEl) contentEl.style.display = 'none';

  // Pause previous video if any
  const videoEl = document.getElementById('results-video');
  const imageEl = document.getElementById('results-image');
  if (videoEl) {
    videoEl.pause();
    videoEl.src = '';
    videoEl.style.display = 'none';
  }
  if (imageEl) {
    imageEl.src = '';
    imageEl.style.display = 'none';
  }

  fetch('/api/analysis/' + analysisId)
    .then(r => r.json())
    .then(data => {
      if (data.status !== 'done' || !data.results || !data.results.summary) {
        if (emptyEl) {
          emptyEl.style.display = 'block';
          emptyEl.innerHTML = `<p>Analysis is ${data.status}... please wait.</p>`;
        }
        return;
      }

      if (data.type === 'image') {
        if (imageEl) {
          imageEl.src = '/uploads/' + data.filename;
          imageEl.style.display = 'block';
        }
        document.querySelector('.results-video-side .sub-title').textContent = 'Mission Static';
      } else {
        if (videoEl) {
          videoEl.src = '/uploads/' + data.filename;
          videoEl.style.display = 'block';
        }
        document.querySelector('.results-video-side .sub-title').textContent = 'Mission Footage';
      }

      if (contentEl) contentEl.style.display = 'block';
      renderResults(data);
    })
    .catch(() => {
      if (emptyEl) {
        emptyEl.style.display = 'block';
        emptyEl.innerHTML = '<p>Failed to load analysis results.</p>';
      }
    });
}

function renderResults(data) {
  const r = data.results;

  // Summary cards
  const cards = document.getElementById('results-summary-cards');
  if (cards) {
    cards.innerHTML = `
      <div class="result-card">
        <div class="result-card-val">${r.unique_equipment || 0}</div>
        <div class="result-card-label">Equipment Types</div>
      </div>
      <div class="result-card">
        <div class="result-card-val">${r.analyzed_frames || 0}</div>
        <div class="result-card-label">Frames Analyzed</div>
      </div>
      <div class="result-card">
        <div class="result-card-val">${r.total_frames || 0}</div>
        <div class="result-card-label">Total Frames</div>
      </div>
    `;
  }

  // Equipment table
  const tbody = document.getElementById('equip-tbody');
  if (tbody && r.summary) {
    tbody.innerHTML = r.summary.map(eq => `
      <tr>
        <td><span class="equip-name">${eq.class}</span></td>
        <td><span class="equip-count">${eq.total_count}</span></td>
        <td>${eq.frames_seen}</td>
        <td>Frame ${eq.first_seen}</td>
        <td>Frame ${eq.last_seen}</td>
      </tr>
    `).join('');
  }

  // Bar chart
  const chartContainer = document.getElementById('chart-container');
  if (chartContainer && r.summary && r.summary.length > 0) {
    const maxCount = Math.max(...r.summary.map(e => e.total_count));
    chartContainer.innerHTML = r.summary.map(eq => {
      const pct = Math.max(4, (eq.total_count / maxCount) * 100);
      return `
        <div class="chart-bar-row">
          <span class="chart-bar-label">${eq.class}</span>
          <div class="chart-bar-track">
            <div class="chart-bar-fill" style="width:${pct}%">
              <span class="chart-bar-val">${eq.total_count}</span>
            </div>
          </div>
        </div>
      `;
    }).join('');
  } else if (chartContainer) {
    chartContainer.innerHTML = '<p class="empty-text">No detections to chart.</p>';
  }

  // Frame log
  const frameLog = document.getElementById('frame-log');
  if (frameLog && r.frame_detections) {
    const entries = r.frame_detections.slice(0, 100);
    if (entries.length === 0) {
      frameLog.innerHTML = '<p class="empty-text">No frame-level detection data.</p>';
    } else {
      frameLog.innerHTML = entries.map(fd => {
        const dets = fd.detections.map(d => `${d.class} (${(d.confidence * 100).toFixed(0)}%)`).join(', ');
        return `
          <div class="frame-entry">
            <span class="frame-num">Frame ${fd.frame}</span>
            <span class="frame-time">${fd.time}s</span>
            <span class="frame-dets">${dets}</span>
          </div>
        `;
      }).join('');
    }
  }
}
