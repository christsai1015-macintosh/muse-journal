/* ============================================================
   漫遊日誌 — 前端展示版控制邏輯 (app.js)
   無須 Node-RED 與 MySQL，完全活在瀏覽器中
   ============================================================ */

'use strict';

const TMDB_API_KEY = 'd2a908377e0ab26488ddf43626975d60'; // 您的 TMDB API Key

// 圖片載入失敗時的 SVG 預設圖產生器 (100% 離線可用，無網路依賴，使用 Base64 編碼以相容所有瀏覽器)
function getPlaceholderPoster(type) {
  let emoji = '🎬';
  if (type === 'game') emoji = '🎮';
  if (type === 'anime') emoji = '🌸';
  
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300" viewBox="0 0 200 300">
    <rect width="100%" height="100%" fill="#f1f5f9"/>
    <rect x="10" y="10" width="180" height="280" rx="8" fill="none" stroke="#cbd5e1" stroke-width="1.5" stroke-dasharray="4 4"/>
    <text x="100" y="140" fill="#94a3b8" font-size="36" text-anchor="middle">${emoji}</text>
    <text x="100" y="180" fill="#64748b" font-family="system-ui,-apple-system,sans-serif" font-size="13" font-weight="bold" text-anchor="middle">無圖片資料</text>
    <text x="100" y="200" fill="#94a3b8" font-family="system-ui,-apple-system,sans-serif" font-size="10" text-anchor="middle">No Cover Image</text>
  </svg>`;
  
  return 'data:image/svg+xml;base64,' + window.btoa(unescape(encodeURIComponent(svg)));
}

window.handleImageError = function(img, type) {
  img.onerror = null;
  img.src = getPlaceholderPoster(type);
};

// 全域狀態管理
let currentCategory = 'movie'; // 'movie', 'game', 'anime'
let currentUser = null; //當前登入之使用者 { id, username }
let currentSelectedItem = null; // 當前在彈窗中開啟的作品資料

// 頁面初始化與 LocalStorage 資料庫初始化
document.addEventListener('DOMContentLoaded', () => {
  initLocalStorageDatabase();
  checkAuthSession();
  switchMainTab('explore');
  loadGlobalReviews();
  
  // 設定作品詳細海報圖的錯誤處理
  const detailCover = document.getElementById('detail-cover');
  if (detailCover) {
    detailCover.onerror = function() {
      window.handleImageError(this, currentSelectedItem ? currentSelectedItem.item_type : 'movie');
    };
  }
});

// ============================================================
// LocalStorage 資料庫初始化器 (模擬後端 MySQL 資料表)
// ============================================================
function initLocalStorageDatabase() {
  // 1. 初始化使用者資料表 (users)
  if (!localStorage.getItem('db_users')) {
    const defaultUsers = [
      { id: '1', username: 'chris', password: '123' },
      { id: '2', username: 'Alice', password: '123' },
      { id: '3', username: 'Bob', password: '123' }
    ];
    localStorage.setItem('db_users', JSON.stringify(defaultUsers));
  }

  // 2. 初始化個人清單關聯表 (user_lists)
  if (!localStorage.getItem('db_user_lists')) {
    localStorage.setItem('db_user_lists', JSON.stringify([]));
  }

  // 3. 初始化社群評價表 (reviews) 並自動預填一些精美評價
  if (!localStorage.getItem('db_reviews')) {
    const defaultReviews = [
      {
        id: 1,
        username: 'Alice',
        item_type: 'movie',
        external_id: 'tmdb_157336',
        title: '星際效應 (Interstellar)',
        cover_url: 'https://image.tmdb.org/t/p/w500/v7Iib57HHgSEI9B7XYRF6qrs11T.jpg',
        rating: 5,
        comment: '諾蘭導演的太空神作！配樂氣勢磅礴，探討愛與引力的主題令人動容，每次看都淚流滿面。',
        created_at: new Date(Date.now() - 3600000 * 24).toISOString() // 1 天前
      },
      {
        id: 2,
        username: 'Bob',
        item_type: 'game',
        external_id: 'igdb_1029',
        title: '薩爾達傳說：荒野之息 (The Legend of Zelda: Breath of the Wild)',
        cover_url: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co3p2d.png',
        rating: 5,
        comment: '開放世界的巔峰之作，海拉魯大陸的探索感無可比擬，細節豐富到讓人讚嘆！',
        created_at: new Date(Date.now() - 3600000 * 6).toISOString() // 6 小時前
      },
      {
        id: 3,
        username: 'chris',
        item_type: 'anime',
        external_id: 'anilist_16498',
        title: '進擊的巨人 (Attack on Titan)',
        cover_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx16498-C6FPmWm59mWg.png',
        rating: 5,
        comment: '神作不解釋，龐大的世界觀跟神級的轉折，艾連的抉擇與自由的真諦發人深省。',
        created_at: new Date(Date.now() - 3600000 * 2).toISOString() // 2 小時前
      }
    ];
    localStorage.setItem('db_reviews', JSON.stringify(defaultReviews));
  }
}

// ============================================================
// 1. 會員狀態與登入註冊處理
// ============================================================
function checkAuthSession() {
  const username = localStorage.getItem('auth_username');
  const userId = localStorage.getItem('auth_user_id');

  if (username && userId) {
    currentUser = { id: userId, username: username };
    document.getElementById('auth-status-logged-out').style.display = 'none';
    document.getElementById('auth-status-logged-in').style.display = 'flex';
    document.getElementById('current-username').textContent = username;
    document.getElementById('nav-btn-library').style.display = 'inline-block';
    
    const reviewForm = document.getElementById('review-form-container');
    const detailActionsAuth = document.getElementById('detail-actions-auth-only');
    const detailActionsGuest = document.getElementById('detail-actions-guest-only');
    if (reviewForm) reviewForm.style.display = 'block';
    if (detailActionsAuth) detailActionsAuth.style.display = 'flex';
    if (detailActionsGuest) detailActionsGuest.style.display = 'none';
  } else {
    currentUser = null;
    document.getElementById('auth-status-logged-out').style.display = 'flex';
    document.getElementById('auth-status-logged-in').style.display = 'none';
    document.getElementById('nav-btn-library').style.display = 'none';
    
    const reviewForm = document.getElementById('review-form-container');
    const detailActionsAuth = document.getElementById('detail-actions-auth-only');
    const detailActionsGuest = document.getElementById('detail-actions-guest-only');
    if (reviewForm) reviewForm.style.display = 'none';
    if (detailActionsAuth) detailActionsAuth.style.display = 'none';
    if (detailActionsGuest) detailActionsGuest.style.display = 'block';
  }
}

function openAuthModal(mode = 'login') {
  const modal = document.getElementById('auth-modal');
  const title = document.getElementById('auth-modal-title');
  const submitBtn = document.getElementById('auth-submit-btn');
  const modeInput = document.getElementById('auth-mode');
  
  modeInput.value = mode;
  if (mode === 'login') {
    title.textContent = '帳號登入';
    submitBtn.textContent = '立即登入';
  } else {
    title.textContent = '新會員註冊';
    submitBtn.textContent = '建立新帳號';
  }
  
  modal.classList.add('active');
}

function closeAuthModal() {
  document.getElementById('auth-modal').classList.remove('active');
  document.getElementById('auth-form').reset();
}

function handleAuthSubmit(e) {
  e.preventDefault();
  const mode = document.getElementById('auth-mode').value;
  const username = document.getElementById('auth-username').value.trim();
  const password = document.getElementById('auth-password').value;

  const users = JSON.parse(localStorage.getItem('db_users') || '[]');

  if (mode === 'register') {
    // 註冊邏輯
    if (users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
      alert('該帳號名稱已被註冊，請換一個！');
      return;
    }
    const newId = String(users.length + 1);
    users.push({ id: newId, username: username, password: password });
    localStorage.setItem('db_users', JSON.stringify(users));
    alert('註冊成功！請使用新註冊之帳號登入。');
    openAuthModal('login');
  } else {
    // 登入邏輯
    const matchedUser = users.find(u => u.username.toLowerCase() === username.toLowerCase() && u.password === password);
    if (matchedUser) {
      alert('登入成功！');
      localStorage.setItem('auth_username', matchedUser.username);
      localStorage.setItem('auth_user_id', matchedUser.id);
      closeAuthModal();
      checkAuthSession();
      loadUserLibrary();
    } else {
      alert('帳號或密碼錯誤，請重新輸入。');
    }
  }
}

function handleLogout() {
  localStorage.removeItem('auth_username');
  localStorage.removeItem('auth_user_id');
  currentUser = null;
  checkAuthSession();
  switchMainTab('explore');
  alert('您已安全登出。');
}

// ============================================================
// 2. 主頁面區塊與子分頁切換
// ============================================================
function switchMainTab(tabName) {
  document.querySelectorAll('.nav-link').forEach(btn => {
    btn.classList.remove('active');
    if (btn.getAttribute('onclick').includes(tabName)) {
      btn.classList.add('active');
    }
  });

  document.querySelectorAll('.tab-pane').forEach(pane => {
    pane.classList.remove('active');
  });
  document.getElementById(`section-${tabName}`).classList.add('active');

  if (tabName === 'library' && currentUser) {
    loadUserLibrary();
  } else if (tabName === 'feed') {
    loadGlobalReviews();
  }
}

function setCategory(category) {
  currentCategory = category;
  
  document.querySelectorAll('.category-btn').forEach(btn => {
    btn.classList.remove('active');
  });
  document.getElementById(`cat-btn-${category}`).classList.add('active');
  
  const searchInput = document.getElementById('search-input');
  if (category === 'movie') {
    searchInput.placeholder = '搜尋電影，例如：星際效應、全面啟動、沙丘...';
  } else if (category === 'game') {
    searchInput.placeholder = '搜尋遊戲，例如：薩爾達傳說、艾爾登法環、俠盜獵車手...';
  } else if (category === 'anime') {
    searchInput.placeholder = '搜尋動畫，例如：進擊的巨人、鬼滅之刃、間諜家家酒...';
  }
}

// ============================================================
// 3. 搜尋處理 (直連外部 API 與本地模擬)
// ============================================================
const localMockData = {
  game: [
    {
      item_type: 'game',
      external_id: 'igdb_1029',
      title: '薩爾達傳說：荒野之息 (The Legend of Zelda: Breath of the Wild)',
      cover_url: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co3p2d.png',
      release_date: '2017-03-03',
      score: 9.6,
      overview: '沉睡了百年的主角林克在廢墟中醒來，在神祕聲音引導下，展開探索海拉魯王國的壯麗冒險。'
    },
    {
      item_type: 'game',
      external_id: 'igdb_119133',
      title: '艾爾登法環 (Elden Ring)',
      cover_url: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co4kb2.png',
      release_date: '2022-02-25',
      score: 9.5,
      overview: '在黃金律法破碎的交界地，玩家將扮演褪色者，拿起武器挑戰半神，收集大盧恩，成為艾爾登之王。'
    },
    {
      item_type: 'game',
      external_id: 'igdb_1020',
      title: '俠盜獵車手 V (Grand Theft Auto V)',
      cover_url: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co1r7f.png',
      release_date: '2013-09-17',
      score: 9.2,
      overview: '三個背景截然不同的罪犯在洛聖都為了生存與金錢而奔波，展開一連串驚心動魄的搶劫行動。'
    }
  ]
};

function getMockFallback(type, query) {
  const dataList = localMockData[type] || [];
  let filtered = dataList.filter(item => 
      item.title.toLowerCase().includes(query.toLowerCase())
  );
  
  if (filtered.length === 0) {
      const randomId = Math.floor(Math.random() * 100000);
      let placeholderCover = 'https://via.placeholder.com/200x300?text=' + encodeURIComponent(type.toUpperCase());
      
      filtered = [{
          item_type: type,
          external_id: `mock_${type}_${randomId}`,
          title: `${query} (${type.toUpperCase()} 模擬項目)`,
          cover_url: placeholderCover,
          release_date: new Date().toISOString().substring(0, 10),
          score: 7.5,
          overview: `這是為搜尋關鍵字「${query}」動態產出的展示資料。雲端靜態展示版將對遊戲類目採用高品質模擬展示，以保護 API 安全。`
      }];
  }
  return filtered;
}

async function handleSearch(e) {
  e.preventDefault();
  const query = document.getElementById('search-input').value.trim();
  const grid = document.getElementById('search-results-grid');
  
  grid.innerHTML = '<div class="empty-state">正在從全球資料庫載入中，請稍候...</div>';
  
  try {
    let results = [];
    
    // 1. 電影搜尋 (直連 TMDB 官方 API)
    if (currentCategory === 'movie') {
      const res = await fetch(`https://api.themoviedb.org/3/search/movie?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(query)}&language=zh-TW`);
      const data = await res.json();
      if (data.results && data.results.length > 0) {
        results = data.results.map(item => ({
          item_type: 'movie',
          external_id: `tmdb_${item.id}`,
          title: item.title + (item.original_title && item.original_title !== item.title ? ` (${item.original_title})` : ''),
          cover_url: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : null,
          release_date: item.release_date || '未知',
          score: item.vote_average || 0.0,
          overview: item.overview || '此作品尚無簡介。'
        }));
      } else {
        results = getMockFallback('movie', query);
      }
    } 
    // 2. 動畫搜尋 (直連 AniList 官方 GraphQL API)
    else if (currentCategory === 'anime') {
      const queryStr = `query ($search: String) { Page(page: 1, perPage: 10) { media(search: $search, type: ANIME) { id title { native english romaji } coverImage { large } startDate { year month day } averageScore description } } }`;
      const variables = { search: query };
      
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: queryStr, variables })
      });
      const data = await res.json();
      
      if (data.data && data.data.Page && data.data.Page.media && data.data.Page.media.length > 0) {
        results = data.data.Page.media.map(media => {
          const title = media.title.native || media.title.english || media.title.romaji;
          const releaseDate = media.startDate.year ? `${media.startDate.year}-${String(media.startDate.month || 1).padStart(2, '0')}-${String(media.startDate.day || 1).padStart(2, '0')}` : '未知';
          const overview = media.description ? media.description.replace(/<[^>]*>/g, '') : '此作品尚無簡介。';
          return {
            item_type: 'anime',
            external_id: `anilist_${media.id}`,
            title: title,
            cover_url: media.coverImage.large || null,
            release_date: releaseDate,
            score: media.averageScore ? (media.averageScore / 10.0) : 0.0,
            overview: overview
          };
        });
      } else {
        results = getMockFallback('anime', query);
      }
    } 
    // 3. 遊戲搜尋 (為安全起見，在雲端展示版直接降級使用高水準模擬資料)
    else if (currentCategory === 'game') {
      results = getMockFallback('game', query);
    }

    if (results.length > 0) {
      renderItemsGrid(grid, results, true);
    } else {
      grid.innerHTML = '<div class="empty-state">⚠️ 找不到符合的作品，請更換關鍵字再試一次。</div>';
    }
  } catch (err) {
    grid.innerHTML = `<div class="empty-state">⚠️ 連線全球資料庫時發生異常：${err.message}</div>`;
  }
}

