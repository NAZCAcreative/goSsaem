// Versioned alongside purchase descriptors. All motion and depth data come from the release atlas.
export function exposure(durations, motion, elapsed) {
  const total = durations.reduce((sum, time) => sum + time, 0);
  const t = Math.max(0, elapsed);
  let remaining =
    motion === 'wave' || motion === 'bow' ? Math.min(t, total - 1) : t % total;
  for (let index = 0; index < durations.length; index++) {
    if (remaining < durations[index]) return index;
    remaining -= durations[index];
  }
  return durations.length - 1;
}

export function paintExposure(ctx, image, manifest, frame, options) {
  const [width, height] = manifest.cell;
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;
  if (!options) {
    const [x, y] = frame.cell;
    ctx.drawImage(
      image,
      x * width,
      y * height,
      width,
      height,
      0,
      0,
      width,
      height
    );
    return frame.crown;
  }
  let crown = height;
  for (const layer of manifest.orders[frame.order]) {
    const set = manifest.partSets[frame.parts[layer]];
    const [tile, dx, dy] = manifest.placements[set[options[layer]]];
    if (tile < 0) continue;
    const [x, y, w, h] = manifest.rects[tile];
    ctx.drawImage(image, x, y, w, h, dx, dy, w, h);
    crown = Math.min(crown, dy);
  }
  return crown;
}
