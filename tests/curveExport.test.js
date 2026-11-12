import { test } from 'node:test';
import assert from 'node:assert/strict';
import { curveToJSON } from '../src/scene/curveExport.js';
import { createMelonSegments } from '../src/scene/curveMotion.js';
import { moveControlPoint } from '../src/scene/curveEditing.js';

test('Bézier export preserves current normalised edits and owns its point arrays', () => {
  const segments = createMelonSegments();
  moveControlPoint(segments,{segment:0,point:0},[0.25,0.6]);
  const exported = curveToJSON({painting:'kavunlu',kind:'bezier',closed:true,segments});
  assert.equal(exported.kind,'bezier-c1');
  assert.equal(exported.painting,'kavunlu');
  assert.equal(exported.closed,true);
  // export rounds to 4 decimals, as exportJSON() in w6a.js 'trace-lehimci'
  assert.deepEqual(exported.segments,segments.map((s)=>s.map((p)=>p.map((v)=>Math.round(v*10000)/10000))));
  assert.deepEqual(JSON.parse(JSON.stringify(exported)),exported);
  exported.segments[0][0][0] = 0;
  assert.equal(segments[0][0][0],0.25);
});

test('Catmull-Rom export contains its closed loop anchors', () => {
  const points = createMelonSegments().map((s)=>s[0]);
  const exported = curveToJSON({painting:'kavunlu',kind:'catmull-rom',closed:true,points});
  assert.deepEqual(exported,{painting:'kavunlu',kind:'catmull-rom',closed:true,points});
  assert.notEqual(exported.points[0],points[0]);
});

test('export rejects invalid coordinates and incomplete data', () => {
  for (const bad of [[NaN,0.5],[Infinity,0.5],[-0.1,0.5],[0.5,1.1],[0.5]]) {
    assert.throws(()=>curveToJSON({painting:'kavunlu',kind:'catmull-rom',points:[bad,[0,0],[1,1],[0.5,0.5]]}),RangeError);
  }
  assert.throws(()=>curveToJSON({painting:'kavunlu',kind:'bezier',segments:[]}),RangeError);
  assert.throws(()=>curveToJSON({painting:'kavunlu',kind:'bezier',segments:[[[0,0]]]}),RangeError);
  assert.throws(()=>curveToJSON({painting:'kavunlu',kind:'unknown'}),TypeError);
});
