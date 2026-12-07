import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  WHATSAPP_CONCIERGE_NUMBER,
  WHATSAPP_DEFAULT_MESSAGE,
  WHATSAPP_ICON_SRC,
  buildWhatsAppConciergeUrl,
  shouldShowWhatsAppButton,
} from './whatsappConcierge';

test('WhatsApp concierge URL targets +353 89 963 6843 with encoded preset message', () => {
  const url = buildWhatsAppConciergeUrl();
  assert.ok(
    url.startsWith(`https://wa.me/${WHATSAPP_CONCIERGE_NUMBER}?text=`),
    'Uses official wa.me link for 353899636843'
  );
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get('text'), WHATSAPP_DEFAULT_MESSAGE);
});

test('WhatsApp icon asset exists cleanly in public assets', () => {
  const assetPath = path.resolve(`public${WHATSAPP_ICON_SRC}`);
  assert.ok(fs.existsSync(assetPath), 'Uploaded WhatsApp icon file exists');
});

test('WhatsApp floating button stays hidden until entrance preload and hero animation both end', () => {
  assert.equal(
    shouldShowWhatsAppButton({
      isPreloaderDone: false,
      isHeroAnimationDone: false,
      isAdminRoute: false,
      isOverlayBlocking: false,
    }),
    false
  );
  assert.equal(
    shouldShowWhatsAppButton({
      isPreloaderDone: true,
      isHeroAnimationDone: false,
      isAdminRoute: false,
      isOverlayBlocking: false,
    }),
    false
  );
  assert.equal(
    shouldShowWhatsAppButton({
      isPreloaderDone: true,
      isHeroAnimationDone: true,
      isAdminRoute: false,
      isOverlayBlocking: true,
    }),
    false
  );
  assert.equal(
    shouldShowWhatsAppButton({
      isPreloaderDone: true,
      isHeroAnimationDone: true,
      isAdminRoute: true,
      isOverlayBlocking: false,
    }),
    false
  );
  assert.equal(
    shouldShowWhatsAppButton({
      isPreloaderDone: true,
      isHeroAnimationDone: true,
      isAdminRoute: false,
      isOverlayBlocking: false,
    }),
    true
  );
});
