import * as T from '../vendor/three.module.js'
import {sampleKeel} from './passage.mjs'
import {clamp} from './basin.mjs'

// Both rivers and seascapes displace their own water mesh. The bow and
// stern waves originate at different points along the recorded trajectory.
export const wakeVertex=`
uniform float trail[11];
uniform float advance;
uniform float drive;
varying float path,breakup;
float keel(float aft){
   float u=clamp(aft/.46,0.,9.999);
   int j=int(u);
   float f=fract(u);
   float a=trail[j],b=trail[j+1];
   float l=(b-trail[max(0,j-1)])*.5;
   float r=(trail[min(10,j+2)]-a)*.5;
   float curve=mix(a,b,f*f*(3.-2.*f))+f*(1.-f)*mix(l,-r,f);
   return mix(-advance*aft,curve,smoothstep(.0,.96,aft));
}
float ridge(vec2 delta,float clock){
   path=keel(delta.y);
   float s=delta.y;
   float x=delta.x-path;
   // Small wavelets travel along each shoulder. Displace the crest
   // and its foam together so a crosswise view never sees a straight cut.
   breakup=0.;
   if(s<-.4||s>3.9||abs(x)>2.26)return 0.;
   float side=smoothstep(-.16,.16,x)*2.-1.;
   float beat=sin(7.9*s-9.71*clock+side*2.16);
   breakup=smoothstep(.01,.77,s)*(.042*beat+.023*sin(14.6*s-13.1*clock+side*.87));
   float v=abs(x)-.226-s*.415-breakup;
   float w=abs(x)-.071-s*.282;
   float envelope=drive*smoothstep(-.4,.1,s)*(1.-smoothstep(.39,3.9,s));
   float edge=1.+clamp(advance*.38,-.32,.32)*(2.*smoothstep(-.12,.12,x)-1.);
   return envelope*((.061+.014*beat)*edge*exp(-76.*v*v)-.024*exp(-48.*(v+.154)*(v+.154))
     +.033*smoothstep(.18,.64,s)*exp(-96.*w*w));
}
`
export const wakeFragment=`
uniform sampler2D spindrift;
uniform float drive,advance;
varying float path,breakup;
vec3 wakeColour(vec3 water,vec2 delta,float clock,float fleck,vec3 fizz,float impulse){
   float s=delta.y;
   float x=delta.x-path;
   float reach=abs(x);
   if(s<-.68||s>4.62||reach>2.72)return water;
   float body=length(vec2(x,.416*s));
   float shade=1.-smoothstep(.08,.337,body);
   float rumple=fleck-.353;
   float live=drive*(1.-smoothstep(1.24,4.46,s))*(1.-smoothstep(2.34,2.71,reach));
   float side=smoothstep(-.08,.08,x)*2.-1.;
   float k=reach-.226-.415*s-breakup;
   float ripple=.024*sin(8.*s-clock*5.6+side*1.72)+rumple*.21;
   float pool=1.-smoothstep(.27,.6,abs(s-.06));
   float t=clock*1.26+.43*side-s*.86;
   float u=k+ripple*(.35+.81*smoothstep(.0,1.,s));
   float v=u*(1.42-.45*smoothstep(.4,2.,s));
   float front=smoothstep(-.43,.02,s);
   float aft=smoothstep(.26,.67,s);
   // Sample the sharp edge on the outside of each crest. Its broken
   // tendrils trail inward into the darker wake, leaving a strip of clear water.
   float bow=texture2D(spindrift,vec2(clamp(.39-v,.0,1.),t)).r;
   float second=reach-.071-s*.282-.42*ripple;
   float fan=texture2D(spindrift,vec2(clamp(.39-1.83*second,0.,1.),1.37*t+.26*side)).r;
   float grain=texture2D(spindrift,vec2(clamp(.46+v*.72,0.,1.),t*2.61+side)).r;
   // Pressure moves to the outside shoulder in a turn. Two separate
   // ribbons shear off the bow and stern along the recorded keel.
   float load=1.+clamp(advance*.41,-.32,.32)*side*(1.-smoothstep(.34,1.85,s));
   float pieces=smoothstep(.15,.67,fleck+.136*sin(t*6.3+side*.79)+.29*grain);
   float lip=exp(-108.*u*u)*(.033+.25*fleck);
   float streak=(bow*(.68+.58*pieces)+lip)*load;
   streak+=.24*grain*smoothstep(.27,.61,fleck)*exp(-36.*(u-.115)*(u-.115));
   float echo=fan*(.47+.82*pieces)*aft;
   float wash=1.-smoothstep(.022,.114,abs(body-.207-rumple*.047));
   float churn=wash*pool*(.28+fleck+impulse*.56);
   float spray=(streak+echo+grain*.16)*front*(.42+fleck*.98+grain*.36);
   float channel=exp(-x*x*13.)*smoothstep(.16,.58,s)*(1.-smoothstep(.68,2.41,s));
   float trough=exp(-46.*(u+.151)*(u+.151))*front;
   float shadows=.61*shade+.43*channel+.33*live*trough;
   water*=1.-min(.73,shadows);
   water+=fizz*vec3(.036,.072,.112)*live*trough;
   float lacquer=exp(-38.*(x+.177*rumple)*(x+.177*rumple)-8.*(s-.61)*(s-.61));
   water+=vec3(.41,.048,.013)*lacquer*smoothstep(.18,.61,fleck+.11);
   float contact=exp(-146.*(body-.198)*(body-.198))*smoothstep(.16,.69,fleck+.13);
   float filaments=texture2D(spindrift,vec2(clamp(.52+.37*u,.015,.985),1.7*t-.78*reach)).r;
   float foam=live*(churn*.69+spray+.32*contact)*(.76+.21*pieces+.35*filaments);
   vec3 top=fizz*(.83+.26*fleck+.14*pieces+.17*filaments);
   float cover=1.-exp2(-1.64*foam);
   return mix(water,top,cover)+fizz*.17*cover*filaments;
}
`

