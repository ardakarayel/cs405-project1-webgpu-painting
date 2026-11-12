/**
 * Camera — Part C.
 *
 * The camera is plain data. viewProjection() turns it into P · V using YOUR
 * mat4.lookAt / mat4.perspective / mat4.orthographic / mat4.multiply.
 *
 * Until those exist it falls back to a fixed "fit the painting to the window"
 * matrix, so the starter shows your painting from the first `npm run dev`.
 * The panel tells you which of the two is active.
 */
import * as mat4 from '../math/mat4.js';
import * as vec3 from '../math/vec3.js';
import { NotImplemented } from '../math/todo.js';

export function createCamera() {
  return {
    // Orbit state as in the Week 4 demos (orbitCam / camEye): eye = camEye(camera, target).
    yaw: 0, pitch: 0, dist: 2.8,
    eye: [0, 0, 2.8],
    target: [0, 0, 0],
    up: [0, 1, 0],
    fovY: Math.PI / 4, // radians
    near: 0.1,
    far: 10,
    projection: 'perspective', // or 'orthographic'
    orthoHeight: 2.2, // world units visible vertically in orthographic mode
  };
}

/* Orbit eye on a sphere around the target, as camEye in the Week 4 demo library (w4lib.js). */
export const camEye = (st, target = [0, 0, 0]) => [
  target[0] + st.dist * Math.cos(st.pitch) * Math.sin(st.yaw),
  target[1] + st.dist * Math.sin(st.pitch),
  target[2] + st.dist * Math.cos(st.pitch) * Math.cos(st.yaw)];

/**
 * Near and far plane corners in world space, ordered around each rectangle.
 * Same construction as the Week 4 demo lookat-cam: the camera frame u, v, w,
 * then corner = eye + d·(−w) + sx·hw·u + sy·hh·v.
 */
export function frustumCorners(cam, aspect) {
  const { eye, target, up } = cam, persp = cam.projection !== 'orthographic';
  const w = vec3.normalize(vec3.sub(eye, target)), u = vec3.normalize(vec3.cross(up, w)), v = vec3.cross(w, u);
  const corner = (d, sx, sy) => { const hh = persp ? Math.tan(cam.fovY / 2) * d : cam.orthoHeight / 2, hw = hh * aspect;
    return vec3.add(vec3.add(eye, vec3.scale(vec3.scale(w, -1), d)), vec3.add(vec3.scale(u, sx * hw), vec3.scale(v, sy * hh))); };
  const nr = [corner(cam.near, -1, -1), corner(cam.near, 1, -1), corner(cam.near, 1, 1), corner(cam.near, -1, 1)];
  const fr = [corner(cam.far, -1, -1), corner(cam.far, 1, -1), corner(cam.far, 1, 1), corner(cam.far, -1, 1)];
  return [...nr, ...fr];
}

/**
 * @param {object} cam     from createCamera()
 * @param {number} aspect  canvas width / height
 * @param {number} paintingAspect  image width / height (only used by the fallback)
 * @returns {{ matrix: Float32Array, fallback: boolean, missing?: string }}
 */
export function viewProjection(cam, aspect, paintingAspect = 1) {
  try {
    const view = mat4.lookAt(cam.eye, cam.target, cam.up);
    let proj;
    if (cam.projection === 'orthographic') {
      const h = cam.orthoHeight / 2, w = h * aspect;
      proj = mat4.orthographic(-w, w, -h, h, cam.near, cam.far);
    } else {
      proj = mat4.perspective(cam.fovY, aspect, cam.near, cam.far);
    }
    return { matrix: mat4.multiply(proj, view), fallback: false };
  } catch (e) {
    if (!(e instanceof NotImplemented)) throw e;
    return { matrix: fitMatrix(aspect, paintingAspect), fallback: true, missing: e.message };
  }
}

/**
 * Placeholder used until Part C works: scales the painting quad (height 2,
 * width 2·paintingAspect, centred at the origin in the z = 0 plane) to fit
 * the canvas, and maps world z to depth so that +z is in front.
 * There is no camera here — do not build on this.
 */
function fitMatrix(aspect, paintingAspect) {
  const s = 0.92 * Math.min(1, aspect / paintingAspect);
  return new Float32Array([
    s / aspect, 0, 0, 0,
    0, s, 0, 0,
    0, 0, -0.05, 0,
    0, 0, 0.5, 1,
  ]);
}
