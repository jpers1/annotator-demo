/**
 * Generic bounded undo/redo over plain immutable snapshots (past/present/future).
 *
 * Contract (DATA_MODEL.md "Editor state and history"):
 *   - at least 50 committed edits are retained (default cap 100),
 *   - committing a snapshot identical by reference to the present is a no-op
 *     (commands return the same document reference for no-ops),
 *   - a new commit after undo invalidates the redo tail,
 *   - when the past is full the oldest snapshot is dropped (bounded memory).
 *
 * Pure state machine: no document-specific knowledge, no renderer imports.
 */

export const DEFAULT_HISTORY_LIMIT = 100;
export const MIN_HISTORY_LIMIT = 50;

export class BoundedHistory<T> {
  private past: T[] = [];
  private present: T;
  private future: T[] = [];

  constructor(
    initial: T,
    private readonly limit: number = DEFAULT_HISTORY_LIMIT,
  ) {
    if (!Number.isInteger(limit) || limit < 1) {
      throw new RangeError(`history limit must be a positive integer, got ${limit}`);
    }
    this.present = initial;
  }

  getPresent(): T {
    return this.present;
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  pastSize(): number {
    return this.past.length;
  }

  futureSize(): number {
    return this.future.length;
  }

  /**
   * Commit a new present state. Returns true when an entry was added,
   * false for a no-op (next === present by reference).
   */
  commit(next: T): boolean {
    if (next === this.present) return false;
    this.past.push(this.present);
    if (this.past.length > this.limit) this.past.shift();
    this.present = next;
    this.future = [];
    return true;
  }

  /** Move one step back; returns the restored present or null when at the start. */
  undo(): T | null {
    const previous = this.past.pop();
    if (previous === undefined) return null;
    this.future.push(this.present);
    this.present = previous;
    return this.present;
  }

  /** Move one step forward; returns the restored present or null when at the end. */
  redo(): T | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(this.present);
    this.present = next;
    return this.present;
  }

  /** Replace the whole line (e.g. opening a new document after dirty handling). */
  reset(initial: T): void {
    this.past = [];
    this.present = initial;
    this.future = [];
  }
}
