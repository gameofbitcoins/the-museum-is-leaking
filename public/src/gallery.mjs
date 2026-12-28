import {seatSkipper} from './skipper.mjs'
import {yacht} from './yacht.mjs'
import {BURST} from './passage.mjs'
import {cityMaterial} from './city.mjs'
import {atmosphere} from './weather.mjs'
import {relief,whitewater} from './breakers.mjs'
import {outlet} from './basin.mjs'
import * as T from '../vendor/three.module.js'
import {FW,FH,CX,CY,RISE,passages,smooth,clamp} from './physics.mjs'

// Metres, Y up. Four inward-facing walls around one hall. All skins are
// ImageGen artwork. The camera is never used to orient the architecture or props.
const PI=Math.PI, TAU=PI*2
const vec=(...v)=>new T.Vector3(...v)
function place(parent,obj,x=0,y=0,z=0,rx=0,ry=0,rz=0){
 obj.position.set(x,y,z);obj.rotation.set(rx,ry,rz);parent.add(obj);return obj
}
const group=(p,...a)=>place(p,new T.Group(),...a)
function mesh(p,g,m,...a){return place(p,new T.Mesh(g,m),...a)}
const box=(p,m,w,h,d,...a)=>mesh(p,new T.BoxGeometry(w,h,d),m,...a)
const panel=(p,m,w,h,...a)=>mesh(p,new T.PlaneGeometry(w,h),m,...a)
const cyl=(p,m,r,h,x,y,z,b=r,n=32)=>mesh(p,new T.CylinderGeometry(r,b,h,n),m,x,y,z)
const orb=(p,m,r,x,y,z)=>mesh(p,new T.SphereGeometry(r,18,12),m,x,y,z)

