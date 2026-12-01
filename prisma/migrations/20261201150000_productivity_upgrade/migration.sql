-- AddColumn: personalisation preferences
ALTER TABLE "UserProfile" ADD COLUMN "dateFormat" TEXT NOT NULL DEFAULT 'MMM_D';
ALTER TABLE "UserProfile" ADD COLUMN "defaultTaskPriority" TEXT NOT NULL DEFAULT 'MEDIUM';
ALTER TABLE "UserProfile" ADD COLUMN "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "UserProfile" ADD COLUMN "notifyDueSoon" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "UserProfile" ADD COLUMN "notifyOverdue" BOOLEAN NOT NULL DEFAULT true;

-- AddColumn: task recurrence and archiving
ALTER TABLE "Task" ADD COLUMN "recurrence" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "Task" ADD COLUMN "seriesId" TEXT;
ALTER TABLE "Task" ADD COLUMN "archived" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Task_workspaceId_archived_idx" ON "Task"("workspaceId", "archived");
CREATE INDEX "Task_seriesId_dueDate_idx" ON "Task"("seriesId", "dueDate");

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL DEFAULT '',
    "entityType" TEXT NOT NULL DEFAULT 'TASK',
    "entityId" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Notification_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Notification_dedupeKey_key" ON "Notification"("dedupeKey");
CREATE INDEX "Notification_workspaceId_read_idx" ON "Notification"("workspaceId", "read");
CREATE INDEX "Notification_workspaceId_createdAt_idx" ON "Notification"("workspaceId", "createdAt");
