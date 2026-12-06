export interface DotMatrixPoint {
  /** Normalized x in [0, 1] inside stage box */
  nx: number;
  /** Normalized y in [0, 1] inside stage box */
  ny: number;
  /** Pixel x on canvas */
  x: number;
  /** Pixel y on canvas */
  y: number;
  /** Alpha strength [0, 1] sampled from source logo */
  alpha: number;
  /** Wave sweep order [0, 1] (used for progressive bottom-up / left-right reveal) */
  order: number;
}

export interface DotMatrixFrameState {
  stage: 'monogram-matrix' | 'monogram-sharpen' | 'monogram-hold' | 'zoom-out' | 'final-hold' | 'exit';
  /** Normalized progress of current stage [0, 1] */
  stageProgress: number;
  /** Dot-matrix opacity for Stage 1 monogram [0, 1] */
  monogramDotOpacity: number;
  /** Wave sweep progress across Stage 1 monogram [-0.2, 1.35] */
  monogramSweepFront: number;
  /** Extra luminous glow strength on Stage 1 matrix [0, 1] */
  monogramGlowStrength: number;
  /** Crisp sharp Stage 1 monogram PNG opacity [0, 1] */
  monogramSharpOpacity: number;
  /** Dot-matrix opacity for Stage 2 NOIRÉ wordmark [0, 1] */
  wordmarkDotOpacity: number;
  /** Wave sweep progress across Stage 2 wordmark [-0.2, 1.35] */
  wordmarkSweepFront: number;
  /** Crisp sharp full NOIRÉ PNG opacity [0, 1] */
  fullLogoSharpOpacity: number;
  /** Normalized zoom-out blend [0 = centered monogram, 1 = zoomed-out full logo] */
  zoomOutProgress: number;
  /** Transform scale for the shared 2520:1080 logo stage */
  stageScale: number;
  /** Horizontal translation in px for shared stage (0 when full logo rests centered) */
  stageTranslateX: number;
  /** Vertical translation in px for shared stage (0 when full logo rests centered) */
  stageTranslateY: number;
  /** Ready to begin curtain exit out of pure black preloader */
  shouldTriggerExit: boolean;
}

// Verified pixel ratios from public/assets/aistudio/edited-image-1793305524_ccd04284.png (2520x1080)
// and public/assets/aistudio/edited-image-1793638399_e3642094.png (700x640):
// Monogram sits at x: +0, y: +216 within 2520x1080; emblem ink center is (334, 524.5).
export const FULL_LOGO_ASPECT = 2520 / 1080;
export const MONOGRAM_STAGE_BOUNDS = {
  leftRatio: 0,
  topRatio: 216 / 1080,
  widthRatio: 700 / 2520,
  heightRatio: 640 / 1080,
  emblemCenterOffsetXRatio: (1260 - 334) / 2520, // +0.36746 * stageWidth centers left emblem
  emblemCenterOffsetYRatio: (540 - 524.5) / 1080, // +0.01435 * stageHeight centers left emblem
  wordmarkClipLeftRatio: 716 / 2520,
} as const;

export const TIMING_CONFIG = {
  monogramWaveDurationMs: 1380,
  monogramSharpenStartMs: 1480,
  monogramSharpenEndMs: 2140,
  zoomOutDurationMs: 920,
  finalSharpHoldMs: 560,
} as const;

