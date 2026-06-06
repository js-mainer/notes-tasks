# Notes & Tasks

Веб-приложение для заметок и иерархических задач с тёмной темой.

## Features
- Иерархические задачи (бесконечная вложенность)
- Drag-and-drop для перетаскивания задач
- Фильтры: все / активные / выполненные
- Отметка выполнения (чекбокс)
- Быстрое редактирование названия (двойной клик)
- Заметки с автосохранением (debounce)
- Экспорт всех данных в JSON
- Тёмная тема
- Адаптивный интерфейс

## Tech Stack
- Backend: Python / Flask
- Frontend: HTML / CSS / JavaScript
- Database: SQLite

## Installation
```bash
git clone https://github.com/js-mainer/notes-tasks.git
cd notes-tasks
pip install -r requirements.txt
python app.py
