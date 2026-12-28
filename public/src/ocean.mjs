import {wakeVertex,wakeFragment,bowSpray} from './wake.mjs'
import {newRose,moveRose} from './rose.mjs'
import {atmosphere} from './weather.mjs'
import * as T from '../vendor/three.module.js'
import {waves,waveAt,passages,smooth,clamp,mix,LENGTH,RISE} from './physics.mjs'

// The seascapes have a common metre scale. The boat runs in -Z, +X starboard.
// The horizon only supplies distant light and scenery. Everything alongside the
// boat moves in perspective, including the displaced water under the hull.
const surface=`
uniform float t,amp,tempo,kind,progress,lift,lip,ratio,gate,age,rush;
uniform vec3 hull,sun,deep,scatter,sunColor,haze;
uniform vec2 travel;
uniform sampler2D sky,foam,rapids,stone;
varying vec3 wp;
varying vec2 st;
float sq(float x){return x*x;}
vec2 skyUV(vec3 rd){
 float w=clamp(.5/max(.46,ratio),.37,.88);
 float x=atan(rd.x,-rd.z)*(.5/atan(1.04*max(1.,ratio*.59)));
 float y=atan(rd.y,length(rd.xz));
 return clamp(vec2(.5+x+w*.013*hull.x,lift+y*(ratio<1.?1.26:1.81)),.002,.998);
}
${atmosphere}
vec3 env(vec3 rd){
 vec2 q=skyUV(rd);
 return atmosphereAt(sky,texture2D(sky,q).rgb,q,kind,t,progress,lift,0.,lip);
}
float aperture(vec3 ray){
 vec2 hit=cameraPosition.xy+ray.xy*max(.01,52.+cameraPosition.z)/max(.001,-ray.z);
 vec2 edge=abs(hit-vec2(0.,3.20))-vec2(6.085,3.58);
 return gate*(1.-smoothstep(-.014,.014,max(edge.x,edge.y)));
}
`
const simple=`
varying vec3 wp;varying vec2 st;
void main(){
 st=uv;wp=(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
const displacement=`
uniform vec4 swells[5];
float seaHeight(vec2 ad,float clock,float elapsed,out vec2 grad){
 float h=0.;
 grad=vec2(0.);
 for(int i=0;i<5;i++){
   vec4 a=swells[i];
   float theta=dot(ad,a.xy)+a.z*clock*tempo;
   h+=a.w*(sin(theta)-.18*cos(2.*theta));
   grad+=a.xy*(a.w*(cos(theta)+.36*sin(2.*theta)));
 }
 if(kind==3.){
   vec2 v=ad-vec2(1.42,27.);
   float funnel=.56*exp(-.109*dot(v,v));
   h-=funnel;grad+=v*funnel*.218;
 }
 if(kind==0.){
   float gap=mod(23.-1.84*elapsed+.13*ad.x*ad.x-ad.y,20.)-10.;
   float peak=.387*exp(-1.59*gap*gap)*(1.-smoothstep(42.,46.,ad.y));
   h+=peak;
   grad-=vec2(.26*ad.x,-1.)*3.18*gap*peak;
 }
 return h;
}`
const waterVertex=surface+wakeVertex+displacement+`
varying vec3 wave;
void main(){
 st=uv;
 wp=(modelMatrix*vec4(position,1.)).xyz;
 vec2 ad=vec2(wp.x,-wp.z),grad;
 float front=1.-smoothstep(47.,52.,ad.y)*(1.-smoothstep(52.,56.,ad.y));
 float h=seaHeight(ad,t,age,grad);
 vec2 b=wp.xz-hull.xz;
 float surge=ridge(b,t);
 float beyond=smoothstep(51.54,52.11,ad.y);
 float froth=sin(ad.x*5.+t*6.)+.58*cos(ad.x*13.-t*8.5);
 wp.y=(h*amp+surge)*front+gate*beyond*(-.29+.062*froth);
 wp.z+=gate*smoothstep(50.,52.,ad.y)*(.09*froth+.066*ad.x*ad.x);
 
 wave=vec3(grad*amp*front,surge);
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
const waterFragment=surface+wakeFragment+`
varying vec3 wave;
uniform vec3 shoals[6],beacons[3];
uniform sampler2D objects,objectDepth;
uniform mat4 reflectedView,fromReflection;
void main(){
 vec3 toEye=normalize(cameraPosition-wp);
 float spill=aperture(-toEye)*smoothstep(51.98,52.08,-wp.z+sq(wp.x)*.066+.09*(sin(wp.x*5.+t*6.)+.58*cos(wp.x*13.-t*8.5)));
 if(spill>.998)discard;
 vec2 p=wp.xz;
 vec2 spot=vec2(p.x-1.42,p.y+27.);
 float r=length(spot);
 float spiral=kind==3.?exp(-.045*r*r):0.;
 float angle=spiral*3.7;
 vec2 swirl=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*spot;
 vec2 coord=p+swirl*spiral*1.4;
 vec2 uv1=coord*vec2(.149,.189)+vec2(-.05,-.18)*t*tempo;
 vec2 uv2=coord*vec2(.47,.36)+vec2(.16,-.26)*t*tempo;
 vec3 painted=texture2D(foam,uv1).rgb;
 vec3 lacy=texture2D(foam,uv2).rgb;
 vec3 fine=texture2D(foam,coord*.85+painted.rg*.12-vec2(.13,.37)*t*tempo).rgb;
 float fleck=dot(vec3(painted.r,lacy.r,fine.r),vec3(.54,.28,.18));
 vec2 n=wave.xy+.39*(lacy.rg-vec2(.36,.56))+.22*(fine.rb-vec2(.35,.51));
 vec3 norm=normalize(vec3(-n.x,1.,n.y));
 vec3 incident=reflect(-toEye,norm);
 float fresnel=pow(clamp(1.-dot(norm,toEye),0.,1.),3.);
 vec3 refl=env(vec3(incident.x,abs(incident.y),min(-.01,incident.z)));
 // The sky is already in the reflection. Replace its occluded parts with
 // the actual hull, shoals and brass marks, fractured by the local slopes.
 vec4 mirror=reflectedView*vec4(wp,1.);
 vec2 uv=.5+.5*mirror.xy/max(.01,mirror.w);
 vec2 bend=n*vec2(.041,.102)+vec2(fine.r-.34,lacy.r-.33)*vec2(.016,.039);
 vec2 where=uv+bend;
 vec2 sampleAt=clamp(where,.002,.998);
 vec4 object=texture2D(objects,sampleAt);
 vec2 border=min(where,1.-where);
 object*=smoothstep(.0,.031,min(border.x,border.y));
 if(object.a>.001){
    // Unproject with the oblique camera. A swell on the far side of
    // the boat cannot reflect the hull back towards the chase camera.
    float z=texture2D(objectDepth,sampleAt).x;
    vec4 hit=fromReflection*vec4(2.*sampleAt-1.,2.*z-1.,1.);
    vec3 separation=hit.xyz/max(.0001,hit.w)-wp;
    float beyond=dot(-toEye.xz,separation.xz);
    object*=smoothstep(-.13,.061,beyond)*smoothstep(-.12,.082,separation.y);
 }
 if(kind==1.)object*=.69-.31*smoothstep(.09,.43,length(wave.xy));
 refl=refl*(1.-object.a)+object.rgb;
 float d=distance(cameraPosition,wp);
 float l=clamp(.28+wp.y*.69+painted.g*.33+n.y*.49,0.,1.);
 vec3 sea=mix(deep,scatter,l);
 sea+=scatter*clamp((wp.y-.04)*1.9,0.,1.)*.31;
 float shine=clamp(dot(incident,sun),0.,1.);
 vec3 base=mix(sea,refl,.085+.49*fresnel+.34*object.a);
 base+=sunColor*(pow(shine,45.)*.53+pow(shine,320.)*1.73);
 float beam=exp(-sq((incident.x-sun.x)*7.2))*max(.0,incident.y);
 base+=sunColor*beam*(.11+pow(fleck,3.0)*.79)*(1.+.31*lightBreak(kind,t));
 vec2 off=p-hull.xz;
 float chop=smoothstep(.05,.62,wp.y+fleck*.37);
 float froth=chop*(.27+fleck*.41);
 float shore=0.;
 for(int i=0;i<6;i++){
    vec3 s=shoals[i];
    float k=length(p-s.xy);
    froth+=.53*exp(-sq((k-s.z-.028)*3.31));
    shore+=1.-smoothstep(s.z,s.z*1.7,k);
    if(kind==1.&&i>=1&&i<=4&&-s.y>progress-.72&&-s.y<progress+13.14){
       float lip=exp(-sq((k-s.z)*2.65));
       float face=smoothstep(-.15,.51,(p.x-s.x)*(i==1||i==3?1.:-1.));
       base+=vec3(.24,.91,.92)*lip*face*(.61+fleck);
    }
 }
 float ring=sin(atan(spot.y,spot.x)*3.+r*6.-t*5.+fleck*2.8);
 froth+=spiral*(ring*.42+.17);
 float foamCap=0.;
 if(kind==0.){
   float gap=mod(23.-1.84*age+.13*p.x*p.x+p.y,20.)-10.;
   float crown=exp(-sq((gap+.39*(fleck-.48))*2.26))*(1.-smoothstep(42.,46.,-p.y));
   foamCap=crown*(1.-smoothstep(6.8,10.,abs(p.x)));
   froth+=foamCap*(.28+.46*fleck);
   base=mix(base,vec3(.024,.49,.442)+vec3(.04,.32,.28)*fine.r,.71*foamCap);
 }
 if(kind==3.){
   float curl=sin(3.*atan(spot.y,spot.x)+6.45*r-5.4*t+3.1*fleck);
   float curlLight=spiral*smoothstep(.32,1.,curl);
   base+=vec3(.52,.31,.94)*curlLight+vec3(.32,.71,.94)*rush*spiral;
   froth+=curlLight*.52;
 }
 froth+=.29*smoothstep(4.6,6.8,abs(wp.x));
 froth+=gate*(.3+painted.r+.32*lacy.r)*smoothstep(49.,51.88,-wp.z)*(1.-smoothstep(52.,52.71,-wp.z));
 float lace=smoothstep(.645,1.19,painted.r*.56+lacy.r*.39+fine.r*.29+froth*.74);
 float fleecy=.74+.33*fine.r+.15*painted.r;
 vec3 col=mix(base,mix(vec3(.95,1.,1.),sunColor,.17)*fleecy,lace);
 if(foamCap>.001){
   float holes=smoothstep(.16,.69,.38*painted.r+.23*lacy.g+.39*fine.r);
   vec3 spume=mix(vec3(.022,.31,.32),vec3(.97,1.,.94)*fleecy,holes);
   col=mix(col,spume,foamCap*.73);
 }
 if(kind==2.){
   float centre=1.92*cos(.224399475*(-p.y-11.))-.18+.28*sin(-.45*p.y+.7);
   float across=abs(p.x-centre+.24*(fleck-.46));
   float reach=1.-smoothstep(42.,47.,-p.y);
   float stream=(1.-smoothstep(.63,1.32,across))*reach;
   float flank=exp(-sq((across-.94)*7.2))*reach;
   float glint=texture2D(foam,vec2((p.x-centre)*.79,p.y*.24+t*1.12)).r;
   vec3 metal=base+vec3(.48,.205,.01)*fleck;
   metal*=mix(vec3(.68,.5,.49),vec3(1.),1.-reach+stream);
   metal+=vec3(1.,.81,.28)*(flank*(.46+.62*glint)+stream*(.19+.58*glint));
   col=mix(metal,vec3(1.,.93,.5),lace*(.66+.34*stream));
 }
 col+=sunColor*smoothstep(.81,.97,fine.r*.54+lacy.r*.46)*.43;
 // The reflected brass mark and a little circular caustic anchor
 // the height of each hovering rose against the wave surface.
 for(int j=0;j<3;j++){
    vec3 mark=beacons[j];
    vec2 v=p-mark.xy;
    float k=length(v);
    float sparkle=exp(-sq((v.x+.13*wave.x)*5.1)-sq((v.y-.28)*1.62))*smoothstep(.15,.71,fleck+.1);
    float corona=exp(-sq((k-.43-.064*sin(4.*t-2.*k))*19.));
    vec3 shine=kind==2.?vec3(.18,.86,1.):vec3(1.,.72,.22);
    col*=1.-.38*exp(-sq(k*2.7))*mark.z;
    col+=shine*mark.z*(sparkle*1.24+corona*.69+.23*exp(-sq((k-.641-.05*sin(4.*t))*24.)));
 }
 vec3 wakeLight=kind==2.?vec3(1.,.961,.699):mix(vec3(.92,.975,1.),sunColor,.21);
 // Keep overbright Midas glints out of the shadow below the transom.
 if(kind==2.){
   float alley=smoothstep(-.59,.0,off.y)*(1.-smoothstep(.94,3.36,off.y));
   float shadow=(1.-smoothstep(.23,.96,abs(off.x-path)))*alley;
   col=mix(col,min(col,vec3(.94,.61,.18)),shadow*min(drive,1.));
 }
 col=wakeColour(col,off,t,fleck,wakeLight,0.);
 col*=1.-min(.59,shore*.54);
 col=mix(col,env(-toEye),smoothstep(19.,74.,d));
 gl_FragColor=vec4(col,1.-spill);
}`
// Surface and spindrift use the same waves. Sample the height and slope at
// release time so the droplets are free to fall behind a travelling crest.
// The first set breaks against the shoals. The second rises off open water.
const crestVertex=surface+displacement+`
uniform vec3 shoals[6];
uniform float scale;
varying float bloom,brightness;
void main(){
 vec3 seed=position;
 bool rock=gl_VertexID<1152;
 bloom=gl_VertexID%7==0?1.:0.;
 float life=.31+.19*seed.z;
 float a=fract(t/life+seed.x*58.7+seed.y*12.1);
 float dt=a*life;
 vec2 ad=vec2(15.*seed.x-7.5,progress-3.+mod(seed.y*20.-progress,20.));
 vec2 push=vec2((seed.z-.5)*1.91,1.17+.63*seed.x);
 if(rock){
   vec3 r=shoals[gl_VertexID%6];
   vec2 face=vec2(cos(6.283*seed.x),sin(6.283*seed.x));
   vec2 p=r.xy+face*r.z*(.76+.24*seed.y);
   ad=vec2(p.x,-p.y);
   push=face*(.45+1.17*seed.z);
 }
 vec2 grad;
 float h=seaHeight(ad,t-dt,age-dt,grad);
 float energy=rock?smoothstep(-.17,.24,h+.18*grad.y):smoothstep(.158,.38,h+.23*grad.y);
 float distanceAhead=ad.y-progress;
 float visible=smoothstep(-1.61,.11,distanceAhead)*(1.-smoothstep(10.,16.8,distanceAhead));
 visible*=1.-smoothstep(45.,48.,ad.y);
 if(kind==2.)energy*=.52;
 if(visible*energy<.025){gl_PointSize=1.;gl_Position=vec4(2.,2.,2.,1.);brightness=0.;return;}
 float speed=(1.11+.91*energy+.54*seed.y)*(rock?1.18:1.);
 float y=h*amp+dt*(speed-4.905*dt);
 vec2 point=vec2(ad.x,-ad.y)+push*dt*(1.-.57*bloom);
 if(bloom>.5){
    // The base of the fan stays on the water as it recedes. Only
    // individual detached droplets complete the long ballistic arc.
    float contact=seaHeight(vec2(point.x,-point.y),t,age,grad);
    y=contact*amp+.032+.053*sin(a*3.14159);
 }
 vec4 mv=modelViewMatrix*vec4(point.x,y,point.y,1.);
 brightness=visible*energy*sin(a*3.14159)*(.43+.54*seed.z);
 float size=mix(.35+.7*seed.z,(rock?33.:25.)*(.56+.43*a),bloom);
 gl_PointSize=clamp(scale*size/max(.27,-mv.z),.5,132.);
 gl_Position=projectionMatrix*mv;
}`
const crestFragment=`
uniform vec3 sunColor,scatter;
uniform sampler2D spray;
varying float brightness,bloom;
void main(){
 vec2 p=gl_PointCoord-.5;
 float veil=sqrt(texture2D(spray,vec2(gl_PointCoord.x,1.-gl_PointCoord.y)).r);
 float opacity=mix(.91,.74*veil,bloom)*(1.-smoothstep(.29,.5,length(p)));
 vec3 tint=mix(vec3(1.),sunColor,.27)+.063*scatter;
 gl_FragColor=vec4(tint,opacity*brightness);
}`
const coastVert=surface+`
varying vec3 rockNormal;
varying float gateLip;
void main(){
 st=uv;
 vec3 p=position;
 float g=texture2D(stone,uv*vec2(1.8,1.43)).r;
 p.xz*=.81+g*.46+.098*sin(uv.x*25.13+3.9*uv.y);
 p.y+=g*.19;
 wp=(modelMatrix*instanceMatrix*vec4(p,1.)).xyz;
 gateLip=0.;
 // Two instances per obstacle. Exclude the distant cliff instances,
 // then pick the inner face of each moving floe, in world coordinates.
 int obstacle=gl_InstanceID/2;
 if(kind==1.&&obstacle>=1&&obstacle<=4){
   float untilGate=(obstacle<=2?17.8:31.5)-progress;
   float side=obstacle==1||obstacle==3?1.:-1.;
   gateLip=side*(wp.x-instanceMatrix[3].x)*smoothstep(-.96,.15,untilGate)
     *(1.-smoothstep(10.5,13.12,untilGate));
 }
 rockNormal=normalize(mat3(modelMatrix*instanceMatrix)*normal);
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
const coastFrag=surface+`
varying vec3 rockNormal;
varying float gateLip;
void main(){
 vec3 n=normalize(rockNormal);
 vec3 weights=pow(abs(n),vec3(3.5));weights/=max(.0001,dot(weights,vec3(1.)));
 vec3 uv=wp*.273;
 vec3 tex=texture2D(stone,uv.zy).rgb*weights.x+texture2D(stone,uv.xz).rgb*weights.y+texture2D(stone,uv.xy).rgb*weights.z;
 float light=.42+.64*max(.0,dot(n,normalize(sun+vec3(.0,.37,.0))));
 vec3 col=tex*light;
 float rim=pow(1.-clamp(dot(n,normalize(cameraPosition-wp)),0.,1.),3.);
 col+=rim*.16*sunColor;
 if(kind==1.){
   col+=vec3(.05,.18,.19)*max(.0,1.-wp.y*.33);
   // Both moving faces of a pass carry the same rim of frosted ice.
   if(gateLip>.02){
     float rimLight=smoothstep(.02,.31,gateLip)*smoothstep(.04,.47,wp.y+.06*tex.g);
     float sparkle=pow(.5+.5*cos(4.8*t+8.6*wp.y+2.6*wp.x),5.);
     float crack=smoothstep(.42,.91,tex.r+sparkle*.34);
     col+=vec3(.29,.38,.36)*rimLight*(.35+crack+.27*tex.g);
   }
 }
 if(kind==2.)col=col*vec3(1.27,.52,.23)+vec3(.14,.022,.004)+sunColor*.7*pow(tex.r,3.);
 if(kind==3.)col=col*vec3(.84,.72,1.2)+vec3(.035,.01,.1);
 float waterline=texture2D(foam,vec2(wp.x*.3+wp.z*.24,wp.y*.45-t*.27)).r;
 col+=vec3(1.,.98,.9)*smoothstep(.42,.93,waterline)*exp(-sq((wp.y-.05)*4.31))*.37;
 gl_FragColor=vec4(mix(col,haze,smoothstep(9.,51.,distance(wp,cameraPosition))*.71),1.);
}`
const palettes=[
 [[.005,.054,.088],[.01,.46,.38],[.39,.37,-.83],[1,.79,.42],[.54,.64,.7],.254],
 [[.004,.104,.214],[.025,.54,.73],[-.01,.23,-.96],[.71,1.,.94],[.45,.79,.95],.252],
 [[.34,.036,.002],[1.,.49,.005],[-.32,.12,-.94],[1.,.79,.136],[1.,.51,.14],.303],
 [[.046,.012,.126],[.38,.107,.72],[.33,.32,-.89],[1.,.81,1.],[.66,.43,.92],.237]
]
function mesh(parent,geom,mat){
 const m=new T.Mesh(geom,mat);m.frustumCulled=false;parent.add(m);return m
}
export function makeOcean(maps,boat,shared){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.045,280)
 const u={t:shared.time,highcloud:shared.highcloud,foam:shared.foam,rapids:shared.rapids}
 const V=(...a)=>new T.Vector3(...a)
 const mirror=new T.WebGLRenderTarget(512,288,{depthBuffer:true,depthTexture:new T.DepthTexture(512,288)})
 const eye=new T.PerspectiveCamera(),dir=V()
 const plane=new T.Plane(),clip=new T.Vector4(),corner=new T.Vector4()
 const clear=new T.Color()
 u.objects={value:mirror.texture};u.objectDepth={value:mirror.depthTexture}
 u.reflectedView={value:new T.Matrix4()};u.fromReflection={value:new T.Matrix4()}
 for(const [k,v] of Object.entries({amp:1,tempo:1,kind:0,progress:0,lift:.25,lip:0,ratio:1,gate:0,age:0,rush:0,
   hull:V(),sun:V(),deep:V(),scatter:V(),sunColor:V(),haze:V(),travel:new T.Vector2(),sky:maps.squall,stone:maps.shard,
   swells:waves.map(v=>new T.Vector4(...v)),beacons:[V(),V(),V()],shoals:Array.from({length:6},()=>V())}))u[k]={value:v}
 const shader=(vertexShader,fragmentShader,opts={})=>new T.ShaderMaterial({uniforms:u,vertexShader,fragmentShader,...opts})
 const sky=mesh(scene,new T.SphereGeometry(180,48,25),shader(simple,surface+`
 void main(){
   vec3 ray=normalize(wp-cameraPosition);
   float cut=aperture(ray);
   vec3 light=env(ray);
   if(cut>.998)discard;
   gl_FragColor=vec4(light,1.-cut);
 }`,{side:T.BackSide,depthWrite:false,transparent:true}))
 sky.renderOrder=-9
 // Increase sampling density in the foreground where wakes and hull meet.
 const geom=new T.PlaneGeometry(1,1,218,272),pos=geom.attributes.position
 for(let i=0;i<pos.count;i++){
    const q=geom.attributes.uv.getX(i)*2-1,d=geom.attributes.uv.getY(i)
    const distance=4.9-17*d-67*d**4
    pos.setXYZ(i,q*(9+Math.max(0,-distance)*1.82),0,distance)
 }
 const sea=mesh(scene,geom,shader(waterVertex,waterFragment,{side:T.DoubleSide,transparent:true,forceSinglePass:true}))
 sea.renderOrder=-7
 const granite=new T.CylinderGeometry(.46,1.08,1,10,7,false)
 const rocks=new T.InstancedMesh(granite,shader(coastVert,coastFrag,{side:T.DoubleSide}),156)
 rocks.frustumCulled=false;scene.add(rocks)
 const pose=new T.Object3D()
 const marks=Array.from({length:3},()=>newRose(scene,maps.compass,u.t,u.kind))
 // A full-size gilt opening at the edge of each sea, looking back into the hall.
 const goldFrame=mesh(scene,new T.PlaneGeometry(14.64,9.24),new T.ShaderMaterial({
   uniforms:{storm:shared.storm,gate:u.gate,rapids:shared.rapids,t:u.t,waterColor:u.scatter},vertexShader:simple,transparent:true,side:T.DoubleSide,
   fragmentShader:`varying vec2 st;uniform float gate,t;uniform vec3 waterColor;uniform sampler2D storm,rapids;
    void main(){
      vec4 c=texture2D(storm,st);
      if(c.a<.5||(abs(st.x-.5)<.415&&abs(st.y-.5)<.367))discard;
      vec3 trim=c.rgb*vec3(1.24,1.09,1.1);
      if(st.y<.149){
        vec3 stream=texture2D(rapids,vec2(st.x*4.63,st.y*1.38+t*.61)).rgb;
        float plume=(1.-smoothstep(.079,.21,abs(st.x-.5)+.055*(stream.r-.42)))*smoothstep(.021,.111,st.y+.034*stream.r);
        trim=mix(trim,mix(waterColor,vec3(.99),stream.r*.94),plume);
      }
      gl_FragColor=vec4(trim,gate);
    }`
 }))
 goldFrame.position.set(0,3.23,-52);goldFrame.renderOrder=-6
 scene.add(boat)
 const sail=boat.getObjectByName('Canvas')
 u.spindrift=shared.spindrift
 const spray=bowSpray(scene,u,shared.spray,shared.scale)
 u.spray=shared.spray;u.scale=shared.scale
 const drops=new T.BufferGeometry()
 let stream=9247
 const seeds=Float32Array.from({length:3*4760},()=>((stream=Math.imul(stream,1664525)+1013904223>>>0)/4294967296))
 drops.setAttribute('position',new T.BufferAttribute(seeds,3))
 const sprayCloud=new T.Points(drops,shader(crestVertex,crestFragment,{transparent:true,depthWrite:false}))
 sprayCloud.frustumCulled=false;sprayCloud.renderOrder=6
 scene.add(sprayCloud)
 // Render only solids into a small transparent target. No second
 // sky, foam, spray or water pass. The normal camera stays on layer 0.
 for(const object of [rocks,boat,...marks])object.traverse(child=>child.layers.enable(1))
 function reflect(gl){
    eye.copy(camera);eye.layers.set(1)
    eye.position.y=-camera.position.y
    camera.getWorldDirection(dir);dir.y*=-1
    eye.up.set(0,1,0).applyQuaternion(camera.quaternion);eye.up.y*=-1
    eye.lookAt(dir.add(eye.position))
    eye.updateMatrixWorld()
    // Clip submerged rock faces with the reflected near plane. Allow
    // for the hull dropping below mean sea level in a trough.
    plane.normal.set(0,1,0);plane.constant=.051-Math.min(0,boat.position.y)
    plane.applyMatrix4(eye.matrixWorldInverse)
    const n=plane.normal
    clip.set(n.x,n.y,n.z,plane.constant)
    corner.set(Math.sign(n.x),Math.sign(n.y),1,1).applyMatrix4(camera.projectionMatrixInverse)
    clip.multiplyScalar(2/clip.dot(corner))
    const e=eye.projectionMatrix.elements
    e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w
    u.reflectedView.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    u.fromReflection.value.copy(u.reflectedView.value).invert()
    gl.getClearColor(clear)
    const alpha=gl.getClearAlpha()
    gl.setClearColor(0,0);gl.setRenderTarget(mirror)
    gl.render(scene,eye)
    gl.setClearColor(clear,alpha);gl.setRenderTarget(null)
 }
 function resize(w){
    u.ratio.value=w;camera.aspect=w;camera.updateProjectionMatrix()
    const {x,y}=shared.viewport.value
    mirror.setSize(Math.max(1,Math.round(.4*x)),Math.max(1,Math.round(.4*y)))
 }
 function update(s){
    const o=s.ocean,t=s.time,l=o.level,m=passages[l],color=palettes[l],d=o.d
    const entering=s.state==='rise',r=entering?s.rising/RISE:1
    const leaving=s.state==='sail'
    const gate=leaving?1:s.exitBlend
    u.hull.value.set(o.x,o.y,-d);u.travel.value.set(o.v,o.speed)
    u.sky.value=maps[m.sky];u.stone.value=l===1?maps.ice:maps.shard
    u.amp.value=m.amplitude;u.tempo.value=m.tempo;u.kind.value=l
    for(const [j,k] of ['deep','scatter','sun','sunColor','haze'].entries())u[k].value.fromArray(color[j])
    u.progress.value=d
    u.age.value=o.age;u.rush.value=clamp(o.boost)
    // A brief response in the overhead light as a compass rose is collected.
    u.lip.value=Math.max(...o.pickups.map(p=>p.got?Math.sin(Math.PI*clamp((t-p.time)/1.63)):0))
    u.lift.value=color[5];u.sun.value.normalize()
    u.gate.value=gate;goldFrame.visible=gate>0;sea.position.z=-d
    const narrow=smooth(1.32,.58,camera.aspect)
    const swivel=.33*Math.sin(t*.42)+.14*o.v
    const x=mix(o.x*.86+swivel,o.x,gate)
    const eyeY=mix(1.36+.16*o.y+narrow*.33+.047*Math.sin(t*2.92),1.78,gate)
    camera.position.set(x,eyeY,-d+mix(3.28+narrow*.88,3.65,gate))
    camera.lookAt(mix(o.x*.91+.2*o.v,o.x,gate),mix(.52+narrow*.08+.06*o.y,.21,gate),-d-mix(3.8,1.48,gate))
    camera.fov=mix(53+16*narrow+3.4*clamp(o.boost),56+15*narrow,gate)
    camera.rotateZ((-.018*o.v+.01*Math.sin(t*1.9)+o.hit*.02*Math.sin(t*27.))*(1-gate))
    if(leaving)camera.position.z-=2.84*smooth(-.045,.35,s.elapsed)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    sky.position.copy(camera.position)
    boat.position.set(o.x,o.y,-d)
    boat.rotation.set(o.pitch,Math.PI/2-o.yaw,o.roll,'YXZ')
    boat.scale.setScalar(1.08);boat.visible=r>=.79&&!leaving
    sail.rotation.y=-.81+.14*Math.sin(t*1.4)+.09*o.v+.72*o.brake
    let count=0
    const place=(x,z,r,height,spin,lean)=>{
      pose.position.set(x,height*.34-.19,z)
      pose.scale.set(r,height,r*.96);pose.rotation.set(lean*.84,spin,lean)
      pose.updateMatrix();rocks.setMatrixAt(count++,pose.matrix)
    }
    o.rocks.forEach(({x,d,r},i)=>{
      const p=l===1?.25*Math.sin(t*.9+i*2):0
      u.shoals.value[i].set(x,-d,r)
      place(x,-d,r,1.32*r+p+(.13*Math.cos(i*3.8)),i*.52,.19*Math.sin(i))
      place(x-.31*r,.32*r-d,.62*r,.74*r,i*.83,-.216)
    })
    for(let j=0;j<32;j++){
      if((l===2&&j%3!==0)||(l===3&&j%4!==0&&j%5!==0)||(l===0&&(j%7===5||j%3===0)))continue
      const dir=j%2===0?-1:1
      const x=dir*(8.23+1.55*Math.sin(18.07*j+l*2.4))
      const h=[1.45,2.78,.84,1.7][l]*(1.28+.81*Math.cos(8*j+l))
      const z=-1.37*j+1.47*Math.sin(j*13.1+l)
      const radius=1.79+.28*Math.cos(j*2.7)
      place(x,z,radius,h,j*1.72,-.23*dir)
      place(x+dir*1.13,z+1.54,radius,1.66*h,j*.59,.19*dir)
      place(x-.8*dir,z-.74,.84*radius,.61*h,j*.84,-.31*dir)
    }
    rocks.count=count;rocks.instanceMatrix.needsUpdate=true
    marks.forEach((a,i)=>{
      const c=o.pickups[i]
      const visible=moveRose(a,c,t,i,waveAt(l,c.x,c.d,t,o.age)*.86+.812,.98)
      u.beacons.value[i].set(c.x,-c.d,visible)
    })
    const y=waveAt(l,o.x+.23*Math.sin(o.yaw),d+.23*Math.cos(o.yaw),t,o.age)
    const strike=Math.abs(o.roll)*1.8+Math.max(0,y-o.y)*2.4+s.splash
    const colour=l===2?[1,.832,.327]:l===3?[.946,.844,1.]:[.9,.981,1.]
    const transom=waveAt(l,o.x-.485*Math.sin(o.yaw),d-.485*Math.cos(o.yaw),t,o.age)
    spray(o,y,o.yaw,strike,colour,(leaving?0:smooth(.76,.91,r))*clamp(o.speed/4.23,.54,1.21),transom)
 }
 return {scene,camera,resize,update,boat,reflect}
}