function renderItemsGrid(container, items, isSearchMode = false) {
  container.innerHTML = '';
  
  items.forEach(item => {
    const card = document.createElement('div');
    card.className = 'item-card';
    
    const coverUrl = item.cover_url || getPlaceholderPoster(item.item_type);
    const releaseYear = item.release_date ? item.release_date.substring(0, 4) : '未知';
    const ratingText = item.score ? `⭐ ${Number(item.score).toFixed(1)}` : '⭐ N/A';

    card.innerHTML = `
      <div class="item-poster-wrapper">
        <img class="item-poster" src="${coverUrl}" alt="${item.title}" loading="lazy" onerror="window.handleImageError(this, '${item.item_type || currentCategory}')" />
      </div>
      <div class="item-info">
        <h3 class="item-title">${item.title}</h3>
        <div class="item-meta">
          <span>📅 ${releaseYear}</span>
          <span style="color:#d4af37;">${ratingText}</span>
        </div>
      </div>
    `;
    
    card.addEventListener('click', () => openDetailModal(item));
    container.appendChild(card);
  });
}

// ============================================================
// 4. 詳細資料視窗與日誌評價 (讀寫 LocalStorage 資料)
// ============================================================
async function openDetailModal(item) {
  currentSelectedItem = item;
  
  const modal = document.getElementById('detail-modal');
  const typeBadge = document.getElementById('detail-type-badge');
  const title = document.getElementById('detail-title');
  const meta = document.getElementById('detail-meta');
  const cover = document.getElementById('detail-cover');
  const overview = document.getElementById('detail-overview');
  
  typeBadge.textContent = item.item_type === 'movie' ? '🎬 電影' : item.item_type === 'game' ? '🎮 遊戲' : '🌸 動畫';
  typeBadge.className = `badge ${item.item_type}`;
  title.textContent = item.title;
  cover.src = item.cover_url || getPlaceholderPoster(item.item_type);
  overview.textContent = item.overview || '此作品尚無簡介。';
  
  const year = item.release_date ? item.release_date.substring(0, 4) : '未知';
  const score = item.score ? `⭐ ${Number(item.score).toFixed(1)}` : '⭐ N/A';
  meta.textContent = `${year} • ${score}`;
  
  document.getElementById('review-form').reset();
  
  modal.classList.add('active');
  
  loadItemReviews(item.item_type, item.external_id);
}

