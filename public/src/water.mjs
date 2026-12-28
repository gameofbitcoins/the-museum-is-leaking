import * as T from '../vendor/three.module.js'
import {W,H,DX,C,PAINT_H,world,local,clamp,mix,smooth} from './physics.mjs'
import {spill} from './breakers.mjs'

// Geometry below samples the actual fluid state. Surface detail and spray use
// the ImageGen water textures so the small eddies remain visible at 1x.
const vertex=`
varying vec2 vUv;
varying vec3 world;
void main(){
  vUv=uv;
  world=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
const common=`
varying vec2 vUv;
varying vec3 world;
uniform sampler2D foam, rapids, mirror;
uniform float time,flow,mode,surge;
uniform vec3 tint;
vec3 medium(vec3 c){
 if(mode<.5)return c;
 float l=dot(c,vec3(.26,.59,.15));
 if(mode<1.5) return mix(c,vec3(.034,.145,.34)+vec3(.75,1.49,1.58)*l,.72);
 if(mode<2.5){
   vec3 gold=mix(vec3(.24,.035,.009),vec3(1.,.47,.021),smoothstep(.056,.52,l));
   return mix(gold,vec3(1.,.94,.52),smoothstep(.47,.94,l));
 }
 return mix(vec3(.062,.022,.21)+vec3(.53,.36,1.1)*l,vec3(1.,.92,1.),smoothstep(.33,.98,l));
}
uniform mat4 mirrorVP;
uniform vec3 impact,boat;
uniform vec2 speed;
uniform float hit;
vec3 reflection(vec2 distort){
 vec4 p=mirrorVP*vec4(world.x,0.,world.z,1.);
 return texture2D(mirror,clamp(.5+.5*p.xy/p.w+distort,.002,.998)).rgb;
}
vec3 finish(vec3 col){
 return clamp(col,vec3(0.),vec3(1.));
}
float sq(float x){return x*x;}
float white(vec2 p){
 return texture2D(foam,p).r;
}
`
// The pool covers the entire room. Every vertex carries depth, velocity and
// four depth-normalised pigment concentrations from the conservative solver.
// Move visual displacement to the vertex stage. Use the same 128² fluid
// samples and breaker shape as the CPU buoyancy calculation in basin.mjs.
const bedVert=`
attribute vec3 fluid;
attribute vec4 pigment;
attribute vec2 rimDepth;
varying vec2 bank;
varying vec3 field,world;
varying vec2 vUv;
varying vec4 parts;
uniform vec3 jets[4];
uniform vec2 fronts[4];
uniform float time;
void main(){
 vUv=uv;field=fluid;bank=rimDepth;parts=pigment;
 world=position;
 float h=fluid.x;
 vec2 centre=world.xz-vec2(0.,8.6);
 int j=abs(centre.x)>abs(centre.y)?(centre.x<0.?1:3):(centre.y<0.?0:2);
 vec2 v=world.xz-jets[j].xz;
 if(j==1)v=vec2(-v.y,v.x);
 if(j==2)v=-v;
 if(j==3)v=vec2(v.y,-v.x);
 float x=v.x-.103;
 float z=v.y-1.31+.153*x*x-.24*sin(time*3.6)+.09*sin(v.x*6.+time*3.);
 float ridge=(.365+.146*sin(x*7.+time*3.1)+.071*sin(x*13.-time*4.1))*jets[j].y*exp(-x*x*.36-10.2*z*z);
 if(h<=.01||abs(x)>3.6||abs(z)>1.1)ridge=0.;
 ridge*=.55+.23*fronts[j].y;
 float knuckle=sin(x*8.3-time*5.1);
 float toe=v.y-.34+.13*x*x+.106*knuckle;
 if(h>.01&&abs(x)<=3.6&&abs(toe)<.71)
    ridge+=jets[j].y*(.155+.064*knuckle+.067*fronts[j].y)*exp(-.69*x*x-17.*toe*toe);
 float ring=v.y+.114*x*x-fronts[j].x-.064*knuckle;
 if(h>.01&&abs(x)<=3.6&&abs(ring)<.78)
    ridge+=.209*fronts[j].y*exp(-.44*x*x-14.*ring*ring);
 if(j==2)ridge*=.59;
 float c=uv.x*127.,row=(1.-uv.y)*127.+c/128.;
 float chop=.016*sin(c*.69+row*.31+time*4.7)+.009*sin(row*.79-time*5.7+c*.39);
 vec2 w=centre-vec2(4.52,-.18);
 float funnel=exp(-1.68*dot(w,w));
 world.y=.009+(.204*(1.-exp(-h*4.2))+chop*(1.-.5*parts.z)+ridge)*smoothstep(.0,.14,h)*(1.-.94*funnel);
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
// Rough reflection of the illuminated gilt rail in the wet boards and
// shallow wash. Work in the nearest wall's basis, with the viewing ray
// taking the same path in both materials at the feathered waterline.
export const pictureLight=`
vec3 gilding(vec2 p,float ripple,float roughness){
 vec2 wall=p-vec2(0.,8.6),eye=cameraPosition.xz-vec2(0.,8.6);
 if(abs(wall.x)>abs(wall.y)){wall=vec2(wall.y,-wall.x);eye=vec2(eye.y,-eye.x);}
 if(wall.y>0.){wall=-wall;eye=-eye;}
 wall.y+=9.;eye.y+=9.;
 float wet=(1.-smoothstep(2.66,4.08,abs(wall.x)))*(1.-smoothstep(2.54,4.26,wall.y));
 if(wet<=.001)return vec3(0.);
 vec2 ray=eye-wall;
 float dist=max(.01,length(ray));
 ray/=dist;
 float angle=abs(ray.y);
 vec2 plank=vec2(dot(wall,vec2(-ray.y,ray.x)),dot(wall,ray));
 float grain=texture2D(foam,plank*vec2(.43,2.83)+vec2(.0,ripple*.065)).r;
 float broken=.32*(ripple-.29)+.21*(roughness-.37)+.13*(grain-.32);
 float light=0.;
 for(int j=0;j<2;j++){
   vec2 v=wall-vec2(j==0?-1.24:.47,.51);
   float a=dot(v,ray);
   float b=dot(v,vec2(-ray.y,ray.x))+broken;
   float profile=.24*exp(-10.*b*b)+1.34*exp(-165.*b*b);
   float error=(a*cameraPosition.y-dist*1.53)/(1.53+cameraPosition.y);
   light+=profile*exp(-.59*error*error)*smoothstep(.08,.88,a);
 }
 float gleam=wet*light*smoothstep(.26,.68,angle)*(.27+1.26*grain+.38*roughness);
 return vec3(1.,.55,.19)*gleam+vec3(1.,.87,.55)*gleam*gleam*.58;
}
`
const bedFrag=common+pictureLight+`
uniform sampler2D spindrift;
varying vec2 bank;
varying vec3 field;
varying vec4 parts;
uniform vec3 statue;
uniform vec3 jets[4];
uniform vec2 fronts[4];
uniform vec2 course;
uniform float afloat;
uniform float chart,guide;
vec3 drop(int i,vec2 p){
 vec2 a=p-jets[i].xz;
 if(i==1)a=vec2(-a.y,a.x);
 if(i==2)a=-a;
 if(i==3)a=vec2(a.y,-a.x);
 return vec3(a,jets[i].y);
}
void main(){
 if(max(field.x,bank.y)<.0015)discard;
 float depth=field.x;
 vec2 p=world.xz;
 vec2 rel=p-vec2(0.,8.6);
 int i=abs(rel.x)>abs(rel.y)?(rel.x<0.?1:3):(rel.y<0.?0:2);
 vec3 local=drop(i,p);
 vec2 outfall=local.xy;
 float r=length(outfall*vec2(1.,.75)),speed2=length(field.yz);
 float ring=exp(-sq(r*.75))*local.z;
 vec2 drift=normalize(field.yz+vec2(.001,.004));
 vec2 q=p*vec2(.38,.33);
 float t=time*mix(.65,.37,parts.z);
 vec2 core=p-vec2(4.52,8.42);
 float radial=length(core);
 float spin=exp(-.37*radial*radial)*parts.w;
 float ang=-spin*(3.1+.57*sin(time*2.))-.25*spin;
 q+=spin*mat2(cos(ang),sin(ang),-sin(ang),cos(ang))*core*.72;
 // Surface motion is aligned with the local momentum, including backwash.
 vec2 uv1=q-drift*fract(t)*.53;
 vec2 uv2=q-drift*fract(t+.5)*.53+vec2(.43,.14);
 float f=abs(fract(t)*2.-1.);
 vec3 tex=mix(texture2D(foam,uv1).rgb,texture2D(foam,uv2).rgb,f);
 float high=white(q*2.32-vec2(time*.074,time*.36));
 float swell=white(q*.67-vec2(-.03,.13)*time);
 vec2 wrinkle=vec2(tex.r+high*.32,tex.g*.8+swell*.48)-vec2(.36,.57);
 vec2 dd=vec2(dFdx(world.y),dFdy(world.y));
 float restless=clamp(speed2*.48+ring*.72,0.,1.);
 vec2 offset=wrinkle*vec2(.019,.046)*(.56+.53*restless)+clamp(dd*.57,-.023,.023);
 vec3 reflected=reflection(offset);
 vec3 view=normalize(cameraPosition-world);
 float fresnel=pow(1.-abs(view.y),3.);
 float moving=clamp(speed2*.38,0.,1.);
 float g=clamp(.16+tex.r*.42+ring*.25+swell*.32+moving*.28,.0,1.);
 // Streaks of wet oil remain visible inside partially mixed cells. These
 // high-frequency variations affect radiance only, never the fluid state.
 vec4 ink=max(parts,vec4(0.));
 float blend=1.-dot(ink,ink);
 float streak=clamp(.48*high+.52*tex.r-.31,-.3,.49);
 ink*=exp(vec4(streak,-streak,-streak*.77,streak*.46)*blend*8.);
 ink/=max(.0001,dot(ink,vec4(1.)));
 vec3 sea=mix(vec3(.002,.063,.094),vec3(.076,.536,.545),g);
 vec3 ice=mix(vec3(.004,.15,.35),vec3(.41,.872,.99),g);
 vec3 gold=mix(vec3(.39,.066,.005),vec3(1.,.65,.068),g);
 vec3 moon=mix(vec3(.078,.021,.233),vec3(.644,.307,.986),g);
 vec3 col=ink.x*sea+ink.y*ice+ink.z*gold+ink.w*moon;
 vec3 hot=vec3(1.,.84,.28)*ink.z+vec3(.92,.7,1.)*ink.w+vec3(.74,1.,1.)*(ink.x+ink.y);
 col+=ink.z*vec3(.51,.29,.05)*smoothstep(.3,.86,tex.r+high*.41);
 // Calm patches resolve the mouldings and lamp reflections. Only the
 // hottest parts of the reflected image should bloom across a ripple.
 vec3 highlight=max(reflected-.39,0.);
 col=mix(col*(.78+.18*restless),reflected,.23+.48*fresnel);
 col+=highlight*highlight*(1.05+.68*swell);
 vec2 delta=p-boat.xz;
 float alongside=length(delta*vec2(1.05,1.3));
 float contact=1.-smoothstep(.09,.59,alongside);
 vec2 track=vec2(dot(delta,vec2(-course.y,course.x)),dot(delta,course));
 float wake=exp(-6.*abs(abs(track.x)+.31*track.y-.204))*smoothstep(0.,.32,-track.y)*smoothstep(-2.6,-.6,track.y);
 float crest=outfall.y+.153*sq(outfall.x-.103)-1.31-.24*sin(time*3.6)+.09*sin(outfall.x*6.+time*3.);
 float tongue=exp(-sq((outfall.x-.103)*.48))*local.z;
 float roll=exp(-sq(crest*2.62))*tongue*(.65+.31*fronts[i].y);
 float tail=exp(-sq((crest-.49)*1.54))*tongue;
 float ridge=exp(-sq((outfall.y+.49*outfall.x-1.28-.18*swell-.117*sin(4.*time))*6.12))*exp(-sq((outfall.x+.35)*.52))*local.z;
 vec3 breakwater=texture2D(rapids,vec2(outfall.x*.44+high*.074,1.-outfall.y*.59+time*.84)).rgb;
 vec3 face=breakwater*vec3(.68,.89,.94)+vec3(.016,.128,.149);
 col=mix(col,mix(face,col+.24*hot*breakwater.r,1.-ink.x),clamp(.91*roll+.47*tail,0.,1.));
 float froth=ring*.12+moving*.033+roll*(.09+tex.r*.16)+ridge*(.21+.41*tex.r)+tail*(tex.r*.42+.06);
 // A ruffled standing line under the curtain and a separate curling
 // tongue carried outward by each arriving surge. Leave water between.
 float cap=0.,shade=0.;
 if(abs(outfall.x)<2.86&&abs(outfall.y)<3.42){
    float x=outfall.x-.103;
    float knuckle=sin(x*8.3-time*5.1);
    float billow=.153*(high-.29)+.117*(tex.r-.28);
    float toe=outfall.y-.34+.13*x*x+.106*knuckle+billow;
    float front=outfall.y+.114*x*x-fronts[i].x-.064*knuckle+billow;
    float lip=crest+billow-.044;
    float crossFlow=x*.52-.26*time;
    // Fold the same ImageGen foam along three distinct, moving crests.
    // The aerated cap casts a blue shadow on the water just below it.
    float swash=texture2D(spindrift,vec2(clamp(.38-1.11*toe,.001,.999),crossFlow)).r;
    float tuft=texture2D(spindrift,vec2(clamp(.38-1.36*front,.001,.999),crossFlow*1.4)).r;
    float spume=texture2D(spindrift,vec2(clamp(.38-1.08*lip,.001,.999),.64*x+.39*time)).r;
    float splashLine=exp(-.57*x*x)*local.z;
    float wash=fronts[i].y*exp(-.39*x*x);
    float rim=tongue*(.79+.21*sin(x*7.+time*3.1));
    cap=max(swash*splashLine,max(wash*tuft,rim*spume));
    shade=max(splashLine*exp(-sq((toe-.21)*5.4)),max(wash*exp(-sq((front-.18)*6.)),rim*exp(-sq((lip-.23)*5.))));
    float clumps=.32+.44*high+.38*tex.r;
    froth+=cap*1.12+clumps*(splashLine*exp(-sq(toe*5.1))+.76*wash*exp(-sq(front*6.))+.78*rim*exp(-sq(lip*5.1)));
    col*=1.-shade*mix(vec3(.65,.48,.39),vec3(.26,.57,.63),ink.z);
    col+=hot*(.14*cap+.092*ring*high);
 }
 float broken=white(p*vec2(.8,.53)-vec2(.042,.39)*time);
 float shore=1.-smoothstep(.014,.127,bank.x);
 float ebb=.53*swell+.27*high+.2*broken-.316;
 float upper=mix(depth,bank.y,.54)*(.89+1.64*ebb);
 float edgeDepth=mix(depth,upper,shore);
 float laceLine=1.-smoothstep(.035,.18,edgeDepth-swell*.039);
 froth+=.28*laceLine*smoothstep(.006,.034,edgeDepth);
 froth+=.168*shore*smoothstep(.34,.83,broken*.43+high*.63);
 froth+=.57*exp(-6.4*abs(length(p-statue.xy)-statue.z));
 float curl=sin(atan(core.y,core.x)*3.-9.*radial-time*3.4+high*2.1);
 froth+=spin*(.22+.28*curl)+.28*exp(-sq((radial-.58)*6.2));
 col*=.41+.59*smoothstep(.07,.48,radial);
 froth+=.102*surge*ink.y;
 froth*=1.-ink.z*.34;
 froth+=blend*(.13+.24*high)+.26*parts.y*parts.z;
 froth+=afloat*(.44*exp(-9.*abs(alongside-.39))+wake*(.53+1.08*high)*min(length(speed)*.8,1.)+hit*exp(-alongside));
 float lace=smoothstep(.633,1.18,tex.r*.71+high*.39+froth*.87-.15*shade);
 vec3 frothLight=mix(hot,vec3(1.),.57-ink.z*.36)*(.71+.29*high+.39*cap);
 frothLight=mix(frothLight,vec3(1.,.84,.41)+vec3(.13,.16,.37)*cap,ink.z);
 lace=max(lace,ink.z*smoothstep(.17,.59,cap+.21*high));
 col=mix(col,frothLight,lace);
 col+=gilding(p,swell,tex.r)*(.19+.42*shore)*(1.-lace);
 col+=vec3(1.,.82,.5)*(high*high*(.083+.31*tail)+cap*(.07+.23*tex.r));
 col+=vec3(1.,.91,.72)*smoothstep(.75,.96,high*.44+tex.r*.54)*.54;
 // Keel contact follows the actual yaw. Preserve the open stern reflection.
 float keel=exp(-sq(track.x*4.75)-sq((track.y-.035)*1.76));
 col*=1.-(.31*contact+.53*keel)*afloat;
 if(i==1&&guide>.001){
    float wave=fract(time*.96);
    float curl=r-.62-1.17*(1.-wave)-.11*(high-.4);
    float signal=exp(-sq(curl*10.))*sin(wave*3.14159)*smoothstep(.1,.69,outfall.y);
    col+=vec3(1.,.71,.34)*guide*signal*(.74+.9*high);
 }
 float wet=smoothstep(.006,.121,edgeDepth+(.104*high+.158*swell+.052*broken-.108)*laceLine);
 wet*=smoothstep(.0016,.024,edgeDepth);
 wet*=1.-shore*.91*(1.-smoothstep(.085,.188,edgeDepth+.219*broken+.16*ebb));
 float atRock=1.-smoothstep(statue.z,statue.z+.32,length(p-statue.xy));
 wet=max(wet,atRock);
 col*=1.-.54*atRock;
 col+=vec3(.22,.066,.36)*spin*tex.r;
 // In the current view use the four actual mass fractions, before
 // adding the fine oil streaks used in the ordinary reflected surface.
 if(chart>.001){
    vec3 mixColor=parts.x*vec3(.035,.78,.64)+parts.y*vec3(.22,.59,1.)
      +parts.z*vec3(1.,.61,.07)+parts.w*vec3(.73,.24,1.);
    col=mix(col,mixColor*(.76+.21*tex.r+.25*lace),.56*chart);
 }
 float alpha=wet*min(.98,.76+.22*lace+.07*ring+.26*roll+.14*tail);
 if(alpha<.01)discard;
 gl_FragColor=vec4(finish(col),alpha);
}
`
const fallVertex=`attribute float travel;varying float journey;`+vertex.replace('vUv=uv;','vUv=uv;journey=travel;')
const fallFrag=common+spill+`
uniform float backfall;
uniform sampler2D pic;
varying float journey;
void main(){
 vec2 uv=vUv;
 // U runs across a parcel. V increases from the painting to the impact.
 float a=uv.y,ac=uv.x-.5;
 float rate=mode==2.?.57:(mode==1.?1.29:1.);
 float born=time-journey;
 vec2 st=vec2(uv.x*1.36+.04,.29+born*rate*.46);
 float braid=white(vec2(uv.x*.49,born*.38));
 st.x+=.045*braid+.011*sin(uv.x*19.+time*3.-a*3.)+.018*a*sin(time*3.+ac*9.);
 vec3 strands=texture2D(rapids,st).rgb;
 float ripple=texture2D(rapids,vec2(st.x*2.7+time*.04,st.y*1.6)).r;
 float veil=white(vec2(st.x*1.43,.77+born*1.28));
 float n=ripple*.28+veil*.29+strands.r*.43;
 float border=abs(ac)*2.+(.42-n)*.41+(.35-braid)*.29+.061*sin(a*12.-time*14.+ac*9.);
 float cut=(1.-smoothstep(.73,1.04,border))*(1.-smoothstep(.455,.5,abs(ac)));
 float contact=smoothstep(.57,.99,a);
 float crest=1.-smoothstep(0.,.23,a);
 float edge=smoothstep(.7,.98,border);
 float foamAmt=smoothstep(.24,.76,n*.52+strands.r*.56+crest*veil*.73+contact*(.13+.34*veil)+edge*.35);
 vec3 base=mix(strands*vec3(.68,.81,.89),vec3(.022,.196,.251),.28);
 base+=vec3(.03,.154,.16)*(braid+.3*ripple);
 base*=.83+.28*braid;
 vec3 col=mix(base,vec3(.88,.976,1.)*(.75+.35*veil),foamAmt);
 col+=vec3(1.,.96,.88)*.35*smoothstep(.66,.95,ripple*.46+strands.r*.54);
 col=medium(col);
 if(mode==2.){
   float density=smoothstep(.12,.68,n*.58+strands.r*.48);
   vec3 amber=mix(vec3(.44,.091,.008),vec3(1.,.596,.075),density);
   col=mix(amber,vec3(1.,.917,.58),smoothstep(.56,.97,.68*density+.39*veil));
 }
 // Pick up the pigment of the actual mouth of the painting. As the
 // sheet accelerates, stretched strands replace the rolled edge.
 vec2 path=vec2(2.*ac,journey);
 vec3 froth=spume(mode,path,time);
 vec2 ink=vec2(outlet.x+path.x*(outlet.y+.14*max(0.,-journey)),lipY+.032+max(0.,-journey)*.86);
 ink+=vec2(.015,.031)*(vec2(ripple,veil)-.35);
 ink=clamp(ink,.035,.964);
 if(mode==0.)ink=vec2(.084,.131)+ink*vec2(.832,.738);
 vec3 paint=texture2D(pic,ink).rgb;
 float shoulder=1.-smoothstep(.03,.37,journey);
 vec3 light=brine(mode);
 col=mix(col,paint,shoulder*(.77-.24*foamAmt));
 float cream=froth.z*(.19+.66*froth.x)+.14*froth.y*shoulder;
 col=mix(col,light,clamp(cream*(mode==2.?.69:1.),0.,.92));
 col=mix(col,light,(.124*froth.y+.17*froth.x)*(.56+shoulder));
 // Thinner filaments at the torn sides of the sheet pick up warm room light.
 float threads=smoothstep(.39,.78,veil*.37+strands.r*.71+ripple*.38);
 col+=mix(light,vec3(1.,.89,.67),.44)*threads*(.073+.59*edge);
 float splash=length((world-boat)*vec3(1.,1.3,1.));
 col*=1.-.42*(1.-smoothstep(.14,.51,splash));
 float foot=world.y+.109*(ripple-.34)+.148*(veil-.33)+.037*sin(37.*ac+3.9*time);
 float fade=smoothstep(.014,.187,a+veil*.109-.035)*smoothstep(.084,.318,foot);
 col=mix(col,light,(1.-smoothstep(.22,.48,foot))*(.16+.56*veil));
 float alpha=cut*mix(.86,1.,foamAmt)*fade*smoothstep(.002,.12,flow)*backfall;
 if(alpha<.01)discard;
 gl_FragColor=vec4(finish(col),alpha);
}
`
const material=(u,frag,vert=vertex)=>new T.ShaderMaterial({uniforms:u,vertexShader:vert,fragmentShader:frag,transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true})
const K=65,N=40
export function addWater(scene,u,pictures){
 const grid=new T.PlaneGeometry((W-1)*DX,(H-1)*DX,W-1,H-1)
 grid.rotateX(-Math.PI*.5);grid.translate(0,0,C)
 const attr=(name,n)=>{
    const a=new T.BufferAttribute(new Float32Array(W*H*n),n)
    a.setUsage(T.DynamicDrawUsage);grid.setAttribute(name,a);return a
 }
 const fluid=attr('fluid',3),rimDepth=attr('rimDepth',2),pigment=attr('pigment',4)
 u.jets={value:Array.from({length:4},()=>new T.Vector3())}
 u.fronts={value:Array.from({length:4},()=>new T.Vector2())}
 u.afloat={value:0};u.course={value:new T.Vector2()};u.chart={value:0};u.guide={value:0}
 const pool=new T.Mesh(grid,material(u,bedFrag,bedVert))
 pool.renderOrder=3;pool.frustumCulled=false;scene.add(pool)
 const falls=[]
 for(let i=0;i<4;i++){
    const root=new T.Group()
    scene.add(root);const p=world(i,0,0)
    root.position.set(p.x,0,p.z);root.rotation.y=i*Math.PI*.5
    const basic=(a)=>({value:a})
    const {outlet,pic}=pictures[i].mat.uniforms
    const uniforms={...u,outlet,pic,mode:basic(i),impact:basic(new T.Vector3()),boat:basic(new T.Vector3()),speed:basic(new T.Vector2()),flow:basic(1),hit:basic(0),surge:basic(0)}
    falls.push({root,medium:uniforms.mode,update:makeFall(root,uniforms,i)})
 }

 function update(s,cam){
   const t=s.time,b=s.boat,B=s.basin
   u.chart.value=s.chart?1:0;u.guide.value=!cam.userData.touring&&s.next===1?s.hint:0
   u.boat.value.set(b.x,b.y,b.z);u.speed.value.set(b.vx,b.vz);u.course.value.set(Math.cos(b.yaw),Math.sin(b.yaw))
   u.afloat.value=+(b.stage==='surf'||b.stage==='rise')
   u.statue.value.set(B.rock.x,B.rock.z,B.rock.r)
   u.surge.value=s.leaks[1].surge;u.hit.value=s.splash
   falls[2].medium.value=B.waterOnlyGold?0:2
   for(let i=0;i<4;i++){
      const l=s.leaks[i],a=l.landing
      u.jets.value[i].set(a.x,clamp(l.impact.q*.55),a.z)
      u.fronts.value[i].set(l.impact.front,l.impact.roll)
      falls[i].update(s,l,cam)
   }
   const d=B.depth,p=B.dye
   for(let i=0;i<W*H;i++){
     let h=d[i]
     if(i>W+1&&i<W*(H-1)-1&&i%W>0&&i%W<W-1)
       h=(h*6+d[i-1]+d[i+1]+d[i-W]+d[i+W])*.1
     const c=i%W
     let near=h,far=h
     if(i>=2*W&&i<W*(H-2)&&c>1&&c<W-2){
       const a=d[i-2],b=d[i+2],f=d[i-2*W],g=d[i+2*W]
       near=Math.min(h,a,b,f,g);far=Math.max(h,a,b,f,g)
     }
     rimDepth.setXY(i,near,far)
     const h2=1/Math.max(.04,h)
     fluid.setXYZ(i,h,B.east[i]*h2,B.south[i]*h2)
     const inv=1/Math.max(.0001,d[i]),gold=p[2][i]*inv
     pigment.setXYZW(i,p[0][i]*inv,p[1][i]*inv,gold,p[3][i]*inv)
   }
   fluid.needsUpdate=rimDepth.needsUpdate=pigment.needsUpdate=true
 }
 return {pool,falls,update}
}
function makeFall(scene,u,index){
 const sheetGeo=new T.PlaneGeometry(1,1,K,N)
 sheetGeo.attributes.uv.array.forEach((v,i,uv)=>{if(i%2)uv[i]=1-v})
 const travel=new T.BufferAttribute(new Float32Array((K+1)*(N+1)),1).setUsage(T.DynamicDrawUsage)
 sheetGeo.setAttribute('travel',travel)
 u.backfall={value:0}
 const fall=new T.Mesh(sheetGeo,material(u,fallFrag,fallVertex))
 fall.renderOrder=4;fall.frustumCulled=false;scene.add(fall)
 const ps=sheetGeo.attributes.position.setUsage(T.DynamicDrawUsage)
 // Horizontal phases are constant along a column. The time-dependent
 // phases and the ballistic sheet parameters are shared by a whole row.
 const columns=Array.from({length:K+1},(_,i)=>{
    const a=i/K*2-1
    return {a,a2:a*a,width:1-a**4,p:[17,31,48,5].map(f=>[Math.sin(a*f),Math.cos(a*f)])}
 })
 const phase=new Float64Array(8)

 // Parabolic spray with separate launch times and finite lifetimes.
 const count=2760
 const spr=new T.BufferGeometry()
 const points=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
 const sizes=new T.BufferAttribute(new Float32Array(count),1).setUsage(T.DynamicDrawUsage)
 const velocity=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
 spr.setAttribute('position',points);spr.setAttribute('strength',sizes);spr.setAttribute('velocity',velocity)
 let seed=981+index*53
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const data=Array.from({length:count},(_,i)=>({t:rnd(),side:rnd()*2-1,dx:rnd()*2-1,dz:rnd(),dy:rnd(),size:rnd()**3,kind:i<1350?0:i<2110?1:i<2400?2:3}))
 const drops=new T.Points(spr,new T.ShaderMaterial({
  uniforms:u,transparent:true,depthWrite:false,
  // Project the trajectory too. A falling drop streaks down the screen,
  // while a bead at the top of its arc resolves into a bright round point.
  vertexShader:`attribute float strength;attribute vec3 velocity;uniform float scale;
  varying float lum,stretch;varying vec2 axis;
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    vec3 v=mat3(modelViewMatrix)*velocity;
    vec2 pixel=(v.xy+p.xy*v.z/max(.17,-p.z))*vec2(1.,-1.);
    float rate=length(pixel);
    axis=rate>.01?pixel/rate:vec2(0.,1.);
    stretch=1.+min(1.55,rate*.204);
    lum=strength;
    gl_PointSize=clamp(scale*strength*stretch/max(.28,-p.z),.3,13.);
    gl_Position=projectionMatrix*p;
  }`,
  fragmentShader:`uniform float mode;varying float lum,stretch;varying vec2 axis;
  void main(){
    vec2 p=gl_PointCoord-.5;
    float r=length(vec2(dot(axis,p),dot(vec2(-axis.y,axis.x),p)*stretch));
    float alpha=(1.-smoothstep(.12,.5,r))*smoothstep(.18,1.37,lum);
    vec3 rim=mode==2.?vec3(1.,.74,.21):mode==3.?vec3(.79,.66,1.):vec3(.67,.88,.98);
    gl_FragColor=vec4(mix(rim,vec3(1.,.982,.91),.71-.62*p.y),alpha);
  }`
 }))
 drops.frustumCulled=false;drops.renderOrder=10;scene.add(drops)
 const line=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
  uniforms:u,transparent:true,depthWrite:false,vertexShader:vertex,fragmentShader:common+`
  void main(){
   vec2 p=vUv;
   float b=white(vec2(p.x*.71-time*.31,p.y*.21));
   float dg=abs(p.y-(.32+.41*sq((p.x-.5)*2.)+.066*sin(time*5.)+.12*b));
   float f=(1.-smoothstep(.0,.32,dg))*smoothstep(.01,.28,p.x)*(1.-smoothstep(.72,.99,p.x));
   gl_FragColor=vec4(medium(mix(vec3(.16,.52,.55),vec3(1.),b*1.28)),f*(.55+.57*b));
  }`
 }))
 line.renderOrder=9;scene.add(line)
 // The fourteen impact veils and four boat splashes have separate draw
 // orders but share artwork. Batch each set in the same two passes.
 const pose=new T.Object3D()
 const batches=[14,4].map((size,index)=>{
    const g=new T.PlaneGeometry(1,1)
    const power=new T.InstancedBufferAttribute(new Float32Array(size),1)
    g.setAttribute('opacity',power.setUsage(T.DynamicDrawUsage))
    const mat=new T.ShaderMaterial({
      uniforms:{mode:u.mode,sprite:u.spray},
      vertexShader:`
        attribute float opacity;
        varying float power;
        varying vec2 vUv;
        void main(){
           power=opacity;
           vUv=vec2(gl_InstanceID%2==0?1.-uv.x:uv.x,uv.y);
           gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      transparent:true,depthWrite:false,
      fragmentShader:`uniform sampler2D sprite;uniform float mode;varying vec2 vUv;varying float power;
      void main(){
       float br=texture2D(sprite,vUv).r;
       vec3 col=mix(vec3(.23,.47,.56),vec3(1.,.994,.964),pow(br,.43));
       if(mode==2.)col*=vec3(1.,.78,.33);
       if(mode==3.)col*=vec3(1.,.71,1.);
       gl_FragColor=vec4(col,power*pow(br,.463)*smoothstep(.045,.128,vUv.y)*smoothstep(.0,.108,min(min(vUv.x,1.-vUv.x),1.-vUv.y)));
      }`})
    const mesh=new T.InstancedMesh(g,mat,size)
    mesh.renderOrder=index?9:5
    mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    return {mesh,power}
 })
 function update(game,s,cam){
   const t=s.time,active=game.level===index,b0=game.boat
   // The chase camera briefly looks out from behind the painting.
   // Let spray through, but keep the back of the cascade off the helm
   // until the camera has cleared the wall and turned to the next bay.
   const leaving=active&&game.returning&&game.state==='sail'&&!cam.userData.touring
   u.backfall.value=leaving?smooth(.62,1.,game.elapsed)*smooth(.46,1.52,local(index,cam.position.x,cam.position.z).z):1
   const q=local(index,b0.x,b0.z)
   const b={x:q.x,z:q.z,y:b0.y,size:active&&b0.stage!=='ocean'?b0.size:0,roll:b0.roll,stage:b0.stage}
   const rot=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-index*Math.PI*.5).multiply(cam.quaternion)
   const imp=s.impact,jet=s.stream(),pow=clamp(imp.q*.58)
   u.boat.value.set(b.x,b.y,b.z);u.impact.value.set(imp.x,pow,imp.z)
   u.surge.value=s.surge;u.flow.value=jet.q;u.hit.value=game.splash
   for(let j=0;j<=N;j++){
     const r=j/N
     // Interpolate between emitted cross sections of the time-varying stream.
     const sample=s.stream(Math.max(0,(r-.19)*1.23*jet.flight))
     let age=Math.max(0,(r-.19)/.81)*(sample.flight+.029)
     const s0=s.history[Math.floor(age*60)]||sample,s1=s.history[Math.ceil(age*60)]||sample
     const frac=age*60%1, lip=smooth(0,.2,r)
     const q0=s.point(s0,age),q1=s.point(s1,age)
     const centreX=mix(q0.x,q1.x,frac),centreY=mix(q0.y,q1.y,frac),centreZ=mix(q0.z,q1.z,frac)
     const slope=1.13*(1+age*.2)
     const dx=slope*mix(s0.width*Math.cos(s0.rot),s1.width*Math.cos(s1.rot),frac)
     const dy=slope*mix(s0.width*Math.sin(s0.rot),s1.width*Math.sin(s1.rot),frac)
     const upstream=.486*(1-lip),height=upstream/PAINT_H
     const travelTime=age-height*(1.04+.68*height)
     travel.array.fill(travelTime,j*(K+1),(j+1)*(K+1))
     const ax=centreX-upstream*Math.sin(s0.rot),ay=centreY+upstream*Math.cos(s0.rot)
     const roll=lip*(1-smooth(.071,.29,age))*(.036+.071*mix(s0.crest,s1.crest,frac))
     const a0=age*14-t*9,a1=age*35-13*t,a2=-t*3,a3=7*age-2*t
     phase[0]=Math.cos(a0);phase[1]=Math.sin(a0)
     phase[2]=.45*Math.cos(a1);phase[3]=.45*Math.sin(a1)
     phase[4]=.35*Math.cos(a2);phase[5]=.35*Math.sin(a2)
     phase[6]=Math.cos(a3);phase[7]=Math.sin(a3)
     for(let i=0;i<=K;i++){
        const {a,a2,width,p}=columns[i]
        const twist=p[0][0]*phase[0]+p[0][1]*phase[1]+p[1][0]*phase[2]+p[1][1]*phase[3]+p[2][0]*phase[4]+p[2][1]*phase[5]
        const x=ax+dx*a*(1+.089*(1-lip))+.012*twist*lip+.085*(p[3][0]*phase[6]+p[3][1]*phase[7])*a2
        const y=ay+dy*a+lip*(.009*twist+.05*width)+roll*(.27*twist-.47*a2)
        const z=centreZ+lip*(.09+.022*twist+.19*width)+.018+roll*(.67+.32*twist)*width
        ps.setXYZ(j*(K+1)+i,x,Math.max(.012,y),z)
     }
   }
   ps.needsUpdate=travel.needsUpdate=true
   for(let i=0;i<count;i++){
     const d=data[i],life=(t*(1.16+d.dy*.84)+d.t)%1,age=life*.67
     let x,y,z,strength
     if(i<461){
       // Short-lived droplets at the foot of the falling sheet. A
       // passing peak lifts these before the long travelling spray.
       const u=age*.56,surge=imp.roll*(1-smooth(.43,1.08,imp.front))
       x=imp.x+d.side*1.28+d.dx*u*1.18
       y=.18+u*(.63+d.dy*(1.29+1.25*surge)-5.76*u)
       z=imp.z+.23-.17*d.side*d.side+u*(.21+d.dz*2.24)
       velocity.setXYZ(i,d.dx*1.18,.63+d.dy*(1.29+1.25*surge)-11.52*u,.21+d.dz*2.24)
       strength=(.73+.75*surge)*pow
     }else if(d.kind===0){
       // Outward fans, separated by darker pockets at the impact.
       const vx=1.77*d.side+d.dx*2.46,vz=d.dz*3.84-.61,vy=.88+d.dy*(3.27+.69*imp.roll)
       x=imp.x+d.side*1.04+vx*age;z=imp.z+.16+vz*age
       y=.17+age*(vy-5.45*age)
       velocity.setXYZ(i,vx,vy-10.9*age,vz)
       strength=pow*(.73+.59*Math.abs(d.side))
     }else if(d.kind===1){
       const l=s.stream(age),flank=i%3===0?d.side:Math.sign(d.side)*(.73+.34*Math.abs(d.side))
       const q=s.point(l,age,flank)
       const vx=d.dx*1.47+.67*flank,vz=d.dz*1.61+.19,vy=1.77*d.dy-.74
       x=q.x+age*vx;z=q.z+age*vz;y=q.y+age*vy
       velocity.setXYZ(i,l.vx+vx,l.vy+vy-9.81*age,l.vz+vz)
       const gap=age*Math.hypot(vx,vz)
       strength=clamp(l.q*.78)*(1-(.57-.36*d.size)*smooth(.06,.74,gap))*(.78+.22*d.dz)
     }else if(d.kind===3){
       const lateral=d.side*1.43
       x=imp.x+.103+lateral+age*d.dx
       z=imp.z+mix(1.31,imp.front,imp.roll)-.18*lateral*lateral+.13*Math.sin(t*3.6)+age*(d.dz*2.13+.2)
       y=.28+age*(.7+d.dy*2.25-5.4*age);strength=pow*(.42+.79*imp.roll)*(1-.53*Math.abs(d.side))
       velocity.setXYZ(i,d.dx,.7+d.dy*2.25-10.8*age,d.dz*2.13+.2)
     }else{
       x=b.x+d.side*.3+d.dx*age;z=b.z+(d.dz-.69)*age*1.8
       y=b.y+.03+age*(d.dy*(1.3+(active?game.splash:0)*4)-5*age);strength=b.size*.74+(active?game.splash:0)*.5
       velocity.setXYZ(i,d.dx,d.dy*(1.3+(active?game.splash:0)*4)-10*age,(d.dz-.69)*1.8)
     }
     points.setXYZ(i,x,y,z);sizes.setX(i,y<.06?0:(.37+d.size*2.36)*strength*(1-life**3))
   }
   points.needsUpdate=sizes.needsUpdate=velocity.needsUpdate=true
   line.position.set(b.x,b.y-.026,b.z+.142);line.quaternion.copy(rot)
   line.rotateZ(b.roll);line.scale.set(1.36*b.size,.19*b.size,1);line.visible=active&&(b.stage==='lip'||b.stage==='fall')
   batches[1].mesh.visible=b.size>.001
   const m=pose
   for(let i=0;i<(b.size>.001?18:14);i++){
      const w=i<14,crest=i>=8&&w,phase=(t*(w?1.34+(i%4)*.164:2.9)+i*.628)%1
      const lift=Math.sin(Math.PI*phase),shift=Math.sin(24*i)
      const size=(crest?.79+.39*imp.roll:w?1.2+.21*(i%5):.65+(active?game.splash:0)*1.45)*(.61+phase*.66)
      const x=shift*(1.04+.27*phase)
      const stand=1.31-.153*x*x+.24*Math.sin(t*3.6)-.09*Math.sin((x+.103)*6+t*3)
      const front=imp.front-.114*x*x+.064*Math.sin(x*8.3-5.1*t)
      const along=crest?(i%2?front:stand)+phase*.18:.18+.43*phase-.11*x*x
      m.position.set(w?imp.x+.103+x:b.x+Math.sin(23*i)*.24,crest?.23:w?.091:b.y-.043,(w?imp.z+along:b.z+.028+(i%3)*.185))
      m.quaternion.copy(rot);m.rotateZ(w?-.47*shift*phase:.3*Math.sin(i*2+phase))
      const height=size*(crest?.51:w?.43+.25*lift:.55)
      m.scale.set(size,height,1)
      m.translateY(height*(w?.4:.38))
      const cover=w&&Math.hypot(m.position.x-b.x,m.position.z-b.z)<1.34&&b.y<1.3
      m.updateMatrix()
      const {mesh,power}=batches[w?0:1],j=w?i:i-14
      mesh.setMatrixAt(j,m.matrix)
      const plume=(s.level===2?.64:s.level===1?.83:1)*(crest?(i%2?imp.roll*.95:.81):(.62+.36*imp.roll))
      const alpha=(active&&game.returning&&game.elapsed<.95?.44:1)*(cover?.42:1)*lift*(w?plume*pow:(.64*(active?game.splash:0)+.23)*b.size)
      power.setX(j,alpha)
   }
   for(const {mesh,power} of batches){
      if(mesh.visible)power.needsUpdate=mesh.instanceMatrix.needsUpdate=true
   }
 }
 return update
}
