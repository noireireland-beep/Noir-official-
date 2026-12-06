import React, { useEffect, useState, useRef } from 'react';
import { gsap } from 'gsap';
import { computePreloadPercent } from '../utils/archiveAccess';
import {
  DotMatrixPoint,
  MONOGRAM_STAGE_BOUNDS,
  computeDotMatrixTimelineState,
  computeResponsiveStageSize,
  evaluateDotActivation,
} from '../utils/dotMatrixReveal';

interface ArchivePreloaderProps {
  onComplete: () => void;
}

interface AssetItem {
  name: string;
  type: 'font' | 'image' | 'video';
  url?: string;
}

const MONOGRAM_LOGO_SRC = '/assets/aistudio/edited-image-1793638399_e3642094.png';
const FULL_LOGO_SRC = '/assets/aistudio/edited-image-1793305524_ccd04284.png';

const CRITICAL_ASSETS: AssetItem[] = [
  { name: 'Editorial Typography', type: 'font' },
  { name: 'Monogram Crest', type: 'image', url: MONOGRAM_LOGO_SRC },
  { name: 'Official Brand Logo', type: 'image', url: FULL_LOGO_SRC },
  { name: 'Hero Figure · Carbon Noir', type: 'image', url: '/assets/aistudio/background-removed-background-removed-2026-10-24_00_30_49.918_0600-standard_4-standard_315b0c80.png' },
  { name: 'Hero Figure · Blue Charcoal', type: 'image', url: '/assets/aistudio/background-removed-_MG_5014-standard_3c5997f5.png' },
  // Authentic Storytelling Imagery
  { name: 'Archive Label · Ireland/Bangladesh', type: 'image', url: '/assets/aistudio/_MG_5274_8b478bc1.jpg' },
  { name: 'Archive Provenance · Cards & Tags', type: 'image', url: '/assets/aistudio/_MG_5275_04a313a8.jpg' },
  { name: 'Craftsmanship Atelier Studio', type: 'image', url: '/assets/aistudio/5b393e9daa0a854de1cc57b5af6d74bd_d11b779b.jpg' },
  { name: 'Authentic Certificate of Origin', type: 'image', url: '/assets/aistudio/edited-image-1793723014_126eaedc.png' },
  // All 8 Noir / Carbon Catalogue Assets
  { name: 'Noir 01 · Top View Set', type: 'image', url: '/assets/aistudio/lock_in_color_details_designs_and_stitches_from_the_second_picture_clothing_reference_only_lock_in_s_969fe8a9-6386-42e6-a2f5-55ec499a4390_ba8ec28b.png' },
  { name: 'Noir 02 · Horizontal Crop', type: 'image', url: '/assets/aistudio/file_00000000522482118f9873bb62d7e5de_3_f98f2c97.jpg' },
  { name: 'Noir 03 · Back View M Hoodie', type: 'image', url: '/assets/aistudio/2026-11-01_07_20_57.782_0600_c236c75e.jpg' },
  { name: 'Noir 04 · Chest Embroidery 20k', type: 'image', url: '/assets/aistudio/_MG_5259_6af32076.jpg' },
  { name: 'Noir 05 · Virgin Cotton Close-Up', type: 'image', url: '/assets/aistudio/_MG_5259__1__5d8e7dd2.jpg' },
  { name: 'Noir 06 · Hood Apex Embroidery', type: 'image', url: '/assets/aistudio/_MG_5151_2_3c9b89ad.jpg' },
  { name: 'Noir 07 · Macro Satin Stitching', type: 'image', url: '/assets/aistudio/_MG_5262_01ad090f.jpg' },
  { name: 'Noir 08 · Handcrafted Totebag', type: 'image', url: '/assets/aistudio/_MG_5016_2_cd2ad39c.jpg' },
  // All 9 Blue Charcoal Catalogue Assets
  { name: 'Blue 01 · Front View Set', type: 'image', url: '/assets/aistudio/2026-11-01_07_13_34.115_0600_bb8a7721.jpg' },
  { name: 'Blue 02 · 1/3rd Perspective', type: 'image', url: '/assets/aistudio/file_00000000cf10821192d5b1152d2773e0_2_42d7355a.jpg' },
  { name: 'Blue 03 · Full Silhouette', type: 'image', url: '/assets/aistudio/2026-11-03_17_06_32.405_0600_6b9f05f3.jpg' },
  { name: 'Blue 04 · Rear Perspective Mannequin', type: 'image', url: '/assets/aistudio/file_000000007db88211a8e0b9aba7ad72ef_2817ac89.png' },
  { name: 'Blue 05 · Chest Slate Embroidery Relief', type: 'image', url: '/assets/aistudio/_MG_5101__1__e5a01ec8.jpg' },
  { name: 'Blue 06 · Ethical Dye Macro Weave', type: 'image', url: '/assets/aistudio/_MG_5099_844c6804.jpg' },
  { name: 'Blue 07 · Hood Overhead Monogram', type: 'image', url: '/assets/aistudio/_MG_5013_2_2c04bac4.jpg' },
  { name: 'Blue 08 · Thread Tension Macro', type: 'image', url: '/assets/aistudio/_MG_5103_9b0735a9.jpg' },
  { name: 'Blue 09 · Handcrafted Totebag', type: 'image', url: '/assets/aistudio/_MG_5020_07cb5c31.jpg' },
  // Additional Perspectives & Model References
  { name: 'Studio Male Model Lookbook', type: 'image', url: '/assets/aistudio/atelier_noire_detail_corrected_1920_e77bd4e1.jpg' },
  { name: 'Studio Female Model Lookbook', type: 'image', url: '/assets/aistudio/file_000000005c4082119e181008ed05ab16_58be1455.jpg' },
  { name: 'Edition Totebag Indigo', type: 'image', url: '/assets/aistudio/nobg-result__1__ee377718.png' },
  { name: 'Edition Totebag Noir', type: 'image', url: '/assets/aistudio/nobg-result_9467ad38.png' },
  { name: 'Commemorative Polaroid Front', type: 'image', url: '/assets/aistudio/edited_three_stripe_bicep_2_f6cf134a.jpg' },
  { name: 'Commemorative Polaroid Back', type: 'image', url: '/assets/aistudio/file_00000000cc9881f8b295d10f6ec9c43c__2__6d551629.jpg' },
  { name: 'Footer TikTok Mark', type: 'image', url: '/assets/aistudio/80cb644e10fd16f0da157bee10feb8a6_81c7539b.jpg' },
  { name: 'Footer WhatsApp Mark', type: 'image', url: '/assets/aistudio/02457c4b7b0f56db2b3e188d5d273509_7f78e4ff.jpg' },
  { name: 'Studio Video Poster', type: 'image', url: '/assets/img/measuring-poster-1600.webp' },
  { name: 'Artisan Video Buffer', type: 'video', url: '/noire-archive-drop/assets/video/measuring-small.mp4' },
];

