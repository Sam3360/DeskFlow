import { describe, expect, it } from 'vitest';
import {
  backupPayloadSchema,
  createEventSchema,
  createProjectSchema,
  createTaskSchema,
} from './schemas.js';

describe('shared/schemas validation', () => {
  it('validates a proper task payload and rejects empty titles', () => {
    const valid = createTaskSchema.safeParse({
      title: 'Ship release',
      priority: 'HIGH',
      dueDate: '2026-12-10',
      dueTime: '14:30',
    });
    expect(valid.success).toBe(true);

    const emptyTitle = createTaskSchema.safeParse({ title: '   ' });
    expect(emptyTitle.success).toBe(false);

    const badDate = createTaskSchema.safeParse({
      title: 'Valid',
      dueDate: '12/10/2026',
    });
    expect(badDate.success).toBe(false);
  });

  it('validates project colors and event dates', () => {
    expect(
      createProjectSchema.safeParse({ name: 'Alpha', color: '#8B7CFF' }).success
    ).toBe(true);
    expect(
      createProjectSchema.safeParse({ name: 'Alpha', color: 'purple' }).success
    ).toBe(false);

    expect(
      createEventSchema.safeParse({ title: 'Sync', date: '2026-12-05' }).success
    ).toBe(true);
    expect(
      createEventSchema.safeParse({ title: 'Sync', date: 'invalid' }).success
    ).toBe(false);
  });

  it('rejects malformed backup payloads', () => {
    const invalid = backupPayloadSchema.safeParse({ app: 'other', version: 1 });
    expect(invalid.success).toBe(false);
  });
});
