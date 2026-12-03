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
  | 'numeric-range';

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
 * Corrected two-pass mean (Neumaier-like residual pass).
 */
export function correctedMean(values: number[]): number {
  const n = values.length;
  if (n === 0) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += values[i]!;
  }
  const m0 = sum / n;
  if (!Number.isFinite(m0)) {
    // Fallback scaled pass if direct sum overflowed (e.g. 1e308)
    let maxAbs = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.abs(values[i]!);
      if (a > maxAbs) maxAbs = a;
    }
    if (maxAbs === 0) return 0;
    let scaledSum = 0;
    for (let i = 0; i < n; i++) {
      scaledSum += values[i]! / maxAbs;
    }
    return (scaledSum / n) * maxAbs;
  }
  let corr = 0;
  for (let i = 0; i < n; i++) {
    corr += values[i]! - m0;
  }
  return m0 + corr / n;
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
  const slope = (moments.maxDy / moments.maxDx) * ratio;
  const intercept = yMean - slope * xMean;

  if (!Number.isFinite(slope) || !Number.isFinite(intercept)) {
    return {
      ok: false,
      kind: 'linear',
      reason: 'numeric-range',
      n,
      distinctX,
      message: 'Linear fit coefficients overflow representable finite double precision.',
    };
  }

  const predict = (x: number): number => yMean + slope * (x - xMean);
  const residuals = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    residuals[i] = ys[i]! - predict(xs[i]!);
  }

  const warnings: FitWarning[] = [];
  const { r2, r2Reason, sseOverSst } = computeR2(
    yMean,
    maxAbsY,
    moments.maxDy,
    moments.syyScaled,
    residuals,
    n,
    2,
    warnings,
  );

  // Standard errors (SHOULD S1) computed safely via scaled ratios
  let seSlope: number | null = null;
  let seIntercept: number | null = null;
  if (n > 2) {
    if (moments.maxDy === 0 || moments.syyScaled === 0) {
      seSlope = 0;
      seIntercept = 0;
    } else {
      // s = maxDy * sqrt((sseScaled) / (n - 2)) = maxDy * sqrt(syyScaled * sseOverSst / (n - 2))
      const sseScaled = Math.max(0, moments.syyScaled * sseOverSst);
      const sOverMaxDy = Math.sqrt(sseScaled / (n - 2));
      const rootSxxOverMaxDx = Math.sqrt(moments.sxxScaled);
      const candSlope = (moments.maxDy / moments.maxDx) * (sOverMaxDy / rootSxxOverMaxDx);
      const xBarOverMaxDx = xMean / moments.maxDx;
      const candIntercept =
        moments.maxDy * sOverMaxDy * Math.sqrt(1 / n + (xBarOverMaxDx * xBarOverMaxDx) / moments.sxxScaled);
      seSlope = Number.isFinite(candSlope) ? candSlope : null;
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
  const alpha = (yScale * theta2) / (sx * sx);
  const beta = (yScale * theta1) / sx;
  const gamma = yMean + yScale * theta0;

  if (!Number.isFinite(alpha) || !Number.isFinite(beta) || !Number.isFinite(gamma)) {
    return {
      ok: false,
      kind: 'quadratic',
      reason: 'numeric-range',
      n,
      distinctX,
      message: 'Quadratic fit coefficients overflow representable finite double precision.',
    };
  }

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

  const { r2, r2Reason, sseOverSst } = computeR2(
    yMean,
    maxAbsY,
    moments.maxDy,
    moments.syyScaled,
    residuals,
    n,
    3,
    warnings,
  );

  // Expand to raw polynomial y = a*x^2 + b*x + c
  const aRaw = alpha;
  const bRaw = beta - 2 * alpha * xMean;
  const cRaw = gamma - beta * xMean + alpha * xMean * xMean;
  const rawFinite = Number.isFinite(aRaw) && Number.isFinite(bRaw) && Number.isFinite(cRaw);

  if (Math.abs(xMean) / sx > 1e4 || !rawFinite) {
    warnings.push({
      code: 'raw-coefficient-sensitivity',
      message: 'raw coefficients are sensitive to rounding',
    });
  }

  // S1 Standard errors via Cov_raw = J * Cov_t * J^T
  let seA: number | null = null;
  let seB: number | null = null;
  let seC: number | null = null;
  if (n > 3 && rawFinite) {
    // Variance of scaled residual = (yScale^2) * sseScaled_t / (n - 3)
    const sseScaled = Math.max(0, moments.syyScaled * sseOverSst);
    const sigma2 = moments.maxDy === 0 ? 0 : (moments.maxDy * moments.maxDy * sseScaled) / (n - 3);
    // Cov(theta_scaled) = (sigma2 / yScale^2) * R^{-1} * R^{-T}
    const factor = sigma2 / (yScale * yScale);
    const covTheta = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        let sum = 0;
        for (let m = 0; m < 3; m++) {
          sum += Rinv[i]![m]! * Rinv[j]![m]!;
        }
        covTheta[i]![j] = factor * sum;
      }
    }

    // Linear map from thetaScaled = [theta0, theta1, theta2] to [a, b, c]:
    // a = (yScale/sx^2) * theta2
    // b = (yScale/sx) * theta1 - 2*xMean*(yScale/sx^2) * theta2
    // c = yMean + yScale*theta0 - xMean*(yScale/sx)*theta1 + xMean^2*(yScale/sx^2)*theta2
    const k0 = yScale;
    const k1 = yScale / sx;
    const k2 = yScale / (sx * sx);
    const J = [
      [0, 0, k2],
      [0, k1, -2 * xMean * k2],
      [k0, -xMean * k1, xMean * xMean * k2],
    ];

    const diagVar = [0, 0, 0];
    for (let row = 0; row < 3; row++) {
      let v = 0;
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          v += J[row]![i]! * covTheta[i]![j]! * J[row]![j]!;
        }
      }
      diagVar[row] = Math.max(0, v);
    }

    const candA = Math.sqrt(diagVar[0]!);
    const candB = Math.sqrt(diagVar[1]!);
    const candC = Math.sqrt(diagVar[2]!);
    seA = Number.isFinite(candA) ? candA : null;
    seB = Number.isFinite(candB) ? candB : null;
    seC = Number.isFinite(candC) ? candC : null;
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
    const x = useLogX ? 10 ** (logMin + frac * (logMax - logMin)) : minX + frac * (maxX - minX);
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
