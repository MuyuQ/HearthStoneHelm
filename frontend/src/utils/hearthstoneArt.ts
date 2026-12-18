const HEARTHSTONE_ART_CDN = 'https://art.hearthstonejson.com/v1';

/**
 * Checks whether a card ID looks like a valid Hearthstone card identifier
 * (excluding internal unknown placeholders like `DBF_12345`).
 */
export function isValidHearthstoneCardId(cardId: string | null | undefined): boolean {
  const id = String(cardId || '').trim();
  if (!id || id.startsWith('DBF_')) return false;
  return /^[A-Za-z0-9_]+$/.test(id);
}

/**
 * Ordered fallback URLs for the flat horizontal card tile strip shown inside
 * a deck list row (~3 KB WebP first, PNG fallback).
 */
export function getCardTileUrls(cardId: string | null | undefined): string[] {
  if (!isValidHearthstoneCardId(cardId)) return [];
  const encoded = encodeURIComponent(String(cardId).trim());
  return [
    `${HEARTHSTONE_ART_CDN}/tiles/${encoded}.webp`,
    `${HEARTHSTONE_ART_CDN}/tiles/${encoded}.png`,
  ];
}

/**
 * Ordered fallback URLs for the full Chinese card render shown on hover
 * (Retina 512x zhCN first, then 256x zhCN, then 256x enUS).
 */
export function getCardRenderUrls(cardId: string | null | undefined): string[] {
  if (!isValidHearthstoneCardId(cardId)) return [];
  const encoded = encodeURIComponent(String(cardId).trim());
  return [
    `${HEARTHSTONE_ART_CDN}/render/latest/zhCN/512x/${encoded}.png`,
    `${HEARTHSTONE_ART_CDN}/render/latest/zhCN/256x/${encoded}.png`,
    `${HEARTHSTONE_ART_CDN}/render/latest/enUS/256x/${encoded}.png`,
  ];
}
