/**
 * Effect-area geometry. Shapes are plain objects in scene pixels so they can be tested in Node:
 * - { type: "circle", x, y, radius }
 * - { type: "cone", x, y, radius, angle, rotation }   apex at (x, y), rotation in degrees (0 = east)
 * - { type: "rectangle", x, y, width, height, rotation? }   rotated about (x, y)
 * Presets describe the same shapes in feet, relative to the trap's top-left corner.
 */

export const SHAPE_TYPES = Object.freeze(["circle", "cone", "rectangle"]);

const finite = Number.isFinite;

export function isEffectShape(shape) {
  if ( !shape || typeof shape !== "object" || !SHAPE_TYPES.includes(shape.type) ) return false;
  if ( !finite(shape.x) || !finite(shape.y) ) return false;
  if ( shape.rotation !== undefined && !finite(shape.rotation) ) return false;
  switch ( shape.type ) {
    case "circle": return shape.radius > 0;
    case "cone": return shape.radius > 0 && shape.angle > 0 && shape.angle <= 360;
    case "rectangle": return shape.width > 0 && shape.height > 0;
  }
  return false;
}

/** Whether a scene point lies inside a shape (boundary inclusive, with a small tolerance). */
export function pointInShape(shape, { x, y }) {
  const epsilon = 1e-6;
  const dx = x - shape.x;
  const dy = y - shape.y;
  switch ( shape.type ) {
    case "circle":
      return Math.hypot(dx, dy) <= shape.radius + epsilon;
    case "cone": {
      const distance = Math.hypot(dx, dy);
      if ( distance > shape.radius + epsilon ) return false;
      if ( distance < epsilon || shape.angle >= 360 ) return true;
      const direction = Math.atan2(dy, dx) * 180 / Math.PI;
      const offset = ((direction - (shape.rotation ?? 0)) % 360 + 540) % 360 - 180;
      return Math.abs(offset) <= shape.angle / 2 + epsilon;
    }
    case "rectangle": {
      const radians = -(shape.rotation ?? 0) * Math.PI / 180;
      const lx = dx * Math.cos(radians) - dy * Math.sin(radians);
      const ly = dx * Math.sin(radians) + dy * Math.cos(radians);
      return lx >= -epsilon && ly >= -epsilon && lx <= shape.width + epsilon && ly <= shape.height + epsilon;
    }
  }
  return false;
}

/** Convert a preset shape (feet, relative to the trap origin) to scene pixels. */
export function sceneShapeFromPreset(shape, origin, pixelsPerFoot) {
  const scaled = { ...shape, x: origin.x + shape.x * pixelsPerFoot, y: origin.y + shape.y * pixelsPerFoot };
  for ( const key of ["radius", "width", "height"] ) {
    if ( key in shape ) scaled[key] = shape[key] * pixelsPerFoot;
  }
  return scaled;
}

/** Axis-aligned outline points for drawing, as a flat [x0, y0, x1, y1, ...] array. */
export function shapeOutline(shape, segments = 24) {
  const points = [];
  if ( shape.type === "rectangle" ) {
    const radians = (shape.rotation ?? 0) * Math.PI / 180;
    for ( const [lx, ly] of [[0, 0], [shape.width, 0], [shape.width, shape.height], [0, shape.height]] ) {
      points.push(shape.x + lx * Math.cos(radians) - ly * Math.sin(radians),
        shape.y + lx * Math.sin(radians) + ly * Math.cos(radians));
    }
    return points;
  }
  const full = shape.type === "circle" || shape.angle >= 360;
  const span = full ? 360 : shape.angle;
  const start = full ? 0 : (shape.rotation ?? 0) - span / 2;
  if ( !full ) points.push(shape.x, shape.y);
  for ( let i = 0; i <= segments; i++ ) {
    if ( full && i === segments ) break;
    const radians = (start + span * i / segments) * Math.PI / 180;
    points.push(shape.x + shape.radius * Math.cos(radians), shape.y + shape.radius * Math.sin(radians));
  }
  return points;
}
