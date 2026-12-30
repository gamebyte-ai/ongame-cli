import * as T from 'three';

// Helps the graphics chip skip whatever the camera can't see. Large meshes come in pieces, and
// before each picture every piece shows or hides, depending on whether it may be in sight.
const view = new T.Frustum(), clip = new T.Matrix4();
export const sightOf = camera => view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
// A shape is out of sight when all its corners lie beyond the same side of the view.
export const mayShow = ({planes}, corners) => planes.every(plane => corners.some(corner => plane.distanceToPoint(corner) >= 0));

// A mesh that draws only one stretch of a list of triangles. All pieces share the corners.
export function genPiece({attributes, index}, material, first, count) {
  const geometry = new T.BufferGeometry();
  for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
  geometry.setIndex(index);
  geometry.setDrawRange(first, count);
  // The shader moves the corners, so Three.js can't tell where they are. Don't let it try, because
  // it would go over all the corners again for every piece.
  geometry.boundingSphere = new T.Sphere();
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

// Goes over a grid in narrow strips. The graphics chip remembers the last few corners it worked
// out, and in a strip the row before is still among them, so it works out most corners once.
export function strips(width, height, visit, wide = 10) {
  for (let left = 0; left < width; left += wide) for (let y = 0; y < height; y++) for (let x = left; x < Math.min(width, left + wide); x++) visit(x, y);
}
