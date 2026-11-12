import { cubicBezier, deCasteljau, catmullRom } from '../math/curves.js';
import { multiply, translate, rotateZ, scale } from '../math/mat4.js';
import { CurveDrawing } from '../render/curve.js';
import { Mesh } from '../render/mesh.js';
import { pointerToPainting, pickControlPoint, moveControlPoint } from './curveEditing.js';
import { createMelonSegments, curvePose } from './curveMotion.js';
import { curveToJSON, downloadJSON } from './curveExport.js';

/** Build line-list vertices. Curves lie just ahead of the painting to avoid z-fighting. */
export function curveVertices(segments, state, aspect) {
  const data = [];
  const world = ([u, v]) => [(2 * u - 1) * aspect, 1 - 2 * v, 0.004];
  const line = (a, b, colour) => data.push(...world(a), ...colour, ...world(b), ...colour);
  const path = (points, colour) => {
    for (let i = 1; i < points.length; i++) line(points[i - 1], points[i], colour);
  };
  const marker = (point, colour, radius = 0.012) => {
    // Compensate for image aspect so markers are square in painting space.
    const du = radius / (2 * aspect), dv = radius / 2;
    const [u, v] = point;
    path([[u-du,v-dv],[u+du,v-dv],[u+du,v+dv],[u-du,v+dv],[u-du,v-dv]], colour);
  };
  const anchors = segments.map((segment) => segment[0]);
  for (let i = 0; i < segments.length; i++) {
    const samples = Array.from({ length: 65 }, (_, sample) => {
      const t = sample / 64;
      return state.kind === 'bezier' ? cubicBezier(...segments[i], t)
        : catmullRom(anchors[(i + anchors.length - 1) % anchors.length], anchors[i],
          anchors[(i + 1) % anchors.length], anchors[(i + 2) % anchors.length], t);
    });
    path(samples, [0.1, 1, 0.85]);
    if (state.controls) {
      if (state.kind === 'bezier') {
        path(segments[i], [0.55, 0.55, 0.55]);
        segments[i].slice(1, 3).forEach((point) => marker(point, [1, 0.45, 0.1]));
      }
      marker(anchors[i], [1, 1, 1], 0.022);
    }
  }
  // w6a.js 'decasteljau' draw(): every level k = 1 … between the control polygon and P(t), one colour per level
  if (state.construction && state.kind === 'bezier') {
    const levels = deCasteljau(segments[state.segment], state.t);
    const colours = [[0.6,0.6,0.6], [1,0.6,0.05], [0.8,0.2,1], [1,1,0]];
    levels.slice(1).forEach((points, i) => {
      path(points, colours[i + 1]);
      points.forEach((point) => marker(point, colours[i + 1], 0.018));
    });
  }
  return new Float32Array(data);
}

