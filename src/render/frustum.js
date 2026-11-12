import { createShader, fragmentConstants } from './shader.js';
import { DEPTH_FORMAT } from './renderer.js';
import { frustumCorners } from '../scene/camera.js';

const shader = `
struct Uniforms { vp: mat4x4f, };
@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@vertex fn vs(@location(0) position: vec3f) -> @builtin(position) vec4f {
  return uniforms.vp * vec4f(position, 1.0);
}
@fragment fn fs() -> @location(0) vec4f {
  return toOutput(vec4f(1.0, 0.65, 0.08, 1.0));
}
`;

export class Frustum {
  constructor(gpu) {
    this.gpu = gpu;
    const { device } = gpu;
    // Four near edges, four far edges, four connecting edges.
    this.edges = [[0,1], [1,2], [2,3], [3,0], [4,5], [5,6], [6,7], [7,4],
      [0,4], [1,5], [2,6], [3,7]];
    this.data = new Float32Array(24 * 3);
    this.vertices = device.createBuffer({ size: this.data.byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    this.uniforms = device.createBuffer({ size: 64,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const module = createShader(device, shader, 'camera frustum');
    this.pipeline = device.createRenderPipeline({
      label: 'camera frustum', layout: 'auto',
      vertex: { module, entryPoint: 'vs', buffers: [{ arrayStride: 12,
        attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }] },
      fragment: { module, entryPoint: 'fs', targets: [{ format: gpu.viewFormat }],
        constants: fragmentConstants(gpu) },
      primitive: { topology: 'line-list' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'always' },
    });
    this.bindGroup = device.createBindGroup({ layout: this.pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: this.uniforms } }] });
  }

  draw(pass, camera, aspect, viewProjection, renderer) {
    const corners = frustumCorners(camera, aspect);
    let offset = 0;
    for (const edge of this.edges) {
      for (const index of edge) {
        this.data.set(corners[index], offset);
        offset += 3;
      }
    }
    this.gpu.device.queue.writeBuffer(this.vertices, 0, this.data);
    this.gpu.device.queue.writeBuffer(this.uniforms, 0, viewProjection);
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.bindGroup);
    pass.setVertexBuffer(0, this.vertices);
    pass.draw(24);
    renderer.countDraw(24);
  }
}
