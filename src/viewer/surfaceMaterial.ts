import { Color, DoubleSide, MeshPhysicalMaterial } from 'three';

/**
 * The material of bone, tooth, cartilage and muscle. It is the standard physically
 * based material of three.js with three additions of our own:
 *
 * 1. Baked light. The model files carry, per vertex, how open the surface is to
 *    its surroundings (red: counting only its own mesh, green: counting the
 *    whole skeleton). Hollows, grooves and the gaps of joints are darkened with
 *    it, which is what makes a shape read as solid. `sceneLight` chooses between
 *    the two values, `occlusion` says how strongly the shade is applied.
 * 2. Ridges and grooves. The files also say, per vertex, whether the surface
 *    is a crest or a furrow compared with its surroundings (blue). Crests are
 *    drawn a little lighter, as if rubbed, and furrows slightly darker, which
 *    brings out the relief of a bone at every distance.
 * 3. Surface variation, generated in the shader: soft patches that keep a large
 *    bone from looking like plastic, and a fine grain with a matching relief
 *    that appears only when the surface is seen close up.
 * 4. Muscles: fibres. The files say, per vertex, where the fibre that passes there
 *    crosses the middle of the muscle. That place is the same all along a fibre,
 *    so noise read there is drawn out into strands that follow the muscle, and
 *    the ends that are tendon run into the red part strand by strand (D-91).
 * 5. No textures: nothing is downloaded and nothing can be copied from elsewhere.
 */
export interface SurfaceOptions {
  readonly color: string;
  readonly roughness: number;
  /** Colour that hollows and crevices tend to. */
  readonly shade: string;
  /** Strength of patches and grain, 0 (none) to 1. */
  readonly variation: number;
  /** How strongly ridges and grooves are brought out, 0 (not at all) to 1. Default 1. */
  readonly relief?: number;
  /** A thin glossy layer, as on enamel. */
  readonly clearcoat?: number;
  readonly emissive?: string;
  readonly emissiveIntensity?: number;
  /** For patches that lie on another mesh: drawn slightly towards the viewer. */
  readonly lifted?: boolean;
  /**
   * True (default): darkened by what the whole skeleton shades. False: only by
   * what the mesh shades itself, for a mesh whose neighbours are not all shown.
   */
  readonly sceneLight?: boolean;
  /**
   * The geometry carries a tint for every corner (see regions/paint.ts): red,
   * green and blue, and how strongly it covers the colour of the material.
   * Places on a bone are painted with it; everything else about the surface,
   * its shade and its grain, stays as it is.
   */
  readonly tinted?: boolean;
  /**
   * How much of the baked shade is applied, 0 (none) to 1 (all, default).
   * Joint cartilage lies in the gap between two bones, the darkest place there
   * is; with the full shade it would be black instead of the colour that tells
   * it from bone.
   */
  readonly occlusion?: number;
  /**
   * For a mesh that was cut open (viewer/cut.ts): the colour of its inside.
   * A mesh is a skin with nothing in it. Wherever the inner side of that skin
   * is seen through a cut, one flat colour without light or shade is drawn, and
   * the eye reads it as the face of the cut: a flat face has one colour all
   * over, whatever lies behind it.
   */
  readonly cutColour?: string;
  /**
   * For a muscle: its geometry carries fibres, and this is the colour of the
   * parts that are tendon. `color` is the colour of the rest.
   */
  readonly tendonColour?: string;
}

/** The numbers of the attribute "fibre" are lengths in steps of this many to a metre (writeGlb.ts). */
export const FIBRE_STEPS = 16384;

const DECLARATIONS = /* glsl */ `
varying vec3 vSurfacePosition;
uniform float uSceneLight;
uniform float uOcclusion;
uniform vec3 uShade;
uniform float uVariation;
uniform float uRelief;

float surfaceHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float surfaceNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(surfaceHash(i), surfaceHash(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(surfaceHash(i + vec3(0.0, 1.0, 0.0)), surfaceHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(surfaceHash(i + vec3(0.0, 0.0, 1.0)), surfaceHash(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(surfaceHash(i + vec3(0.0, 1.0, 1.0)), surfaceHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}
`;

