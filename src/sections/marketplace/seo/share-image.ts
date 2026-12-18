import sharp from 'sharp';

export const SHARE_SIZE = { width: 1200, height: 630 };

export async function renderShareImage(input: Buffer) {
  const source = sharp(input, { limitInputPixels: 40_000_000 }).rotate();
  const foreground = await source.clone().resize({ ...SHARE_SIZE, fit: 'inside' }).png().toBuffer();

  return source
    .resize({ ...SHARE_SIZE, fit: 'cover' })
    .flatten({ background: '#ffffff' })
    .blur(32)
    .modulate({ brightness: 0.8 })
    .composite([{ input: foreground, gravity: 'centre' }])
    .jpeg({ quality: 90, chromaSubsampling: '4:4:4' })
    .toBuffer();
}
