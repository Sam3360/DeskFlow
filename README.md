# Deskflow        [![SecretShield](https://github.com/Sam3360/DeskFlow/actions/workflows/secretshield.yml/badge.svg)](https://github.com/Sam3360/DeskFlow/actions/workflows/secretshield.yml)

**Everything in its place. Everything in flow.**

Deskflow is a local-first personal productivity and workspace management app. It keeps tasks, projects, notes, deadlines, a calendar, and progress analytics in one coherent workspace, backed by a Node API and a SQLite database.

## Features

### Dashboard

- Live task and project statistics computed from real data (no hardcoded numbers)
- Tasks due today, upcoming deadlines, and overdue counts
- Current-week overview: created, completed, due, and completion day streak
- Recently edited notes and recent workspace activity
- Project progress bars calculated from task completion
- Quick creation for tasks, projects, and notes, with direct navigation to records

### Tasks

- Create, edit, complete, reopen, duplicate, archive, and delete tasks
- Title, description, status, priority, start context, due date/time, project, labels, subtasks
- Quick filters: All, Today, Upcoming, Overdue, Completed, Archived
- Filter by status, priority, project, and label; sort by created date, due date, or priority
- Full-text search across titles, descriptions, and labels
- Bulk status/priority changes and bulk deletion
- Recurring tasks (daily, weekly, monthly) that schedule the next occurrence on completion and never duplicate an existing one
- Subtask checklists with add/toggle/remove

### Projects

- Create, edit, archive, and delete projects with names, descriptions, colour, icon, status, start and target dates
- Project detail view with its tasks and linked notes
- Progress calculated from active (non-cancelled, non-archived) tasks
- Deleting a project never deletes its tasks; they become unassigned

### Kanban Board

- Status columns with drag-and-drop (`@dnd-kit`) plus a keyboard-accessible move selector on every card
- Optimistic moves with rollback and refetch when the API call fails
- Create tasks directly in a column, edit and delete cards, filter by project/priority/text

### Notes

- Rich-text editor (TipTap) with headings, bold, italic, underline, lists, checklists, links, and code blocks
- Debounced autosave with visible saving status and a flush on note switch
- Folders, project association, labels, pinning, archiving, search, and deletion

### Calendar

- Month, week, and day views with date navigation
- Tasks by due date and calendar events shown together
- Click a date to create a task, click an entry to open it
- Timezone-safe handling: all dates are stored and compared as `YYYY-MM-DD` local strings
- Week start respects the workspace preference

### Analytics

- Completed vs created trend, completion rate, tasks by status and priority, project progress
- 7-day, 30-day, 90-day, and all-time ranges
- Computed from stored tasks; archived tasks are excluded so figures are not inflated

### Search and Notifications

- Global search across tasks, projects, notes, and events (`Ctrl/Cmd+K`) with debouncing, categories, keyboard navigation, and empty states
- In-app notification feed for deadlines due within two days and overdue tasks
- Deduplicated notifications (one per task and due date), mark one/all as read, delete, clear
- Notification preferences are respected; nothing uses browser notifications without permission

### Settings and Data

- Dark, light, and system themes with accent colours and compact sidebar
- Date format, default task priority, week start, and default task view — all applied in the UI
- Notification preferences
- First-run onboarding that asks for your own name and an optional email, plus account/profile editing
- Full-workspace JSON export and validated restore with a server-computed preview
- Safe merge import that adds new records and skips duplicates, alongside explicit replace mode
- CSV export for tasks, projects, notes, and calendar events
- Sample data can be loaded and removed independently of user-created items

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| Routing | React Router (route-level code splitting) |
| Editor | TipTap |
| Drag & drop | dnd-kit |
| Icons | Lucide |
| Backend | Node.js, Express, TypeScript |
| Database | SQLite via Prisma ORM |
| Validation | Zod (shared between client and server) |
| Testing | Vitest, Testing Library, Supertest |

## Prerequisites

- Node.js 20 or newer
- npm

## Installation

```bash
git clone https://github.com/Sam3360/Deskflow.git
cd Deskflow
npm install
```

## Environment Configuration

Copy the template and adjust if needed:

```bash
cp .env.example .env
```

