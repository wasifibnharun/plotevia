import type { FitKind } from './project';
import type { ValidPoint } from './validation';

export type FitWarningCode =
  | 'constant-y'
  | 'n-equals-p'
  | 'ill-conditioned-warn'
  | 'raw-coefficient-sensitivity'
  | 'r2-out-of-range'
  | 'log-y-omitted-curve';

export interface FitWarning {
  code: FitWarningCode;
  message: string;
}

export type FitFailureReason =
  | 'none-selected'
  | 'insufficient-points'
  | 'insufficient-distinct-x'
  | 'constant-x'
  | 'ill-conditioned'
  | 'numeric-range'
  | 'point-limit-exceeded';

export interface LinearFitSuccess {
  ok: true;
  kind: 'linear';
  n: number;
  distinctX: number;
  xRange: [number, number];
  xMean: number;
  yMean: number;
  slope: number;
  intercept: number;
  r2: number | null;
  r2Reason: string | null;
  seSlope: number | null;
  seIntercept: number | null;
  warnings: FitWarning[];
  predict: (x: number) => number;
}

export interface QuadraticFitSuccess {
  ok: true;
  kind: 'quadratic';
  n: number;
  distinctX: number;
  xRange: [number, number];
  xMean: number;
  sx: number;
  yMean: number;
  // Raw expanded y = a*x^2 + b*x + c (null if unrepresentable overflow)
  a: number | null;
  b: number | null;
  c: number | null;
  // Centered form y = alpha*(x - x0)^2 + beta*(x - x0) + gamma with x0 = xMean
  alpha: number;
  beta: number;
  gamma: number;
  conditionNumber: number;
  r2: number | null;
  r2Reason: string | null;
  seA: number | null;
  seB: number | null;
  seC: number | null;
  warnings: FitWarning[];
  predict: (x: number) => number;
}

export interface FitFailure {
  ok: false;
  kind: FitKind;
  reason: FitFailureReason;
  n: number;
  distinctX: number;
  message: string;
}

export type FitResult = LinearFitSuccess | QuadraticFitSuccess | FitFailure;

/**
 * Corrected two-pass mean (overflow-safe for extreme magnitudes near 1e308).
 */
export function correctedMean(values: number[]): number {
  const n = values.length;
  if (n === 0) return 0;
  const scale = maxAbs(values);
  if (scale === 0) return 0;

  if (scale > 1e150 || scale < 1e-150) {
    let scaledSum = 0;
    for (let i = 0; i < n; i++) {
      scaledSum += values[i]! / scale;
    }
    const scaledMean = scaledSum / n;
    let scaledCorr = 0;
    for (let i = 0; i < n; i++) {
      scaledCorr += values[i]! / scale - scaledMean;
    }
    return (scaledMean + scaledCorr / n) * scale;
  }

  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += values[i]!;
  }
  const m0 = sum / n;
  if (!Number.isFinite(m0)) {
    let scaledSum = 0;
    for (let i = 0; i < n; i++) {
      scaledSum += values[i]! / scale;
    }
    return (scaledSum / n) * scale;
  }
  let corr = 0;
  for (let i = 0; i < n; i++) {
    corr += values[i]! - m0;
  }
  return m0 + corr / n;
}

function safeScaleConvert(
  yScale: number,
  coeff: number,
  xScale: number,
  power: 1 | 2,
): { ok: true; value: number } | { ok: false; kind: 'overflow' | 'underflow' } {
  if (coeff === 0 || yScale === 0) {
    return { ok: true, value: 0 };
  }
  let val: number;
  if (power === 1) {
    val = (yScale / xScale) * coeff;
    if (!Number.isFinite(val) || (val === 0 && Math.abs(coeff) > 1e-12)) {
      val = (yScale * coeff) / xScale;
    }
  } else {
    val = ((yScale / xScale) * coeff) / xScale;
    if (!Number.isFinite(val) || (val === 0 && Math.abs(coeff) > 1e-12)) {
      const sign = Math.sign(yScale) * Math.sign(coeff);
      const logMag = Math.log(Math.abs(yScale)) + Math.log(Math.abs(coeff)) - 2 * Math.log(Math.abs(xScale));
      val = sign * Math.exp(logMag);
    }
  }

  if (!Number.isFinite(val)) {
    return { ok: false, kind: 'overflow' };
  }
  if (Math.abs(coeff) > 1e-12 && val === 0) {
    return { ok: false, kind: 'underflow' };
  }
  return { ok: true, value: Object.is(val, -0) ? 0 : val };
}

