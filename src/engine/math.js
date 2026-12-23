/**
 * Pure math and pseudo-3D projection helpers.
 */

export function clamp(value, min, max) {
  return Math.max(min, Math.min(value, max));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function accelerate(velocity, accel, dt) {
  return velocity + accel * dt;
}

export function easeIn(a, b, percent) {
  return a + (b - a) * (percent * percent);
}

export function easeOut(a, b, percent) {
  return a + (b - a) * (1 - (1 - percent) * (1 - percent));
}

export function easeInOut(a, b, percent) {
  return a + (b - a) * (-Math.cos(percent * Math.PI) / 2 + 0.5);
}

export function percentRemaining(n, total) {
  return (n % total) / total;
}

export function randomInt(min, max) {
  return Math.round(lerp(min, max, Math.random()));
}

export function randomChoice(options) {
  return options[randomInt(0, options.length - 1)];
}

/**
 * 1D horizontal bounding-box overlap check for arcade road collisions.
 */
export function overlap(x1, w1, x2, w2, percent = 1) {
  const half = percent / 2;
  const min1 = x1 - w1 * half;
  const max1 = x1 + w1 * half;
  const min2 = x2 - w2 * half;
  const max2 = x2 + w2 * half;
  return !(max1 < min2 || min1 > max2);
}

/**
 * Wraps a value cleanly inside [0, max).
 */
export function wrap(start, increment, max) {
  let result = start + increment;
  while (result >= max) result -= max;
  while (result < 0) result += max;
  return result;
}

/**
 * Exponential fog factor in (0, 1], where 1 = crystal clear and 0 = full fog.
 */
export function exponentialFog(distance, density) {
  return 1 / Math.exp(distance * distance * density);
}

/**
 * Projects a 3D world point (p.world) into camera space (p.camera)
 * and 2D screen space (p.screen).
 */
export function project(p, cameraX, cameraY, cameraZ, cameraDepth, width, height, roadWidth) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;

  const safeZ = p.camera.z === 0 ? 0.0001 : p.camera.z;
  p.screen.scale = cameraDepth / safeZ;
  p.screen.x = Math.round(width / 2 + (p.screen.scale * p.camera.x * width) / 2);
  p.screen.y = Math.round(height / 2 - (p.screen.scale * p.camera.y * height) / 2);
  p.screen.w = Math.round((p.screen.scale * roadWidth * width) / 2);
}
