import { createShader, fragmentConstants } from './shader.js';
import { DEPTH_FORMAT } from './renderer.js';

const shader = `
struct Uniforms { mvp: mat4x4f, };
@group(0) @binding(0) var<uniform> uniforms: Uniforms;
struct Output {
  @builtin(position) position: vec4f,
  @location(0) colour: vec3f,
};
@vertex fn vs(@location(0) position: vec3f, @location(1) colour: vec3f) -> Output {
  var out: Output;
  out.position = uniforms.mvp * vec4f(position, 1.0);
  out.colour = colour;
  return out;
}
@fragment fn fs(in: Output) -> @location(0) vec4f {
  return toOutput(vec4f(in.colour, 1.0));
}
`;

/** One coloured line batch, with its own vertex and uniform buffers. */
export class CurveDrawing {
  constructor(gpu) {
    this.gpu = gpu;
    const { device } = gpu;
    this.capacity = 0;
    this.vertices = null;
    this.uniforms = device.createBuffer({ size: 64,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const module = createShader(device, shader, 'painting curves');
    this.pipeline = device.createRenderPipeline({
      label: 'painting curves', layout: 'auto',
      vertex: { module, entryPoint: 'vs', buffers: [{ arrayStride: 24, attributes: [
        { shaderLocation: 0, offset: 0, format: 'float32x3' },
        { shaderLocation: 1, offset: 12, format: 'float32x3' },
      ] }] },
      fragment: { module, entryPoint: 'fs', targets: [{ format: gpu.viewFormat }],
        constants: fragmentConstants(gpu) },
      primitive: { topology: 'line-list' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'less-equal' },
    });
    this.bindGroup = device.createBindGroup({ layout: this.pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: this.uniforms } }] });
  }

  draw(pass, data, mvp, renderer) {
    if (!data.length) return;
    const { device } = this.gpu;
    if (data.byteLength > this.capacity) {
      this.vertices?.destroy();
      this.capacity = Math.max(4096, data.byteLength * 2);
      this.vertices = device.createBuffer({ size: this.capacity,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    }
    device.queue.writeBuffer(this.vertices, 0, data);
    device.queue.writeBuffer(this.uniforms, 0, mvp);
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.bindGroup);
    pass.setVertexBuffer(0, this.vertices);
    pass.draw(data.length / 6);
    renderer.countDraw(data.length / 6);
  }
}