function residualL2Norm(residuals: number[]): { maxR: number; scaledNorm: number } {
  const maxR = maxAbs(residuals);
  if (maxR === 0) return { maxR: 0, scaledNorm: 0 };
  let sumSq = 0;
  for (let i = 0; i < residuals.length; i++) {
    const u = residuals[i]! / maxR;
    sumSq += u * u;
  }
  return { maxR, scaledNorm: Math.sqrt(sumSq) };
}

function maxAbs(values: number[]): number {
  let m = 0;
  for (let i = 0; i < values.length; i++) {
    const a = Math.abs(values[i]!);
    if (a > m) m = a;
  }
  return m;
}

function countDistinctX(xs: number[]): number {
  return new Set(xs).size;
}

function minMax(values: number[]): [number, number] {
  let min = values[0]!;
  let max = values[0]!;
  for (let i = 1; i < values.length; i++) {
    const v = values[i]!;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return [min, max];
}

/**
 * Computes scale-free sums of squares / products without squaring huge raw values directly.
 * Returns { sx, sy, sxxScaled, syyScaled, sxyScaled, scaleX, scaleY }.
 */
function scaledCenteredMoments(xs: number[], ys: number[], xMean: number, yMean: number) {
  const n = xs.length;
  const dx = new Array<number>(n);
  const dy = new Array<number>(n);
  let maxDx = 0;
  let maxDy = 0;
  for (let i = 0; i < n; i++) {
    const vx = xs[i]! - xMean;
    const vy = ys[i]! - yMean;
    dx[i] = vx;
    dy[i] = vy;
    const ax = Math.abs(vx);
    const ay = Math.abs(vy);
    if (ax > maxDx) maxDx = ax;
    if (ay > maxDy) maxDy = ay;
  }

  let sxxScaled = 0;
  let syyScaled = 0;
  let sxyScaled = 0;
  for (let i = 0; i < n; i++) {
    const ux = maxDx > 0 ? dx[i]! / maxDx : 0;
    const uy = maxDy > 0 ? dy[i]! / maxDy : 0;
    sxxScaled += ux * ux;
    syyScaled += uy * uy;
    sxyScaled += ux * uy;
  }

  return {
    dx,
    dy,
    maxDx,
    maxDy,
    sxxScaled,
    syyScaled,
    sxyScaled,
    sx: maxDx * Math.sqrt(sxxScaled / n),
    sy: maxDy * Math.sqrt(syyScaled / n),
  };
}

function computeR2(
  yMean: number,
  maxAbsY: number,
  maxDy: number,
  syyScaled: number,
  residuals: number[],
  n: number,
  p: number,
  warnings: FitWarning[],
): { r2: number | null; r2Reason: string | null; sse: number; sst: number; sseOverSst: number } {
  const sy = maxDy * Math.sqrt(syyScaled / n);
  if (maxAbsY === 0 || sy <= 1e-12 * maxAbsY) {
    warnings.push({
      code: 'constant-y',
      message: 'R² undefined (Y is constant)',
    });
    // Still compute SSE safely if needed
    let sseRaw = 0;
    for (let i = 0; i < n; i++) {
      const r = residuals[i]!;
      sseRaw += r * r;
    }
    return {
      r2: null,
      r2Reason: 'R² undefined (Y is constant)',
      sse: sseRaw,
      sst: 0,
      sseOverSst: 0,
    };
  }

  // Scale residuals by maxDy to avoid overflow when computing SSE/SST ratio
  let sseScaled = 0;
  for (let i = 0; i < n; i++) {
    const rScaled = maxDy > 0 ? residuals[i]! / maxDy : 0;
    sseScaled += rScaled * rScaled;
  }

  const sseOverSst = sseScaled / syyScaled;
  let r2 = 1 - sseOverSst;

  if (!Number.isFinite(r2)) {
    warnings.push({
      code: 'r2-out-of-range',
      message: 'R² could not be evaluated finitely; clamped.',
    });
    r2 = 0;
  } else if (r2 < -1e-9 || r2 > 1 + 1e-9) {
    warnings.push({
      code: 'r2-out-of-range',
      message: `Computed R² (${r2.toExponential(3)}) fell outside [0, 1] and was clamped.`,
    });
    r2 = Math.min(1, Math.max(0, r2));
  } else {
    r2 = Math.min(1, Math.max(0, r2));
  }

  if (n === p) {
    r2 = 1;
    warnings.push({
      code: 'n-equals-p',
      message: 'n equals the number of parameters; R² is not informative',
    });
  }

  // Also compute unscaled SSE and SST carefully
  const sst = maxDy * maxDy * syyScaled;
  const sse = maxDy * maxDy * sseScaled;
  void yMean;

  return { r2, r2Reason: null, sse, sst, sseOverSst };
}

export function fitLinearOLS(points: ValidPoint[]): FitResult {
  const n = points.length;
  if (n === 0) {
    return {
      ok: false,
      kind: 'linear',
      reason: 'insufficient-points',
      n: 0,
      distinctX: 0,
      message: 'At least 2 valid points are required for linear regression.',
    };
  }

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const distinctX = countDistinctX(xs);

  if (n < 2) {
    return {
      ok: false,
      kind: 'linear',
      reason: 'insufficient-points',
      n,
      distinctX,
      message: 'At least 2 valid points are required for linear regression.',
    };
  }
  if (distinctX < 2) {
    return {
      ok: false,
      kind: 'linear',
      reason: 'insufficient-distinct-x',
      n,
      distinctX,
      message: 'X values are numerically identical; slope undefined.',
    };
  }

  const xMean = correctedMean(xs);
  const yMean = correctedMean(ys);
  const maxAbsX = maxAbs(xs);
  const maxAbsY = maxAbs(ys);
  const moments = scaledCenteredMoments(xs, ys, xMean, yMean);

  if (moments.sx <= 1e-12 * maxAbsX || moments.maxDx === 0 || moments.sxxScaled === 0) {
    return {
      ok: false,
      kind: 'linear',
      reason: 'constant-x',
      n,
      distinctX,
      message: 'X values are numerically identical; slope undefined.',
    };
  }

  // Scale-free slope: m = (maxDy / maxDx) * (sxyScaled / sxxScaled)
  const ratio = moments.sxyScaled / moments.sxxScaled;
  const slopeConv = safeScaleConvert(moments.maxDy, ratio, moments.maxDx, 1);
  if (!slopeConv.ok) {
    return {
      ok: false,
      kind: 'linear',
      reason: 'numeric-range',
      n,
      distinctX,
      message:
        slopeConv.kind === 'underflow'
          ? 'Linear fit slope underflows representable finite double precision.'
          : 'Linear fit slope overflows representable finite double precision.',
    };
  }
  const slope = slopeConv.value;
  const intercept = yMean - slope * xMean;

  if (!Number.isFinite(intercept)) {
    return {
      ok: false,
      kind: 'linear',
      reason: 'numeric-range',
      n,
      distinctX,
      message: 'Linear fit intercept overflows representable finite double precision.',
    };
  }

  const predict = (x: number): number => yMean + slope * (x - xMean);
  const residuals = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    residuals[i] = ys[i]! - predict(xs[i]!);
  }

  const warnings: FitWarning[] = [];
  const { r2, r2Reason } = computeR2(
    yMean,
    maxAbsY,
    moments.maxDy,
    moments.syyScaled,
    residuals,
    n,
    2,
    warnings,
  );

  // Standard errors (SHOULD S1) computed directly from residuals (never zeroed when R² is undefined)
  let seSlope: number | null = null;
  let seIntercept: number | null = null;
  if (n > 2) {
    const resNorm = residualL2Norm(residuals);
    if (resNorm.maxR === 0 || resNorm.scaledNorm === 0) {
      seSlope = 0;
      seIntercept = 0;
    } else {
      const sFactor = resNorm.scaledNorm / Math.sqrt(n - 2);
      const slopeSeConv = safeScaleConvert(resNorm.maxR, sFactor / Math.sqrt(moments.sxxScaled), moments.maxDx, 1);
      seSlope = slopeSeConv.ok ? slopeSeConv.value : null;

      const xBarOverMaxDx = xMean / moments.maxDx;
      const interceptScale = Math.hypot(1 / Math.sqrt(n), xBarOverMaxDx / Math.sqrt(moments.sxxScaled));
      const candIntercept = resNorm.maxR * sFactor * interceptScale;
      seIntercept = Number.isFinite(candIntercept) ? candIntercept : null;
    }
  }

  return {
    ok: true,
    kind: 'linear',
    n,
    distinctX,
    xRange: minMax(xs),
    xMean,
    yMean,
    slope: Object.is(slope, -0) ? 0 : slope,
    intercept: Object.is(intercept, -0) ? 0 : intercept,
    r2,
    r2Reason,
    seSlope,
    seIntercept,
    warnings,
    predict,
  };
}

