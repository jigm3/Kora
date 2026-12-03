import * as THREE from 'three';

/**
 * Lavender dusk atmosphere (CLAUDE.md, Art direction).
 *
 * Exponential height fog is injected into Three's shared fog shader chunks, so every built-in
 * material that has `fog: true` gets it with no per-material work. Density is highest at ground
 * level and falls off with height; a small distance term fades the far mountains into the sky.
 * The fog brightens and warms toward the sun, and the sky shader uses the same formula at its
 * horizon so terrain and sky meet without a seam.
 */

export const SUN_DIR = new THREE.Vector3(-0.62, 0.36, 0.74).normalize(); // dusk sun ~20° up, south-west
export const FOG_COLOR = new THREE.Color('#aab1e2');
export const FOG_SUN_COLOR = new THREE.Color('#f4d9e0');
export const SKY_MID = new THREE.Color('#9aa3dc');
export const SKY_ZENITH = new THREE.Color('#4f5bb4');

export const FOG = {
  density: 0.0068, // height fog density at the fog base
  falloff: 0.075, // how fast it thins with height (per meter)
  base: -2, // fog origin, just below the valley floor so mist pools low
  distance: 0.00042, // plain distance fog, for the far ranges
  max: 0.97,
  sunPower: 7,
  sunMix: 0.65,
};

const f = (n: number) => n.toFixed(6);
const v3 = (v: THREE.Vector3 | THREE.Color) =>
  v instanceof THREE.Color ? `vec3(${f(v.r)}, ${f(v.g)}, ${f(v.b)})` : `vec3(${f(v.x)}, ${f(v.y)}, ${f(v.z)})`;

/** GLSL shared by the fog chunk and the sky. Colors are linear. */
function fogGLSL() {
  return /* glsl */ `
  vec3 koraFogColor(vec3 dir) {
    float s = pow(max(dot(dir, ${v3(SUN_DIR)}), 0.0), ${f(FOG.sunPower)});
    return mix(fogColor, ${v3(FOG_SUN_COLOR)}, s * ${f(FOG.sunMix)});
  }`;
}

export function installHeightFog() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = /* glsl */ `
  #ifdef USE_FOG
    varying float vFogDepth;
    varying vec3 vFogWorld;
  #endif`;
  C.fog_vertex = /* glsl */ `
  #ifdef USE_FOG
    vFogDepth = - mvPosition.z;
    vFogWorld = (inverse(viewMatrix) * mvPosition).xyz;
  #endif`;
  C.fog_pars_fragment = /* glsl */ `
  #ifdef USE_FOG
    uniform vec3 fogColor;
    varying float vFogDepth;
    varying vec3 vFogWorld;
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear;
      uniform float fogFar;
    #endif
    ${fogGLSL()}
  #endif`;
  C.fog_fragment = /* glsl */ `
  #ifdef USE_FOG
    vec3 fogRay = vFogWorld - cameraPosition;
    float fogDist = length(fogRay);
    vec3 fogDir = fogRay / max(fogDist, 1e-4);
    float camH = cameraPosition.y - (${f(FOG.base)});
    float bdy = ${f(FOG.falloff)} * fogRay.y;
    float integ = abs(bdy) > 1e-3 ? (1.0 - exp(-bdy)) / bdy : 1.0;
    #ifdef FOG_EXP2
      float fogA = fogDensity;
    #else
      float fogA = ${f(FOG.density)};
    #endif
    float fogAmount = fogA * exp(-${f(FOG.falloff)} * camH) * integ * fogDist + ${f(FOG.distance)} * fogDist;
    float fogFactor = min(1.0 - exp(-fogAmount), ${f(FOG.max)});
    gl_FragColor.rgb = mix(gl_FragColor.rgb, koraFogColor(fogDir), fogFactor);
  #endif`;
}

export function buildSky(scene: THREE.Scene) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { fogColor: { value: FOG_COLOR } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 fogColor;
      varying vec3 vDir;
      ${fogGLSL()}
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 horizon = koraFogColor(normalize(vec3(d.x, 0.0, d.z)));
        // Slow falloff: the horizon glow fades quickly, then dark blue dominates.
        vec3 col = mix(horizon, ${v3(SKY_MID)}, smoothstep(0.0, 0.22, h));
        col = mix(col, ${v3(SKY_ZENITH)}, smoothstep(0.12, 0.75, h));
        float s = max(dot(d, ${v3(SUN_DIR)}), 0.0);
        col += vec3(1.0, 0.86, 0.78) * pow(s, 24.0) * 0.6;             // halo
        col = mix(col, vec3(9.0, 8.4, 7.6), smoothstep(0.9990, 0.9994, s)); // bright disc (blooms)
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);
  scene.fog = new THREE.FogExp2(FOG_COLOR, FOG.density);
  scene.background = FOG_COLOR.clone();
}

/** Soft points of light drifting around the player. */
export function buildMotes(scene: THREE.Scene, count = 260) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,245,230,0.5)');
  g.addColorStop(1, 'rgba(255,240,220,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  const R = 30;
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([(Math.random() - 0.5) * 2 * R, Math.random() * 7 + 0.3, (Math.random() - 0.5) * 2 * R], i * 3);
    seed[i] = Math.random() * 100;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: tex,
    size: 0.16,
    color: new THREE.Color(2.2, 2.0, 1.7),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    fog: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  return {
    update(dt: number, t: number, center: THREE.Vector3, still: boolean) {
      const p = geo.attributes.position as THREE.BufferAttribute;
      const k = still ? 0.15 : 1;
      for (let i = 0; i < count; i++) {
        let x = p.getX(i) + Math.sin(t * 0.3 + seed[i]) * 0.25 * dt * k + 0.12 * dt * k;
        let y = p.getY(i) + Math.sin(t * 0.5 + seed[i] * 1.7) * 0.15 * dt * k;
        let z = p.getZ(i) + Math.cos(t * 0.25 + seed[i]) * 0.25 * dt * k;
        // Wrap around the player so the motes always surround them.
        if (x - center.x > R) x -= 2 * R;
        if (x - center.x < -R) x += 2 * R;
        if (z - center.z > R) z -= 2 * R;
        if (z - center.z < -R) z += 2 * R;
        if (y < 0.2) y = 7;
        if (y > 7.5) y = 0.3;
        p.setXYZ(i, x, y, z);
      }
      p.needsUpdate = true;
    },
  };
}
