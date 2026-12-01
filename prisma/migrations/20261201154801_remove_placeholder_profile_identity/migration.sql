-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_UserProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "role" TEXT NOT NULL DEFAULT 'Workspace Owner',
    "avatarColor" TEXT NOT NULL DEFAULT '#8B7CFF',
    "theme" TEXT NOT NULL DEFAULT 'dark',
    "accentColor" TEXT NOT NULL DEFAULT '#8B7CFF',
    "sidebarCollapsed" BOOLEAN NOT NULL DEFAULT false,
    "dateFormat" TEXT NOT NULL DEFAULT 'MMM_D',
    "defaultTaskPriority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "notifyDueSoon" BOOLEAN NOT NULL DEFAULT true,
    "notifyOverdue" BOOLEAN NOT NULL DEFAULT true,
    "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
    "onboardingDismissed" BOOLEAN NOT NULL DEFAULT false,
    "activeWorkspaceId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_UserProfile" ("accentColor", "activeWorkspaceId", "avatarColor", "createdAt", "dateFormat", "defaultTaskPriority", "email", "id", "name", "notificationsEnabled", "notifyDueSoon", "notifyOverdue", "onboardingCompleted", "onboardingDismissed", "role", "sidebarCollapsed", "theme", "updatedAt") SELECT "accentColor", "activeWorkspaceId", "avatarColor", "createdAt", "dateFormat", "defaultTaskPriority", "email", "id", "name", "notificationsEnabled", "notifyDueSoon", "notifyOverdue", "onboardingCompleted", "onboardingDismissed", "role", "sidebarCollapsed", "theme", "updatedAt" FROM "UserProfile";
DROP TABLE "UserProfile";
ALTER TABLE "new_UserProfile" RENAME TO "UserProfile";

-- Clear the previously seeded placeholder identity so first-run onboarding asks
-- for the real details. Only the exact seeded pair is touched, so any name or
-- email the user has edited is preserved.
UPDATE "UserProfile"
SET "name" = '', "email" = ''
WHERE "name" = 'Alex Morgan' AND "email" = 'alex@deskflow.local';

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