/**
 * Householder QR decomposition for an n x 3 matrix A and target vector b.
 * Mutates A and b in place. Returns 3x3 upper triangular R and Q^T b (length n).
 */
function householderQR3(A: number[][], b: number[]): { R: number[][]; qtb: number[] } {
  const n = A.length;
  const cols = 3;

  for (let k = 0; k < cols; k++) {
    let normSq = 0;
    for (let i = k; i < n; i++) {
      const v = A[i]![k]!;
      normSq += v * v;
    }
    const norm = Math.sqrt(normSq);
    if (norm === 0) continue;

    const akk = A[k]![k]!;
    const alpha = akk >= 0 ? -norm : norm;
    const v0 = akk - alpha;

    const v = new Array<number>(n - k);
    v[0] = v0;
    let vNormSq = v0 * v0;
    for (let i = k + 1; i < n; i++) {
      const val = A[i]![k]!;
      v[i - k] = val;
      vNormSq += val * val;
    }
    if (vNormSq === 0) continue;

    // Apply reflector to remaining columns k..cols-1
    for (let j = k; j < cols; j++) {
      let dot = 0;
      for (let i = k; i < n; i++) {
        dot += v[i - k]! * A[i]![j]!;
      }
      const factor = (2 * dot) / vNormSq;
      for (let i = k; i < n; i++) {
        A[i]![j] = A[i]![j]! - factor * v[i - k]!;
      }
    }

    // Apply reflector to b
    let dotB = 0;
    for (let i = k; i < n; i++) {
      dotB += v[i - k]! * b[i]!;
    }
    const factorB = (2 * dotB) / vNormSq;
    for (let i = k; i < n; i++) {
      b[i] = b[i]! - factorB * v[i - k]!;
    }
  }

  const R = [
    [A[0]![0]!, A[0]![1]!, A[0]![2]!],
    [0, A[1]![1]!, A[1]![2]!],
    [0, 0, A[2]![2]!],
  ];
  return { R, qtb: b };
}

