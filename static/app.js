(function () {
    'use strict';

    // ==================== State ====================
    let tasks = [];
    let notes = [];
    let currentNoteId = null;
    let selectedTaskId = null;
    let saveTimer = null;
    let currentFilter = 'all';
    let collapsedNodes = new Set();

    // ==================== DOM refs ====================
    const $ = function (sel) { return document.querySelector(sel); };
    const $$ = function (sel) { return document.querySelectorAll(sel); };

    const newTaskInput = $('#newTaskInput');
    const addTaskBtn = $('#addTaskBtn');
    const treeContainer = $('#treeContainer');
    const taskCount = $('#taskCount');
    const taskFilter = $('#taskFilter');
    const collapseAllBtn = $('#collapseAllBtn');
    const exportBtn = $('#exportBtn');
    const newNoteBtn = $('#newNoteBtn');
    const deleteNoteBtn = $('#deleteNoteBtn');
    const notesList = $('#notesList');
    const noteCount = $('#noteCount');
    const noteEditor = $('#noteEditor');
    const noteEmpty = $('#noteEmpty');
    const noteTitle = $('#noteTitle');
    const noteContent = $('#noteContent');
    const saveIndicator = $('#saveIndicator');

    // ==================== API helpers ====================
    const api = {
        get: async function (url) {
            const res = await fetch(url);
            return res.json();
        },
        post: async function (url, data) {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            return res.json();
        },
        put: async function (url, data) {
            await fetch(url, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
        },
        del: async function (url) {
            await fetch(url, { method: 'DELETE' });
        }
    };

    // ==================== Init ====================
    async function init() {
        const [tRes, nRes] = await Promise.all([
            api.get('/api/tasks'),
            api.get('/api/notes')
        ]);
        tasks = tRes;
        notes = nRes;
        renderAll();
        bindEvents();
    }

    function renderAll() {
        renderTree();
        renderNotesList();
        updateNotePanel();
        updateCounts();
    }

    // ==================== Tree ====================
    function buildTree(parentId) {
        if (parentId === undefined) parentId = null;
        let filtered = tasks;
        if (currentFilter === 'active') {
            filtered = tasks.filter(function (t) { return !t.done; });
        } else if (currentFilter === 'done') {
            filtered = tasks.filter(function (t) { return t.done; });
        }
        return filtered
            .filter(function (t) { return t.parent_id === parentId; })
            .map(function (t) {
                var children = buildTree(t.id);
                return Object.assign({}, t, { children: children });
            });
    }

    function getFilteredTaskIds() {
        if (currentFilter === 'all') return tasks.map(function (t) { return t.id; });
        return tasks.filter(function (t) {
            return currentFilter === 'active' ? !t.done : t.done;
        }).map(function (t) { return t.id; });
    }

    function renderTree() {
        var tree = buildTree(null);
        var visibleIds = getFilteredTaskIds();
        var html = '';

        if (tree.length === 0) {
            html = '<div class="empty-state">No tasks.</div>';
        } else {
            html = renderNodes(tree, 0, visibleIds);
        }

        treeContainer.innerHTML = html;
        setupDragDrop();
    }

    function renderNodes(nodes, depth, visibleIds) {
        var maxDepth = 8;
        if (depth > maxDepth) return '';

        return nodes.map(function (node) {
            var selected = node.id === selectedTaskId ? ' selected' : '';
            var doneClass = node.done ? ' done' : '';
            var checked = node.done ? ' checked' : '';
            var hasChildren = tasks.some(function (t) { return t.parent_id === node.id; });
            var collapsed = collapsedNodes.has(node.id);
            var toggleClass = '';
            var childrenClass = '';

            if (hasChildren) {
                toggleClass = collapsed ? 'toggle-children collapsed' : 'toggle-children';
                childrenClass = collapsed ? 'tree-children collapsed' : 'tree-children';
            } else {
                toggleClass = 'toggle-children empty';
                childrenClass = 'tree-children';
            }

            return (
                '<div class="tree-item' + selected + '" data-id="' + node.id + '" draggable="true">' +
                    '<span class="' + toggleClass + '" data-toggle="' + node.id + '">&#9660;</span>' +
                    '<span class="drag-handle">::</span>' +
                    '<input type="checkbox" class="tree-checkbox"' + checked + ' data-toggle-check="' + node.id + '">' +
                    '<span class="title' + doneClass + '" data-dblclick="' + node.id + '">' + esc(node.title) + '</span>' +
                    '<span class="actions">' +
                        '<button class="js-add-subtask" data-id="' + node.id + '" title="Add subtask">+</button>' +
                        '<button class="danger js-delete-task" data-id="' + node.id + '" title="Delete">&times;</button>' +
                    '</span>' +
                '</div>' +
                '<div class="' + childrenClass + '" data-parent="' + node.id + '">' +
                    renderNodes(node.children, depth + 1, visibleIds) +
                '</div>'
            );
        }).join('');
    }

    // Helper escape function
    function esc(str) {
        if (!str) return '';
        return str.replace(/[&<>]/g, function(m) {
            if (m === '&') return '&amp;';
            if (m === '<') return '&lt;';
            if (m === '>') return '&gt;';
            return m;
        });
    }

    // ==================== Tree events (delegation) ====================
    treeContainer.addEventListener('click', function (e) {
        var item = e.target.closest('.tree-item');
        var toggleEl = e.target.closest('.toggle-children');
        var checkboxEl = e.target.closest('.tree-checkbox');
        var addBtn = e.target.closest('.js-add-subtask');
        var deleteBtn = e.target.closest('.js-delete-task');
        var titleSpan = e.target.closest('.title[data-dblclick]');

        // Toggle collapse
        if (toggleEl && !toggleEl.classList.contains('empty')) {
            e.stopPropagation();
            var id = parseInt(toggleEl.dataset.toggle);
            if (collapsedNodes.has(id)) {
                collapsedNodes.delete(id);
            } else {
                collapsedNodes.add(id);
            }
            renderTree();
            return;
        }

        // Checkbox
        if (checkboxEl) {
            e.stopPropagation();
            var id = parseInt(checkboxEl.dataset.toggleCheck);
            toggleTask(id, checkboxEl.checked);
            return;
        }

        // Add subtask
        if (addBtn) {
            e.stopPropagation();
            addSubtask(parseInt(addBtn.dataset.id));
            return;
        }

        // Delete
        if (deleteBtn) {
            e.stopPropagation();
            deleteTask(parseInt(deleteBtn.dataset.id));
            return;
        }

        // Select task
        if (item && !e.target.closest('button') && !e.target.closest('input')) {
            var id = parseInt(item.dataset.id);
            selectedTaskId = selectedTaskId === id ? null : id;
            renderTree();
            return;
        }
    });

    // Double click to edit title
    treeContainer.addEventListener('dblclick', function (e) {
        var titleSpan = e.target.closest('.title[data-dblclick]');
        if (!titleSpan) return;
        var id = parseInt(titleSpan.dataset.dblclick);
        startInlineEdit(id, titleSpan);
    });

    function startInlineEdit(id, span) {
        var task = tasks.find(function (t) { return t.id === id; });
        if (!task) return;

        var input = document.createElement('input');
        input.type = 'text';
        input.className = 'inline-edit';
        input.value = task.title;
        span.replaceWith(input);
        input.focus();
        input.select();

        function finish() {
            var newTitle = input.value.trim();
            if (newTitle && newTitle !== task.title) {
                task.title = newTitle;
                api.put('/api/tasks/' + id, { title: newTitle });
                renderTree();
            } else {
                renderTree();
            }
        }

        input.addEventListener('blur', finish);
        input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') {
                input.blur();
            }
            if (e.key === 'Escape') {
                input.value = task.title;
                input.blur();
            }
        });
    }

    // ==================== Task CRUD ====================
    async function addTask() {
        var title = newTaskInput.value.trim();
        if (!title) return;

        var task = await api.post('/api/tasks', {
            title: title,
            parent_id: selectedTaskId || null
        });
        tasks.push(task);
        newTaskInput.value = '';
        newTaskInput.focus();
        renderAll();
    }

    async function addSubtask(parentId) {
        selectedTaskId = parentId;
        var title = prompt('Subtask title:');
        if (!title || !title.trim()) return;

        var task = await api.post('/api/tasks', {
            title: title.trim(),
            parent_id: parentId
        });
        tasks.push(task);
        renderAll();
    }

    async function toggleTask(id, done) {
        await api.put('/api/tasks/' + id, { done: done ? 1 : 0 });
        var task = tasks.find(function (t) { return t.id === id; });
        if (task) task.done = done ? 1 : 0;
        renderAll();
    }

    async function deleteTask(id) {
        if (!confirm('Delete task and all subtasks?')) return;
        await api.del('/api/tasks/' + id);
        removeTaskRecursive(id);
        if (selectedTaskId === id) selectedTaskId = null;
        renderAll();
    }

    function removeTaskRecursive(pid) {
        var children = tasks.filter(function (t) { return t.parent_id === pid; });
        children.forEach(function (c) { removeTaskRecursive(c.id); });
        tasks = tasks.filter(function (t) { return t.id !== pid; });
    }

    // ==================== Drag and Drop ====================
    function setupDragDrop() {
        $$('.tree-item[draggable]').forEach(function (item) {
            item.addEventListener('dragstart', handleDragStart);
            item.addEventListener('dragend', handleDragEnd);
            item.addEventListener('dragover', handleDragOver);
            item.addEventListener('dragleave', handleDragLeave);
            item.addEventListener('drop', handleDrop);
        });
    }

    function handleDragStart(e) {
        var id = this.dataset.id;
        e.dataTransfer.setData('text/plain', id);
        e.dataTransfer.effectAllowed = 'move';
        this.classList.add('dragging');
    }

    function handleDragEnd() {
        this.classList.remove('dragging');
        $$('.tree-item').forEach(function (el) {
            el.classList.remove('drag-over');
        });
    }

    function handleDragOver(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        this.classList.add('drag-over');
    }

    function handleDragLeave() {
        this.classList.remove('drag-over');
    }

    async function handleDrop(e) {
        e.preventDefault();
        this.classList.remove('drag-over');
        var draggedId = parseInt(e.dataTransfer.getData('text/plain'));
        var targetId = parseInt(this.dataset.id);
        if (draggedId === targetId) return;

        var task = tasks.find(function (t) { return t.id === draggedId; });
        if (task) task.parent_id = targetId;

        await api.put('/api/tasks/' + draggedId, { parent_id: targetId });
        renderAll();
    }

    // ==================== Notes ====================
    function updateNotePanel() {
        if (currentNoteId) {
            noteEditor.classList.add('visible');
            noteEmpty.classList.add('hidden');
            deleteNoteBtn.style.display = 'inline-flex';
        } else {
            noteEditor.classList.remove('visible');
            noteEmpty.classList.remove('hidden');
            deleteNoteBtn.style.display = 'none';
        }
    }

    function renderNotesList() {
        if (notes.length === 0) {
            notesList.innerHTML = '<span style="color:var(--text-dim);font-size:0.8rem;">No notes</span>';
        } else {
            notesList.innerHTML = notes.map(function (n) {
                var active = n.id === currentNoteId ? ' active' : '';
                return '<div class="note-chip' + active + '" data-note-id="' + n.id + '">' +
                    esc(n.title || 'Untitled') +
                '</div>';
            }).join('');
        }
    }

    notesList.addEventListener('click', function (e) {
        var chip = e.target.closest('.note-chip');
        if (!chip) return;
        openNote(parseInt(chip.dataset.noteId));
    });

    async function openNote(id) {
        currentNoteId = id;
        var note = notes.find(function (n) { return n.id === id; });
        if (note) {
            noteTitle.value = note.title;
            noteContent.value = note.content || '';
        }
        updateNotePanel();
        renderNotesList();
    }

    async function newNote() {
        var note = await api.post('/api/notes', {
            title: 'New note',
            content: ''
        });
        notes.unshift(note);
        openNote(note.id);
        updateCounts();
        noteTitle.focus();
    }

    async function deleteCurrentNote() {
        if (!currentNoteId) return;
        if (!confirm('Delete this note?')) return;
        await api.del('/api/notes/' + currentNoteId);
        notes = notes.filter(function (n) { return n.id !== currentNoteId; });
        currentNoteId = null;
        noteTitle.value = '';
        noteContent.value = '';
        updateNotePanel();
        renderNotesList();
        updateCounts();
    }

    function scheduleSave() {
        if (currentNoteId === null) return;

        saveIndicator.textContent = 'Saving...';
        saveIndicator.className = 'note-save-indicator saving';

        clearTimeout(saveTimer);
        saveTimer = setTimeout(async function () {
            var title = noteTitle.value;
            var content = noteContent.value;
            await api.put('/api/notes/' + currentNoteId, {
                title: title,
                content: content
            });
            var note = notes.find(function (n) { return n.id === currentNoteId; });
            if (note) {
                note.title = title;
                note.content = content;
            }
            saveIndicator.textContent = 'Saved';
            saveIndicator.className = 'note-save-indicator saved';
            renderNotesList();
            updateCounts();
            setTimeout(function () {
                saveIndicator.textContent = '';
                saveIndicator.className = 'note-save-indicator';
            }, 2000);
        }, 500);
    }

    // ==================== Counts ====================
    function updateCounts() {
        taskCount.textContent = tasks.length;
        noteCount.textContent = notes.length;
    }

    // ==================== Filter ====================
    taskFilter.addEventListener('click', function (e) {
        var chip = e.target.closest('.filter-chip');
        if (!chip) return;
        currentFilter = chip.dataset.filter;
        $$('.filter-chip').forEach(function (c) { c.classList.remove('active'); });
        chip.classList.add('active');
        renderTree();
    });

    // ==================== Collapse all ====================
    collapseAllBtn.addEventListener('click', function () {
        var allParentIds = tasks
            .filter(function (t) { return tasks.some(function (c) { return c.parent_id === t.id; }); })
            .map(function (t) { return t.id; });

        if (collapsedNodes.size === allParentIds.length && allParentIds.length > 0) {
            collapsedNodes.clear();
        } else {
            allParentIds.forEach(function (id) { collapsedNodes.add(id); });
        }
        renderTree();
    });

    // ==================== Export ====================
    function exportData() {
        var data = {
            tasks: tasks,
            notes: notes,
            exported_at: new Date().toISOString()
        };
        var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'notes_backup.json';
        a.click();
        URL.revokeObjectURL(url);
    }

    // ==================== Keyboard ====================
    document.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
            e.preventDefault();
            if (document.activeElement === noteContent || document.activeElement === noteTitle) {
                newNote();
            }
        }
        if ((e.ctrlKey || e.metaKey) && e.key === 's') {
            e.preventDefault();
            if (currentNoteId) {
                scheduleSave();
            }
        }
        if (e.key === 'Escape' && currentNoteId) {
            if (document.activeElement === noteTitle || document.activeElement === noteContent) {
                document.activeElement.blur();
            }
        }
    });

    // ==================== Bind main events ====================
    function bindEvents() {
        addTaskBtn.addEventListener('click', addTask);
        newTaskInput.addEventListener('keypress', function (e) {
            if (e.key === 'Enter') addTask();
        });
        
        newNoteBtn.addEventListener('click', newNote);
        deleteNoteBtn.addEventListener('click', deleteCurrentNote);
        exportBtn.addEventListener('click', exportData);
        
        noteTitle.addEventListener('input', scheduleSave);
        noteContent.addEventListener('input', scheduleSave);
    }

    // Start the app
    init();
})();