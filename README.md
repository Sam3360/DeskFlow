# Deskflow

**Everything in its place. Everything in flow.**

Deskflow is a productivity and workspace management app designed to help you organise your work, manage projects, track tasks, and keep everything in one place.

## Features

- **Dashboard** – Get an overview of your tasks, projects, and activity.
- **Task Management** – Create, organise, prioritise, and track tasks.
- **Projects** – Keep related tasks and work organised into projects.
- **Kanban Board** – Manage tasks visually across different stages.
- **Notes** – Create and manage notes.
- **Calendar** – Keep track of upcoming tasks and deadlines.
- **Analytics** – View productivity and progress statistics.
- **Global Search** – Quickly find tasks, projects, and notes.
- **Customisation** – Adjust settings to suit your workflow.
- **Data Management** – Import and export your data.

## Tech Stack

| Technology | Purpose |
|---|---|
| React | Frontend |
| TypeScript | Type safety |
| Vite | Development and build tooling |
| Tailwind CSS | Styling |
| Node.js | Backend |
| Prisma | Database ORM |
| SQLite | Database |
| Vitest | Testing |
| Zod | Schema validation |
| Lucide | Icons |

## Getting Started

### Prerequisites

- Node.js
- npm

### Installation

Clone the repository:

```bash
git clone https://github.com/Sam3360/Deskflow.git
cd Deskflow
```

Install dependencies:

```bash
npm install
```

Configure your environment using the provided `.env.example` file, then set up the database according to the project's Prisma configuration.

Start the development server:

```bash
npm run dev
```

The application should be available at:

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:3001`

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the development servers |
| `npm run build` | Build the application |
| `npm test` | Run the test suite |

## Project Structure

```text
Deskflow/
├── client/       # Frontend application
├── server/       # Backend API
├── shared/       # Shared schemas and utilities
├── prisma/       # Database schema and migrations
├── package.json
└── README.md
```

## Testing

Deskflow uses Vitest for testing.

Run the test suite:

```bash
npm test
```

The initial test suite includes tests for the frontend, API, shared schemas, and date utilities.

## Contributing

Contributions, suggestions, and bug reports are welcome. Feel free to open an issue or submit a pull request.

## Author

**Sam3360**

[GitHub](https://github.com/Sam3360)
