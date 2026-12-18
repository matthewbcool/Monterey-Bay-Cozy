import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Mesh, PerspectiveCamera } from 'three';
import data from '../src/data/pacific-grove-west.json';
import { createGroveWildlife } from '../src/models/habitat/groveWildlife';
import { disposeObject } from '../src/models/props/primitives';
import { createLodController } from '../src/models/shared/lod/controller';
import { canStandAt, nearbySolids, type GymCollider } from '../src/viewer/avatarController';
import { createTestingGym } from '../src/viewer/testingGym';
import { groveHeight } from '../src/viewer/mapStudy/groveTerrain';

test('Both west stops and the mapped sanctuary path support a wide avatar and suit flight', async () => {
  const gym=createTestingGym(), lod=createLodController();
  try {
    const {grove}=gym;
    assert.ok(grove.treeCount>15);
    const local=nearbySolids(gym.colliders,.42);
    for(const id of ['downtown','sanctuary'] as const) {
      const {x,y,z}=grove.stop(id);
      assert.equal(grove.destinationAt(x,z),id);
      assert.ok(canStandAt(x,z,gym.bounds,gym.colliders,.42));
      assert.ok(local(x,z).length<gym.colliders.length/2);
      assert.equal(gym.flightWater(x,z),undefined);
      assert.ok(Math.abs(gym.groundHeight(x,z)-y)<.06);
      assert.ok(Math.abs(gym.flightFloor(x,z)-y)<.06);
    }
    const trail=data.roads.filter(r=>r.id===863646920);
    assert.ok(trail.length>6);
    for(const {points:[[x,z],[xx,zz]]} of trail) {
      const n=Math.ceil(Math.hypot(xx-x,zz-z));
      for(let i=0;i<=n;i++) {
        const a=x+(xx-x)*i/n,b=z+(zz-z)*i/n;
        assert.ok(canStandAt(a,b,gym.bounds,local(a,b),.42), 'blocked trail at '+[a,b]);
        assert.equal(gym.groundHeight(a,b),groveHeight(a,b));
      }
    }
    await lod.register(grove.root);
    const cost=lod.stats(grove.root);
    console.log('Pacific Grove before culling',cost);
    assert.ok(cost.near.draws<=70 && cost.near.triangles<110000 && cost.bytes<8000000);
    assert.ok(cost.mid.triangles<cost.near.triangles && cost.far.triangles<cost.mid.triangles*.85);
    const camera=new PerspectiveCamera(45,1,.1,5000);
    camera.position.set(-1190,100,680);
    camera.lookAt(grove.stop('sanctuary'));
    lod.update(camera,800,0,true);
    assert.ok(lod.inspect(grove.root).some(m=>m.name.startsWith('Pacific Grove block') && m.level==='far'));
    grove.update(camera.position,200,.1,false);
    assert.ok(lod.stats(grove.root).near.draws<cost.near.draws);
  } finally { lod.dispose(); gym.dispose(); }
});

test('Collision queries include adjacent cells, moving hulls and pickups',()=>{
  const fixed:GymCollider={kind:'box',minX:-1,maxX:-.1,minZ:-1,maxZ:1,fixed:true};
  const hull:GymCollider={kind:'circle',x:200,z:0,radius:1};
  const solids:GymCollider[]=[...Array(128).fill(fixed),hull];
  const query=nearbySolids(solids,.42);
  assert.ok(query(.1,0).includes(fixed));
  assert.deepEqual(query(55,0),[hull]);
  hull.x=55;
  assert.equal(query(55,0)[0],hull);
  solids.pop();
  assert.equal(query(55,0).length,0);
  solids.push(hull);
  assert.equal(query(55,0)[0],hull);
});

for(const id of ['california-poppy','california-quail'] as const) {
  test(id+' is seeded and drops triangles at both LOD transitions',async()=>{
    const lod=createLodController(),a=createGroveWildlife(id,432),b=createGroveWildlife(id,432);
    try {
      const positions=(root:typeof a)=>(root.children[0] as Mesh).geometry.getAttribute('position').array;
      assert.deepEqual(positions(a),positions(b));
      await lod.register(a);
      const cost=lod.stats(a);
      console.log(id,cost);
      assert.equal(cost.near.draws,1);
      for(let seed=0;seed<32;seed++) {
        const sample=createGroveWildlife(id,seed);
        const geometry=(sample.children[0] as Mesh).geometry;
        const count=geometry.index?.count??geometry.getAttribute('position').count;
        assert.equal(count/3,cost.near.triangles);
        assert.equal(sample.userData.seed,seed);
        disposeObject(sample);
      }
      assert.ok(cost.near.triangles<900 && cost.mid.triangles<cost.near.triangles && cost.far.triangles<cost.near.triangles*.3);
    } finally { lod.dispose();disposeObject(a);disposeObject(b); }
  });
}
