import * as T from '../vendor/three.module.js'
import {clamp,smooth,mix} from './basin.mjs'

// Two ImageGen studies of one boat. Register the top view at the
// mast socket, then loft the lacquered side profile to that outline.
// All measurements below are in hull lengths. +X is the bow.
const point=(...a)=>new T.Vector3(...a)
function picture(map){
 const canvas=document.createElement('canvas')
 const {width:w,height:h}=map.image
 canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d')
 ctx.drawImage(map.image,0,0)
 const src=ctx.getImageData(0,0,w,h).data
 // Use the central solid run to ignore the fine outlying highlights.
 return (s,vertical)=>{
   const size=vertical?h:w,fixed=Math.round(s*((vertical?w:h)-1))
   const covered=index=>src[4*(vertical?index*w+fixed:fixed*w+index)+3]>122
   let a=size>>1,b=a
   while(a>0&&covered(a-1))a--
   while(b<size-1&&covered(b+1))b++
   return [(a+1.3)/size,(b-.3)/size]
 }
}
function grid(cols,rows,f){
 const g=new T.PlaneGeometry(1,1,cols,rows)
 const {position,uv}=g.attributes
 for(let i=0;i<position.count;i++){
    const [x,y,z,u,v]=f(uv.getX(i),1-uv.getY(i))
    position.setXYZ(i,x,y,z);uv.setXY(i,u,1-v)
 }
 g.computeVertexNormals()
 return g
}
// Moving highlights are computed from the curved hull, canvas and deck
// normals. The albedo and fine fittings come from the two paintings.
function lacquer(art,type,u){
 return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{art:{value:art},kind:{value:type},clock:u.time,light:u.yachtLight},
 vertexShader:`
 uniform float kind,clock;
 varying vec2 st;
 varying vec3 P,N;
 void main(){
    st=uv;
    vec3 p=position;
    if(kind==4.){
       float q=clamp(-p.x/.184,0.,1.);
       p.z+=q*(.022*sin(10.*clock-7.*q)+.01*sin(16.*clock-14.*q));
       p.y+=.009*sin(8.*clock-5.*q)*q;
    }
    if(kind==2.||kind==3.){
       float sheet=kind==2.?-p.x:p.x;
       p.z+=.107*p.z*sin(3.6*clock+6.*p.y)+.024*sheet*sin(clock*7.-13.*p.y);
    }
    N=normalize(mat3(modelMatrix)*normal);
    P=(modelMatrix*vec4(p,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`,fragmentShader:`
 varying vec2 st;
 varying vec3 P,N;
 uniform sampler2D art;
 uniform float kind,clock;
 uniform vec3 light;
 void main(){
    vec4 ink=texture2D(art,st);
    if(kind==4.&&ink.a<.44)discard;
    vec3 eye=normalize(cameraPosition-P);
    vec3 n=normalize(N);
    if(dot(n,eye)<0.)n=-n;
    vec3 ref=reflect(-eye,n);
    float glancing=pow(1.-clamp(dot(n,eye),0.,1.),3.);
    vec3 key=normalize(vec3(-.55,.65,.46));
    float sun=pow(max(0.,dot(ref,key)),54.);
    float glint=pow(max(0.,dot(ref,normalize(vec3(.71,.33,-.58)))),68.);
    vec3 c=ink.rgb;
    if(kind<1.5){
      float lacquer=kind==0.?1.:.48;
      c*=.78+.28*max(0.,n.y)+.25*max(0.,dot(key,n));
      float band=exp(-33.*abs(ref.y-.15+.057*sin(clock*2.1+ref.x*9.)));
      c+=lacquer*(vec3(1.,.84,.58)*(sun*.97+glint*.87+band*.33)+light*(.18*glancing+.12*max(0.,ref.y)));
      c+=vec3(.27,.093,.029)*glancing;
      if(kind==0.)c+=ink.rgb*vec3(.34,.13,.09);
      else c*=vec3(.91,.91,.88);
      if(kind==1.){
        vec2 sole=(st-vec2(.126,.566))*vec2(18.,5.);
        sole.y=abs(sole.y)-.43;
        vec2 helm=(st-vec2(.24,.553))*vec2(28.,6.);
        c*=1.-.53*exp(-dot(sole,sole))-.31*exp(-dot(helm,helm));
        vec2 d=st-vec2(.54,.5);
        c*=1.-.33*exp(-47.*length(d))-.14*exp(-75.*abs(d.y-.66*d.x))*smoothstep(.0,.06,-d.x);
      }
    }else if(kind<3.5){
      // Warm transmitted sunlight with cooler sky bounce on the lee side.
      float fold=abs(dot(normalize(vec3(.71,.19,.68)),n));
      float seam=smoothstep(.004,.025,abs(st.x-.549));
      c*=.81+.23*fold+.075*seam;
      c+=light*(.065+.1*glancing)*ink.r;
      c+=vec3(.09,.057,.009)*max(0.,n.y);
    }else c*=vec3(1.24,1.05,.97);
    gl_FragColor=vec4(c,1.);
 }`})
}
export function yacht(scene,maps,m,u,batch){
 const vessel=new T.Group(),fixed=new T.Group()
 vessel.name='Marseille · varnished cutter'
 scene.add(vessel);vessel.add(fixed)
 const add=(parent,g,material,x=0,y=0,z=0)=>{
   const part=new T.Mesh(g,material)
   part.position.set(x,y,z);parent.add(part);return part
 }
 const line=(parent,from,to,r,mat=m.metal)=>{
   const a=point(...from),b=point(...to)
   const tube=add(parent,new T.CylinderGeometry(r,r,a.distanceTo(b),7),mat)
   tube.position.copy(a).lerp(b,.5)
   tube.quaternion.setFromUnitVectors(point(0,1,0),b.sub(a).normalize())
   return tube
 }
 const {yacht:side,teak:deck}=maps
 const top=picture(deck),profile=picture(side)
 const L=96,rows=28,mid=.497
 const edge=Array.from({length:L+1},(_,j)=>{
   const s=j/L,x=s-.5
   const u=.0145+.969*s
   const [a,b]=top(u,true)
   const half=j===0||j===L?0:clamp((b-a)*.237,0,.18)
   const y=.141+.017*(x*2)**2+.019*s**6
   return {x,y,half,u,a,b}
 })
 const trim=s=>edge[Math.round(s*L)]
 const skins=[0,1,2,3,4].map(i=>lacquer(i===1?deck:side,i,u))
 const levels=Array.from({length:rows+1},(_,i)=>{
   const v=.803+.152*i/rows
   const [a,b]=profile(v,false)
   return {v,a,b}
 })
 for(const dir of [-1,1]){
   const hull=grid(L,rows,(s,t)=>{
     const {x,y,half}=trim(s),{a,b,v}=levels[Math.round(t*rows)]
     const z=dir*half*Math.sqrt(Math.max(0,1-t**2.36))
     const rake=(.056-.186*s)*t**1.32
     return [x+rake,y-(y+.116)*t,z,mix(a,b,s),v]
   })
   add(fixed,hull,skins[0])
 }
 const cover=grid(L,52,(s,f)=>{
    const {x,y,half,u,a,b}=trim(s),v=mix(a,b,f)
    const hatch=Math.max(Math.abs((u-.348)/.104),Math.abs((v-mid)/.193))
    const cockpit=Math.max(Math.abs((u-.15)/.077),Math.abs((v-mid)/.17))
    const companion=smooth(1.08,.8,hatch)*.055-.025*smooth(1.,.86,cockpit)
    return [x,y+.001+companion+.004*(1-(f*2-1)**2),half*(f*2-1),u,v]
 })
 add(fixed,cover,skins[1])
 // Follow the gunwale in three dimensions. Stanchions and the shrouds
 // remain fixed to the chainplates even as the boom swings on its gooseneck.
 for(const d of [-1,1]){
   for(const [radius,y,scale] of [[.006,.002,1],[.0026,.044,.974]]){
     const pts=edge.filter((_,i)=>!(i%3)).map(p=>point(p.x,p.y+y,p.half*d*scale))
     add(fixed,new T.TubeGeometry(new T.CatmullRomCurve3(pts),64,radius,6,false),m.metal)
   }
   for(const n of [1,6,17,31,44,52,64,76,89,95]){
      const p=edge[n]
      line(fixed,[p.x,p.y,p.half*d*.97],[p.x,p.y+.049,p.half*d*.97],.0032)
   }
   line(fixed,[.048,.918,0],[-.055,.151,d*.159],.0017,m.bronze)
   line(fixed,[.048,.786,0],[.114,.157,d*.145],.0013,m.bronze)
 }
 line(fixed,[-.5,.163,0],[-.45,-.06,0],.004,m.metal)
 const mast=.048
 line(fixed,[mast,.144,0],[mast,.99,0],.0126,m.oak)
 for(const y of [.17,.273,.367,.591,.802,.928,.978])line(fixed,[mast,y,0],[mast,y+.009,0],.015)
 add(fixed,new T.SphereGeometry(.013,10,6),m.metal,mast,.995,0)
 line(fixed,[mast,.929,0],[.499,.18,0],.00195,m.bronze)
 // Split the backstay out to both chainplates to leave the helm clear.
 line(fixed,[mast,.926,0],[-.152,.578,0],.0016,m.bronze)
 for(const d of [-1,1])line(fixed,[-.152,.578,0],[-.24,.146,.144*d],.0016,m.bronze)
 const boom=new T.Group()
 boom.name='Canvas';boom.position.x=mast;vessel.add(boom)
 line(boom,[0,.276,0],[-.492,.272,0],.0092,m.oak)
 line(boom,[-.492,.272,0],[0,.925,0],.0017,m.bronze)
 const mainsail=grid(36,38,(s,f)=>{
   const span=.465*f+.041*Math.sin(Math.PI*f),x=-s*span
   const draft=.095*Math.sin(Math.PI*s)*f**.61
   const u=.546-s*(.435*f+.028*Math.sin(Math.PI*f))
   return [x-.009,.919-.632*f,draft,u,.103+.546*f]
 })
 add(boom,mainsail,skins[2])
 // The foresail is attached to the bow and the mast, independent of the main.
 const jib=grid(32,29,(s,f)=>{
   const foot=.14+s*.345,camber=.059*Math.sin(Math.PI*s)*f
   const x=mix(.137,foot,f)
   return [x,mix(.784,.298-s*.089,f),.269*f*(1-s)+camber,mix(.649,.651+.246*s,f),mix(.305,.616+s*.086,f)]
 })
 add(vessel,jib,skins[3])
 line(fixed,[.14,.298,.269],[.011,.17,.148],.0033,m.metal)
 line(fixed,[.14,.298,.269],[.485,.209,0],.005,m.oak)
 line(fixed,[.14,.298,.269],[.137,.784,0],.0018,m.bronze)
 line(fixed,[.485,.209,0],[.499,.18,0],.0027,m.bronze)
 const burgee=grid(18,5,(s,f)=>[-s*.199,.988-f*.066,.01*Math.sin(6*s),.548-.143*s,.034+.042*f])
 add(vessel,burgee,skins[4],mast)
 batch(fixed)
 return vessel
}