export function createPaintingCurve({ gpu, renderer, painting, panel, getPaintingId }) {
  const drawing = new CurveDrawing(gpu);
  const followerMesh = new Mesh(gpu);
  const followerBody = followerMesh.createInstance('Curve follower body', [1, 0.8, 0.06]);
  const followerNose = followerMesh.createInstance('Curve follower nose', [1, 0.15, 0.04]);
  const defaults = { visible: true, controls: true, construction: true, t: 0.5, segment: 0,
    kind: 'bezier', place: false, follower: true, animate: true, speed: 0.08 };
  const state = { ...defaults };
  let segments = createMelonSegments();
  let dragging = false;
  let selectedPoint = 0;
  let progress = 0, heading = 0;
  const folder = panel.folder('Part D: Painting curves');
  folder.note('Kavunlu: approximate outline of the foreground melon slice. Cyan: curve; white: anchors; orange: handles.');
  folder.note('Drag a square to edit; drag empty space to orbit. Placement mode: click the painting to place the selected point. C1 is preserved.');
  const controls = [
    folder.toggle('show curve', state, 'visible'),
    folder.toggle('control points', state, 'controls'),
    folder.toggle('de Casteljau', state, 'construction'),
    folder.toggle('place selected point', state, 'place'),
    folder.toggle('show moving object', state, 'follower'),
    folder.toggle('animate object', state, 'animate'),
    folder.slider('laps / second', state, 'speed', 0.01, 0.3, 0.01),
    folder.slider('parameter t', state, 't', 0, 1, 0.01),
    folder.slider('segment', state, 'segment', 0, 3, 1),
  ];
  const kindControl = folder.select('curve family', ['bezier', 'catmull-rom'], state.kind,
    (value) => { state.kind = value; selectedPoint = 0; pointControl.set('0'); });
  const pointControl = folder.select('selected point', [
    { value: '0', label: 'anchor' }, { value: '1', label: 'outgoing handle' },
    { value: '2', label: 'incoming handle' },
  ], '0', (value) => { selectedPoint = Number(value); });
  const readout = folder.text('');
  folder.note('Yellow object: follows the curve. Red nose: tangent direction. Export saves your current edits in normalised image coordinates.');
  folder.button('export JSON', () => {
    if (getPaintingId() !== 'kavunlu') {
      readout.set('Select Kavunlu before exporting its curve.');
      return;
    }
    const exported = curveToJSON({ painting: getPaintingId(), kind: state.kind,
      closed: true, segments, points: segments.map((segment) => segment[0]) });
    downloadJSON(exported, `${exported.painting}-${exported.kind}.json`);
  });
  return {
    update(dt) {
      if (state.animate && state.visible && state.follower && getPaintingId() === 'kavunlu') {
        progress = (progress + dt * state.speed) % 1;
      }
    },
    pointerDown(event, viewProjection) {
      dragging = false;
      if (event.button !== 0 || !state.visible || !state.controls || getPaintingId() !== 'kavunlu') return false;
      const mvp = multiply(viewProjection, painting.model);
      const rect = gpu.canvas.getBoundingClientRect();
      const hit = pickControlPoint(segments, state.kind, event.px, mvp, painting.aspect, rect.width, rect.height);
      if (hit) {
        state.segment = hit.segment;
        selectedPoint = hit.point;
        controls.forEach((control) => control.update());
        pointControl.set(String(selectedPoint));
        dragging = true;
      } else if (state.place) {
        const uv = pointerToPainting(event.ndc, mvp, painting.aspect);
        if (uv && uv.every((value) => value >= 0 && value <= 1)) {
          if (state.kind !== 'bezier') selectedPoint = 0;
          pointControl.set(String(selectedPoint));
          moveControlPoint(segments, { segment: state.segment, point: selectedPoint }, uv);
          dragging = true;
        }
      }
      return dragging;
    },
    pointerDrag(event, viewProjection) {
      if (!dragging) return false;
      const uv = pointerToPainting(event.ndc, multiply(viewProjection, painting.model), painting.aspect);
      if (uv) moveControlPoint(segments, { segment: state.segment, point: selectedPoint }, uv);
      return true;
    },
    pointerUp() { dragging = false; },
    draw(pass, viewProjection) {
      if (getPaintingId() !== 'kavunlu') {
        readout.set('Select Kavunlu to see its melon trace.');
        return;
      }
      readout.set(`4 closed segments, C1 joints\n${state.kind}, segment ${state.segment}, t ${state.t.toFixed(2)}\nSelected: segment ${state.segment}, point ${selectedPoint}`);
      if (state.visible) drawing.draw(pass, curveVertices(segments, state, painting.aspect),
        multiply(viewProjection, painting.model), renderer);
      if (state.visible && state.follower) {
        const pose = curvePose(segments, state.kind, progress, painting.aspect);
        // w6a.js 'arc-length': a = atan2(d.y, d.x) turns the object to the tangent (the demo writes −d.y for its y-down canvas; world y is up)
        if (Math.hypot(...pose.tangent) > 1e-8) heading = Math.atan2(pose.tangent[1], pose.tangent[0]);
        const frame = multiply(painting.model, multiply(translate(...pose.position), rotateZ(heading)));
        const body = multiply(frame, scale(0.09, 0.035, 0.025));
        const nose = multiply(frame, multiply(translate(0.052, 0, 0), scale(0.025, 0.025, 0.025)));
        followerMesh.draw(pass, followerBody, multiply(viewProjection, body), body, renderer);
        followerMesh.draw(pass, followerNose, multiply(viewProjection, nose), nose, renderer);
      }
    },
    reset() {
      segments = createMelonSegments();
      dragging = false;
      selectedPoint = 0;
      progress = 0;
      heading = 0;
      Object.assign(state, defaults);
      controls.forEach((control) => control.update());
      kindControl.set(state.kind);
      pointControl.set('0');
    },
  };
}