/** Replaces the stock handling of vertex colours: ours are light values, not colours. */
const COLOUR = /* glsl */ `
float bakedLight = 1.0;
float surfaceBend = 0.0;
#ifdef USE_COLOR
  bakedLight = mix(vColor.r, vColor.g, uSceneLight);
  surfaceBend = vColor.b * 2.0 - 1.0;
#endif
bakedLight = pow(mix(1.0, clamp(bakedLight, 0.0, 1.0), uOcclusion), 2.2);

// How much surface one pixel covers. Detail smaller than a pixel would only
// flicker, so each layer fades out before it gets there.
float surfaceFootprint = length(fwidth(vSurfacePosition));
float patchFade = 1.0 - smoothstep(0.004, 0.02, surfaceFootprint);
float grainFade = 1.0 - smoothstep(0.00022, 0.0011, surfaceFootprint);
float surfacePatches =
  surfaceNoise(vSurfacePosition * 48.0) * 0.6 + surfaceNoise(vSurfacePosition * 131.0) * 0.4 - 0.5;
float surfaceGrain =
  (surfaceNoise(vSurfacePosition * 1350.0) * 0.6 + surfaceNoise(vSurfacePosition * 3100.0) * 0.4 - 0.5) *
  grainFade;
diffuseColor.rgb *= 1.0 + uVariation * (surfacePatches * 0.2 * patchFade + surfaceGrain * 0.18);
// Crests lighter, furrows a little darker and warmer. A furrow is marked lightly:
// drawn dark, the creases of the model look like cracks in the bone.
diffuseColor.rgb *= 1.0 + uRelief * 0.2 * max(surfaceBend, 0.0);
diffuseColor.rgb *= mix(vec3(1.0), uShade, uRelief * 0.15 * max(-surfaceBend, 0.0));
diffuseColor.rgb *= mix(uShade, vec3(1.0), bakedLight);
`;

/** For a muscle: where the fibre of every corner crosses the middle, and how far it is in the tendon. */
const FIBRE_IN = /* glsl */ `
attribute vec4 fibre;
varying vec4 vFibre;`;

/**
 * Bundles of about two millimetres and strands of a third of that. Each fades
 * out before it is finer than a pixel. Where the fibres draw together towards a
 * tendon, the place they are read at changes faster and the strands get finer,
 * as they do in a muscle.
 */
const FIBRES = /* glsl */ `
float fibreFootprint = length(fwidth(vFibre.xyz));
float bundleFade = 1.0 - smoothstep(0.0007, 0.003, fibreFootprint);
float strandFade = 1.0 - smoothstep(0.0002, 0.0008, fibreFootprint);
// No fibre is quite straight: the place wanders a little on the way.
vec3 fibrePlace = vFibre.xyz + 0.0011 * (vec3(
  surfaceNoise(vSurfacePosition * 70.0),
  surfaceNoise(vSurfacePosition * 70.0 + 19.0),
  surfaceNoise(vSurfacePosition * 70.0 + 47.0)) - 0.5);
float bundles = (surfaceNoise(fibrePlace * 430.0) * 0.55 + surfaceNoise(fibrePlace * 980.0) * 0.45 - 0.5) * bundleFade;
float strands = (surfaceNoise(fibrePlace * 2300.0) - 0.5) * strandFade;
float tendon = smoothstep(-0.22, 0.22, vFibre.w + (surfaceNoise(fibrePlace * 620.0) - 0.5) * 1.7 * bundleFade);
diffuseColor.rgb = mix(diffuseColor.rgb, uTendon, tendon);
diffuseColor.rgb *= 1.0 + bundles * mix(0.55, 0.2, tendon) + strands * mix(0.34, 0.16, tendon);
float fibreHeight = bundles * 0.0005 + strands * 0.00012;
`;

/** For a painted geometry: the tint of every corner comes in beside its place. */
const TINT_IN = /* glsl */ `
attribute vec4 tint;
varying vec4 vTint;`;

/** The tint takes the place of the colour before shade and grain are laid over it. */
const TINT = /* glsl */ `
diffuseColor.rgb = mix(diffuseColor.rgb, vTint.rgb, vTint.a);
`;