| Variable | Purpose | Default |
|---|---|---|
| `DATABASE_URL` | SQLite connection string (relative to `prisma/`) | `file:./deskflow.db` |
| `PORT` | API server port | `3001` |
| `NODE_ENV` | Runtime mode | `development` |
| `CORS_ORIGIN` | Comma-separated allowed browser origins | `http://localhost:5173,http://127.0.0.1:5173` |

Production builds are served by the API itself, so cross-origin access is not required.

## Database Setup

Generate the Prisma client and apply migrations:

```bash
npm run db:generate
npm run db:migrate
```

For schema changes during development:

```bash
npm run db:migrate:dev
```

The first API request creates a workspace and an empty local profile. First-run onboarding then asks for your name (and an optional email) and stores it only in your SQLite database — Deskflow never seeds a placeholder identity. No seed step is required; optional sample data can be loaded from Settings → Data & Backup.

## Development

```bash
npm run dev
```

- Frontend: `http://localhost:5173` (proxies `/api` to the backend)
- API: `http://localhost:3001`

Run the two processes separately with `npm run dev:server` and `npm run dev:client`.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start API and frontend together |
| `npm run build` | Build the frontend and compile the server |
| `npm run build:client` | Vite production build into `dist/` |
| `npm run build:server` | Compile the API into `dist-server/` |
| `npm start` | Run the compiled API (serves `dist/` when present) |
| `npm run typecheck` | TypeScript checks for client and server |
| `npm run lint` | ESLint |
| `npm test` | Run the full test suite |
| `npm run test:watch` | Run tests in watch mode |
| `npm run db:generate` | Regenerate Prisma Client |
| `npm run db:migrate` | Apply migrations (`prisma migrate deploy`) |
| `npm run db:migrate:dev` | Create/apply development migrations |
| `npm run db:push` | Push the schema without a migration |

## Production

```bash
npm run build
npm start
```

`npm start` runs `dist-server/server/src/index.js`. If `dist/` exists, the same server serves the SPA and the API from one origin on `PORT`. The app is a **single-user local application**: do not expose it to the public internet without adding authentication and per-user data scoping.

Requirements for deployment:

- A persistent filesystem for the SQLite database file (ephemeral/serverless filesystems will lose data)
- `DATABASE_URL` pointing at that file
- Run `npm run db:migrate` on deploy to apply migrations
- Back up the database file (and/or export JSON from Settings) before upgrades

The application is **not** a static site: GitHub Pages or similar static hosts cannot run the API or database. A Node-capable host (or your own machine or server) is required.

## Testing

```bash
npm test
```

The suite covers shared date/recurrence/validation logic, API integration (validation, CRUD, profile identity, recurrence, archiving, Kanban ordering, notifications, analytics, CSV export, import preview/merge/replace), and UI flows (onboarding identity, task creation, filters/preferences, Kanban ordering, search, settings, import preview, notifications, dashboard).

## Project Structure

```text
Deskflow/
├── client/                 # React frontend
│   ├── public/
│   └── src/
│       ├── components/     # board, calendar, layout, notes, notifications, tasks, ui
│       ├── context/        # DeskflowProvider (profile, workspace, toasts, dialogs)
│       ├── lib/            # API client, constants
│       ├── pages/          # lazy-loaded route pages
│       └── test/           # Testing Library setup and UI tests
├── server/
│   ├── src/
│   │   ├── lib/            # serializers, errors, activity, notifications, sample data
│   │   └── routes/         # REST endpoints
│   └── tests/              # API integration tests
├── shared/                 # types, Zod schemas, date/recurrence helpers
├── prisma/                 # schema, migrations, SQLite database
└── package.json
```

## Architecture Notes

- **Single source of truth for dates:** `shared/dates.ts` works exclusively on `YYYY-MM-DD` strings to avoid UTC shifts. Recurrence, week starts, and display formatting live there and are unit-tested.
- **Validation:** every write endpoint parses its body with a shared Zod schema; failures return `400` with a structured `{ error: { code, message, details } }`.
- **Data safety:** deletes are explicit; deleting a project unassigns its tasks, and archiving is available for tasks, projects, and notes.
- **Accessibility:** forms use associated labels, dialogs trap focus and close with Escape, status is conveyed with text as well as colour, and the board offers a keyboard-only way to move cards.

## Contributing

Contributions, suggestions, and bug reports are welcome. Open an issue or submit a pull request.

## Author

**Sam3360**

[GitHub](https://github.com/Sam3360)
