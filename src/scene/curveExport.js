/**
 * Curve export — Part D.
 *
 * Required JSON format (control points in NORMALISED painting coordinates:
 * u, v ∈ [0, 1], origin at the TOP-LEFT corner of the painting, v downwards,
 * the same as texture coordinates):
 *
 * {
 *   "painting": "kavunlu",
 *   "kind": "bezier-c1",                 // or "catmull-rom" / "bspline"
 *   "segments": [                          // for "bezier-c1": 4 points each
 *     [[0.12, 0.40], [0.18, 0.31], [0.27, 0.30], [0.33, 0.38]],
 *     ...
 *   ],
 *   "points": [[u, v], ...]                // for "catmull-rom" / "bspline"
 * }
 *
 * The painting quad spans x ∈ [−a, a], y ∈ [−1, 1] at z = 0 (a = image
 * width / height), so  u = (x + a) / (2a)  and  v = (1 − y) / 2.
 */
/** Input control points are already in normalised painting coordinates. */
export function curveToJSON(curve) {
  const kind = curve.kind === 'bezier' ? 'bezier-c1' : curve.kind;
  if (!['bezier-c1', 'catmull-rom', 'bspline'].includes(kind)) {
    throw new TypeError('Unsupported curve kind.');
  }
  if (typeof curve.painting !== 'string' || !curve.painting.length) {
    throw new TypeError('A painting ID is required.');
  }
  const copyPoint = (point) => {
    if (!Array.isArray(point) || point.length !== 2 ||
      point.some((value) => !Number.isFinite(value) || value < -1e-12 || value > 1 + 1e-12)) {
      throw new RangeError('Curve points must be finite normalised [u, v] pairs.');
    }
    // w6a.js 'trace-lehimci' exportJSON(): r = v => Math.round(v * 10000) / 10000
    const r = (v) => Math.round(v * 10000) / 10000;
    return point.map((value) => r(Math.max(0, Math.min(1, value))));
  };
  const result = { painting: curve.painting, kind, closed: Boolean(curve.closed) };
  if (kind === 'bezier-c1') {
    if (!Array.isArray(curve.segments) || curve.segments.length === 0) {
      throw new RangeError('A Bézier export needs segments.');
    }
    result.segments = curve.segments.map((segment) => {
      if (!Array.isArray(segment) || segment.length !== 4) {
        throw new RangeError('Each cubic segment needs four control points.');
      }
      return segment.map(copyPoint);
    });
  } else {
    if (!Array.isArray(curve.points) || curve.points.length < 4) {
      throw new RangeError('A spline export needs at least four control points.');
    }
    result.points = curve.points.map(copyPoint);
  }
  return result;
}

/** Provided: save any object as a .json download in the browser. */
export function downloadJSON(obj, filename = 'curve.json') {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