/** A relief that follows the grain; the slope is taken per metre, so it looks the same at every zoom. */
const reliefOf = (fibred: boolean): string => /* glsl */ `
{
  vec3 reliefDx = dFdx(-vViewPosition);
  vec3 reliefDy = dFdy(-vViewPosition);
  float reliefHeight = surfaceGrain * uVariation * 0.00016${fibred ? ' + fibreHeight' : ''};
  float slopeX = dFdx(reliefHeight) / max(length(reliefDx), 1e-7);
  float slopeY = dFdy(reliefHeight) / max(length(reliefDy), 1e-7);
  vec3 sigmaX = normalize(reliefDx);
  vec3 sigmaY = normalize(reliefDy);
  vec3 r1 = cross(sigmaY, normal);
  vec3 r2 = cross(normal, sigmaX);
  float det = dot(sigmaX, r1) * faceDirection;
  vec3 gradient = sign(det) * (slopeX * r1 + slopeY * r2);
  normal = normalize(abs(det) * normal - gradient);
}
`;

/** Highlights do not reach into hollows either. */
const OCCLUDED_HIGHLIGHTS = /* glsl */ `
reflectedLight.indirectSpecular *= bakedLight;
reflectedLight.directSpecular *= mix(0.35, 1.0, bakedLight);
`;

const CUT_FACE = /* glsl */ `
if (!gl_FrontFacing) outgoingLight = uCutColour;
`;

export function createSurfaceMaterial(options: SurfaceOptions): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({
    color: options.color,
    roughness: options.roughness,
    metalness: 0,
    clearcoat: options.clearcoat ?? 0,
    clearcoatRoughness: 0.25,
    // Both faces are drawn: some meshes are open shells (a region cut out of a
    // bone, a surface patch), and their inside must not look like a hole.
    side: DoubleSide,
    vertexColors: true,
    // A constant pull only. A pull that grows with the slope would draw a patch
    // that is seen edge-on through the bone in front of it.
    polygonOffset: options.lifted === true,
    polygonOffsetFactor: 0,
    polygonOffsetUnits: -8,
  });
  if (options.emissive !== undefined) {
    material.emissive = new Color(options.emissive);
    material.emissiveIntensity = options.emissiveIntensity ?? 1;
  }
  const shade = new Color(options.shade);
  const tinted = options.tinted === true;
  const cut = options.cutColour === undefined ? null : new Color(options.cutColour);
  const tendon = options.tendonColour === undefined ? null : new Color(options.tendonColour);
  const comesIn = `${tinted ? TINT_IN : ''}${tendon ? FIBRE_IN : ''}`;
  const handedOn = `${tinted ? '\nvTint = tint;' : ''}${
    tendon ? `\nvFibre = fibre / ${FIBRE_STEPS}.0;` : ''
  }`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSceneLight = { value: options.sceneLight === false ? 0 : 1 };
    shader.uniforms.uOcclusion = { value: options.occlusion ?? 1 };
    shader.uniforms.uShade = { value: shade };
    shader.uniforms.uVariation = { value: options.variation };
    shader.uniforms.uRelief = { value: options.relief ?? 1 };
    if (cut) shader.uniforms.uCutColour = { value: cut };
    if (tendon) shader.uniforms.uTendon = { value: tendon };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSurfacePosition;${comesIn}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvSurfacePosition = position;${handedOn}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${DECLARATIONS}${tinted ? '\nvarying vec4 vTint;' : ''}${
          cut ? '\nuniform vec3 uCutColour;' : ''
        }${tendon ? '\nvarying vec4 vFibre;\nuniform vec3 uTendon;' : ''}`,
      )
      .replace('#include <color_fragment>', `${tendon ? FIBRES : ''}${tinted ? TINT : ''}${COLOUR}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n${reliefOf(tendon !== null)}`,
      )
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${OCCLUDED_HIGHLIGHTS}`)
      .replace('#include <opaque_fragment>', `${cut ? CUT_FACE : ''}#include <opaque_fragment>`);
  };
  // All surface materials share one shader program; the tinted ones share a
  // second, those of a mesh that was cut open a third, and muscles have their own.
  material.customProgramCacheKey = () =>
    `anatomy-surface-4${tinted ? '-tint' : ''}${cut ? '-cut' : ''}${tendon ? '-fibre' : ''}`;
  return material;
}
