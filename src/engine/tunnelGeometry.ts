import * as THREE from 'three';
import { computeCurveFrame } from './tunnelAlignment';

/**
 * Constructs a custom swept cylindrical tunnel BufferGeometry along a 3D CatmullRomCurve3
 * from u = startU to u = endU by generating perpendicular circular cross-sections
 * and connecting successive rings with triangles.
 */
export function buildSweptTunnelGeometry(
  curve: THREE.CatmullRomCurve3,
  radius: number,
  startU = 0,
  endU = 1,
  tubularSegments = 64,
  radialSegments = 24,
): THREE.BufferGeometry {
  const safeEnd = Math.max(startU + 0.001, Math.min(1, endU));
  const segs = Math.max(4, Math.round(tubularSegments * (safeEnd - startU)));
  const totalLen = curve.getLength();

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = startU + (i / segs) * (safeEnd - startU);
    const frame = computeCurveFrame(curve, u, totalLen);

    for (let j = 0; j <= radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Local normal perpendicular to tunnel tangent
      const nx = frame.right.x * cosT + frame.up.x * sinT;
      const ny = frame.right.y * cosT + frame.up.y * sinT;
      const nz = frame.right.z * cosT + frame.up.z * sinT;

      positions.push(
        frame.position.x + radius * nx,
        frame.position.y + radius * ny,
        frame.position.z + radius * nz,
      );
      normals.push(nx, ny, nz);
      uvs.push(i / segs, j / radialSegments);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Creates a single hollow precast lining ring geometry oriented along +Z,
 * which can be instanced and oriented along any 3D curve tangent via quaternion/matrix.
 */
export function createLiningRingGeometry(
  innerRadius: number,
  outerRadius: number,
  ringLength: number,
  radialSegments = 24,
): THREE.BufferGeometry {
  const half = ringLength * 0.46;
  const pts = [
    new THREE.Vector2(innerRadius, -half),
    new THREE.Vector2(outerRadius, -half),
    new THREE.Vector2(outerRadius, half),
    new THREE.Vector2(innerRadius, half),
    new THREE.Vector2(innerRadius, -half),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  geo.rotateX(Math.PI / 2); // align ring axis with +Z
  return geo;
}

/**
 * Computes a 4x4 transform matrix placing an object (whose forward axis is +Z)
 * onto a 3D curve at arc-length fraction u, aligned with tangent & world-up.
 */
export function getCurveTransformMatrix(
  curve: THREE.CatmullRomCurve3,
  u: number,
  totalLengthM: number,
): THREE.Matrix4 {
  const frame = computeCurveFrame(curve, u, totalLengthM);
  const basis = new THREE.Matrix4().makeBasis(frame.right, frame.up, frame.tangent);
  basis.setPosition(frame.position);
  return basis;
}
