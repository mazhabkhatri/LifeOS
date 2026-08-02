/* ==========================================================================
   LifeOS - Application Core Logic Engine
   Version: 1.0
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {

    // ==========================================================================
    // 1. Storage Manager (LocalStorage Wrapper)
    // ==========================================================================
    const Storage = {
        KEYS: {
            SHOPPING: 'lifeos_shopping',
            FITNESS: 'lifeos_fitness',
            FITNESS_HISTORY: 'lifeos_fitness_history',
            NOTES_SHORT: 'lifeos_notes_short',
            NOTES_LONG: 'lifeos_notes_long',
            SETTINGS: 'lifeos_settings'
        },

        get(key, defaultValue = []) {
            try {
                const data = localStorage.getItem(key);
                return data ? JSON.parse(data) : defaultValue;
            } catch (e) {
                console.error(`Error reading ${key} from localStorage:`, e);
                return defaultValue;
            }
        },

        set(key, value) {
            try {
                localStorage.setItem(key, JSON.stringify(value));
            } catch (e) {
                console.error(`Error saving ${key} to localStorage:`, e);
                Toast.show('Storage limit exceeded or unavailable', 'error');
            }
        },

        remove(key) {
            localStorage.removeItem(key);
        },

        generateId() {
            return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 5);
        },

        getStorageSize() {
            let total = 0;
            for (let x in localStorage) {
                if (localStorage.hasOwnProperty(x)) {
                    total += ((localStorage[x].length + x.length) * 2);
                }
            }
            return (total / 1024).toFixed(2); // KB
        }
    };

    // ==========================================================================
    // 2. Toast Notification Engine
    // ==========================================================================
    const Toast = {
        show(message, type = 'info') {
            const container = document.getElementById('toast-container');
            if (!container) return;

            const toast = document.createElement('div');
            toast.className = `toast ${type === 'error' ? 'toast-error' : ''}`;
            
            const iconName = type === 'error' ? 'alert-circle' : 'check-circle';
            toast.innerHTML = `
                <i data-lucide="${iconName}"></i>
                <span>${message}</span>
            `;

            container.appendChild(toast);
            if (window.lucide) lucide.createIcons();

            setTimeout(() => {
                toast.style.opacity = '0';
                toast.style.transform = 'translateX(50px)';
                toast.style.transition = 'all 0.3s ease';
                setTimeout(() => toast.remove(), 300);
            }, 3000);
        }
    };

    // ==========================================================================
    // 3. Modal Manager
    // ==========================================================================
    const Modal = {
        container: document.getElementById('modal-container'),
        overlay: document.getElementById('modal-overlay'),
        box: document.getElementById('modal-box'),
        body: document.getElementById('modal-body'),
        closeBtn: document.getElementById('modal-close-btn'),
        onCloseCallback: null,

        init() {
            if (this.overlay) this.overlay.addEventListener('click', () => this.close());
            if (this.closeBtn) this.closeBtn.addEventListener('click', () => this.close());
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && !this.container.classList.contains('hidden')) {
                    this.close();
                }
            });
        },

        open(contentHTML, onClose = null) {
            this.body.innerHTML = contentHTML;
            this.container.classList.remove('hidden');
            this.onCloseCallback = onClose;
            if (window.lucide) lucide.createIcons();
        },

        close() {
            this.container.classList.add('hidden');
            this.body.innerHTML = '';
            if (this.onCloseCallback) {
                this.onCloseCallback();
                this.onCloseCallback = null;
            }
        },

        confirm(title, message, onConfirm, confirmText = 'Confirm', confirmClass = 'btn-primary') {
            const html = `
                <div class="modal-header">
                    <h3 style="font-size: 20px; font-weight: 600;">${title}</h3>
                </div>
                <p style="margin-top: 12px; color: var(--text-secondary);">${message}</p>
                <div class="modal-actions" style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 24px;">
                    <button class="btn btn-secondary btn-sm" id="modal-cancel-btn">Cancel</button>
                    <button class="btn ${confirmClass} btn-sm" id="modal-confirm-btn">${confirmText}</button>
                </div>
            `;
            this.open(html);

            document.getElementById('modal-cancel-btn').addEventListener('click', () => this.close());
            document.getElementById('modal-confirm-btn').addEventListener('click', () => {
                onConfirm();
                this.close();
            });
        }
    };
    Modal.init();

    // Helper: Check if date string is older than today
    function isBeforeToday(timestamp) {
        if (!timestamp) return false;
        const itemDate = new Date(timestamp).setHours(0,0,0,0);
        const todayDate = new Date().setHours(0,0,0,0);
        return itemDate < todayDate;
    }

    // Helper: Date string key YYYY-MM-DD
    function getTodayKey() {
        return new Date().toISOString().split('T')[0];
    }

    // ==========================================================================
    // 4. Shopping List Module
    // ==========================================================================
    const ShoppingModule = {
        activeTab: 'quick', // 'quick' | 'long'
        items: [],

        init() {
            this.items = Storage.get(Storage.KEYS.SHOPPING, []);
            this.processAutoArchivingAndRecurring();
            this.bindEvents();
            this.render();
        },

        save() {
            Storage.set(Storage.KEYS.SHOPPING, this.items);
            DashboardModule.update();
        },

        processAutoArchivingAndRecurring() {
            let updated = false;
            const now = Date.now();

            this.items.forEach(item => {
                // Next day auto-archiving of completed items
                if (item.completed && !item.archived && isBeforeToday(item.completedAt)) {
                    item.archived = true;
                    updated = true;
                }

                // Recurring item automatic restoration
                if (item.recurring && item.completed && item.lastCompletedAt) {
                    const daysPassed = (now - item.lastCompletedAt) / (1000 * 60 * 60 * 24);
                    if (daysPassed >= parseInt(item.repeatDays || 1)) {
                        item.completed = false;
                        item.completedAt = null;
                        item.archived = false;
                        updated = true;
                    }
                }
            });

            if (updated) this.save();
        },

        bindEvents() {
            // Tab switching
            document.getElementById('shop-tab-quick').addEventListener('click', () => this.switchTab('quick'));
            document.getElementById('shop-tab-long').addEventListener('click', () => this.switchTab('long'));

            // Search & Sort
            document.getElementById('shop-search').addEventListener('input', () => this.render());
            document.getElementById('shop-sort').addEventListener('change', () => this.render());

            // Add Item Buttons
            document.getElementById('shop-add-btn').addEventListener('click', () => this.openAddModal());
            document.getElementById('shop-empty-add-btn').addEventListener('click', () => this.openAddModal());

            // Archive View Button
            document.getElementById('shop-archive-btn').addEventListener('click', () => this.openArchiveModal());
        },

        switchTab(tab) {
            this.activeTab = tab;
            document.getElementById('shop-tab-quick').classList.toggle('active', tab === 'quick');
            document.getElementById('shop-tab-long').classList.toggle('active', tab === 'long');
            this.render();
        },

        openAddModal(editItem = null) {
            const isEdit = !!editItem;
            const html = `
                <div class="modal-header">
                    <h3>${isEdit ? 'Edit Shopping Item' : 'Add Shopping Item'}</h3>
                </div>
                <form id="shop-form" style="margin-top: 16px;">
                    <div class="form-group">
                        <label>Item Name *</label>
                        <input type="text" id="shop-input-name" value="${isEdit ? editItem.name : ''}" placeholder="e.g. Pasta, Laptop" required autocomplete="off">
                    </div>
                    <div class="form-group">
                        <label>Purchase Type</label>
                        <select id="shop-input-type">
                            <option value="quick" ${(!isEdit && this.activeTab === 'quick') || (isEdit && editItem.type === 'quick') ? 'selected' : ''}>Quick Buy (Days/Weeks)</option>
                            <option value="long" ${(!isEdit && this.activeTab === 'long') || (isEdit && editItem.type === 'long') ? 'selected' : ''}>Long Buy (Months/Years)</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Category (Optional)</label>
                        <input type="text" id="shop-input-category" value="${isEdit && editItem.category ? editItem.category : ''}" placeholder="e.g. Grocery, Tech">
                    </div>
                    <div class="form-group">
                        <label>Notes (Optional)</label>
                        <input type="text" id="shop-input-notes" value="${isEdit && editItem.notes ? editItem.notes : ''}" placeholder="e.g. Brand details, specs">
                    </div>
                    <div class="form-group">
                        <label class="custom-checkbox" style="margin-top: 6px;">
                            <input type="checkbox" id="shop-input-recurring-toggle" ${isEdit && editItem.recurring ? 'checked' : ''}>
                            <span class="checkmark"></span>
                            <span style="margin-left: 10px; font-size: 14px;">Recurring Purchase</span>
                        </label>
                    </div>
                    <div id="shop-recurring-fields" class="form-group ${isEdit && editItem.recurring ? '' : 'hidden'}" style="padding-left: 32px;">
                        <label>Repeat Every (Days)</label>
                        <input type="number" id="shop-input-repeat-days" value="${isEdit && editItem.repeatDays ? editItem.repeatDays : '7'}" min="1">
                    </div>
                    <div style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 24px;">
                        <button type="button" class="btn btn-secondary btn-sm" id="shop-form-cancel">Cancel</button>
                        <button type="submit" class="btn btn-primary btn-sm">${isEdit ? 'Save Changes' : 'Add Item'}</button>
                    </div>
                </form>
            `;

            Modal.open(html);

            const toggle = document.getElementById('shop-input-recurring-toggle');
            const recFields = document.getElementById('shop-recurring-fields');
            toggle.addEventListener('change', () => recFields.classList.toggle('hidden', !toggle.checked));

            document.getElementById('shop-form-cancel').addEventListener('click', () => Modal.close());

            document.getElementById('shop-form').addEventListener('submit', (e) => {
                e.preventDefault();
                const name = document.getElementById('shop-input-name').value.trim();
                const type = document.getElementById('shop-input-type').value;
                const category = document.getElementById('shop-input-category').value.trim();
                const notes = document.getElementById('shop-input-notes').value.trim();
                const recurring = toggle.checked;
                const repeatDays = parseInt(document.getElementById('shop-input-repeat-days').value) || 1;

                if (!name) return;

                // Check duplicates if adding
                if (!isEdit) {
                    const exists = this.items.some(i => i.name.toLowerCase() === name.toLowerCase() && !i.archived);
                    if (exists) {
                        Modal.confirm(
                            'Duplicate Item',
                            `"${name}" already exists in your list. Add anyway?`,
                            () => {
                                this.saveItem({ name, type, category, notes, recurring, repeatDays }, null);
                            },
                            'Add Anyway'
                        );
                        return;
                    }
                }

                this.saveItem({ name, type, category, notes, recurring, repeatDays }, editItem);
            });
        },

        saveItem(data, editItem) {
            if (editItem) {
                Object.assign(editItem, data);
                Toast.show('Item updated');
            } else {
                const newItem = {
                    id: Storage.generateId(),
                    ...data,
                    completed: false,
                    createdAt: Date.now(),
                    completedAt: null,
                    lastCompletedAt: null,
                    archived: false
                };
                this.items.unshift(newItem);
                Toast.show('Shopping item added');
            }
            this.save();
            this.render();
            Modal.close();
        },

        toggleComplete(id) {
            const item = this.items.find(i => i.id === id);
            if (!item) return;

            item.completed = !item.completed;
            item.completedAt = item.completed ? Date.now() : null;
            if (item.completed) item.lastCompletedAt = Date.now();

            this.save();
            this.render();
            Toast.show(item.completed ? 'Item marked as completed' : 'Item restored to active');
        },

        deleteItem(id) {
            Modal.confirm(
                'Delete Item',
                'Are you sure you want to delete this shopping item permanently?',
                () => {
                    this.items = this.items.filter(i => i.id !== id);
                    this.save();
                    this.render();
                    Toast.show('Item deleted');
                },
                'Delete',
                'btn-danger'
            );
        },

        restoreFromArchive(id) {
            const item = this.items.find(i => i.id === id);
            if (item) {
                item.archived = false;
                item.completed = false;
                item.completedAt = null;
                this.save();
                this.render();
                Toast.show('Item restored from archive');
                Modal.close();
            }
        },

        openArchiveModal() {
            const archived = this.items.filter(i => i.type === this.activeTab && i.archived);
            let listHtml = archived.length === 0 ? `
                <div class="empty-state">
                    <p>No archived items for ${this.activeTab === 'quick' ? 'Quick Buy' : 'Long Buy'}.</p>
                </div>
            ` : archived.map(item => `
                <div class="glass-card" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; padding: 12px 16px;">
                    <div>
                        <div style="font-weight: 500;">${item.name}</div>
                        <div style="font-size: 12px; color: var(--text-muted);">Completed: ${new Date(item.completedAt || item.createdAt).toLocaleDateString()}</div>
                    </div>
                    <button class="btn btn-secondary btn-sm shop-restore-btn" data-id="${item.id}">Restore</button>
                </div>
            `).join('');

            const html = `
                <div class="modal-header">
                    <h3>${this.activeTab === 'quick' ? 'Quick Buy' : 'Long Buy'} Archive</h3>
                </div>
                <div style="margin-top: 16px; max-height: 60vh; overflow-y: auto;">
                    ${listHtml}
                </div>
            `;

            Modal.open(html);

            document.querySelectorAll('.shop-restore-btn').forEach(btn => {
                btn.addEventListener('click', (e) => this.restoreFromArchive(e.currentTarget.dataset.id));
            });
        },

        render() {
            const searchTerm = document.getElementById('shop-search').value.toLowerCase().trim();
            const sortBy = document.getElementById('shop-sort').value;

            // Filter items by current active tab & archive status
            let list = this.items.filter(i => i.type === this.activeTab && !i.archived);

            // Apply search
            if (searchTerm) {
                list = list.filter(i => 
                    i.name.toLowerCase().includes(searchTerm) ||
                    (i.category && i.category.toLowerCase().includes(searchTerm)) ||
                    (i.notes && i.notes.toLowerCase().includes(searchTerm))
                );
            }

            // Apply sort to active items
            list.sort((a, b) => {
                if (sortBy === 'newest') return b.createdAt - a.createdAt;
                if (sortBy === 'oldest') return a.createdAt - b.createdAt;
                if (sortBy === 'az') return a.name.localeCompare(b.name);
                if (sortBy === 'za') return b.name.localeCompare(a.name);
                return 0;
            });

            const activeItems = list.filter(i => !i.completed);
            const completedTodayItems = list.filter(i => i.completed && !isBeforeToday(i.completedAt));

            // Render Active
            const activeContainer = document.getElementById('shopping-active-list');
            const emptyState = document.getElementById('shopping-active-empty');

            if (activeItems.length === 0) {
                activeContainer.innerHTML = '';
                emptyState.classList.remove('hidden');
            } else {
                emptyState.classList.add('hidden');
                activeContainer.innerHTML = activeItems.map(item => this.renderItemCard(item)).join('');
            }

            // Render Completed Today
            const completedContainer = document.getElementById('shopping-completed-list');
            completedContainer.innerHTML = completedTodayItems.map(item => this.renderItemCard(item)).join('');

            // Attach Card Action Listeners
            document.querySelectorAll('#view-shopping .shop-check').forEach(input => {
                input.addEventListener('change', (e) => this.toggleComplete(e.target.dataset.id));
            });
            document.querySelectorAll('#view-shopping .shop-edit').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const item = this.items.find(i => i.id === e.currentTarget.dataset.id);
                    if (item) this.openAddModal(item);
                });
            });
            document.querySelectorAll('#view-shopping .shop-delete').forEach(btn => {
                btn.addEventListener('click', (e) => this.deleteItem(e.currentTarget.dataset.id));
            });

            this.updateStats();
            if (window.lucide) lucide.createIcons();
        },

        renderItemCard(item) {
            return `
                <div class="glass-card shopping-item-card ${item.completed ? 'faded' : ''}">
                    <div class="shopping-item-left">
                        <label class="custom-checkbox">
                            <input type="checkbox" class="shop-check" data-id="${item.id}" ${item.completed ? 'checked' : ''}>
                            <span class="checkmark"></span>
                        </label>
                        <div class="shopping-item-info">
                            <span class="shopping-item-title">${item.name}</span>
                            <div class="shopping-item-meta">
                                ${item.category ? `<span class="badge badge-primary">${item.category}</span>` : ''}
                                ${item.recurring ? `<span class="badge badge-warning">Every ${item.repeatDays}d</span>` : ''}
                                ${item.notes ? `<span>${item.notes}</span>` : ''}
                            </div>
                        </div>
                    </div>
                    <div class="shopping-item-actions">
                        <button class="icon-btn shop-edit" data-id="${item.id}" aria-label="Edit"><i data-lucide="edit-2"></i></button>
                        <button class="icon-btn shop-delete" data-id="${item.id}" aria-label="Delete"><i data-lucide="trash-2"></i></button>
                    </div>
                </div>
            `;
        },

        updateStats() {
            const quickCount = this.items.filter(i => i.type === 'quick' && !i.completed && !i.archived).length;
            const longCount = this.items.filter(i => i.type === 'long' && !i.completed && !i.archived).length;
            const todayCount = this.items.filter(i => i.completed && !isBeforeToday(i.completedAt)).length;
            
            const now = new Date();
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
            const monthCount = this.items.filter(i => i.completed && i.completedAt >= startOfMonth).length;
            const recurringCount = this.items.filter(i => i.recurring && !i.archived).length;

            document.getElementById('shop-stat-quick').textContent = quickCount;
            document.getElementById('shop-stat-long').textContent = longCount;
            document.getElementById('shop-stat-today').textContent = todayCount;
            document.getElementById('shop-stat-month').textContent = monthCount;
            document.getElementById('shop-stat-recurring').textContent = recurringCount;
        }
    };

    // ==========================================================================
    // 5. Fitness Module
    // ==========================================================================
    const FitnessModule = {
        exercises: [],
        history: [],
        activeCategory: 'all',
        charts: {},

        init() {
            this.exercises = Storage.get(Storage.KEYS.FITNESS, []);
            this.history = Storage.get(Storage.KEYS.FITNESS_HISTORY, []);
            this.bindEvents();
            this.render();
        },

        saveExercises() {
            Storage.set(Storage.KEYS.FITNESS, this.exercises);
            DashboardModule.update();
        },

        saveHistory() {
            Storage.set(Storage.KEYS.FITNESS_HISTORY, this.history);
            DashboardModule.update();
        },

        bindEvents() {
            // Category Filters
            document.querySelectorAll('.filter-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                    e.target.classList.add('active');
                    this.activeCategory = e.target.dataset.cat;
                    this.render();
                });
            });

            // Search
            document.getElementById('fitness-search').addEventListener('input', () => this.render());

            // Add Buttons
            document.getElementById('fitness-add-btn').addEventListener('click', () => this.openAddExerciseModal());
            document.getElementById('fitness-empty-add-btn').addEventListener('click', () => this.openAddExerciseModal());

            // Sub-view Toggles
            document.getElementById('fitness-history-btn').addEventListener('click', () => this.showSubView('history'));
            document.getElementById('fitness-analytics-btn').addEventListener('click', () => this.showSubView('analytics'));
            document.getElementById('fitness-history-back').addEventListener('click', () => this.showSubView('main'));
            document.getElementById('fitness-analytics-back').addEventListener('click', () => this.showSubView('main'));
        },

        showSubView(sub) {
            const mainView = document.getElementById('fitness-main-view');
            const historyView = document.getElementById('fitness-history-view');
            const analyticsView = document.getElementById('fitness-analytics-view');

            mainView.classList.add('hidden');
            historyView.classList.add('hidden');
            analyticsView.classList.add('hidden');

            if (sub === 'history') {
                historyView.classList.remove('hidden');
                this.renderHistoryScreen();
            } else if (sub === 'analytics') {
                analyticsView.classList.remove('hidden');
                this.renderAnalyticsScreen();
            } else {
                mainView.classList.remove('hidden');
                this.render();
            }
        },

        openAddExerciseModal(editEx = null) {
            const isEdit = !!editEx;
            const html = `
                <div class="modal-header">
                    <h3>${isEdit ? 'Edit Exercise' : 'Add New Exercise'}</h3>
                </div>
                <form id="fitness-form" style="margin-top: 16px;">
                    <div class="form-group">
                        <label>Exercise Name *</label>
                        <input type="text" id="fit-input-name" value="${isEdit ? editEx.name : ''}" placeholder="e.g. Push Up, Bench Press" required autocomplete="off">
                    </div>
                    <div class="form-group">
                        <label>Category</label>
                        <select id="fit-input-cat">
                            <option value="Push" ${isEdit && editEx.category === 'Push' ? 'selected' : ''}>Push</option>
                            <option value="Pull" ${isEdit && editEx.category === 'Pull' ? 'selected' : ''}>Pull</option>
                            <option value="Leg" ${isEdit && editEx.category === 'Leg' ? 'selected' : ''}>Leg</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Default Sets</label>
                        <input type="number" id="fit-input-sets" value="${isEdit ? editEx.sets : '3'}" min="1" required>
                    </div>
                    <div class="form-group">
                        <label>Initial Repetitions</label>
                        <input type="number" id="fit-input-reps" value="${isEdit ? editEx.lastReps || 10 : '10'}" min="1" required>
                    </div>
                    <div class="form-group">
                        <label>Notes (Optional)</label>
                        <input type="text" id="fit-input-notes" value="${isEdit && editEx.notes ? editEx.notes : ''}" placeholder="e.g. Form tips, Equipment">
                    </div>
                    <div style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 24px;">
                        <button type="button" class="btn btn-secondary btn-sm" id="fit-form-cancel">Cancel</button>
                        <button type="submit" class="btn btn-primary btn-sm">${isEdit ? 'Save Changes' : 'Add Exercise'}</button>
                    </div>
                </form>
            `;

            Modal.open(html);

            document.getElementById('fit-form-cancel').addEventListener('click', () => Modal.close());
            document.getElementById('fitness-form').addEventListener('submit', (e) => {
                e.preventDefault();
                const name = document.getElementById('fit-input-name').value.trim();
                const category = document.getElementById('fit-input-cat').value;
                const sets = parseInt(document.getElementById('fit-input-sets').value) || 3;
                const reps = parseInt(document.getElementById('fit-input-reps').value) || 10;
                const notes = document.getElementById('fit-input-notes').value.trim();

                if (!name) return;

                if (!isEdit) {
                    const exists = this.exercises.some(ex => ex.name.toLowerCase() === name.toLowerCase());
                    if (exists) {
                        Modal.confirm(
                            'Duplicate Exercise',
                            `"${name}" already exists. Add anyway?`,
                            () => this.saveExerciseData({ name, category, sets, lastReps: reps, notes }, null),
                            'Add Anyway'
                        );
                        return;
                    }
                }

                this.saveExerciseData({ name, category, sets, lastReps: reps, notes }, editEx);
            });
        },

        saveExerciseData(data, editEx) {
            if (editEx) {
                Object.assign(editEx, data);
                Toast.show('Exercise updated');
            } else {
                const newEx = {
                    id: Storage.generateId(),
                    ...data,
                    createdAt: Date.now(),
                    updatedAt: Date.now()
                };
                this.exercises.unshift(newEx);
                Toast.show('Exercise added');
            }
            this.saveExercises();
            this.render();
            Modal.close();
        },

        recordWorkout(exerciseId, repsInput) {
            const reps = parseInt(repsInput.value);
            if (isNaN(reps) || reps < 0) {
                Toast.show('Please enter a valid repetition count', 'error');
                return;
            }

            const ex = this.exercises.find(e => e.id === exerciseId);
            if (!ex) return;

            // Count previous sessions for workout number
            const previousSessions = this.history.filter(h => h.exerciseId === exerciseId);
            const workoutNum = previousSessions.length + 1;

            const record = {
                id: Storage.generateId(),
                exerciseId: ex.id,
                exerciseName: ex.name,
                category: ex.category,
                sets: ex.sets,
                reps: reps,
                workoutNum: workoutNum,
                timestamp: Date.now()
            };

            this.history.unshift(record);
            ex.lastReps = reps;
            ex.updatedAt = Date.now();

            this.saveHistory();
            this.saveExercises();
            this.render();
            Toast.show(`Saved ${reps} reps for ${ex.name}!`);
        },

        deleteExercise(id) {
            const html = `
                <div class="modal-header">
                    <h3>Delete Exercise</h3>
                </div>
                <p style="margin-top: 12px; color: var(--text-secondary);">Choose deletion mode:</p>
                <div style="display: flex; flex-direction: column; gap: 10px; margin-top: 16px;">
                    <button class="btn btn-secondary" id="fit-del-only">Delete Exercise Only (Keep History)</button>
                    <button class="btn btn-danger" id="fit-del-all">Delete Exercise + Entire History</button>
                </div>
            `;
            Modal.open(html);

            document.getElementById('fit-del-only').addEventListener('click', () => {
                this.exercises = this.exercises.filter(e => e.id !== id);
                this.saveExercises();
                this.render();
                Toast.show('Exercise deleted');
                Modal.close();
            });

            document.getElementById('fit-del-all').addEventListener('click', () => {
                this.exercises = this.exercises.filter(e => e.id !== id);
                this.history = this.history.filter(h => h.exerciseId !== id);
                this.saveExercises();
                this.saveHistory();
                this.render();
                Toast.show('Exercise and workout history deleted');
                Modal.close();
            });
        },

        render() {
            const search = document.getElementById('fitness-search').value.toLowerCase().trim();

            let list = this.exercises;
            if (this.activeCategory !== 'all') {
                list = list.filter(e => e.category === this.activeCategory);
            }
            if (search) {
                list = list.filter(e => 
                    e.name.toLowerCase().includes(search) || 
                    (e.notes && e.notes.toLowerCase().includes(search))
                );
            }

            const grid = document.getElementById('fitness-exercise-list');
            const empty = document.getElementById('fitness-empty-state');

            if (list.length === 0) {
                grid.innerHTML = '';
                empty.classList.remove('hidden');
            } else {
                empty.classList.add('hidden');
                grid.innerHTML = list.map(ex => `
                    <div class="glass-card exercise-card">
                        <div class="exercise-card-header">
                            <div>
                                <h4 class="exercise-title">${ex.name}</h4>
                                <span class="badge badge-primary margin-top-xs">${ex.category}</span>
                            </div>
                            <div>
                                <button class="icon-btn fit-edit" data-id="${ex.id}"><i data-lucide="edit-2"></i></button>
                                <button class="icon-btn fit-delete" data-id="${ex.id}"><i data-lucide="trash-2"></i></button>
                            </div>
                        </div>
                        <div>
                            <span style="font-size: 14px; color: var(--text-secondary);">${ex.sets} Sets</span>
                            ${ex.notes ? `<p style="font-size: 12px; color: var(--text-muted); margin-top: 4px;">${ex.notes}</p>` : ''}
                        </div>
                        <div class="exercise-input-row">
                            <input type="number" class="fit-rep-input" data-id="${ex.id}" placeholder="${ex.lastReps || 0}" min="0">
                            <button class="btn btn-primary btn-sm fit-save-workout" data-id="${ex.id}">Save</button>
                        </div>
                        <div class="prev-reps">
                            Previous Performance: <strong>${ex.lastReps || 0} Reps</strong>
                        </div>
                    </div>
                `).join('');
            }

            // Bind card buttons
            document.querySelectorAll('.fit-save-workout').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const id = e.currentTarget.dataset.id;
                    const input = document.querySelector(`.fit-rep-input[data-id="${id}"]`);
                    this.recordWorkout(id, input);
                });
            });

            document.querySelectorAll('.fit-rep-input').forEach(input => {
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        this.recordWorkout(e.currentTarget.dataset.id, e.currentTarget);
                    }
                });
            });

            document.querySelectorAll('.fit-edit').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const ex = this.exercises.find(i => i.id === e.currentTarget.dataset.id);
                    if (ex) this.openAddExerciseModal(ex);
                });
            });

            document.querySelectorAll('.fit-delete').forEach(btn => {
                btn.addEventListener('click', (e) => this.deleteExercise(e.currentTarget.dataset.id));
            });

            if (window.lucide) lucide.createIcons();
        },

        renderHistoryScreen() {
            const selector = document.getElementById('history-exercise-selector');
            const timeline = document.getElementById('history-timeline');
            const title = document.getElementById('history-selected-title');

            if (this.exercises.length === 0) {
                selector.innerHTML = '<li class="selectable-item">No exercises</li>';
                timeline.innerHTML = '<p class="muted">No history recorded yet.</p>';
                return;
            }

            selector.innerHTML = this.exercises.map((ex, idx) => `
                <li class="selectable-item ${idx === 0 ? 'active' : ''}" data-id="${ex.id}">${ex.name}</li>
            `).join('');

            const selectExerciseHistory = (exId) => {
                const ex = this.exercises.find(e => e.id === exId);
                title.textContent = ex ? `${ex.name} Workout History` : 'Workout History';

                // Filter records for exercise (newest first)
                const records = this.history.filter(h => h.exerciseId === exId).sort((a,b) => b.timestamp - a.timestamp);

                if (records.length === 0) {
                    timeline.innerHTML = '<p class="muted">No workouts recorded for this exercise yet.</p>';
                    return;
                }

                timeline.innerHTML = records.map(r => `
                    <div class="timeline-card">
                        <div class="timeline-workout-num">Workout ${r.workoutNum}</div>
                        <div class="timeline-reps">${r.reps}</div>
                        <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">${r.sets} Sets</div>
                    </div>
                `).join('');
            };

            // Bind click
            selector.querySelectorAll('.selectable-item').forEach(item => {
                item.addEventListener('click', (e) => {
                    selector.querySelectorAll('.selectable-item').forEach(i => i.classList.remove('active'));
                    e.currentTarget.classList.add('active');
                    selectExerciseHistory(e.currentTarget.dataset.id);
                });
            });

            // Select first
            selectExerciseHistory(this.exercises[0].id);
        },

        renderAnalyticsScreen() {
            const totalEx = this.exercises.length;
            const totalSessions = this.history.length;
            let totalVol = 0;
            let pushVol = 0, pullVol = 0, legVol = 0;

            const exerciseStats = {};

            this.history.forEach(h => {
                const vol = h.sets * h.reps;
                totalVol += vol;
                if (h.category === 'Push') pushVol += vol;
                if (h.category === 'Pull') pullVol += vol;
                if (h.category === 'Leg') legVol += vol;

                if (!exerciseStats[h.exerciseId]) {
                    exerciseStats[h.exerciseId] = {
                        name: h.exerciseName,
                        records: []
                    };
                }
                exerciseStats[h.exerciseId].records.push(h);
            });

            // Calculate Improvement % & Strongest
            let strongestName = '-';
            let strongestReps = 0;
            let mostImprovedName = '-';
            let maxImprovementPct = -Infinity;

            Object.keys(exerciseStats).forEach(id => {
                const stats = exerciseStats[id];
                const sorted = stats.records.sort((a,b) => a.timestamp - b.timestamp);
                const firstReps = sorted[0].reps;
                const latestReps = sorted[sorted.length - 1].reps;

                if (latestReps > strongestReps) {
                    strongestReps = latestReps;
                    strongestName = `${stats.name} (${latestReps} Reps)`;
                }

                if (sorted.length > 1 && firstReps > 0) {
                    const pct = ((latestReps - firstReps) / firstReps) * 100;
                    if (pct > maxImprovementPct) {
                        maxImprovementPct = pct;
                        mostImprovedName = `${stats.name} (+${pct.toFixed(0)}%)`;
                    }
                }
            });

            document.getElementById('ana-total-ex').textContent = totalEx;
            document.getElementById('ana-total-sessions').textContent = totalSessions;
            document.getElementById('ana-total-vol').textContent = totalVol;
            document.getElementById('ana-cat-vol').textContent = `${pushVol} / ${pullVol} / ${legVol}`;
            document.getElementById('ana-strongest').textContent = strongestName;
            document.getElementById('ana-improved').textContent = mostImprovedName !== '-' ? mostImprovedName : 'N/A';

            // Populate Breakdown Dropdown
            const select = document.getElementById('ana-exercise-select');
            select.innerHTML = this.exercises.map(e => `<option value="${e.id}">${e.name}</option>`).join('');

            const updateBreakdown = (exId) => {
                const detailsContainer = document.getElementById('ana-exercise-details');
                const ex = this.exercises.find(e => e.id === exId);
                const records = this.history.filter(h => h.exerciseId === exId).sort((a,b) => a.timestamp - b.timestamp);

                if (!ex || records.length === 0) {
                    detailsContainer.innerHTML = '<p class="muted">No recorded workout history for this exercise.</p>';
                    return;
                }

                const repsArr = records.map(r => r.reps);
                const highest = Math.max(...repsArr);
                const lowest = Math.min(...repsArr);
                const avg = (repsArr.reduce((a,b) => a+b, 0) / repsArr.length).toFixed(1);
                const first = repsArr[0];
                const current = repsArr[repsArr.length - 1];
                const improvement = first > 0 ? (((current - first) / first) * 100).toFixed(1) : 0;

                detailsContainer.innerHTML = `
                    <div class="stat-mini"><span class="stat-value">${current}</span><span class="stat-label">Current Reps</span></div>
                    <div class="stat-mini"><span class="stat-value">${highest}</span><span class="stat-label">Highest Reps</span></div>
                    <div class="stat-mini"><span class="stat-value">${lowest}</span><span class="stat-label">Lowest Reps</span></div>
                    <div class="stat-mini"><span class="stat-value">${avg}</span><span class="stat-label">Average Reps</span></div>
                    <div class="stat-mini"><span class="stat-value">${records.length}</span><span class="stat-label">Total Sessions</span></div>
                    <div class="stat-mini"><span class="stat-value">${improvement}%</span><span class="stat-label">Improvement</span></div>
                `;
            };

            select.addEventListener('change', (e) => updateBreakdown(e.target.value));
            if (this.exercises.length > 0) updateBreakdown(this.exercises[0].id);

            // Render Chart.js
            this.renderCharts(pushVol, pullVol, legVol);
        },

        renderCharts(pushVol, pullVol, legVol) {
            if (typeof Chart === 'undefined') return;

            // Destroy existing charts if present
            if (this.charts.progression) this.charts.progression.destroy();
            if (this.charts.categories) this.charts.categories.destroy();

            // 1. Line Chart (Recent Workouts)
            const ctxLine = document.getElementById('chart-progression').getContext('2d');
            const recentHistory = [...this.history].reverse().slice(-15);
            
            this.charts.progression = new Chart(ctxLine, {
                type: 'line',
                data: {
                    labels: recentHistory.map((h, i) => `Session ${i+1}`),
                    datasets: [{
                        label: 'Repetitions',
                        data: recentHistory.map(h => h.reps),
                        borderColor: '#10B981',
                        backgroundColor: 'rgba(16, 185, 129, 0.1)',
                        fill: true,
                        tension: 0.3
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                        x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#888' } },
                        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#888' } }
                    }
                }
            });

            // 2. Donut Chart (Category Volume)
            const ctxDonut = document.getElementById('chart-categories').getContext('2d');
            this.charts.categories = new Chart(ctxDonut, {
                type: 'doughnut',
                data: {
                    labels: ['Push Volume', 'Pull Volume', 'Leg Volume'],
                    datasets: [{
                        data: [pushVol, pullVol, legVol],
                        backgroundColor: ['#14532D', '#15803D', '#10B981'],
                        borderWidth: 0
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { labels: { color: '#ffffff' } }
                    }
                }
            });
        }
    };

    // ==========================================================================
    // 6. Notes Module
    // ==========================================================================
    const NotesModule = {
        activeList: 'short', // 'short' | 'long'
        itemsShort: [],
        itemsLong: [],

        init() {
            this.itemsShort = Storage.get(Storage.KEYS.NOTES_SHORT, []);
            this.itemsLong = Storage.get(Storage.KEYS.NOTES_LONG, []);
            this.processAutoArchiving();
            this.bindEvents();
            this.render();
        },

        getItems() {
            return this.activeList === 'short' ? this.itemsShort : this.itemsLong;
        },

        save() {
            if (this.activeList === 'short') {
                Storage.set(Storage.KEYS.NOTES_SHORT, this.itemsShort);
            } else {
                Storage.set(Storage.KEYS.NOTES_LONG, this.itemsLong);
            }
            DashboardModule.update();
        },

        processAutoArchiving() {
            let updated = false;
            const check = (list) => {
                list.forEach(i => {
                    if (i.completed && !i.archived && isBeforeToday(i.completedAt)) {
                        i.archived = true;
                        updated = true;
                    }
                });
            };
            check(this.itemsShort);
            check(this.itemsLong);
            if (updated) {
                Storage.set(Storage.KEYS.NOTES_SHORT, this.itemsShort);
                Storage.set(Storage.KEYS.NOTES_LONG, this.itemsLong);
            }
        },

        bindEvents() {
            // Tab switching
            document.getElementById('notes-tab-short').addEventListener('click', () => this.switchList('short'));
            document.getElementById('notes-tab-long').addEventListener('click', () => this.switchList('long'));

            // Fast Entry Input Field
            const quickInput = document.getElementById('notes-quick-input');
            quickInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    const text = quickInput.value.trim();
                    if (text) {
                        this.addTask(text);
                        quickInput.value = '';
                    }
                }
            });

            // Search
            document.getElementById('notes-search').addEventListener('input', () => this.render());

            // Stats & Archive
            document.getElementById('notes-stats-btn').addEventListener('click', () => this.openStatsModal());
            document.getElementById('notes-archive-btn').addEventListener('click', () => this.openArchiveModal());
        },

        switchList(type) {
            this.activeList = type;
            document.getElementById('notes-tab-short').classList.toggle('active', type === 'short');
            document.getElementById('notes-tab-long').classList.toggle('active', type === 'long');
            this.render();
        },

        addTask(text) {
            const newTask = {
                id: Storage.generateId(),
                text: text,
                completed: false,
                createdAt: Date.now(),
                completedAt: null,
                archived: false
            };
            const list = this.getItems();
            list.unshift(newTask);
            this.save();
            this.render();
            Toast.show('Task captured');
        },

        toggleComplete(id) {
            const list = this.getItems();
            const item = list.find(i => i.id === id);
            if (!item) return;

            item.completed = !item.completed;
            item.completedAt = item.completed ? Date.now() : null;
            this.save();
            this.render();
            Toast.show(item.completed ? 'Task completed' : 'Task reactivated');
        },

        editTask(id) {
            const list = this.getItems();
            const item = list.find(i => i.id === id);
            if (!item) return;

            const html = `
                <div class="modal-header">
                    <h3>Edit Task</h3>
                </div>
                <div class="form-group" style="margin-top: 16px;">
                    <input type="text" id="note-edit-text" value="${item.text}">
                </div>
                <div style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 20px;">
                    <button class="btn btn-secondary btn-sm" id="note-edit-cancel">Cancel</button>
                    <button class="btn btn-primary btn-sm" id="note-edit-save">Save</button>
                </div>
            `;
            Modal.open(html);

            document.getElementById('note-edit-cancel').addEventListener('click', () => Modal.close());
            document.getElementById('note-edit-save').addEventListener('click', () => {
                const text = document.getElementById('note-edit-text').value.trim();
                if (text) {
                    item.text = text;
                    this.save();
                    this.render();
                    Toast.show('Task updated');
                }
                Modal.close();
            });
        },

        deleteTask(id) {
            Modal.confirm(
                'Delete Task',
                'Are you sure you want to delete this note?',
                () => {
                    if (this.activeList === 'short') {
                        this.itemsShort = this.itemsShort.filter(i => i.id !== id);
                    } else {
                        this.itemsLong = this.itemsLong.filter(i => i.id !== id);
                    }
                    this.save();
                    this.render();
                    Toast.show('Task deleted');
                },
                'Delete',
                'btn-danger'
            );
        },

        openStatsModal() {
            const shortList = this.itemsShort;
            const longList = this.itemsLong;

            const totalShort = shortList.length;
            const totalLong = longList.length;
            const pendingShort = shortList.filter(i => !i.completed && !i.archived).length;
            const pendingLong = longList.filter(i => !i.completed && !i.archived).length;
            const completedToday = [...shortList, ...longList].filter(i => i.completed && !isBeforeToday(i.completedAt)).length;

            const html = `
                <div class="modal-header">
                    <h3>Notes Statistics</h3>
                </div>
                <div class="stat-mini-grid" style="margin-top: 16px;">
                    <div class="stat-mini"><span class="stat-value">${pendingShort}</span><span class="stat-label">Pending Short-Term</span></div>
                    <div class="stat-mini"><span class="stat-value">${pendingLong}</span><span class="stat-label">Pending Long-Term</span></div>
                    <div class="stat-mini"><span class="stat-value">${completedToday}</span><span class="stat-label">Completed Today</span></div>
                    <div class="stat-mini"><span class="stat-value">${totalShort + totalLong}</span><span class="stat-label">Total Notes Ever</span></div>
                </div>
            `;
            Modal.open(html);
        },

        openArchiveModal() {
            const list = this.getItems().filter(i => i.archived);
            const listHtml = list.length === 0 ? `
                <div class="empty-state"><p>No archived notes in ${this.activeList === 'short' ? 'Short-Term' : 'Long-Term'}.</p></div>
            ` : list.map(item => `
                <div class="glass-card" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; padding: 12px 16px;">
                    <div>
                        <div style="font-weight: 500; text-decoration: line-through;">${item.text}</div>
                        <div style="font-size: 12px; color: var(--text-muted);">Completed: ${new Date(item.completedAt).toLocaleDateString()}</div>
                    </div>
                    <button class="btn btn-secondary btn-sm note-restore-btn" data-id="${item.id}">Restore</button>
                </div>
            `).join('');

            const html = `
                <div class="modal-header">
                    <h3>${this.activeList === 'short' ? 'Short-Term' : 'Long-Term'} Archive</h3>
                </div>
                <div style="margin-top: 16px; max-height: 60vh; overflow-y: auto;">
                    ${listHtml}
                </div>
            `;
            Modal.open(html);

            document.querySelectorAll('.note-restore-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const item = this.getItems().find(i => i.id === e.currentTarget.dataset.id);
                    if (item) {
                        item.archived = false;
                        item.completed = false;
                        item.completedAt = null;
                        this.save();
                        this.render();
                        Toast.show('Task restored');
                        Modal.close();
                    }
                });
            });
        },

        render() {
            const search = document.getElementById('notes-search').value.toLowerCase().trim();
            let items = this.getItems().filter(i => !i.archived);

            if (search) {
                items = items.filter(i => i.text.toLowerCase().includes(search));
            }

            const activeItems = items.filter(i => !i.completed);
            const completedToday = items.filter(i => i.completed && !isBeforeToday(i.completedAt));

            const activeContainer = document.getElementById('notes-active-list');
            const completedContainer = document.getElementById('notes-completed-list');
            const emptyState = document.getElementById('notes-empty-state');

            if (activeItems.length === 0) {
                activeContainer.innerHTML = '';
                emptyState.classList.remove('hidden');
            } else {
                emptyState.classList.add('hidden');
                activeContainer.innerHTML = activeItems.map(item => this.renderTaskCard(item)).join('');
            }

            completedContainer.innerHTML = completedToday.map(item => this.renderTaskCard(item)).join('');

            // Event Listeners
            document.querySelectorAll('#view-notes .note-check').forEach(chk => {
                chk.addEventListener('change', (e) => this.toggleComplete(e.target.dataset.id));
            });

            document.querySelectorAll('#view-notes .note-edit').forEach(btn => {
                btn.addEventListener('click', (e) => this.editTask(e.currentTarget.dataset.id));
            });

            document.querySelectorAll('#view-notes .note-delete').forEach(btn => {
                btn.addEventListener('click', (e) => this.deleteTask(e.currentTarget.dataset.id));
            });

            if (window.lucide) lucide.createIcons();
        },

        renderTaskCard(item) {
            return `
                <div class="glass-card task-item ${item.completed ? 'faded' : ''}">
                    <div class="task-left">
                        <label class="custom-checkbox">
                            <input type="checkbox" class="note-check" data-id="${item.id}" ${item.completed ? 'checked' : ''}>
                            <span class="checkmark"></span>
                        </label>
                        <span class="task-text">${item.text}</span>
                    </div>
                    <div style="display: flex; gap: 4px;">
                        <button class="icon-btn note-edit" data-id="${item.id}"><i data-lucide="edit-2"></i></button>
                        <button class="icon-btn note-delete" data-id="${item.id}"><i data-lucide="trash-2"></i></button>
                    </div>
                </div>
            `;
        }
    };

    // ==========================================================================
    // 7. Settings Module
    // ==========================================================================
    const SettingsModule = {
        init() {
            this.bindEvents();
            this.updateStorageDisplay();
        },

        bindEvents() {
            // Module Clears
            document.getElementById('settings-clear-shopping').addEventListener('click', () => {
                Modal.confirm('Clear Shopping Data', 'Are you sure you want to clear all shopping list data?', () => {
                    Storage.remove(Storage.KEYS.SHOPPING);
                    ShoppingModule.items = [];
                    ShoppingModule.render();
                    DashboardModule.update();
                    this.updateStorageDisplay();
                    Toast.show('Shopping data cleared');
                }, 'Clear Data', 'btn-danger');
            });

            document.getElementById('settings-clear-fitness').addEventListener('click', () => {
                Modal.confirm('Clear Fitness Data', 'Are you sure you want to clear all exercises and workout history?', () => {
                    Storage.remove(Storage.KEYS.FITNESS);
                    Storage.remove(Storage.KEYS.FITNESS_HISTORY);
                    FitnessModule.exercises = [];
                    FitnessModule.history = [];
                    FitnessModule.render();
                    DashboardModule.update();
                    this.updateStorageDisplay();
                    Toast.show('Fitness data cleared');
                }, 'Clear Data', 'btn-danger');
            });

            document.getElementById('settings-clear-notes').addEventListener('click', () => {
                Modal.confirm('Clear Notes Data', 'Are you sure you want to clear all notes and tasks?', () => {
                    Storage.remove(Storage.KEYS.NOTES_SHORT);
                    Storage.remove(Storage.KEYS.NOTES_LONG);
                    NotesModule.itemsShort = [];
                    NotesModule.itemsLong = [];
                    NotesModule.render();
                    DashboardModule.update();
                    this.updateStorageDisplay();
                    Toast.show('Notes data cleared');
                }, 'Clear Data', 'btn-danger');
            });

            // Export JSON Backup
            document.getElementById('settings-export-btn').addEventListener('click', () => this.exportBackup());

            // Restore JSON Backup
            document.getElementById('settings-import-input').addEventListener('change', (e) => this.importBackup(e));

            // Reset Application
            document.getElementById('settings-reset-app-btn').addEventListener('click', () => this.resetApplication());
        },

        updateStorageDisplay() {
            const size = Storage.getStorageSize();
            document.getElementById('settings-storage-size').textContent = `${size} KB`;
        },

        exportBackup() {
            const backupData = {
                app: 'LifeOS',
                version: '1.0',
                exportedAt: new Date().toISOString(),
                data: {
                    shopping: Storage.get(Storage.KEYS.SHOPPING, []),
                    fitness: Storage.get(Storage.KEYS.FITNESS, []),
                    fitnessHistory: Storage.get(Storage.KEYS.FITNESS_HISTORY, []),
                    notesShort: Storage.get(Storage.KEYS.NOTES_SHORT, []),
                    notesLong: Storage.get(Storage.KEYS.NOTES_LONG, [])
                }
            };

            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
            const dlAnchorElem = document.createElement('a');
            dlAnchorElem.setAttribute("href", dataStr);
            dlAnchorElem.setAttribute("download", `LifeOS_Backup_${getTodayKey()}.json`);
            dlAnchorElem.click();
            Toast.show('Backup JSON exported');
        },

        importBackup(e) {
            const fileReader = new FileReader();
            fileReader.onload = (event) => {
                try {
                    const parsed = JSON.parse(event.target.result);
                    if (parsed.app === 'LifeOS' && parsed.data) {
                        Modal.confirm(
                            'Restore Backup',
                            'This will replace all current data with the backup file. Proceed?',
                            () => {
                                Storage.set(Storage.KEYS.SHOPPING, parsed.data.shopping || []);
                                Storage.set(Storage.KEYS.FITNESS, parsed.data.fitness || []);
                                Storage.set(Storage.KEYS.FITNESS_HISTORY, parsed.data.fitnessHistory || []);
                                Storage.set(Storage.KEYS.NOTES_SHORT, parsed.data.notesShort || []);
                                Storage.set(Storage.KEYS.NOTES_LONG, parsed.data.notesLong || []);

                                // Re-init modules
                                ShoppingModule.init();
                                FitnessModule.init();
                                NotesModule.init();
                                DashboardModule.update();
                                this.updateStorageDisplay();
                                Toast.show('Data restored successfully!');
                            },
                            'Restore Data'
                        );
                    } else {
                        Toast.show('Invalid LifeOS backup file', 'error');
                    }
                } catch (err) {
                    Toast.show('Failed to parse JSON backup file', 'error');
                }
            };
            if (e.target.files[0]) {
                fileReader.readAsText(e.target.files[0]);
            }
        },

        resetApplication() {
            const html = `
                <div class="modal-header">
                    <h3 class="text-danger">Reset LifeOS</h3>
                </div>
                <p style="margin-top: 12px; color: var(--text-secondary);">Type <strong>RESET</strong> below to confirm erasing ALL application data permanently.</p>
                <div class="form-group" style="margin-top: 16px;">
                    <input type="text" id="reset-confirm-input" placeholder="Type RESET" autocomplete="off">
                </div>
                <div style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 20px;">
                    <button class="btn btn-secondary btn-sm" id="reset-cancel-btn">Cancel</button>
                    <button class="btn btn-danger btn-sm" id="reset-proceed-btn" disabled>Erase All Data</button>
                </div>
            `;
            Modal.open(html);

            const input = document.getElementById('reset-confirm-input');
            const btn = document.getElementById('reset-proceed-btn');

            input.addEventListener('input', () => {
                btn.disabled = input.value.trim() !== 'RESET';
            });

            document.getElementById('reset-cancel-btn').addEventListener('click', () => Modal.close());
            btn.addEventListener('click', () => {
                localStorage.clear();
                location.reload();
            });
        }
    };

    // ==========================================================================
    // 8. Dashboard Module
    // ==========================================================================
    const DashboardModule = {
        init() {
            this.bindEvents();
            this.update();
        },

        bindEvents() {
            // Shortcuts
            document.getElementById('dash-action-shopping').addEventListener('click', () => {
                AppRouter.switchView('shopping');
                ShoppingModule.openAddModal();
            });
            document.getElementById('dash-action-fitness').addEventListener('click', () => {
                AppRouter.switchView('fitness');
                FitnessModule.openAddExerciseModal();
            });
            document.getElementById('dash-action-note').addEventListener('click', () => {
                AppRouter.switchView('notes');
                document.getElementById('notes-quick-input').focus();
            });
        },

        update() {
            // 1. Shopping Stats
            const shoppingItems = Storage.get(Storage.KEYS.SHOPPING, []);
            const quickCount = shoppingItems.filter(i => i.type === 'quick' && !i.completed && !i.archived).length;
            const longCount = shoppingItems.filter(i => i.type === 'long' && !i.completed && !i.archived).length;
            const recurringDue = shoppingItems.filter(i => i.recurring && !i.archived && !i.completed).length;
            const boughtToday = shoppingItems.filter(i => i.completed && !isBeforeToday(i.completedAt)).length;

            document.getElementById('dash-quick-count').textContent = quickCount;
            document.getElementById('dash-long-count').textContent = longCount;
            document.getElementById('dash-recurring-count').textContent = recurringDue;
            document.getElementById('dash-shopping-completed').textContent = boughtToday;

            // 2. Fitness Stats
            const exercises = Storage.get(Storage.KEYS.FITNESS, []);
            const history = Storage.get(Storage.KEYS.FITNESS_HISTORY, []);
            const todayKey = getTodayKey();
            const todayWorkouts = history.filter(h => new Date(h.timestamp).toISOString().split('T')[0] === todayKey).length;

            document.getElementById('dash-fitness-exercises').textContent = exercises.length;
            document.getElementById('dash-fitness-today').textContent = todayWorkouts;

            // Find strongest & most improved
            let strongestName = '-';
            let maxReps = 0;
            exercises.forEach(e => {
                if ((e.lastReps || 0) > maxReps) {
                    maxReps = e.lastReps;
                    strongestName = `${e.name} (${maxReps})`;
                }
            });
            document.getElementById('dash-fitness-strongest').textContent = strongestName;

            // 3. Notes Stats
            const notesShort = Storage.get(Storage.KEYS.NOTES_SHORT, []);
            const notesLong = Storage.get(Storage.KEYS.NOTES_LONG, []);
            const pendingNotes = notesShort.filter(i => !i.completed && !i.archived).length;
            const completedNotesToday = [...notesShort, ...notesLong].filter(i => i.completed && !isBeforeToday(i.completedAt)).length;
            const longTermNotesCount = notesLong.filter(i => !i.archived).length;

            document.getElementById('dash-notes-pending').textContent = pendingNotes;
            document.getElementById('dash-notes-completed').textContent = completedNotesToday;
            document.getElementById('dash-notes-longterm').textContent = longTermNotesCount;
        }
    };

    // ==========================================================================
    // 9. App Navigation Router & Sidebar Controller
    // ==========================================================================
    const AppRouter = {
        currentView: 'dashboard',

        init() {
            this.bindEvents();
        },

        bindEvents() {
            // Sidebar Navigation Clicks
            document.querySelectorAll('.nav-item').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const view = e.currentTarget.dataset.view;
                    this.switchView(view);
                    this.closeSidebar();
                });
            });

            // Widget Navigation Buttons
            document.querySelectorAll('[data-nav]').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    this.switchView(e.currentTarget.dataset.nav);
                });
            });

            // Mobile Hamburger Toggle
            const hamburger = document.getElementById('hamburger-btn');
            const sidebar = document.getElementById('sidebar');
            const overlay = document.getElementById('sidebar-overlay');
            const closeBtn = document.getElementById('sidebar-close-btn');

            if (hamburger) hamburger.addEventListener('click', () => this.openSidebar());
            if (overlay) overlay.addEventListener('click', () => this.closeSidebar());
            if (closeBtn) closeBtn.addEventListener('click', () => this.closeSidebar());
        },

        switchView(viewName) {
            this.currentView = viewName;

            // Update Nav Active class
            document.querySelectorAll('.nav-item').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.view === viewName);
            });

            // Update Page Title
            const titles = {
                dashboard: 'Dashboard',
                shopping: 'Shopping List',
                fitness: 'Fitness Tracker',
                notes: 'Notes & Tasks',
                settings: 'Settings'
            };
            document.getElementById('page-title').textContent = titles[viewName] || 'LifeOS';

            // Switch View Sections
            document.querySelectorAll('.view-section').forEach(sec => {
                sec.classList.add('hidden');
            });

            const activeSection = document.getElementById(`view-${viewName}`);
            if (activeSection) {
                activeSection.classList.remove('hidden');
            }

            // Refresh view data
            if (viewName === 'dashboard') DashboardModule.update();
            if (viewName === 'shopping') ShoppingModule.render();
            if (viewName === 'fitness') FitnessModule.render();
            if (viewName === 'notes') NotesModule.render();
            if (viewName === 'settings') SettingsModule.updateStorageDisplay();

            if (window.lucide) lucide.createIcons();
        },

        openSidebar() {
            document.getElementById('sidebar').classList.add('open');
            document.getElementById('sidebar-overlay').classList.add('open');
        },

        closeSidebar() {
            document.getElementById('sidebar').classList.remove('open');
            document.getElementById('sidebar-overlay').classList.remove('open');
        }
    };

    // ==========================================================================
    // 10. System Initialization Bootstrap
    // ==========================================================================
    AppRouter.init();
    ShoppingModule.init();
    FitnessModule.init();
    NotesModule.init();
    SettingsModule.init();
    DashboardModule.init();

    if (window.lucide) lucide.createIcons();
});