function createRadialGlowSprite(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const sprite = document.createElement('canvas');
  sprite.width = 48;
  sprite.height = 48;
  const sctx = sprite.getContext('2d');
  if (!sctx) return null;
  const grad = sctx.createRadialGradient(24, 24, 0, 24, 24, 24);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.26, 'rgba(255, 255, 255, 0.44)');
  grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.11)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 48, 48);
  return sprite;
}

/**
 * Samples an image onto an orthogonal lattice aligned strictly inside the
 * stage bounding box using max-alpha cell sampling so slim serif/geometric strokes
 * never drop dots on either mobile touchscreens or high-DPI desktop displays.
 */
function sampleDotMatrixFromImage(
  img: HTMLImageElement,
  boxWidth: number,
  boxHeight: number,
  stepPx: number,
  sampleScale: number,
  regionFilter: 'monogram' | 'wordmark',
  stageWidth: number,
  stageHeight: number
): DotMatrixPoint[] {
  const sampleW = Math.max(40, Math.round(boxWidth * sampleScale));
  const sampleH = Math.max(40, Math.round(boxHeight * sampleScale));
  const off = document.createElement('canvas');
  off.width = sampleW;
  off.height = sampleH;
  const octx = off.getContext('2d', { willReadFrequently: true });
  if (!octx) return [];

  octx.clearRect(0, 0, sampleW, sampleH);
  octx.drawImage(img, 0, 0, sampleW, sampleH);

  let data: Uint8ClampedArray;
  try {
    data = octx.getImageData(0, 0, sampleW, sampleH).data;
  } catch {
    return [];
  }

  const points: DotMatrixPoint[] = [];
  const halfStep = Math.max(1, Math.floor((stepPx * sampleScale) * 0.45));
  const step = Math.max(2.4, stepPx);

  for (let py = step * 0.5; py < boxHeight; py += step) {
    for (let px = step * 0.5; px < boxWidth; px += step) {
      if (regionFilter === 'wordmark') {
        const nx = px / boxWidth;
        if (nx < MONOGRAM_STAGE_BOUNDS.wordmarkClipLeftRatio) continue;
      }

      const cx = Math.min(sampleW - 1, Math.max(0, Math.round(px * sampleScale)));
      const cy = Math.min(sampleH - 1, Math.max(0, Math.round(py * sampleScale)));

      // Peak + mean alpha neighborhood sample preserves crisp thin hairline edges
      let maxAlpha = 0;
      let sumAlpha = 0;
      let count = 0;
      const xStart = Math.max(0, cx - halfStep);
      const xEnd = Math.min(sampleW - 1, cx + halfStep);
      const yStart = Math.max(0, cy - halfStep);
      const yEnd = Math.min(sampleH - 1, cy + halfStep);

      for (let sy = yStart; sy <= yEnd; sy++) {
        const rowOffset = sy * sampleW;
        for (let sx = xStart; sx <= xEnd; sx++) {
          const a = data[(rowOffset + sx) * 4 + 3] / 255;
          if (a > maxAlpha) maxAlpha = a;
          sumAlpha += a;
          count++;
        }
      }

      const avgAlpha = count > 0 ? sumAlpha / count : 0;
      const effectiveAlpha = maxAlpha * 0.65 + avgAlpha * 0.35;

      if (effectiveAlpha > 0.14) {
        if (regionFilter === 'monogram') {
          const nx = px / boxWidth;
          const ny = py / boxHeight;
          // Mirror the reference video's upward-and-contour sweeping illumination wave
          const order =
            (1 - ny) * 0.72 +
            (1 - Math.abs(nx - 0.5) * 2) * 0.16 +
            Math.sin(nx * 8.5 + ny * 6.5) * 0.04;
          points.push({
            nx,
            ny,
            x: (MONOGRAM_STAGE_BOUNDS.leftRatio + nx * MONOGRAM_STAGE_BOUNDS.widthRatio) * stageWidth,
            y: (MONOGRAM_STAGE_BOUNDS.topRatio + ny * MONOGRAM_STAGE_BOUNDS.heightRatio) * stageHeight,
            alpha: Math.min(1, effectiveAlpha * 1.18),
            order: Math.min(1, Math.max(0, order)),
          });
        } else {
          const nx = px / boxWidth;
          const ny = py / boxHeight;
          const wordmarkSpan = 1 - MONOGRAM_STAGE_BOUNDS.wordmarkClipLeftRatio;
          const localNx = (nx - MONOGRAM_STAGE_BOUNDS.wordmarkClipLeftRatio) / wordmarkSpan;
          const order = localNx * 0.74 + (1 - ny) * 0.22 + Math.sin(localNx * 10 + ny * 6) * 0.03;
          points.push({
            nx,
            ny,
            x: px,
            y: py,
            alpha: Math.min(1, effectiveAlpha * 1.15),
            order: Math.min(1, Math.max(0, order)),
          });
        }
      }
    }
  }

  return points;
}

