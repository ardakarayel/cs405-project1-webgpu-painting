import { bez, dbez, crBez } from '../math/curves.js';

/** Closed trace around the foreground melon slice in normalised image coordinates. */
export function createMelonSegments() {
  const anchors = [[0.185, 0.62], [0.50, 0.825], [0.82, 0.68], [0.50, 0.55]];
  // w6a.js C6.crBez: each segment is the Catmull–Rom piece through the anchors,
  // written as a cubic Bézier. Neighbouring pieces share a tangent, so every
  // joint (the closing one too) is C¹.
  const n = anchors.length;
  // each segment gets its own point arrays (the demo's flat P array shares joints; moveControlPoint moves both copies)
  return anchors.map((_, k) => crBez(anchors[(k + n - 1) % n], anchors[k], anchors[(k + 1) % n], anchors[(k + 2) % n]).map((p) => [...p]));
}

/** Position and tangent in painting space; u wraps around the closed curve. */
export function curvePose(segments, kind, u, aspect) {
  // w6a.js 'joints' evalU: segment k = floor(u·n), local t = u·n − k (u wraps: closed curve)
  const n = segments.length, s = ((u % 1 + 1) % 1) * n;
  const k = Math.min(n - 1, Math.floor(s)), t = s - k;
  let Q = segments[k];
  // w6a.js 'three-curves': Catmull–Rom piece through anchors k−1 … k+2, as a Bézier
  if (kind === 'catmull-rom') Q = crBez(segments[(k + n - 1) % n][0], segments[k][0], segments[(k + 1) % n][0], segments[(k + 2) % n][0]);
  // w6a.js 'arc-length': p = bez(P, t), d = dbez(P, t); the object is turned by d
  const p = bez(Q, t), d = dbez(Q, t);
  return {
    position: [(2 * p[0] - 1) * aspect, 1 - 2 * p[1], 0.035],
    // Image v points down; world y points up. The x scale depends on image aspect.
    tangent: [2 * aspect * d[0], -2 * d[1], 0],
  };
}
