import * as T from '../vendor/three.module.js'
import {clamp,mix,smooth} from './basin.mjs'

// Marin. The two ImageGen sheets contain aligned front, profile and
// rear views. Loft registered cross sections from their pixel coordinates.
// The two projected views meet at the silhouette, independent of the eye.
// One indexed mesh shares the same little rig in both copies of the cutter.
const body=0,head=1,wheel=2,port=3,starboard=4,tail=5,stand=6,leftEar=7,rightEar=8,hat=9
const fur=.000311,coat=.000307
const atlas=[2172,724,1536,1024]
const axis=new T.Vector3(1,0,0)
const hub=new T.Vector3(.106,.11,0)

function fit(){
 const positions=[],uv=[],back=[],joints=[],indices=[]
 // Draw a closed ring at each registered section. A fifth coordinate
 // pair is optional for the reverse projection of each point.
 function surface(id,rows,n,point){
   let base=positions.length/3
   const [w,h]=id===head||id>=leftEar?atlas:atlas.slice(2)
   for(let y=0;y<rows;y++)for(let i=0;i<n;i++){
     const a=2*Math.PI*i/n
     const [x,y0,z,u,v,r=u,s=v,f=1]=point(y,Math.cos(a),Math.sin(a))
     positions.push(x,y0,z);uv.push(u/w,1-v/h)
     back.push(r/w,1-s/h);joints.push(id,f)
     if(y){
       const b=base+y*n+i,c=base+y*n+(i+1)%n
       indices.push(b-n,c-n,b,b,c-n,c)
     }
   }
 }
 // Centre of face on the sheet is x=391, profile origin x=1046.
 // Project the snout forward locally, leaving the cheeks round.
 const face=[
   [114,1,1064,1065],[130,80,989,1152],[161,149,929,1213],
   [202,186,888,1240],[229,201,858,1233],[269,210,838,1248],
   [309,215,829,1248],[353,222,816,1257],[389,232,812,1262],
   [422,246,809,1269],[443,250,810,1277],[460,253,812,1288],
   [483,254,816,1295],[505,249,822,1291],[534,238,837,1281],
   [564,215,859,1260],[590,186,885,1248],[611,141,924,1200],
   [624,100,960,1158],[631,53,1004,1108],[633,.1,1055,1056]
 ]
 surface(head,face.length,48,(j,c,s)=>{
   const [v,width,left,right]=face[j],z=s*width
   const nose=c>0?82*Math.exp(-((v-482)**2/3420+z*z/3500)):0
   const eye=c>0?22*Math.exp(-((v-408)**2/1910+(Math.abs(z)-114)**2/1800)):0
   const x=mix(left,right,.5+.5*c)+nose+eye
   // Keep the ear and beret outside the cheek projection. Compress
   // the hidden strip of fur under the hat instead of projecting twice.
   const edge=Math.sign(z)*Math.max(0,Math.abs(z)-148)
   const front=.985*z-edge*.72*(1-smooth(345,447,v))
   const backZ=.973*z-edge*.76*(1-smooth(338,432,v))
   const ty=v+Math.max(0,320-v)*(.35+.23*s)
   return [(x-1046)*fur,(354-v-Math.max(0,253-v)*.52)*fur,z*fur,391-front,ty,1785+backZ,ty,smooth(-.48,.05,c)]
 })
 // Both sides of each ear use the fur and rose inner-ear painting.
 for(const side of [-1,1]){
   const cx=side<0?626:119,rx=89
   surface(side<0?leftEar:rightEar,19,24,(j,c,s)=>{
     const t=Math.PI*j/18,q=Math.sin(t),v=274-134*Math.cos(t)
     const z=(side*225+q*s*134),x=-99+q*(c*75+side*s*48)
     const u=cx-q*s*rx
     return [x*fur,(354-v)*fur,z*fur,u,v,(side<0?1540:2048)+q*s*87,v,smooth(-.28,.05,c)]
   })
 }
 // Register the red felt between the upper and lower edges of the
 // source beret. Preserve the dark hem all around the tilted crown.
 const capRows=[[91,1,1],[96,78,76],[107,141,131],[121,178,171],
   [144,212,199],[179,233,211],[207,228,213],[231,216,211],[244,202,194],[247,125,122]]
 const hem=[[248,286],[200,277],[163,258],[137,233],[122,218],[119,219],[126,214]]
 surface(hat,capRows.length,36,(j,c,s)=>{
   const [v,depth,w]=capRows[j],z=s*w+11,x=c*depth+4
   const u=366-.592*z,f=clamp((u-225)/45,0,5.99),i=Math.floor(f)
   const h=k=>mix(hem[i][k],hem[i+1][k],f-i)
   return [x*fur,(354-v-.212*z)*fur,z*fur,u,mix(h(0),h(1),(v-91)/156)]
 })
 // Felt stem.
 surface(hat,5,12,(j,c,s)=>{
   const v=[87,91,105,123,154][j],r=[0,14,17,16,12][j]
   return [(-17+r*c)*fur,(372-v)*fur,(28+r*s-.23*(v-87))*fur,362-r*s*.76+.28*(v-87),v]
 })
 // Front, side and back of the Breton jumper, scarf and trousers.
 const suit=[[27,72,708,791],[47,94,686,807],[75,107,675,842],
   [101,122,667,849],[144,145,652,865],[192,165,633,874],
   [219,168,630,872],[243,158,638,863],[271,162,637,859],
   [305,158,643,848],[333,148,649,830],[351,134,671,810],[359,95,695,778]]
 surface(body,suit.length,28,(j,c,s)=>{
   const [v,w,l,r]=suit[j],z=s*w
   return [(mix(l,r,.5+.5*c)-751)*coat,(489-v)*coat,z*coat,266-z,v,1271+z,v,smooth(-.25,.25,c)]
 })
 for(const side of [-1,1]){
   const leg=[[314,63,653,829],[348,61,658,807],[367,57,663,806],
    [389,56,666,798],[403,40,681,770],[429,35,678,773],
    [451,47,671,817],[470,49,670,822],[484,46,674,818],[487,1,745,746]]
   surface(body,leg.length,14,(j,c,s)=>{
     const [v,w,l,r]=leg[j],z=side*77+s*w
     return [(mix(l,r,.5+.5*c)-746)*coat,(489-v)*coat,z*coat,266-z,v,1271+z,v,smooth(-.2,.2,c)]
   })
 }
 // Sleeve coordinates go from shoulder to the centre of the paw.
 const sleeve=[[37,749,1],[51,758,59],[81,767,67],[134,782,63],
   [201,783,56],[261,780,50],[295,778,47],[308,774,31],
   [342,757,43],[379,750,54],[422,747,53],[449,739,37],[461,725,2]]
 for(const arm of [port,starboard]){
   surface(arm,sleeve.length,14,(j,c,s)=>{
     const [u,v,r]=sleeve[j],q=(u-44)/(405-44)
     return [q*.09,r*c*.000288,r*s*.000288,u,v-r*c]
   })
 }
 // Trace the curled tail along the lower right section of the sheet.
 const curl=[[1064,778,1],[1082,766,22],[1120,751,27],[1170,744,26],
   [1220,757,23],[1260,778,22],[1312,809,17],[1360,826,15],
   [1408,832,14],[1448,820,13],[1477,793,12],[1490,757,11],
   [1482,723,10],[1460,701,9],[1430,691,7],[1409,696,6],[1390,714,1]]
 surface(tail,curl.length,10,(j,c,s)=>{
   const [u,v,r]=curl[j],a=curl[Math.max(0,j-1)],b=curl[Math.min(curl.length-1,j+1)]
   const ang=Math.atan2(b[1]-a[1],b[0]-a[0])
   const x=u-r*c*Math.sin(ang),y=v+r*c*Math.cos(ang)
   return [-(x-1064)*.000389,(778-y)*.000389,r*s*.000389,x,y]
 })
 // Turn the painted wheel rim, hub and eight handles about the axle.
 // Each section samples its own part of the brass and mahogany study.
 const scale=.00035
 const rim=[[132,-1],[136,-13],[147,-16],[158,-12],[163,0],[158,12],[148,16],[135,12],[132,-1]]
 surface(wheel,rim.length,48,(j,c,s)=>{
   const [r,x]=rim[j]
   return [x*scale,r*c*scale,r*s*scale,767+r*s,755-r*c]
 })
 const cap=[[1,-45],[18,-43],[27,-30],[45,-23],[53,0],[45,24],[23,31],[1,32]]
 surface(wheel,cap.length,24,(j,c,s)=>{
   const [r,x]=cap[j]
   return [x*scale,r*c*scale,r*s*scale,767+r*s,755-r*c]
 })
 const spoke=[[32,14],[59,16],[94,11],[122,16],[161,15],[174,18],[203,14],[218,19],[229,17],[237,1]]
 for(let k=0;k<8;k++){
   const c=Math.cos(k*Math.PI/4),s=Math.sin(k*Math.PI/4)
   surface(wheel,spoke.length,10,(j,h,l)=>{
     const [r,w]=spoke[j],y=r*c-w*l*s,z=r*s+w*l*c
     return [w*h*scale,y*scale,z*scale,767+z,755-y]
   })
 }
 surface(stand,5,12,(j,c,s)=>{
   const y=[.019,.039,.094,.11,.116][j],r=[.017,.014,.009,.015,.001][j]
   return [.118+r*c,y,r*s,767+12*s,565-32*y/.116]
 })
 const mesh=new T.BufferGeometry()
 for(const [key,d,n] of [['position',positions,3],['uv',uv,2],['reverseUv',back,2],['joint',joints,2]])
   mesh.setAttribute(key,new T.Float32BufferAttribute(d,n))
 mesh.setIndex(indices)
 mesh.computeVertexNormals()
 // Sleeves are stored in units of reach for the two moving endpoints.
 mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.145,0),.28)
 return mesh
}

