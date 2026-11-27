/* =========================================================
   STATE
========================================================= */
let reports = [];
let currentUser = null;
let currentReportType = 'LOST';
let uploadedImageBase64 = '';
let firebaseAuth = null;
let firestore = null;
let firebaseReady = false;

/* =========================================================
   INITIALIZATION
========================================================= */
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('itemDate').valueAsDate = new Date();
  renderNavbarAuth();
  renderReports();
  updateStats();
  setupEventListeners();
  lucide.createIcons();
  initFirebase();
});

function initFirebase() {
  const config = window.FIREBASE_CONFIG;
  const configIsReady = config &&
    config.apiKey && config.authDomain && config.projectId && config.appId &&
    !Object.values(config).some(value => String(value).startsWith('ISI_'));

  if (!configIsReady) {
    renderMainAuthForm();
    return;
  }

  try {
    if (!firebase.apps.length) firebase.initializeApp(config);
    firebaseAuth = firebase.auth();
    firestore = firebase.firestore();
    firebaseReady = true;
    firestore.collection('reports').orderBy('createdAt', 'desc').onSnapshot(snapshot => {
      reports = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      renderReports();
      updateStats();
      renderNavbarAuth();
      if (document.getElementById('myReportsModal').classList.contains('open')) {
        renderMyReportsList();
      }
    }, error => {
      console.error('Gagal memuat laporan dari Firestore:', error);
      showToast('Laporan gagal dimuat. Periksa konfigurasi dan Firestore Rules.');
    });

    firebaseAuth.onAuthStateChanged(user => {
      currentUser = user ? {
        uid: user.uid,
        name: user.displayName || user.email,
        email: user.email,
        picture: user.photoURL || '',
        color: '#0B6E69'
      } : null;
      renderNavbarAuth();
      if (!user) closeMyReportsModal();
      if (document.getElementById('authModal').classList.contains('open')) {
        renderMainAuthForm();
      }
    });
  } catch (error) {
    console.error('Firebase gagal diinisialisasi:', error);
    showToast('Firebase gagal diinisialisasi. Periksa firebase-config.js.');
  }
}

function renderMainAuthForm(mode = 'chooser') {
  const box = document.getElementById('authBox');
  const setupNotice = firebaseReady ? '' : `
    <div class="auth-notice">
      Login belum aktif. Isi konfigurasi Firebase di <strong>firebase-config.js</strong>,
      aktifkan Authentication (Google dan Email/Password), lalu siapkan Firestore.
    </div>`;
  const googleButton = `
    <button type="button" class="google-btn" onclick="loginWithGoogle()" ${firebaseReady ? '' : 'disabled'}>
      <svg width="18" height="18" viewBox="0 0 24 24">
        <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/>
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"/>
        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"/>
        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"/>
      </svg>
      <span>Lanjutkan dengan Google</span>
    </button>
  `;

  if (mode === 'chooser') {
    box.innerHTML = `
      <h3 class="auth-box-title">Login ke CampusTrace</h3>
      <p class="auth-box-sub">Pilih cara untuk masuk atau buat akun baru.</p>
      ${setupNotice}
      <div class="auth-choice-group">
        <button type="button" class="btn btn-primary btn-block" onclick="renderMainAuthForm('signin')">Sign in</button>
        <button type="button" class="btn btn-outline btn-block" onclick="renderMainAuthForm('signup')">Sign up</button>
      </div>
      <div class="auth-divider"><span>atau</span></div>
      ${googleButton}
    `;
  } else {
    const signingUp = mode === 'signup';
    box.innerHTML = `
      <button type="button" class="text-link-btn auth-back-link" onclick="renderMainAuthForm()">&larr; Kembali</button>
      <h3 class="auth-box-title">${signingUp ? 'Buat akun baru' : 'Sign in'}</h3>
      <p class="auth-box-sub">${signingUp ? 'Daftar untuk berbagi laporan dengan komunitas.' : 'Masuk ke akun CampusTrace kamu.'}</p>
      ${setupNotice}
      <form id="emailAuthForm">
        ${signingUp ? `<div class="form-group"><label for="authName">Nama lengkap</label><input id="authName" type="text" autocomplete="name" required /></div>` : ''}
        <div class="form-group"><label for="authEmail">Email</label><input id="authEmail" type="email" autocomplete="email" required /></div>
        <div class="form-group"><label for="authPassword">Password</label><input id="authPassword" type="password" minlength="6" autocomplete="${signingUp ? 'new-password' : 'current-password'}" required /></div>
        <button type="submit" class="btn btn-primary btn-block" ${firebaseReady ? '' : 'disabled'}>${signingUp ? 'Sign up' : 'Sign in'}</button>
      </form>
      <div class="auth-divider"><span>atau</span></div>
      ${googleButton}
      <p class="auth-switch">${signingUp ? 'Sudah punya akun?' : 'Belum punya akun?'}
        <button type="button" class="auth-inline-link" onclick="renderMainAuthForm('${signingUp ? 'signin' : 'signup'}')">${signingUp ? 'Sign in' : 'Sign up'}</button>
      </p>
    `;
    document.getElementById('emailAuthForm').addEventListener('submit', async event => {
      event.preventDefault();
      if (!firebaseReady) return;
      const email = document.getElementById('authEmail').value.trim();
      const password = document.getElementById('authPassword').value;
      try {
        if (signingUp) {
          const name = document.getElementById('authName').value.trim();
          const credential = await firebaseAuth.createUserWithEmailAndPassword(email, password);
          await credential.user.updateProfile({ displayName: name });
        } else {
          await firebaseAuth.signInWithEmailAndPassword(email, password);
        }
        closeAuthModal();
      } catch (error) {
        showToast(authErrorMessage(error));
      }
    });
  }
  lucide.createIcons();
}

