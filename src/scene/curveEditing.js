import { transformVec4 } from '../math/mat4.js';

/** Solve the projected painting plane directly; works for both projection types. */
export function pointerToPainting(ndc, mvp, aspect) {
  const [nx, ny] = ndc, z = 0.004;
  const a = mvp[0] - nx * mvp[3], b = mvp[4] - nx * mvp[7];
  const c = mvp[1] - ny * mvp[3], d = mvp[5] - ny * mvp[7];
  const ex = nx * (mvp[11] * z + mvp[15]) - (mvp[8] * z + mvp[12]);
  const ey = ny * (mvp[11] * z + mvp[15]) - (mvp[9] * z + mvp[13]);
  const determinant = a * d - b * c;
  if (Math.abs(determinant) < 1e-10) return null;
  const x = (ex * d - b * ey) / determinant;
  const y = (a * ey - ex * c) / determinant;
  const clip = transformVec4(mvp, [x, y, z, 1]);
  if (clip[3] <= 0 || clip[2] < 0 || clip[2] > clip[3]) return null;
  return [(x / aspect + 1) / 2, (1 - y) / 2];
}

/**
 * Hit testing uses CSS pixels, independently of display pixel density.
 * w6a.js dragUnits() down(): the nearest point closer than R pixels wins
 * (R = 12, as in 'trace-lehimci'). V.X/V.Y become the projection to the canvas.
 */
export function pickControlPoint(segments, kind, px, mvp, aspect, width, height) {
  const R = 12; let best = null, bd = R * R;
  segments.forEach((segment, k) => {
    for (const i of kind === 'bezier' ? [0, 1, 2] : [0]) {
      const [u, v] = segment[i];
      const clip = transformVec4(mvp, [(2 * u - 1) * aspect, 1 - 2 * v, 0.004, 1]);
      if (clip[3] <= 0 || clip[2] < 0 || clip[2] > clip[3]) continue;
      const X = (clip[0] / clip[3] + 1) * width / 2, Y = (1 - clip[1] / clip[3]) * height / 2;
      const d = (X - px[0]) ** 2 + (Y - px[1]) ** 2;
      if (d < bd) { bd = d; best = { segment: k, point: i }; }
    }
  });
  return best;
}

/**
 * Edit a closed Bézier chain, keeping every joint C¹.
 * Source: w6a.js 'trace-lehimci' drag handler and enforce(). The demo keeps one
 * flat array P (joints at 3j); here joint j is segments[j][0] = segments[j−1][3],
 * its incoming handle segments[j−1][2] and its outgoing handle segments[j][1].
 */
export function moveControlPoint(segments, selection, uv) {
  const { segment: k, point } = selection, n = segments.length;
  const prev = segments[(k + n - 1) % n], cur = segments[k], next = segments[(k + 1) % n];
  if (point === 0) {
    // trace-lehimci: a joint is moved by (dx, dy) and both of its handles move with it
    let d = uv.map((x, i) => x - cur[0][i]);
    // added to the demo: limit (dx, dy) so the joint and both handles stay inside the painting (export needs u, v ∈ [0, 1])
    d = d.map((x, i) => Math.max(Math.max(...[cur[0], prev[2], cur[1]].map((p) => -p[i])), Math.min(Math.min(...[cur[0], prev[2], cur[1]].map((p) => 1 - p[i])), x)));
    [cur[0], prev[3], prev[2], cur[1]].forEach((p) => p.forEach((x, i) => { p[i] = x + d[i]; }));
  } else {
    // trace-lehimci enforce(j): the partner handle is mirrored through the joint, b = 2·J − a
    const J = point === 1 ? cur[0] : cur[3], a = cur[point], b = point === 1 ? prev[2] : next[1];
    uv.forEach((x, i) => { a[i] = x; });
    // added to the demo: keep a and its mirror 2·J − a inside the painting
    a.forEach((x, i) => { a[i] = Math.max(Math.max(0, 2 * J[i] - 1), Math.min(Math.min(1, 2 * J[i]), x)); });
    b.forEach((_, i) => { b[i] = 2 * J[i] - a[i]; });
  }
}
