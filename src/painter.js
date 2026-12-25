// Worker: paints one texture per message and hands it back as bitmaps.
import * as T from './textures.js';

onmessage = async ({ data: { name, args } }) => {
  const out = T[name](...args), sides = {};
  for (const [side, { canvas, srgb, repeat }] of Object.entries(out.canvas ? { only: out } : out)) {
    // Bitmaps cannot be flipped on their way to the GPU, so they are made upside down
    sides[side] = { image: await createImageBitmap(canvas, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), srgb, repeat };
  }
  postMessage(sides, Object.values(sides).map((s) => s.image));
};
