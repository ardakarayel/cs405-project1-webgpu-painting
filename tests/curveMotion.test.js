import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMelonSegments, curvePose } from '../src/scene/curveMotion.js';
import { catmullRom } from '../src/math/curves.js';
import { moveControlPoint } from '../src/scene/curveEditing.js';
import { closeArr } from './helpers.js';

test('follower wraps around the closed curve in both families', () => {
  const segments = createMelonSegments();
  for (const kind of ['bezier', 'catmull-rom']) {
    closeArr(curvePose(segments,kind,0,1.4).position, curvePose(segments,kind,1,1.4).position);
    closeArr(curvePose(segments,kind,-0.25,1.4).position, curvePose(segments,kind,0.75,1.4).position);
    const start = curvePose(segments,kind,0,1.4), end = curvePose(segments,kind,1-1e-8,1.4);
    closeArr(start.position,end.position,1e-6);
    closeArr(start.tangent,end.tangent,1e-6);
  }
});

test('world-space follower tangent matches motion after an edit and non-square image scaling', () => {
  const segments = createMelonSegments();
  moveControlPoint(segments,{segment:1,point:1},[0.65,0.72]);
  const h = 1e-6;
  for (const kind of ['bezier', 'catmull-rom']) {
    for (const u of [0.12,0.37,0.73,0.94]) {
      const before = curvePose(segments,kind,u-h,1.9).position;
      const after = curvePose(segments,kind,u+h,1.9).position;
      const tangent = curvePose(segments,kind,u,1.9).tangent;
      closeArr(tangent, after.map((x,i)=>(x-before[i])/(2*h*segments.length)),1e-5);
    }
  }
});

test('Catmull-Rom follower matches the displayed spline after Bézier handle edits', () => {
  const segments = createMelonSegments();
  moveControlPoint(segments,{segment:0,point:1},[0.25,0.3]);
  const anchors = segments.map((s)=>s[0]);
  const point = catmullRom(anchors[3],anchors[0],anchors[1],anchors[2],0.5);
  closeArr(curvePose(segments,'catmull-rom',0.125,1.4).position,
    [(2*point[0]-1)*1.4,1-2*point[1],0.035]);
});

test('collapsed curve returns a finite position and zero tangent', () => {
  const segments = Array.from({length:4},()=>Array.from({length:4},()=>[0.5,0.5]));
  for (const kind of ['bezier','catmull-rom']) {
    const pose = curvePose(segments,kind,0.4,1.4);
    assert.ok(pose.position.every(Number.isFinite));
    closeArr(pose.tangent,[0,0,0]);
  }
});
