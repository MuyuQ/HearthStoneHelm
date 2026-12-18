import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getCardRenderUrls,
  getCardTileUrls,
  isValidHearthstoneCardId,
} from '../src/utils/hearthstoneArt.ts';

test('isValidHearthstoneCardId accepts standard card IDs and rejects placeholders', () => {
  assert.equal(isValidHearthstoneCardId('CORE_SW_108'), true);
  assert.equal(isValidHearthstoneCardId('CATA_EVENT_401'), true);
  assert.equal(isValidHearthstoneCardId('DBF_12345'), false);
  assert.equal(isValidHearthstoneCardId(''), false);
  assert.equal(isValidHearthstoneCardId(null), false);
  assert.equal(isValidHearthstoneCardId('../evil'), false);
});

test('getCardTileUrls returns WebP primary and PNG fallback URLs', () => {
  assert.deepEqual(getCardTileUrls('FIR_911'), [
    'https://art.hearthstonejson.com/v1/tiles/FIR_911.webp',
    'https://art.hearthstonejson.com/v1/tiles/FIR_911.png',
  ]);
  assert.deepEqual(getCardTileUrls('DBF_999'), []);
});

test('getCardRenderUrls returns zhCN 512x, zhCN 256x, and enUS 256x fallbacks', () => {
  assert.deepEqual(getCardRenderUrls('CATA_458'), [
    'https://art.hearthstonejson.com/v1/render/latest/zhCN/512x/CATA_458.png',
    'https://art.hearthstonejson.com/v1/render/latest/zhCN/256x/CATA_458.png',
    'https://art.hearthstonejson.com/v1/render/latest/enUS/256x/CATA_458.png',
  ]);
  assert.deepEqual(getCardRenderUrls(''), []);
});
