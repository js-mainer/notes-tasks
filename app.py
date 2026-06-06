from flask import Flask, render_template, request, jsonify, g
import sqlite3
import os

app = Flask(__name__)
DATABASE = 'notes.db'

def get_db():
    db = getattr(g, '_database', None)
    if db is None:
        db = g._database = sqlite3.connect(DATABASE)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
    return db

@app.teardown_appcontext
def close_connection(exception):
    db = getattr(g, '_database', None)
    if db is not None:
        db.close()

def init_db():
    with app.app_context():
        db = get_db()
        db.executescript('''
            CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                done INTEGER DEFAULT 0,
                parent_id INTEGER DEFAULT NULL,
                created_at TEXT DEFAULT (datetime('now')),
                FOREIGN KEY (parent_id) REFERENCES tasks(id) ON DELETE CASCADE
            );
            
            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                content TEXT DEFAULT '',
                created_at TEXT DEFAULT (datetime('now')),
                updated_at TEXT DEFAULT (datetime('now'))
            );
        ''')
        db.commit()

@app.route('/api/tasks', methods=['GET'])
def get_tasks():
    db = get_db()
    tasks = db.execute(
        'SELECT id, title, done, parent_id, created_at FROM tasks ORDER BY created_at'
    ).fetchall()
    return jsonify([dict(t) for t in tasks])

@app.route('/api/tasks', methods=['POST'])
def create_task():
    data = request.json
    db = get_db()
    cursor = db.execute(
        'INSERT INTO tasks (title, parent_id) VALUES (?, ?)',
        (data['title'], data.get('parent_id'))
    )
    db.commit()
    return jsonify({
        'id': cursor.lastrowid,
        'title': data['title'],
        'done': 0,
        'parent_id': data.get('parent_id')
    })

@app.route('/api/tasks/<int:task_id>', methods=['PUT'])
def update_task(task_id):
    data = request.json
    db = get_db()
    if 'done' in data:
        db.execute('UPDATE tasks SET done = ? WHERE id = ?', (data['done'], task_id))
    if 'title' in data:
        db.execute('UPDATE tasks SET title = ? WHERE id = ?', (data['title'], task_id))
    if 'parent_id' in data:
        db.execute('UPDATE tasks SET parent_id = ? WHERE id = ?', (data['parent_id'], task_id))
    db.commit()
    return jsonify({'ok': True})

@app.route('/api/tasks/<int:task_id>', methods=['DELETE'])
def delete_task(task_id):
    db = get_db()
    db.execute('DELETE FROM tasks WHERE id = ?', (task_id,))
    db.commit()
    return jsonify({'ok': True})

@app.route('/api/notes', methods=['GET'])
def get_notes():
    db = get_db()
    notes = db.execute('SELECT * FROM notes ORDER BY updated_at DESC').fetchall()
    return jsonify([dict(n) for n in notes])

@app.route('/api/notes', methods=['POST'])
def create_note():
    data = request.json
    db = get_db()
    cursor = db.execute(
        'INSERT INTO notes (title, content) VALUES (?, ?)',
        (data['title'], data.get('content', ''))
    )
    db.commit()
    return jsonify({'id': cursor.lastrowid})

@app.route('/api/notes/<int:note_id>', methods=['PUT'])
def update_note(note_id):
    data = request.json
    db = get_db()
    db.execute(
        "UPDATE notes SET title = ?, content = ?, updated_at = datetime('now') WHERE id = ?",
        (data['title'], data.get('content', ''), note_id)
    )
    db.commit()
    return jsonify({'ok': True})

@app.route('/api/notes/<int:note_id>', methods=['DELETE'])
def delete_note(note_id):
    db = get_db()
    db.execute('DELETE FROM notes WHERE id = ?', (note_id,))
    db.commit()
    return jsonify({'ok': True})

@app.route('/')
def index():
    return render_template('index.html')

if __name__ == '__main__':
    if not os.path.exists(DATABASE):
        init_db()
    print("Server started: http://localhost:5000")
    app.run(debug=True, host='127.0.0.1', port=5000)