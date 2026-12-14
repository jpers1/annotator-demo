import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type {
  AnnotationDocument,
  CircleNode,
  GroupNode,
  Node,
  PolygonNode,
  RectangleNode,
} from '../src/domain/types';

/** Path to the shared contract fixture (repo root /contracts/...). */
const FIXTURE_PATH = fileURLToPath(
  new URL('../../contracts/examples/document-v1.json', import.meta.url),
);

/** Load a fresh copy of the shared v1 fixture document. */
export function loadFixture(): AnnotationDocument {
  return JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as AnnotationDocument;
}

/** Deep-freeze a JSON-compatible value (used to prove commands never mutate). */
export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

/** A valid empty 640x480 document for command tests. */
export function emptyDocument(): AnnotationDocument {
  return {
    schemaVersion: 1,
    imageId: '00000000-0000-4000-8000-000000000001',
    imageWidth: 640,
    imageHeight: 480,
    nodes: [],
  };
}

/**
 * Typed accessors for the shared fixture's fixed node positions
 * (contracts/examples/document-v1.json). The fixture is static; these make
 * index-based test mutation type-safe instead of relying on `!`.
 */
export const FIXTURE_INDEX = {
  subjectGroup: 0,
  bodyRect: 1,
  detailsGroup: 2,
  regionACircle: 3,
  regionBPolygon: 4,
} as const;

function nodeAt<T extends Node>(doc: AnnotationDocument, index: number): T {
  const node = doc.nodes[index];
  if (node === undefined) throw new Error(`fixture node index ${index} out of range`);
  return node as T;
}

/** Fixture node 0: the root group "Subject". */
export const subjectGroup = (d: AnnotationDocument): GroupNode =>
  nodeAt<GroupNode>(d, FIXTURE_INDEX.subjectGroup);

/** Fixture node 1: the rectangle "Body" inside Subject. */
export const bodyRect = (d: AnnotationDocument): RectangleNode =>
  nodeAt<RectangleNode>(d, FIXTURE_INDEX.bodyRect);

/** Fixture node 2: the nested group "Details" inside Subject. */
export const detailsGroup = (d: AnnotationDocument): GroupNode =>
  nodeAt<GroupNode>(d, FIXTURE_INDEX.detailsGroup);

/** Fixture node 3: the circle "Region A" inside Details. */
export const regionACircle = (d: AnnotationDocument): CircleNode =>
  nodeAt<CircleNode>(d, FIXTURE_INDEX.regionACircle);

/** Fixture node 4: the polygon "Region B" inside Details. */
export const regionBPolygon = (d: AnnotationDocument): PolygonNode =>
  nodeAt<PolygonNode>(d, FIXTURE_INDEX.regionBPolygon);

/**
 * Intentionally construct a node that violates the v1 contract. TypeScript
 * cannot express invalid documents, so tests need this cast to feed the
 * validator bad data.
 */
export function asInvalidNode(node: unknown): Node {
  return node as Node;
}
