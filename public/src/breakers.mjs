// A single travelling front in three spaces. The last stretch of water
// in the painting, the rounded sill and the falling sheet use the same
// signed time of flight. A negative time is still upstream of the frame.
import {LIP} from './basin.mjs'

const coordinates=`
uniform vec4 outlet; // x, half width, release phase, angular frequency
const float lipY=${LIP.toFixed(8)};
float hump(float x){return exp(-x*x);}
vec2 channelAt(vec2 p){
 float rise=p.y-lipY;
 float a=(p.x-outlet.x)/(outlet.y+.14*max(0.,rise));
 float lag=rise*(1.04+.68*rise)+.11*rise*a*a;
 return vec2(a,-lag);
}
float arc(float a){
 float side=min(1.23,abs(a));
 return .61*side*side+.045*sin(12.*a)+.08*sin(6.*a);
}
float swellAt(vec2 path){
 return outlet.z-outlet.w*path.y-arc(path.x);
}
`

// Sample the same two ImageGen foam swatches on both sides of the seam.
// Traces are indexed by release time, so they lengthen under gravity.
export const spill=`${coordinates}
vec3 brine(float kind){
 if(kind==0.)return vec3(.90,1.,.99);
 if(kind==1.)return vec3(.83,.99,1.);
 if(kind==2.)return vec3(1.,.846,.48);
 return vec3(1.,.90,1.);
}
vec3 spume(float kind,vec2 path,float clock){
 float phase=swellAt(path);
 float born=clock-path.y;
 float x=path.x+.023*sin(path.x*13.+3.8*born)+.04*sin(2.4*born);
 float v=born*(kind==2.?.59:.96);
 float f=texture2D(foam,vec2(x*.93+.44,v*.85)).r;
 float g=texture2D(foam,vec2(x*2.14+f*.16,v*1.46+.31)).r;
 float curl=cos(phase+(f-.32)*.82);
 float ridge=smoothstep(.64,.996,curl);
 float lace=smoothstep(.205,.84,.48*f+.52*g);
 return vec3(ridge,lace,smoothstep(.35,.96,.56*g+.58*f+ridge*.38));
}
`

// A relief surface integrated into the painting mesh. Orbiting vertices
// shorten the front of a breaker and open up the trough behind it. Neither
// the skyline nor the frame participates in the displacement.
export const relief=`${coordinates}
varying vec4 current;
varying vec3 face;
void rollWater(inout vec3 p,vec2 st,float kind,float t,float gate){
 vec2 uv=(st-vec2(.084,.131))/vec2(.832,.738);
 float x=uv.x,y=uv.y;
 float border=min(x,1.-x);
 current=vec4(0.);face=vec3(0.);
 if(y>.83||y<.005||border<.006||gate>.82)return;
 vec2 course=channelAt(uv);
 float edge=smoothstep(.006,.045,border)*smoothstep(.009,.087,y)*(1.-smoothstep(.04,.79,gate));
 float rate=1.,water=0.,breaker=0.,torrent=0.;
 vec2 dir=vec2(.63,-.77);
 // Out in the painting the whole sea participates. Only the foot
 // of the wave follows the changing width of the spout.
 float lane=mix(course.x,1.87*(x-.5),smoothstep(.025,.338,y));
 float k=outlet.z-outlet.w*course.y-arc(lane);
 float swirl=0.,spiral=0.,steepness=1.;
 float horizon=.636;
 if(kind==0.){
   // The large diagonal green breaker runs from the left into the bow.
   horizon+=.123*hump((x-.148)*9.);
   water=1.-smoothstep(horizon-.045,horizon+.03,y);
   breaker=hump((y-(.65-.414*smoothstep(.117,.693,x)))*6.8)*
      (1.-smoothstep(.54,.84,x));
   k+=2.81*(.52-x)*smoothstep(.11,.42,y);
 }else if(kind==1.){
   rate=1.17;
   float chute=.12*hump((x-.55)*8.)+.107*hump((x-.39)*9.);
   horizon=.238+chute;
   float stream=hump((x-.571-.17*(y-.45))*12.);
   torrent=stream*smoothstep(.22,.394,y)*(1.-smoothstep(.566,.647,y));
   water=1.-smoothstep(horizon-.034,horizon+.038,y);
   water*=1.-.97*hump((x-.84)*10.)*hump((y-.122)*14.);
   breaker=hump((y-.203)*8.)*(.58+.42*sin(7.*x));
   dir=normalize(vec2((.493-x)*1.45-.27,-1.));
   k=outlet.z-outlet.w*course.y-mix(arc(lane),-1.4*x*x,smoothstep(.06,.38,y));
 }else if(kind==2.){
   rate=.65;
   horizon=.425-.17*smoothstep(.152,.412,x)+.046*hump((x-.53)*8.)-.028*x;
   water=1.-smoothstep(horizon-.044,horizon+.036,y);
   // A different descent on each step of the terraced falls. Only
   // luminous liquid can flow above the lower pool. Stone stays rigid.
   float rim=.423+.13*smoothstep(.24,.36,x)+.102*smoothstep(.416,.53,x)
         +.13*smoothstep(.56,.714,x)-.17*smoothstep(.731,.83,x);
   torrent=smoothstep(.2,.43,y)*(1.-smoothstep(rim-.026,rim,y))
            *smoothstep(.24,.39,x)*(1.-smoothstep(.8,.949,x));
   breaker=hump((y-.39+.33*x)*8.);
   dir=normalize(vec2(.653-.81*x,-1.));
   k+=1.65*(.57-x)*smoothstep(.09,.37,y);
   steepness=.68;
 }else{
   rate=1.04;
   horizon=.565+.118*smoothstep(.19,.68,x)-.086*hump((x-.184)*9.);
   vec2 r=(uv-vec2(.556,.294))*vec2(1.22,1.64);
   float d=length(r);
   water=(1.-smoothstep(horizon-.024,horizon+.012,y))*smoothstep(.014,.075,d);
   // Clockwise orbital waves around the luminous throat. The lower
   // spiral straightens into the outlet where it meets the gold mount.
   swirl=smoothstep(.035,.241,y+.057*(x-.53)-.038*hump((x-.29)*5.));
   vec2 radial=r/max(d,.001);
   dir=mix(vec2(-.36,-1.),vec2(radial.y,-radial.x)-.29*radial,swirl);
   spiral=outlet.z-10.3*d+2.*atan(r.y,r.x+.00001);
   steepness=.52*smoothstep(.018,.233,d);
   breaker=.23+.76*hump((d-.326)*5.);
 }
 float pull=1.-smoothstep(.034,.266,y);
 dir=mix(dir,normalize(vec2(-.67*course.x,-1.)),pull);
 water*=edge;torrent*=edge;
 current=vec4(dir.x*rate,dir.y*rate,water,torrent);
 if(water<.001)return;
 // Blend directions on the unit circle. Mixing unwrapped angles
 // would fold the foreground mesh where the spiral reaches the sill.
 float swell=mix(cos(k),cos(spiral),swirl);
 float advance=mix(sin(k),sin(spiral),swirl);
 float crest=.5+.5*swell;
 float curl=crest*crest*crest*crest;
 float ripples=9.4*x+18.2*y+4.27*t*rate+1.15*sin(5.74*x+2.8*y-1.42*t);
 float crossSea=21.6*x-28.6*y-5.24*t*rate;
 float chop=sin(ripples)+.43*cos(crossSea);
 float rise=.048*(swell+.19*cos(2.*k))+.022*chop;
 float lead=advance*(.059+.022*swell)+.015*cos(ripples);
 float height=steepness*water*(.54+.68*breaker)*(1.-.71*pull);
 p.xy+=height*(dir*lead+vec2(-dir.y,dir.x)*.016*sin(crossSea));
 p.z+=height*(.079+rise+.073*curl+.041*breaker);
 face=vec3(curl,.57*cos(ripples)-.32*sin(crossSea)-advance,breaker);
}
`

