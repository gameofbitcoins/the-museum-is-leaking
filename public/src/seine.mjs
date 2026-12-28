import {wakeVertex,wakeFragment,bowSpray} from './wake.mjs'
import * as T from '../vendor/three.module.js'
import {clamp,mix,smooth,world} from './basin.mjs'
import {GATE,SEA,BURST,END,bridges,moorings,trainX,points,height} from './passage.mjs'
import {newRose,moveRose} from './rose.mjs'

const PI=Math.PI
const V=(...p)=>new T.Vector3(...p)
function at(parent,item,x,y,z,ry=0){
 item.position.set(x,y,z)
 item.rotation.y=ry;parent.add(item)
 return item
}
const group=(p,...v)=>at(p,new T.Group(),...v)
const mesh=(p,g,m,...v)=>at(p,new T.Mesh(g,m),...v)
const plate=(p,m,w,h,...v)=>mesh(p,new T.PlaneGeometry(w,h),m,...v)
const box=(p,m,w,h,d,...v)=>mesh(p,new T.BoxGeometry(w,h,d),m,...v)
const riverVert=wakeVertex+`
uniform vec3 ship,eye;
uniform float t;
varying vec3 pos,wp;
void main(){
  vec3 p=position;
  // Spend the existing grid on the part of the river the camera sees.
  // Sample each narrow bow wave several times across its width, then
  // open the spacing towards the banks. Keep the banks fixed in place.
  float rings=max(abs(p.z)-92.,0.);
  float aft=max(0.,eye.z-ship.z-5.);
  float stepZ=p.z<0.?.15+.00116*rings:.118+(.003+aft/3600.)*rings;
  float dz=clamp(p.z,-92.,92.)*.068+sign(p.z)*rings*stepZ;
  float across=p.x/12.39;
  float centre=clamp(ship.x,-7.2,7.2);
  float nearX=centre+across*(6.12+(6.27-sign(across)*centre)*across*across);
  p.x=mix(nearX,p.x,smoothstep(3.5,14.5,abs(dz)));
  p.z=max(-199.,ship.z+dz);
  float d=-p.z;
  float wing=1.-smoothstep(1.24+max(0.,d)*.32,1.92+max(0.,d)*.62,abs(p.x));
  p.y=mix(-1.15,mix(.211,.775,smoothstep(-5.8,-.8,d))+(-1.15-.775)*smoothstep(.18,5.88,d),max(wing,1.-smoothstep(-1.8,.04,d)));
  p.y+=.065*sin(1.62*d+t*3.16+.682*p.x)+.038*sin(2.8*p.x-2.06*d+3.61*t)+.027*cos(4.61*d+1.36*p.x+t*4.31);
  p.y+=ridge(p.xz-ship.xz,t);
  pos=p;wp=(modelMatrix*vec4(p,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
const riverFrag=wakeFragment+`
uniform sampler2D mirror,foam,rapids;
uniform mat4 mirrorVP;
uniform vec3 ship,eye;
uniform vec2 entrance;
uniform vec3 gems[8];
uniform float t,impact,stage;
varying vec3 pos,wp;
float sqr(float a){return a*a;}
float stripe(float a,float freq){return exp(-sqr(a*freq));}
void main(){
  vec2 p=pos.xz;
  float d=-p.y;
  float bank=abs(p.x);
  float flume=1.-smoothstep(-.02,4.5,d);
  // The surge starts under the returning hull, wherever the current
  // deposited it. Let the sides break up across the wet parquet.
  float route=entrance.x*(1.-smoothstep(entrance.y,-1.,d));
  float mouth=abs(p.x-route);
  float edge=1.6+10.8*smoothstep(-.04,5.9,d)+1.96*(1.-smoothstep(-6.6,-1.,d));
  if((mouth>edge+1.1&&d<.01)||d<entrance.y-3.7)discard;
  flume*=1.-smoothstep(.79+max(0.,d)*.27,1.94+max(0.,d)*.61,mix(mouth,bank,smoothstep(-3.,0.,d)));
  vec3 view=normalize(eye-pos);
  float farMix=smoothstep(.0,42.,d+eye.z);
  vec3 rip=texture2D(foam,p*vec2(.15,.32)+vec2(.02,.084)*t).rgb;
  vec3 noise=texture2D(foam,p*vec2(.41,.89)-vec2(.031,.156)*t).rgb;
  vec3 tiny=texture2D(rapids,p*vec2(.24,.45)+vec2(-.061,.195)*t).rgb;
  // Differentiate the three displacements in riverVert. The reflected
  // bridge should tilt with the water and lose detail on the receding face.
  float a1=.065*cos(1.62*d+t*3.16+.682*p.x);
  float a2=.038*cos(2.8*p.x-2.06*d+3.61*t);
  float a3=-.027*sin(4.61*d+1.36*p.x+t*4.31);
  vec2 slope=vec2(.682*a1+2.8*a2+1.36*a3,1.62*a1-2.06*a2+4.61*a3);
  slope+=.134*(rip.rg-vec2(.33,.49))+.143*(noise.rb-vec2(.33,.51));
  vec3 N=normalize(vec3(-slope.x,1.,slope.y));
  vec4 ref=mirrorVP*vec4(wp,1.);
  vec2 screen=ref.xy/max(.001,ref.w)*.5+.5;
  vec2 distortion=slope*vec2(.076,.203)*(1.-.46*farMix);
  vec2 q=clamp(screen+distortion,.003,.997);
  vec3 refl=texture2D(mirror,q).rgb;
  refl=.48*refl+.31*texture2D(mirror,clamp(q+distortion*.32,.003,.997)).rgb
     +.21*texture2D(mirror,clamp(q-distortion*.28,.003,.997)).rgb;
  float f=pow(1.-max(.0,dot(view,N)),2.);
  float facing=clamp(.44+1.52*slope.y+.27*noise.r,.0,1.);
  vec3 deep=vec3(.01,.045,.109)+vec3(.068,.149,.26)*facing;
  vec3 colour=mix(deep,refl,.116+.393*f);
  colour*=mix(vec3(.84,.958,1.06),vec3(.63,.72,.86),smoothstep(.25,.94,f));
  // Broken ribbons follow the projected rows of lamps on the real banks.
  vec2 ray=normalize(p-eye.xz);
  float side=sign(ray.x);
  float ground=(11.55*side-eye.x)/max(abs(ray.x),.008)*side;
  float posZ=eye.z+ground*ray.y;
  float wav=(noise.x-.32)*.59+.43*(rip.y-.47);
  // Gold dashes span a wavelet across the current. Use the lamp height
  // to centre the strongest return, then let each crest pick it up.
  float facet=texture2D(foam,p*vec2(.32,1.76)+vec2(.08*t,-.51*t)+.14*rip.rg).r;
  float phase=3.14159*(posZ+6.)/7.4+wav*1.46+slope.x*(.91+.067*ground);
  float alignment=sin(phase);
  float lamps=.74*stripe(alignment,3.18)+.26*stripe(alignment,1.79);
  float focus=length(p-eye.xz)/max(1.,abs(ground));
  float image=(eye.y+1.15)/max(.2,eye.y+6.97);
  float band=stripe(focus-image,4.7);
  lamps*=(.105+.94*band)*(1.-smoothstep(49.,82.,abs(ground)));
  float glint=smoothstep(.311,.74,.61*facet+.25*noise.r+.35*rip.g+.66*slope.y);
  float lightCone=smoothstep(.63,3.01,bank+.118*abs(d+eye.z));
  float shine=lamps*(.064+glint*1.33)*(1.-.64*farMix)*smoothstep(.12,.283,abs(ray.x))*lightCone;
  float beacon=stripe(ray.x+eye.x/max(8.,149.+eye.z)+.045*wav+.044*slope.x,24.);
  float broke=beacon*(.11+1.04*glint)*smoothstep(.2,.77,tiny.r+.33*noise.r);
  float amber=max(0.,refl.r-refl.b);
  float gold=shine+.83*broke+amber*(.19+.81*glint)+.35*lamps*glint*smoothstep(4.,9.,bank);
  colour+=vec3(1.,.51,.095)*gold+vec3(.13,.18,.131)*max(.0,gold-.82);
  colour+=vec3(.118,.268,.427)*smoothstep(.61,.94,noise.r+tiny.g*.35)*facing;
  vec2 a=p-ship.xz;
  float k=length(vec2(a.x-path,a.y*.56));
  float foamLine=flume*(.27+.51*stripe(bank-edge+.18,4.)+.19*smoothstep(-5.,-.52,d));
  float darkness=min(abs(d-38.),abs(d-86.));
  float vault=1.-smoothstep(1.14,3.69,darkness);
  float pier=stripe(abs(p.x)-5.53,.82)*(1.-smoothstep(1.14,3.52,darkness));
  colour*=(1.-.38*vault)*(1.-.63*pier);
  float froth=foamLine+.35*impact*stripe(k-.42,1.8)+.34*stripe(d-5.+wav*.54,1.46)*(1.-smoothstep(.7,3.78,bank));
  vec3 surf=texture2D(rapids,vec2(p.x*.57,(p.y+t*3.7)*.21)).rgb;
  colour=mix(colour,vec3(.031,.286,.426)+surf*.25,flume*.76);
  colour=mix(colour,vec3(.91,.966,1.),smoothstep(.51,1.15,.47*rip.r+.26*surf.b+.41*noise.r+.54*froth)*clamp(froth*1.6,0.,1.));
  colour=wakeColour(colour,a,t,.52*rip.r+.48*noise.r,vec3(.865,.94,1.),impact);
  for(int i=0;i<8;i++){
     vec3 mark=gems[i];
     vec2 a=p-mark.xy;
     float X=length(a);
     if(mark.z>.001&&X<4.){
       vec2 axis=normalize(eye.xz-mark.xy);
       float lead=dot(a,axis);
       float side=dot(a,vec2(-axis.y,axis.x));
       float echo=stripe(side+wav*.34,4.3)*stripe(lead-.76,.93);
       float ring=stripe(X-.55-.053*sin(t*4.)-.041*wav,23.);
       float outer=stripe(X-.74-.077*sin(t*4.-1.1)-.061*wav,31.);
       colour*=1.-mark.z*.51*stripe(X,1.35);
       colour+=mark.z*vec3(1.,.651,.19)*(.91*ring+.41*outer+echo*(.39+1.98*glint));
     }
  }
  float start=smoothstep(entrance.y-3.4,entrance.y+.23,d+wav*.95);
  float edgeWidth=mix(2.05,.46,smoothstep(-7.,-1.4,d));
  float beach=1.-smoothstep(edge-edgeWidth,edge+.36,mouth-.61*wav-.16*sin(5.*d+t*3.));
  float cut=start*mix(beach,1.,smoothstep(-.2,.21,d));
  colour+=vec3(.47,.64,.72)*smoothstep(.44,.87,noise.r)*beach*(1.-beach)*flume;
  if(cut<.003)discard;
  gl_FragColor=vec4(colour,cut*mix(smoothstep(.0,.66,stage),1.,smoothstep(-1.,0.,d)));
}`
// Draw all fixed geometry for one material in a single pass. The surfaces
// retain the colour and opacity of the individual ImageGen elevations.
function bake(node){
 node.updateMatrixWorld(true)
 const inverse=node.matrixWorld.clone().invert()
 const batches=new Map()
 node.traverse(o=>{
   if(!o.isMesh)return
   const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
   g.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld))
   if(!batches.has(o.material))batches.set(o.material,[])
   batches.get(o.material).push(g)
 })
 node.clear()
 for(const [m,parts] of batches){
   const out=new T.BufferGeometry()
   for(const name of ['position','uv','normal']){
     const data=new Float32Array(parts.reduce((n,p)=>n+p.attributes[name].array.length,0))
     let i=0
     for(const g of parts){data.set(g.attributes[name].array,i);i+=g.attributes[name].array.length}
     out.setAttribute(name,new T.BufferAttribute(data,parts[0].attributes[name].itemSize))
   }
   mesh(node,out,m,0,0,0)
 }
}
function crop(obj,x,y,w,h){
 const u=obj.geometry.attributes.uv
 for(let i=0;i<u.count;i++)u.setXY(i,x+u.getX(i)*w,y+u.getY(i)*h)
 return obj
}
const illuminated=`
 varying vec2 st;
 varying vec3 P,N;
 varying vec3 masonry;
 void main(){
   st=uv;masonry=position;
   P=(modelMatrix*vec4(position,1.)).xyz;
   N=mat3(modelMatrix)*normal;
   gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`
function material(tex,gain,t,type=0){
 return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{art:{value:tex},gain:{value:gain},t,type:{value:type}},
 vertexShader:illuminated,fragmentShader:`
 varying vec2 st;
 varying vec3 P,N;
 varying vec3 masonry;
 uniform sampler2D art;
 uniform float gain,t,type;
 void main(){
   vec4 c=texture2D(art,st);
   if(c.a<.39)discard;
   vec3 col=c.rgb*gain;
   float lit=smoothstep(.5,.93,c.r)*smoothstep(.19,.38,c.r-c.b);
   if(type==1.){
      float glow=sin(37.*st.x+sin(9.*st.y)+t*.36);
      col*=vec3(.72,.746,.863)+lit*(.79+.33*glow);
      col+=vec3(.09,.043,.034)*pow(abs(st.y-.55)*1.45,2.);
   }
   if(type==2.){
      float spark=pow(.5+.5*sin(318.*st.y+3.2*t+43.*sin(st.x*50.+st.y*23.)),14.);
      col+=vec3(.8,.75,.47)*spark*smoothstep(.45,.87,c.r);
   }
   // Static quay batches retain their coordinates in river space.
   if(type==0.){
     vec3 lamp=vec3(abs(masonry.x)-11.55,masonry.y-1.8,mod(masonry.z+9.7,7.4)-3.7);
     lamp*=vec3(.5,.58,.57);
     float pool=exp(-dot(lamp,lamp));
     col+=pool*vec3(.43,.22,.065)*(.32+col.r);
     float wet=1.-smoothstep(-1.15,-.44,P.y);
     col*=1.-.54*wet;
   }
   float depth=distance(cameraPosition,P);
   float mist=smoothstep(12.,106.,depth)+.17*smoothstep(21.,64.,depth);
   col=mix(col,vec3(.164,.226,.388),(type==2.?.047:.49)*mist);
   gl_FragColor=vec4(col,1.);
 }`})
}
function banks(parent,m){
 // The quay, each row of houses, side returns and projecting balconies
 // occupy different depths. Stone steps project from the river wall.
 for(const sign of [-1,1]){
   const side=group(parent,sign*12,0,-85,-sign*PI/2)
   for(let i=-7;i<=7;i++){
     const x=i*13.8
     box(side,m.stone,13.82,2.75,1.26,x,.39,-.55)
     box(side,m.coping,13.82,.165,.33,x,1.735,.09)
     box(side,m.roof,13.82,.21,5.6,x,1.668,-2.91)
     if(i%3===0){
       for(let k=0;k<9;k++)box(side,m.stone,2.07,.29,.36,x+.55,1.54-.207*k,.28+.33*k)
     }
   }
   for(let i=-5;i<=5;i++){
     const w=23.8,x=i*w
     const high=9.24+1.71*Math.sin(7.64*i+sign)
     const z=-7.67+1.32*Math.sin(i*3.61-sign)
     box(side,m.facade,w+.04,high,6,x,1.83+high*.5,z)
     box(side,m.coping,w+.2,.22,6.27,x,1.94+high,z)
     const roof=box(side,m.roof,w,2.02,6.08,x,2.97+high,z)
     const pos=roof.geometry.attributes.position
     for(let j=0;j<pos.count;j++)if(pos.getY(j)>0)pos.setZ(j,pos.getZ(j)*.63)
     for(let h=0;h<2;h++){
       const y=1.78+high*(h?.65:.31)
       box(side,m.roof,w,.15,.34,x,y,z+3.21)
       crop(plate(side,m.rail,w,.41,x,y+.22,z+3.395),.025,.847,.95,.127)
     }
     for(let j=-4;j<=4;j++){
       const xx=x+j*w/9
       const cap=box(side,m.dormer,1.17,1.42,1.36,xx,2.58+high,z+2.44)
       crop(cap,.087,.72,.056,.196)
       box(side,m.roof,1.37,.166,1.41,xx,3.28+high,z+2.5)
       if(j%4===0)box(side,m.stone,.62,1.53,.84,xx,4.12+high,z+.7)
     }
   }
   for(let i=-12;i<13;i++){
     const x=sign*(79-7.4*(i+11))
     const high=3.52
     for(const angle of [-.33,1.24])plate(side,m.lamp,1.066,high,x,1.75+high/2,.44,angle)
     if(i%2===0||i===-9||i===-7){
       const size=6.84+2.24*Math.sin(i*7.3+sign*1.51)
       for(let a=0;a<3;a++)plate(side,m.tree,size*1.12,size,x-.74+2.02*Math.sin(i*17.1+sign),1.73+size*.5,-1.66,a*PI/3+.16*i)
     }
   }
 }
}
function bridge(parent,m,d){
 const viaduct=group(parent,0,0,-d)
 // Partition the two elevations exactly at the centre of each pier.
 // Adjacent spans used to draw competing faces on the same depth plane.
 const inner=5.53,outer=15.2,axis=.5-inner/13.1
 const centre=(inner+outer)/2,span=(outer-inner)/(1-2*axis)
 for(const [x,w,left,right] of [[0,13.1,-inner,inner],[centre,span,inner,centre+span/2],[-centre,span,-centre-span/2,-inner]]){
   for(const z of [1.39,-1.39]){
     const face=plate(viaduct,m.arch,right-left,5.47,(left+right)/2,2.27,z)
     crop(face,.5+(left-x)/w,0,(right-left)/w,1)
   }
   // A vaulted soffit closes the space between the two gilded elevations.
   const vault=new T.PlaneGeometry(1,1,48,1),p=vault.attributes.position
   for(let j=0;j<p.count;j++){
     const x=p.getX(j)*2,y=p.getY(j)
     p.setXYZ(j,x*.379*w,1.46+1.82*Math.sqrt(Math.max(0.,1-x*x)),2.68*y)
   }
   vault.computeVertexNormals()
   mesh(viaduct,vault,m.soffit,x,0,0)
   for(let i=0;i<4;i++)box(viaduct,m.roof,right-left,.16,.12,(left+right)/2,3.78,-1.06+.71*i)
 }
 for(const x of [-5.53,5.53,-15.2,15.2]){
   box(viaduct,m.stone,1.37,3.3,2.47,x,1.17,0)
   box(viaduct,m.soffit,1.68,.44,2.56,x,.91,0)
   box(viaduct,m.roof,1.54,.19,2.56,x,2.21,0)
 }
 box(viaduct,m.roof,35,.43,2.64,0,3.84,0)
 for(const z of [-.55,.55])box(viaduct,m.coping,35,.17,.13,0,4.07,z)
}
function train(parent,m,d){
 const root=group(parent,0,4.05,-d)
 for(let j=-2;j<=2;j++){
   const x=j*5.62
   for(const z of [-.831,.831])plate(root,m.metro,5.62,1.91,x,.89,z)
   crop(box(root,m.metro,5.39,1.28,1.64,x,.949,0),.032,.174,.115,.663)
   box(root,m.roof,5.36,.149,1.59,x,1.645,0)
 }
 bake(root)
 return root
}
function landmark(parent,m){
 // Four tapered faces trace the lattice elevation. The opening and lower
 // arches contain no filler, so the camera can pass between the legs.
 const tower=group(parent,0,0,-149)
 const landmarks=[[0,1],[.056,.94],[.143,.8],[.222,.628],[.28,.61],[.291,.507],[.425,.324],[.46,.327],[.49,.252],[.6,.197],[.73,.148],[.86,.111],[.92,.12],[.949,.035],[1,.016]]
 const w=23,h=51
 for(let side=0;side<4;side++){
   const surface=new T.PlaneGeometry(w,h,3,148),p=surface.attributes.position
   for(let j=0;j<p.count;j++){
     const v=p.getY(j)/h+.5
     const i=landmarks.findIndex(a=>a[0]>=v)
     const l=landmarks[Math.max(0,i-1)],r=landmarks[i<0?landmarks.length-1:i]
     const f=(v-l[0])/Math.max(.001,r[0]-l[0])
     p.setZ(j,.485*w*mix(l[1],r[1],f))
   }
   surface.computeVertexNormals()
   mesh(tower,surface,m.lattice,0,h*.5-.18,0,side*PI*.5)
 }
 for(const y of [.258,.45]){
   const width=(y<.29?.611:.325)*w
   box(tower,m.coping,width,.65,width,0,y*h,0)
 }
 for(const i of [-1,1])for(const j of [-1,1]){
   box(tower,m.stone,5.83,2.04,5.83,9.33*i,.22,j*9.31)
   box(tower,m.coping,6.08,.32,6.08,9.33*i,1.26,j*9.31)
 }
}
function halos(parent,positions,scale,colour){
 const geometry=new T.BufferGeometry().setFromPoints(positions)
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 uniforms:{amount:{value:scale},tint:{value:V(...colour)}},
 vertexShader:`uniform float amount;
 void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  gl_PointSize=clamp(amount/max(1.,-p.z),2.,225.);
  gl_Position=projectionMatrix*p;
 }`,
 fragmentShader:`uniform vec3 tint;
 void main(){
   vec2 p=gl_PointCoord-.5;
   float f=length(p);
   float lens=exp(-130.*f*f)+.33*exp(-24.*f*f)+.177*exp(-abs(p.y)*110.-abs(p.x)*9.);
   gl_FragColor=vec4(tint,lens);
 }`})
 const obj=new T.Points(geometry,material)
 parent.add(obj)
 obj.renderOrder=6
 return obj
}
function shards(parent,maps){
 const shard=new T.OctahedronGeometry(1)
 const mat=new T.ShaderMaterial({uniforms:{glass:{value:maps.ice}},side:T.DoubleSide,
 vertexShader:`varying vec2 st;varying vec3 n;
 void main(){st=uv;n=mat3(modelMatrix*instanceMatrix)*normal;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
 fragmentShader:`uniform sampler2D glass;varying vec2 st;varying vec3 n;
 void main(){
   vec3 c=texture2D(glass,st).rgb;
   float a=abs(dot(normalize(n),normalize(vec3(.6,.9,.19))));
   gl_FragColor=vec4(mix(c*vec3(.64,.81,1.),vec3(1.,.754,.36),smoothstep(.49,.83,a))+pow(a,7.),1.);
 }`})
 const shards=new T.InstancedMesh(shard,mat,232)
 shards.frustumCulled=false;parent.add(shards)
 const pose=new T.Object3D()
 return age=>{
   shards.visible=age>=0&&age<2.1
   if(!shards.visible)return
   let count=0
   for(let i=0;i<232;i++){
     const x=Math.sin(i*27.14)*1.66,y=.62+(i*17%97)/19
     const a=age-(i%11)*.012-.064*Math.abs(x)
     if(a<0)continue
     const z=-.19-a*(2.2+(i*31%81)*.112)
     const h=y+(1.36+2.68*Math.cos(i*3.842))*a-4.905*a*a
     if(h<height(x,-z,0))continue
     pose.position.set(x*(1+2*a)+Math.sin(i*4.3)*a,h,z)
     pose.rotation.set(i*3.9+13.37*a,i+.12+15*a,i*1.7-8*a)
     const size=(.038+.207*(i%9)/9)*(1-.51*smooth(.55,1.23,a))
     pose.scale.set(size*.48,size,.009);pose.updateMatrix()
     shards.setMatrixAt(count++,pose.matrix)
   }
   shards.count=count;shards.instanceMatrix.needsUpdate=true
 }
}
export function buildSeine(scene,maps,u){
 const root=group(scene,0,0,0),town=group(root,0,SEA,0),fixed=group(town,0,0,0)
 root.name='V · The Seine'
 root.visible=false
 const m={}
 for(const [name,key,gain,type] of [
   ['stone','quayStone',.76],['coping','trim',.54],['roof','wood',.45],['rail','pont',.69],['soffit','quayStone',.56],
   ['facade','rue',.93,1],['dormer','rue',.7,1],['lamp','lampadaire',1.36],
   ['tree','tilleul',.89],['arch','pont',1.04],['metro','metro',1.12],
   ['lattice','eiffel',1.03,2],['ferry','bateau',1.19]
 ])m[name]=material(maps[key],gain,u.time,type)
 banks(fixed,m);landmark(fixed,m)
 // Model the far bend beyond the playable arch as well. Keep the end of
 // the water behind the stone embankment, including from the crane view.
 bridge(fixed,m,181)
 for(let i=-4;i<=4;i++){
    const d=-192+Math.abs(i)*.92
    const h=5.6+2.45*Math.sin(i*10)
    box(fixed,m.stone,16,2.05,4,i*15,0,d)
    box(fixed,m.facade,15.05,h,6,i*15,1+h*.5,d-3)
    box(fixed,m.roof,15.23,.81,6.34,i*15,1.25+h,d-3)
    for(let j=-1;j<=1;j++)plate(fixed,m.tree,5.96,4.47,i*15+j*5,3.21,d+1.21)
 }
 for(const dir of [-1,1]){
    for(let i=0;i<3;i++)plate(fixed,m.tree,10.8,10.56,dir*12.15,7.05,-19.5+dir*2.8,i*PI/3)
 }
 bridges.forEach(d=>bridge(fixed,m,d))
 const carriages=bridges.map(d=>train(town,m,d))
 const lights=[]
 for(const side of [-1,1])for(let i=-2;i<=23;i++)lights.push(V(11.55*side,4.67,-6-7.4*i))
 halos(town,lights,2150,[1,.48,.096])
 for(const d of bridges){
   const arches=[]
   for(let i=-2;i<=2;i++)arches.push(V(i*1.42,3.2-.044*i*i,-d+1.49))
   halos(town,arches,950,[1,.5,.114])
 }
 halos(town,[V(0,48.75,-149)],16800,[1,.91,.57])
 const ferries=moorings.map(([x,d],i)=>{
    const boat=group(town,x,0,-d,(i%2?.11:-.11))
    for(const a of [-1,1])plate(boat,m.ferry,6,1.98,.518*a,.431,0,a*PI/2)
    crop(box(boat,m.ferry,1,.63,5.18,0,.29,0),.27,.34,.166,.26)
    box(boat,m.roof,1.08,.081,4.86,0,.644,0)
    bake(boat);return boat
 })
 bake(fixed)
 const fracture=shards(root,maps)
 const sky=mesh(root,new T.SphereGeometry(269,56,32),new T.ShaderMaterial({
   side:T.BackSide,depthWrite:false,vertexShader:`varying vec3 dir;void main(){
     dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,uniforms:{sky:u.seineSky,haze:u.highcloud,t:u.time,beacon:{value:V()}},
   fragmentShader:`varying vec3 dir;uniform sampler2D sky,haze;uniform float t;uniform vec3 beacon;
   void main(){
     vec3 rd=normalize(dir);
     vec2 q=vec2(.5+.51*atan(rd.x,-rd.z),.061+1.42*asin(rd.y));
     vec3 c=texture2D(sky,q).rgb;
     float mist=texture2D(haze,vec2(q.x*1.3+.012*t,q.y*.65-.005*t)).r;
     c+=vec3(.082,.098,.18)*mist*smoothstep(.0,.26,q.y);
     vec2 b=rd.xy-normalize(beacon).xy;
     float k=cos(.73*t);
     float off=b.y+.168*b.x*sin(.73*t);
     float spread=.002+.091*abs(b.x);
     float sweep=exp(-pow(abs(off)/spread,2.)-abs(b.x)*3.)*smoothstep(-.034,.01,k*b.x)*abs(k);
     gl_FragColor=vec4(c+vec3(.53,.61,.73)*sweep,1.);
   }`}),0,0,0)
 sky.renderOrder=-20
 const localTime=u.time
 const marks=points.map(()=>newRose(root,maps.compass,localTime,{value:4}))
 // 218 columns, 456 rows forward and 152 aft. The vertex shader maps
 // the longitudinal coordinate to metres relative to the boat.
 const riverGeometry=new T.PlaneGeometry(24.78,608,218,608)
 riverGeometry.rotateX(-PI/2);riverGeometry.translate(0,0,-152)
 const source={mirror:u.mirror,mirrorVP:u.mirrorVP,foam:u.foam,rapids:u.rapids,t:u.time,
  ship:{value:V()},entrance:{value:new T.Vector2()},eye:{value:V()},gems:{value:points.map(()=>V())},
  drive:{value:1},stage:{value:0},impact:{value:0}}
 const river=mesh(root,riverGeometry,new T.ShaderMaterial({vertexShader:riverVert,fragmentShader:riverFrag,
   uniforms:source,side:T.DoubleSide,forceSinglePass:true,transparent:true}),0,0,0)
 river.renderOrder=3.5
 river.frustumCulled=false
 source.spindrift=u.spindrift
 const spray=bowSpray(root,source,u.spray,u.scale)
 function update(g,camera,aim,narrow){
    const r=g.ride,t=g.time,d=r.d,x=r.x
    root.visible=true
    const origin=world(r.wall,GATE,-.4)
    root.position.set(origin.x,0,origin.z);root.rotation.y=r.wall*PI*.5
    root.updateMatrixWorld(true)
    const mixCam=smooth(0,1.58,r.time)
    const fly=smooth(-1.9,5.29,d),out=smooth(-5,-.67,d)
    const y=mix(2.55+1.26*narrow,1.563+.43*narrow,fly)-.17*smooth(7,11.77,d)
    const pitch=mix(.19,.68,fly)
    const zoom=3.84-.746*smooth(6.21,11.88,d)+1.27*narrow
    const lookX=x*.755+.095*r.v
    const camX=x*.915-.061*r.v+.086*Math.sin(.59*t)
    const descent=smooth(zoom+.09,zoom+5.04,d)
    const eye=V(camX,mix(mix(.38,.79,out),SEA,descent)+y+.05*Math.sin(2.6*t)+.123*r.hit,-d+zoom)
    const look=V(lookX,mix(.595,SEA,fly)+pitch+.037*Math.sin(.51*t)-.78*(fly-descent),-d-4.81)
    if(g.state==='moored'){
      const crane=smooth(0,5.68,r.done)
      eye.z+=crane*58;eye.y+=crane*5.63;eye.x+=crane*8.41
      look.y+=crane*17.4;look.x+=crane*2.16
    }
    camera.position.lerp(root.localToWorld(eye.clone()),mixCam)
    aim.lerp(root.localToWorld(look.clone()),mixCam)
    camera.fov=mix(camera.fov,mix(59,56,fly)+narrow*13+9*smooth(0,5.68,r.done)+3*r.hit+5*Math.sin(Math.PI*smooth(0,1.46,r.time-BURST)),mixCam)
    source.eye.value.copy(root.worldToLocal(camera.position.clone()))
    sky.position.copy(source.eye.value)
    sky.material.uniforms.beacon.value.set(0,SEA+48.75,-149).sub(sky.position)
    source.ship.value.set(x,r.v,-d)
    source.entrance.value.set(r.x0,r.d0)
    source.drive.value=smooth(.16,.74,r.time)*clamp(r.speed*.215)
    source.impact.value=g.splash
    source.stage.value=r.time
    marks.forEach((a,i)=>{
      const c=r.marks[i]
      const amount=moveRose(a,c,t,i,height(c.x,c.d,t)+.82,1.21)
      a.visible=a.visible&&c.d>d-1.3&&c.d<d+48
      source.gems.value[i].set(c.x,-c.d,a.visible?amount:0)
    })
    for(const [i,q] of carriages.entries())q.position.x=trainX(r.time,i)
    ferries.forEach((boat,i)=>{boat.position.y=.04*Math.cos(i+1.48*t);boat.rotation.z=.047*Math.cos(i+2.09*t)})
    fracture(r.time-BURST)
    const yaw=g.boat.yaw+PI*.5+r.wall*PI*.5
    const h=height(x+.18*Math.sin(yaw),d+.18*Math.cos(yaw),t)
    const transom=height(x-.53*Math.sin(yaw),d-.53*Math.cos(yaw),t)
    spray(r,h,yaw,g.splash+.4*Math.max(0,g.boat.roll),[.92,.971,1.],source.drive.value,transom)
 }
 return {root,river,update}
}
