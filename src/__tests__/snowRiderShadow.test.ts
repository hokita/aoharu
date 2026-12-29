import { Texture } from 'three';
import { describe, expect, it } from 'vitest';

import { buildRider } from '../snow3d/rider/buildRider';
import { RIDER_PALETTE } from '../snow3d/rider/parts';

describe('rider blob shadow', () => {
  it('drops below the rider and shrinks, then comes back under the board', () => {
    const rider = buildRider(RIDER_PALETTE, { face: new Texture(), board: new Texture() });
    const shadow = rider.group.getObjectByName('shadow');
    const restY = shadow?.position.y ?? Number.NaN;
    const [restWidth, restHeight, restLength] = shadow?.scale.toArray() ?? [0, 0, 0];
    rider.dropShadow({ drop: 1.5, scale: 0.5 });
    expect(shadow?.position.y).toBeCloseTo(restY - 1.5);
    expect(shadow?.scale.toArray()).toEqual([restWidth * 0.5, restHeight, restLength * 0.5]);
    rider.dropShadow({ drop: 0, scale: 1 });
    expect(shadow?.position.y).toBeCloseTo(restY);
    expect(shadow?.scale.toArray()).toEqual([restWidth, restHeight, restLength]);
  });
});