// Bake draw calls for static architectural modules, keeping the source UVs.
function batch(node){
 node.updateMatrixWorld(true)
 const inv=node.matrixWorld.clone().invert(),batches=new Map()
 node.traverse(o=>{
   if(!o.isMesh)return
   const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
   g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,o.matrixWorld))
   if(!batches.has(o.material))batches.set(o.material,[])
   batches.get(o.material).push(g)
 })
 node.clear()
 for(const [m,gs] of batches){
   const geo=new T.BufferGeometry()
   for(const key of Object.keys(gs[0].attributes)){
     const array=new Float32Array(gs.reduce((v,g)=>v+g.attributes[key].array.length,0))
     let n=0
     for(const g of gs){array.set(g.attributes[key].array,n);n+=g.attributes[key].array.length}
     geo.setAttribute(key,new T.BufferAttribute(array,gs[0].attributes[key].itemSize))
   }
   mesh(node,geo,m)
 }
 return node
}
const vertex=`
varying vec2 st;
varying vec3 world,N;
void main(){
 st=uv;
 mat4 model=modelMatrix;
 #ifdef USE_INSTANCING
 model=modelMatrix*instanceMatrix;
 #endif
 world=(model*vec4(position,1.)).xyz;
 N=normalize(mat3(model)*normal);
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
const fragment=`
uniform sampler2D art,foam;
uniform vec2 inset;
uniform float cropped,gain,shine,stone,clockTime,wrap;
uniform vec3 lamp;
varying vec2 st;varying vec3 world,N;
void main(){
 vec2 p=mix(st,inset+.014+.469*st,cropped);
 vec4 c=texture2D(art,p);
 if(c.a<.97 && stone==.35)c.rgb=mix(vec3(.68,.527,.39),c.rgb,smoothstep(.14,.97,c.a));
 else if(c.a<.35)discard;
 vec3 n=normalize(N);
 vec3 eye=normalize(cameraPosition-world);
 vec3 key=normalize(vec3(1.2,5.6,1.3)-world);
 vec3 other=normalize(vec3(-4.8,4.5,6.4)-world);
 float spec=pow(max(0.,dot(normalize(key+eye),n)),36.);
 spec+=.76*pow(max(0.,dot(normalize(other+eye),n)),74.);
 float rim=pow(1.-max(.0,abs(dot(n,eye))),3.);
 vec3 r=reflect(-eye,n);
 float bars=pow(.5+.5*sin(atan(r.z,r.x)*12.),9.)*(1.-abs(r.y));
 vec3 direct=vec3(1.14,.93,.75)*max(.0,dot(n,key));
 vec3 sideLight=vec3(.8,.74,.71)*max(.0,dot(n,other));
 vec3 light=.38+direct*.56+sideLight*.27+vec3(.18,.21,.25)*max(.0,n.y);
 light*=.83+.19*clamp(world.y*.79,0.,1.);
 vec3 col=c.rgb*gain*mix(vec3(1.),light,stone);
 col+=shine*(vec3(1.,.83,.54)*(spec+.3*rim)+bars*(.41*c.rgb+.09));
 float proximity=exp(-.18*length(world.xz-vec2(0.,1.5))-.62*max(0.,world.y-1.));
 float glints=texture2D(foam,vec2(world.x*.5+world.z*.36,.5*world.y-.24*clockTime)).r;
 col+=lamp*(.03+.146*glints*glints)*proximity;
 vec2 radial=world.xz-vec2(0.,8.6);
 float side=abs(radial.x)>abs(radial.y)?abs(radial.y):abs(radial.x);
 float z=9.-max(abs(radial.x),abs(radial.y));
 float lightPool=exp(-1.18*abs(z-.71)-1.82*abs(side-4.17)-.95*abs(world.y-2.82));
 col+=vec3(.99,.47,.134)*lightPool*.86;
 col*=vec3(1.,.93,.85);
 col+=vec3(1.,.55,.17)*.085/(.061+(side-4.17)*(side-4.17)+(world.y-2.91)*(world.y-2.91)+(z-.62)*(z-.62))*(side<3.1?.0:.47);
 if(stone>.22 && z<.036 && world.y<5.44 && side<3.5)col*=.36+.64*smoothstep(2.66,3.48,max(side,abs(world.y-3.08)*1.5));
 if(abs(stone-.35)<.001){
    col*=.53+.47*smoothstep(.34,1.44,z);
    float edge=pow(1.-abs(dot(n,eye)),2.);
    float key=max(0.,dot(n,normalize(vec3(.46,.72,-.54))));
    col+=vec3(.34,.216,.086)*key*(.22+edge)*smoothstep(.76,1.54,world.y);
 }
 if(z<.53&&side<3.4)col*=.64+.36*smoothstep(.04,.46,z);
 gl_FragColor=vec4(col,1.);
}`
function materials(maps,u){
 function skin(tex,gain,shine=0,crop=null,stone=1,side=T.FrontSide){
   const values={art:tex,gain,shine,stone,cropped:crop?1:0,inset:crop?new T.Vector2(...crop):new T.Vector2()}
   const uniforms=Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]))
   return new T.ShaderMaterial({uniforms:{...uniforms,clockTime:u.time,foam:u.foam,lamp:u.tint},vertexShader:vertex,fragmentShader:fragment,side})
 }
 return {frost:skin(maps.ice,.98,.83,null,.69),wall:skin(maps.wall,.96,0,null,.12),black:skin(maps.trim,.85,.41,[0,.5]),bronze:skin(maps.trim,.51,.38,[.5,.5]),
   metal:skin(maps.trim,.78,.67,[.5,.5]),ivory:skin(maps.trim,.84,.097,[0,0]),velvet:skin(maps.trim,.83,.07,[.5,0]),
   leaf:skin(maps.capital,.87,.39),bust:skin(maps.venus,1.05,.03,null,.35,T.DoubleSide),
   rear:skin(maps.tresses,.98,.03,null,.35,T.DoubleSide),
   relief:skin(maps.lionmask,1.14,.12,null,.34,T.DoubleSide),
   dark:skin(maps.trim,.43,.15,[0,.5]),lamp:skin(maps.trim,2.13,.45,[0,0],.0),
   dome:skin(maps.ceiling,.74,.08,null,.34),oak:skin(maps.wood,1.24,.12)}
}
// Reconstruct a solid from a transparent, side-on ImageGen study. The alpha
// contour defines the cross-sections. Pixels are only read as UV/shape data.
function elevation(texture,rows,cols,from,to,fullness,reverse=false){
 const image=texture.image,canvas=document.createElement('canvas')
 canvas.width=image.width;canvas.height=image.height
 const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0)
 const W=image.width,H=image.height,raw=ctx.getImageData(0,0,W,H).data
 const g=new T.PlaneGeometry(1,1,cols,rows),v=g.attributes.position,uv=g.attributes.uv
 let left=.44,right=.56
 for(let i=0;i<=rows;i++){
   const t=i/rows, y=from+(to-from)*t
   const base=Math.min(H-1,Math.round(y*H))*W*4+3
   let a=0,b=W-1
   while(a<W&&raw[base+a*4]<185)a++
   while(b>a&&raw[base+b*4]<185)b--
   if(b>a){left=(a+1)/W;right=(b-1)/W}
   const mid=(left+right)/2,half=(right-left)/2
   for(let j=0;j<=cols;j++){
     const h=TAU*j/cols, l=Math.cos(h),z=Math.sin(h),x=mid+l*half
     const index=i*(cols+1)+j
     v.setXYZ(index,(x-.5)*(W/H),to-y,fullness(t,half,x,z))
     uv.setXY(index,reverse&&z<0?.36+.12*l:x,1-y)
   }
 }
 g.computeVertexNormals()
 return g
}
function bust(p,m,maps){
 const rows=148,cols=28
 const radius=(t,w,x,z)=>z*Math.min(w*.87,.199+.01*Math.cos(t*18))
 // Crossfade the two views on the curved temples instead of a hard UV split.
 const marble=m.bust
 marble.uniforms.backStudy={value:maps.tresses}
 marble.vertexShader='attribute vec3 backUV; varying vec3 marbleUV;'+marble.vertexShader.replace('st=uv;','st=uv;marbleUV=backUV;')
 marble.fragmentShader='uniform sampler2D backStudy; varying vec3 marbleUV;'+marble.fragmentShader.replace('vec4 c=texture2D(art,p);',`
    vec4 face=texture2D(art,p);
    vec4 hair=texture2D(backStudy,marbleUV.xy);
    vec4 c=mix(hair,face,smoothstep(-.32,.33,marbleUV.z));
    if(c.a<.62)c=face.a>hair.a?face:hair;
 `)
 const front=elevation(maps.venus,rows,cols*2,.007,.993,radius)
 const rear=elevation(maps.tresses,rows,cols*2,.012,.983,radius)
 // Sample the rear study with a separate UV seam. Both halves share
 // identical neck and hair contours, including the profile at each join.
 for(const side of [0,1]){
   const g=new T.PlaneGeometry(1,1,cols,rows)
   const backUV=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
   g.setAttribute('backUV',backUV)
   for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
     const n=i*(cols+1)+j,k=i*(cols*2+1)+j+side*cols
     const t=i/rows
     const v=front.attributes.position
     let x=0,z=0,count=0
     const span=1+Math.round(6*Math.exp(-((t-.385)**2)*238))
     for(let r=-span;r<=span;r++){
       const p=clamp(i+r,0,rows)*(cols*2+1)+j+side*cols
       x+=v.getX(p);z+=v.getZ(p);count++
     }
     let depth=z/count
     if(i===0||i===rows)depth=0
     g.attributes.position.setXYZ(n,x/count,v.getY(k),depth)
     const frontUV=front.attributes.uv,rearUV=rear.attributes.uv
     const ri=i*(cols*2+1)+(side?j:cols-j)
     g.attributes.uv.setXY(n,.5+.978*(frontUV.getX(k)-.5),frontUV.getY(k))
     backUV.setXYZ(n,.5+.97*(rearUV.getX(ri)-.5),rearUV.getY(ri),Math.sin(Math.PI*(side+j/cols)))
   }
   g.computeVertexNormals()
   mesh(p,g,m.bust,0,1.58,0,0,.36).scale.setScalar(1.36)
 }
 for(const [y,w,h] of [[.09,.92,.18],[.21,.85,.10],[.855,.724,1.20],[1.47,.795,.08],[1.55,.92,.078]])box(p,m.ivory,w,h,w,0,y,0)
 for(const y of [.17,.28,1.398,1.51])box(p,m.bronze,.83,.025,.83,0,y,0)
 box(p,m.bronze,.32,.135,.035,0,1.24,.364)
}
function barrier(p,m,x,z,width){
 for(const side of [-1,1]){
   let a=x+width*.5*side
   cyl(p,m.metal,.127,.058,a,.029,z,.165)
   cyl(p,m.metal,.032,.84,a,.476,z,.052)
   for(const y of [.117,.82,.9])cyl(p,m.metal,.057,.041,a,y,z,.064)
   orb(p,m.metal,.087,a,.997,z)
 }
 const c=new T.CatmullRomCurve3([vec(-.5*width,.89,0),vec(-.31*width,.64,0),vec(0,.51,0),vec(.31*width,.64,0),vec(.5*width,.89,0)])
 mesh(p,new T.TubeGeometry(c,36,.04,10,false),m.velvet,x,0,z)
}
function column(p,m,x,z){
 const q=group(p,x,0,z)
 box(q,m.black,.94,.64,.94,0,.32,0)
 box(q,m.bronze,1,.073,1,0,.064,0)
 box(q,m.metal,.96,.032,.96,0,.58,0)
 cyl(q,m.black,.305,5.37,0,3.48,0,.368,40)
 for(const [y,r,h] of [[.68,.46,.112],[.793,.398,.097],[5.95,.35,.062],[6.095,.39,.083],[6.66,.48,.09]]){
  cyl(q,m.bronze,r,h,0,y,0,r*1.028)
  cyl(q,m.metal,r*1.046,.028,0,y+.5*h,0)
 }
 cyl(q,m.leaf,.515,.488,0,6.39,0,.35,48)
 box(q,m.black,1.04,.19,1.04,0,6.81,0)
 box(q,m.metal,1.09,.045,1.09,0,6.92,0)
}
// Model the actual recessed window opening, arch, mullions and bronze casing.
function windowBay(p,m,paris){
 const w=3.72,rad=w*.5,top=4.38
 const ext=panel(p,paris,w+.72,7.6,0,3.65,-.39)
 const arc=new T.EllipseCurve(0,top,rad,rad,0,PI,false,0)
 const sh=new T.Shape()
 sh.moveTo(-rad-.4,7.5);sh.lineTo(rad+.4,7.5);sh.lineTo(rad+.4,top)
 for(const v of arc.getPoints(72))sh.lineTo(v.x,v.y)
 sh.lineTo(-rad-.4,top);sh.closePath()
 const geom=new T.ShapeGeometry(sh)
 for(let i=0;i<geom.attributes.uv.count;i++){
   const uv=geom.attributes.uv;uv.setXY(i,(uv.getX(i)+2.4)/4.8,(uv.getY(i)-4.2)/3.8)
 }
 mesh(p,geom,m.dark,0,0,-.012)
 for(const side of [-1,1]){
   box(p,m.black,.43,top,.42,side*(rad+.19),top*.5,0)
   box(p,m.bronze,.079,top,.52,side*rad,top*.5,0)
 }
 for(const [r,width,mat] of [[rad+.14,.188,m.black],[rad-.01,.066,m.bronze],[rad+.285,.031,m.metal],[rad-.19,.033,m.dark]]){
   mesh(p,new T.TorusGeometry(r,width,12,76,PI),mat,0,top,.065)
 }

 box(p,m.black,w,.44,.49,0,.22,.02)
 box(p,m.bronze,w,.04,.53,0,.45,.02)
 return ext
}
function openLeaves(win,m){
  const r=1.86,h=4.38
  return [-1,1].map(side=>{
    const hinge=group(win,side*r,0,0)
    hinge.name='Window hinge'
    for(const x of [.68,1.34]){
      const height=h+Math.sqrt(r*r-x*x)
      box(hinge,m.dark,.029,height,.085,side*(x-r),height*.5,-.056)
    }
    for(const y of [.926,2.39,5.54,h]){
      const length=Math.sqrt(r*r-Math.max(0,y-h)**2)
      box(hinge,y===h?m.bronze:m.dark,length,y===h?.069:.039,.09,side*(length*.5-r),y,-.05)
    }
    return batch(hinge)
  })
}
function sconce(p,m,x){
 const root=group(p,x,2.57,.33)
 cyl(root,m.metal,.03,.94,0,0,.16)
 for(let j=-1;j<=1;j++){
  const off=.22*j,h=j===0?.46:.26
  const c=new T.CatmullRomCurve3([vec(0,-.21,.16),vec(.83*off,-.15,.32),vec(off,h-.1,.32)])
  mesh(root,new T.TubeGeometry(c,10,.024,8),m.metal)
  cyl(root,m.metal,.074,.104,off,h-.096,.32,.04)
  orb(root,m.lamp,.061,off,h+.034,.32).scale.y=2.1
 }
 orb(root,m.metal,.084,0,-.44,.16)
}
function monument(p,m,maps){
 const result=group(p)
 result.name='Carved guardian'
 box(result,m.black,1.07,1.04,1.07,0,.66,0)
 for(const [y,w,h,mat] of [[.07,1.32,.14,m.black],[.168,1.28,.056,m.metal],[.222,1.19,.06,m.bronze],[1.144,1.14,.05,m.metal],[1.22,1.25,.116,m.leaf],[1.31,1.3,.066,m.metal],[1.37,1.21,.076,m.black]]){
   box(result,mat,w,h,w,0,y,0)
 }
 const face=new T.PlaneGeometry(1.028,.998,72,72)
 const v=face.attributes.position
 for(let i=0;i<v.count;i++){
   const x=v.getX(i),y=v.getY(i)
   const d=Math.hypot(x*1.96,y*2)
   const snout=.152*Math.exp(-110*x*x-90*(y+.054)**2)
   v.setZ(i,.172*(1-smooth(.21,1.,d))+.073*(1-smooth(.79,1.,d))+snout)
 }
 face.computeVertexNormals()
 for(let n=0;n<4;n++){
   const q=group(result,0,0,0,0,n*PI/2)
   mesh(q,face,m.relief,0,.676,.54)
   box(q,m.metal,.05,.932,.048,.523,.68,.535)
 }
 const inlay=new T.PlaneGeometry(.99,.99)
 const uv=inlay.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setXY(i,.342+.316*uv.getX(i),.342+.316*uv.getY(i))
 mesh(result,inlay,m.dome,0,1.412,0,-PI/2)
 batch(result)
 return result
}
// The ocean and the rigid gold surround share a single indexed mesh.
// The beam is integrated in the room, through eight depth-tested slices.
// Two pools of light share one draw per wall. The warm light falls from
// the ceiling and the blue light enters through the high window. The
// existing cloud study modulates density, with extra mist close to a jet.
function shafts(wall,u,picture){
 const slices=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
 slices.instanceCount=16
 const mat=new T.ShaderMaterial({
   transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
   blending:T.AdditiveBlending,
   uniforms:{dust:u.highcloud,clock:u.time,jet:picture.mat.uniforms.jet,gate:picture.mat.uniforms.gate},
   vertexShader:`
     varying vec3 beam; varying vec3 pos; varying float energy;
     void main(){
       bool cool=gl_InstanceID>=8;
       float h=(float(gl_InstanceID%8)+.5)*.25-1.;
       float k=1.-uv.y,x=2.*uv.x-1.;
       vec3 top=cool?vec3(7.02,5.72,.24):vec3(2.56,7.93,2.51);
       vec3 base=cool?vec3(.32,.08,4.1):vec3(-2.27,.12,.69);
       vec3 axe=base-top;
       vec3 right=normalize(cross(axe,vec3(0.,0.,-1.)));
       vec3 front=normalize(cross(axe,right));
       float width=cool?mix(1.22,1.82,k):mix(.32,2.48,k);
       pos=mix(top,base,k)+right*(width*x)+front*(h*width*.61);
       vec3 eye=(modelViewMatrix*vec4(pos,1.)).xyz;
       float slope=abs(dot(normalize(eye),normalMatrix*front));
       energy=smoothstep(.05,.31,slope)*min(1.36,.83/(.16+slope))*(cool?-1.:1.);
       beam=vec3(x,k,h);
       gl_Position=projectionMatrix*vec4(eye,1.);
     }`,
   fragmentShader:`
     varying vec3 beam,pos;varying float energy;
     uniform float clock,gate;
     uniform sampler2D dust;
     uniform vec3 jet;
     void main(){
       float r=dot(beam.xz,beam.xz);
       if(r>=1.||abs(energy)<.001)discard;
       bool moon=energy<0.;
       float k=beam.y;
       vec2 uv=pos.xy*.16+pos.z*.061-vec2(.009,.015)*clock;
       float mottling=texture2D(dust,uv).r;
       float falloff=(1.-r)*(1.-r)*smoothstep(.0,.09,k)*(1.-smoothstep(.72,1.,k));
       float shaft=moon?smoothstep(.018,.149,abs(sin(beam.x*5.6+beam.z*1.7))):1.;
       vec3 delta=(pos-jet)*vec3(.48,.63,.59);
       float wet=1.-smoothstep(.14,1.15,dot(delta,delta));
       float power=falloff*(.51+1.45*mottling+1.3*wet)*(.24+.76*shaft)*abs(energy);
       vec3 color=moon?vec3(.31,.55,1.):vec3(1.,.69,.32);
       gl_FragColor=vec4(color,power*(moon?.022:.024)*(1.-gate));
     }`
 })
 const air=new T.Mesh(slices,mat)
 air.frustumCulled=false;air.renderOrder=11;wall.add(air)
}
function painting(parent,m,maps,u,level){
 const q=group(parent,CX,CY,.4)
 q.name=passages[level].name
 const mat=new T.ShaderMaterial({
  uniforms:{jet:{value:new T.Vector3()},guide:{value:0},trace:{value:new Float32Array(105)},written:{value:0},incision:{value:new T.Vector2()},skyTime:u.night,pic:{value:maps[passages[level].art]},storm:u.storm,foam:u.foam,rapids:u.rapids,outlet:{value:new T.Vector4(.5,.26,0,3.5)},clockTime:u.time,gate:{value:0},opening:u.opening,viewport:u.viewport,wave:{value:level},flush:{value:0}},
  vertexShader:`varying vec2 st;uniform sampler2D storm;
   uniform float wave,clockTime,gate;
   ${relief}
   void main(){
     st=uv;
     vec2 edge=abs(uv-.5);
     float gold=smoothstep(.403,.438,edge.x)+smoothstep(.354,.39,edge.y);
     vec3 p=position;
     p.z+=min(1.,gold)*(.05+.074*texture2D(storm,uv).r);
     rollWater(p,uv,wave,clockTime,gate);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,
  fragmentShader:`uniform sampler2D storm,pic,foam,rapids;
    ${atmosphere}
    ${whitewater}
    uniform vec2 viewport;uniform sampler2D opening;uniform float gate,flush;uniform float clockTime,skyTime,wave;varying vec2 st;
    uniform float trace[105],written,guide;
    uniform vec2 incision;
    // Along the existing displaced painted water. The sign flips because
    // the viewer stands outside the canvas, facing the returning captain.
    vec3 goldWake(vec3 c,vec2 p,float t){
      float horizon=wave<.5?.516:wave<1.5?.484:wave<2.5?.462:.522;
      float v=(horizon-p.y)/(horizon-.022);
      if(v<0.||v>1.||v>written)return c;
      // Measure distance perpendicular to the nearest recorded segment.
      // Fast turns run almost horizontally across the foreshortened water.
      float row=v*104.;
      int first=max(0,min(100,int(row)-2));
      float dx=.031+.052*float(first)/104.;
      float dy=(horizon-.022)*.591/104.;
      vec2 tip=vec2(.5-trace[first]*dx+incision.x*smoothstep(.748,1.,float(first)/104.)-p.x,
                    (float(first)-row)*dy);
      float distance2=1.;
      for(int n=1;n<=4;n++){
        int j=first+n;
        float a=float(j)/104.;
        vec2 end=vec2(.5-trace[j]*(.031+.052*a)+incision.x*smoothstep(.748,1.,a)-p.x,(float(j)-row)*dy);
        vec2 axis=end-tip;
        vec2 nearest=tip+axis*clamp(-dot(axis,tip)/dot(axis,axis),0.,1.);
        distance2=min(distance2,dot(nearest,nearest));
        tip=end;
      }
      float aa=clamp(.61*length(vec2(dFdx(p.x),dFdy(p.x))),.00032,.0032);
      float fleck=texture2D(foam,p*vec2(8.,13.)).r;
      float radius=max(.84*aa,(.0026+.0024*v)*(.69+.9*fleck)*smoothstep(.0,.064,v));
      float brush=sqrt(distance2);
      float stroke=1.-smoothstep(radius-aa,radius+aa,brush);
      float edge=1.-smoothstep(radius+.0004,radius+.0036+aa,brush);
      float foil=.47+.53*sin(22.*p.x+15.*p.y-t*1.54);
      vec3 leaf=mix(vec3(.91,.43,.054),vec3(1.,.946,.586),clamp(foil*.65+fleck*.9,0.,1.));
      float core=1.-smoothstep(radius*.11,radius*.53+aa,brush);
      float dry=1.-smoothstep(.8,.98,v);
      float gap=1.-.33*smoothstep(.52,.83,fleck)*dry;
      float head=smoothstep(written-.074,written,v);
      c=mix(c,vec3(.34,.113,.014),.84*edge*gap);
      return mix(c,leaf+vec3(.27,.215,.12)*core+head*.44,stroke*gap);
    }
    void main(){
      vec2 q=abs(st-.5);
      float canvas=(1.-smoothstep(.408,.416,q.x))*(1.-smoothstep(.358,.369,q.y));
      float t=clockTime;
      vec2 inlay=clamp((st-vec2(.084,.131))/vec2(.832,.738),0.,1.);
      vec4 gilt=texture2D(storm,st);
      if(gilt.a<.42)discard;
      vec3 inside=wave<.5?gilt.rgb:texture2D(pic,inlay).rgb;
      float gleam=pow(max(0.,sin(st.x*15.+st.y*2.+t*.5)),16.);
      gilt.rgb*=vec3(.82,.80,.78)+gleam*vec3(.28,.22,.18);
      gilt.rgb+=vec3(1.,.69,.24)*flush*(.16+.52*gleam+.33*gilt.r);
      if(canvas>0.)inside=paintedSea(inside,inlay,wave,t);
      float crest=wave<.5?.638:wave<1.5?.62:wave<2.5?.577:.702;
      inside=atmosphereAt(pic,inside,inlay,wave,skyTime,0.,crest,1.,0.);
      float rim=smoothstep(.79,.981,st.y);
      gilt.rgb*=.775+.225*smoothstep(.032,.24,st.y);
      gilt.rgb+=vec3(1.,.683,.32)*rim*gilt.r*(.22+.28*sin(5.2*st.x+.74));
      if(guide>.001){
        float pulse=.6+.4*cos(6.*t);
        float band=exp(-58.*pow(abs(st.x-.84),2.));
        gilt.rgb+=guide*vec3(1.,.78,.26)*band*(.36+pulse*.8)*(1.-smoothstep(.1,.32,st.y));
      }
      if(incision.y>0.&&canvas>.02){
        vec2 behind=(inlay-vec2(outlet.x+.013,.139))*vec2(5.3,6.);
        inside*=1.-vec3(.33,.223,.176)*exp(-dot(behind,behind))*incision.y;
      }
      if(written>0.&&canvas>.02)inside=goldWake(inside,inlay,t);
      if(gate>.0){
        vec2 screen=gl_FragCoord.xy/viewport;
        vec2 o=mix(inlay,screen,smoothstep(.24,.82,gate));
        float lip=(1.-smoothstep(.05,.28,min(.5-q.x,.5-q.y)));
        inside=mix(inside,texture2D(opening,o).rgb,smoothstep(.12,.8,gate));
        gilt.rgb+=vec3(1.,.71,.29)*gate*(.22+.48*gleam);
        inside+=vec3(1.,.67,.21)*lip*sin(gate*3.14159)*.74;
      }
      vec3 c=mix(gilt.rgb,inside,canvas);
      gl_FragColor=vec4(c,1.);
    }`
 })
 const canvas=mesh(q,new T.PlaneGeometry(FW,FH,164,116),mat)
 canvas.userData.level=level
 const moulding=group(q)
 box(moulding,m.bronze,FW-.143,FH-.157,.278,0,0,-.148)
 for(const s of [-1,1]){
   box(moulding,m.leaf,.156,FH-.123,.277,s*(FW/2-.149),0,-.084)
   box(moulding,m.leaf,FW-.146,.156,.277,0,s*(FH/2-.146),-.084)
   box(moulding,m.metal,.032,FH-.098,.299,s*(FW/2-.073),0,-.082)
   box(moulding,m.metal,FW-.084,.032,.299,0,s*(FH/2-.078),-.082)
 }
 batch(moulding)
 return {q,canvas,mat}
}
export function buildGallery(scene,maps,u){
 const m=materials(maps,u)
 const room=group(scene,0,0,8.6)
 room.name='Galerie des Marées'
 const pictures=[],walls=[]
 const glowMat=new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:`void main(){
     vec4 p=modelViewMatrix*vec4(position,1.);
     gl_PointSize=clamp(1.32*projectionMatrix[1][1]*425./(-p.z),1.,310.);
     gl_Position=projectionMatrix*p;
   }`,
   fragmentShader:`void main(){
      float r=length(gl_PointCoord-.5)*2.;
      float power=(1.-smoothstep(.0,.98,r))*(.12+.82*exp(-r*7.));
      gl_FragColor=vec4(1.,.52,.15,power);
   }`
 })
 const halos=new T.BufferGeometry().setFromPoints([vec(3.95,2.87,.74),vec(4.17,3.06,.74),vec(4.39,2.87,.74)])
 // Instancing keeps every advected ice fragment in one draw call.
 const floes=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),m.frost,34)
 floes.frustumCulled=false;floes.name='Floating glacier ice'
 const pose=new T.Object3D()
 scene.add(floes)
 const common=new T.Group()
 // North, west, south and east share structure. Each canvas occupies one wall.
 panel(common,m.wall,10.1,7.12,0,3.56,0)
 for(const s of [-1,1]){
   column(common,m,s*4.875,.307)
   box(common,m.black,.98,6.75,.192,s*4.68,3.375,.068)
   if(s>0)sconce(common,m,4.17)
   box(common,m.bronze,.054,6.22,.112,s*4.11,3.11,.017)
 }
 box(common,m.bronze,18.04,.078,.165,0,.067,.064)
 box(common,m.leaf,18.04,.283,.315,0,7.15,.153)
 box(common,m.bronze,18.04,.095,.45,0,7.325,.221)
 box(common,m.dark,18.04,1.05,.25,0,7.87,.125)
 box(common,m.metal,18.04,.042,.306,0,7.655,.167)
 box(common,m.leaf,18.04,.166,.44,0,8.14,.189)
 const display=new T.Group(),statues=[],ropes=[]
 const left=group(display,-4.39,0,1.94)
 left.scale.setScalar(.873)
 bust(left,m,maps)
 batch(display)
 const cordon=new T.Group()
 barrier(cordon,m,-4.39,2.78,1.64)
 batch(cordon)
 barrier(common,m,5.32,1.37,1.97)
 batch(common)
 const exterior=[],gates=[]
 const parisMaterial=cityMaterial(u,0,1)
 const windowModule=new T.Group()
 windowBay(windowModule,m,parisMaterial)
 batch(windowModule)
 for(let i=0;i<4;i++){
   const pivot=group(room,0,0,0,0,i*PI*.5)
   const wall=group(pivot,0,0,-9)
   const study=display.clone(),rope=cordon.clone()
   statues.push(study);ropes.push(rope)
   walls.push(wall);wall.add(common.clone(),study,rope)
   const glow=new T.Points(halos,glowMat);glow.renderOrder=14;wall.add(glow)
   for(const s of [-1,1]){
     const win=windowModule.clone()
     win.position.set(s*7.02,0,0)
     const sky=i===0&&s===1?parisMaterial:cityMaterial(u,i,s)
     win.traverse(o=>{
       if(o.material!==parisMaterial)return
       o.material=sky;o.userData.bay={wall:i,side:s};exterior.push(o)
     })
     const leaves=openLeaves(win,m)
     if(s>0)gates.push({sky,leaves,face:exterior.at(-1)})
     wall.add(win)
   }
   pictures.push(painting(wall,m,maps,u,i))
   shafts(wall,u,pictures[i])
 }
 const ceiling=group(room,0,8.235,0)
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)panel(ceiling,m.dome,6,6,i*6,0,j*6,PI/2)
 batch(ceiling)
 const lion=monument(scene,m,maps)
 const boat=yacht(scene,maps,m,u,batch)
 const steer=seatSkipper(boat,u)
 const traveller=boat.clone()
 traveller.name='Crossing the canvas'
 const sails=boat.getObjectByName('Canvas')
 const pick=new T.Raycaster()
 function select(camera,x,y){
   pick.setFromCamera(new T.Vector2(x,y),camera)
   const data=pick.intersectObjects([...pictures.map(p=>p.canvas),...exterior],false)[0]?.object.userData
   return data?.bay??data?.level
 }
 function update(s,follow,touring){
   // The pedestal slides back on its plinth before the hydraulic surge.
   for(let i=0;i<4;i++){
      const give=s.ride&&s.level===i?smooth(.16,1.37,s.ride.time):0
      statues[i].position.z=-1.373*give
      statues[i].position.x=.78*give
      ropes[i].position.z=-1.374*give
      ropes[i].position.x=.78*give
   }
   gates.forEach(({sky,leaves,face},wall)=>{
     const age=s.ride?.wall===wall?s.ride.time-BURST:-5
     sky.uniforms.fracture.value=smooth(-.62,.155,age)
     face.visible=age<.16
     const swing=1.69*smooth(0,.39,age)+.18*Math.sin(14*age)*smooth(.19,.32,age)*smooth(.94,.4,age)
     for(let j=0;j<2;j++)leaves[j].rotation.y=(1-j*2)*swing
   })
   const b=s.boat,l=s.map
   floes.count=s.ice.length
   s.ice.forEach((ice,i)=>{
     const r=ice.radius*smooth(0,.16,s.time-ice.born)*smooth(7,6.6,s.time-ice.born)
     pose.position.set(ice.x,ice.y+.047,ice.z)
     pose.scale.set((1.26+.34*Math.cos(ice.id))*r,.63*r,(.82+.23*Math.sin(ice.id))*r)
     pose.rotation.set(Math.sin(ice.spin*1.22)*.29,ice.spin,Math.sin(ice.spin+.5)*.38)
     pose.updateMatrix()
     floes.setMatrixAt(i,pose.matrix)
   })
   floes.instanceMatrix.needsUpdate=true
   pictures.forEach(({q,mat},i)=>{
     q.rotation.z=s.leaks[i].stream().rot
     outlet(s.leaks[i],mat.uniforms.outlet.value)
     const un=mat.uniforms,l=s.leaks[i],track=s.traces[i]
     un.jet.value.set(l.impact.x,.18,l.impact.z+.4)
     un.guide.value=!touring&&i===s.next?s.hint:0
     if(track)un.trace.value=track.path
     un.written.value=track?s.album===i?smooth(.06,1.78,s.time-s.revealStart):smooth(0,1.1,s.time-track.finished):0
     un.incision.value.set(track?track.outlet/(FW*.832):0,i===s.level&&b.stage==='lip'?1:0)
     mat.uniforms.flush.value=s.leaks[i].head
     mat.uniforms.gate.value=!touring&&s.state==='rise'&&i===s.next?smooth(.08,.79,s.rising/RISE):0
   })
   const rock=s.basin.rock
   lion.scale.setScalar(rock.r/.73);lion.position.set(rock.x,0,rock.z)
   lion.rotation.y=-.38
   boat.position.set(b.x,b.y+.006,b.z)
   boat.rotation.set(.72*(b.pitch||0),-b.yaw,b.roll,'YXZ')
   sails.rotation.y=-.32-.49*follow+.028*Math.sin(2.2*s.time)
   const k=b.size*(1.27-.27*follow)
   boat.scale.set(k,k,k)
   boat.visible=b.stage!=='ocean'&&k>.01
 }
 return {boat,traveller,steer,lion,room,update,select,walls,pictures,ceiling,floes}
}
