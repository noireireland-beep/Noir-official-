import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { 
  COLORWAYS, 
  ARCHIVE_SPECS, 
  CATALOGUE_GALLERY, 
  CataloguePhoto, 
  ColorwayTheme, 
  recommendSize,
  FIT_MODELS,
  FitModel,
  SIZE_SPECIFICATIONS,
} from '../utils/archive-data';
import { RotateCcw, ZoomIn, ZoomOut, X, Ruler, Check } from 'lucide-react';
import { CareModalTab } from './CustomerCareModal';
import { computeActiveSlideFromScroll, stepPerspectiveIndex } from '../utils/mobileStoryNavigation';
import {
  WishlistItem,
  loadWishlist,
  saveWishlist,
  toggleWishlistVariant,
  removeWishlistVariant,
  isVariantWishlisted,
} from '../utils/wishlist';

interface ProductVariantsProps {
  selectedColor: 'carbon' | 'blue-charcoal';
  onSelectColor: (color: 'carbon' | 'blue-charcoal') => void;
  onAddToCart: (colorway: 'carbon' | 'blue-charcoal', size: string) => void;
  onOpenCareModal?: (tab: CareModalTab) => void;
  onReplayStory?: () => void;
  onSizeGuideOpenChange?: (open: boolean) => void;
}

