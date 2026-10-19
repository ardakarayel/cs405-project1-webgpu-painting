import { cube } from '../scene/geometry.js';
import { createShader, fragmentConstants } from './shader.js';
import { DEPTH_FORMAT } from './renderer.js';

const meshWGSL = `
struct Uniforms {
  mvp: mat4x4f,
  model: mat4x4f,
  colour: vec4f,
};
@group(0) @binding(0) var<uniform> uniforms: Uniforms;
struct VertexOutput {
  @builtin(position) position: vec4f,
  @location(0) normal: vec3f,
};
@vertex fn vs(@location(0) position: vec3f, @location(1) normal: vec3f) -> VertexOutput {
  var out: VertexOutput;
  out.position = uniforms.mvp * vec4f(position, 1.0);
  // Cofactors give the inverse-transpose normal direction for positive scales.
  let a = uniforms.model[0].xyz;
  let b = uniforms.model[1].xyz;
  let c = uniforms.model[2].xyz;
  out.normal = normalize(cross(b, c) * normal.x + cross(c, a) * normal.y + cross(a, b) * normal.z);
  return out;
}
@fragment fn fs(in: VertexOutput) -> @location(0) vec4f {
  let light = normalize(vec3f(-0.4, 0.8, 1.0));
  let diffuse = max(dot(normalize(in.normal), light), 0.0);
  return toOutput(vec4f(uniforms.colour.rgb * (0.3 + 0.7 * diffuse), uniforms.colour.a));
}
`;

/** Shared cube geometry and pipeline; each instance owns its uniforms. */
export class Mesh {
  constructor(gpu) {
    this.gpu = gpu;
    const { device } = gpu;
    const data = cube();
    this.vertexCount = data.length / 6;
    this.vertices = device.createBuffer({
      label: 'cube vertices', size: data.byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(this.vertices, 0, data);
    const module = createShader(device, meshWGSL, 'mesh');
    this.pipeline = device.createRenderPipeline({
      label: 'cube mesh', layout: 'auto',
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
      primitive: { topology: 'triangle-list', cullMode: 'back' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'less' },
    });
  }

  createInstance(name, colour) {
    const { device } = this.gpu;
    // 2 matrices (128 bytes) + vec4 colour (16 bytes), aligned to 16 bytes.
    const uniforms = device.createBuffer({
      label: `${name} uniforms`, size: 144,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const bindGroup = device.createBindGroup({
      label: name, layout: this.pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: uniforms } }],
    });
    const data = new Float32Array(36);
    data.set([...colour, 1], 32);
    return { uniforms, bindGroup, data };
  }

  draw(pass, instance, mvp, model, renderer) {
    instance.data.set(mvp, 0);
    instance.data.set(model, 16);
    this.gpu.device.queue.writeBuffer(instance.uniforms, 0, instance.data);
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, instance.bindGroup);
    pass.setVertexBuffer(0, this.vertices);
    pass.draw(this.vertexCount);
    renderer.countDraw(this.vertexCount);
  }
}
