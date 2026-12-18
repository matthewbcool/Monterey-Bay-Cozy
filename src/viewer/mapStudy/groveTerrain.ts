import { ShapeUtils, Vector2 } from 'three';
import data from '../../data/pacific-grove-west.json';
import { caledoniaHeight } from './caledonia';
import { projectWaterfront, waterfrontHeight } from './waterfront';
import { partitionConvex, type SurfacePoint as Point } from './waterfrontSurfaces';

const { patches, step, elevations } = data;
const [west, north] = patches[0];
export const groveOutline = patches.flatMap(([x,z,right]) => [[x,z],[right,z]] as Point[])
  .concat([[-145,690],[-1450,690]]);
// Clockwise continuation of the original walkable boundary from Caledonia.
export const groveWalkEdge = [...groveOutline.slice(0,-2).reverse().slice(3),[-1450,690],[-145,690]] as Point[];
export const groveFootprint = (origin: readonly [number,number]) => groveOutline.map(p => projectWaterfront(p,origin));
export function inGrove(x:number,z:number) {
  return patches.some(([left,top,right,bottom]) => x>=left && x<=right && z>=top && z<=bottom);
}

// Blend the last two grid intervals into the existing graded district edges.
const heights = elevations.map((row,j) => row.map((h,i) => {
  const x=west+i*step, z=north+j*step;
  const cx=Math.max(-430,x), cz=Math.min(450,Math.max(90,z));
  const gap=Math.hypot(cx-x,cz-z);
  if (gap<30) return h+(caledoniaHeight(cx,cz)-h)*(1-gap/30);
  if (x > -175 && z>450) return h+(waterfrontHeight(-145,z)-h)*((x+175)/30);
  return h;
}));

/** Interpolate on the same two triangles used to draw each cell. */
export function groveHeight(x:number,z:number) {
  const u=Math.max(0,Math.min(heights[0].length-1.000001,(x-west)/step));
  const v=Math.max(0,Math.min(heights.length-1.000001,(z-north)/step));
  const i=Math.floor(u), j=Math.floor(v), a=u-i, b=v-j;
  const top=heights[j], bottom=heights[j+1];
  return a>=b ? top[i]*(1-a)+top[i+1]*(a-b)+bottom[i+1]*b
    : top[i]*(1-b)+bottom[i]*(b-a)+bottom[i+1]*a;
}

export function buildGroveTerrain(emit:(points:Point[],color:string)=>void) {
  // Only cut the triangles under each road. No second pavement layer to flicker on slopes.
  const bins=new Map<number,{ring:Point[],color:string}[]>();
  const key=(x:number,z:number)=>Math.floor((x-west)/step)+128*Math.floor((z-north)/step);
  function add(ring:Point[], color:string) {
    const xs=ring.map(p=>p[0]), zs=ring.map(p=>p[1]);
    for(let x=Math.min(...xs);x<=Math.max(...xs)+step;x+=step)
      for(let z=Math.min(...zs);z<=Math.max(...zs)+step;z+=step){
        const id=key(x,z), bin=bins.get(id)??[];
        bin.push({ring,color}); bins.set(id,bin);
      }
  }
  for(const {points:[[x,z],[xx,zz]],kind} of data.roads) {
    const len=Math.hypot(xx-x,zz-z), ux=(xx-x)/len, uz=(zz-z)/len;
    const trail=kind==='footway', radius=trail?1.3:kind==='secondary'?4.2:3.1;
    const edge=(along:number,side:number):Point=>[x+ux*along-uz*side,z+uz*along+ux*side];
    const strip=(r:number):Point[]=>[edge(-.5,r),edge(len+.5,r),edge(len+.5,-r),edge(-.5,-r)];
    add(strip(radius),trail?'#d7c39b':'#808889');
  }
  // The OSM park is concave. Triangulate before partitioning the unpaved remainder.
  const park=data.sanctuary.points as Point[];
  for(const [a,b,c] of ShapeUtils.triangulateShape(park.map(([x,z])=>new Vector2(x,z)),[]))
    add([park[a],park[b],park[c]],'#809760');
  for(const [left,top,right,bottom] of patches) for(let x=left;x<right;x+=step) for(let z=top;z<bottom;z+=step) {
    const xx=x+step, zz=z+step;
    let remaining:Point[][]=[[[x,z],[x,zz],[xx,zz]],[[x,z],[xx,zz],[xx,z]]];
    for(const {ring,color} of bins.get(key(x,z))??[]) {
      const next:Point[][]=[];
      for(const polygon of remaining) {
        const {inside,outside}=partitionConvex(polygon,ring);
        if(inside.length) emit(inside,color);
        next.push(...outside);
      }
      remaining=next;
    }
    for(const polygon of remaining) emit(polygon,'#abb383');
  }
}