function closeDetailModal() {
  document.getElementById('detail-modal').classList.remove('active');
  currentSelectedItem = null;
}

// 載入特定作品的社群評價 (從 LocalStorage 篩選)
function loadItemReviews(type, externalId) {
  const container = document.getElementById('item-reviews-list');
  container.innerHTML = '<div class="empty-state-sm">評論載入中...</div>';
  
  const reviews = JSON.parse(localStorage.getItem('db_reviews') || '[]');
  const matchedReviews = reviews.filter(r => r.item_type === type && r.external_id === externalId);
  
  setTimeout(() => { // 模擬網路載入微延遲，體驗更好
    if (matchedReviews.length > 0) {
      container.innerHTML = '';
      matchedReviews.forEach(rev => {
        const div = document.createElement('div');
        div.className = 'review-card';
        div.innerHTML = `
          <div class="review-card-header">
            <span class="review-author">👤 ${rev.username}</span>
            <span class="review-rating">${'★'.repeat(rev.rating)}${'☆'.repeat(5 - rev.rating)}</span>
          </div>
          <p class="review-comment">${rev.comment || '僅評分，無評語。'}</p>
        `;
        container.appendChild(div);
      });
    } else {
      container.innerHTML = '<div class="empty-state-sm">目前此作品尚無評論。</div>';
    }
  }, 100);
}