export const ArchivePreloader: React.FC<ArchivePreloaderProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState<number>(0);
  const [assetsReady, setAssetsReady] = useState<boolean>(false);
  const [logosFailed, setLogosFailed] = useState<boolean>(false);

  const containerRef = useRef<HTMLElement>(null);
  const stageWrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const monogramImgRef = useRef<HTMLImageElement>(null);
  const fullLogoImgRef = useRef<HTMLImageElement>(null);

  const progressObj = useRef<{ value: number }>({ value: 0 });
  const assetsReadyPerfRef = useRef<number | null>(null);
  const startPerfRef = useRef<number | null>(null);
  const hasExitedRef = useRef<boolean>(false);
  const unlockScrollRef = useRef<(() => void) | null>(null);
  const retainedElementsRef = useRef<(HTMLImageElement | HTMLVideoElement)[]>([]);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Immediate background asset preloading & scroll lock on mount
  useEffect(() => {
    let active = true;
    let completed = 0;
    let markedAllDone = false;
    const total = CRITICAL_ASSETS.length;

    const origHtmlOverflow = document.documentElement.style.overflow;
    const origBodyOverflow = document.body.style.overflow;
    const origHtmlHeight = document.documentElement.style.height;
    const origBodyHeight = document.body.style.height;

    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.documentElement.style.height = '100%';
    document.body.style.height = '100%';
    window.scrollTo(0, 0);

    const preventScrollAction = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const blockKeyNavigation = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Spacebar'].includes(e.key)) {
        e.preventDefault();
      }
    };

    window.addEventListener('wheel', preventScrollAction, { passive: false });
    window.addEventListener('touchmove', preventScrollAction, { passive: false });
    window.addEventListener('keydown', blockKeyNavigation, { passive: false });

    unlockScrollRef.current = () => {
      document.documentElement.style.overflow = origHtmlOverflow;
      document.body.style.overflow = origBodyOverflow;
      document.documentElement.style.height = origHtmlHeight;
      document.body.style.height = origBodyHeight;
      window.removeEventListener('wheel', preventScrollAction);
      window.removeEventListener('touchmove', preventScrollAction);
      window.removeEventListener('keydown', blockKeyNavigation);
    };

    const markAssetsComplete = () => {
      if (!active || markedAllDone) return;
      markedAllDone = true;
      if (assetsReadyPerfRef.current === null) {
        assetsReadyPerfRef.current = performance.now();
      }
      gsap.to(progressObj.current, {
        value: 100,
        duration: 0.25,
        ease: 'power1.out',
        onUpdate: () => {
          if (active) setProgress(Math.round(progressObj.current.value));
        },
      });
      setAssetsReady(true);
    };

    const notifyAsset = () => {
      if (!active || markedAllDone) return;
      completed += 1;
      const targetPercent = computePreloadPercent(completed, total, false);

      gsap.to(progressObj.current, {
        value: targetPercent,
        duration: 0.22,
        ease: 'power1.out',
        onUpdate: () => {
          if (active) {
            setProgress(Math.round(progressObj.current.value));
          }
        },
      });

      if (completed >= total) {
        markAssetsComplete();
      }
    };

    // 1. Font readiness
    if (document.fonts) {
      Promise.all([
        document.fonts.load('16px Extenda').catch(() => null),
        document.fonts.load('16px Amoresa').catch(() => null),
        document.fonts.load('16px Perandory-SemiCondensed').catch(() => null),
        document.fonts.load('16px Caveat').catch(() => null),
        document.fonts.ready,
      ])
        .then(() => notifyAsset())
        .catch(() => notifyAsset());
    } else {
      notifyAsset();
    }

    // 2. Background image preloading & GPU decode (low concurrency so rAF stays locked at 60/120fps)
    const imageAssets = CRITICAL_ASSETS.filter((a) => a.type === 'image' && a.url);
    const priorityUrls = new Set([
      MONOGRAM_LOGO_SRC,
      FULL_LOGO_SRC,
      '/assets/aistudio/background-removed-background-removed-2026-10-24_00_30_49.918_0600-standard_4-standard_315b0c80.png',
      '/assets/aistudio/background-removed-_MG_5014-standard_3c5997f5.png',
    ]);
    const priorityAssets = imageAssets.filter((a) => priorityUrls.has(a.url!));
    const secondaryQueue = imageAssets.filter((a) => !priorityUrls.has(a.url!));

    const loadSingleImage = (asset: AssetItem): Promise<void> => {
      return new Promise((resolve) => {
        if (!active || !asset.url) {
          resolve();
          return;
        }
        const img = new Image();
        retainedElementsRef.current.push(img);

        const done = () => {
          notifyAsset();
          resolve();
        };

        img.onload = () => {
          if (img.decode) {
            img.decode().then(done).catch(done);
          } else {
            done();
          }
        };
        img.onerror = done;
        img.src = asset.url;
      });
    };

    // Decode priority marks & hero figures first, then drain remaining catalogue at concurrency 2
    Promise.all(priorityAssets.map(loadSingleImage)).then(() => {
      if (!active) return;
      let cursor = 0;
      const runWorker = () => {
        if (!active || cursor >= secondaryQueue.length) return;
        const nextAsset = secondaryQueue[cursor++];
        loadSingleImage(nextAsset).then(() => {
          window.setTimeout(runWorker, 16);
        });
      };
      runWorker();
      runWorker();
    });

    // 3. Background studio video buffer (4.5s mobile Safari fallback)
    const videoAsset = CRITICAL_ASSETS.find((a) => a.type === 'video');
    let videoFallbackTimer: ReturnType<typeof setTimeout> | undefined;
    if (videoAsset && videoAsset.url) {
      const video = document.createElement('video');
      retainedElementsRef.current.push(video);
      video.src = videoAsset.url;
      video.preload = 'auto';
      video.muted = true;
      video.playsInline = true;

      let videoDone = false;
      const handleCanPlay = () => {
        if (videoDone) return;
        videoDone = true;
        if (videoFallbackTimer) clearTimeout(videoFallbackTimer);
        notifyAsset();
        video.removeEventListener('canplaythrough', handleCanPlay);
        video.removeEventListener('error', handleCanPlay);
      };

      video.addEventListener('canplaythrough', handleCanPlay, { once: true });
      video.addEventListener('error', handleCanPlay, { once: true });
      videoFallbackTimer = setTimeout(handleCanPlay, 4500);
      video.load();
    }

    // Background safety completion timeout
    const safetyTimer = setTimeout(() => {
      markAssetsComplete();
    }, 6500);

    return () => {
      active = false;
      clearTimeout(safetyTimer);
      if (videoFallbackTimer) clearTimeout(videoFallbackTimer);
      unlockScrollRef.current?.();
      retainedElementsRef.current = [];
    };
  }, []);

  // Synchronized 60fps/120fps Dot-Matrix Reveal -> Monogram Sharpen -> Zoom-Out to Full NOIRÉ Mark
  useEffect(() => {
    let active = true;
    let rafId = 0;
    const isReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const glowSprite = createRadialGlowSprite();

    let stageSize = computeResponsiveStageSize(window.innerWidth, window.innerHeight);
    let monogramDots: DotMatrixPoint[] = [];
    let wordmarkDots: DotMatrixPoint[] = [];
    let monogramDotRadius = 1.6;
    let wordmarkDotRadius = 1.1;
    let monoReady = false;
    let fullReady = false;

    const monoLoader = new Image();
    const fullLoader = new Image();

    const rebuildMatrices = () => {
      stageSize = computeResponsiveStageSize(window.innerWidth, window.innerHeight);
      const { fullWidth, fullHeight, monogramInitialScale } = stageSize;
      const canvas = canvasRef.current;
      const wrapper = stageWrapperRef.current;

      if (wrapper) {
        wrapper.style.width = `${fullWidth}px`;
        wrapper.style.height = `${fullHeight}px`;
      }

      if (!canvas) return;
      // Render backing buffer at DPR * monogramInitialScale so magnified Stage 1 dots stay razor sharp
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const bufferScale = dpr * monogramInitialScale;
      canvas.width = Math.max(1, Math.round(fullWidth * bufferScale));
      canvas.height = Math.max(1, Math.round(fullHeight * bufferScale));

      const monoBoxW = fullWidth * MONOGRAM_STAGE_BOUNDS.widthRatio;
      const monoBoxH = fullHeight * MONOGRAM_STAGE_BOUNDS.heightRatio;
      // ~38 logical rows -> after 1.85-1.9x Stage 1 zoom, renders as a fine crisp ~5px micro-dot lattice matching reference video
      const monoStep = Math.max(2.5, Math.min(3.5, monoBoxH / 38));
      monogramDotRadius = monoStep * 0.29;

      const wmStep = Math.max(2.8, Math.min(3.8, fullHeight / 32));
      wordmarkDotRadius = wmStep * 0.29;

      if (monoLoader.complete && monoLoader.naturalWidth > 0) {
        monogramDots = sampleDotMatrixFromImage(
          monoLoader,
          monoBoxW,
          monoBoxH,
          monoStep,
          Math.max(2, bufferScale),
          'monogram',
          fullWidth,
          fullHeight
        );
      }
      if (fullLoader.complete && fullLoader.naturalWidth > 0) {
        wordmarkDots = sampleDotMatrixFromImage(
          fullLoader,
          fullWidth,
          fullHeight,
          wmStep,
          Math.max(2, dpr * 1.4),
          'wordmark',
          fullWidth,
          fullHeight
        );
      }
    };

    const tryStartClock = () => {
      if (monoReady && fullReady && startPerfRef.current === null) {
        startPerfRef.current = performance.now();
      }
    };

    monoLoader.onload = () => {
      monoReady = true;
      rebuildMatrices();
      tryStartClock();
    };
    monoLoader.onerror = () => {
      monoReady = true;
      setLogosFailed(true);
      tryStartClock();
    };
    fullLoader.onload = () => {
      fullReady = true;
      rebuildMatrices();
      tryStartClock();
    };
    fullLoader.onerror = () => {
      fullReady = true;
      setLogosFailed(true);
      tryStartClock();
    };

    monoLoader.src = MONOGRAM_LOGO_SRC;
    fullLoader.src = FULL_LOGO_SRC;

    if (monoLoader.complete && monoLoader.naturalWidth > 0) {
      monoReady = true;
    }
    if (fullLoader.complete && fullLoader.naturalWidth > 0) {
      fullReady = true;
    }

    rebuildMatrices();
    tryStartClock();
    window.addEventListener('resize', rebuildMatrices);

    // Safety guard in case logo decode stalls on an offline environment
    const clockFallbackTimer = window.setTimeout(() => {
      if (startPerfRef.current === null) {
        startPerfRef.current = performance.now();
      }
    }, 1500);

    const triggerCurtainExit = () => {
      if (hasExitedRef.current || !active) return;
      hasExitedRef.current = true;

      if (isReducedMotion) {
        unlockScrollRef.current?.();
        onCompleteRef.current();
        return;
      }

      const container = containerRef.current;
      const wrapper = stageWrapperRef.current;
      if (!container) {
        unlockScrollRef.current?.();
        onCompleteRef.current();
        return;
      }

      const tl = gsap.timeline({
        onComplete: () => {
          unlockScrollRef.current?.();
          if (active) {
            onCompleteRef.current();
          }
        },
      });

      if (wrapper) {
        tl.to(wrapper, {
          opacity: 0,
          scale: 0.985,
          duration: 0.28,
          ease: 'power2.in',
        }).to(
          container,
          {
            yPercent: -100,
            duration: 0.62,
            ease: 'power3.inOut',
          },
          '-=0.12'
        );
      } else {
        tl.to(container, {
          yPercent: -100,
          duration: 0.62,
          ease: 'power3.inOut',
        });
      }
    };

    const renderFrame = (now: number) => {
      if (!active) return;
      if (startPerfRef.current === null) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const elapsedMs = Math.max(0, now - startPerfRef.current);
      const assetsReadyAtMs =
        assetsReadyPerfRef.current !== null
          ? Math.max(0, assetsReadyPerfRef.current - startPerfRef.current)
          : null;

      const state = computeDotMatrixTimelineState({
        elapsedMs,
        assetsReadyAtMs,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        reducedMotion: isReducedMotion,
      });

      // Apply exact geometric stage transform (Zoom-Out & Alignment)
      const wrapper = stageWrapperRef.current;
      if (wrapper) {
        wrapper.style.transform = `translate3d(${state.stageTranslateX.toFixed(2)}px, ${state.stageTranslateY.toFixed(2)}px, 0) scale(${state.stageScale.toFixed(5)})`;
      }

      // Update sharp logo PNG opacities without touching pixels/filters
      if (monogramImgRef.current) {
        monogramImgRef.current.style.opacity = state.monogramSharpOpacity.toFixed(4);
      }
      if (fullLogoImgRef.current) {
        fullLogoImgRef.current.style.opacity = state.fullLogoSharpOpacity.toFixed(4);
      }

      // Draw Dot-Matrix Layer onto Canvas (purely black transparent overlay -> clears to zero during sharp hold)
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const { fullWidth } = stageSize;
          const logicalToBuffer = canvas.width / Math.max(1, fullWidth);

          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          const drawDotSet = (
            points: DotMatrixPoint[],
            baseRadius: number,
            layerOpacity: number,
            sweepFront: number,
            glowStrength: number
          ) => {
            if (layerOpacity <= 0.004 || points.length === 0) return;

            ctx.setTransform(logicalToBuffer, 0, 0, logicalToBuffer, 0, 0);

            // Pass 1: Controlled optical bloom halos (preserves pure #000000 grid gaps between dots)
            if (glowSprite) {
              for (let i = 0; i < points.length; i++) {
                const pt = points[i];
                const { haloAlpha, radiusScale } = evaluateDotActivation(
                  pt.order,
                  sweepFront,
                  pt.alpha,
                  glowStrength
                );
                const combinedHalo = haloAlpha * layerOpacity * 0.62;
                if (combinedHalo <= 0.01) continue;
                const haloR = baseRadius * radiusScale * (2.85 + glowStrength * 1.05);
                ctx.globalAlpha = combinedHalo;
                ctx.drawImage(
                  glowSprite,
                  pt.x - haloR,
                  pt.y - haloR,
                  haloR * 2,
                  haloR * 2
                );
              }
            }

            // Pass 2: Razor-sharp glowing dot matrix points
            ctx.fillStyle = '#FFFFFF';
            for (let i = 0; i < points.length; i++) {
              const pt = points[i];
              const { opacity, radiusScale } = evaluateDotActivation(
                pt.order,
                sweepFront,
                pt.alpha,
                glowStrength
              );
              const a = opacity * layerOpacity;
              if (a <= 0.01) continue;
              const r = baseRadius * radiusScale;
              ctx.globalAlpha = a;
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
              ctx.fill();
            }

            ctx.globalAlpha = 1;
          };

          if (state.monogramDotOpacity > 0.004) {
            drawDotSet(
              monogramDots,
              monogramDotRadius,
              state.monogramDotOpacity,
              state.monogramSweepFront,
              state.monogramGlowStrength
            );
          }

          if (state.wordmarkDotOpacity > 0.004) {
            drawDotSet(
              wordmarkDots,
              wordmarkDotRadius,
              state.wordmarkDotOpacity,
              state.wordmarkSweepFront,
              0.72
            );
          }
        }
      }

      if (state.shouldTriggerExit) {
        triggerCurtainExit();
        return;
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      active = false;
      window.clearTimeout(clockFallbackTimer);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', rebuildMatrices);
    };
  }, []);

  return (
    <aside
      ref={containerRef}
      aria-label="Atelier NOIRÉ Storefront Loading Overlay"
      className="fixed inset-0 w-screen h-dvh min-h-dvh z-[99999] flex items-center justify-center bg-[#000000] pointer-events-auto overflow-hidden select-none will-change-transform"
    >
      {/* Screen-reader accessible asset readiness status (visually hidden to preserve pure #000000 canvas) */}
      <div
        role="progressbar"
        aria-label="Storefront asset preload progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="sr-only"
      >
        {assetsReady ? 'Atelier NOIRÉ archive ready' : `Loading archive storefront ${progress}%`}
      </div>

      {/* Shared 2520:1080 Brand Stage: aligns Stage 1 Monogram pixel-for-pixel onto Stage 2 Full Lockup */}
      <div
        ref={stageWrapperRef}
        className="relative flex items-center justify-center will-change-transform origin-center"
        style={{
          width: 'clamp(280px, 42vw, 560px)',
          aspectRatio: '2520 / 1080',
        }}
      >
        {/* Canvas Dot-Matrix Overlay (GPU-friendly glow halos + crisp orthogonal dot matrix) */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        />

        {!logosFailed ? (
          <>
            {/* Stage 1 Razor-Sharp Monogram Crest (2nd provided logo — exact untouched asset) */}
            <img
              ref={monogramImgRef}
              src={MONOGRAM_LOGO_SRC}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="absolute pointer-events-none select-none will-change-[opacity]"
              style={{
                left: `${MONOGRAM_STAGE_BOUNDS.leftRatio * 100}%`,
                top: `${MONOGRAM_STAGE_BOUNDS.topRatio * 100}%`,
                width: `${MONOGRAM_STAGE_BOUNDS.widthRatio * 100}%`,
                height: `${MONOGRAM_STAGE_BOUNDS.heightRatio * 100}%`,
                objectFit: 'contain',
                opacity: 0,
              }}
            />

            {/* Stage 2 Final Razor-Sharp Full Brand Mark (3rd provided logo — exact untouched asset) */}
            <img
              ref={fullLogoImgRef}
              src={FULL_LOGO_SRC}
              alt="NOIRÉ"
              draggable={false}
              className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none will-change-[opacity]"
              style={{ opacity: 0 }}
            />
          </>
        ) : (
          <span className="font-serif-editorial text-3xl sm:text-5xl tracking-[0.34em] text-[#FFFFFF]">
            NOIRÉ
          </span>
        )}
      </div>
    </aside>
  );
};
