import { axes } from '../scene/geometry.js';
import { createShader, fragmentConstants } from './shader.js';
import { DEPTH_FORMAT } from './renderer.js';

const axesWGSL = `
struct Uniforms { mvp: mat4x4f, };
@group(0) @binding(0) var<uniform> uniforms: Uniforms;

struct VertexOutput {
  @builtin(position) position: vec4f,
  @location(0) colour: vec3f,
};

@vertex fn vs(@location(0) position: vec3f, @location(1) colour: vec3f) -> VertexOutput {
  var out: VertexOutput;
  out.position = uniforms.mvp * vec4f(position, 1.0);
  out.colour = colour;
  return out;
}

@fragment fn fs(in: VertexOutput) -> @location(0) vec4f {
  return toOutput(vec4f(in.colour, 1.0));
}
`;

/** Local coordinate frames, drawn after meshes as a debug overlay. */
export class DebugAxes {
  constructor(gpu) {
    this.gpu = gpu;
    const { device } = gpu;
    const data = axes(0.35);
    this.vertexCount = data.length / 6;
    this.vertices = device.createBuffer({
      label: 'debug axes vertices', size: data.byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(this.vertices, 0, data);
    const module = createShader(device, axesWGSL, 'debug axes');
    this.pipeline = device.createRenderPipeline({
      label: 'debug axes', layout: 'auto',
      vertex: {
        module, entryPoint: 'vs',
        buffers: [{ arrayStride: 24, attributes: [
          { shaderLocation: 0, offset: 0, format: 'float32x3' },
          { shaderLocation: 1, offset: 12, format: 'float32x3' },
        ] }],
      },
      fragment: {
        module, entryPoint: 'fs', targets: [{ format: gpu.viewFormat }],
        constants: fragmentConstants(gpu),
      },
      primitive: { topology: 'line-list' },
      // Show frames inside solids without changing the scene's depth buffer.
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'always' },
    });
  }

  createInstance(name) {
    const { device } = this.gpu;
    const uniforms = device.createBuffer({
      label: `${name} axes uniforms`, size: 64,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const bindGroup = device.createBindGroup({
      label: `${name} axes`, layout: this.pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: uniforms } }],
    });
    return { uniforms, bindGroup };
  }

  draw(pass, instance, mvp, renderer) {
    this.gpu.device.queue.writeBuffer(instance.uniforms, 0, mvp);
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, instance.bindGroup);
    pass.setVertexBuffer(0, this.vertices);
    pass.draw(this.vertexCount);
    renderer.countDraw(this.vertexCount);
  }
}
