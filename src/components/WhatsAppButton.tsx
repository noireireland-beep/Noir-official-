import React from 'react';
import {
  WHATSAPP_ICON_SRC,
  buildWhatsAppConciergeUrl,
} from '../utils/whatsappConcierge';

interface WhatsAppButtonProps {
  visible: boolean;
  avoidBottomCenterPill?: boolean;
}

export const WhatsAppButton: React.FC<WhatsAppButtonProps> = ({
  visible,
  avoidBottomCenterPill = false,
}) => {
  const href = buildWhatsAppConciergeUrl();

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Message Atelier NOIRÉ on WhatsApp (+353 89 963 6843)"
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
      data-testid="whatsapp-floating-button"
      className={`fixed right-4 sm:right-6 z-[85] w-11 h-11 sm:w-[52px] sm:h-[52px] rounded-full overflow-hidden ring-1 ring-white/20 shadow-[0_12px_32px_rgba(0,0,0,0.75)] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,opacity] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
        avoidBottomCenterPill ? 'bottom-20 sm:bottom-6' : 'bottom-5 sm:bottom-6'
      } ${
        visible
          ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto hover:scale-[1.06] active:scale-[0.95]'
          : 'opacity-0 translate-y-3 scale-90 pointer-events-none'
      }`}
    >
      <img
        src={WHATSAPP_ICON_SRC}
        alt="Chat with Atelier NOIRÉ on WhatsApp"
        draggable={false}
        className="w-full h-full object-contain scale-[1.68] select-none pointer-events-none"
      />
    </a>
  );
};
