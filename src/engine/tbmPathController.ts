import * as THREE from 'three';
import { computeCurveFrame } from './tunnelAlignment';

export interface TBMPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  tangent: THREE.Vector3;
  chainageM: number;
  u: number;
}

/**
 * Computes the TBM's 3D world position and orientation quaternion at a given
 * excavated distance (m) along a 3D CatmullRomCurve3.
 */
export function getTBMPoseAlongCurve(
  curve: THREE.CatmullRomCurve3,
  distanceM: number,
): TBMPose {
  const totalLen = Math.max(0.1, curve.getLength());
  const clampedDist = Math.max(0, Math.min(totalLen, distanceM));
  const u = clampedDist / totalLen;
  const frame = computeCurveFrame(curve, u, totalLen);

  // TBM forward axis is +Z, lateral is right (+X), vertical is up (+Y)
  const basis = new THREE.Matrix4().makeBasis(frame.right, frame.up, frame.tangent);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(basis);

  return {
    position: frame.position,
    quaternion,
    tangent: frame.tangent,
    chainageM: clampedDist,
    u,
  };
}