function solveUpper3(R: number[][], rhs: number[]): number[] | null {
  const x = [0, 0, 0];
  for (let i = 2; i >= 0; i--) {
    let sum = rhs[i]!;
    for (let j = i + 1; j < 3; j++) {
      sum -= R[i]![j]! * x[j]!;
    }
    const diag = R[i]![i]!;
    if (diag === 0 || !Number.isFinite(diag)) return null;
    const val = sum / diag;
    if (!Number.isFinite(val)) return null;
    x[i] = val;
  }
  return x;
}

function invertUpper3(R: number[][]): number[][] | null {
  const inv = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let col = 0; col < 3; col++) {
    const e = [col === 0 ? 1 : 0, col === 1 ? 1 : 0, col === 2 ? 1 : 0];
    const solved = solveUpper3(R, e);
    if (!solved) return null;
    inv[0]![col] = solved[0]!;
    inv[1]![col] = solved[1]!;
    inv[2]![col] = solved[2]!;
  }
  return inv;
}

function matrix1Norm3(M: number[][]): number {
  let maxCol = 0;
  for (let j = 0; j < 3; j++) {
    const sum = Math.abs(M[0]![j]!) + Math.abs(M[1]![j]!) + Math.abs(M[2]![j]!);
    if (sum > maxCol) maxCol = sum;
  }
  return maxCol;
}

