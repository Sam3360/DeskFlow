import { z } from 'zod';

export const TaskStatusEnum = z.enum([
  'BACKLOG',
  'TODO',
  'IN_PROGRESS',
  'DONE',
  'CANCELLED',
]);

export const TaskPriorityEnum = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);

export const ProjectStatusEnum = z.enum([
  'ACTIVE',
  'ON_HOLD',
  'COMPLETED',
  'ARCHIVED',
]);

export const ThemeEnum = z.enum(['dark', 'light', 'system']);
export const TaskViewEnum = z.enum(['list', 'grid', 'kanban']);
export const RecurrenceEnum = z.enum(['NONE', 'DAILY', 'WEEKLY', 'MONTHLY']);
export const DateFormatEnum = z.enum(['MMM_D', 'D_MMM', 'ISO', 'WEEKDAY']);

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^\d{2}:\d{2}$/;
const hexColorRegex = /^#[0-9A-Fa-f]{6}$/;

export const optionalDateString = z
  .string()
  .regex(dateRegex, 'Date must be in YYYY-MM-DD format')
  .nullable()
  .optional();

export const optionalTimeString = z
  .string()
  .regex(timeRegex, 'Time must be in HH:mm format')
  .nullable()
  .optional();

export const createTaskSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  projectId: z.string().min(1).nullable().optional(),
  title: z.string().trim().min(1, 'Task title is required').max(240),
  description: z.string().max(10000).optional().default(''),
  status: TaskStatusEnum.optional().default('TODO'),
  priority: TaskPriorityEnum.optional().default('MEDIUM'),
  dueDate: optionalDateString,
  dueTime: optionalTimeString,
  tags: z.array(z.string().trim().min(1).max(32)).max(15).optional().default([]),
  position: z.number().int().min(0).optional(),
  recurrence: RecurrenceEnum.optional().default('NONE'),
  subtasks: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        completed: z.boolean().optional().default(false),
      })
    )
    .max(50)
    .optional(),
});

export const updateTaskSchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  title: z.string().trim().min(1, 'Task title is required').max(240).optional(),
  description: z.string().max(10000).optional(),
  status: TaskStatusEnum.optional(),
  priority: TaskPriorityEnum.optional(),
  dueDate: optionalDateString,
  dueTime: optionalTimeString,
  tags: z.array(z.string().trim().min(1).max(32)).max(15).optional(),
  position: z.number().int().min(0).optional(),
  recurrence: RecurrenceEnum.optional(),
  archived: z.boolean().optional(),
});

export const bulkUpdateTasksSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, 'Select at least one task').max(200),
  status: TaskStatusEnum.optional(),
  priority: TaskPriorityEnum.optional(),
  projectId: z.string().min(1).nullable().optional(),
  delete: z.boolean().optional(),
});

export const reorderTasksSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  status: TaskStatusEnum,
  orderedIds: z
    .array(z.string().min(1))
    .min(1, 'At least one task is required to reorder')
    .max(500),
});

export const createSubtaskSchema = z.object({
  title: z.string().trim().min(1, 'Subtask title is required').max(200),
  completed: z.boolean().optional().default(false),
});

export const updateSubtaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  completed: z.boolean().optional(),
  position: z.number().int().min(0).optional(),
});

export const createProjectSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  name: z.string().trim().min(1, 'Project name is required').max(120),
  description: z.string().max(5000).optional().default(''),
  color: z.string().regex(hexColorRegex, 'Invalid hex color').optional().default('#8B7CFF'),
  icon: z.string().trim().min(1).max(40).optional().default('folder'),
  status: ProjectStatusEnum.optional().default('ACTIVE'),
  startDate: optionalDateString,
  targetDate: optionalDateString,
});

export const updateProjectSchema = createProjectSchema.partial();

export const createNoteFolderSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  name: z.string().trim().min(1, 'Folder name is required').max(80),
  color: z.string().regex(hexColorRegex).optional().default('#8B7CFF'),
});

export const updateNoteFolderSchema = createNoteFolderSchema.partial();

export const createNoteSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  folderId: z.string().min(1).nullable().optional(),
  projectId: z.string().min(1).nullable().optional(),
  title: z.string().trim().min(1, 'Note title is required').max(240),
  content: z.record(z.unknown()).optional().default({ type: 'doc', content: [{ type: 'paragraph' }] }),
  plainText: z.string().max(200000).optional().default(''),
  tags: z.array(z.string().trim().min(1).max(32)).max(15).optional().default([]),
  pinned: z.boolean().optional().default(false),
  archived: z.boolean().optional().default(false),
});

export const updateNoteSchema = createNoteSchema.partial();

export const createEventSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  projectId: z.string().min(1).nullable().optional(),
  title: z.string().trim().min(1, 'Event title is required').max(200),
  description: z.string().max(5000).optional().default(''),
  date: z.string().regex(dateRegex, 'Event date must be YYYY-MM-DD'),
  startTime: optionalTimeString,
  endTime: optionalTimeString,
  allDay: z.boolean().optional().default(false),
  color: z.string().regex(hexColorRegex).optional().default('#8B7CFF'),
  location: z.string().max(200).optional().default(''),
});