export function clamp01(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return val < 0 ? 0 : val > 1 ? 1 : val;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

export function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function computeResponsiveStageSize(viewportWidth: number, viewportHeight: number): {
  fullWidth: number;
  fullHeight: number;
  monogramInitialScale: number;
} {
  const w = Math.max(280, viewportWidth || 390);
  const h = Math.max(360, viewportHeight || 844);
  const isCompact = w < 640;

  // Full horizontal 7:3 lockup fits comfortably on both 320px phones and 1440px+ desktops
  const rawFullWidth = isCompact ? Math.min(w * 0.84, 340) : Math.min(w * 0.42, 560);
  const fullWidth = Math.round(rawFullWidth);
  const fullHeight = Math.round(fullWidth / FULL_LOGO_ASPECT);

  // Target bold sculptural presence for Stage 1 monogram while preventing top/bottom or horizontal clip
  const desiredScale = isCompact ? 1.85 : 1.9;
  const emblemHeightAt1 = fullHeight * MONOGRAM_STAGE_BOUNDS.heightRatio;
  const maxSafeHeightScale = (h * 0.44) / Math.max(1, emblemHeightAt1);
  const emblemWidthAt1 = fullWidth * MONOGRAM_STAGE_BOUNDS.widthRatio;
  const maxSafeWidthScale = (w * 0.62) / Math.max(1, emblemWidthAt1);

  const monogramInitialScale = Math.max(
    1.25,
    Math.min(desiredScale, maxSafeHeightScale, maxSafeWidthScale)
  );

  return { fullWidth, fullHeight, monogramInitialScale };
}

/**
 * Computes individual dot luminance & scale factor for a sweeping dot-matrix reveal
 * matching the signature glowing monochrome grid -> sharp resolve look.
 */
export function evaluateDotActivation(
  dotOrder: number,
  sweepFront: number,
  dotAlphaFromMask: number,
  glowStrength: number
): { opacity: number; radiusScale: number; haloAlpha: number } {
  const mask = clamp01(dotAlphaFromMask);
  if (mask <= 0.05) {
    return { opacity: 0, radiusScale: 0, haloAlpha: 0 };
  }

  // Subtle dormant matrix grid traces the silhouette slightly ahead of the wave
  const baseSkeleton = 0.09 * smoothstep(-0.18, 0.3, sweepFront);
  const waveLit = smoothstep(dotOrder - 0.24, dotOrder + 0.05, sweepFront);

  // Traveling highlight crest around the active wavefront
  const distFromFront = Math.abs(sweepFront - dotOrder);
  const crestBoost = Math.max(0, 1 - distFromFront / 0.22) * 0.28;

  const opacity = clamp01(mask * (baseSkeleton + waveLit * 0.91));
  const radiusScale = 0.42 + waveLit * 0.58 + crestBoost * 0.14;
  const haloAlpha = clamp01(mask * (waveLit * 0.52 + crestBoost * 0.55) * (0.55 + glowStrength * 0.45));

  return { opacity, radiusScale, haloAlpha };
}

export function computeDotMatrixTimelineState(params: {
  elapsedMs: number;
  assetsReadyAtMs: number | null;
  viewportWidth: number;
  viewportHeight: number;
  reducedMotion?: boolean;
}): DotMatrixFrameState {
  const {
    elapsedMs,
    assetsReadyAtMs,
    viewportWidth,
    viewportHeight,
    reducedMotion = false,
  } = params;

  const { fullWidth, fullHeight, monogramInitialScale } = computeResponsiveStageSize(
    viewportWidth,
    viewportHeight
  );

  if (reducedMotion) {
    return {
      stage: assetsReadyAtMs !== null && elapsedMs >= 320 ? 'exit' : 'final-hold',
      stageProgress: 1,
      monogramDotOpacity: 0,
      monogramSweepFront: 1.35,
      monogramGlowStrength: 0,
      monogramSharpOpacity: 0,
      wordmarkDotOpacity: 0,
      wordmarkSweepFront: 1.35,
      fullLogoSharpOpacity: 1,
      zoomOutProgress: 1,
      stageScale: 1,
      stageTranslateX: 0,
      stageTranslateY: 0,
      shouldTriggerExit: assetsReadyAtMs !== null && elapsedMs >= 320,
    };
  }

  const t = Math.max(0, elapsedMs);
  const waveNorm = clamp01(t / TIMING_CONFIG.monogramWaveDurationMs);
  const sharpenNorm = smoothstep(
    TIMING_CONFIG.monogramSharpenStartMs,
    TIMING_CONFIG.monogramSharpenEndMs,
    t
  );

  // Stage 1 completes at 1860ms; zoom-out can begin only once both Stage 1 sharpen completes AND assets are ready
  const zoomStartMs =
    assetsReadyAtMs !== null
      ? Math.max(TIMING_CONFIG.monogramSharpenEndMs + 140, assetsReadyAtMs)
      : Number.POSITIVE_INFINITY;

  // Stage 1: Dot-matrix reveal -> Sharpening -> Crisp Monogram hold
  if (t < zoomStartMs) {
    const monogramSweepFront = -0.18 + easeOutCubic(waveNorm) * 1.48;
    const bellGlow = Math.sin(clamp01(sharpenNorm) * Math.PI);
    const monogramGlowStrength =
      t < TIMING_CONFIG.monogramSharpenStartMs
        ? 0.55 + 0.45 * waveNorm
        : Math.max(0, (1 - sharpenNorm) * 0.9 + bellGlow * 0.25);

    const monogramDotOpacity = 1 - smoothstep(0.32, 0.96, sharpenNorm);
    const monogramSharpOpacity = smoothstep(0.08, 0.84, sharpenNorm);

    const stage =
      t < TIMING_CONFIG.monogramSharpenStartMs
        ? 'monogram-matrix'
        : sharpenNorm < 1
        ? 'monogram-sharpen'
        : 'monogram-hold';

    const tx = fullWidth * MONOGRAM_STAGE_BOUNDS.emblemCenterOffsetXRatio * monogramInitialScale;
    const ty = fullHeight * MONOGRAM_STAGE_BOUNDS.emblemCenterOffsetYRatio * monogramInitialScale;

    return {
      stage,
      stageProgress: stage === 'monogram-matrix' ? waveNorm : sharpenNorm,
      monogramDotOpacity,
      monogramSweepFront,
      monogramGlowStrength,
      monogramSharpOpacity,
      wordmarkDotOpacity: 0,
      wordmarkSweepFront: -0.2,
      fullLogoSharpOpacity: 0,
      zoomOutProgress: 0,
      stageScale: monogramInitialScale,
      stageTranslateX: tx,
      stageTranslateY: ty,
      shouldTriggerExit: false,
    };
  }

  // Stage 2: Zoom out from centered crisp Monogram into full 3rd NOIRÉ logo
  const zoomElapsed = t - zoomStartMs;
  const zoomEndMs = TIMING_CONFIG.zoomOutDurationMs;

  if (zoomElapsed < zoomEndMs) {
    const rawZoom = clamp01(zoomElapsed / zoomEndMs);
    const zoomEase = easeInOutCubic(rawZoom);
    const currentScale =
      monogramInitialScale + (1 - monogramInitialScale) * zoomEase;
    const anchorFactor = 1 - zoomEase;
    const tx =
      fullWidth * MONOGRAM_STAGE_BOUNDS.emblemCenterOffsetXRatio * currentScale * anchorFactor;
    const ty =
      fullHeight * MONOGRAM_STAGE_BOUNDS.emblemCenterOffsetYRatio * currentScale * anchorFactor;

    // Right-hand wordmark N O I R É enters seamlessly as dot matrix -> sharpens into final untouched PNG
    const wmNorm = smoothstep(0.18, 0.88, rawZoom);
    const wordmarkSweepFront = -0.15 + easeOutCubic(wmNorm) * 1.45;
    const wmSharpen = smoothstep(0.55, 0.98, rawZoom);
    const wordmarkDotOpacity = smoothstep(0.12, 0.34, rawZoom) * (1 - smoothstep(0.68, 0.98, rawZoom));
    const fullLogoSharpOpacity = wmSharpen;
    const monogramSharpOpacity = 1 - smoothstep(0.75, 0.98, rawZoom);

    return {
      stage: 'zoom-out',
      stageProgress: rawZoom,
      monogramDotOpacity: 0,
      monogramSweepFront: 1.35,
      monogramGlowStrength: 0,
      monogramSharpOpacity,
      wordmarkDotOpacity,
      wordmarkSweepFront,
      fullLogoSharpOpacity,
      zoomOutProgress: zoomEase,
      stageScale: currentScale,
      stageTranslateX: tx,
      stageTranslateY: ty,
      shouldTriggerExit: false,
    };
  }

  // Final Rest Hold: 100% razor-sharp untouched 3rd NOIRÉ logo on pure #000000 black
  const holdElapsed = zoomElapsed - zoomEndMs;
  const holdNorm = clamp01(holdElapsed / TIMING_CONFIG.finalSharpHoldMs);
  const shouldTriggerExit = holdElapsed >= TIMING_CONFIG.finalSharpHoldMs;

  return {
    stage: shouldTriggerExit ? 'exit' : 'final-hold',
    stageProgress: holdNorm,
    monogramDotOpacity: 0,
    monogramSweepFront: 1.35,
    monogramGlowStrength: 0,
    monogramSharpOpacity: 0,
    wordmarkDotOpacity: 0,
    wordmarkSweepFront: 1.35,
    fullLogoSharpOpacity: 1,
    zoomOutProgress: 1,
    stageScale: 1,
    stageTranslateX: 0,
    stageTranslateY: 0,
    shouldTriggerExit,
  };
}