export function fitQuadraticOLS(points: ValidPoint[]): FitResult {
  const n = points.length;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const distinctX = countDistinctX(xs);

  if (n < 3) {
    return {
      ok: false,
      kind: 'quadratic',
      reason: 'insufficient-points',
      n,
      distinctX,
      message: 'At least 3 valid points are required for quadratic regression.',
    };
  }
  if (distinctX < 3) {
    return {
      ok: false,
      kind: 'quadratic',
      reason: 'insufficient-distinct-x',
      n,
      distinctX,
      message: 'At least 3 distinct X values are required for quadratic regression.',
    };
  }

  const xMean = correctedMean(xs);
  const yMean = correctedMean(ys);
  const maxAbsX = maxAbs(xs);
  const maxAbsY = maxAbs(ys);
  const moments = scaledCenteredMoments(xs, ys, xMean, yMean);

  if (moments.sx <= 1e-12 * maxAbsX || moments.sx === 0) {
    return {
      ok: false,
      kind: 'quadratic',
      reason: 'constant-x',
      n,
      distinctX,
      message: 'X values have insufficient spread for quadratic regression.',
    };
  }

  const sx = moments.sx;
  // Scale y by yScale so Householder QR operates on O(1) values even for huge/tiny Y
  const yScale = moments.maxDy > 0 ? moments.maxDy : maxAbsY > 0 ? maxAbsY : 1;

  const A = new Array<number[]>(n);
  const bVec = new Array<number>(n);
  const ts = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const t = (xs[i]! - xMean) / sx;
    ts[i] = t;
    A[i] = [1, t, t * t];
    bVec[i] = (ys[i]! - yMean) / yScale;
  }

  const { R, qtb } = householderQR3(A, bVec);
  const Rinv = invertUpper3(R);
  if (!Rinv) {
    return {
      ok: false,
      kind: 'quadratic',
      reason: 'ill-conditioned',
      n,
      distinctX,
      message: 'ill-conditioned; coefficients would be unreliable.',
    };
  }

  const cond = matrix1Norm3(R) * matrix1Norm3(Rinv);
  if (!Number.isFinite(cond) || cond > 1e10) {
    return {
      ok: false,
      kind: 'quadratic',
      reason: 'ill-conditioned',
      n,
      distinctX,
      message: 'ill-conditioned; coefficients would be unreliable.',
    };
  }

  const thetaScaled = solveUpper3(R, [qtb[0]!, qtb[1]!, qtb[2]!]);
  if (!thetaScaled) {
    return {
      ok: false,
      kind: 'quadratic',
      reason: 'ill-conditioned',
      n,
      distinctX,
      message: 'ill-conditioned; coefficients would be unreliable.',
    };
  }

  // Scaled model in t = (x - xMean) / sx:
  // y = yMean + yScale * (theta0 + theta1*t + theta2*t^2)
  const theta0 = thetaScaled[0]!;
  const theta1 = thetaScaled[1]!;
  const theta2 = thetaScaled[2]!;

  // Centered model in (x - xMean): y = alpha*(x - xMean)^2 + beta*(x - xMean) + gamma
  const alphaConv = safeScaleConvert(yScale, theta2, sx, 2);
  const betaConv = safeScaleConvert(yScale, theta1, sx, 1);
  const gamma = yMean + yScale * theta0;

  if (!alphaConv.ok || !betaConv.ok || !Number.isFinite(gamma)) {
    const underflowed = (!alphaConv.ok && alphaConv.kind === 'underflow') || (!betaConv.ok && betaConv.kind === 'underflow');
    return {
      ok: false,
      kind: 'quadratic',
      reason: 'numeric-range',
      n,
      distinctX,
      message: underflowed
        ? 'Quadratic fit coefficients underflow representable finite double precision.'
        : 'Quadratic fit coefficients overflow representable finite double precision.',
    };
  }

  const alpha = alphaConv.value;
  const beta = betaConv.value;

  const warnings: FitWarning[] = [];
  if (cond > 1e6) {
    warnings.push({
      code: 'ill-conditioned-warn',
      message: 'coefficients may be imprecise',
    });
  }

  // Evaluate predictions and residuals strictly in the centered basis (t)
  const predict = (x: number): number => {
    const t = (x - xMean) / sx;
    return yMean + yScale * (theta0 + t * (theta1 + t * theta2));
  };

  const residuals = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    residuals[i] = ys[i]! - predict(xs[i]!);
  }

  const { r2, r2Reason } = computeR2(
    yMean,
    maxAbsY,
    moments.maxDy,
    moments.syyScaled,
    residuals,
    n,
    3,
    warnings,
  );

  // Expand to raw polynomial y = a*x^2 + b*x + c safely without squaring huge xMean directly
  const aRaw = alpha;
  const bRaw = beta - 2 * alpha * xMean;
  const cRaw = gamma - beta * xMean + (alpha * xMean) * xMean;
  const rawFinite = Number.isFinite(aRaw) && Number.isFinite(bRaw) && Number.isFinite(cRaw);

  if (Math.abs(xMean) / sx > 1e4 || !rawFinite) {
    warnings.push({
      code: 'raw-coefficient-sensitivity',
      message: 'raw coefficients are sensitive to rounding',
    });
  }

  // S1 Standard errors computed directly from residuals without squaring k2 or yScale
  let seA: number | null = null;
  let seB: number | null = null;
  let seC: number | null = null;
  if (n > 3 && rawFinite) {
    const resNorm = residualL2Norm(residuals);
    if (resNorm.maxR === 0 || resNorm.scaledNorm === 0) {
      seA = 0;
      seB = 0;
      seC = 0;
    } else {
      const sFactor = resNorm.scaledNorm / Math.sqrt(n - 3);
      const tMean = xMean / sx;

      const row2Norm = Math.hypot(Rinv[2]![0]!, Rinv[2]![1]!, Rinv[2]![2]!);
      const candAConv = safeScaleConvert(resNorm.maxR, sFactor * row2Norm, sx, 2);
      seA = candAConv.ok ? candAConv.value : null;

      const bVecNorm = Math.hypot(
        Rinv[1]![0]! - 2 * tMean * Rinv[2]![0]!,
        Rinv[1]![1]! - 2 * tMean * Rinv[2]![1]!,
        Rinv[1]![2]! - 2 * tMean * Rinv[2]![2]!,
      );
      const candBConv = safeScaleConvert(resNorm.maxR, sFactor * bVecNorm, sx, 1);
      seB = candBConv.ok ? candBConv.value : null;

      const tMeanSq = tMean * tMean;
      const cVecNorm = Math.hypot(
        Rinv[0]![0]! - tMean * Rinv[1]![0]! + tMeanSq * Rinv[2]![0]!,
        Rinv[0]![1]! - tMean * Rinv[1]![1]! + tMeanSq * Rinv[2]![1]!,
        Rinv[0]![2]! - tMean * Rinv[1]![2]! + tMeanSq * Rinv[2]![2]!,
      );
      const candC = resNorm.maxR * sFactor * cVecNorm;
      seC = Number.isFinite(candC) ? candC : null;
    }
  }

  return {
    ok: true,
    kind: 'quadratic',
    n,
    distinctX,
    xRange: minMax(xs),
    xMean,
    sx,
    yMean,
    a: rawFinite ? (Object.is(aRaw, -0) ? 0 : aRaw) : null,
    b: rawFinite ? (Object.is(bRaw, -0) ? 0 : bRaw) : null,
    c: rawFinite ? (Object.is(cRaw, -0) ? 0 : cRaw) : null,
    alpha: Object.is(alpha, -0) ? 0 : alpha,
    beta: Object.is(beta, -0) ? 0 : beta,
    gamma: Object.is(gamma, -0) ? 0 : gamma,
    conditionNumber: cond,
    r2,
    r2Reason,
    seA,
    seB,
    seC,
    warnings,
    predict,
  };
}