async function loginWithGoogle() {
  if (!firebaseReady) return;
  try {
    await firebaseAuth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
    closeAuthModal();
  } catch (error) {
    showToast(authErrorMessage(error));
  }
}

function authErrorMessage(error) {
  const messages = {
    'auth/email-already-in-use': 'Email ini sudah terdaftar. Silakan sign in.',
    'auth/invalid-email': 'Format email tidak valid.',
    'auth/weak-password': 'Password minimal 6 karakter.',
    'auth/user-not-found': 'Akun tidak ditemukan. Silakan sign up.',
    'auth/wrong-password': 'Password tidak sesuai.',
    'auth/invalid-credential': 'Email atau password tidak sesuai.',
    'auth/popup-closed-by-user': 'Login Google dibatalkan.',
    'auth/unauthorized-domain': 'Domain situs belum diizinkan di Firebase Authentication.'
  };
  return messages[error.code] || `Login gagal: ${error.message}`;
}

/* =========================================================
   NAVBAR & AUTHENTICATION UI
========================================================= */
function renderNavbarAuth() {
  const navAuthArea = document.getElementById('navAuthArea');
  const modalAuthBanner = document.getElementById('modalAuthBanner');

  if (!currentUser) {
    navAuthArea.innerHTML = `
      <button class="nav-signin-btn" onclick="openAuthModal()">Login</button>
      <button class="btn btn-primary btn-sm" onclick="openReportModal()">
        <i data-lucide="plus"></i> Report item
      </button>
    `;
    if (modalAuthBanner) modalAuthBanner.classList.remove('hidden');
  } else {
    const myCount = reports.filter(r => r.authorUid === currentUser.uid).length;
    const initial = currentUser.name.charAt(0).toUpperCase();
    const avatarHtml = currentUser.picture
      ? `<img src="${currentUser.picture}" alt="${escapeHtml(currentUser.name)}" referrerpolicy="no-referrer" />`
      : initial;

    navAuthArea.innerHTML = `
      <button class="btn btn-primary btn-sm" onclick="openReportModal()">
        <i data-lucide="plus"></i> Report item
      </button>

      <div class="profile-menu-wrapper">
        <button class="profile-trigger" onclick="toggleProfileDropdown(event)">
          <div class="user-avatar" style="background:${currentUser.color || '#0B6E69'}">${avatarHtml}</div>
          <span class="user-name-short">${escapeHtml(currentUser.name)}</span>
          <i data-lucide="chevron-down" style="width:15px;height:15px;color:#5C6B6A;"></i>
        </button>

        <div class="profile-dropdown hidden" id="profileDropdown">
          <div class="dropdown-user-info">
            <strong>${escapeHtml(currentUser.name)}</strong>
            <span>${escapeHtml(currentUser.email)}</span>
          </div>

          <button class="dropdown-item" onclick="openMyReportsModal()">
            <span class="dropdown-item-left">
              <i data-lucide="folder-kanban"></i> Manage Laporan Saya
            </span>
            <span class="badge-count">${myCount}</span>
          </button>

          <button class="dropdown-item" onclick="closeDropdown(); openReportModal();">
            <span class="dropdown-item-left">
              <i data-lucide="plus-circle"></i> Buat Laporan Baru
            </span>
          </button>

          <button class="dropdown-item logout" onclick="logoutUser()">
            <span class="dropdown-item-left">
              <i data-lucide="log-out"></i> Sign out
            </span>
          </button>
        </div>
      </div>
    `;
    if (modalAuthBanner) modalAuthBanner.classList.add('hidden');
  }

  lucide.createIcons();
}

