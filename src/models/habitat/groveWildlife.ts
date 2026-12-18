import { CylinderGeometry, Group, Mesh, SphereGeometry, Vector3 } from 'three';
import { mat, mesh } from '../props/primitives';
import { defineGeometryLods } from '../shared/lod/geometry';
import { mulberry32 } from '../shared/random';
import { finishStaticAsset } from '../shared/staticAsset';

type Species='california-poppy'|'california-quail';
type Point=[number,number,number];

function specimen(id:Species,seed:number,level:0|1|2) {
  const root=new Group(), random=mulberry32(seed);
  const flower=id==='california-poppy';
  const segments=(flower?[5,4,3]:[8,6,4])[level], rings=(flower?[3,3,2]:[5,4,3])[level];
  function oval(name:string,position:Point,size:Point,color:string,rotation=0) {
    const part=mesh(root,name,new SphereGeometry(1,segments,rings),mat(color),...position);
    part.scale.set(...size);
    part.rotation.x=rotation;
    return part;
  }
  function stem(name:string,a:Point,b:Point,r:number,color:string,tip=r) {
    const direction=new Vector3(...b).sub(new Vector3(...a));
    const g=new CylinderGeometry(tip,r,direction.length(),level===0?5:3,1,true);
    const part=mesh(root,name,g,mat(color));
    part.position.set(...a).addScaledVector(direction,.5);
    part.quaternion.setFromUnitVectors(new Vector3(0,1,0),direction.normalize());
  }
  if(id==='california-poppy') {
    for(let i=0;i<3;i++) {
      const angle=i*2.094+random()*.45, x=.078*Math.cos(angle), z=.078*Math.sin(angle);
      const y=.225+random()*.095;
      stem('Curving blue-green stalk',[0,0,0],[x,y,z],.004,'#588060',.0025);
      const bloom=random()>.5?'#f39317':'#f5ad24';
      if(level===2) {
        stem('Golden cup',[x,y,z],[x,y+.05,z],.012,bloom,.042);
      } else {
        for(let j=0;j<4;j++) {
          const a=j*Math.PI/2+angle, dx=Math.sin(a), dz=Math.cos(a);
          const petal=oval('Silk petal',[x+dx*.018,y+.025,z+dz*.018],[.029,.032,.009],j%2?bloom:'#ed781b');
          petal.rotation.set(.57,a,0,'YXZ');
        }
        if(!level) oval('Pollen',[x,y+.025,z],[.013,.011,.013],'#ffd059');
      }
      for(const side of [-1,1]) {
        const a=angle+side*.33;
        const leaf=oval('Divided leaf',[x*.65,.055,z*.65],[.015,.012,.09],side===1?'#588565':'#719675');
        leaf.rotation.set(-.47,Math.PI/2-a,0,'YXZ');
      }
    }
  } else {
    const wing=random()>.5?'#89674f':'#795e50';
    oval('Slate breast',[0,.094,0],[.057,.065,.092],'#64798a',-.27);
    oval('Chestnut belly',[0,.074,.028],[.05,.045,.066],'#d4a267');
    oval('Crown',[0,.162,.064],[.04,.042,.043],'#795445');
    oval('Pale throat border',[0,.153,.084],[.037,.038,.029],'#f2e3c1');
    oval('Black bib',[0,.154,.091],[.033,.033,.028],'#302f35');
    stem('Bill',[0,.157,.109],[0,.151,.134],.011,'#4d4140',.001);
    stem('Topknot',[0,.194,.07],[0,.218,.083],.003,'#302b32',.005);
    oval('Curled plume',[0,.218,.094],[.007,.009,.017],'#302b32',.36);
    oval('Tail',[0,.111,-.082],[.032,.015,.049],wing,.26);
    for(const s of [-1,1]) {
      oval('Folded wing',[s*.043,.102,-.022],[.021,.043,.071],wing,.26);
      stem('Leg',[s*.021,.05,0],[s*.021,.004,0],.004,'#8a6240');
      if(level<2) {
        oval('Eye',[s*.025,.169,.1],[.005,.005,.005],'#161b21');
        stem('Foot',[s*.021,.004,-.006],[s*.021,.004,.025],.004,'#8a6240',.002);
      }
      if(!level) for(let i=0;i<3;i++)
        stem('Cream flank stripe',[s*.063,.108,-.035+i*.017],[s*.06,.086,-.026+i*.017],.002,'#f6ddb1');
    }
  }
  return finishStaticAsset(root,id,[1,1,1],{doubleSided:true});
}

export function createGroveWildlife(id:Species,seed=Math.floor(Math.random()*2**32)) {
  const root=specimen(id,seed,0);
  root.userData.seed=seed;
  function variant(level:1|2) {
    const part=specimen(id,seed,level).children[0] as Mesh;
    for(const material of Array.isArray(part.material)?part.material:[part.material]) material.dispose();
    return part.geometry;
  }
  defineGeometryLods((root.children[0] as Mesh).geometry,()=>({mid:variant(1),far:variant(2)}));
  return root;
}
