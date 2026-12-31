import { Color, Material, Mesh, type Object3D } from 'three';

export const RIDER_RIM = { colour: '#ffe2c4', strength: 0.6, power: 3, fill: 0.3, hairFill: 1.4 };
export const HAIR_ATTRIBUTE = '_hair';

const RIM_PROGRAM = 'rider-rim';
const HAIR_PROGRAM = 'rider-rim-hair';
const EMISSIVE_CHUNK = '#include <emissivemap_fragment>';
const COMMON_CHUNK = '#include <common>';
const BEGIN_VERTEX_CHUNK = '#include <begin_vertex>';

function rim(fill: string): string {
  return `${EMISSIVE_CHUNK}
float riderFacing = saturate(dot(normalize(normal), normalize(vViewPosition)));
float riderOcclusion = 1.0;
#ifdef USE_AOMAP
riderOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
#endif
totalEmissiveRadiance += diffuseColor.rgb * (riderRimColour * pow(1.0 - riderFacing, riderRimPower) + ${fill} * riderOcclusion);`;
}

function requireChunks(shader: string, chunks: string[]): void {
  const missing = chunks.filter((chunk) => !shader.includes(chunk));
  if (missing.length > 0) throw new Error(`rider rim needs ${missing.join(' and ')}`);
}

export function withRiderRim(fragmentShader: string, hair = false): string {
  requireChunks(fragmentShader, [COMMON_CHUNK, EMISSIVE_CHUNK]);
  const hairDeclarations = hair ? '\nvarying float vRiderHair;\nuniform float riderHairFill;' : '';
  const fill = hair
    ? 'mix(riderFill * riderFacing, riderHairFill, vRiderHair)'
    : 'riderFill * riderFacing';
  return fragmentShader
    .replace(
      COMMON_CHUNK,
      `${COMMON_CHUNK}\nuniform vec3 riderRimColour;\nuniform float riderRimPower;\nuniform float riderFill;${hairDeclarations}`,
    )
    .replace(EMISSIVE_CHUNK, rim(fill));
}

export function withRiderHairVertex(vertexShader: string): string {
  requireChunks(vertexShader, [COMMON_CHUNK, BEGIN_VERTEX_CHUNK]);
  return vertexShader
    .replace(
      COMMON_CHUNK,
      `${COMMON_CHUNK}\nattribute float ${HAIR_ATTRIBUTE};\nvarying float vRiderHair;`,
    )
    .replace(BEGIN_VERTEX_CHUNK, `${BEGIN_VERTEX_CHUNK}\nvRiderHair = ${HAIR_ATTRIBUTE};`);
}

function rimMaterial(source: Material, hair: boolean): Material {
  const material = source.clone();
  const colour = new Color(RIDER_RIM.colour).multiplyScalar(RIDER_RIM.strength);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.riderRimColour = { value: colour };
    shader.uniforms.riderRimPower = { value: RIDER_RIM.power };
    shader.uniforms.riderFill = { value: RIDER_RIM.fill };
    if (hair) {
      shader.uniforms.riderHairFill = { value: RIDER_RIM.hairFill };
      shader.vertexShader = withRiderHairVertex(shader.vertexShader);
    }
    shader.fragmentShader = withRiderRim(shader.fragmentShader, hair);
  };
  const program = hair ? HAIR_PROGRAM : RIM_PROGRAM;
  material.customProgramCacheKey = () => program;
  return material;
}

export function applyRiderRim(root: Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const material = node.material;
    if (!(material instanceof Material)) return;
    const key = material.customProgramCacheKey();
    if (key === RIM_PROGRAM || key === HAIR_PROGRAM) return;
    node.material = rimMaterial(material, node.geometry.hasAttribute(HAIR_ATTRIBUTE));
  });
}
