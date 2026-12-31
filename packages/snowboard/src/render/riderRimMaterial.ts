import { Color, Material, Mesh, type Object3D } from 'three';

export const RIDER_RIM = { colour: '#ffe2c4', strength: 0.6, power: 3, fill: 0.3 };

const RIM_PROGRAM = 'rider-rim';
const EMISSIVE_CHUNK = '#include <emissivemap_fragment>';
const COMMON_CHUNK = '#include <common>';

const RIM = `${EMISSIVE_CHUNK}
float riderFacing = saturate(dot(normalize(normal), normalize(vViewPosition)));
float riderOcclusion = 1.0;
#ifdef USE_AOMAP
riderOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
#endif
totalEmissiveRadiance += diffuseColor.rgb * (riderRimColour * pow(1.0 - riderFacing, riderRimPower) + riderFill * riderFacing * riderOcclusion);`;

export function withRiderRim(fragmentShader: string): string {
  if (!fragmentShader.includes(EMISSIVE_CHUNK) || !fragmentShader.includes(COMMON_CHUNK))
    throw new Error(`rider rim needs ${COMMON_CHUNK} and ${EMISSIVE_CHUNK}`);
  return fragmentShader
    .replace(
      COMMON_CHUNK,
      `${COMMON_CHUNK}\nuniform vec3 riderRimColour;\nuniform float riderRimPower;\nuniform float riderFill;`,
    )
    .replace(EMISSIVE_CHUNK, RIM);
}

function rimMaterial(source: Material): Material {
  const material = source.clone();
  const colour = new Color(RIDER_RIM.colour).multiplyScalar(RIDER_RIM.strength);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.riderRimColour = { value: colour };
    shader.uniforms.riderRimPower = { value: RIDER_RIM.power };
    shader.uniforms.riderFill = { value: RIDER_RIM.fill };
    shader.fragmentShader = withRiderRim(shader.fragmentShader);
  };
  material.customProgramCacheKey = () => RIM_PROGRAM;
  return material;
}

export function applyRiderRim(root: Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const material = node.material;
    if (material instanceof Material && material.customProgramCacheKey() !== RIM_PROGRAM)
      node.material = rimMaterial(material);
  });
}
