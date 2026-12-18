import { Group, InstancedMesh, Mesh, Object3D, Vector3 } from 'three';
import data from '../../data/pacific-grove-west.json';
import { createGroveWildlife } from '../../models/habitat/groveWildlife';
import { disposeObject } from '../../models/props/primitives';
import { mulberry32 } from '../../models/shared/random';
import { insidePolygon, type GymCollider, type GymPoint } from '../avatarController';
import { createGymButterflies } from '../testingGym/butterflies';
import { createParkNature } from '../testingGym/nature';
import { buildGroveBlocks } from './groveBlocks';
import { groveHeight, inGrove } from './groveTerrain';
import { projectWaterfront, waterfrontHeight } from './waterfront';

const trail=data.roads.filter(r=>r.id===863646920);
// Authored median and verge trees, clear of the mapped carriageways and paths.
const streetTrees:GymPoint[]=[
  [-140,469],[-124,478],[-109,487],[-97,493],[-70,507],[-55,516],
  [-39,523],[-21,532.35],[-5,541.53],[13,551.16],[29,560.35],[45,569.53],
];
export const groveStops={
  downtown:[-89.15,503.992], // Lighthouse Avenue at Forest Avenue, waterfront cache
  sanctuary:trail[6].points[0],
} as const;
export type GroveStop=keyof typeof groveStops;

export function groveDestination(x:number,z:number):GroveStop|undefined {
  if(x < -1100 && z<40 && inGrove(x,z)) return 'sanctuary';
  if(inGrove(x,z) || (x>=-145 && x<150 && Math.abs(z-.574*x-549)<70)) return 'downtown';
}

function nearTrail(x:number,z:number) {
  return trail.some(({points:[[a,b],[c,d]]})=>{
    const dx=c-a, dz=d-b;
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
    return Math.hypot(x-a-dx*t,z-b-dz*t)<3.4;
  });
}

export function createPacificGrove(origin:readonly [number,number]=data.origin as [number,number]) {
  const root=new Group(), habitat=new Group();
  root.name='Downtown Pacific Grove and Monarch Grove Sanctuary';
  const flightObstacles=buildGroveBlocks(root);
  const colliders:GymCollider[]=[...flightObstacles];
  const random=mulberry32(36809605), trees=createParkNature(random,groveHeight);
  const park:GymPoint[]=data.sanctuary.points.map(([x,z])=>[x,z]);
  let treeCount=0;
  for(let x=-1298;x<-1200;x+=9) for(let z=-174;z<-40;z+=9) {
    const tx=x+random()*5,tz=z+random()*5;
    if(!insidePolygon(tx,tz,park)||nearTrail(tx,tz))continue;
    const height=10+random()*10, species=random()<.55?'monterey-pine':'monterey-cypress';
    trees.tree({x:tx,z:tz,height,species,sourceId:++treeCount});
    colliders.push({kind:'circle',x:tx,z:tz,radius:height*(species==='monterey-pine'?.06:.03)});
  }
  root.add(trees.finish());
  const oaks=createParkNature(mulberry32(120393432),waterfrontHeight);
  for(const [x,z] of streetTrees) {
    oaks.tree({x,z,height:4.5+Math.sin(x)*.65,species:'coast-live-oak',sourceId:++treeCount});
    colliders.push({kind:'circle',x,z,radius:.24});
  }
  root.add(oaks.finish());
  const [sx,sz]=groveStops.sanctuary;
  const butterflies=createGymButterflies(groveHeight,{x:sx-4,z:sz-1});
  const transform=new Object3D();
  for(const id of ['california-poppy','california-quail'] as const) {
    const source=createGroveWildlife(id,342).children[0] as Mesh;
    const flowers=id==='california-poppy';
    const batch=new InstancedMesh(source.geometry,source.material,flowers?26:3);
    batch.name=id;
    for(let i=0;i<batch.count;i++) {
      // Offset from the first bend along the trail normal, including on the slope.
      const run=1.8+random()*7, side=flowers?1.85+random()*1.25:-2-random();
      const x=sx-run+.334*side, z=sz+run*.355+.943*side;
      transform.position.set(x,groveHeight(x,z),z);
      transform.rotation.y=random()*Math.PI*2;
      transform.updateMatrix();
      batch.setMatrixAt(i,transform.matrix);
    }
    habitat.add(batch);
  }
  root.add(habitat,butterflies.root);
  const [x,z]=projectWaterfront([0,0],origin);
  root.position.set(x,0,z);
  root.scale.x=Math.cos(origin[1]*Math.PI/180)/Math.cos(data.origin[1]*Math.PI/180);
  function stop(id:GroveStop) {
    const [x,z]=groveStops[id], y=id==='downtown'?waterfrontHeight(x,z):groveHeight(x,z);
    return root.localToWorld(new Vector3(x,y+.045,z));
  }
  const blocks=root.children.filter((o):o is Mesh=>o instanceof Mesh);
  for(const block of blocks) block.geometry.computeBoundingSphere();
  let clock=0;
  function update(camera:Vector3,viewDistance:number,dt:number,animate:boolean) {
    // Skip blocks entirely past the fog, including shadow passes. Map Study keeps all tiles.
    for(const block of blocks) {
      const sphere=block.geometry.boundingSphere!;
      block.visible=camera.distanceToSquared(sphere.center)<(viewDistance+sphere.radius+40)**2;
    }
    habitat.visible=butterflies.root.visible=Math.hypot(camera.x-sx,camera.z-sz)<70 && camera.y<groveHeight(sx,sz)+65;
    if(butterflies.root.visible&&animate) butterflies.update(clock+=dt);
  }
  return {root,stop,destinationAt:groveDestination,treeCount,colliders,flightObstacles,update,dispose(){
    butterflies.root.removeFromParent();
    butterflies.dispose();
    root.traverse(o=>{if(o instanceof InstancedMesh)o.dispose();});
    disposeObject(root);
  }};
}
