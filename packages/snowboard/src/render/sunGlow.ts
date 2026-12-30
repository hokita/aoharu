import shared from '../../blender/props/scripts/sky.json' with { type: 'json' };

const terms = shared.glowTerms
  .map(({ weight, power }) => `${weight.toFixed(4)} * pow(toSun, ${power.toFixed(1)})`)
  .join(' + ');

export const SUN_GLOW_GLSL = `
float sunGlow(float toSun) {
  return ${terms};
}
`;