// 送出日誌評論 (寫入 LocalStorage)
function handleReviewSubmit(e) {
  e.preventDefault();
  if (!currentUser || !currentSelectedItem) {
    alert('請先登入後再發表評論！');
    return;
  }
  
  const ratingEl = document.querySelector('input[name="rating"]:checked');
  const comment = document.getElementById('review-comment').value.trim();
  
  if (!ratingEl) {
    alert('請點選星等評分！');
    return;
  }
  
  const rating = parseInt(ratingEl.value);
  const reviews = JSON.parse(localStorage.getItem('db_reviews') || '[]');
  
  const newReview = {
    id: reviews.length + 1,
    username: currentUser.username,
    item_type: currentSelectedItem.item_type,
    external_id: currentSelectedItem.external_id,
    title: currentSelectedItem.title,
    cover_url: currentSelectedItem.cover_url,
    rating: rating,
    comment: comment,
    created_at: new Date().toISOString()
  };
  
  reviews.unshift(newReview); // 最新的排在最前面
  localStorage.setItem('db_reviews', JSON.stringify(reviews));
  
  alert('評論發表成功！');
  document.getElementById('review-comment').value = '';
  const checkedRating = document.querySelector('input[name="rating"]:checked');
  if (checkedRating) checkedRating.checked = false;
  
  loadItemReviews(currentSelectedItem.item_type, currentSelectedItem.external_id);
  loadGlobalReviews();
}

