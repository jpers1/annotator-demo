import { describe, expect, it } from 'vitest';
import { createShape } from '../../src/domain/commands';
import { BoundedHistory } from '../../src/domain/history';
import type { AnnotationDocument } from '../../src/domain/types';
import { emptyDocument } from '../helpers';

let shapeCounter = 0;
function nextShape(doc: AnnotationDocument): AnnotationDocument {
  shapeCounter += 1;
  const result = createShape(doc, {
    kind: 'rectangle',
    geometry: { x: (shapeCounter * 4) % 600, y: (shapeCounter * 3) % 440, width: 10, height: 10 },
    name: `shape ${shapeCounter}`,
  });
  if (!result.ok) throw new Error(`createShape failed: ${result.error}`);
  return result.document;
}

describe('BoundedHistory', () => {
  it('starts with the initial snapshot and nothing to undo/redo', () => {
    const h = new BoundedHistory('a');
    expect(h.getPresent()).toBe('a');
    expect(h.canUndo()).toBe(false);
    expect(h.canRedo()).toBe(false);
    expect(h.undo()).toBeNull();
    expect(h.redo()).toBeNull();
  });

  it('commits, undoes and redos snapshots', () => {
    const h = new BoundedHistory('a');
    expect(h.commit('b')).toBe(true);
    expect(h.commit('c')).toBe(true);
    expect(h.getPresent()).toBe('c');
    expect(h.canUndo()).toBe(true);
    expect(h.undo()).toBe('b');
    expect(h.getPresent()).toBe('b');
    expect(h.canRedo()).toBe(true);
    expect(h.redo()).toBe('c');
    expect(h.getPresent()).toBe('c');
    expect(h.canRedo()).toBe(false);
    expect(h.redo()).toBeNull();
  });

  it('treats committing the present reference as a no-op', () => {
    const doc = emptyDocument();
    const h = new BoundedHistory(doc);
    expect(h.commit(doc)).toBe(false);
    expect(h.pastSize()).toBe(0);
    expect(h.canUndo()).toBe(false);
  });

  it('invalidates the redo tail after a new commit following undo', () => {
    const h = new BoundedHistory('a');
    h.commit('b');
    h.commit('c');
    h.undo(); // present b, future [c]
    expect(h.canRedo()).toBe(true);
    expect(h.commit('d')).toBe(true);
    expect(h.canRedo()).toBe(false);
    expect(h.futureSize()).toBe(0);
    expect(h.getPresent()).toBe('d');
  });

  it('retains at least 50 committed edits (default limit) and undoes all of them', () => {
    const h = new BoundedHistory(emptyDocument());
    for (let i = 0; i < 60; i += 1) {
      expect(h.commit(nextShape(h.getPresent()))).toBe(true);
    }
    expect(h.pastSize()).toBe(60);
    for (let i = 0; i < 60; i += 1) {
      const restored = h.undo();
      expect(restored).not.toBeNull();
    }
    expect(h.getPresent().nodes).toHaveLength(0);
    expect(h.canUndo()).toBe(false);
    // Full redo walk forward.
    for (let i = 0; i < 60; i += 1) {
      expect(h.redo()).not.toBeNull();
    }
    expect(h.getPresent().nodes).toHaveLength(60);
  });

  it('bounds memory: oldest snapshots drop past the limit', () => {
    const h = new BoundedHistory('s0', 3);
    h.commit('s1');
    h.commit('s2');
    h.commit('s3');
    h.commit('s4'); // past now [s2, s3, s4]
    expect(h.pastSize()).toBe(3);
    expect(h.undo()).toBe('s3');
    expect(h.undo()).toBe('s2');
    expect(h.undo()).toBe('s1');
    expect(h.undo()).toBeNull(); // s0 was dropped
  });

  it('keeps snapshots independent (past states are not aliased by later commits)', () => {
    const doc0 = emptyDocument();
    const h = new BoundedHistory(doc0);
    const doc1 = nextShape(doc0);
    const doc2 = nextShape(doc1);
    h.commit(doc1);
    h.commit(doc2);
    h.undo();
    expect(h.getPresent()).toBe(doc1);
    h.undo();
    expect(h.getPresent()).toBe(doc0);
    expect(doc0.nodes).toHaveLength(0); // still pristine
    expect(doc1.nodes).toHaveLength(1);
    expect(doc2.nodes).toHaveLength(2);
  });

  it('reset replaces the whole line', () => {
    const h = new BoundedHistory('a');
    h.commit('b');
    h.undo();
    h.reset('z');
    expect(h.getPresent()).toBe('z');
    expect(h.canUndo()).toBe(false);
    expect(h.canRedo()).toBe(false);
  });

  it('rejects an invalid limit', () => {
    expect(() => new BoundedHistory('a', 0)).toThrow(RangeError);
    expect(() => new BoundedHistory('a', -5)).toThrow(RangeError);
    expect(() => new BoundedHistory('a', 1.5)).toThrow(RangeError);
  });
});