export function computeSeriesFit(points: ValidPoint[], kind: FitKind): FitResult {
  if (kind === 'none') {
    return {
      ok: false,
      kind: 'none',
      reason: 'none-selected',
      n: points.length,
      distinctX: countDistinctX(points.map((p) => p.x)),
      message: 'No regression selected.',
    };
  }
  if (kind === 'linear') {
    return fitLinearOLS(points);
  }
  return fitQuadraticOLS(points);
}

export interface SampledCurve {
  xs: number[];
  ys: number[];
  omittedNonPositiveCount: number;
}

export function sampleFitCurve(
  fit: LinearFitSuccess | QuadraticFitSuccess,
  xScale: 'linear' | 'log',
  yScale: 'linear' | 'log',
  sampleCount = 256,
): SampledCurve {
  const [minX, maxX] = fit.xRange;
  const xs: number[] = [];
  const ys: number[] = [];
  let omittedNonPositiveCount = 0;

  const useLogX = xScale === 'log' && minX > 0 && maxX > 0;
  const logMin = useLogX ? Math.log10(minX) : 0;
  const logMax = useLogX ? Math.log10(maxX) : 0;

  for (let i = 0; i < sampleCount; i++) {
    const frac = sampleCount === 1 ? 0 : i / (sampleCount - 1);
    let x: number;
    if (useLogX) {
      x = 10 ** (logMin + frac * (logMax - logMin));
    } else if (frac === 0) {
      x = minX;
    } else if (frac === 1) {
      x = maxX;
    } else if (minX < 0 && maxX > 0) {
      // Opposite signs: convex combination cannot overflow even on [-1e308, 1e308]
      x = minX * (1 - frac) + maxX * frac;
    } else {
      // Same sign or zero bound: maxX - minX cannot overflow and preserves offset precision
      x = minX + frac * (maxX - minX);
    }
    const y = fit.predict(x);
    if (!Number.isFinite(y)) continue;
    if (yScale === 'log' && y <= 0) {
      omittedNonPositiveCount++;
      continue;
    }
    xs.push(x);
    ys.push(y);
  }

  return { xs, ys, omittedNonPositiveCount };
}

