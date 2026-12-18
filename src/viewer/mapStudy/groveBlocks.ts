import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, ShapeUtils, Vector2 } from 'three';
import { createToonMaterial } from '../../models/shared/style';
import { defineGeometryLods } from '../../models/shared/lod/geometry';
import type { GymPoint } from '../avatarController';
import { buildGroveTerrain, groveHeight } from './groveTerrain';
import data from '../../data/pacific-grove-west.json';
import { CALEDONIA, caledoniaHeight } from './caledonia';
import { WATERFRONT, waterfrontHeight } from './waterfront';

type Vertex=[number,number,number];
const palette=['#d3ae86','#ced5c8','#94afae','#e4cd9d','#a2b8c8','#cd9885'];
const awnings=['#2d7776','#a64a3f','#516687','#b67835'];
const colors=new Map<string,Color>();

// A tile has one vertex stream. Include detail in priority order so variant
// indices can drop windows, then smaller structures, without moving any wall.
class Tile {
  positions:number[]=[];
  paint:number[]=[];
  indices:number[][]=[[],[],[]];
  face(points:Vertex[], color:string, detail=0) {
    const first=this.positions.length/3;
    let tint=colors.get(color);
    if(!tint){tint=new Color(color);colors.set(color,tint);}
    for(const p of points) {
      this.positions.push(...p);
      this.paint.push(tint.r,tint.g,tint.b);
    }
    for(let i=2;i<points.length;i++) this.indices[detail].push(first,first+i-1,first+i);
  }
  mesh(material:ReturnType<typeof createToonMaterial>,name:string) {
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(this.positions,3));
    geometry.setAttribute('color',new Float32BufferAttribute(this.paint,3));
    const [core,trim,close]=this.indices;
    geometry.setIndex(core.concat(trim,close));
    geometry.computeVertexNormals();
    if(core.length && (trim.length||close.length)) {
      const variant=(indices:number[])=>{
        const g=new BufferGeometry();
        for(const [key,attribute] of Object.entries(geometry.attributes)) g.setAttribute(key,attribute);
        g.setIndex(indices);
        return g;
      };
      defineGeometryLods(geometry,()=>({mid:variant(core.concat(trim)),far:variant(core)}));
    } else defineGeometryLods(geometry,()=>({mid:geometry,far:geometry}));
    const mesh=new Mesh(geometry,material);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.userData.lodFeatureDiameter=17;
    return mesh;
  }
}

function facade(tile:Tile,a:number[],b:number[],height:number,base:number,seed:number) {
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(length<4) return;
  const dx=(b[0]-a[0])/length, dz=(b[1]-a[1])/length;
  const point=(u:number,y:number,out:number):Vertex=>[a[0]+u*dx-out*dz,base+y,a[1]+u*dz+out*dx];
  function panel(l:number,r:number,bottom:number,top:number,color:string,out=.055,sill=out,level=2) {
    tile.face([point(l,bottom,sill),point(r,bottom,sill),point(r,top,out),point(l,top,out)],color,level);
  }
  const count=Math.max(1,Math.floor(length/3.8)), width=length/count;
  panel(.06,length-.06,height-.32,height,'#f1e5cb',.08,.08,0);
  for(let i=0;i<count;i++) {
    const l=i*width+.32, r=(i+1)*width-.32;
    panel(l,r,.42,2.64,'#f5e6c8',.045);
    panel(l+.14,r-.14,.57,2.5,'#3b5960');
    panel(l+.15,r-.15,2.11,2.46,'#789ba1',.065);
    panel(l,r,2.73,3.12,awnings[seed%4],.08,.86,1);
    panel(l,r,2.55,2.74,awnings[seed%4],.86,.86,1);
    if(height>5.2) panel(l+.38,r-.38,3.64,4.94,'#49656e');
  }
}

/** Apply storefronts to street-facing edges only, including existing downtown blocks. */
function streetFront(a:number[],b:number[]) {
  const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
  const side=z-(.574*x+549);
  return x> -550 && x<115 && Math.abs(side)<34 && ((b[0]-a[0])+.574*(b[1]-a[1]))*side<0;
}

