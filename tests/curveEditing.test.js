import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pointerToPainting, pickControlPoint, moveControlPoint } from '../src/scene/curveEditing.js';
import { createCamera, viewProjection } from '../src/scene/camera.js';
import { transformVec4 } from '../src/math/mat4.js';
import { cubicBezierTangent } from '../src/math/curves.js';
import { closeArr } from './helpers.js';

const chain = () => [
  [[0.2,0.5],[0.2,0.3],[0.3,0.2],[0.5,0.2]],
  [[0.5,0.2],[0.7,0.2],[0.8,0.3],[0.8,0.5]],
  [[0.8,0.5],[0.8,0.7],[0.7,0.8],[0.5,0.8]],
  [[0.5,0.8],[0.3,0.8],[0.2,0.7],[0.2,0.5]],
];

test('painting picking round trips in perspective, orthographic and inspection views', () => {
  for (const projection of ['perspective', 'orthographic']) {
    for (const eye of [[0,0,2.8], [12,9,15]]) {
      const cam = { ...createCamera(), projection, eye, far: 100 };
      const matrix = viewProjection(cam, 1.6).matrix;
      for (const uv of [[0.1,0.2], [0.7,0.8], [0.5,0.5]]) {
        const clip = transformVec4(matrix, [(2*uv[0]-1)*1.4, 1-2*uv[1], 0.004, 1]);
        closeArr(pointerToPainting([clip[0]/clip[3],clip[1]/clip[3]], matrix, 1.4), uv);
      }
    }
  }
});

test('edge-on painting cannot be picked', () => {
  const matrix = viewProjection({ ...createCamera(), eye: [3,0,0.004], target: [0,0,0.004] }, 1).matrix;
  assert.equal(pointerToPainting([0,0], matrix, 1.4), null);
});

test('hit testing finds a point in CSS pixels and ignores distant clicks', () => {
  const segments = chain(), aspect = 1.4;
  const matrix = viewProjection(createCamera(), 1.6).matrix;
  const [u,v] = segments[0][1];
  const clip = transformVec4(matrix, [(2*u-1)*aspect,1-2*v,0.004,1]);
  const px = [(clip[0]/clip[3]+1)*800/2, (1-clip[1]/clip[3])*500/2];
  assert.deepEqual(pickControlPoint(segments,'bezier',px,matrix,aspect,800,500), {segment:0,point:1});
  assert.equal(pickControlPoint(segments,'catmull-rom',px,matrix,aspect,800,500), null);
  assert.equal(pickControlPoint(segments,'bezier',[0,0],matrix,aspect,800,500), null);
});

test('anchor and handle edits preserve every closed C1 joint and image bounds', () => {
  const segments = chain();
  moveControlPoint(segments, {segment:0,point:0}, [0.3,0.4]);
  closeArr(segments[0][0], [0.3,0.4]);
  closeArr(segments[3][2], [0.3,0.6]);
  closeArr(segments[0][1], [0.3,0.2]);
  for (const selection of [{segment:0,point:1}, {segment:3,point:2},
    {segment:2,point:0}, {segment:1,point:2}]) {
    for (const uv of [[0.6,0.5],[-4,6],[3,-2]]) {
      moveControlPoint(segments, selection, uv);
      segments.forEach((segment,i) => {
        const next = segments[(i+1)%segments.length];
        closeArr(segment[3],next[0]);
        closeArr(cubicBezierTangent(...segment,1),cubicBezierTangent(...next,0));
        segment.flat().forEach((value)=>assert.ok(value>=-1e-12 && value<=1+1e-12));
      });
    }
  }
});
