import * as mat4 from '../math/mat4.js';
import { SceneNode } from './node.js';
import { Mesh } from '../render/mesh.js';
import { DebugAxes } from '../render/axes.js';

const DEG = 180 / Math.PI;
// Arm joint swings about its rest angle (Lab 3: blend a pose over time).
const ARM_REST = 0.25, ARM_SWING = 0.55;
const f2 = (v) => v.toFixed(2);

export function createScene({ gpu, renderer, panel }) {
  const mesh = new Mesh(gpu);
  const debugAxes = new DebugAxes(gpu);
  const defaults = {
    x: -0.20, y: 0, z: 0.10, angle: 20,
    sx: 0.40, sy: 0.20, sz: 0.25,
    trs: true, animate: true, debugAxes: false, armAngle: ARM_REST * DEG,
  };
  const state = { ...defaults };
  const root = new SceneNode('Scene');
  const base = root.addChild(new SceneNode('Base pivot',
    mat4.mulAll(mat4.translate(-0.10, -0.43, 0.55), mat4.rotateY(0.35), mat4.rotateX(-0.2))));
  const controlled = base.addChild(new SceneNode('Orange cube'));
  controlled.data.mesh = mesh.createInstance(controlled.name, [0.95, 0.22, 0.055]);

  // Pivots carry translation/rotation. Non-uniform scales stay on mesh leaves.
  const arm = base.addChild(new SceneNode('Arm pivot'));
  const armCube = arm.addChild(new SceneNode('Blue cube',
    mat4.mulAll(mat4.translate(0, 0.03, 0), mat4.rotateY(-0.35), mat4.scale(0.18, 0.36, 0.18))));
  armCube.data.mesh = mesh.createInstance(armCube.name, [0.045, 0.40, 0.85]);
  const hand = arm.addChild(new SceneNode('Hand pivot',
    mat4.multiply(mat4.translate(0, 0.34, 0), mat4.rotateZ(-0.35))));
  const handCube = hand.addChild(new SceneNode('Yellow cube',
    mat4.mulAll(mat4.translate(0.10, 0, 0), mat4.rotateY(0.45), mat4.scale(0.28, 0.18, 0.20))));
  handCube.data.mesh = mesh.createInstance(handCube.name, [0.95, 0.65, 0.035]);
  root.traverse((node) => { node.data.axes = debugAxes.createInstance(node.name); });

  const controls = [];
  const partA = panel.folder('Part A: Orange cube');
  partA.note('These controls affect only the orange cube. The blue and yellow cubes follow the animated arm pivot.');
  for (const [label, key, min, max, step] of [
    ['position x', 'x', -0.8, 0.8, 0.01],
    ['position y', 'y', -0.4, 0.6, 0.01],
    ['position z', 'z', 0, 0.6, 0.01],
    ['angle (°)', 'angle', -180, 180, 1],
    ['scale x', 'sx', 0.08, 0.65, 0.01],
    ['scale y', 'sy', 0.08, 0.65, 0.01],
    ['scale z', 'sz', 0.08, 0.65, 0.01],
  ]) controls.push(partA.slider(label, state, key, min, max, step));
  const orderButton = partA.button('TRS ↔ SRT', () => {
    state.trs = !state.trs;
    updateTransforms();
  });
  const order = partA.text('');
  const matrices = panel.folder('Part A: Matrices');
  matrices.note('Local matrices of the orange cube; the selected order is applied in the scene.');
  const trsReadout = matrices.text('');
  const srtReadout = matrices.text('');

  const partB = panel.folder('Part B: Scene graph');
  controls.push(partB.toggle('arm animation', state, 'animate'));
  const armSlider = partB.slider('arm angle (°)', state, 'armAngle', -40, 60, 1, () => {
    if (!state.animate) updateTransforms();
  });
  controls.push(armSlider);
  controls.push(partB.toggle('debug axes', state, 'debugAxes'));
  partB.note('Turn the animation off to set the arm angle by hand. Local axes: X red, Y green, Z blue.');
  const treeReadout = partB.text('');
  const leafReadout = partB.text('');

  let phase = 0;
  function updateTransforms() {
    const T = mat4.translate(state.x, state.y, state.z);
    const R = mat4.rotateZ(state.angle * Math.PI / 180);
    const S = mat4.scale(state.sx, state.sy, state.sz);
    const TRS = mat4.mulAll(T, R, S);
    const SRT = mat4.mulAll(S, R, T);
    controlled.local = state.trs ? TRS : SRT;
    order.set(`Active order: ${state.trs ? 'TRS' : 'SRT'}`);
    orderButton.setAttribute('aria-pressed', String(state.trs));
    trsReadout.set(`TRS\n${mat4.format(TRS)}`);
    srtReadout.set(`SRT\n${mat4.format(SRT)}`);
    // Joint local = translate(offset) · rotate, as in Lab 3 TODO A.
    const armRad = state.armAngle / DEG;
    arm.local = mat4.multiply(mat4.translate(0.10, 0.29, 0), mat4.rotateZ(armRad));
    // world = parentWorld · local for every node (Lab 3 TODO B).
    root.updateWorld();

    // Joint angles in radians; full local matrices are in the report.
    treeReadout.set([
      'Scene',
      '└─ Base pivot   Ry .35 Rx -.20',
      `   ├─ Orange cube  ${state.trs ? 'TRS' : 'SRT'}`,
      `   └─ Arm pivot  * Rz ${f2(armRad)}`,
      '      ├─ Blue cube',
      '      └─ Hand pivot  Rz -.35',
      '         └─ Yellow cube',
      '* animated',
    ].join('\n'));
    const W = handCube.world;
    leafReadout.set(
      'world(Yellow cube) =\n  M_base·M_arm·M_hand·M_yellow\n' +
      `${mat4.format(W)}\n` +
      `centre in world: (${f2(W[12])}, ${f2(W[13])}, ${f2(W[14])})`);
  }
  updateTransforms();

  return {
    state,
    update(dt) {
      if (state.animate) {
        phase += dt * 0.9;
        state.armAngle = (ARM_REST + Math.sin(phase) * ARM_SWING) * DEG;
        armSlider.update();
      }
      updateTransforms();
    },
    draw(pass, viewProj) {
      root.traverse((node) => {
        if (!node.data.mesh) return;
        mesh.draw(pass, node.data.mesh, mat4.multiply(viewProj, node.world), node.world, renderer);
      });
      if (state.debugAxes) {
        root.traverse((node) => {
          debugAxes.draw(pass, node.data.axes, mat4.multiply(viewProj, node.world), renderer);
        });
      }
    },
    reset() {
      Object.assign(state, defaults);
      phase = 0;
      for (const control of controls) control.update();
      updateTransforms();
    },
  };
}