const vertexShader=`
 attribute vec2 reverseUv,joint;
 uniform mat4 pose[10];
 varying vec4 st;
 varying vec2 bone;
 varying vec3 N,P;
 void main(){
   mat4 rig=modelMatrix*pose[int(joint.x)];
   vec4 p=rig*vec4(position,1.);
   P=p.xyz;
   N=mat3(rig)*normal;
   st=vec4(uv,reverseUv);bone=joint;
   gl_Position=projectionMatrix*viewMatrix*p;
 }`
const fragmentShader=`
 uniform sampler2D marin,breton,moods;
 uniform vec3 expression;
 uniform vec3 light;
 varying vec4 st;
 varying vec2 bone;
 varying vec3 N,P;
 void main(){
   bool skin=abs(bone.x-1.)<.5;
   bool face=skin||bone.x>6.5;
   vec3 a=face?texture2D(marin,st.xy).rgb:texture2D(breton,st.xy).rgb;
   vec3 b=face?texture2D(marin,st.zw).rgb:texture2D(breton,st.zw).rgb;
   if(skin&&expression.z>0.){
     // The nose is the registration point in each ImageGen study.
     // Feather only the cheeks. The crown, ears and back keep their fur.
     vec2 p=vec2(2172.*st.x,724.*(1.-st.y))-vec2(399.,484.);
     vec2 atlas=(expression.xy+p*vec2(.872,.89))/1254.;
     float mask=(1.-smoothstep(172.,236.,abs(p.x)))*smoothstep(-212.,-154.,p.y)
               *(1.-smoothstep(115.,148.,p.y));
     vec3 poseColor=texture2D(moods,vec2(atlas.x,1.-atlas.y)).rgb;
     a=mix(a,poseColor,mask*expression.z);
   }
   vec3 fur=mix(b,a,bone.y);
   vec3 eye=normalize(cameraPosition-P),n=normalize(N);
   if(dot(n,eye)<0.)n=-n;
   vec3 key=normalize(vec3(-.47,.87,.56));
   float rim=pow(1.-max(0.,dot(eye,n)),3.);
   vec3 c=fur*(.83+.21*max(0.,dot(n,key))+.12*max(0.,n.y));
   c+=rim*(vec3(.16,.095,.032)+light*.144);
   if(abs(bone.x-2.)<.5)
     c+=vec3(1.,.86,.49)*pow(max(0.,dot(reflect(-eye,n),key)),38.);
   if(face)c*=.72+.28*smoothstep(.118,.237,st.y);
   if(bone.x<.5)c*=.75+.25*smoothstep(.035,.128,1.-st.y);
   gl_FragColor=vec4(c,1.);
 }`