// One draw call. Large grains carry the ImageGen spray plate, smaller
// droplets follow independent trajectories from the two bow shoulders.
export function bowSpray(parent,u,art,scale){
 const trail=u.trail={value:new Float32Array(11)}
 u.advance={value:0}
 if(!u.drive)u.drive={value:1}
 const uniforms={spray:art,scale,drive:u.drive,t:u.t,origin:{value:new T.Vector3()},sternY:{value:0},
  velocity:{value:new T.Vector2()},strike:{value:0},heading:{value:0},fizz:{value:new T.Vector3()}}
 const cloud=new T.BufferGeometry()
 const count=708
 const data=new Float32Array(count*3)
 let seed=8191
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<data.length;i++)data[i]=rand()
 cloud.setAttribute('position',new T.BufferAttribute(data,3))
 const mist=new T.Points(cloud,new T.ShaderMaterial({
   uniforms,transparent:true,depthWrite:false,
   vertexShader:`
    uniform vec3 origin;
    uniform vec2 velocity;
    uniform float t,scale,strike,heading,drive,sternY;
    varying float strength,isPlume,face;
    void main(){
       float seed=position.x;
       face=seed>.5?1.:-1.;
       isPlume=step(.929,position.z);
       float a=fract(t*(2.64+position.y*1.74)+seed*149.);
       float duration=.29+.184*position.z;
       float age=a*duration;
       float tilt=clamp(face*velocity.x*.14,-.46,.46);
       float up=(.65+.59*position.y+strike*.89+tilt*.36)*(.64+.36*drive);
       float flight=up*age*(duration-age)*(4.64-isPlume*1.91);
       if(isPlume>.5){age*=.53;}
       float span=.113+position.z*.047+age*(.51+.87*position.y+strike*position.z*.54+tilt*.51);
       float end=-.34+.23*fract(seed*19.)+age*(.85+velocity.y*(.43+.23*position.z));
       vec2 offset=vec2(face*span,end);
       offset=mat2(cos(heading),sin(heading),-sin(heading),cos(heading))*offset;
       vec3 point=origin+vec3(offset.x,flight-.018+isPlume*.007,offset.y);
       // Water curls up both quarters of the rounded transom. Use the
       // sampled wave under the stern, independent of the bow spray.
       bool transom=gl_VertexID>=608;
       if(transom){
          float w=face*(.036+position.y*.142);
          vec2 aft=vec2(w,.56-.123*position.y+.156*a);
          aft=mat2(cos(heading),sin(heading),-sin(heading),cos(heading))*aft;
          point=origin+vec3(aft.x,0.,aft.y);
          point.y=sternY-.012+.054*(.54+position.z)*sin(3.14159*a);
          isPlume=0.;
       }
       vec4 mv=modelViewMatrix*vec4(point,1.);
       strength=sin(a*3.14159)*drive*(.68+.47*position.y+strike*.44+tilt*.43);
       float size=mix(.16+.69*position.z,3.23+3.78*position.y+2.5*strike,isPlume);
       if(transom){size=.18+.51*position.y;strength*=.76;}
       gl_PointSize=clamp(scale*size/max(.17,-mv.z),.4,126.);
       gl_Position=projectionMatrix*mv;
    }`,
   fragmentShader:`
    uniform sampler2D spray;
    uniform vec3 fizz;
    varying float strength,isPlume,face;
    void main(){
       vec2 delta=gl_PointCoord-.5;
       vec2 uv=.5+vec2(face*delta.x,-delta.y);
       float cloud=texture2D(spray,uv).r;
       float edge=1.-smoothstep(.29,.5,length(delta));
       float opacity=mix(.77,.37*sqrt(cloud),isPlume);
       gl_FragColor=vec4(fizz,opacity*edge*strength);
    }`
 }))
 mist.frustumCulled=false;mist.renderOrder=9;parent.add(mist)
 return (ship,y,yaw,impulse,fizz,drive,sternY)=>{
   sampleKeel(ship,trail.value)
   u.advance.value=Math.tan(yaw)
   u.drive.value=drive
   mist.visible=drive>.005
   uniforms.origin.value.set(ship.x,y,-ship.d)
   uniforms.sternY.value=sternY
   uniforms.heading.value=yaw
   uniforms.velocity.value.set(ship.v,ship.speed)
   uniforms.strike.value=clamp(impulse,0,1.6)
   uniforms.fizz.value.fromArray(fizz)
 }
}