// 加入個人清單 (寫入 LocalStorage)
function addToUserList(listType) {
  if (!currentUser || !currentSelectedItem) {
    alert('請先登入！');
    return;
  }
  
  const userLists = JSON.parse(localStorage.getItem('db_user_lists') || '[]');
  
  // 檢查是否已經加過同類型清單
  const exists = userLists.some(ul => ul.user_id === currentUser.id && ul.external_id === currentSelectedItem.external_id && ul.list_type === listType);
  
  if (exists) {
    alert(`這件作品已經在您的「${listType === 'wishlist' ? '想要清單' : '已經清單'}」中囉！`);
    return;
  }

  // 移出另一個類型的清單 (例如從想看移到已看)
  const filtered = userLists.filter(ul => !(ul.user_id === currentUser.id && ul.external_id === currentSelectedItem.external_id && ul.list_type !== listType));

  const newItem = {
    user_id: currentUser.id,
    item_type: currentSelectedItem.item_type,
    external_id: currentSelectedItem.external_id,
    title: currentSelectedItem.title,
    cover_url: currentSelectedItem.cover_url,
    release_date: currentSelectedItem.release_date,
    score: currentSelectedItem.score,
    overview: currentSelectedItem.overview,
    list_type: listType,
    created_at: new Date().toISOString()
  };
  
  filtered.unshift(newItem);
  localStorage.setItem('db_user_lists', JSON.stringify(filtered));
  
  alert(`成功加入您的「${listType === 'wishlist' ? '想要清單' : '已經清單'}」！`);
}

