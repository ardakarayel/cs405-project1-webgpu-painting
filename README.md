# CS405 Project 1: Transformations, Projection and Curves on a Painting

Arda Karayel, Fall 2026. WebGPU, no maths or scene-graph library.

Painting: Şeker Ahmed Paşa, *Kavunlu Natürmort* (Sakıp Sabancı Museum). Parts A to D run in one
page over this painting: a small set of cubes in front of it (A, B), a camera you can orbit and
inspect from outside (C), and a closed C¹ curve traced around the front melon slice (D).

## Running it

Needs Node.js 20.19 or newer and a browser with WebGPU (current Chrome or Edge, Safari 26+,
Firefox 141+ on Windows).

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests for math/ and scene/
```

Open the page from `localhost`. Opening `index.html` as a file does not work. Another painting
can be picked from the panel or with `?painting=<id>` (`kavunlu`, `kabatas`, `moda`,
`selim-turbesi`, `ormanda-karaca`). The Part D curve and its editing only exist for `kavunlu`.

## Mouse

| Action | Effect |
|---|---|
| Drag on empty space | Orbit the main camera around its target (yaw and pitch, pitch kept within ±77°) |
| Mouse wheel | Perspective: move the camera closer or further (distance 0.5 to 8). Orthographic: change the visible height |
| Drag a curve square (Part D) | Move that anchor or handle. The opposite handle mirrors it, so the curve stays C¹ |
| Click the painting with "place selected point" on | Put the selected point at the click position |

Mouse input always drives the main camera, also while you look through the inspection camera.

## Panel

The top line shows the frame time (ms and fps), CPU time per frame, draw calls and vertices
submitted per frame. Every draw call adds its vertex count through `renderer.countDraw()`.

**Painting**
- *painting*: switch the painting texture.

**Camera**
- Status line: active view and the main camera's projection.
- *projection*: perspective or orthographic for the main camera.
- Readout: eye, target, vertical field of view, near and far.

**Part A: Orange cube**
- *position x / y / z*, *angle (°)* (rotation about z), *scale x / y / z*: the orange cube's transform.
- *TRS ↔ SRT*: switch the cube between M = T·R·S and M = S·R·T. The line below names the active order.

**Part A: Matrices**
- Both matrices, T·R·S and S·R·T, printed in full for the current slider values.

**Part B: Scene graph**
- *arm animation*: the arm pivot swings on its own.
- *arm angle (°)*: set the arm by hand (turn the animation off first).
- *debug axes*: draw the local x (red), y (green), z (blue) axes of every node.
- Readouts: the tree with each node's local transform, and the world matrix of the yellow cube
  with its product chain.

**Part D: Painting curves**
- *show curve*, *control points*, *de Casteljau*: show the curve, its anchors (white) and handles
  (orange), and the de Casteljau levels for one segment.
- *place selected point*: click-to-place mode for the point chosen in *selected point*.
- *show moving object*, *animate object*, *laps / second*: the yellow object that travels the
  curve. Its red nose points along the tangent.
- *parameter t*, *segment*: which segment and which t the de Casteljau construction shows.
- *curve family*: piecewise cubic Bézier or Catmull–Rom through the same anchors.
- *selected point*: anchor, outgoing handle or incoming handle of the segment, for placing.
- *export JSON*: download the current curve in normalised image coordinates (u, v in [0, 1],
  origin top-left, v down). The exported curve is in `curve.json`.

**View**
- *camera*: look through the main camera or the fixed inspection camera.
- *show main camera frustum*: in the inspection view, draw the main camera's frustum.
- *reset*: put the camera, the view, every Part A, B and D control and the curve back to their
  starting values.
- *pause / play*: stop and restart the render loop, as in Lab 3. While paused, every panel
  control and every drag still redraws one frame, so the scene can be edited and inspected.
  The frame-time readout is only meaningful while playing.
- Debug drawings: *debug axes* (Part B), *show main camera frustum* (View) and
  *de Casteljau* (Part D).
- Last line: whether sRGB is encoded by the canvas view or in the shader.

## Code layout

```
src/math/    vec3.js, mat4.js (column-major Float32Array(16)), curves.js (Bézier, de Casteljau, Catmull–Rom)
src/scene/   node.js (scene graph), scene.js (Parts A and B), camera.js (orbit, lookAt, projection),
             paintingCurve.js, curveEditing.js, curveMotion.js, curveExport.js (Part D)
src/render/  gpu.js, renderer.js, painting.js, mesh.js, axes.js, frustum.js, curve.js, shaders/
src/ui/      panel.js, stats.js, input.js, style.css
src/main.js  wiring and the render loop
tests/       node --test unit tests
```

Conventions: column vectors, `multiply(A, B)` = A·B, right-handed world, radians, WebGPU clip
depth z in [0, 1].