function toggleProfileDropdown(e) {
  e.stopPropagation();
  const dd = document.getElementById('profileDropdown');
  if (dd) dd.classList.toggle('hidden');
}

function closeDropdown() {
  const dd = document.getElementById('profileDropdown');
  if (dd) dd.classList.add('hidden');
}

document.addEventListener('click', () => {
  closeDropdown();
});

function openAuthModal() {
  renderMainAuthForm('chooser');
  document.getElementById('authModal').classList.add('open');
  lucide.createIcons();
}

function closeAuthModal() {
  document.getElementById('authModal').classList.remove('open');
}

async function logoutUser() {
  try {
    await firebaseAuth.signOut();
    closeMyReportsModal();
    showToast('Anda telah keluar dari akun.');
  } catch (error) {
    showToast(authErrorMessage(error));
  }
}

/* =========================================================
   RENDER COMMUNITY BOARD & FILTERING (TANPA FILTER LOKASI)
========================================================= */
function renderReports() {
  const grid = document.getElementById('reportsGrid');
  const keyword = document.getElementById('searchInput').value.toLowerCase().trim();
  const statusFilter = document.getElementById('statusFilter').value;
  const categoryFilter = document.getElementById('categoryFilter').value;

  if (reports.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">
          <i data-lucide="inbox"></i>
        </div>
        <h3>Belum ada laporan di board</h3>
        <p>Jadilah yang pertama melaporkan barang hilang atau temuan di kampus.</p>
        <button class="btn btn-primary btn-sm" onclick="openReportModal()">
          <i data-lucide="plus"></i> Buat laporan pertama
        </button>
      </div>
    `;
    lucide.createIcons();
    return;
  }

  const filtered = reports.filter(item => {
    const matchKeyword =
      item.title.toLowerCase().includes(keyword) ||
      item.description.toLowerCase().includes(keyword) ||
      item.location.toLowerCase().includes(keyword);

    const matchStatus = statusFilter === 'all' || item.type === statusFilter;
    const matchCategory = categoryFilter === 'All' || item.category === categoryFilter;

    return matchKeyword && matchStatus && matchCategory;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <h3>Tidak ada laporan yang cocok</h3>
        <p>Coba ubah kata kunci pencarian atau filter kategori di atas.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map(item => `
    <article class="report-card" onclick="openDetailModal('${item.id}')">
      <div class="card-image-wrap">
        <span class="type-badge ${item.type}">${item.type}</span>
        ${
          item.image
            ? `<img src="${item.image}" alt="${escapeHtml(item.title)}" />`
            : `<div class="card-placeholder-img">
                 <i data-lucide="package" style="width:32px;height:32px;"></i>
                 <span style="font-size:0.78rem;">Tanpa foto</span>
               </div>`
        }
      </div>

      <div class="card-body">
        <div class="card-meta-top">
          <span class="card-category">${escapeHtml(item.category)}</span>
          <span class="card-status ${item.status}">
            <span class="status-dot"></span> ${item.status}
          </span>
        </div>

        <h3 class="card-title">${escapeHtml(item.title)}</h3>
        <p class="card-desc">${escapeHtml(item.description)}</p>

        <div class="card-footer">
          <div class="card-info-group">
            <span class="card-info-item">
              <i data-lucide="map-pin"></i> ${escapeHtml(item.location)}
            </span>
            <span class="card-info-item">
              <i data-lucide="calendar"></i> ${escapeHtml(item.date)}
            </span>
          </div>
          <span class="card-arrow">
            <i data-lucide="arrow-up-right"></i>
          </span>
        </div>
      </div>
    </article>
  `).join('');

  lucide.createIcons();
}

function resetFilters() {
  document.getElementById('searchInput').value = '';
  document.getElementById('statusFilter').value = 'all';
  document.getElementById('categoryFilter').value = 'All';
  renderReports();
}

function updateStats() {
  document.getElementById('statTotal').textContent = reports.length;
  document.getElementById('statActive').textContent = reports.filter(r => r.status === 'Active').length;
  document.getElementById('statReturned').textContent = reports.filter(r => r.status === 'Returned').length;
}

/* =========================================================
   BUAT & EDIT LAPORAN MODAL
========================================================= */
function openReportModal(editId = null) {
  const modal = document.getElementById('reportModal');
  const form = document.getElementById('reportForm');
  form.reset();
  clearImageUpload();

  if (editId) {
    const target = reports.find(r => r.id === editId);
    if (!target) return;

    document.getElementById('editReportId').value = target.id;
    document.getElementById('reportModalTitle').textContent = 'Perbarui laporan';
    document.querySelector('#submitReportBtn span').textContent = 'Simpan perubahan';

    setReportType(target.type);
    document.getElementById('itemName').value = target.title;
    document.getElementById('itemCategory').value = target.category;
    document.getElementById('itemLocation').value = target.location;
    document.getElementById('itemDate').value = target.date;
    document.getElementById('itemDesc').value = target.description;

    if (target.image) {
      uploadedImageBase64 = target.image;
      document.getElementById('imagePreview').src = target.image;
      document.getElementById('imagePreviewContainer').classList.remove('hidden');
      document.getElementById('fileNameLabel').textContent = 'Ganti foto barang';
    }
  } else {
    document.getElementById('editReportId').value = '';
    document.getElementById('reportModalTitle').textContent = 'Buat laporan baru';
    document.querySelector('#submitReportBtn span').textContent = 'Publikasikan laporan';
    setReportType('LOST');
    document.getElementById('itemDate').valueAsDate = new Date();
  }

  renderNavbarAuth();
  modal.classList.add('open');
  lucide.createIcons();
}

function closeReportModal() {
  document.getElementById('reportModal').classList.remove('open');
}

function setReportType(type) {
  currentReportType = type;
  const btnLost = document.getElementById('btnTypeLost');
  const btnFound = document.getElementById('btnTypeFound');

  btnLost.className = 'type-btn';
  btnFound.className = 'type-btn';

  if (type === 'LOST') {
    btnLost.classList.add('active-lost');
  } else {
    btnFound.classList.add('active-found');
  }
}

document.getElementById('itemImage').addEventListener('change', async function (e) {
  const file = e.target.files[0];
  if (!file) return;

  try {
    uploadedImageBase64 = await compressImage(file);
    document.getElementById('imagePreview').src = uploadedImageBase64;
    document.getElementById('imagePreviewContainer').classList.remove('hidden');
    document.getElementById('fileNameLabel').textContent = file.name;
  } catch (error) {
    document.getElementById('itemImage').value = '';
    showToast(error.message);
  }
});

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Foto gagal dibaca.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('Foto tidak valid.'));
      image.onload = () => {
        const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        let compressed = '';
        for (const quality of [0.75, 0.6, 0.45, 0.3]) {
          compressed = canvas.toDataURL('image/jpeg', quality);
          if (compressed.length <= 550000) break;
        }
        if (compressed.length > 550000) {
          reject(new Error('Ukuran foto terlalu besar setelah dikompres. Pilih foto yang lebih kecil.'));
          return;
        }
        resolve(compressed);
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function clearImageUpload() {
  uploadedImageBase64 = '';
  document.getElementById('itemImage').value = '';
  document.getElementById('imagePreview').src = '';
  document.getElementById('imagePreviewContainer').classList.add('hidden');
  document.getElementById('fileNameLabel').textContent = 'Tambah foto barang (opsional)';
}

document.getElementById('reportForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  if (!currentUser || !firebaseReady) {
    closeReportModal();
    openAuthModal();
    showToast('Login dulu untuk memublikasikan laporan.');
    return;
  }

  const editId = document.getElementById('editReportId').value;
  const title = document.getElementById('itemName').value.trim();
  const category = document.getElementById('itemCategory').value;
  const location = document.getElementById('itemLocation').value.trim();
  const date = document.getElementById('itemDate').value;
  const description = document.getElementById('itemDesc').value.trim();

  try {
    let report;
    if (editId) {
      const existing = reports.find(item => item.id === editId);
      if (!existing || existing.authorUid !== currentUser.uid) {
        showToast('Kamu tidak punya izin untuk mengubah laporan ini.');
        return;
      }
      report = {
        ...existing,
        type: currentReportType,
        title,
        category,
        location,
        date,
        description,
        image: uploadedImageBase64
      };
    } else {
      const reportRef = firestore.collection('reports').doc();
      report = {
        id: reportRef.id,
        type: currentReportType,
        category,
        status: 'Active',
        title,
        description,
        location,
        date,
        image: uploadedImageBase64,
        authorUid: currentUser.uid,
        authorEmail: currentUser.email,
        authorName: currentUser.name,
        createdAt: Date.now()
      };
    }

    await firestore.collection('reports').doc(report.id).set(report);
    closeReportModal();
    showToast(editId ? 'Laporan berhasil diperbarui!' : 'Laporan baru berhasil dipublikasikan!');
  } catch (error) {
    console.error('Gagal menyimpan laporan:', error);
    showToast('Laporan gagal disimpan. Periksa koneksi dan Firestore Rules.');
  }
});

/* =========================================================
   MANAGE LAPORAN SAYA (PROFIL DASHBOARD)
========================================================= */
function openMyReportsModal() {
  closeDropdown();
  if (!currentUser) {
    openAuthModal();
    return;
  }

  const initial = currentUser.name.charAt(0).toUpperCase();
  const avatarHtml = currentUser.picture
    ? `<img src="${currentUser.picture}" alt="${escapeHtml(currentUser.name)}" referrerpolicy="no-referrer" />`
    : initial;

  document.getElementById('profileHeaderBox').innerHTML = `
    <div class="profile-avatar-lg" style="background:${currentUser.color || '#0B6E69'}">${avatarHtml}</div>
    <div>
      <strong style="font-size:1.08rem;display:block;">${escapeHtml(currentUser.name)}</strong>
      <span style="font-size:0.86rem;color:#5C6B6A;">${escapeHtml(currentUser.email)}</span>
    </div>
  `;

  renderMyReportsList();
  document.getElementById('myReportsModal').classList.add('open');
  lucide.createIcons();
}

function closeMyReportsModal() {
  document.getElementById('myReportsModal').classList.remove('open');
}

function renderMyReportsList() {
  const container = document.getElementById('myReportsList');
  const myItems = reports.filter(r => r.authorUid === currentUser.uid);

  if (myItems.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p style="margin-bottom:12px;">Kamu belum memiliki laporan yang dibuat dengan akun ini.</p>
        <button class="btn btn-primary btn-sm" onclick="closeMyReportsModal(); openReportModal();">
          <i data-lucide="plus"></i> Buat laporan pertamamu
        </button>
      </div>
    `;
    lucide.createIcons();
    return;
  }

  container.innerHTML = myItems.map(item => `
    <div class="my-report-item">
      <div class="my-report-left">
        ${
          item.image
            ? `<img src="${item.image}" class="my-report-thumb" alt="${escapeHtml(item.title)}" />`
            : `<div class="my-report-thumb"><i data-lucide="package"></i></div>`
        }
        <div class="my-report-info">
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="type-badge ${item.type}" style="position:static;padding:2px 8px;">${item.type}</span>
            <span class="card-status ${item.status}"><span class="status-dot"></span> ${item.status}</span>
          </div>
          <h4>${escapeHtml(item.title)}</h4>
          <div class="my-report-meta">
            ${escapeHtml(item.location)} &bull; ${escapeHtml(item.date)} &bull; ${escapeHtml(item.category)}
          </div>
        </div>
      </div>

      <div class="my-report-actions">
        <button class="btn btn-outline btn-sm" onclick="toggleReportStatus('${item.id}')" title="Ubah status aktif/selesai">
          <i data-lucide="check-circle-2"></i>
          ${item.status === 'Active' ? 'Tandai Selesai' : 'Aktifkan Lagi'}
        </button>
        <button class="btn btn-outline btn-sm" onclick="openReportModal('${item.id}')" title="Perbarui laporan">
          <i data-lucide="pencil"></i> Edit
        </button>
        <button class="btn btn-danger-outline btn-sm" onclick="deleteMyReport('${item.id}')" title="Hapus laporan">
          <i data-lucide="trash-2"></i> Hapus
        </button>
      </div>
    </div>
  `).join('');

  lucide.createIcons();
}

