import * as T from '../vendor/three.module.js'
import {smooth} from './basin.mjs'

// Trace the ImageGen compass itself, including the little openings in the
// filigree. Build the two embossed faces, connecting edges and bevels once.
// The canvas is a readback of the source, never a texture in the game.
const dies=new WeakMap()
function strike(map){
 if(dies.has(map))return dies.get(map)
 const N=190,step=N+1,area=step*step
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=step
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(map.image,0,0,step,step)
 const pixels=ctx.getImageData(0,0,step,step).data
 const xy=(x,y)=>x+(N-y)*step
 const filled=(x,y)=>x>=0&&y>=0&&x<=N&&y<=N&&pixels[4*xy(x,y)+3]>90
 const points=[],uv=[],indices=[],vertices=new Map()
 function point(x,y,back){
    const id=x+y*step+area*back
    if(vertices.has(id))return vertices.get(id)
    const k=points.length/3,u=x/N,v=y/N
    const radius=Math.hypot(u-.5,v-.5)
    let bevel=0
    for(let i=1;i<=5;i++){
      if(!filled(x-i,y)||!filled(x+i,y)||!filled(x,y-i)||!filled(x,y+i))break
      bevel+=.0033
    }
    const brass=pixels[4*xy(x,y)+1]/255
    const height=.016+bevel+.004*brass+.014*(1-smooth(.08,.22,radius))
    points.push(u-.5,v-.5,back?-height:height);uv.push(u,v);vertices.set(id,k)
    return k
 }
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   if(!filled(x,y))continue
   const top=[point(x,y,0),point(x+1,y,0),point(x+1,y+1,0),point(x,y+1,0)]
   const bottom=[point(x,y,1),point(x+1,y,1),point(x+1,y+1,1),point(x,y+1,1)]
   indices.push(top[0],top[1],top[2],top[2],top[3],top[0],bottom[0],bottom[3],bottom[2],bottom[2],bottom[1],bottom[0])
   for(let i=0;i<4;i++){
     if(filled(x+[0,1,0,-1][i],y+[-1,0,1,0][i]))continue
     const j=(i+1)%4
     indices.push(top[i],bottom[i],bottom[j],top[i],bottom[j],top[j])
   }
 }
 const body=new T.BufferGeometry()
 body.setAttribute('position',new T.Float32BufferAttribute(points,3))
 body.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 body.setIndex(indices);body.computeVertexNormals()
 const rim=new T.TorusGeometry(.383,.0184,10,96)
 const stone=new T.IcosahedronGeometry(.096,2)
 dies.set(map,{body,rim,stone})
 return dies.get(map)
}

const vertexShader=`
 varying vec2 st;
 varying vec3 N,P,localPt;
 void main(){
    st=uv;localPt=position;
    P=(modelMatrix*vec4(position,1.)).xyz;
    N=normalize(mat3(modelMatrix)*normal);
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`
const fragmentShader=`
 uniform sampler2D compass;
 uniform float feature,now,kind;
 varying vec2 st;
 varying vec3 N,P,localPt;
 void main(){
   vec2 q=feature<.5?st:localPt.xy+.5;
   vec4 paint=texture2D(compass,q);
   vec3 albedo=mix(vec3(.78,.424,.082),pow(paint.rgb,vec3(.4545)),paint.a);
   vec3 eye=normalize(cameraPosition-P);
   vec3 normal=normalize(N);
   vec3 r=reflect(-eye,normal);
   vec3 sun=normalize(vec3(.47,.71,.65));
   float spec=pow(max(dot(r,sun),.0),32.);
   float fres=pow(1.-clamp(dot(eye,normal),0.,1.),2.);
   vec3 col=albedo*(.73+.3*normal.y+.24*max(normal.z,.0));
   vec3 ambientLight=kind==2.?vec3(.32,.8,1.):vec3(.48,.67,.97);
   col+=ambientLight*fres*.38+vec3(1.,.68,.29)*(.26*smoothstep(.04,.57,r.y)+spec);
   col+=vec3(.82,.58,.31)*pow(max(0.,1.-abs(r.y+.17)*6.),3.);
   float glint=pow(max(0.,1.-abs(q.x+.41*q.y-.7-.54*sin(2.65*now))*13.),4.);
   col+=vec3(1.,.95,.61)*glint*.79;
   if(feature>.5&&feature<1.5){
     col=mix(vec3(.177,.067,.014),col,.22+.78*max(0.,dot(normal,sun)));
     if(kind==2.)col*=.65;
   }
   if(feature>1.5){
     vec3 facets=normalize(cross(dFdx(P),dFdy(P)));
     vec3 reflected=reflect(-eye,facets);
     vec3 ruby=pow(texture2D(compass,vec2(.5)+.85*localPt.xy).rgb,vec3(.48));
     col=vec3(.16,.012,.008)+ruby*vec3(1.16,.69,.41)*(.77+.39*reflected.y);
     col+=vec3(1.,.9,.77)*pow(max(0.,dot(reflected,sun)),18.)*1.8;
   }
   gl_FragColor=vec4(col,1.);
 }`
export function newRose(parent,map,time,kind){
 const a=new T.Group(),icon=new T.Group()
 a.add(icon);parent.add(a)
 a.name='Compass rose · chased brass and garnet'
 const {body,rim,stone}=strike(map)
 function add(geometry,feature,z=0){
   const mat=new T.ShaderMaterial({uniforms:{compass:{value:map},feature:{value:feature},now:time,kind},vertexShader,fragmentShader})
   const part=new T.Mesh(geometry,mat)
   if(feature===2)part.scale.z=.69
   part.position.z=z;icon.add(part)
 }
 add(body,0);add(rim,1);add(stone,2,.043);add(stone,2,-.043)
 return a
}
export function moveRose(a,c,t,i,y,size=1){
 const age=c.got?smooth(0,.53,t-c.time):0
 a.visible=age<1
 if(!a.visible)return 0
 const wave=t*1.69+1.32*i
 a.position.set(c.x,y+.088*Math.sin(wave)+age*.76,-c.d)
 a.rotation.set(.18*Math.sin(.91*wave),.81*Math.sin(wave)+age*4.6,.148*Math.cos(wave)-.52*t+age*2.81,'YXZ')
 a.scale.setScalar(size*(1-age*age))
 return 1-age
}