// ============================================================
// 5. 載入個人收藏庫與社群影評牆 (從 LocalStorage 讀取)
// ============================================================
let currentLibSubTab = 'wishlist';

function switchLibrarySubTab(subTab) {
  currentLibSubTab = subTab;
  
  document.querySelectorAll('.lib-tab').forEach(btn => {
    btn.classList.remove('active');
    if (btn.getAttribute('onclick').includes(subTab)) {
      btn.classList.add('active');
    }
  });
  
  loadUserLibrary();
}

function loadUserLibrary() {
  if (!currentUser) return;
  
  const grid = document.getElementById('library-grid');
  grid.innerHTML = '<div class="empty-state">讀取收藏清單中...</div>';
  
  const userLists = JSON.parse(localStorage.getItem('db_user_lists') || '[]');
  const matchedItems = userLists.filter(ul => ul.user_id === currentUser.id && ul.list_type === currentLibSubTab);
  
  setTimeout(() => {
    if (matchedItems.length > 0) {
      renderItemsGrid(grid, matchedItems);
    } else {
      grid.innerHTML = `<div class="empty-state">尚無任何作品在您的「${currentLibSubTab === 'wishlist' ? '想要清單' : '已經清單'}」中。</div>`;
    }
  }, 100);
}

function loadGlobalReviews() {
  const container = document.getElementById('global-reviews-feed');
  container.innerHTML = '<div class="empty-state">正在下載影評日誌...</div>';
  
  const reviews = JSON.parse(localStorage.getItem('db_reviews') || '[]');
  
  setTimeout(() => {
    if (reviews.length > 0) {
      container.innerHTML = '';
      reviews.forEach(rev => {
        const card = document.createElement('div');
        card.className = 'feed-card';
        
        const coverUrl = rev.cover_url || getPlaceholderPoster(rev.item_type);
        const typeIcon = rev.item_type === 'movie' ? '🎬' : rev.item_type === 'game' ? '🎮' : '🌸';
        const stars = '★'.repeat(rev.rating) + '☆'.repeat(5 - rev.rating);
        const dateStr = new Date(rev.created_at).toLocaleDateString('zh-TW', { hour: '2-digit', minute: '2-digit' });

        card.innerHTML = `
          <img class="feed-poster" src="${coverUrl}" alt="${rev.title}" onerror="window.handleImageError(this, '${rev.item_type}')" />
          <div class="feed-main">
            <div class="feed-header">
              <span class="feed-user-time">
                <span class="feed-user-name">👤 ${rev.username}</span>
                <span>📅 ${dateStr}</span>
              </span>
              <span class="feed-rating">${stars}</span>
            </div>
            <h3 class="feed-item-title">${typeIcon} ${rev.title}</h3>
            <p class="feed-comment-box">${rev.comment || '這名漫遊者沒有寫下任何文字評語，但送出了評分！'}</p>
          </div>
        `;
        
        card.querySelector('.feed-item-title').addEventListener('click', () => {
          openDetailModal({
            item_type: rev.item_type,
            external_id: rev.external_id,
            title: rev.title,
            cover_url: rev.cover_url,
            release_date: rev.release_date || '',
            score: rev.score || null,
            overview: rev.overview || ''
          });
        });
        
        container.appendChild(card);
      });
    } else {
      container.innerHTML = '<div class="empty-state">目前還沒有人發表評論，快來寫下全球第一篇評論日誌吧！</div>';
    }
  }, 100);
}
