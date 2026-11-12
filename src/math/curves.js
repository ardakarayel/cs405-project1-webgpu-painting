/**
 * curves — Part D.
 *
 * Points are plain arrays of any dimension: [x, y] in the plane of the
 * painting, or [x, y, z] in world space. Every function must work for both
 * (the tests use 2D and 3D). Return new arrays; never modify the inputs.
 *
 * A piecewise cubic Bézier curve is an array of segments, each segment being
 * four control points [P0, P1, P2, P3]. Consecutive segments share a joint:
 * segments[i][3] equals segments[i + 1][0].
 *
 * Tests: tests/curves.test.js
 */
import { todo } from './todo.js';

/*
 * Source: Week 6 demo library w6a.js, object C6 (lerp, levels, bez, binom,
 * bern, dbez, crBez) and the 'curve-live' Catmull–Rom preset. The demo uses
 * {x, y} points; here every `.x/.y` pair is written as `.map(..., i)` so the
 * same lines work for [x, y] and [x, y, z].
 */

/* ---------------------------------------------------------- Bézier ------ */

// C6.lerp
export const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

// C6.binom, C6.bern
export function binom(n, k) { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; }
export const bern = (n, i, t) => binom(n, i) * Math.pow(t, i) * Math.pow(1 - t, n - i);

/** The four cubic Bernstein basis values [B0(t), B1(t), B2(t), B3(t)]. */
export function bernstein3(t) {
  return [0, 1, 2, 3].map((i) => bern(3, i, t));
}

/**
 * de Casteljau's construction for any number of control points.
 * Returns every level, for drawing the construction:
 *   levels[0] = the input points (n points)
 *   levels[1] = n − 1 interpolated points
 *   …
 *   levels[n − 1] = [the point on the curve]
 */
// C6.levels: all de Casteljau levels; levels[0] = control points, last level = the point on the curve
export function deCasteljau(P, t) {
  const L = [P.map((p) => [...p])];
  while (L[L.length - 1].length > 1) { const Q = L[L.length - 1], R = []; for (let i = 0; i + 1 < Q.length; i++) R.push(lerp(Q[i], Q[i + 1], t)); L.push(R); }
  return L;
}

// C6.bez: Bézier curve of any degree
export function bez(P, t) { const L = deCasteljau(P, t); return L[L.length - 1][0]; }

// C6.dbez: derivative of a Bézier curve: n Σ (P[i+1] − P[i]) B_{n−1,i}
export function dbez(P, t) { const n = P.length - 1; if (n < 1) return P[0].map(() => 0); const D = []; for (let i = 0; i < n; i++) D.push(P[i + 1].map((x, k) => n * (x - P[i][k]))); return bez(D, t); }

/** Point on the cubic Bézier curve with control points p0..p3 at t ∈ [0, 1]. */
export function cubicBezier(p0, p1, p2, p3, t) {
  return bez([p0, p1, p2, p3], t);
}

/** First derivative dB/dt of the cubic Bézier at t (not normalised). */
export function cubicBezierTangent(p0, p1, p2, p3, t) {
  return dbez([p0, p1, p2, p3], t);
}

/* ----------------------------------------------- piecewise, C¹ joints --- */

/**
 * Given the last two control points P2, P3 of one segment, return the P1 of
 * the NEXT segment that makes the joint at P3 C¹-continuous.
 */
// w6a.js 'trace-lehimci' enforce(): b = 2·J − a (handle mirrored through the joint)
export function c1NextControl(p2, p3) {
  return p3.map((x, i) => 2 * x - p2[i]);
}

/**
 * Evaluate a piecewise cubic Bézier at a global parameter u ∈ [0, 1] that
 * runs over the whole curve: with n segments, segment i covers
 * u ∈ [i/n, (i+1)/n]. u = 0 is the first P0, u = 1 the last P3.
 */
// w6a.js 'joints' evalU(u) with u ∈ [0, 3]; here u ∈ [0, 1] is scaled by the segment count
export function evalPiecewise(segments, u) {
  const n = segments.length, s = u * n;
  const k = Math.min(n - 1, Math.floor(s)), t = s - k, Q = segments[k];
  return bez(Q, t);
}

/* ---------------------------- second curve family: implement ONE -------- */
/* The tests skip whichever of the two you leave as a TODO, and fail only   */
/* if you implement neither.                                                */

/**
 * Uniform Catmull–Rom: the segment between p1 and p2 (passes through both),
 * t ∈ [0, 1], with tangents (p2 − p0)/2 at p1 and (p3 − p1)/2 at p2.
 */
// w6a.js 'curve-live' preset 'Catmull–Rom': the four weights, applied per coordinate
export function catmullRom(p0, p1, p2, p3, t) {
  const u = t, u2 = u * u, u3 = u2 * u;
  const w = [(-u3 + 2*u2 - u) / 2, (3*u3 - 5*u2 + 2) / 2,
             (-3*u3 + 4*u2 + u) / 2, (u3 - u2) / 2];
  return p0.map((_, i) => w[0]*p0[i] + w[1]*p1[i] + w[2]*p2[i] + w[3]*p3[i]);
}

// C6.crBez: uniform Catmull–Rom segment between p1 and p2, as a cubic Bézier
export const crBez = (p0, p1, p2, p3) => [p1, p1.map((x, i) => x + (p2[i] - p0[i]) / 6), p2.map((x, i) => x - (p3[i] - p1[i]) / 6), p2];

/** Uniform cubic B-spline basis values [N0(t), N1(t), N2(t), N3(t)]. */
export function bsplineBasis(t) { return todo('curves.bsplineBasis'); }

/** Point on the uniform cubic B-spline segment controlled by p0..p3. */
export function bspline(p0, p1, p2, p3, t) { return todo('curves.bspline'); }
