import { describe, expect, it } from 'vitest';
import {
  LAB_PAPER_PALETTE,
  MODERN_DARK_PALETTE,
  PRESENTATION_PALETTE,
} from '../domain/examples';

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const channels = [0, 2, 4].map((offset) => parseInt(clean.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((c) =>
    c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

describe('DESIGN_TOKENS.md WCAG Contrast Verification', () => {
  it('All UI text/background pairs meet WCAG AA (4.5:1)', () => {
    const pairs: Array<[string, string, string]> = [
      ['dark-text-primary', '#F8FAFC', '#0A0F1C'],
      ['dark-text-surface', '#F8FAFC', '#111827'],
      ['dark-text-muted', '#94A3B8', '#111827'],
      ['dark-accent-text', '#4F8BFF', '#0A0F1C'],
      ['dark-accent-surface', '#4F8BFF', '#111827'],
      ['dark-accent-button', '#0A0F1C', '#4F8BFF'],
      ['dark-success-text', '#4ADE80', '#111827'],
      ['dark-warning-text', '#FBBF24', '#111827'],
      ['dark-error-text', '#F87171', '#111827'],
      ['light-text-primary', '#0F172A', '#F7F9FC'],
      ['light-text-surface', '#0F172A', '#FFFFFF'],
      ['light-text-muted', '#475569', '#FFFFFF'],
      ['light-accent-text', '#2563EB', '#F7F9FC'],
      ['light-accent-button', '#FFFFFF', '#2563EB'],
      ['light-success-text', '#15803D', '#FFFFFF'],
      ['light-warning-text', '#B45309', '#FFFFFF'],
      ['light-error-text', '#B91C1C', '#FFFFFF'],
    ];
    for (const [name, fg, bg] of pairs) {
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${name} (${fg} on ${bg}) contrast=${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it('All 8-color series palettes meet >= 3.0:1 against their chart preset background', () => {
    for (const color of LAB_PAPER_PALETTE) {
      expect(contrastRatio(color, '#FFFFFF')).toBeGreaterThanOrEqual(3.0);
    }
    for (const color of MODERN_DARK_PALETTE) {
      expect(contrastRatio(color, '#0F172A')).toBeGreaterThanOrEqual(3.0);
    }
    for (const color of PRESENTATION_PALETTE) {
      expect(contrastRatio(color, '#FFFFFF')).toBeGreaterThanOrEqual(3.0);
    }
  });
});