export function buildGroveBlocks(root:Group) {
  const tiles=new Map<string,Tile>();
  const obstacles:{kind:'box',minX:number,minZ:number,maxX:number,maxZ:number,top:number,footprint:GymPoint[]}[]=[];
  const tileAt=([x,z]:number[])=>{
    const key=Math.floor(x/150)+','+Math.floor(z/150);
    if(!tiles.has(key))tiles.set(key,new Tile());
    return tiles.get(key)!;
  };
  buildGroveTerrain((points,color)=>{
    tileAt(points[0]).face(points.map(([x,z])=>[x,groveHeight(x,z),z]),color);
  });
  function building(points:number[][],id:number,height:number,floor:(x:number,z:number)=>number,existing=false) {
    const ring=points.map(([x,z])=>new Vector2(x,z));
    // With Y up and +Z south, a clockwise XZ ring exposes the left side of each edge.
    const outer=ShapeUtils.isClockWise(ring)?points:[...points].reverse();
    const heights=outer.map(([x,z])=>floor(x,z)), base=Math.max(...heights);
    const bottom=Math.min(...heights)-.5, top=base+height;
    const xs=outer.map(p=>p[0]), zs=outer.map(p=>p[1]);
    const minX=Math.min(...xs), maxX=Math.max(...xs), minZ=Math.min(...zs), maxZ=Math.max(...zs);
    const small=Math.max(maxX-minX,maxZ-minZ)<9?1:0;
    for(let i=0;i<outer.length;i++) {
      const a=outer[i],b=outer[(i+1)%outer.length];
      if(streetFront(a,b)) facade(tileAt(a),a,b,height,base,id);
      if(existing) continue;
      const [x,z]=a,[xx,zz]=b;
      const tile=tileAt(outer[0]);
      tile.face([[x,bottom,z],[xx,bottom,zz],[xx,top,zz],[x,top,z]],palette[id%palette.length],small);
      if(Math.hypot(xx-x,zz-z)>5 && !streetFront(a,b)) {
        const dx=xx-x,dz=zz-z,len=Math.hypot(dx,dz);
        const p=(u:number,h:number):Vertex=>[x+dx*u-dz*.04/len,base+h,z+dz*u+dx*.04/len];
        tile.face([p(.3,1),p(.7,1),p(.7,2.45),p(.3,2.45)],'#54737a',2);
      }
    }
    if(existing) return;
    for(const [a,b,c] of ShapeUtils.triangulateShape(ring,[])) {
      tileAt(outer[0]).face([a,c,b].map(i=>[points[i][0],top,points[i][1]]),id%3?'#74655d':'#885d4b',small);
    }
    obstacles.push({kind:'box',minX,maxX,minZ,maxZ,top,footprint:points.map(([x,z])=>[x,z])});
  }
  for(const b of data.buildings) building(b.points,b.id,b.levels?b.levels*3:5.6,groveHeight);
  for(const district of [CALEDONIA,WATERFRONT]) {
    const coastal=district===WATERFRONT;
    for(const b of district.buildings) {
      const points=b.rings[0], [x,z]=points[0];
      if(x>155 || Math.abs(z-.574*x-549)>90) continue;
      const tags=b.tags as Record<string,string|undefined>, explicit=parseFloat(tags.height??""), levels=Number(tags['building:levels']);
      const height=explicit>0?explicit*(tags.height?.includes('ft')?.3048:1):levels>0?levels*3:coastal?6:5.5;
      building(points,Number(b.id.split('/')[1]),height,coastal?waterfrontHeight:caledoniaHeight,true);
    }
  }
  const material=createToonMaterial({vertexColors:true,name:'Pacific Grove streets',rim:false});
  for(const [key,tile] of tiles) root.add(tile.mesh(material,'Pacific Grove block '+key));
  return obstacles;
}
