/**
 * Entry point: wires GPU, painting, camera, scene and UI together and runs
 * the render loop. You will edit this file a little (camera controls, views);
 * most of your work goes into src/math/ and src/scene/.
 *
 *   p_clip = P · V · M · p_object
 */
import './ui/style.css';
import { initWebGPU, showFatal } from './render/gpu.js';
import { Renderer, DEPTH_FORMAT } from './render/renderer.js';
import { Painting } from './render/painting.js';
import { Frustum } from './render/frustum.js';
import { createCamera, viewProjection, camEye } from './scene/camera.js';
import { createScene } from './scene/scene.js';
import { createPaintingCurve } from './scene/paintingCurve.js';
import { createPanel } from './ui/panel.js';
import { Stats } from './ui/stats.js';
import { attachPointer } from './ui/input.js';
import { PAINTINGS, DEFAULT_PAINTING, paintingURL } from './config.js';
import * as mat4 from './math/mat4.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

async function main() {
  const canvas = document.getElementById('gfx');
  const gpu = await initWebGPU(canvas);
  const renderer = new Renderer(gpu);
  const painting = new Painting(gpu);

  const params = new URLSearchParams(location.search);
  let current = PAINTINGS.find((p) => p.id === params.get('painting'))
    ?? PAINTINGS.find((p) => p.id === DEFAULT_PAINTING);
  await painting.load(paintingURL(current));

  /* ---------------- UI ---------------- */
  const panelRoot = document.getElementById('panel');
  const panel = createPanel(panelRoot);
  const title = document.createElement('h1');
  title.textContent = 'CS405 · Project 1';
  panelRoot.appendChild(title);
  const stats = new Stats(panelRoot);

  const pf = panel.folder('Painting');
  pf.select('painting', PAINTINGS.map((p) => ({ value: p.id, label: `${p.artist} — ${p.title}` })), current.id,
    async (id) => {
      current = PAINTINGS.find((p) => p.id === id);
      await painting.load(paintingURL(current));
      history.replaceState(null, '', `?painting=${id}`);
    });

  const camera = createCamera();
  const inspectionCamera = { ...createCamera(), eye: [12, 9, 15], target: [0, 0, -2],
    fovY: Math.PI / 3, near: 0.1, far: 100 };
  const frustum = new Frustum(gpu);
  const viewState = { camera: 'main', frustum: true };
  const cf = panel.folder('Camera');
  const camStatus = cf.text('');
  const projectionControl = cf.select('projection', ['perspective', 'orthographic'], camera.projection, (v) => (camera.projection = v));
  const camReadout = cf.text('');

  const scene = createScene({ gpu, renderer, painting, panel });
  const paintingCurve = createPaintingCurve({ gpu, renderer, painting, panel,
    getPaintingId: () => current.id });

  const vf = panel.folder('View');
  const viewControl = vf.select('camera', ['main', 'inspection'], viewState.camera,
    (value) => { viewState.camera = value; });
  const frustumControl = vf.toggle('show main camera frustum', viewState, 'frustum');
  vf.note('Drag and wheel control the main camera in both views. Inspection stays fixed.');
  vf.button('reset', () => {
    Object.assign(camera, createCamera());
    Object.assign(viewState, { camera: 'main', frustum: true });
    projectionControl.set(camera.projection);
    viewControl.set(viewState.camera);
    frustumControl.update();
    scene.reset();
    paintingCurve.reset();
  });

  // Lab 3 main.js: play button and the `playing` flag. While paused there is no
  // requestAnimationFrame; every control redraws one frame instead (Lab 3: `if (!playing) frame();`).
  let playing = true, t0 = performance.now();
  const playButton = vf.button('pause', () => {
    playing = !playing;
    playButton.textContent = playing ? 'pause' : 'play';
    if (playing) { t0 = performance.now(); lastTime = 0; requestAnimationFrame(frame); }
  });
  for (const type of ['input', 'change', 'click']) {
    panelRoot.addEventListener(type, () => { if (!playing) frame(); });
  }
  vf.note(gpu.encodeSRGB ? 'sRGB: encoded in shader (fallback)' : 'sRGB: canvas -srgb view');

  /* -------------- input --------------- */
  const activeViewProjection = () => viewProjection(
    viewState.camera === 'inspection' ? inspectionCamera : camera,
    canvas.width / canvas.height, painting.aspect).matrix;
  let editingCurve = false;
  attachPointer(canvas, {
    down(e) {
      editingCurve = paintingCurve.pointerDown(e, activeViewProjection());
    },
    drag(e) {
      if (editingCurve) {
        paintingCurve.pointerDrag(e, activeViewProjection());
        return;
      }
      if (e.button !== 0) return;
      // orbitCam from the Week 4 demo library (w4lib.js)
      camera.yaw -= e.dx * 0.01;
      camera.pitch = clamp(camera.pitch + e.dy * 0.008, -1.35, 1.35);
      camera.eye = camEye(camera, camera.target);
    },
    wheel(e) {
      if (editingCurve) return;
      if (camera.projection === 'orthographic') {
        camera.orthoHeight = clamp(camera.orthoHeight * (1 + e.delta * 0.001), 0.2, 20);
        return;
      }
      // orbitCam wheel; distance kept in [0.5, 8] so the painting stays between near and far
      camera.dist = clamp(camera.dist * (1 + e.delta * 0.001), 0.5, 8);
      camera.eye = camEye(camera, camera.target);
    },
    up() {
      editingCurve = false;
      paintingCurve.pointerUp();
    },
  });
  // Lab 3 `if (!playing) frame();` for the canvas too: orbit and curve edits show while paused.
  for (const type of ['pointerdown', 'pointermove', 'wheel']) {
    canvas.addEventListener(type, () => { if (!playing) frame(); });
  }

  /* -------------- resize -------------- */
  // Lab 3 main.js resize(): canvas in device pixels (dpr at most 2), depth texture remade to match.
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width === w && canvas.height === h && renderer.depth) return;
    canvas.width = w; canvas.height = h;
    renderer.depth?.destroy();                        // the depth texture must match the canvas
    renderer.depth = gpu.device.createTexture({
      size: [w, h], format: DEPTH_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
  }
  window.addEventListener('resize', resize);
  resize();

  /* ------------ render loop ----------- */
  // Lab 3 main.js frame(): resize, time since t0, update, one render pass, readout,
  // then requestAnimationFrame while playing.
  let lastTime = 0;
  function frame() {
    resize();
    const time = (performance.now() - t0) / 1000;
    stats.begin(performance.now());
    // Addition: Parts B and D advance by dt, not by absolute time. Capped at 0.1 s; 0 while paused.
    let dt = 0;
    if (playing) { dt = Math.min(0.1, time - lastTime); lastTime = time; }

    scene.update(dt, time);
    paintingCurve.update(dt);

    const aspect = canvas.width / canvas.height;
    const inspecting = viewState.camera === 'inspection';
    const vp = viewProjection(inspecting ? inspectionCamera : camera, aspect, painting.aspect);
    camStatus.set(vp.fallback
      ? `PLACEHOLDER view (no camera yet)\n${vp.missing}`
      : `view: ${viewState.camera}\nmain camera: ${camera.projection}`);
    camStatus.el.classList.toggle('warn', vp.fallback);
    camReadout.set(
      `eye    ${camera.eye.map((x) => x.toFixed(2)).join(', ')}\n` +
      `target ${camera.target.map((x) => x.toFixed(2)).join(', ')}\n` +
      `fovY ${(camera.fovY * 180 / Math.PI).toFixed(1)}°  near ${camera.near}  far ${camera.far}`
    );

    const paintingMVP = vp.fallback ? vp.matrix : mat4.multiply(vp.matrix, painting.model);
    renderer.render((pass) => {
      painting.draw(pass, paintingMVP, renderer);
      scene.draw(pass, vp.matrix);
      paintingCurve.draw(pass, vp.matrix);
      if (inspecting && viewState.frustum) {
        frustum.draw(pass, camera, aspect, vp.matrix, renderer);
      }
    });

    stats.end(renderer.stats);
    if (playing) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

main().catch((e) => {
  console.error(e);
  showFatal(e.message ?? String(e));
});