export function formatSignificant(value: number, sigFigs = 6): string {
  if (!Number.isFinite(value)) return '—';
  const clampedSig = Math.min(10, Math.max(3, Math.round(sigFigs)));
  const clean = Object.is(value, -0) || value === 0 ? 0 : value;
  if (clean === 0) return '0';
  const abs = Math.abs(clean);
  if (abs >= 1e6 || abs < 1e-4) {
    // Convert to scientific notation without trailing zeros in mantissa where clean
    const expStr = clean.toExponential(clampedSig - 1);
    const [mantissa = '', exp = ''] = expStr.split('e');
    const trimmedMantissa = mantissa.includes('.') ? mantissa.replace(/\.?0+$/, '') : mantissa;
    return `${trimmedMantissa}e${exp}`;
  }
  const precisionStr = clean.toPrecision(clampedSig);
  // Number(precisionStr) removes redundant trailing zeros while preserving sigFigs accuracy
  return String(Number(precisionStr));
}

function wrapUnitIfCompound(unit: string): string {
  const trimmed = unit.trim();
  if (!trimmed) return '';
  if (/[/*·\s()]/.test(trimmed)) {
    return `(${trimmed})`;
  }
  return trimmed;
}

export function formatCoefficientUnit(
  kind: 'slope' | 'intercept' | 'quad-a' | 'quad-b' | 'quad-c',
  xUnit: string,
  yUnit: string,
): string {
  const xu = xUnit.trim();
  const yu = yUnit.trim();
  if (!xu || !yu) return '';
  const xuWrap = wrapUnitIfCompound(xu);
  switch (kind) {
    case 'intercept':
    case 'quad-c':
      return yu;
    case 'slope':
    case 'quad-b':
      return `${yu}/${xuWrap}`;
    case 'quad-a':
      return `${yu}/${xuWrap}²`;
  }
}

export function formatFitEquation(
  fit: LinearFitSuccess | QuadraticFitSuccess,
  sigFigs = 6,
): string {
  if (fit.kind === 'linear') {
    const mStr = formatSignificant(fit.slope, sigFigs);
    const bVal = Object.is(fit.intercept, -0) ? 0 : fit.intercept;
    if (bVal === 0) {
      return `y = ${mStr}x`;
    }
    const sign = bVal < 0 ? '−' : '+';
    const bAbs = formatSignificant(Math.abs(bVal), sigFigs);
    return `y = ${mStr}x ${sign} ${bAbs}`;
  }

  if (fit.a === null || fit.b === null || fit.c === null) {
    return formatCenteredQuadraticEquation(fit, sigFigs);
  }

  const aStr = formatSignificant(fit.a, sigFigs);
  const bVal = Object.is(fit.b, -0) ? 0 : fit.b;
  const cVal = Object.is(fit.c, -0) ? 0 : fit.c;
  const bTerm =
    bVal === 0 ? '' : ` ${bVal < 0 ? '−' : '+'} ${formatSignificant(Math.abs(bVal), sigFigs)}x`;
  const cTerm =
    cVal === 0 ? '' : ` ${cVal < 0 ? '−' : '+'} ${formatSignificant(Math.abs(cVal), sigFigs)}`;
  return `y = ${aStr}x²${bTerm}${cTerm}`;
}

export function formatCenteredQuadraticEquation(
  fit: QuadraticFitSuccess,
  sigFigs = 6,
): string {
  const x0 = formatSignificant(fit.xMean, sigFigs);
  const shift = fit.xMean < 0 ? `(x + ${formatSignificant(Math.abs(fit.xMean), sigFigs)})` : `(x − ${x0})`;
  const aStr = formatSignificant(fit.alpha, sigFigs);
  const bVal = Object.is(fit.beta, -0) ? 0 : fit.beta;
  const cVal = Object.is(fit.gamma, -0) ? 0 : fit.gamma;
  const bTerm =
    bVal === 0
      ? ''
      : ` ${bVal < 0 ? '−' : '+'} ${formatSignificant(Math.abs(bVal), sigFigs)}${shift}`;
  const cTerm =
    cVal === 0 ? '' : ` ${cVal < 0 ? '−' : '+'} ${formatSignificant(Math.abs(cVal), sigFigs)}`;
  return `y = ${aStr}${shift}²${bTerm}${cTerm}`;
}
