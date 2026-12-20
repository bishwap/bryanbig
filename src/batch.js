import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Collapse many small static meshes into a few: one draw call per distinct surface, colour baked into the vertices.
const tid = (t) => (t ? t.uuid : 0);
const sig = (o, m) => [m.type, tid(m.map), tid(m.normalMap), m.roughness, m.metalness, m.emissive?.getHex(), m.emissiveIntensity, m.side, m.flatShading, m.toneMapped, m.envMapIntensity, o.castShadow, o.receiveShadow, o.renderOrder].join('|');
const ok = (o) => o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !o.userData.dyn && !Array.isArray(o.material) && (o.material.isMeshStandardMaterial || o.material.isMeshBasicMaterial)
  && !o.material.transparent && !o.material.vertexColors && !o.material.alphaMap && !o.material.emissiveMap && !o.geometry.morphAttributes.position && o.geometry.attributes.normal;
const M = new THREE.Matrix4(), I = new THREE.Matrix4();

// Merges every eligible mesh under `root` (except inside `skip` objects) into meshes parented to `root`.
export function batchStatic(root, skip = []) {
  const groups = new Map(), list = [];
  const walk = (o) => { if (skip.includes(o) || o.isCamera || !o.visible) return; if (ok(o)) list.push(o); for (const c of o.children) walk(c); };
  root.updateWorldMatrix(true, true); walk(root);
  I.copy(root.matrixWorld).invert();
  for (const o of list) { if (o.children.some((c) => !list.includes(c) && (c.isSprite || c.isLight || c.isPoints))) continue; const k = sig(o, o.material); (groups.get(k) || groups.set(k, []).get(k)).push(o); }
  const made = [];
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const geos = g.map((o) => {
      let q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const n of Object.keys(q.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv') q.deleteAttribute(n);
      q.morphAttributes = {};
      const n = q.attributes.position.count;
      if (!q.attributes.uv) q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      const c = o.material.color, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      q.setAttribute('color', new THREE.BufferAttribute(col, 3));
      q.applyMatrix4(M.multiplyMatrices(I, o.matrixWorld));
      return q;
    });
    const mat = g[0].material.clone(); mat.color.set(0xffffff); mat.vertexColors = true;
    const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
    geos.forEach((q) => q.dispose());
    mesh.castShadow = g[0].castShadow; mesh.receiveShadow = g[0].receiveShadow; mesh.renderOrder = g[0].renderOrder; mesh.userData.gx = 1; mesh.userData.dyn = 1;
    for (const o of g) { for (const c of [...o.children]) root.attach(c); o.parent.remove(o); }
    root.add(mesh); made.push(mesh);
  }
  return made;
}
