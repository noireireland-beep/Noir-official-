export const WHATSAPP_CONCIERGE_NUMBER = '353899636843';
export const WHATSAPP_DEFAULT_MESSAGE =
  "Hi Atelier NOIRÉ, I'd like to enquire about Archive Drop 01.";
export const WHATSAPP_ICON_SRC =
  '/assets/aistudio/vecteezy_whatsapp-logo-png-whatsapp-icon-png-whatsapp-transparent_18930464_7547db0e.png';

export function buildWhatsAppConciergeUrl(
  message: string = WHATSAPP_DEFAULT_MESSAGE
): string {
  const cleanMessage = message.trim() || WHATSAPP_DEFAULT_MESSAGE;
  return `https://wa.me/${WHATSAPP_CONCIERGE_NUMBER}?text=${encodeURIComponent(
    cleanMessage
  )}`;
}

export interface WhatsAppVisibilityParams {
  isPreloaderDone: boolean;
  isHeroAnimationDone: boolean;
  isAdminRoute: boolean;
  isOverlayBlocking: boolean;
}

export function shouldShowWhatsAppButton(
  params: WhatsAppVisibilityParams
): boolean {
  return Boolean(
    params.isPreloaderDone &&
      params.isHeroAnimationDone &&
      !params.isAdminRoute &&
      !params.isOverlayBlocking
  );
}