async function toggleReportStatus(id) {
  const idx = reports.findIndex(r => r.id === id);
  if (idx === -1) return;

  const status = reports[idx].status === 'Active' ? 'Returned' : 'Active';
  try {
    await firestore.collection('reports').doc(id).update({ status });
    showToast(`Status diubah menjadi ${status}`);
  } catch (error) {
    console.error('Gagal mengubah status laporan:', error);
    showToast('Status gagal diubah. Periksa koneksi dan Firestore Rules.');
  }
}

async function deleteMyReport(id) {
  const confirmed = confirm('Yakin ingin menghapus laporan ini secara permanen?');
  if (!confirmed) return;

  try {
    await firestore.collection('reports').doc(id).delete();
    showToast('Laporan berhasil dihapus.');
  } catch (error) {
    console.error('Gagal menghapus laporan:', error);
    showToast('Laporan gagal dihapus. Periksa koneksi dan Firestore Rules.');
  }
}

/* =========================================================
   DETAIL MODAL
========================================================= */
function openDetailModal(id) {
  const item = reports.find(r => r.id === id);
  if (!item) return;

  const isOwner = currentUser && currentUser.uid === item.authorUid;

  document.getElementById('detailModalBody').innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
      <span class="type-badge ${item.type}" style="position:static;">${item.type}</span>
      <span class="card-category">${escapeHtml(item.category)}</span>
      <span class="card-status ${item.status}"><span class="status-dot"></span> ${item.status}</span>
    </div>

    <h2 class="modal-title">${escapeHtml(item.title)}</h2>

    ${
      item.image
        ? `<img src="${item.image}" class="detail-img" alt="${escapeHtml(item.title)}" />`
        : ''
    }

    <p style="color:#142221;font-size:0.96rem;line-height:1.65;">${escapeHtml(item.description)}</p>

    <div class="detail-meta-list">
      <div>
        <span>Lokasi terakhir / ditemukan</span>
        <strong>${escapeHtml(item.location)}</strong>
      </div>
      <div>
        <span>Tanggal kejadian</span>
        <strong>${escapeHtml(item.date)}</strong>
      </div>
      <div>
        <span>Dilaporkan oleh</span>
        <strong>${escapeHtml(item.authorName)}</strong>
      </div>
      <div>
        <span>Kontak pelapor</span>
        <strong>${escapeHtml(item.authorEmail)}</strong>
      </div>
    </div>

    ${
      isOwner
        ? `<div style="margin-top:20px;display:flex;gap:10px;justify-content:flex-end;">
             <button class="btn btn-outline btn-sm" onclick="closeDetailModal(); openReportModal('${item.id}');">
               <i data-lucide="pencil"></i> Edit Laporan Ini
             </button>
             <button class="btn btn-danger-outline btn-sm" onclick="closeDetailModal(); deleteMyReport('${item.id}');">
               <i data-lucide="trash-2"></i> Hapus
             </button>
           </div>`
        : ''
    }
  `;

  document.getElementById('detailModal').classList.add('open');
  lucide.createIcons();
}

function closeDetailModal() {
  document.getElementById('detailModal').classList.remove('open');
}

function closeAllViews() {
  closeReportModal();
  closeDetailModal();
  closeMyReportsModal();
  closeAuthModal();
}

/* =========================================================
   EVENT LISTENERS & HELPERS
========================================================= */
function setupEventListeners() {
  document.getElementById('searchInput').addEventListener('input', renderReports);
  document.getElementById('statusFilter').addEventListener('change', renderReports);
  document.getElementById('categoryFilter').addEventListener('change', renderReports);

  ['reportModal', 'detailModal', 'myReportsModal'].forEach(modalId => {
    const el = document.getElementById(modalId);
    el.addEventListener('click', (e) => {
      if (e.target === el) {
        el.classList.remove('open');
      }
    });
  });
}

function showToast(message) {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3500);
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}