import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Calendar,
  CheckSquare,
  Edit3,
  GripVertical,
  Plus,
  Trash2,
} from 'lucide-react';
import { formatDisplayDate, isOverdue } from '@shared/dates';
import type { Task, TaskStatus } from '@shared/types';
import {
  KANBAN_COLUMNS,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
} from '@/lib/constants';
import { Badge } from '@/components/ui/Badge';

interface KanbanBoardProps {
  tasks: Task[];
  /** Persists a column's full order after a move (the moved task is last in its new column). */
  onReorderTasks: (
    taskId: string,
    nextStatus: TaskStatus,
    orderedIds: string[]
  ) => Promise<void>;
  onAddTaskInColumn: (status: TaskStatus) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
}

function KanbanCard({
  task,
  onEditTask,
  onDeleteTask,
  onMoveTask,
  isOverlay = false,
}: {
  task: Task;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onMoveTask: (taskId: string, nextStatus: TaskStatus) => void;
  isOverlay?: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id, data: { status: task.status } });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const overdue = isOverdue(task.dueDate, task.status);
  const completedSubs = task.subtasks.filter((s) => s.completed).length;
  const prioMeta = TASK_PRIORITY_META[task.priority];

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={isOverlay ? undefined : style}
      className={`group rounded-xl bg-surface border border-border hover:border-border-strong p-3.5 transition-shadow ${
        isDragging ? 'opacity-40' : ''
      } ${isOverlay ? 'shadow-df-lg border-accent/50 rotate-[1deg]' : 'shadow-df-sm'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <button
            type="button"
            {...(isOverlay ? {} : attributes)}
            {...(isOverlay ? {} : listeners)}
            aria-label={`Drag ${task.title}`}
            className="mt-0.5 text-text-muted hover:text-text-primary cursor-grab active:cursor-grabbing shrink-0 touch-none"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onEditTask(task)}
            className={`text-left text-xs font-medium leading-snug hover:text-accent transition-colors line-clamp-2 ${
              task.status === 'DONE'
                ? 'line-through text-text-muted'
                : 'text-text-primary'
            }`}
          >
            {task.title}
          </button>
        </div>

        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
          <button
            type="button"
            onClick={() => onEditTask(task)}
            aria-label={`Edit ${task.title}`}
            className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-hover"
          >
            <Edit3 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteTask(task)}
            aria-label={`Delete ${task.title}`}
            className="p-1 rounded text-text-muted hover:text-rose-400 hover:bg-hover"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Metadata pills */}
      <div className="flex flex-wrap items-center gap-1.5 mt-3">
        <Badge className={prioMeta.badgeClass}>{prioMeta.label}</Badge>

        {task.project && (
          <Badge className="bg-elevated text-text-secondary border-border max-w-[130px]">
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: task.project.color }}
            />
            <span className="truncate">{task.project.name}</span>
          </Badge>
        )}

        {task.dueDate && (
          <span
            className={`inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded ${
              overdue
                ? 'text-rose-400 bg-rose-500/10 font-medium'
                : 'text-text-secondary'
            }`}
          >
            <Calendar className="w-3 h-3" />
            {formatDisplayDate(task.dueDate)}
          </span>
        )}

        {task.subtasks.length > 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] text-text-muted ml-auto">
            <CheckSquare className="w-3 h-3" />
            {completedSubs}/{task.subtasks.length}
          </span>
        )}
      </div>

      {/* Keyboard-accessible column move selector */}
      <div className="mt-2.5 pt-2 border-t border-border/60 flex items-center justify-between gap-2">
        <span className="text-[10px] text-text-muted truncate">
          {task.tags.slice(0, 2).map((t) => `#${t}`).join(' ')}
        </span>
        <select
          aria-label={`Move ${task.title} to column`}
          value={task.status}
          onChange={(e) => onMoveTask(task.id, e.target.value as TaskStatus)}
          className="h-6 px-1.5 rounded bg-elevated border border-border text-[10px] text-text-secondary hover:text-text-primary focus:border-accent focus:outline-none"
        >
          {KANBAN_COLUMNS.map((col) => (
            <option key={col} value={col}>
              {TASK_STATUS_META[col].label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function KanbanColumn({
  status,
  tasks,
  onAddTaskInColumn,
  onEditTask,
  onDeleteTask,
  onMoveTask,
}: {
  status: TaskStatus;
  tasks: Task[];
  onAddTaskInColumn: (status: TaskStatus) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onMoveTask: (taskId: string, nextStatus: TaskStatus) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${status}` });
  const meta = TASK_STATUS_META[status];

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col rounded-xl border bg-sidebar/60 min-h-[420px] transition-colors ${
        isOver ? 'border-accent bg-accent-soft/20' : 'border-border'
      }`}
    >
      <div className="flex items-center justify-between px-3.5 py-3 border-b border-border">
        <div className="flex items-center gap-2">
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: meta.dotColor }}
          />
          <h3 className="text-xs font-semibold text-text-primary">{meta.label}</h3>
          <span className="text-[11px] text-text-muted bg-elevated px-1.5 py-0.5 rounded-md font-mono">
            {tasks.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onAddTaskInColumn(status)}
          aria-label={`Add task to ${meta.label}`}
          className="p-1 rounded-md text-text-secondary hover:text-text-primary hover:bg-hover transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="flex-1 p-2.5 space-y-2.5 overflow-y-auto">
          {tasks.length === 0 ? (
            <div className="h-24 rounded-lg border border-dashed border-border flex items-center justify-center text-[11px] text-text-muted px-3 text-center">
              Drop tasks here or click + to add
            </div>
          ) : (
            tasks.map((task) => (
              <KanbanCard
                key={task.id}
                task={task}
                onEditTask={onEditTask}
                onDeleteTask={onDeleteTask}
                onMoveTask={onMoveTask}
              />
            ))
          )}
        </div>
      </SortableContext>
    </div>
  );
}

export function KanbanBoard({
  tasks,
  onReorderTasks,
  onAddTaskInColumn,
  onEditTask,
  onDeleteTask,
}: KanbanBoardProps) {
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const grouped = useMemo(() => {
    const map: Record<TaskStatus, Task[]> = {
      BACKLOG: [],
      TODO: [],
      IN_PROGRESS: [],
      DONE: [],
      CANCELLED: [],
    };
    for (const t of tasks) {
      if (map[t.status]) map[t.status].push(t);
    }
    return map;
  }, [tasks]);

  const activeTask = useMemo(
    () => tasks.find((t) => t.id === activeTaskId) ?? null,
    [tasks, activeTaskId]
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveTaskId(String(event.active.id));
  };

  /**
   * Inserts the moved task at the end of the target column and returns the
   * resulting id order. Used by the keyboard/select path, which has no pointer
   * position to derive an index from.
   */
  const moveToColumnEnd = (taskId: string, targetStatus: TaskStatus) => {
    const moved = tasks.find((t) => t.id === taskId);
    if (!moved) return null;
    const orderedIds = [
      ...grouped[targetStatus].filter((t) => t.id !== taskId).map((t) => t.id),
      taskId,
    ];
    return { moved, orderedIds };
  };

  const handleKeyboardMove = (taskId: string, targetStatus: TaskStatus) => {
    const next = moveToColumnEnd(taskId, targetStatus);
    if (!next) return;
    void onReorderTasks(taskId, targetStatus, next.orderedIds);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTaskId(null);
    if (!over) return;

    const draggedTask = tasks.find((t) => t.id === String(active.id));
    if (!draggedTask) return;

    const overId = String(over.id);
    if (overId === draggedTask.id) return;

    let targetStatus: TaskStatus;
    let targetColumn: Task[];

    if (overId.startsWith('col:')) {
      targetStatus = overId.replace('col:', '') as TaskStatus;
      targetColumn = grouped[targetStatus].filter((t) => t.id !== draggedTask.id);
    } else {
      const overTask = tasks.find((t) => t.id === overId);
      if (!overTask) return;
      targetStatus = overTask.status;
      targetColumn = grouped[targetStatus].filter((t) => t.id !== draggedTask.id);
      const overIndex = targetColumn.findIndex((t) => t.id === overTask.id);
      targetColumn.splice(overIndex === -1 ? targetColumn.length : overIndex, 0, draggedTask);
    }

    if (!targetColumn.some((t) => t.id === draggedTask.id)) {
      targetColumn.push(draggedTask);
    }

    const orderedIds = targetColumn.map((t) => t.id);
    const currentIds = grouped[targetStatus].map((t) => t.id);
    if (
      targetStatus === draggedTask.status &&
      orderedIds.join('|') === currentIds.join('|')
    ) {
      return;
    }

    await onReorderTasks(draggedTask.id, targetStatus, orderedIds);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {KANBAN_COLUMNS.map((status) => (
          <KanbanColumn
            key={status}
            status={status}
            tasks={grouped[status]}
            onAddTaskInColumn={onAddTaskInColumn}
            onEditTask={onEditTask}
            onDeleteTask={onDeleteTask}
            onMoveTask={handleKeyboardMove}
          />
        ))}
      </div>

      <DragOverlay>
        {activeTask ? (
          <KanbanCard
            task={activeTask}
            onEditTask={onEditTask}
            onDeleteTask={onDeleteTask}
            onMoveTask={handleKeyboardMove}
            isOverlay
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
