# Deskflow

**Everything in its place. Everything in flow.**

Deskflow is a modern productivity and workspace management application designed to help you organise tasks, manage projects, take notes, and keep track of your schedule in one place.

Built with a focus on simplicity, functionality, and a clean user experience.

## Features

- **Dashboard** – Get an overview of your tasks, projects, deadlines, and recent activity.
- **Task Management** – Create, organise, prioritise, and track tasks.
- **Project Management** – Manage multiple projects and monitor their progress.
- **Kanban Board** – Organise tasks visually across different workflow stages.
- **Notes** – Create, edit, organise, and search your notes.
- **Calendar** – Manage events, deadlines, and scheduled activities.
- **Analytics** – View productivity statistics and task completion trends.
- **Global Search** – Quickly find tasks, projects, notes, and events.
- **Customisation** – Personalise your workspace with appearance and preference settings.
- **Data Management** – Export and import workspace data.

## Tech Stack

| Technology | Purpose |
|---|---|
| React | Frontend |
| TypeScript | Type safety |
| Vite | Development and build tooling |
| Tailwind CSS | Styling |
| Node.js | Backend runtime |
| Prisma | Database ORM |
| SQLite | Database |
| Vitest | Testing |
| Zod | Schema validation |
| Lucide | Icons |

## Getting Started

### Prerequisites

Make sure you have installed:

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

### Environment Configuration

Create your environment file using the provided example:

```bash
cp .env.example .env
```

On Windows PowerShell, you can use:

```powershell
Copy-Item .env.example .env
```

Configure the required environment variables before starting the application.

### Database Setup

Generate the Prisma client:

```bash
npx prisma generate
```

Apply database migrations:

```bash
npx prisma migrate deploy
```

### Development

Start the frontend and backend development servers:

```bash
npm run dev
```

The application will be available at:

- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:3001

### Production Build

Build the application:

```bash
npm run build
```

### Running Tests

Execute the automated test suite:

```bash
npm test
```

## Project Structure

```text
Deskflow/
├── client/
│   └── src/
│       ├── components/
│       ├── context/
│       ├── lib/
│       ├── pages/
│       └── test/
├── server/
│   ├── src/
│   │   ├── lib/
│   │   └── routes/
│   └── tests/
├── shared/
├── prisma/
│   ├── migrations/
│   └── schema.prisma
├── .env.example
├── package.json
├── tsconfig.json
├── vite.config.ts
└── vitest.config.ts
```

## Testing

Deskflow includes automated tests using Vitest.

The initial test suite covers:

- Application UI interactions
- Task form validation and submission
- Global search functionality
- Server API behaviour
- Shared schema validation
- Date utilities

Run the tests with:

```bash
npm test
```

## Screenshots

Screenshots of Deskflow will be added here.

<!-- Add screenshots here -->

## Development Status

Deskflow is currently under active development.

Features and implementation details may change as the project evolves.

## Contributing

Contributions, suggestions, and bug reports are welcome.

If you find an issue, please open a GitHub issue with enough information to reproduce it.

## License

See the repository's LICENSE file for licensing information.

---

**Deskflow**  
Built by [Sam3360](https://github.com/Sam3360).