export function seatSkipper(vessel,u){
 const pose=Array.from({length:10},()=>new T.Matrix4())
 const expression=new T.Vector3()
 const material=new T.ShaderMaterial({vertexShader,fragmentShader,side:T.DoubleSide,
   uniforms:{pose:{value:pose},marin:u.marin,breton:u.breton,moods:u.moods,expression:{value:expression},light:u.yachtLight}})
 const sailor=new T.Mesh(fit(),material)
 sailor.name='Marin · at the helm'
 sailor.position.set(-.385,.133,.017)
 vessel.add(sailor)
 const euler=new T.Euler(),p=new T.Vector3(),reach=new T.Vector3(),reachTarget=new T.Vector3(),orientation=new T.Quaternion()
 function at(i,x,y,z,rx,ry,rz){
   p.set(x,y,z)
   if(i!==body)p.applyMatrix4(pose[body])
   pose[i].makeRotationFromEuler(euler.set(rx,ry,rz,'YXZ')).setPosition(p)
 }
 // Rotate around the root of an ear or the lower rim of the hat,
 // then carry it with the head, in both the normal and reflected views.
 function pivot(id,x,y,z,rx,ry,rz,lift=0){
   const m=pose[id].makeRotationFromEuler(euler.set(rx,ry,rz))
   p.set(x,y,z).applyMatrix4(m)
   m.setPosition(x-p.x,y-p.y+lift,z-p.z).premultiply(pose[head])
 }
 return s=>{
   const t=s.time,turn=s.rudder
   const reaction=s.reaction,kind=reaction?.kind,side=reaction?.side||1
   const age=reaction?t-reaction.start:0
   const pulse=(a,b,c,d)=>smooth(a,b,age)*(1-smooth(c,d,age))
   const cheer=kind==='delight'?pulse(.02,.24,.74,1.17):0
   const hop=kind==='delight'?pulse(.07,.22,.23,.42)+.5*pulse(.42,.54,.55,.71):0
   const recoil=kind==='ouch'?pulse(0,.095,.17,.4):0
   const shake=kind==='ouch'?Math.sin(age*32)*Math.exp(-4*age):0
   const drop=kind==='tumble'?pulse(0,.12,.29,.7):0
   const landing=kind==='tumble'&&s.inWater?Math.sin(Math.PI*clamp(s.wet/.32)):0
   const hatBounce=kind==='ouch'?pulse(.06,.2,.21,.37):0
   const blink=(t+.12*Math.sin(1.5*t))%3.53
   if(reaction){
     const amount=pulse(0,.04,reaction.duration-.14,reaction.duration)
     if(kind==='delight')expression.set(342,391,amount)
     if(kind==='ouch')expression.set(951,408,amount)
     if(kind==='tumble')expression.set(342,1017,amount)
   }else expression.set(951,1020,smooth(0,.038,blink)*(1-smooth(.09,.134,blink)))
   const wave=s.state==='sea'?s.ocean:s.boat
   const brace=clamp(s.splash+(s.ride?.hit||0))
   const nod=.027*Math.sin(t*3.2)+.017*Math.sin(t*4.7)
   const lean=.139*turn-.47*wave.pitch
   const greeting=s.state==='aim'?1:s.state==='sail'&&!s.returning?1-smooth(.06,.69,s.elapsed):0
   // Check back over one shoulder as the glass clears, well before
   // the first buoy. Steering always takes priority over the glance.
   const d=s.ride?.d??-10
   const glance=smooth(-.35,1.6,d)*smooth(6.3,4.4,d)*(1-Math.abs(turn))
   const help=s.canDivert?s.hint*(kind==='ouch'?smooth(.37,.68,age):reaction?0:1):0
   const gaze=s.lookAtFalls||0
   const neutral=greeting*(1.46+.18*Math.sin(t*1.57))+2.21*glance+.84*turn+.09*Math.sin(1.89*t)
   const look=mix(mix(mix(neutral,side*2.29,cheer),side*1.77,drop)+side*(.64*recoil+.52*shake),gaze*.91,help)
   const twist=mix(-.37*greeting-.68*glance-help*.16*gaze,-side*.93,cheer)-side*(.51*drop+.18*recoil)
   const tilt=.22*help+.2*cheer-.29*recoil+.16*drop-.19*landing
   const bank=lean+side*(.13*cheer-.31*recoil+.12*drop)
   at(body,0,.032*hop,0,bank,twist,-.087-.14*brace+nod+tilt)
   at(head,-.006,.218-.009*brace-.023*recoil-.019*landing,0,
      .067*Math.sin(t*3.15)+.09*turn+side*(.23*cheer-.36*shake-.14*drop),-look,
      nod+.055-.52*wave.roll+.067*greeting+tilt+.08*hop)
   at(tail,-.031,.065,0,.14*Math.sin(t*3),-.62+.13*Math.sin(3.77*t)+.32*shake-.18*hop,
      -.53-.07*Math.sin(4.76*t)-.48*hop+.28*recoil-.36*drop)
   for(const sign of [-1,1]){
     const flick=.18*Math.pow(Math.max(0,Math.cos(3.6*t+sign*.48)),38)
     const flap=flick+.24*help+.46*hop+.23*cheer-.97*recoil-.44*shake+.59*drop-.6*landing
     pivot(sign<0?leftEar:rightEar,-.025,.011,sign*.049,-sign*flap,-sign*(.54*recoil+.32*landing),.1*hop)
   }
   pivot(hat,0,.041,0,side*(.25*shake-.11*cheer+.19*drop),0,.16*hop-.24*hatBounce,
      .013*hop+.031*hatBounce+.024*drop+.014*landing)
   pose[wheel].makeRotationX(.704*turn+.034*Math.sin(t*2.67)).setPosition(hub)
   // Solve each arm between its shoulder and its rotating grip. One
   // paw pumps in celebration while the other stays on the wheel.
   for(const sign of [-1,1]){
     p.set(.005,.104,.036*sign).applyMatrix4(pose[body])
     reach.set(-.006,.041,.041*sign).applyMatrix4(pose[wheel])
     const wave=sign===side?cheer:0
     if(wave>0)reach.lerp(reachTarget.set(-.034,.179+.057*hop,sign*.125),wave)
     if(help>0&&Math.sign(gaze)===sign)
       reach.lerp(reachTarget.set(.145,.186+.019*Math.sin(7*t),sign*.178),help)
     if(drop>0)reach.lerp(reachTarget.set(.028,.176,sign*.14),drop)
     reach.sub(p)
     const length=reach.length()
     orientation.setFromUnitVectors(axis,reach.normalize())
     pose[sign<0?port:starboard].makeRotationFromQuaternion(orientation)
       .scale(reach.set(length/.09,1,1)).setPosition(p)
   }
 }
}
