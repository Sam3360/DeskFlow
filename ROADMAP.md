# Deskflow Roadmap

This roadmap reflects what is implemented today and what remains. It is a living document.

## Current Status

Deskflow is a working single-user, local-first productivity app. Tasks, projects, notes, calendar, Kanban, analytics, search, notifications, settings, and backup/restore run end to end against SQLite, with type checks, lint, tests, and a production build passing.

## Completed

### Core

- [x] Single-user profile and multiple workspaces
- [x] First-run onboarding collects your own name and optional email; no placeholder identity is seeded, and a migration clears previously seeded placeholder rows without touching edited profiles
- [x] SQLite database with Prisma migrations
- [x] REST API with Zod validation, consistent error payloads, and correct status codes
- [x] Responsive application shell, navigation, and route-level code splitting

### Tasks

- [x] Task CRUD with description, status, priority, dates, project, labels, and subtasks
- [x] Complete/reopen, duplicate, archive, and bulk actions
- [x] Quick filters (today, upcoming, overdue, completed, archived), label filter, sorting, search
- [x] Recurring tasks (daily, weekly, monthly) with deduplicated next-occurrence generation
- [x] List, grid, and Kanban task views

### Projects

- [x] Project CRUD, archiving, statuses, colour/icon, start and target dates
- [x] Task and note views per project
- [x] Progress computed from active tasks; deleting a project keeps its tasks

### Kanban

- [x] Drag-and-drop across status columns with optimistic updates and rollback
- [x] Manual ordering inside columns persisted to the database and restored after refresh/restart
- [x] Keyboard-accessible card movement, add-in-column, edit, and delete

### Notes and Calendar

- [x] Rich-text notes with autosave, saving status, folders, labels, pinning, and archiving
- [x] Calendar month/week/day views, tasks and events, date navigation
- [x] Create tasks from a date; open entries directly; timezone-safe date handling

### Insight and Productivity

- [x] Dashboard from live data: today, upcoming, weekly overview, project progress, recent notes, activity
- [x] Analytics: trend, completion rate, status/priority breakdown, project progress, date ranges
- [x] Global search across tasks, projects, notes, and events with keyboard navigation
- [x] In-app notifications for due-soon and overdue tasks, deduplicated, with read/clear and preferences
- [x] Settings that change behaviour: theme, accent, date format, default priority, week start, notifications

### Data and Quality

- [x] Validated JSON export/restore with unlinked-reference reporting
- [x] CSV export for tasks, projects, notes, and calendar events
- [x] Import preview with server-computed counts, duplicate detection, and warnings
- [x] Safe merge import that skips existing records; replace mode requires explicit confirmation
- [x] Sample data loading/removal isolated from user data
- [x] Unit, API integration, and component tests
- [x] TypeScript checks, ESLint, production build, and graceful server shutdown
- [x] Responsive layouts and accessibility pass (labels, focus states, ARIA, keyboard paths)

## Remaining Improvements

### Data and workflow

- [ ] Task dependencies and blocked-by relationships
- [ ] More flexible recurrence rules (specific weekdays, end dates, every N days)
- [ ] File attachments for tasks and notes

### Platform

- [ ] Optional authentication and multi-user workspaces with per-user data scoping
- [ ] Optional cloud sync and collaboration
- [ ] Desktop/OS notifications with explicit user opt-in
- [ ] Offline-first client cache
- [ ] Postgres option for hosted deployments

### Engineering

- [ ] End-to-end browser tests in CI
- [ ] Migrate the deprecated `environmentMatchGlobs` Vitest option to `test.projects`
- [ ] Associate the remaining settings-tab labels programmatically (task, project, and event forms are already labelled)
- [ ] Structured server logging and request tracing
- [ ] Additional keyboard shortcuts beyond the search palette

---

## Development Philosophy

- **Reliability:** features work consistently and failures are visible.
- **Simplicity:** keep the interface easy to understand.
- **Performance:** avoid unnecessary work, split bundles, and query efficiently.
- **Privacy:** the user's data stays in their own database.
- **Usability:** everyday productivity tasks are straightforward.

## Contributing

Have an idea or found something that needs improvement? Open an issue or submit a pull request.

---

*This roadmap is a living document and may change as development progresses.*
