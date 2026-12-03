import { describe, expect, it } from 'vitest';
import {
  createBlankProject,
  createFiveSeriesFixture,
  EXAMPLE_REGISTRY,
} from '../domain/examples';
import { parseProjectJson, serializeProject } from '../domain/project';

describe('Project Schema Roundtrip & Rejection Tests', () => {
  it('Round-trips all 3 bundled examples + 5-series fixture deep-equal', () => {
    const projects = [
      EXAMPLE_REGISTRY.calibration.buildProject('2026-12-03T10:00:00.000Z'),
      EXAMPLE_REGISTRY.spring.buildProject('2026-12-03T10:00:00.000Z'),
      EXAMPLE_REGISTRY['iv-noisy'].buildProject('2026-12-03T10:00:00.000Z'),
      createFiveSeriesFixture('2026-12-03T10:00:00.000Z'),
      createBlankProject('2026-12-03T10:00:00.000Z'),
    ];

    for (const proj of projects) {
      const json = serializeProject(proj);
      const parsed = parseProjectJson(json);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.project).toEqual(proj);
      }
    }
  });

  it('Rejects corrupt JSON, future schemaVersion, NaN, and oversized payloads gracefully', () => {
    const badJson = parseProjectJson('{not valid json');
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.code).toBe('invalid-json');

    const base = EXAMPLE_REGISTRY.calibration.buildProject('2026-12-03T10:00:00.000Z');
    const future = JSON.stringify({ ...base, schemaVersion: 99 });
    const futureRes = parseProjectJson(future);
    expect(futureRes.ok).toBe(false);
    if (!futureRes.ok) {
      expect(futureRes.code).toBe('newer-version');
      expect(futureRes.message).toContain('newer Plotevia');
    }

    const oversized = parseProjectJson('{}', 26 * 1024 * 1024);
    expect(oversized.ok).toBe(false);
    if (!oversized.ok) expect(oversized.code).toBe('too-large');

    const withNaN = structuredClone(base);
    withNaN.chart.x.min = Number.NaN;
    expect(() => serializeProject(withNaN)).toThrow();
  });

  it('Rejects invalid manual axis bounds (min >= max, log <= 0)', () => {
    const base = EXAMPLE_REGISTRY.calibration.buildProject('2026-12-03T10:00:00.000Z');
    const badRange = structuredClone(base);
    badRange.chart.x.min = 10;
    badRange.chart.x.max = 5;
    expect(parseProjectJson(JSON.stringify(badRange)).ok).toBe(false);

    const badLog = structuredClone(base);
    badLog.chart.x.scale = 'log';
    badLog.chart.x.min = 0;
    expect(parseProjectJson(JSON.stringify(badLog)).ok).toBe(false);
  });

  it('P0-2: Rejects duplicate series/table IDs and keeps large ~24.9 MB projects serializable and reopenable within 25 MB limit', () => {
    const base = EXAMPLE_REGISTRY.calibration.buildProject('2026-12-03T10:00:00.000Z');
    const dupSeries = structuredClone(base);
    dupSeries.series.push({ ...structuredClone(dupSeries.series[0]!), name: 'Clone' });
    const dupSeriesRes = parseProjectJson(JSON.stringify(dupSeries));
    expect(dupSeriesRes.ok).toBe(false);
    if (!dupSeriesRes.ok) expect(dupSeriesRes.code).toBe('invalid-schema');

    const dupTable = structuredClone(base);
    dupTable.tables.push({ ...structuredClone(dupTable.tables[0]!), name: 'Clone Table' });
    const dupTableRes = parseProjectJson(JSON.stringify(dupTable));
    expect(dupTableRes.ok).toBe(false);
    if (!dupTableRes.ok) expect(dupTableRes.code).toBe('invalid-schema');

    // Construct a project whose pretty-printed JSON > 25 MiB while compact JSON <= 25 MiB
    const largeProj = structuredClone(base);
    const padStr = 'a'.repeat(220);
    largeProj.tables[0]!.rows = Array.from({ length: 98_000 }, (_, i) => [
      String(i).padStart(8, '0'),
      padStr,
      '0.1',
    ]);
    const prettyBytes = new TextEncoder().encode(JSON.stringify(largeProj, null, 2)).byteLength;
    const compactBytes = new TextEncoder().encode(JSON.stringify(largeProj)).byteLength;
    expect(prettyBytes).toBeGreaterThan(25 * 1024 * 1024);
    expect(compactBytes).toBeLessThanOrEqual(25 * 1024 * 1024);

    const saved = serializeProject(largeProj);
    const savedBytes = new TextEncoder().encode(saved).byteLength;
    expect(savedBytes).toBeLessThanOrEqual(25 * 1024 * 1024);

    const reopened = parseProjectJson(saved, savedBytes);
    expect(reopened.ok).toBe(true);

    // Project exceeding 25 MiB even when compact must throw instead of silently producing an unopenable file
    const overMaxProj = structuredClone(base);
    const hugeStr = 'b'.repeat(280);
    overMaxProj.tables[0]!.rows = Array.from({ length: 98_000 }, (_, i) => [
      String(i).padStart(8, '0'),
      hugeStr,
      '0.1',
    ]);
    expect(() => serializeProject(overMaxProj)).toThrow(/exceeds the 25 MB limit/);
  });
});
