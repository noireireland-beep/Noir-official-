import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeResponsiveStageSize,
  computeDotMatrixTimelineState,
  evaluateDotActivation,
  TIMING_CONFIG,
  FULL_LOGO_ASPECT,
} from './dotMatrixReveal';

test('computeResponsiveStageSize preserves exact 2520:1080 aspect ratio on mobile & desktop without clipping', () => {
  const mobile = computeResponsiveStageSize(390, 844);
  assert.ok(mobile.fullWidth <= 390 * 0.86);
  assert.ok(Math.abs(mobile.fullWidth / mobile.fullHeight - FULL_LOGO_ASPECT) < 0.03);
  assert.ok(mobile.monogramInitialScale >= 1.25 && mobile.monogramInitialScale <= 1.9);

  const desktop = computeResponsiveStageSize(1440, 900);
  assert.ok(desktop.fullWidth >= 500 && desktop.fullWidth <= 560);
  assert.ok(Math.abs(desktop.fullWidth / desktop.fullHeight - FULL_LOGO_ASPECT) < 0.03);
  assert.ok(desktop.monogramInitialScale >= 1.5);

  const shortLandscape = computeResponsiveStageSize(667, 375);
  assert.ok(shortLandscape.monogramInitialScale >= 1.25);
});

test('evaluateDotActivation keeps dormant skeleton subtle then ignites brightly along wave front', () => {
  const dormant = evaluateDotActivation(0.9, 0.0, 1.0, 0.7);
  assert.ok(dormant.opacity < 0.12);
  assert.ok(dormant.haloAlpha < 0.05);

  const lit = evaluateDotActivation(0.4, 0.85, 1.0, 0.8);
  assert.ok(lit.opacity > 0.9);
  assert.ok(lit.radiusScale > 0.9);
  assert.ok(lit.haloAlpha > 0.4);

  const transparent = evaluateDotActivation(0.4, 0.85, 0.0, 0.8);
  assert.equal(transparent.opacity, 0);
  assert.equal(transparent.haloAlpha, 0);
});

test('timeline runs dot-matrix -> sharpen -> hold until assets ready -> zoom-out -> crisp full logo', () => {
  // t = 250ms: Monogram dot-matrix active, sharp monogram off, full logo off
  const early = computeDotMatrixTimelineState({
    elapsedMs: 250,
    assetsReadyAtMs: 500,
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(early.stage, 'monogram-matrix');
  assert.equal(early.monogramDotOpacity, 1);
  assert.equal(early.fullLogoSharpOpacity, 0);
  assert.ok(early.stageScale > 1.2);
  assert.ok(early.stageTranslateX > 100);

  // t = 1820ms: Monogram sharpening into sharp vector/PNG
  const sharpen = computeDotMatrixTimelineState({
    elapsedMs: 1820,
    assetsReadyAtMs: 500,
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(sharpen.stage, 'monogram-sharpen');
  assert.ok(sharpen.monogramSharpOpacity > 0.35);
  assert.ok(sharpen.monogramDotOpacity < 0.85);
  assert.equal(sharpen.fullLogoSharpOpacity, 0);

  // Slow network: assets NOT ready yet at t = 2500ms -> holds cleanly on razor-sharp monogram
  const slowHold = computeDotMatrixTimelineState({
    elapsedMs: 2500,
    assetsReadyAtMs: null,
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(slowHold.stage, 'monogram-hold');
  assert.equal(slowHold.monogramSharpOpacity, 1);
  assert.equal(slowHold.monogramDotOpacity, 0);
  assert.equal(slowHold.shouldTriggerExit, false);

  // Zoom-out midpoint: monogram pulling back toward left lockup & NOIRÉ wordmark revealing
  const midZoom = computeDotMatrixTimelineState({
    elapsedMs: TIMING_CONFIG.monogramSharpenEndMs + 140 + TIMING_CONFIG.zoomOutDurationMs * 0.5,
    assetsReadyAtMs: 600,
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(midZoom.stage, 'zoom-out');
  assert.ok(midZoom.zoomOutProgress > 0.4 && midZoom.zoomOutProgress < 0.6);
  assert.ok(midZoom.stageScale > 1.0);
  assert.ok(midZoom.stageTranslateX > 0);
  assert.ok(midZoom.wordmarkDotOpacity > 0);

  // Final sharp rest: untouched full 3rd logo centered at 1:1 scale, zero dot-matrix noise
  const finalRest = computeDotMatrixTimelineState({
    elapsedMs:
      TIMING_CONFIG.monogramSharpenEndMs +
      140 +
      TIMING_CONFIG.zoomOutDurationMs +
      100,
    assetsReadyAtMs: 600,
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(finalRest.stage, 'final-hold');
  assert.equal(finalRest.fullLogoSharpOpacity, 1);
  assert.equal(finalRest.monogramDotOpacity, 0);
  assert.equal(finalRest.wordmarkDotOpacity, 0);
  assert.equal(finalRest.stageScale, 1);
  assert.equal(finalRest.stageTranslateX, 0);
  assert.equal(finalRest.stageTranslateY, 0);
  assert.equal(finalRest.shouldTriggerExit, false);

  // Exit phase once final hold completes
  const exitState = computeDotMatrixTimelineState({
    elapsedMs:
      TIMING_CONFIG.monogramSharpenEndMs +
      140 +
      TIMING_CONFIG.zoomOutDurationMs +
      TIMING_CONFIG.finalSharpHoldMs +
      10,
    assetsReadyAtMs: 600,
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(exitState.stage, 'exit');
  assert.equal(exitState.fullLogoSharpOpacity, 1);
  assert.equal(exitState.shouldTriggerExit, true);
});
