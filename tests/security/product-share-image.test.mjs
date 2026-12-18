import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { renderShareImage } from '../../src/sections/marketplace/seo/share-image.ts';

for (const [width, height] of [[1600, 1000], [600, 900], [1800, 600]]) {
  test(`share image preserves all edges of a ${width}x${height} cover`, async () => {
    const input = await sharp({
      create: { width: width - 60, height: height - 60, channels: 3, background: 'white' },
    }).extend({ top: 30, bottom: 30, left: 30, right: 30, background: 'red' }).png().toBuffer();
    const output = sharp(await renderShareImage(input));
    assert.equal((await output.metadata()).format, 'jpeg');
    const { data, info } = await output.raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height], [1200, 630]);
    const scale = Math.min(1200 / width, 630 / height);
    const dx = Math.round(width * scale / 2) - 5;
    const dy = Math.round(height * scale / 2) - 5;
    for (const x of [600 - dx, 600 + dx]) {
      for (const y of [315 - dy, 315 + dy]) {
        const i = (y * info.width + x) * info.channels;
        assert.ok(data[i] > 220 && data[i + 1] < 30 && data[i + 2] < 30);
      }
    }
  });
}