// Retain the original impasto as the main surface colour. Advect short
// lived foam across it in the local flow field. Two staggered samples
// let the foam decay before it would be stretched across a whole wave.
export const whitewater=`${spill}
varying vec4 current;
varying vec3 face;
vec3 paintedSea(vec3 art,vec2 p,float kind,float t){
 float mask=current.z,drop=current.w;
 if(mask+drop<.001)return art;
 vec2 path=channelAt(p);
 float lip=(1.-smoothstep(.069,.275,p.y))*(1.-smoothstep(.61,1.04,abs(path.x)));
 vec3 col=art;
 if(mask>.001){
   float f=fract(t*.702),g=fract(t*.702+.5);
   vec2 grid=p*vec2(2.34,1.38);
   vec2 flow=current.xy*(.245+.052*face.z+.113*lip);
   float first=texture2D(foam,grid-flow*f).r;
   float second=texture2D(foam,grid-flow*g+vec2(.51,.18)).r;
   float bubbles=mix(first,second,abs(f*2.-1.));
   float bright=dot(art,vec3(.23,.61,.16));
   float white=smoothstep(.34,.84,bright);
   float ridge=face.x;
   float frost=smoothstep(.52,.94,bubbles+.22*ridge+.14*white);
   float sheen=(.43+.57*face.z)*(.072*face.y+.138*ridge-.065);
   float glint=sheen+.12*(bubbles-.37);
   col*=1.+mask*(glint-max(glint,0.)*.86*white);
   vec3 light=brine(kind);
   col=mix(col,light,mask*(.093+.33*ridge+.106*white)*frost);
   col=mix(col,light,mask*(.104+.197*face.z)*ridge*(.37*white+.84*bubbles));
   if(lip>.001){
     vec3 wash=spume(kind,path,t);
     col=mix(col,light,mask*lip*(.21*wash.y+wash.z*(.18+.61*wash.x)));
   }
 }
 if(drop>.001){
   // The pale chute over the ice and the much slower molten gold run
   // between fixed dark rock faces. Sample their existing bright seams.
   float gold=kind==2.?1.:0.;
   float liquid=gold>.5?smoothstep(.38,.78,art.g)*smoothstep(.73,.98,art.r):
                           smoothstep(.47,.86,art.b)*smoothstep(.35,.81,art.g);
   float q=texture2D(rapids,vec2(4.2*p.x-p.y*(.53+1.62*gold),1.25*p.y+t*(.88-.48*gold))).r;
   float pulse=.5+.5*cos(28.*p.y+(5.8-2.8*gold)*t-7.*p.x);
   float flash=drop*liquid*(.62*(q-.35)+.145*(pulse-.5));
   col*=1.+min(0.,flash)*mix(vec3(.76),vec3(.31,.91,1.),gold);
   col=mix(col,brine(kind),max(0.,flash));
 }
 return col;
}
`
