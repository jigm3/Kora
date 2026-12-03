import * as THREE from 'three';
import {
  BlendFunction,
  BloomEffect,
  DepthOfFieldEffect,
  Effect,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

/**
 * Lift / gamma / gain grade in linear light, before tone mapping:
 * shadows pushed toward blue-violet, highlights kept warm.
 */
class GradeEffect extends Effect {
  constructor() {
    super(
      'GradeEffect',
      /* glsl */ `
      uniform vec3 lift;
      uniform vec3 gamma;
      uniform vec3 gain;
      uniform float saturation;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, saturation);
        float shadow = 1.0 - smoothstep(0.0, 0.35, l);
        c = c * gain + lift * shadow;
        c = pow(max(c, 0.0), 1.0 / gamma);
        outputColor = vec4(c, inputColor.a);
      }`,
      {
        blendFunction: BlendFunction.SET,
        uniforms: new Map<string, THREE.Uniform>([
          ['lift', new THREE.Uniform(new THREE.Vector3(0.012, 0.008, 0.035))],
          ['gamma', new THREE.Uniform(new THREE.Vector3(0.98, 0.98, 1.04))],
          ['gain', new THREE.Uniform(new THREE.Vector3(1.05, 1.0, 0.98))],
          ['saturation', new THREE.Uniform(1.22)],
        ]),
      },
    );
  }
}

export class PostFX {
  enabled = true;
  private composer: EffectComposer;
  private ao: N8AOPostPass;
  private pass: RenderPass;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 4 });
    this.pass = new RenderPass(scene, camera);
    this.composer.addPass(this.pass);

    this.ao = new N8AOPostPass(scene, camera, innerWidth, innerHeight);
    Object.assign(this.ao.configuration, {
      aoRadius: 2.2,
      distanceFalloff: 1.2,
      intensity: 2.6,
      color: new THREE.Color('#2a2452'), // occlusion tinted blue-violet, never grey
      gammaCorrection: false, // pmndrs keeps the chain linear
      halfRes: true,
    });
    this.ao.setQualityMode('Medium');
    this.composer.addPass(this.ao);

    // Subtle blur on distant scenery only; the play area stays sharp.
    const dof = new DepthOfFieldEffect(camera, { worldFocusDistance: 35, worldFocusRange: 140, bokehScale: 1.6, resolutionScale: 0.5 });
    this.composer.addPass(new EffectPass(camera, dof));

    // Bloom only on very bright pixels: the sun disc, lamp flames, eyes, light motes.
    const bloom = new BloomEffect({ luminanceThreshold: 1.6, luminanceSmoothing: 0.4, intensity: 1.1, mipmapBlur: true, radius: 0.7 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const vignette = new VignetteEffect({ offset: 0.32, darkness: 0.5 });
    this.composer.addPass(new EffectPass(camera, bloom, new GradeEffect(), tone, vignette));
  }

  /** Render a different scene (an interior) with the same effects. */
  setScene(scene: THREE.Scene) {
    this.scene = scene;
    this.pass.mainScene = scene;
    (this.ao as unknown as { scene: THREE.Scene }).scene = scene;
  }

  setSize(w: number, h: number) {
    this.composer.setSize(w, h);
  }

  render(dt: number) {
    if (this.enabled) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}