export const updateEventSchema = createEventSchema.partial();

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  email: z
    .string()
    .trim()
    .max(150)
    .optional()
    .refine(
      (value) =>
        value === undefined ||
        value === '' ||
        z.string().email().safeParse(value).success,
      { message: 'Valid email required' }
    ),
  role: z.string().trim().max(100).optional(),
  avatarColor: z.string().regex(hexColorRegex).optional(),
  theme: ThemeEnum.optional(),
  accentColor: z.string().regex(hexColorRegex).optional(),
  sidebarCollapsed: z.boolean().optional(),
  dateFormat: DateFormatEnum.optional(),
  defaultTaskPriority: TaskPriorityEnum.optional(),
  notificationsEnabled: z.boolean().optional(),
  notifyDueSoon: z.boolean().optional(),
  notifyOverdue: z.boolean().optional(),
  onboardingCompleted: z.boolean().optional(),
  onboardingDismissed: z.boolean().optional(),
  activeWorkspaceId: z.string().min(1).nullable().optional(),
});

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1, 'Workspace name is required').max(80),
  description: z.string().max(500).optional().default(''),
  icon: z.string().trim().min(1).max(40).optional().default('layers'),
  color: z.string().regex(hexColorRegex).optional().default('#8B7CFF'),
  defaultTaskView: TaskViewEnum.optional().default('list'),
  weekStartsOn: z.number().int().min(0).max(1).optional().default(1),
});

export const updateWorkspaceSchema = createWorkspaceSchema.partial();

export const backupPayloadSchema = z.object({
  version: z.number().int().positive(),
  exportedAt: z.string(),
  app: z.literal('deskflow'),
  profile: z.object({
    name: z.string(),
    email: z.string().max(150),
    role: z.string(),
    avatarColor: z.string().regex(hexColorRegex),
    theme: ThemeEnum,
    accentColor: z.string().regex(hexColorRegex),
    sidebarCollapsed: z.boolean(),
    dateFormat: DateFormatEnum.optional(),
    defaultTaskPriority: TaskPriorityEnum.optional(),
    notificationsEnabled: z.boolean().optional(),
    notifyDueSoon: z.boolean().optional(),
    notifyOverdue: z.boolean().optional(),
  }),
  workspace: z.object({
    name: z.string().min(1),
    description: z.string(),
    icon: z.string(),
    color: z.string().regex(hexColorRegex),
    defaultTaskView: TaskViewEnum,
    weekStartsOn: z.number().int().min(0).max(1),
  }),
  projects: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      description: z.string(),
      color: z.string().regex(hexColorRegex),
      icon: z.string(),
      status: ProjectStatusEnum,
      startDate: z.string().regex(dateRegex).nullable(),
      targetDate: z.string().regex(dateRegex).nullable(),
      isSample: z.boolean().optional().default(false),
      createdAt: z.string().optional(),
      updatedAt: z.string().optional(),
    })
  ),
  tasks: z.array(
    z.object({
      id: z.string().min(1),
      projectId: z.string().nullable(),
      title: z.string().min(1),
      description: z.string(),
      status: TaskStatusEnum,
      priority: TaskPriorityEnum,
      dueDate: z.string().regex(dateRegex).nullable(),
      dueTime: z.string().regex(timeRegex).nullable(),
      tags: z.array(z.string()),
      position: z.number().int().min(0),
      recurrence: RecurrenceEnum.optional().default('NONE'),
      completedAt: z.string().nullable(),
      isSample: z.boolean().optional().default(false),
      createdAt: z.string().optional(),
      updatedAt: z.string().optional(),
      subtasks: z
        .array(
          z.object({
            id: z.string().min(1),
            title: z.string().min(1),
            completed: z.boolean(),
            position: z.number().int().min(0),
          })
        )
        .optional()
        .default([]),
    })
  ),
  noteFolders: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        color: z.string().regex(hexColorRegex),
      })
    )
    .optional()
    .default([]),
  notes: z.array(
    z.object({
      id: z.string().min(1),
      folderId: z.string().nullable(),
      projectId: z.string().nullable(),
      title: z.string().min(1),
      content: z.record(z.unknown()),
      plainText: z.string(),
      tags: z.array(z.string()),
      pinned: z.boolean(),
      archived: z.boolean(),
      isSample: z.boolean().optional().default(false),
      createdAt: z.string().optional(),
      updatedAt: z.string().optional(),
    })
  ),
  events: z.array(
    z.object({
      id: z.string().min(1),
      projectId: z.string().nullable(),
      title: z.string().min(1),
      description: z.string(),
      date: z.string().regex(dateRegex),
      startTime: z.string().regex(timeRegex).nullable(),
      endTime: z.string().regex(timeRegex).nullable(),
      allDay: z.boolean(),
      color: z.string().regex(hexColorRegex),
      location: z.string(),
      isSample: z.boolean().optional().default(false),
      createdAt: z.string().optional(),
      updatedAt: z.string().optional(),
    })
  ),
});
