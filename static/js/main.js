document.addEventListener('DOMContentLoaded', () => {
    // State variables
    let allNotes = [];
    let activeCategory = 'all';
    let activeTimeHorizon = 'all'; // 'all', '7', '30', '90'
    let searchQuery = '';
    let currentSort = 'desc'; // 'desc', 'asc'
    let currentView = 'grid'; // 'grid', 'list'
    let lastUpdatedTime = null;

    // DOM Elements
    const feedContainer = document.getElementById('feed-container');
    const loader = document.getElementById('loader');
    const errorState = document.getElementById('error-state');
    const errorMessage = document.getElementById('error-message');
    const emptyState = document.getElementById('empty-state');
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = refreshBtn.querySelector('.refresh-icon');
    const lastSyncTimeEl = document.getElementById('last-sync-time');
    const searchInput = document.getElementById('search-input');
    const searchClearBtn = document.getElementById('search-clear-btn');
    const categoryFilters = document.getElementById('category-filters');
    const timeFilters = document.getElementById('time-filters');
    const sortSelect = document.getElementById('sort-select');
    const viewGridBtn = document.getElementById('view-grid');
    const viewListBtn = document.getElementById('view-list');
    const retryBtn = document.getElementById('retry-btn');
    const clearFiltersBtn = document.getElementById('clear-filters-btn');
    const activeFiltersDisplay = document.getElementById('active-filters-display');
    const backToTopBtn = document.getElementById('back-to-top');
    const toast = document.getElementById('toast');

    // Stat Dashboard Elements
    const statAll = document.getElementById('stat-count-all');
    const statFeature = document.getElementById('stat-count-feature');
    const statAnnouncement = document.getElementById('stat-count-announcement');
    const statIssue = document.getElementById('stat-count-issue');
    const statCards = document.querySelectorAll('.stat-card');

    // Initialize application
    fetchReleaseNotes();

    // Event Listeners
    refreshBtn.addEventListener('click', () => fetchReleaseNotes(true));
    retryBtn.addEventListener('click', () => fetchReleaseNotes(true));
    clearFiltersBtn.addEventListener('click', resetAllFilters);

    // Search Input behavior
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.trim().toLowerCase();
        searchClearBtn.style.display = searchQuery ? 'block' : 'none';
        applyFiltersAndRender();
    });

    searchClearBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.style.display = 'none';
        applyFiltersAndRender();
        searchInput.focus();
    });

    // Category Sidebar filter events
    categoryFilters.addEventListener('click', (e) => {
        const btn = e.target.closest('.filter-btn');
        if (!btn) return;
        
        // Remove active class from categories
        categoryFilters.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        activeCategory = btn.dataset.type;
        syncStatCardSelection(activeCategory);
        applyFiltersAndRender();
    });

    // Time Horizon Sidebar filter events
    timeFilters.addEventListener('click', (e) => {
        const btn = e.target.closest('.filter-btn');
        if (!btn) return;
        
        timeFilters.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        activeTimeHorizon = btn.dataset.time;
        applyFiltersAndRender();
    });

    // Stat Dashboard click events (syncs with categories)
    statCards.forEach(card => {
        card.addEventListener('click', () => {
            const type = card.dataset.statType;
            activeCategory = type;
            
            // Sync dashboard select state
            statCards.forEach(c => c.classList.remove('selected'));
            card.classList.add('selected');

            // Sync sidebar category menu
            categoryFilters.querySelectorAll('.filter-btn').forEach(btn => {
                if (btn.dataset.type === type) {
                    btn.classList.add('active');
                } else {
                    btn.classList.remove('active');
                }
            });

            applyFiltersAndRender();
        });
    });

    // Sort control events
    sortSelect.addEventListener('change', (e) => {
        currentSort = e.target.value;
        applyFiltersAndRender();
    });

    // Grid/List View Toggles
    viewGridBtn.addEventListener('click', () => {
        currentView = 'grid';
        viewGridBtn.classList.add('active');
        viewListBtn.classList.remove('active');
        feedContainer.className = 'feed-grid';
        applyFiltersAndRender();
    });

    viewListBtn.addEventListener('click', () => {
        currentView = 'list';
        viewListBtn.classList.add('active');
        viewGridBtn.classList.remove('active');
        feedContainer.className = 'feed-list';
        applyFiltersAndRender();
    });

    // Scroll to Top visibility
    window.addEventListener('scroll', () => {
        if (window.scrollY > 300) {
            backToTopBtn.classList.add('visible');
        } else {
            backToTopBtn.classList.remove('visible');
        }
    });

    backToTopBtn.addEventListener('click', () => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    });

    // Fetch API
    function fetchReleaseNotes(force = false) {
        showLoader();
        refreshIcon.classList.add('spinning');
        
        const url = `/api/release-notes${force ? '?force=true' : ''}`;
        
        fetch(url)
            .then(res => {
                if (!res.ok) throw new Error(`HTTP error ${res.status}`);
                return res.json();
            })
            .then(data => {
                allNotes = data.notes || [];
                lastUpdatedTime = data.last_updated;
                
                updateSyncTime(lastUpdatedTime);
                calculateStats(allNotes);
                applyFiltersAndRender();
            })
            .catch(err => {
                console.error("Fetch release notes failed: ", err);
                showError(err.message);
            })
            .finally(() => {
                refreshIcon.classList.remove('spinning');
            });
    }

    // Loader/Error displays
    function showLoader() {
        loader.style.display = 'flex';
        feedContainer.style.display = 'none';
        errorState.style.display = 'none';
        emptyState.style.display = 'none';
    }

    function showError(msg) {
        loader.style.display = 'none';
        feedContainer.style.display = 'none';
        errorState.style.display = 'flex';
        emptyState.style.display = 'none';
        errorMessage.textContent = msg || "We encountered an issue downloading the release feed.";
    }

    // Sync last updated text
    function updateSyncTime(timestamp) {
        if (!timestamp) {
            lastSyncTimeEl.textContent = 'Never synced';
            return;
        }
        const date = new Date(timestamp * 1000);
        const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        lastSyncTimeEl.textContent = `Synced at ${timeStr}`;
    }

    // Dashboard stats engine
    function calculateStats(notes) {
        let featureCount = 0;
        let announcementCount = 0;
        let issueCount = 0;

        notes.forEach(note => {
            if (note.type === 'Feature') featureCount++;
            else if (note.type === 'Announcement') announcementCount++;
            else if (note.type === 'Issue') issueCount++;
        });

        statAll.textContent = notes.length;
        statFeature.textContent = featureCount;
        statAnnouncement.textContent = announcementCount;
        statIssue.textContent = issueCount;
    }

    // Reset filters
    function resetAllFilters() {
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.style.display = 'none';

        categoryFilters.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        categoryFilters.querySelector('[data-type="all"]').classList.add('active');
        activeCategory = 'all';

        timeFilters.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        timeFilters.querySelector('[data-time="all"]').classList.add('active');
        activeTimeHorizon = 'all';

        syncStatCardSelection('all');
        applyFiltersAndRender();
    }

    // Sync selected Dashboard Card
    function syncStatCardSelection(type) {
        statCards.forEach(card => {
            if (card.dataset.statType === type) {
                card.classList.add('selected');
            } else {
                card.classList.remove('selected');
            }
        });
    }

    // Main filter logic and renderer
    function applyFiltersAndRender() {
        let filtered = [...allNotes];

        // 1. Category Filter
        if (activeCategory !== 'all') {
            filtered = filtered.filter(note => note.type === activeCategory);
        }

        // 2. Time Horizon Filter
        if (activeTimeHorizon !== 'all') {
            const limitDays = parseInt(activeTimeHorizon, 10);
            const cutoffDate = new Date();
            cutoffDate.setDate(cutoffDate.getDate() - limitDays);
            
            filtered = filtered.filter(note => {
                const noteDate = new Date(note.date);
                return noteDate >= cutoffDate;
            });
        }

        // 3. Search Query Filter
        if (searchQuery) {
            filtered = filtered.filter(note => {
                const text = (note.content + ' ' + note.date + ' ' + note.type).toLowerCase();
                return text.includes(searchQuery);
            });
        }

        // 4. Sorting
        filtered.sort((a, b) => {
            const dateA = new Date(a.date);
            const dateB = new Date(b.date);
            return currentSort === 'desc' ? dateB - dateA : dateA - dateB;
        });

        // Update active filter text
        updateFilterDescription(filtered.length);

        // Render UI
        renderFeed(filtered);
    }

    function updateFilterDescription(count) {
        let text = `Showing <strong>${count}</strong> `;
        
        if (activeCategory === 'all') {
            text += 'release note updates';
        } else {
            text += `<strong>${activeCategory}</strong> updates`;
        }

        if (activeTimeHorizon !== 'all') {
            text += ` from the last ${activeTimeHorizon} days`;
        }

        if (searchQuery) {
            text += ` matching "${searchQuery}"`;
        }

        activeFiltersDisplay.innerHTML = text;
    }

    // Dynamic release card builder
    function renderFeed(notes) {
        loader.style.display = 'none';
        errorState.style.display = 'none';

        if (notes.length === 0) {
            feedContainer.style.display = 'none';
            emptyState.style.display = 'flex';
            return;
        }

        emptyState.style.display = 'none';
        feedContainer.style.display = currentView === 'grid' ? 'grid' : 'flex';
        feedContainer.innerHTML = '';

        notes.forEach(note => {
            const card = document.createElement('div');
            card.className = `release-card ${note.type}`;
            card.id = note.id;

            // Generate category badge CSS class
            const badgeClass = `badge-${note.type.toLowerCase()}`;

            card.innerHTML = `
                <div class="card-header">
                    <div class="card-meta">
                        <span class="card-date">${note.date}</span>
                        <span class="card-badge ${badgeClass}">${note.type}</span>
                    </div>
                    <div class="card-actions">
                        <button class="action-btn copy-btn" title="Copy link to this release note" data-link="${note.link}">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
                            </svg>
                        </button>
                        <a href="${note.link}" target="_blank" class="action-btn link-btn" title="Open official documentation">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                                <polyline points="15 3 21 3 21 9"></polyline>
                                <line x1="10" y1="14" x2="21" y2="3"></line>
                            </svg>
                        </a>
                    </div>
                </div>
                <div class="card-content">
                    ${note.content}
                </div>
            `;

            // Link copy action implementation
            const copyBtn = card.querySelector('.copy-btn');
            copyBtn.addEventListener('click', () => {
                const link = copyBtn.dataset.link;
                navigator.clipboard.writeText(link)
                    .then(() => showToast("Release link copied to clipboard!"))
                    .catch(err => console.error("Clipboard copy failed: ", err));
            });

            feedContainer.appendChild(card);
        });
    }

    // Alert toast
    function showToast(message) {
        toast.textContent = message;
        toast.classList.add('show');
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }
});