export const ProductVariants: React.FC<ProductVariantsProps> = ({
  selectedColor,
  onSelectColor,
  onAddToCart,
  onOpenCareModal,
  onReplayStory,
  onSizeGuideOpenChange,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const [selectedSize, setSelectedSize] = useState<string>('L');
  const [photoIndex, setPhotoIndex] = useState<number>(0);
  const [customChest, setCustomChest] = useState<number>(100);
  const [showSizeCalculator, setShowSizeCalculator] = useState<boolean>(false);
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState<boolean>(false);
  const [sizeUnit, setSizeUnit] = useState<'cm' | 'in'>('cm');
  const [inspectedSize, setInspectedSize] = useState<'M' | 'L' | 'XL' | 'XXL'>('L');

  // Persistent local wishlist state for saving specific garment variants
  const [wishlist, setWishlist] = useState<WishlistItem[]>(() => loadWishlist());
  const [heartPulse, setHeartPulse] = useState<boolean>(false);
  const [showSavedPanel, setShowSavedPanel] = useState<boolean>(false);

  const openSizeGuideModal = useCallback(() => {
    const active = (['M', 'L', 'XL', 'XXL'] as const).includes(selectedSize as 'M' | 'L' | 'XL' | 'XXL')
      ? (selectedSize as 'M' | 'L' | 'XL' | 'XXL')
      : 'L';
    setInspectedSize(active);
    setIsSizeGuideOpen(true);
  }, [selectedSize]);

  useEffect(() => {
    onSizeGuideOpenChange?.(isSizeGuideOpen);
    if (!isSizeGuideOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSizeGuideOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isSizeGuideOpen, onSizeGuideOpenChange]);

  const isCurrentWishlisted = isVariantWishlisted(wishlist, selectedColor, selectedSize);

  const handleToggleWishlist = () => {
    const result = toggleWishlistVariant(wishlist, selectedColor, selectedSize);
    setWishlist(result.items);
    saveWishlist(result.items);
    if (result.saved) {
      setHeartPulse(true);
      window.setTimeout(() => setHeartPulse(false), 520);
    }
  };

  const handleRemoveWishlistItem = (id: string) => {
    const next = removeWishlistVariant(wishlist, id);
    setWishlist(next);
    saveWishlist(next);
    if (next.length === 0) {
      setShowSavedPanel(false);
    }
  };

  // Merged Fit & Silhouette reference state at bottom of archive box
  const [activeGender, setActiveGender] = useState<'male' | 'female'>('male');
  const maleData = FIT_MODELS.male;
  const femaleData = FIT_MODELS.female;

  const theme: ColorwayTheme = COLORWAYS[selectedColor];
  const isBlue = selectedColor === 'blue-charcoal';
  const photos: CataloguePhoto[] = CATALOGUE_GALLERY[selectedColor] || [];
  const currentPhoto: CataloguePhoto = photos[photoIndex] || photos[0];
  const currentFitModel = activeGender === 'male' ? maleData : femaleData;

  const sizes = ['S', 'M', 'L', 'XL', 'XXL'];

  const mobileStripRef = useRef<HTMLDivElement>(null);
  const mobileCardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const desktopRailRef = useRef<HTMLDivElement>(null);
  const desktopRailItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const scrollRafRef = useRef<number | null>(null);
  const [isZoomed, setIsZoomed] = useState<boolean>(false);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number }>({ x: 50, y: 50 });

  const keepDesktopThumbnailVisible = useCallback((idx: number) => {
    const rail = desktopRailRef.current;
    const item = desktopRailItemRefs.current[idx];
    if (!rail || !item) return;
    const itemTop = item.offsetTop - rail.offsetTop;
    const itemBottom = itemTop + item.offsetHeight;
    if (itemTop < rail.scrollTop + 6) {
      rail.scrollTo({ top: Math.max(0, itemTop - 6), behavior: 'smooth' });
    } else if (itemBottom > rail.scrollTop + rail.clientHeight - 6) {
      rail.scrollTo({ top: itemBottom - rail.clientHeight + 6, behavior: 'smooth' });
    }
  }, []);

  // Reset photo index & mobile horizontal scroll strip when colorway changes
  useEffect(() => {
    setPhotoIndex(0);
    setIsZoomed(false);
    setZoomOrigin({ x: 50, y: 50 });
    if (mobileStripRef.current) {
      mobileStripRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
    if (desktopRailRef.current) {
      desktopRailRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [selectedColor]);

  useEffect(() => {
    setIsZoomed(false);
    setZoomOrigin({ x: 50, y: 50 });
  }, [photoIndex]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const selectDesktopPerspective = useCallback((index: number) => {
    const bounded = Math.max(0, Math.min(photos.length - 1, index));
    setPhotoIndex(bounded);
    keepDesktopThumbnailVisible(bounded);
  }, [photos.length, keepDesktopThumbnailVisible]);

  const scrollMobileSlideTo = useCallback((index: number) => {
    const bounded = Math.max(0, Math.min(photos.length - 1, index));
    setPhotoIndex(bounded);
    const strip = mobileStripRef.current;
    const card = mobileCardRefs.current[bounded];
    if (strip && card) {
      const targetLeft = card.offsetLeft - Math.max(0, (strip.clientWidth - card.clientWidth) / 2);
      strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    }
  }, [photos.length]);

  const handleMobileStripScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const strip = mobileStripRef.current;
      if (!strip) return;
      const offsets = mobileCardRefs.current
        .slice(0, photos.length)
        .map((el) =>
          el ? Math.max(0, el.offsetLeft - Math.max(0, (strip.clientWidth - el.clientWidth) / 2)) : 0
        );
      const nearest = computeActiveSlideFromScroll({
        scrollLeft: strip.scrollLeft,
        slideOffsets: offsets,
      });
      setPhotoIndex((prev) => (prev === nearest ? prev : nearest));
    });
  }, [photos.length]);

  const handleNextPhoto = useCallback(() => {
    setPhotoIndex((prev) => {
      const next = stepPerspectiveIndex({
        currentIndex: prev,
        direction: 1,
        totalCount: photos.length,
      });
      const strip = mobileStripRef.current;
      const card = mobileCardRefs.current[next];
      if (strip && card) {
        const targetLeft = card.offsetLeft - Math.max(0, (strip.clientWidth - card.clientWidth) / 2);
        strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
      }
      keepDesktopThumbnailVisible(next);
      return next;
    });
  }, [photos.length, keepDesktopThumbnailVisible]);

  const handlePrevPhoto = useCallback(() => {
    setPhotoIndex((prev) => {
      const next = stepPerspectiveIndex({
        currentIndex: prev,
        direction: -1,
        totalCount: photos.length,
      });
      const strip = mobileStripRef.current;
      const card = mobileCardRefs.current[next];
      if (strip && card) {
        const targetLeft = card.offsetLeft - Math.max(0, (strip.clientWidth - card.clientWidth) / 2);
        strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
      }
      keepDesktopThumbnailVisible(next);
      return next;
    });
  }, [photos.length, keepDesktopThumbnailVisible]);

  const handleApplyRecommendedSize = () => {
    const rec = recommendSize(customChest);
    setSelectedSize(rec === 'S' ? 'M' : rec);
    setShowSizeCalculator(false);
  };

  return (
    <section 
      id="ledger" 
      ref={sectionRef}
      className="relative py-8 sm:py-12 md:py-16 px-4 sm:px-6 md:px-10 lg:px-14 transition-colors duration-700 border-t scroll-mt-28 overflow-hidden"
      style={{
        backgroundColor: isBlue ? '#14191F' : '#161616',
        borderColor: isBlue ? '#465462' : 'rgba(214, 204, 186, 0.15)',
        color: isBlue ? '#F0F2F4' : '#D6CCBA',
      }}
    >
      {/* Anchor aliases for navigation links */}
      <div id="product-acquisition" className="absolute -top-16" />

      {/* Atmospheric Subtle Studio Gradient */}
      <div 
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isBlue
            ? 'radial-gradient(ellipse 90% 70% at 50% 15%, rgba(38,52,67,0.45) 0%, rgba(20,25,31,0.95) 100%)'
            : 'radial-gradient(ellipse 90% 70% at 50% 15%, rgba(43,42,40,0.45) 0%, rgba(22,22,22,0.95) 100%)',
        }}
      />
      <div className="plate-grain absolute inset-0 pointer-events-none opacity-20" />

      <div className="relative z-10 max-w-7xl mx-auto">
        
        {/* ═══════════════════════════════════════════════════════════════
            LAYER A: EDITORIAL INTRODUCTION HEADER
            Guides the viewer's eye with confident hierarchy & generous whitespace
            ═══════════════════════════════════════════════════════════════ */}
        <header className="mb-6 sm:mb-8 md:mb-10 pb-4 sm:pb-5 border-b border-[#D6CCBA]/15 transition-colors duration-500">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-6">
            
            <div>
              {/* Micro Metadata Strip: pulled up, aligned to grid, dot on the right */}
              <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-mono-archive tracking-[0.22em] uppercase text-[#D6CCBA] -mt-1 mb-1.5">
                <span className="font-medium">ARCHIVE RUN 01 · 88 NUMBERED SETS</span>
                <span 
                  className="w-1.5 h-1.5 rounded-full inline-block shrink-0 shadow-[0_0_8px_currentColor]"
                  style={{ backgroundColor: isBlue ? '#8FA9C4' : '#FF0800' }}
                />
              </div>

              {/* Editorial Title */}
              <div className="flex items-baseline">
                <span className="font-amoresa text-3xl sm:text-4xl md:text-5xl text-[#D6CCBA] font-normal select-none leading-none mr-0.5">
                  G
                </span>
                <h2 className="font-perandory text-2xl sm:text-3xl md:text-4xl uppercase tracking-[0.14em] text-[#D6CCBA] font-light leading-none">
                  arment Archive
                </h2>
              </div>
            </div>

            {/* Sub-Headline: Clear, readable statement */}
            <div className="flex flex-col sm:items-end justify-end gap-1.5">
              <p className="font-serif-editorial italic text-base sm:text-lg md:text-xl text-[#D6CCBA] font-light tracking-tight leading-snug">
                88 sets. Two colourways. No reissue.
              </p>
              <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-mono-archive uppercase tracking-widest text-[#D6CCBA]/60">
                <span>DUBLIN STUDIO DESIGN</span>
                <span className="text-[#D6CCBA]/30">×</span>
                <span>TOTEBAG INCLUDED</span>
              </div>
            </div>

          </div>

          {/* Replay Storytelling Bar: accessible on both mobile and desktop */}
          {onReplayStory && (
            <div className="mt-3.5 pt-3 border-t border-[#D6CCBA]/15 flex items-center justify-between gap-3">
              <span className="text-[10px] sm:text-[11px] font-mono-archive uppercase tracking-[0.16em] text-[#D6CCBA]/70">
                ARCHIVE INTRODUCTION · REPLAY CINEMATIC SEQUENCE
              </span>
              <button
                type="button"
                onClick={onReplayStory}
                className={`min-h-[38px] px-3.5 py-1.5 border font-mono-archive text-[10px] sm:text-[11px] uppercase tracking-[0.18em] font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isBlue
                    ? 'border-[#8FA9C4]/65 bg-[#1B2A3A] text-[#F0F2F4] hover:bg-[#8FA9C4] hover:text-[#111820]'
                    : 'border-[#D6CCBA]/50 bg-[#232220] text-[#F5EFEB] hover:bg-[#F5EFEB] hover:text-[#161616]'
                }`}
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Replay Story</span>
              </button>
            </div>
          )}
        </header>

        {/* ═══════════════════════════════════════════════════════════════
            LAYER B: DUAL-COLOURWAY ARCHITECTURAL DIPTYCH
            BOTH COLOURWAYS FIT SIMULTANEOUSLY INSIDE ANY SCREEN!
            No inventory count shown; clean luxury presentation.
            ═══════════════════════════════════════════════════════════════ */}
        <div className="space-y-4 sm:space-y-6">
          
          {/* 2-Column Side-by-Side Colourway Pedestals */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-5 md:gap-8 items-stretch">
            
            {/* ────────────────── COLOURWAY 01: NOIR / CARBON ────────────────── */}
            <div 
              role="button"
              tabIndex={0}
              aria-pressed={selectedColor === 'carbon'}
              onClick={() => {
                onSelectColor('carbon');
                setPhotoIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectColor('carbon');
                  setPhotoIndex(0);
                }
              }}
              className={`group relative flex flex-col justify-between border p-2.5 sm:p-4 md:p-5 transition-all duration-300 cursor-pointer select-none overflow-hidden ${
                selectedColor === 'carbon'
                  ? 'border-[#F5EFEB] md:border-[#D6CCBA] bg-[#2D2B28] md:bg-[#2B2A28]/60 ring-1 ring-[#F5EFEB]/70 md:ring-[#D6CCBA]/60 shadow-2xl'
                  : 'border-[#D6CCBA]/35 md:border-[#D6CCBA]/25 bg-[#1B1A19] md:bg-[#161616]/90 hover:border-[#D6CCBA]/50 hover:bg-[#2B2A28]/40'
              }`}
            >
              {/* Top Badge Strip */}
              <div className="flex items-center justify-between gap-1.5 sm:gap-2 mb-2 sm:mb-3">
                <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-mono-archive uppercase tracking-[0.12em] sm:tracking-[0.18em] text-[#F5EFEB] sm:text-[#D6CCBA] min-w-0">
                  <span className="w-2 h-2 rounded-full bg-[#FF0800] shrink-0 shadow-[0_0_8px_rgba(255,8,0,0.6)]" />
                  <span className="font-semibold whitespace-nowrap">NOIR / CARBON</span>
                </div>
                
                {selectedColor === 'carbon' ? (
                  <span className="hidden sm:inline-block text-[10px] sm:text-xs font-mono-archive tracking-[0.18em] uppercase px-2.5 py-1 bg-[#D6CCBA] text-[#161616] font-bold shrink-0 shadow-lg">
                    ACTIVE
                  </span>
                ) : (
                  <span className="hidden sm:inline-block text-[10px] sm:text-xs font-mono-archive tracking-[0.18em] uppercase px-2.5 py-1 bg-[#242321] text-[#D6CCBA] border border-[#D6CCBA]/40 group-hover:bg-[#D6CCBA] group-hover:text-[#161616] font-semibold shrink-0 transition-colors shadow-md">
                    SELECT →
                  </span>
                )}
              </div>

              {/* Garment Image Stage: Permanent Iconic First Full-Set Picture */}
              <div 
                className="relative w-full aspect-[4/5] max-h-[380px] sm:max-h-[440px] flex items-center justify-center overflow-hidden border border-[#D6CCBA]/20 md:border-[#D6CCBA]/15 bg-[#201F1D] md:bg-[#191919] p-2 sm:p-3 transition-all duration-500 ease-out"
              >
                <div 
                  className="absolute inset-0 pointer-events-none opacity-65 md:opacity-45"
                  style={{
                    background: 'radial-gradient(ellipse 80% 65% at 50% 50%, #383531 0%, #191817 100%)',
                  }}
                />
                <div className="plate-grain absolute inset-0 pointer-events-none opacity-20" />

                <img 
                  src="/assets/aistudio/lock_in_color_details_designs_and_stitches_from_the_second_picture_clothing_reference_only_lock_in_s_969fe8a9-6386-42e6-a2f5-55ec499a4390_ba8ec28b.png"
                  alt="Atelier NOIRÉ Archive Drop No. 01 — Heavyweight 390 GSM Loopback Cotton Fleece Tracksuit in Noir Carbon"
                  className="relative z-10 w-full h-full max-h-full filter drop-shadow-[0_12px_24px_rgba(0,0,0,0.85)] group-hover:scale-[1.02] transition-transform duration-500 ease-out object-contain object-center"
                  loading="eager"
                />
              </div>

              {/* Bottom Spec Strip */}
              <div className="mt-2 sm:mt-3 pt-2 border-t border-[#D6CCBA]/20 md:border-[#D6CCBA]/15 flex items-center justify-between sm:justify-start gap-1 text-[10px] sm:text-xs font-mono-archive">
                <span className="text-[#D6CCBA] font-medium tracking-wider uppercase truncate">
                  <span className="sm:hidden">Matte Black</span>
                  <span className="hidden sm:inline">Natural Botanical Black</span>
                </span>
                <span
                  className={`sm:hidden px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] shrink-0 ${
                    selectedColor === 'carbon'
                      ? 'bg-[#F5EFEB] text-[#161616]'
                      : 'border border-[#D6CCBA]/45 text-[#D6CCBA]'
                  }`}
                >
                  {selectedColor === 'carbon' ? 'ACTIVE' : 'SELECT →'}
                </span>
              </div>
            </div>

            {/* ────────────────── COLOURWAY 02: BLUE CHARCOAL ────────────────── */}
            <div 
              role="button"
              tabIndex={0}
              aria-pressed={selectedColor === 'blue-charcoal'}
              onClick={() => {
                onSelectColor('blue-charcoal');
                setPhotoIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectColor('blue-charcoal');
                  setPhotoIndex(0);
                }
              }}
              className={`group relative flex flex-col justify-between border p-2.5 sm:p-4 md:p-5 transition-all duration-300 cursor-pointer select-none overflow-hidden ${
                selectedColor === 'blue-charcoal'
                  ? 'border-[#A8C2DC] md:border-[#8FA9C4] bg-[#213142] md:bg-[#263443]/60 ring-1 ring-[#A8C2DC]/70 md:ring-[#8FA9C4]/60 shadow-2xl'
                  : 'border-[#465462]/60 md:border-[#465462]/45 bg-[#161E27] md:bg-[#14191F]/90 hover:border-[#8FA9C4]/50 hover:bg-[#263443]/35'
              }`}
            >
              {/* Top Badge Strip */}
              <div className="flex items-center justify-between gap-1.5 sm:gap-2 mb-2 sm:mb-3">
                <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-mono-archive uppercase tracking-[0.12em] sm:tracking-[0.18em] text-[#F0F2F4] sm:text-[#BBC6D0] min-w-0">
                  <span className="w-2 h-2 rounded-full bg-[#8FA9C4] shrink-0 shadow-[0_0_8px_rgba(143,169,196,0.6)]" />
                  <span className="font-semibold whitespace-nowrap">BLUE CHARCOAL</span>
                </div>
                
                {selectedColor === 'blue-charcoal' ? (
                  <span className="hidden sm:inline-block text-[10px] sm:text-xs font-mono-archive tracking-[0.18em] uppercase px-2.5 py-1 bg-[#8FA9C4] text-[#111820] font-bold shrink-0 shadow-lg">
                    ACTIVE
                  </span>
                ) : (
                  <span className="hidden sm:inline-block text-[10px] sm:text-xs font-mono-archive tracking-[0.18em] uppercase px-2.5 py-1 bg-[#1A232E] text-[#BBC6D0] border border-[#8FA9C4]/40 group-hover:bg-[#8FA9C4] group-hover:text-[#111820] font-semibold shrink-0 transition-colors shadow-md">
                    SELECT →
                  </span>
                )}
              </div>

              {/* Garment Image Stage: Permanent Iconic First Full-Set Picture */}
              <div 
                className="relative w-full aspect-[4/5] max-h-[380px] sm:max-h-[440px] flex items-center justify-center overflow-hidden border border-[#8FA9C4]/25 md:border-[#465462]/40 bg-[#19232E] md:bg-[#151c24] p-2 sm:p-3 transition-all duration-500 ease-out"
              >
                <div 
                  className="absolute inset-0 pointer-events-none opacity-65 md:opacity-40"
                  style={{
                    background: 'radial-gradient(ellipse 80% 65% at 50% 50%, #2C3D4F 0%, #14191F 100%)',
                  }}
                />
                <div className="plate-grain absolute inset-0 pointer-events-none opacity-20" />

                <img 
                  src="/assets/aistudio/2026-11-01_07_13_34.115_0600_bb8a7721.jpg"
                  alt="Atelier NOIRÉ Archive Drop No. 01 — Heavyweight 390 GSM Loopback Cotton Fleece Tracksuit in Blue Charcoal"
                  className="relative z-10 w-full h-full max-h-full filter drop-shadow-[0_12px_24px_rgba(0,0,0,0.85)] group-hover:scale-[1.02] transition-transform duration-500 ease-out object-contain object-center"
                  loading="eager"
                />
              </div>

              {/* Bottom Spec Strip */}
              <div className="mt-2 sm:mt-3 pt-2 border-t border-[#465462]/50 md:border-[#465462]/40 flex items-center justify-between sm:justify-start gap-1 text-[10px] sm:text-xs font-mono-archive">
                <span className="text-[#8FA9C4] font-medium tracking-wider uppercase truncate">
                  <span className="sm:hidden">Dyed Slate</span>
                  <span className="hidden sm:inline">Ethically Dyed Slate</span>
                </span>
                <span
                  className={`sm:hidden px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] shrink-0 ${
                    selectedColor === 'blue-charcoal'
                      ? 'bg-[#A8C2DC] text-[#111820]'
                      : 'border border-[#8FA9C4]/50 text-[#BBC6D0]'
                  }`}
                >
                  {selectedColor === 'blue-charcoal' ? 'ACTIVE' : 'SELECT →'}
                </span>
              </div>
            </div>

          </div>
        </div>

        {/* ═══════════════════════════════════════════════════════════════
            MOBILE HIGH-CONTRAST HORIZONTAL CATALOGUE STRIP (< 768px)
            Archival gallery plates with crisp figure-ground contrast & snap scroll
            ═══════════════════════════════════════════════════════════════ */}
        <div className="md:hidden mt-8 pt-6 border-t border-[#D6CCBA]/20">
          <div className="flex items-end justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2 text-[10px] font-mono-archive tracking-[0.2em] uppercase text-[#D6CCBA]/75 mb-1">
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: isBlue ? '#8FA9C4' : '#FF0800' }}
                />
                <span>{theme.name.toUpperCase()} CATALOGUE</span>
              </div>
              <h3 className="font-serif-editorial text-2xl text-[#FFFFFF] font-light tracking-tight leading-none">
                Inspect Perspectives
              </h3>
            </div>
            <div className="text-right shrink-0">
              <span
                className="text-xs font-mono-archive font-bold tracking-[0.18em] block"
                style={{ color: isBlue ? '#A8C2DC' : '#F5EFEB' }}
              >
                {String(photoIndex + 1).padStart(2, '0')} / {String(photos.length).padStart(2, '0')}
              </span>
              <span className="text-[9px] font-mono-archive uppercase tracking-[0.18em] text-[#D6CCBA]/60">
                SWIPE →
              </span>
            </div>
          </div>

          {/* Horizontal Scroll-Snap Strip with right-edge card peek & per-photo aspect adaptation */}
          <div
            ref={mobileStripRef}
            onScroll={handleMobileStripScroll}
            className="flex items-center overflow-x-auto snap-x snap-mandatory gap-3.5 px-4 -mx-4 pb-3 no-scrollbar scroll-smooth"
            role="region"
            aria-label={`${theme.name} horizontal garment gallery`}
          >
            {photos.map((photo, idx) => {
              const isCardActive = idx === photoIndex;
              return (
                <div
                  key={`${selectedColor}-${photo.id}`}
                  ref={(el) => {
                    mobileCardRefs.current[idx] = el;
                  }}
                  onClick={() => scrollMobileSlideTo(idx)}
                  className={`w-[80vw] max-w-[320px] snap-center shrink-0 border-2 transition-all duration-300 shadow-[0_22px_48px_rgba(0,0,0,0.85)] flex flex-col ${
                    isBlue
                      ? isCardActive
                        ? 'bg-[#101419] border-[#8FA9C4] text-[#F0F2F4] scale-100'
                        : 'bg-[#111820] border-[#465462]/75 text-[#F0F2F4] opacity-85 scale-[0.97]'
                      : isCardActive
                        ? 'bg-[#0A0A0A] border-[#D6CCBA] text-[#F5EFEB] scale-100'
                        : 'bg-[#141414] border-[#D6CCBA]/35 text-[#D6CCBA] opacity-85 scale-[0.97]'
                  }`}
                >
                  {/* Top Deeper-Shade Archival Header */}
                  <div
                    className="px-3.5 py-2 flex items-center justify-between border-b"
                    style={{
                      borderColor: isBlue ? 'rgba(70, 84, 98, 0.55)' : 'rgba(214, 204, 186, 0.2)',
                    }}
                  >
                    <span
                      className="text-[10px] font-mono-archive font-bold uppercase tracking-[0.18em]"
                      style={{ color: isBlue ? '#F0F2F4' : '#FFFFFF' }}
                    >
                      PLATE {String(idx + 1).padStart(2, '0')} · {photo.aspectLabel}
                    </span>
                    <span
                      className="text-[9px] font-mono-archive font-semibold uppercase tracking-[0.16em]"
                      style={{ color: isBlue ? '#8FA9C4' : '#D6CCBA' }}
                    >
                      {theme.name}
                    </span>
                  </div>

                  {/* Adaptive Studio Photo Stage matching exact photo aspect ratio */}
                  <div
                    className="relative w-full overflow-hidden flex items-center justify-center transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                    style={{
                      aspectRatio: photo.aspectRatio,
                      maxHeight: '58vh',
                      backgroundColor: isBlue ? '#101419' : '#141414',
                    }}
                  >
                    <div
                      className="absolute inset-0 pointer-events-none opacity-45"
                      style={{
                        background: isBlue
                          ? 'radial-gradient(ellipse 80% 65% at 50% 50%, #263443 0%, #101419 100%)'
                          : 'radial-gradient(ellipse 80% 65% at 50% 50%, #2B2A28 0%, #141414 100%)',
                      }}
                    />
                    <div className="plate-grain absolute inset-0 pointer-events-none opacity-20" />
                    <img
                      src={photo.src}
                      alt={`Atelier NOIRÉ ${theme.name} — ${photo.title} (${photo.notes})`}
                      className="relative z-10 w-full h-full object-contain drop-shadow-[0_14px_26px_rgba(0,0,0,0.85)]"
                      loading={idx < 3 ? 'eager' : 'lazy'}
                    />
                  </div>

                  {/* Contrasted Deep Archival Caption Plinth */}
                  <div
                    className="px-3.5 py-3 border-t flex flex-col justify-center"
                    style={{
                      borderColor: isBlue ? 'rgba(70, 84, 98, 0.55)' : 'rgba(214, 204, 186, 0.2)',
                    }}
                  >
                    <span
                      className="text-[11px] font-mono-archive font-bold uppercase tracking-[0.16em] block leading-snug"
                      style={{ color: isBlue ? '#F0F2F4' : '#FFFFFF' }}
                    >
                      {photo.title}
                    </span>
                    <p
                      className="mt-1 text-xs font-sans leading-snug line-clamp-2"
                      style={{ color: isBlue ? '#BBC6D0' : '#D6CCBA' }}
                    >
                      {photo.notes}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Synchronized Segmented Progress & 44px Touch Step Controls */}
          <div className="mt-2.5 flex items-center justify-between gap-3">
            <div className="flex-1 flex items-center gap-1" role="tablist" aria-label="Select catalogue perspective">
              {photos.map((photo, idx) => (
                <button
                  key={`dot-${photo.id}`}
                  type="button"
                  role="tab"
                  aria-selected={photoIndex === idx}
                  aria-label={`View perspective ${idx + 1}: ${photo.title}`}
                  onClick={() => scrollMobileSlideTo(idx)}
                  className="flex-1 py-3 cursor-pointer flex items-center"
                >
                  <span
                    className="block w-full h-[3px] transition-all duration-300"
                    style={{
                      backgroundColor:
                        photoIndex === idx
                          ? isBlue
                            ? '#A8C2DC'
                            : '#F5EFEB'
                          : isBlue
                            ? 'rgba(168, 194, 220, 0.25)'
                            : 'rgba(245, 239, 235, 0.22)',
                    }}
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePrevPhoto}
                aria-label="Previous catalogue photo"
                className={`w-11 h-11 flex items-center justify-center border font-mono-archive text-sm font-bold transition-colors cursor-pointer ${
                  isBlue
                    ? 'bg-[#1B2A3A] border-[#8FA9C4] text-[#F0F2F4] hover:bg-[#8FA9C4] hover:text-[#111820]'
                    : 'bg-[#F5EFEB] border-[#F5EFEB] text-[#161616] hover:bg-[#FFFFFF]'
                }`}
              >
                ←
              </button>
              <button
                type="button"
                onClick={handleNextPhoto}
                aria-label="Next catalogue photo"
                className={`w-11 h-11 flex items-center justify-center border font-mono-archive text-sm font-bold transition-colors cursor-pointer ${
                  isBlue
                    ? 'bg-[#A8C2DC] border-[#A8C2DC] text-[#111820] hover:bg-[#F0F2F4]'
                    : 'bg-[#F5EFEB] border-[#F5EFEB] text-[#161616] hover:bg-[#FFFFFF]'
                }`}
              >
                →
              </button>
            </div>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════════════════
            DESKTOP INSPECT PERSPECTIVES STAGE + INDEX RAIL (>= 768px)
            Fixed stage height prevents layout jump on #purchasing-box below;
            stack-rendered GPU opacity crossfade eliminates decode flash.
            ═══════════════════════════════════════════════════════════════ */}
        <div
          id="inspect-perspectives"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              handleNextPhoto();
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              handlePrevPhoto();
            } else if (e.key === 'Escape' && isZoomed) {
              e.preventDefault();
              setIsZoomed(false);
            }
          }}
          aria-label={`${theme.name} perspective inspector`}
          className="hidden md:block mt-10 sm:mt-14 pt-8 sm:pt-10 border-t border-[#D6CCBA]/15 focus:outline-none"
        >
          {/* Header Row */}
          <div className="flex items-end justify-between gap-4 mb-5">
            <div>
              <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-mono-archive tracking-[0.2em] uppercase text-[#D6CCBA]/70 mb-1.5">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: isBlue ? '#8FA9C4' : '#FF0800' }}
                />
                <span>PERSPECTIVE CALIBRATION</span>
                <span className="text-[#D6CCBA]/35">/</span>
                <span style={{ color: isBlue ? '#8FA9C4' : '#D6CCBA' }} className="font-semibold">
                  {theme.name} ONLY
                </span>
              </div>
              <h3 className="font-serif-editorial text-2xl sm:text-3xl text-[#FFFFFF] font-light tracking-tight">
                Inspect Perspectives
              </h3>
            </div>

            <div className="text-right shrink-0">
              <span
                className="text-xs font-mono-archive font-bold tracking-[0.18em] block"
                style={{ color: isBlue ? '#A8C2DC' : '#F5EFEB' }}
              >
                {String(photoIndex + 1).padStart(2, '0')} / {String(photos.length).padStart(2, '0')} PERSPECTIVES
              </span>
              <span className="text-[10px] font-mono-archive uppercase tracking-[0.16em] text-[#D6CCBA]/60">
                CLICK THUMBNAIL · ARROWS ← → · CLICK PHOTO TO ZOOM
              </span>
            </div>
          </div>

          {/* 12-Column Primary Stage + Thumbnail Index Rail */}
          <div className="grid grid-cols-12 gap-5 items-stretch">
            {/* LEFT: Primary Non-Jumping Studio Stage */}
            <div className="col-span-8 lg:col-span-8 xl:col-span-9 flex flex-col">
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
                  const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
                  setZoomOrigin({ x, y });
                  setIsZoomed((prev) => !prev);
                }}
                onMouseMove={(e) => {
                  if (!isZoomed) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
                  const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
                  setZoomOrigin({ x, y });
                }}
                onMouseLeave={() => {
                  if (isZoomed) setIsZoomed(false);
                }}
                className={`relative w-full h-[440px] lg:h-[510px] overflow-hidden border shadow-2xl group select-none ${
                  isZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
                }`}
                style={{
                  backgroundColor: isBlue ? '#101419' : '#121212',
                  borderColor: isBlue ? '#465462' : 'rgba(214, 204, 186, 0.28)',
                }}
              >
                {/* Deeper Ambient Backdrop */}
                <div
                  className="absolute inset-0 pointer-events-none opacity-45"
                  style={{
                    background: isBlue
                      ? 'radial-gradient(ellipse 80% 65% at 50% 50%, #263443 0%, #101419 100%)'
                      : 'radial-gradient(ellipse 80% 65% at 50% 50%, #2B2A28 0%, #121212 100%)',
                  }}
                />
                <div className="plate-grain absolute inset-0 pointer-events-none opacity-20" />

                {/* Stack-rendered garment plates: pure GPU opacity/transform crossfade with zero remount */}
                {photos.map((photo, idx) => {
                  const isActive = idx === photoIndex;
                  return (
                    <div
                      key={`${selectedColor}-${photo.id}`}
                      aria-hidden={!isActive}
                      className={`absolute inset-0 z-10 flex items-center justify-center p-4 lg:p-6 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        isActive
                          ? 'opacity-100 scale-100 pointer-events-auto'
                          : 'opacity-0 scale-[0.985] pointer-events-none'
                      }`}
                    >
                      <img
                        src={photo.src}
                        alt={`Atelier NOIRÉ ${theme.name} — ${photo.title} (${photo.notes})`}
                        className="w-full h-full object-contain drop-shadow-[0_18px_36px_rgba(0,0,0,0.85)] transition-transform duration-200 ease-out"
                        style={
                          isActive && isZoomed
                            ? {
                                transform: 'scale(1.85)',
                                transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                              }
                            : undefined
                        }
                        loading="eager"
                        decoding="async"
                        draggable={false}
                      />
                    </div>
                  );
                })}

                {/* Top-Left Plate Spec Badge */}
                <div className="absolute top-3 left-3 z-20 pointer-events-none">
                  <span
                    className="px-2.5 py-1 border text-[10px] font-mono-archive uppercase tracking-[0.2em] inline-block"
                    style={{
                      backgroundColor: isBlue ? 'rgba(16, 20, 25, 0.86)' : 'rgba(14, 14, 14, 0.86)',
                      borderColor: isBlue ? 'rgba(143, 169, 196, 0.35)' : 'rgba(214, 204, 186, 0.28)',
                      color: isBlue ? '#F0F2F4' : '#F5EFEB',
                    }}
                  >
                    PLATE {String(photoIndex + 1).padStart(2, '0')} · {currentPhoto.aspectLabel} ({currentPhoto.aspectRatio})
                  </span>
                </div>

                {/* Top-Right Detail Zoom Toggle */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomOrigin({ x: 50, y: 50 });
                    setIsZoomed((prev) => !prev);
                  }}
                  aria-label={isZoomed ? 'Reset garment zoom' : 'Zoom garment detail'}
                  className={`absolute top-3 right-3 z-20 min-h-[34px] px-3 py-1.5 border font-mono-archive text-[10px] uppercase tracking-[0.16em] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    isZoomed
                      ? isBlue
                        ? 'bg-[#8FA9C4] border-[#8FA9C4] text-[#111820]'
                        : 'bg-[#F5EFEB] border-[#F5EFEB] text-[#161616]'
                      : isBlue
                        ? 'bg-[#101419]/85 border-[#8FA9C4]/45 text-[#F0F2F4] hover:bg-[#1B2A3A] hover:border-[#8FA9C4]'
                        : 'bg-[#121212]/85 border-[#D6CCBA]/35 text-[#F5EFEB] hover:bg-[#2B2A28] hover:border-[#D6CCBA]'
                  }`}
                >
                  {isZoomed ? (
                    <>
                      <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset Zoom</span>
                    </>
                  ) : (
                    <>
                      <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Zoom Detail</span>
                    </>
                  )}
                </button>

                {/* Crisp Edge Navigation Arrows */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePrevPhoto();
                  }}
                  aria-label="Previous perspective"
                  className={`absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 flex items-center justify-center border font-mono-archive text-base font-semibold transition-colors cursor-pointer ${
                    isBlue
                      ? 'bg-[#101419]/88 border-[#8FA9C4]/45 text-[#F0F2F4] hover:bg-[#8FA9C4] hover:text-[#111820]'
                      : 'bg-[#121212]/88 border-[#D6CCBA]/35 text-[#F5EFEB] hover:bg-[#F5EFEB] hover:text-[#161616]'
                  }`}
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNextPhoto();
                  }}
                  aria-label="Next perspective"
                  className={`absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 flex items-center justify-center border font-mono-archive text-base font-semibold transition-colors cursor-pointer ${
                    isBlue
                      ? 'bg-[#101419]/88 border-[#8FA9C4]/45 text-[#F0F2F4] hover:bg-[#8FA9C4] hover:text-[#111820]'
                      : 'bg-[#121212]/88 border-[#D6CCBA]/35 text-[#F5EFEB] hover:bg-[#F5EFEB] hover:text-[#161616]'
                  }`}
                >
                  →
                </button>
              </div>

              {/* Fixed-Height Archival Caption Plinth (prevents vertical shift on #purchasing-box) */}
              <div
                className="mt-3 px-4 py-3 border flex items-center justify-between gap-4 min-h-[78px]"
                style={{
                  backgroundColor: isBlue ? '#111820' : '#0E0E0E',
                  borderColor: isBlue ? 'rgba(70, 84, 98, 0.55)' : 'rgba(214, 204, 186, 0.2)',
                }}
              >
                <div className="min-w-0">
                  <span
                    className="text-xs sm:text-sm font-mono-archive uppercase tracking-[0.2em] font-bold block truncate"
                    style={{ color: isBlue ? '#A8C2DC' : '#F5EFEB' }}
                  >
                    {currentPhoto.title}
                  </span>
                  <p
                    className="text-xs sm:text-sm font-sans leading-snug mt-1 line-clamp-2"
                    style={{ color: isBlue ? '#D5DEE7' : '#D6CCBA' }}
                  >
                    {currentPhoto.notes}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[11px] font-mono-archive uppercase tracking-[0.18em] text-[#D6CCBA]/75 block whitespace-nowrap">
                    {photoIndex + 1} OF {photos.length}
                  </span>
                </div>
              </div>
            </div>

            {/* RIGHT: Scrollable Thumbnail Perspective Rail matching stage height */}
            <div className="col-span-4 lg:col-span-4 xl:col-span-3 flex flex-col">
              <div
                ref={desktopRailRef}
                role="listbox"
                aria-label="Select perspective thumbnail"
                className="h-[440px] lg:h-[510px] overflow-y-auto pr-1.5 space-y-2 no-scrollbar"
              >
                {photos.map((photo, idx) => {
                  const isSelected = idx === photoIndex;
                  return (
                    <button
                      key={`rail-${selectedColor}-${photo.id}`}
                      ref={(el) => {
                        desktopRailItemRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => selectDesktopPerspective(idx)}
                      className={`w-full text-left p-2.5 border transition-colors duration-200 flex items-center gap-3 cursor-pointer ${
                        isBlue
                          ? isSelected
                            ? 'bg-[#1B2A3A] border-[#8FA9C4] text-[#F0F2F4]'
                            : 'bg-[#111820] border-[#465462]/55 text-[#BBC6D0] hover:border-[#8FA9C4]/70 hover:bg-[#16212E]'
                          : isSelected
                            ? 'bg-[#2B2A28] border-[#F5EFEB] text-[#FFFFFF]'
                            : 'bg-[#101010] border-[#D6CCBA]/20 text-[#D6CCBA]/80 hover:border-[#D6CCBA]/55 hover:bg-[#1B1A19]'
                      }`}
                    >
                      <div
                        className="w-14 h-14 shrink-0 border overflow-hidden flex items-center justify-center p-1"
                        style={{
                          backgroundColor: isBlue ? '#101419' : '#0A0A0A',
                          borderColor: isSelected
                            ? isBlue
                              ? '#8FA9C4'
                              : '#D6CCBA'
                            : 'rgba(214, 204, 186, 0.16)',
                        }}
                      >
                        <img
                          src={photo.src}
                          alt=""
                          aria-hidden="true"
                          className="w-full h-full object-contain"
                          loading="eager"
                          decoding="async"
                          draggable={false}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span
                            className="text-[10px] font-mono-archive font-bold uppercase tracking-[0.18em]"
                            style={{
                              color: isSelected
                                ? isBlue
                                  ? '#A8C2DC'
                                  : '#F5EFEB'
                                : isBlue
                                  ? '#8FA9C4'
                                  : 'rgba(214, 204, 186, 0.65)',
                            }}
                          >
                            {String(idx + 1).padStart(2, '0')} · {photo.aspectLabel}
                          </span>
                          {isSelected && (
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: isBlue ? '#A8C2DC' : '#FF0800' }}
                            />
                          )}
                        </div>
                        <span className="block text-[11px] font-mono-archive uppercase tracking-[0.12em] font-semibold leading-snug line-clamp-2">
                          {photo.title}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Quick Step Footer matching caption height */}
              <div
                className="mt-3 px-3 py-3 border flex items-center justify-between gap-2 min-h-[78px]"
                style={{
                  backgroundColor: isBlue ? '#111820' : '#0E0E0E',
                  borderColor: isBlue ? 'rgba(70, 84, 98, 0.55)' : 'rgba(214, 204, 186, 0.2)',
                }}
              >
                <span className="text-[10px] font-mono-archive uppercase tracking-[0.16em] text-[#D6CCBA]/75">
                  PLATE NAVIGATION
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handlePrevPhoto}
                    aria-label="Previous perspective button"
                    className={`w-10 h-10 flex items-center justify-center border font-mono-archive text-sm font-bold transition-colors cursor-pointer ${
                      isBlue
                        ? 'bg-[#1B2A3A] border-[#8FA9C4] text-[#F0F2F4] hover:bg-[#8FA9C4] hover:text-[#111820]'
                        : 'bg-[#1A1918] border-[#D6CCBA]/55 text-[#F5EFEB] hover:bg-[#F5EFEB] hover:text-[#161616]'
                    }`}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    onClick={handleNextPhoto}
                    aria-label="Next perspective button"
                    className={`w-10 h-10 flex items-center justify-center border font-mono-archive text-sm font-bold transition-colors cursor-pointer ${
                      isBlue
                        ? 'bg-[#A8C2DC] border-[#A8C2DC] text-[#111820] hover:bg-[#F0F2F4]'
                        : 'bg-[#F5EFEB] border-[#F5EFEB] text-[#161616] hover:bg-[#FFFFFF]'
                    }`}
                  >
                    →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════════════════
            SELECT SIZE & PURCHASING BOX (Visible on both Mobile & Desktop)
            Positioned directly beneath the mobile horizontal catalogue & desktop morphing frame
            ═══════════════════════════════════════════════════════════════ */}
        <div
          id="purchasing-box"
          className="mt-6 border-2 p-5 sm:p-7 transition-colors duration-500 shadow-2xl relative scroll-mt-28"
          style={{
            backgroundColor: isBlue ? '#1B2A3A' : '#F5EFEB',
            borderColor: isBlue ? '#8FA9C4' : '#161616',
            color: isBlue ? '#F0F2F4' : '#161616',
            boxShadow: isBlue ? '0 25px 50px -12px rgba(10, 16, 24, 0.85)' : '0 25px 50px -12px rgba(0, 0, 0, 0.75)',
          }}
        >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 lg:gap-8">
                
                {/* Sizing Controls */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
                  <div className="flex flex-wrap items-center justify-between sm:justify-start gap-x-4 gap-y-1.5">
                    <span 
                      className="text-xs font-mono-archive uppercase tracking-[0.2em] font-bold whitespace-nowrap"
                      style={{ color: isBlue ? '#FFFFFF' : '#161616' }}
                    >
                      SELECT SIZE
                    </span>
                    <div className="flex items-center gap-2.5 sm:gap-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={openSizeGuideModal}
                        className="text-[11px] font-mono-archive underline underline-offset-4 cursor-pointer transition-colors font-bold inline-flex items-center gap-1 whitespace-nowrap"
                        style={{ color: isBlue ? '#8FA9C4' : '#161616' }}
                      >
                        <Ruler className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>SIZE GUIDE</span>
                      </button>
                      <span className="opacity-40">&middot;</span>
                      <button
                        type="button"
                        onClick={() => setShowSizeCalculator(!showSizeCalculator)}
                        className="text-[11px] font-mono-archive underline underline-offset-4 cursor-pointer transition-colors font-bold whitespace-nowrap"
                        style={{ color: isBlue ? '#8FA9C4' : '#161616' }}
                      >
                        {showSizeCalculator ? '✕ CLOSE' : 'CALCULATOR'}
                      </button>
                    </div>
                  </div>

                  {/* Size Options */}
                  <div className="flex flex-wrap items-center gap-2">
                    {sizes.map((size) => {
                      const isClosed = size === 'S';
                      return (
                        <button
                          key={size}
                          type="button"
                          disabled={isClosed}
                          onClick={() => {
                            if (!isClosed) setSelectedSize(size);
                          }}
                          className={`h-9 px-3.5 sm:px-4 text-xs font-mono-archive font-bold tracking-wider transition-all border-2 ${
                            isClosed
                              ? isBlue
                                ? 'opacity-35 cursor-not-allowed border-[#465462]/40 text-[#BBC6D0]/40 line-through bg-[#14191F]/50'
                                : 'opacity-35 cursor-not-allowed border-[#161616]/25 text-[#161616]/40 line-through bg-black/5'
                              : selectedSize === size
                                ? isBlue
                                  ? 'bg-[#8FA9C4] text-[#111820] border-[#8FA9C4] shadow-[0_0_15px_rgba(143,169,196,0.5)] font-extrabold scale-[1.02]'
                                  : 'bg-[#161616] text-[#FFFFFF] border-[#161616] shadow-lg font-extrabold scale-[1.02]'
                                : isBlue
                                  ? 'border-[#465462] text-[#F0F2F4] hover:border-[#8FA9C4] hover:text-white bg-[#14191F]/80 cursor-pointer'
                                  : 'border-[#161616]/40 text-[#161616] hover:border-[#161616] hover:bg-white bg-white/70 cursor-pointer'
                          }`}
                          title={isClosed ? 'Size S: Archive Closed' : `Select size ${size}`}
                        >
                          {size} {isClosed && <span className="text-[9px] ml-1 uppercase font-normal tracking-normal not-italic no-underline">[ARCHIVE CLOSED]</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sizing Recommender Slideout if toggled */}
                {showSizeCalculator && (
                  <div 
                    className="p-3.5 border-2 text-xs font-sans space-y-2 animate-fadeIn w-full lg:w-auto shadow-md"
                    style={{
                      backgroundColor: isBlue ? '#141E28' : '#FFFFFF',
                      borderColor: isBlue ? '#8FA9C4' : '#161616',
                      color: isBlue ? '#F0F2F4' : '#161616',
                    }}
                  >
                    <div className="flex justify-between items-center font-mono-archive text-[11px]">
                      <span>Chest Measurement: {customChest} cm</span>
                      <span className="font-bold" style={{ color: isBlue ? '#8FA9C4' : '#161616' }}>
                        Recommended: {recommendSize(customChest) === 'S' ? 'M (S Closed)' : recommendSize(customChest)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min="82"
                        max="126"
                        value={customChest}
                        onChange={(e) => setCustomChest(Number(e.target.value))}
                        className={`w-full ${isBlue ? 'accent-[#8FA9C4]' : 'accent-[#161616]'}`}
                      />
                      <button
                        type="button"
                        onClick={handleApplyRecommendedSize}
                        className="px-3.5 py-1.5 font-mono-archive uppercase text-[10px] tracking-wider border-2 cursor-pointer font-bold shrink-0 shadow-sm"
                        style={{
                          backgroundColor: isBlue ? '#8FA9C4' : '#161616',
                          color: isBlue ? '#111820' : '#FFFFFF',
                          borderColor: isBlue ? '#8FA9C4' : '#161616',
                        }}
                      >
                        Apply {recommendSize(customChest) === 'S' ? 'M' : recommendSize(customChest)}
                      </button>
                    </div>
                  </div>
                )}

                {/* Price, Wishlist Heart & Primary Acquisition CTA */}
                <div className="flex flex-col items-stretch sm:items-end gap-1.5">
                  <style>{`
                    @keyframes wishlistHeartPop {
                      0% { transform: scale(1); }
                      30% { transform: scale(1.36); }
                      60% { transform: scale(0.9); }
                      100% { transform: scale(1); }
                    }
                    @keyframes wishlistRingBurst {
                      0% { transform: scale(0.6); opacity: 0.75; }
                      100% { transform: scale(1.9); opacity: 0; }
                    }
                    .wishlist-heart-pop {
                      animation: wishlistHeartPop 0.48s cubic-bezier(0.22, 1, 0.36, 1) forwards;
                    }
                    .wishlist-ring-burst {
                      animation: wishlistRingBurst 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                    }
                    @media (prefers-reduced-motion: reduce) {
                      .wishlist-heart-pop,
                      .wishlist-ring-burst {
                        animation: none !important;
                      }
                    }
                  `}</style>
                  <div className="flex items-center gap-2.5 sm:gap-3 justify-between sm:justify-end w-full">
                    <div className="text-left sm:text-right hidden sm:block mr-1">
                      <span 
                        className="text-[10px] font-mono-archive uppercase tracking-widest block leading-none font-bold"
                        style={{ color: isBlue ? '#BBC6D0' : '#161616' }}
                      >
                        {theme.name} · SIZE {selectedSize}
                      </span>
                      <span 
                        className="text-xl sm:text-2xl font-serif-editorial font-bold leading-snug"
                        style={{ color: isBlue ? '#FFFFFF' : '#161616' }}
                      >
                        €{ARCHIVE_SPECS.priceEur}
                      </span>
                    </div>

                    {/* Wishlist Heart Toggle Button */}
                    <button
                      type="button"
                      onClick={handleToggleWishlist}
                      aria-pressed={isCurrentWishlisted}
                      aria-label={
                        isCurrentWishlisted
                          ? `Remove ${theme.name} Size ${selectedSize} from saved wishlist`
                          : `Save ${theme.name} Size ${selectedSize} to wishlist`
                      }
                      title={
                        isCurrentWishlisted
                          ? `Saved (${theme.name} · Size ${selectedSize})`
                          : `Save ${theme.name} · Size ${selectedSize}`
                      }
                      className={`relative px-3.5 py-3.5 border transition-all duration-300 cursor-pointer flex items-center justify-center rounded-lg ${
                        isBlue
                          ? isCurrentWishlisted
                            ? 'bg-[#263443] border-[#8FA9C4] text-[#8FA9C4]'
                            : 'bg-[#14191F] border-[#465462] text-[#BBC6D0] hover:border-[#8FA9C4]'
                          : isCurrentWishlisted
                            ? 'bg-[#161616] border-[#FF0800] text-[#FF0800]'
                            : 'bg-white border-[#161616]/25 text-[#161616] hover:border-[#161616]'
                      }`}
                    >
                      {heartPulse && (
                        <span
                          aria-hidden="true"
                          className="wishlist-ring-burst absolute inset-1 rounded-full border-2 pointer-events-none"
                          style={{ borderColor: isBlue ? '#8FA9C4' : '#FF0800' }}
                        />
                      )}
                      <svg
                        viewBox="0 0 24 24"
                        className={`w-4 h-4 sm:w-[18px] sm:h-[18px] transition-transform duration-200 ${
                          heartPulse ? 'wishlist-heart-pop' : ''
                        }`}
                        fill={isCurrentWishlisted ? 'currentColor' : 'none'}
                        stroke="currentColor"
                        strokeWidth={isCurrentWishlisted ? 1.8 : 1.75}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                      </svg>
                    </button>

                    <button
                      type="button"
                      onClick={() => onAddToCart(selectedColor, selectedSize)}
                      className="flex-1 sm:flex-initial px-6 sm:px-8 py-3.5 text-xs sm:text-sm font-mono-archive uppercase tracking-[0.2em] font-bold transition-all duration-300 shadow-2xl flex items-center justify-center gap-3 cursor-pointer hover:brightness-110 active:scale-[0.99]"
                      style={{
                        backgroundColor: isBlue ? '#8FA9C4' : '#161616',
                        color: isBlue ? '#111820' : '#FFFFFF',
                      }}
                    >
                      <span>Acquire {isBlue ? 'Blue Set' : 'Noir Set'} — €{ARCHIVE_SPECS.priceEur}</span>
                      <span>→</span>
                    </button>
                  </div>

                  <div className="flex flex-col items-stretch sm:items-end gap-2 w-full mt-1">
                    {/* Supported Express & Card Payment Options (Strict Architectural Grid) */}
                    <div
                      aria-label="Accepted payment methods"
                      className="grid grid-cols-4 gap-2 w-full sm:w-[344px]"
                    >
                      {[
                        {
                          id: 'card-pay',
                          src: '/assets/payments/card-pay.png',
                          alt: 'Visa and Mastercard card payments accepted',
                        },
                        {
                          id: 'apple-pay',
                          src: '/assets/payments/apple-pay.png',
                          alt: 'Apple Pay express checkout supported',
                        },
                        {
                          id: 'google-pay',
                          src: '/assets/payments/google-pay.png',
                          alt: 'Google Pay express checkout supported',
                        },
                        {
                          id: 'revolut-pay',
                          src: '/assets/payments/revolut-pay.png',
                          alt: 'Revolut Instant Pay accepted',
                        },
                      ].map((method) => (
                        <div
                          key={method.id}
                          className="aspect-[35/12] overflow-hidden border bg-[#141416] flex items-center justify-center shadow-sm"
                          style={{
                            borderColor: isBlue ? 'rgba(143, 169, 196, 0.42)' : 'rgba(22, 22, 22, 0.25)',
                          }}
                        >
                          <img
                            src={method.src}
                            alt={method.alt}
                            className="w-full h-full object-contain select-none"
                            loading="eager"
                            draggable={false}
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 w-full">
                      {wishlist.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowSavedPanel((prev) => !prev)}
                          aria-expanded={showSavedPanel}
                          className="text-[10px] font-mono-archive uppercase tracking-[0.18em] font-bold underline underline-offset-4 cursor-pointer transition-opacity hover:opacity-80"
                          style={{ color: isBlue ? '#8FA9C4' : '#FF0800' }}
                        >
                          {showSavedPanel ? 'Hide Saved' : `Saved Variants (${wishlist.length})`}
                        </button>
                      )}
                      <p
                        className="text-[10px] font-mono-archive tracking-[0.14em] uppercase text-center sm:text-right font-semibold opacity-85"
                        style={{ color: isBlue ? '#BBC6D0' : '#2B2A28' }}
                      >
                        Optional COD · Free 24–48h Irish courier
                      </p>
                    </div>
                  </div>

                  {/* Trust & Fulfillment Badge Row near Acquire CTA */}
                  <ul
                    aria-label="Trust and fulfillment guarantees"
                    className="mt-2 pt-2.5 border-t flex flex-wrap items-center justify-start sm:justify-end gap-x-4 gap-y-1.5 text-[10px] font-mono-archive uppercase tracking-[0.12em] font-semibold w-full"
                    style={{
                      borderColor: isBlue ? 'rgba(70, 84, 98, 0.4)' : 'rgba(22, 22, 22, 0.14)',
                      color: isBlue ? '#BBC6D0' : '#2B2A28',
                    }}
                  >
                    <li className="inline-flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] shrink-0" aria-hidden="true" />
                      <span>Dispatched from Ireland (24–48h Courier)</span>
                    </li>
                    <li className="inline-flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: isBlue ? '#8FA9C4' : '#161616' }} aria-hidden="true" />
                      <span>14-Day Statutory Irish Return Guarantee</span>
                    </li>
                    <li className="inline-flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#FF0800] shrink-0" aria-hidden="true" />
                      <span>Strictly 88 Numbered Pieces — Zero Reissues</span>
                    </li>
                  </ul>

                  {/* Saved Variants Drawer/Panel */}
                  {showSavedPanel && wishlist.length > 0 && (
                    <div
                      className="w-full mt-2 p-3 sm:p-3.5 border rounded-lg text-left"
                      style={{
                        backgroundColor: isBlue ? 'rgba(20, 25, 31, 0.9)' : 'rgba(255, 255, 255, 0.92)',
                        borderColor: isBlue ? '#465462' : 'rgba(22, 22, 22, 0.16)',
                      }}
                    >
                      <div className="flex items-center justify-between mb-2 pb-1.5 border-b" style={{ borderColor: isBlue ? 'rgba(70,84,98,0.4)' : 'rgba(22,22,22,0.1)' }}>
                        <span className="text-[10px] font-mono-archive uppercase tracking-[0.2em] font-bold" style={{ color: isBlue ? '#BBC6D0' : '#161616' }}>
                          Saved Archive Variants ({wishlist.length})
                        </span>
                      </div>
                      <ul className="space-y-1.5">
                        {wishlist.map((item) => {
                          const itemTheme = COLORWAYS[item.colorway];
                          return (
                            <li
                              key={item.id}
                              className="flex items-center justify-between gap-2 text-[11px] font-mono-archive"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectColor(item.colorway);
                                  setSelectedSize(item.size);
                                }}
                                className="text-left hover:underline cursor-pointer font-semibold"
                                style={{ color: isBlue ? '#F0F2F4' : '#161616' }}
                              >
                                {itemTheme.name} · SIZE {item.size}
                              </button>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onAddToCart(item.colorway, item.size)}
                                  className="px-2 py-0.5 text-[10px] uppercase tracking-wider border rounded cursor-pointer"
                                  style={{
                                    borderColor: isBlue ? '#8FA9C4' : '#161616',
                                    color: isBlue ? '#8FA9C4' : '#161616',
                                  }}
                                >
                                  Add
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveWishlistItem(item.id)}
                                  aria-label={`Remove ${itemTheme.name} Size ${item.size} from saved`}
                                  className="px-1.5 py-0.5 text-[10px] opacity-65 hover:opacity-100 cursor-pointer"
                                  style={{ color: isBlue ? '#BBC6D0' : '#161616' }}
                                >
                                  ×
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>

              </div>

              {/* ═══════════════════════════════════════════════════════════════
                  SOPHISTICATED CLIENT CARE & POLICIES ACCESS DOCK
                  Only the buttons, styled with refined architectural luxury aesthetics
                  ═══════════════════════════════════════════════════════════════ */}
              <div 
                className="mt-6 pt-4 border-t flex flex-wrap items-center justify-between gap-3"
                style={{
                  borderColor: isBlue ? 'rgba(70, 84, 98, 0.45)' : 'rgba(22, 22, 22, 0.15)',
                }}
              >
                <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-mono-archive tracking-[0.2em] uppercase font-bold opacity-75">
                  <span 
                    className="w-1.5 h-1.5 rounded-full" 
                    style={{ backgroundColor: isBlue ? '#8FA9C4' : '#FF0800' }} 
                  />
                  <span>CLIENT CARE & POLICIES</span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenCareModal ? onOpenCareModal('returns') : (window.location.hash = '#returns')}
                    className={`group px-3.5 py-2 text-[10px] sm:text-[11px] font-mono-archive uppercase tracking-[0.18em] font-bold border transition-all duration-300 cursor-pointer shadow-sm flex items-center gap-2 ${
                      isBlue
                        ? 'bg-[#14191F] text-[#F0F2F4] border-[#465462] hover:border-[#8FA9C4] hover:bg-[#8FA9C4] hover:text-[#111820]'
                        : 'bg-[#FFFFFF] text-[#161616] border-[#161616]/30 hover:border-[#161616] hover:bg-[#161616] hover:text-[#FFFFFF]'
                    }`}
                  >
                    <span>14-Day Returns & Care</span>
                    <span className="text-[10px] opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">→</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenCareModal ? onOpenCareModal('shipping') : (window.location.hash = '#shipping')}
                    className={`group px-3.5 py-2 text-[10px] sm:text-[11px] font-mono-archive uppercase tracking-[0.18em] font-bold border transition-all duration-300 cursor-pointer shadow-sm flex items-center gap-2 ${
                      isBlue
                        ? 'bg-[#14191F] text-[#F0F2F4] border-[#465462] hover:border-[#8FA9C4] hover:bg-[#8FA9C4] hover:text-[#111820]'
                        : 'bg-[#FFFFFF] text-[#161616] border-[#161616]/30 hover:border-[#161616] hover:bg-[#161616] hover:text-[#FFFFFF]'
                    }`}
                  >
                    <span>Delivery &amp; Payment</span>
                    <span className="text-[10px] opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">→</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenCareModal ? onOpenCareModal('sizing') : (window.location.hash = '#sizing')}
                    className={`group px-3.5 py-2 text-[10px] sm:text-[11px] font-mono-archive uppercase tracking-[0.18em] font-bold border transition-all duration-300 cursor-pointer shadow-sm flex items-center gap-2 ${
                      isBlue
                        ? 'bg-[#14191F] text-[#F0F2F4] border-[#465462] hover:border-[#8FA9C4] hover:bg-[#8FA9C4] hover:text-[#111820]'
                        : 'bg-[#FFFFFF] text-[#161616] border-[#161616]/30 hover:border-[#161616] hover:bg-[#161616] hover:text-[#FFFFFF]'
                    }`}
                  >
                    <span>Sizing Guide & Chart</span>
                    <span className="text-[10px] opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">→</span>
                  </button>
                </div>
              </div>
            </div>

        {/* ═══════════════════════════════════════════════════════════════
            LAYER C: RESTRAINED ARCHIVE SPECIFICATION STRIP
            Unboxed editorial information strip with fine hairlines
            ═══════════════════════════════════════════════════════════════ */}
        <div className="mt-10 sm:mt-14 pt-8 sm:pt-10 border-t border-b border-[#D6CCBA]/15 pb-8 sm:pb-10 transition-colors duration-500">
          
          <div className="flex flex-col items-center text-center gap-2 mb-7">
            <span className="text-[10px] sm:text-xs font-mono-archive uppercase tracking-[0.24em] text-[#D6CCBA]/80">
              STRICTLY NUMBERED · ARCHITECTURAL FABRICATION
            </span>
            <p className="max-w-3xl text-xs sm:text-sm font-sans text-[#D6CCBA] leading-relaxed">
              Heavyweight 390 GSM loopback cotton fleece hoodie paired with tailored 280 GSM structured trousers—engineered for a clean, breathable architectural drape without knee bagging.
            </p>
            <p className="max-w-3xl text-xs sm:text-[13px] font-sans text-[#D6CCBA]/80 leading-relaxed">
              Arrives in an archival presentation box with a numbered Certificate of Origin and complimentary 100% natural fibre embroidered tote bag. Dispatched across all 26 counties of Ireland.
            </p>
          </div>

          {/* 6-Column Unboxed Specification Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6 lg:gap-4 divide-y sm:divide-y-0 divide-[#D6CCBA]/10">
            
            {/* Spec 01: Top Garment */}
            <div className="pt-2 sm:pt-0 sm:pr-3 lg:border-r border-[#D6CCBA]/10">
              <span className="font-mono-archive text-[10px] sm:text-[11px] uppercase tracking-[0.2em] text-[#D6CCBA]/80 block mb-1">
                HOODIE
              </span>
              <p className="font-serif-editorial text-base sm:text-lg text-[#D6CCBA] font-medium leading-tight">
                390 GSM Fleece
              </p>
              <p className="font-sans text-xs text-[#D6CCBA] font-normal mt-1 leading-relaxed">
                Heavyweight loopback cotton fleece hoodie with double-layer hood.
              </p>
            </div>

            {/* Spec 02: Bottom Garment */}
            <div className="pt-2 sm:pt-0 sm:pr-3 lg:border-r border-[#D6CCBA]/10">
              <span className="font-mono-archive text-[10px] sm:text-[11px] uppercase tracking-[0.2em] text-[#D6CCBA]/80 block mb-1">
                TROUSERS
              </span>
              <p className="font-serif-editorial text-base sm:text-lg text-[#D6CCBA] font-medium leading-tight">
                280 GSM Structured
              </p>
              <p className="font-sans text-xs text-[#D6CCBA] font-normal mt-1 leading-relaxed">
                Clean, breathable architectural drape without knee bagging.
              </p>
            </div>

            {/* Spec 03: Allocation */}
            <div className="pt-2 sm:pt-0 sm:pr-3 lg:border-r border-[#D6CCBA]/10">
              <span className="font-mono-archive text-[10px] sm:text-[11px] uppercase tracking-[0.2em] text-[#D6CCBA]/80 block mb-1">
                TOTAL RUN
              </span>
              <p className="font-serif-editorial text-base sm:text-lg text-[#D6CCBA] font-medium leading-tight">
                88 Numbered Sets
              </p>
              <p className="font-sans text-xs text-[#D6CCBA] font-normal mt-1 leading-relaxed">
                44 Noir · 44 Blue worldwide. Zero reissues.
              </p>
            </div>

            {/* Spec 04: Provenance */}
            <div className="pt-2 sm:pt-0 sm:pr-3 lg:border-r border-[#D6CCBA]/10">
              <span className="font-mono-archive text-[10px] sm:text-[11px] uppercase tracking-[0.2em] text-[#D6CCBA]/80 block mb-1">
                ORIGIN
              </span>
              <p className="font-serif-editorial text-base sm:text-lg text-[#D6CCBA] font-medium leading-tight">
                Dublin × Dhaka
              </p>
              <p className="font-sans text-xs text-[#D6CCBA] font-normal mt-1 leading-relaxed">
                Designed in Dublin; dispatched across all 26 counties of Ireland.
              </p>
            </div>

            {/* Spec 05: Presentation */}
            <div className="pt-2 sm:pt-0 sm:pr-3 lg:border-r border-[#D6CCBA]/10">
              <span className="font-mono-archive text-[10px] sm:text-[11px] uppercase tracking-[0.2em] text-[#D6CCBA]/80 block mb-1">
                GIFT BOX
              </span>
              <p className="font-serif-editorial text-base sm:text-lg text-[#D6CCBA] font-medium leading-tight">
                Archival Box &amp; COA
              </p>
              <p className="font-sans text-xs text-[#D6CCBA] font-normal mt-1 leading-relaxed">
                Archival presentation box with numbered Certificate of Origin.
              </p>
            </div>

            {/* Spec 06: Inclusions */}
            <div className="pt-2 sm:pt-0">
              <span className="font-mono-archive text-[10px] sm:text-[11px] uppercase tracking-[0.2em] text-[#FF0800] block mb-1 font-semibold">
                INCLUSIONS
              </span>
              <p className="font-serif-editorial text-base sm:text-lg text-[#D6CCBA] font-medium leading-tight">
                Embroidered Tote
              </p>
              <p className="font-sans text-xs text-[#D6CCBA] font-normal mt-1 leading-relaxed">
                Complimentary 100% natural fibre embroidered tote bag.
              </p>
            </div>

          </div>

          {/* Detailed Specifications & Statutory Care Link Bar */}
          <div className="mt-8 pt-5 border-t border-[#D6CCBA]/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs font-mono-archive">
            <div className="flex items-center gap-2 text-[#D6CCBA]/80">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" />
              <span>Full pattern measurements, fabric composition, 14-day statutory return rights & Irish courier details.</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={openSizeGuideModal}
                className="px-3.5 py-1.5 border border-[#D6CCBA]/30 hover:border-[#D6CCBA] hover:bg-[#D6CCBA] hover:text-[#161616] text-[#D6CCBA] uppercase tracking-wider text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
              >
                Size Guide Table →
              </button>
              <button
                type="button"
                onClick={() => onOpenCareModal ? onOpenCareModal('returns') : (window.location.hash = '#returns')}
                className="px-3.5 py-1.5 border border-[#D6CCBA]/30 hover:border-[#D6CCBA] hover:bg-[#D6CCBA] hover:text-[#161616] text-[#D6CCBA] uppercase tracking-wider text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
              >
                Client Care Dossier →
              </button>
            </div>
          </div>

        </div>

        {/* ═══════════════════════════════════════════════════════════════
            LAYER D: MERGED FIT & SILHOUETTE REFERENCE (AT THE BOTTOM)
            Merged inside the garment archive box at the bottom
            ═══════════════════════════════════════════════════════════════ */}
        <div id="fit-reference" className="mt-10 sm:mt-14 pt-8 sm:pt-10 transition-colors duration-500">
          
          {/* Header & Controls */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-mono-archive tracking-[0.2em] uppercase text-[#D6CCBA]/65 mb-1.5">
                <span 
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: isBlue ? '#8FA9C4' : '#FF0800' }}
                />
                <span>PROPORTION & ARCHIVE PROFILE</span>
                <span className="text-[#D6CCBA]/30">/</span>
                <span className="text-[#D6CCBA]/80 uppercase">FIT REFERENCE</span>
              </div>
              <h3 className="font-serif-editorial text-2xl sm:text-3xl text-[#D6CCBA] font-light tracking-tight">
                Fit & Silhouette Reference
              </h3>
              <p className="font-mono-archive text-[10px] sm:text-[11px] text-[#D6CCBA]/65 tracking-wider mt-1">
                ACCURATE MEASUREMENTS FROM THE STUDIO LOOKBOOK RUN
              </p>
            </div>

            {/* Model Switcher & Measurement Edit Mode Toggle */}
            <div className="flex items-center gap-3">
              <div 
                className="flex items-center p-1 border rounded"
                style={{
                  backgroundColor: isBlue ? '#263443' : '#2B2A28',
                  borderColor: isBlue ? '#465462' : 'rgba(214, 204, 186, 0.25)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setActiveGender('male')}
                  className={`px-3 sm:px-4 py-1.5 text-xs font-mono-archive uppercase tracking-wider rounded transition-colors cursor-pointer ${
                    activeGender === 'male'
                      ? isBlue
                        ? 'bg-[#14191F] text-[#F0F2F4] shadow-sm font-semibold'
                        : 'bg-[#161616] text-[#D6CCBA] shadow-sm font-semibold'
                      : 'text-[#D6CCBA]/60 hover:text-[#D6CCBA]'
                  }`}
                >
                  Male Model Fit
                </button>
                <button
                  type="button"
                  onClick={() => setActiveGender('female')}
                  className={`px-3 sm:px-4 py-1.5 text-xs font-mono-archive uppercase tracking-wider rounded transition-colors cursor-pointer ${
                    activeGender === 'female'
                      ? isBlue
                        ? 'bg-[#14191F] text-[#F0F2F4] shadow-sm font-semibold'
                        : 'bg-[#161616] text-[#D6CCBA] shadow-sm font-semibold'
                      : 'text-[#D6CCBA]/60 hover:text-[#D6CCBA]'
                  }`}
                >
                  Female Model Fit
                </button>
              </div>
            </div>
          </div>

          {/* Fit Stage Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            
            {/* Left: Authoritative Model Fit Photograph */}
            <div className="lg:col-span-5 flex flex-col items-center">
              <div className="w-full flex items-center justify-between text-[10px] sm:text-[11px] font-mono-archive uppercase tracking-wider text-[#D6CCBA]/65 mb-2 pb-1 border-b border-[#D6CCBA]/15">
                <span>{currentFitModel.label}</span>
                <span className="font-semibold" style={{ color: isBlue ? '#8FA9C4' : '#D6CCBA' }}>
                  SIZE {currentFitModel.sizeWorn}
                </span>
              </div>

              <div 
                className="relative w-full aspect-[3/4] max-h-[540px] sm:max-h-[600px] border overflow-hidden flex items-center justify-center p-2 sm:p-3 shadow-2xl"
                style={{
                  backgroundColor: isBlue ? '#12171E' : '#1b1a18',
                  borderColor: isBlue ? '#465462' : 'rgba(214, 204, 186, 0.25)',
                }}
              >
                <div 
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: isBlue
                      ? 'radial-gradient(ellipse 90% 70% at 50% 35%, #263443 0%, #14191F 100%)'
                      : 'radial-gradient(ellipse 90% 70% at 50% 35%, #2B2A28 0%, #161616 100%)',
                  }}
                />
                <div className="plate-grain absolute inset-0 pointer-events-none opacity-20" />

                {(['male', 'female'] as const).map((gender) => {
                  const model = FIT_MODELS[gender];
                  const isActiveModel = activeGender === gender;
                  return (
                    <img
                      key={gender}
                      src={model.image}
                      alt={`${model.label} fit — ${model.heightImperial} (${model.heightCm} cm), ${model.weightKg} kg wearing size ${model.sizeWorn}`}
                      aria-hidden={!isActiveModel}
                      className={`absolute inset-0 z-10 w-full h-full object-contain object-center p-2 sm:p-3 filter contrast-[1.02] transition-opacity duration-300 ease-out ${
                        isActiveModel ? 'opacity-100' : 'opacity-0 pointer-events-none'
                      }`}
                      loading="lazy"
                      decoding="async"
                    />
                  );
                })}
              </div>
            </div>

            {/* Right: Technical Measurements Ledger */}
            <div className="lg:col-span-7 space-y-6">
              <div>
                <span className="text-[10px] sm:text-[11px] font-mono-archive uppercase tracking-[0.2em] text-[#D6CCBA]/55 block mb-1.5">
                  AUTHENTIC MODEL SPECIFICATIONS
                </span>
                <h4 className="font-serif-editorial text-2xl sm:text-3xl font-normal text-[#D6CCBA]">
                  {currentFitModel.label}
                </h4>
                <p className="mt-2 text-xs sm:text-sm text-[#F0F2F4] sm:text-[#D6CCBA] font-normal leading-relaxed font-sans">
                  {currentFitModel.fitNotes}
                </p>
              </div>

              {/* Editable or Display Measurements Table */}
              <div 
                className="border p-5 sm:p-6 space-y-5 shadow-lg"
                style={{
                  backgroundColor: isBlue ? '#19222C' : '#222120',
                  borderColor: isBlue ? '#465462' : 'rgba(214, 204, 186, 0.2)',
                }}
              >
                {/* Row 1: Height & Weight */}
                <div className="grid grid-cols-2 gap-6 pb-4 border-b border-[#D6CCBA]/10">
                  <div>
                    <label className="text-xs font-mono-archive uppercase text-[#D6CCBA]/85 block mb-1">
                      Model Height
                    </label>
                    <span className="text-lg sm:text-xl font-serif-editorial text-[#D6CCBA]">
                      {currentFitModel.heightImperial} <span className="font-mono-archive text-xs text-[#D6CCBA]/85">({currentFitModel.heightCm} cm)</span>
                    </span>
                  </div>

                  <div>
                    <label className="text-xs font-mono-archive uppercase text-[#D6CCBA]/85 block mb-1">
                      Model Weight
                    </label>
                    <span className="text-lg sm:text-xl font-serif-editorial text-[#D6CCBA]">
                      {currentFitModel.weightKg} <span className="font-mono-archive text-xs text-[#D6CCBA]/85">kg ({currentFitModel.weightLbs} lbs)</span>
                    </span>
                  </div>
                </div>

                {/* Row 2: Chest/Bust & Waist */}
                <div className="grid grid-cols-2 gap-6 pb-4 border-b border-[#D6CCBA]/10">
                  <div>
                    <label className="text-xs font-mono-archive uppercase text-[#D6CCBA]/85 block mb-1">
                      {activeGender === 'male' ? 'Chest Circumference' : 'Bust Circumference'}
                    </label>
                    <span className="text-lg sm:text-xl font-serif-editorial text-[#D6CCBA]">
                      {currentFitModel.chestOrBustCm} <span className="font-mono-archive text-xs text-[#D6CCBA]/85">cm</span>
                    </span>
                  </div>

                  <div>
                    <label className="text-xs font-mono-archive uppercase text-[#D6CCBA]/85 block mb-1">
                      Waist Circumference
                    </label>
                    <span className="text-lg sm:text-xl font-serif-editorial text-[#D6CCBA]">
                      {currentFitModel.waistCm} <span className="font-mono-archive text-xs text-[#D6CCBA]/85">cm</span>
                    </span>
                  </div>
                </div>

                {/* Row 3: Garment Size Worn */}
                <div className="grid grid-cols-2 gap-6 items-center">
                  <div>
                    <label className="text-xs font-mono-archive uppercase text-[#D6CCBA]/85 block mb-1">
                      Garment Size Worn
                    </label>
                    <span className="text-lg sm:text-xl font-serif-editorial text-[#D6CCBA] font-bold">
                      Size {currentFitModel.sizeWorn}
                    </span>
                  </div>

                  <div>
                    <span className="text-xs font-mono-archive text-[#D6CCBA]/85 block leading-relaxed">
                      Proportion: Architectural relaxed drape
                    </span>
                  </div>
                </div>
              </div>

              <p className="text-[11px] font-mono-archive text-[#D6CCBA]/75 tracking-wider">
                Note: Unaltered measurements directly from the lookbook session. Never fabricated.
              </p>
            </div>

          </div>

        </div>

      </div>

      {/* ═══════════════════════════════════════════════════════════════
          SIZE COMPARISON & VISUAL FIT GUIDE MODAL (M / L / XL / XXL)
          Portaled into document.body above #noire-header (z-1000) & below CartDrawer (z-2000)
          ═══════════════════════════════════════════════════════════════ */}
      {isSizeGuideOpen && typeof document !== 'undefined' && createPortal((() => {
        const compareSizes = ['M', 'L', 'XL', 'XXL'] as const;
        const activeSpec = SIZE_SPECIFICATIONS[inspectedSize];
        const formatVal = (cm: number) =>
          sizeUnit === 'cm' ? `${cm} cm` : `${(cm / 2.54).toFixed(1)} in`;
        const formatChestRange = (sizeKey: (typeof compareSizes)[number], compact = false) => {
          const ranges: Record<(typeof compareSizes)[number], { cm: string; cmCompact: string; in: string; inCompact: string }> = {
            M: { cm: '95 – 100 cm', cmCompact: '95–100', in: '37.5 – 39.5 in', inCompact: '37.5–39.5"' },
            L: { cm: '101 – 106 cm', cmCompact: '101–106', in: '40.0 – 42.0 in', inCompact: '40–42"' },
            XL: { cm: '107 – 114 cm', cmCompact: '107–114', in: '42.0 – 45.0 in', inCompact: '42–45"' },
            XXL: { cm: '115 – 124 cm', cmCompact: '115–124', in: '45.0 – 49.0 in', inCompact: '45–49"' },
          };
          return compact
            ? ranges[sizeKey][sizeUnit === 'cm' ? 'cmCompact' : 'inCompact']
            : ranges[sizeKey][sizeUnit];
        };
        const fitSummary: Record<(typeof compareSizes)[number], { tag: string; note: string }> = {
          M: { tag: 'Tailored', note: '5\'4"–5\'8" · Studio female model wears M' },
          L: { tag: 'Signature', note: '5\'9"–6\'0" · Studio male model wears L' },
          XL: { tag: 'Extended', note: '6\'0"–6\'2" · Broad shoulders & torso' },
          XXL: { tag: 'Full Volume', note: '6\'2"–6\'4" · Generous oversized silhouette' },
        };

        // Subtle SVG scale delta so garment vectors visibly step up across M -> XXL
        const delta = ({ M: 0, L: 2.5, XL: 5, XXL: 7.5 })[inspectedSize];
        const hLeft = 52 - delta * 0.6;
        const hRight = 124 + delta * 0.6;
        const hBottom = 166 + delta * 0.8;
        const sLeft = 45 - delta * 0.7;
        const sRight = 131 + delta * 0.7;
        const tLeft = 214 - delta * 0.4;
        const tRight = 286 + delta * 0.4;
        const tBottom = 172 + delta * 0.8;

        const accentStroke = isBlue ? '#A8C2DC' : '#FF0800';
        const calloutFill = isBlue ? '#8FA9C4' : '#FF0800';
        const calloutText = isBlue ? '#111820' : '#FFFFFF';
        const secFill = isBlue ? '#1A2736' : '#161616';
        const secStroke = isBlue ? '#8FA9C4' : '#F5EFEB';
        const secText = isBlue ? '#F0F2F4' : '#F5EFEB';

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="size-guide-modal-title"
            data-lenis-prevent="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsSizeGuideOpen(false);
            }}
            className="fixed inset-0 z-[1500] bg-black/82 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto overscroll-contain"
          >
            <div
              className="relative w-full max-w-5xl border shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]"
              style={{
                backgroundColor: isBlue ? '#121922' : '#151514',
                borderColor: isBlue ? '#8FA9C4' : 'rgba(214, 204, 186, 0.35)',
                color: isBlue ? '#F0F2F4' : '#F5EFEB',
              }}
            >
              {/* Modal Header */}
              <div
                className="px-4 sm:px-6 py-3 border-b flex items-center justify-between gap-3 shrink-0"
                style={{
                  backgroundColor: isBlue ? '#182330' : '#1B1A18',
                  borderColor: isBlue ? 'rgba(143, 169, 196, 0.25)' : 'rgba(214, 204, 186, 0.16)',
                }}
              >
                <div className="min-w-0">
                  <span
                    className="text-[10px] font-mono-archive uppercase tracking-[0.2em] font-semibold block truncate"
                    style={{ color: isBlue ? '#8FA9C4' : '#D6CCBA' }}
                  >
                    ARCHIVE DROP 01 · M – XXL COMPARISON
                  </span>
                  <h3
                    id="size-guide-modal-title"
                    className="font-serif-editorial text-lg sm:text-2xl tracking-tight text-white leading-tight mt-0.5 truncate"
                  >
                    Size Comparison &amp; Visual Fit Guide
                  </h3>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div
                    role="group"
                    aria-label="Measurement unit"
                    className="flex border p-0.5"
                    style={{
                      backgroundColor: isBlue ? '#10161E' : '#111110',
                      borderColor: isBlue ? '#465462' : 'rgba(214, 204, 186, 0.28)',
                    }}
                  >
                    {(['cm', 'in'] as const).map((unitOption) => {
                      const activeUnit = sizeUnit === unitOption;
                      return (
                        <button
                          key={unitOption}
                          type="button"
                          onClick={() => setSizeUnit(unitOption)}
                          className={`px-2 sm:px-2.5 py-1 text-[10px] font-mono-archive uppercase tracking-wider font-bold cursor-pointer transition-colors ${
                            activeUnit
                              ? isBlue
                                ? 'bg-[#8FA9C4] text-[#111820]'
                                : 'bg-[#F5EFEB] text-[#161616]'
                              : 'text-[#D6CCBA]/70 hover:text-white'
                          }`}
                        >
                          {unitOption}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsSizeGuideOpen(false)}
                    aria-label="Close size guide modal"
                    className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center border transition-colors cursor-pointer hover:bg-white hover:text-[#161616]"
                    style={{
                      borderColor: isBlue ? 'rgba(143, 169, 196, 0.35)' : 'rgba(214, 204, 186, 0.28)',
                    }}
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Modal Body (Scrollable on constrained viewports, fits comfortably inside 1440x900 desktop) */}
              <div
                data-lenis-prevent="true"
                onWheel={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                className="p-3 sm:p-4 overflow-y-auto overscroll-contain space-y-3"
              >
                {/* Interactive 4-Size Selector Cards (M / L / XL / XXL) */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {compareSizes.map((sz) => {
                    const spec = SIZE_SPECIFICATIONS[sz];
                    const isInspected = inspectedSize === sz;
                    const isSelected = selectedSize === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setInspectedSize(sz)}
                        aria-pressed={isInspected}
                        className={`text-left p-2 sm:p-2.5 border transition-all cursor-pointer relative ${
                          isInspected
                            ? isBlue
                              ? 'bg-[#1F3145] border-[#8FA9C4] ring-1 ring-[#8FA9C4]'
                              : 'bg-[#262421] border-[#F5EFEB] ring-1 ring-[#F5EFEB]'
                            : isBlue
                              ? 'bg-[#16202B] border-[#465462]/60 hover:border-[#8FA9C4]/70'
                              : 'bg-[#1A1918] border-[#D6CCBA]/20 hover:border-[#D6CCBA]/55'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 mb-0.5">
                          <span className="font-mono-archive text-xs sm:text-sm font-extrabold tracking-wider">
                            SIZE {sz}
                          </span>
                          {isSelected && (
                            <span
                              className="text-[9px] font-mono-archive uppercase px-1.5 py-0.5 font-bold shrink-0"
                              style={{
                                backgroundColor: isBlue ? '#8FA9C4' : '#F5EFEB',
                                color: isBlue ? '#111820' : '#161616',
                              }}
                            >
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <p
                          className="text-[10px] font-mono-archive uppercase tracking-wider font-semibold"
                          style={{ color: isBlue ? '#A8C2DC' : '#D6CCBA' }}
                        >
                          {fitSummary[sz].tag}
                        </p>
                        <p className="text-[10.5px] sm:text-[11px] font-mono-archive tabular-nums text-[#D6CCBA]/85 mt-0.5 leading-snug">
                          Chest {formatVal(spec.hoodieChestPitToPitCm)} · Waist {formatVal(spec.trouserWaistRelaxedCm)}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Visual Architectural Blueprint + Proportional Step-Up Scale Side-by-Side */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
                  {/* Technical Garment Schematic with complete A–F Dimension Markers */}
                  <div
                    className="lg:col-span-6 border p-3 flex flex-col justify-between"
                    style={{
                      backgroundColor: isBlue ? '#0F151C' : '#10100F',
                      borderColor: isBlue ? 'rgba(70, 84, 98, 0.5)' : 'rgba(214, 204, 186, 0.2)',
                    }}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono-archive uppercase tracking-[0.18em] mb-1">
                      <span style={{ color: isBlue ? '#8FA9C4' : '#D6CCBA' }}>
                        GARMENT SCHEMATIC · SIZE {inspectedSize}
                      </span>
                      <span className="tabular-nums opacity-75">SPECIMEN A–F</span>
                    </div>

                    <svg
                      viewBox="0 0 340 202"
                      className="w-full h-28 sm:h-32"
                      role="img"
                      aria-label={`Technical dimension schematic A through F for Atelier NOIRE Size ${inspectedSize}`}
                    >
                      {/* Hoodie Silhouette */}
                      <g stroke={isBlue ? '#8FA9C4' : '#D6CCBA'} strokeWidth="1.5" fill="none">
                        <path d="M68 40 C68 18, 108 18, 108 40" />
                        <path d="M74 40 C74 25, 102 25, 102 40" strokeOpacity="0.55" />
                        <path
                          d={`M68 40 L${sLeft} 48 L${20 - delta * 0.4} 110 L${34 - delta * 0.4} 116 L${hLeft} 70 L${hLeft} ${hBottom} L${hRight} ${hBottom} L${hRight} 70 L${142 + delta * 0.4} 116 L${156 + delta * 0.4} 110 L${sRight} 48 L108 40 Z`}
                        />
                        <line x1={hLeft} y1={hBottom - 10} x2={hRight} y2={hBottom - 10} strokeOpacity="0.45" />
                        {/* C: Shoulder Drop Line */}
                        <line x1={sLeft} y1="48" x2={sRight} y2="48" stroke={accentStroke} strokeWidth="1.15" strokeDasharray="3 2" />
                        {/* A: Chest Pit-to-Pit Line */}
                        <line x1={hLeft + 1} y1="88" x2={hRight - 1} y2="88" stroke={accentStroke} strokeWidth="1.15" strokeDasharray="3 2" />
                        {/* B: Body Length Line */}
                        <line x1="88" y1="41" x2="88" y2={hBottom - 1} stroke={accentStroke} strokeWidth="1.15" strokeDasharray="3 2" />
                        {/* D: Sleeve Length Line */}
                        <line x1={sLeft - 7} y1="46" x2={14 - delta * 0.4} y2="108" stroke={accentStroke} strokeWidth="1.15" strokeDasharray="3 2" />
                      </g>

                      {/* Hoodie Callout Badges A, B, C, D */}
                      <circle cx="88" cy="48" r="7.5" fill={secFill} stroke={secStroke} strokeWidth="1" />
                      <text x="88" y="51.2" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={secText}>C</text>

                      <circle cx="88" cy="88" r="7.5" fill={calloutFill} />
                      <text x="88" y="91.2" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={calloutText}>A</text>

                      <circle cx="88" cy="134" r="7.5" fill={secFill} stroke={secStroke} strokeWidth="1" />
                      <text x="88" y="137.2" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={secText}>B</text>

                      <circle cx={26 - delta * 0.5} cy="77" r="7.5" fill={secFill} stroke={secStroke} strokeWidth="1" />
                      <text x={26 - delta * 0.5} y="80.2" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={secText}>D</text>

                      <text x="88" y="194" textAnchor="middle" fontSize="9.2" fill="#D6CCBA" opacity="0.82" fontFamily="monospace">
                        390 GSM HOODIE
                      </text>

                      {/* Structured Trouser Silhouette */}
                      <g stroke={isBlue ? '#8FA9C4' : '#D6CCBA'} strokeWidth="1.5" fill="none">
                        <path d={`M${tLeft} 34 L${tRight} 34 L${tRight + 6} ${tBottom} L264 ${tBottom} L250 96 L236 ${tBottom} L${tLeft - 6} ${tBottom} Z`} />
                        <line x1={tLeft} y1="46" x2={tRight} y2="46" strokeOpacity="0.45" />
                        {/* E: Waist Line */}
                        <line x1={tLeft + 2} y1="40" x2={tRight - 2} y2="40" stroke={accentStroke} strokeWidth="1.15" strokeDasharray="3 2" />
                        {/* F: Outseam Line */}
                        <line x1={tRight + 16} y1="34" x2={tRight + 16} y2={tBottom} stroke={accentStroke} strokeWidth="1.15" strokeDasharray="3 2" />
                      </g>

                      {/* Trouser Callout Badges E, F */}
                      <circle cx="250" cy="40" r="7.5" fill={calloutFill} />
                      <text x="250" y="43.2" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={calloutText}>E</text>

                      <circle cx={tRight + 16} cy="106" r="7.5" fill={secFill} stroke={secStroke} strokeWidth="1" />
                      <text x={tRight + 16} y="109.2" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={secText}>F</text>

                      <text x="250" y="194" textAnchor="middle" fontSize="9.2" fill="#D6CCBA" opacity="0.82" fontFamily="monospace">
                        280 GSM TROUSER
                      </text>
                    </svg>

                    {/* Complete A–F Readout Strip */}
                    <div className="mt-2 pt-2 border-t border-white/10 grid grid-cols-2 gap-x-4 gap-y-1 text-[10.5px] font-mono-archive tabular-nums tracking-[0.06em]">
                      <div className="flex items-center justify-between gap-2 whitespace-nowrap">
                        <span className="opacity-70">A · CHEST</span>
                        <span className="font-bold">{formatVal(activeSpec.hoodieChestPitToPitCm)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 whitespace-nowrap">
                        <span className="opacity-70">B · LENGTH</span>
                        <span className="font-bold">{formatVal(activeSpec.hoodieLengthCm)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 whitespace-nowrap">
                        <span className="opacity-70">C · SHOULDER</span>
                        <span className="font-bold">{formatVal(activeSpec.hoodieShoulderCm)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 whitespace-nowrap">
                        <span className="opacity-70">D · SLEEVE</span>
                        <span className="font-bold">{formatVal(activeSpec.hoodieSleeveCm)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 whitespace-nowrap">
                        <span className="opacity-70">E · WAIST</span>
                        <span className="font-bold">{formatVal(activeSpec.trouserWaistRelaxedCm)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 whitespace-nowrap">
                        <span className="opacity-70">F · OUTSEAM</span>
                        <span className="font-bold">{formatVal(activeSpec.trouserOutseamCm)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Proportional Scale Bars Across M–XXL (Responsive Stack on Mobile — Zero Clipping) */}
                  <div
                    className="lg:col-span-6 border p-3 flex flex-col justify-between gap-2.5"
                    style={{
                      backgroundColor: isBlue ? '#16202B' : '#191817',
                      borderColor: isBlue ? 'rgba(70, 84, 98, 0.5)' : 'rgba(214, 204, 186, 0.18)',
                    }}
                  >
                    <div>
                      <span className="text-[10px] font-mono-archive uppercase tracking-[0.16em] block mb-2 opacity-80">
                        PROPORTIONAL DRAPE SCALING (CHEST &amp; OUTSEAM)
                      </span>
                      <div className="space-y-2">
                        {compareSizes.map((sz) => {
                          const spec = SIZE_SPECIFICATIONS[sz];
                          const isInspected = inspectedSize === sz;
                          const chestPct = Math.round((spec.hoodieChestPitToPitCm / 66) * 100);
                          return (
                            <button
                              key={`bar-${sz}`}
                              type="button"
                              onClick={() => setInspectedSize(sz)}
                              className="w-full text-left cursor-pointer group block"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 text-[10.5px] font-mono-archive mb-1">
                                <span
                                  className={`font-bold ${
                                    isInspected ? 'underline underline-offset-4 text-white' : 'opacity-85 group-hover:opacity-100'
                                  }`}
                                >
                                  SIZE {sz} · {fitSummary[sz].tag}
                                </span>
                                <span className="tabular-nums opacity-85 text-[10px] sm:text-[10.5px]">
                                  Chest {formatVal(spec.hoodieChestPitToPitCm)} / Outseam {formatVal(spec.trouserOutseamCm)}
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-black/45 overflow-hidden">
                                <div
                                  className="h-full transition-all duration-300"
                                  style={{
                                    width: `${chestPct}%`,
                                    backgroundColor: isInspected
                                      ? isBlue
                                        ? '#8FA9C4'
                                        : '#F5EFEB'
                                      : isBlue
                                        ? 'rgba(143, 169, 196, 0.35)'
                                        : 'rgba(214, 204, 186, 0.35)',
                                  }}
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div
                      className="pt-2 border-t text-[11px] font-sans leading-snug"
                      style={{
                        borderColor: isBlue ? 'rgba(70, 84, 98, 0.4)' : 'rgba(214, 204, 186, 0.14)',
                        color: isBlue ? '#BBC6D0' : '#D6CCBA',
                      }}
                    >
                      <span className="font-mono-archive text-[9.5px] uppercase tracking-wider block mb-0.5 opacity-75">
                        FIT NOTE · SIZE {inspectedSize}
                      </span>
                      {fitSummary[inspectedSize].note}. Boxy 390 GSM dropped-shoulder hoodie paired with structured 280 GSM straight-leg trousers.
                    </div>
                  </div>
                </div>

                {/* Responsive Comparison Table — Fits 100% Width on Both Mobile (390px) & Desktop (Zero Scroll Clipping) */}
                <div
                  className="border overflow-hidden"
                  style={{
                    borderColor: isBlue ? 'rgba(70, 84, 98, 0.55)' : 'rgba(214, 204, 186, 0.2)',
                  }}
                >
                  <table className="w-full text-left border-collapse font-mono-archive text-[10px] sm:text-[11px] tabular-nums">
                    <thead>
                      <tr
                        className="border-b uppercase tracking-wider"
                        style={{
                          backgroundColor: isBlue ? '#182330' : '#1E1D1B',
                          borderColor: isBlue ? 'rgba(70, 84, 98, 0.5)' : 'rgba(214, 204, 186, 0.16)',
                        }}
                      >
                        <th className="py-1.5 sm:py-2 px-2 sm:px-3.5 font-bold">
                          <span className="sm:hidden">Spec ({sizeUnit})</span>
                          <span className="hidden sm:inline">Garment Dimension</span>
                        </th>
                        {compareSizes.map((sz) => (
                          <th
                            key={`th-${sz}`}
                            onClick={() => setInspectedSize(sz)}
                            className="py-1.5 sm:py-2 px-1.5 sm:px-3.5 text-center font-bold cursor-pointer"
                            style={{
                              backgroundColor:
                                inspectedSize === sz
                                  ? isBlue
                                    ? 'rgba(143, 169, 196, 0.22)'
                                    : 'rgba(245, 239, 235, 0.14)'
                                  : undefined,
                              color: inspectedSize === sz ? '#FFFFFF' : undefined,
                            }}
                          >
                            {sz}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {[
                        {
                          mobileLabel: 'A · Chest',
                          desktopLabel: 'A · Hoodie Chest (Pit-to-Pit)',
                          getValue: (sz: (typeof compareSizes)[number]) =>
                            formatVal(SIZE_SPECIFICATIONS[sz].hoodieChestPitToPitCm),
                        },
                        {
                          mobileLabel: 'B · Length',
                          desktopLabel: 'B · Hoodie Body Length',
                          getValue: (sz: (typeof compareSizes)[number]) =>
                            formatVal(SIZE_SPECIFICATIONS[sz].hoodieLengthCm),
                        },
                        {
                          mobileLabel: 'C · Shoulder',
                          desktopLabel: 'C · Shoulder Drop Width',
                          getValue: (sz: (typeof compareSizes)[number]) =>
                            formatVal(SIZE_SPECIFICATIONS[sz].hoodieShoulderCm),
                        },
                        {
                          mobileLabel: 'D · Sleeve',
                          desktopLabel: 'D · Sleeve Length',
                          getValue: (sz: (typeof compareSizes)[number]) =>
                            formatVal(SIZE_SPECIFICATIONS[sz].hoodieSleeveCm),
                        },
                        {
                          mobileLabel: 'E · Waist',
                          desktopLabel: 'E · Trouser Waist (Relaxed)',
                          getValue: (sz: (typeof compareSizes)[number]) =>
                            formatVal(SIZE_SPECIFICATIONS[sz].trouserWaistRelaxedCm),
                        },
                        {
                          mobileLabel: 'Inseam',
                          desktopLabel: 'Trouser Inseam',
                          getValue: (sz: (typeof compareSizes)[number]) =>
                            formatVal(SIZE_SPECIFICATIONS[sz].trouserInseamCm),
                        },
                        {
                          mobileLabel: 'F · Outseam',
                          desktopLabel: 'F · Trouser Outseam',
                          getValue: (sz: (typeof compareSizes)[number]) =>
                            formatVal(SIZE_SPECIFICATIONS[sz].trouserOutseamCm),
                        },
                        {
                          mobileLabel: 'Body Chest',
                          desktopLabel: 'Recommended Chest',
                          getValue: (sz: (typeof compareSizes)[number], isMobile: boolean) =>
                            formatChestRange(sz, isMobile),
                        },
                      ].map((row) => (
                        <tr key={row.desktopLabel} className="hover:bg-white/[0.03]">
                          <td className="py-1.5 px-2 sm:px-3.5 text-[#D6CCBA]/90 font-sans text-[11px] sm:text-xs">
                            <span className="sm:hidden">{row.mobileLabel}</span>
                            <span className="hidden sm:inline">{row.desktopLabel}</span>
                          </td>
                          {compareSizes.map((sz) => (
                            <td
                              key={`${row.desktopLabel}-${sz}`}
                              onClick={() => setInspectedSize(sz)}
                              className={`py-1.5 px-1 sm:px-3.5 text-center cursor-pointer whitespace-nowrap ${
                                inspectedSize === sz ? 'font-bold text-white' : 'text-[#D6CCBA]/80'
                              }`}
                              style={{
                                backgroundColor:
                                  inspectedSize === sz
                                    ? isBlue
                                      ? 'rgba(143, 169, 196, 0.14)'
                                      : 'rgba(245, 239, 235, 0.08)'
                                    : undefined,
                              }}
                            >
                              <span className="sm:hidden">{row.getValue(sz, true)}</span>
                              <span className="hidden sm:inline">{row.getValue(sz, false)}</span>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Modal Footer CTA */}
              <div
                className="px-4 sm:px-6 py-2.5 sm:py-3 border-t flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 shrink-0"
                style={{
                  backgroundColor: isBlue ? '#182330' : '#1B1A18',
                  borderColor: isBlue ? 'rgba(143, 169, 196, 0.25)' : 'rgba(214, 204, 186, 0.16)',
                }}
              >
                <p className="text-[10.5px] sm:text-[11px] font-mono-archive text-[#D6CCBA]/75">
                  Size S — Archive Closed · Tolerance ±1 cm across garment-dyed batches.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSize(inspectedSize);
                    setIsSizeGuideOpen(false);
                  }}
                  className="w-full sm:w-auto px-5 py-2 text-xs font-mono-archive uppercase tracking-[0.18em] font-bold flex items-center justify-center gap-2 cursor-pointer transition-all hover:brightness-110"
                  style={{
                    backgroundColor: isBlue ? '#8FA9C4' : '#F5EFEB',
                    color: isBlue ? '#111820' : '#161616',
                  }}
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Select Size {inspectedSize}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })(), document.body)}
    </section>
  );
};
