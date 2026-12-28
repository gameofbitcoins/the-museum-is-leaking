import * as T from '../vendor/three.module.js'
import {cityWeather} from './weather.mjs'

// The eight openings look across three strips of the city. Adjacent bays
// that share a panorama also share a timetable and a single river current.
const sightlines=[
 [['quai',.56],['viaduc',.35]],
 [['viaduc',.59],['viaduc',.823]],
 [['quai',.16],['quai',.77]],
 [['parisAlive',.5],['quai',.36]]
]
export const viewpoints=[
 {wall:3,side:-1,name:'The Eiffel Tower'},
 {wall:1,side:1,name:'Montmartre'},
 {wall:2,side:-1,name:'The Seine'}
]
export function viewIndex({wall,side}){
 return ['parisAlive','viaduc','quai'].indexOf(sightlines[wall][side>0?1:0][0])
}
const vertexShader=`
varying vec2 st;
void main(){
  st=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
// Coordinates of lit apartments in the ImageGen plates, in a 980 × 490
// reference view. Restrict light changes to glass at these specific spots.
const apartments={
 viaduc:[[156,261],[210,239],[261,251],[326,258],[343,238],[363,240],[393,262],[413,222],[482,251],[520,271],[536,295],[550,251],[576,250],[607,290],[675,255],[699,282],[726,254],[749,232],[782,233],[801,251],[840,232],[869,254],[903,221],[938,201],[954,221]],
 quai:[[47,278],[89,292],[131,305],[144,278],[193,278],[229,268],[242,269],[268,290],[295,289],[323,277],[378,272],[405,272],[431,284],[472,278],[516,272],[563,294],[594,294],[627,266],[654,266],[695,282],[734,285],[759,284],[771,284],[801,287],[853,284],[925,285]]
}
export function trainPosition(seconds){
 return 1.67*((seconds*.057+.174)%1)-.086
}
export function metroPassage(city,seconds){
 if(!city||viewIndex(city)!==1)return null
 const [,x]=sightlines[city.wall][city.side>0?1:0]
 return (trainPosition(seconds)-.21-x)*3.7
}
const fragmentShader=`
varying vec2 st;
uniform sampler2D skyline,traffic,bateau,metro,foam;
uniform float night,place,centre,head,fracture;
uniform vec3 flats[9];
uniform vec2 spill;
${cityWeather}
float gauss(vec2 q){return exp(-dot(q,q));}
float rect(vec2 q){return step(0.,min(q.x,q.y))*step(max(q.x,q.y),1.);}
const vec3 goldLamp=vec3(1.,.69,.28);
vec3 boulevard(vec3 base,vec2 uv,float t){
  if(uv.x>.42||uv.y>.335)return base;
  for(int i=0;i<5;i++){
    // Equal stretches of road take equal time. Project each car towards
    // the eye and leave alternating gaps, so headlights don't form a train.
    float slot=float(i);
    float a=fract(t*.055+slot*.2+.035*cos(4.4*slot)+.11);
    float f=a/(4.-3.*a);
    vec2 car=vec2(.146+.205*f,.311-.327*f);
    float width=.009+.055*f;
    vec2 q=(uv-car)/vec2(width,width*.67)+.5;
    if(abs(q.x-.5)>1.6||abs(q.y-.5)>2.9)continue;
    float fade=smoothstep(.0,.064,a);
    float pool=gauss((q-vec2(1.03,-.42))*vec2(2.28,1.63));
    vec2 glows=vec2(gauss((q-vec2(.5,.237))*7.),gauss((q-vec2(.91,.299))*7.));
    vec4 paint=texture2D(traffic,q);
    base+=vec3(1.,.64,.21)*pool*.57*fade;
    base=mix(base,paint.rgb*vec3(.91,.78,.62),rect(q)*paint.a*fade);
    base+=vec3(1.,.83,.52)*(glows.x+glows.y)*fade;
  }
  return base;
}
vec3 railway(vec3 base,vec2 p,float t,float wave){
  // The track bed is at v=.360. One full consist runs through both views.

  float along=head-p.x;
  float spacing=.108;
  float coach=floor(along/spacing);
  float front=step(0.,coach)*step(coach,3.);
  vec2 q=vec2(1.-fract(along/spacing),(p.y-.358)/.071);
  if(p.y>.34&&p.y<.441){
    vec4 art=texture2D(metro,q);
    base=mix(base,art.rgb,rect(q)*art.a*front);
    base+=goldLamp*(gauss((p-vec2(head,.384))*vec2(71.,62.))*.79+
               gauss((p-vec2(head+.015,.367))*vec2(41.,140.))*.56);
    base+=vec3(.96,.065,.023)*gauss((p-vec2(head-.426,.383))*vec2(178.,123.));
  }
  if(p.y<.20){
    float a=head-p.x+.012*(wave-.5);
    float band=smoothstep(.0,.046,a)*(1.-smoothstep(.40,.47,a));
    float gleam=.58+.42*cos(a*171.+wave*3.);
    base+=goldLamp*band*(.30*wave+.20)*gleam;
  }
  return base;
}
vec3 river(vec3 base,vec2 p,float t,float waves,float wet,bool tower){
  if(wet<=0.)return base;
  float x=tower?1.12-.70*fract(.057*t+.33):1.188-1.38*fract(.039*t+.27);
  float line=tower?.14+.14*(1.-x):.154;
  float scale=tower?.158:.178;
  float aspect=tower?.236:.67;
  vec2 pos=(p-vec2(x,line+.00099*sin(2.2*t)))/vec2(scale,scale*aspect);
  vec2 q=pos+vec2(.50,.28);
  vec3 water=base*(1.+(.52*waves-.19));
  float wake=gauss(vec2((pos.x-.53)*1.77,(pos.y+.03)*10.8))*(.23+.63*waves);
  float trail=gauss(vec2((pos.x-.85)*1.68,(pos.y+.19*(pos.x-.44))*19.3));
  water+=vec3(.65,.84,1.)*(wake+.34*trail*waves);
  if(pos.y<.043){
     vec2 mirror=vec2(q.x+(waves-.37)*.064,.28-pos.y*.64);
     vec3 lights=texture2D(bateau,mirror).rgb;
     water+=lights*rect(mirror)*(.11+.92*waves)*exp(-abs(pos.y)*1.73);
  }
  vec4 hull=texture2D(bateau,q);
  water=mix(water,hull.rgb*vec3(1.28,1.27,1.19),rect(q)*hull.a);
  float lights=gauss((q-vec2(.19,.489))*vec2(16.,9.))
              +gauss((q-vec2(.84,.477))*vec2(12.,10.));
  water+=goldLamp*lights*.34;
  return mix(base,water,wet);
}
vec3 tourEiffel(vec3 base,vec2 p,float t){
  vec2 d=(p-vec2(.501,.686))*vec2(.667,1.);
  float angle=.47*t;
  vec2 axis=normalize(vec2(cos(angle),.037+.092*sin(angle)));
  float ahead=dot(axis,d);
  float along=abs(ahead);
  float off=dot(d,vec2(axis.y,-axis.x));
  float beam=exp(-sqrSky(off/(.002+.14*along)));
  float light=beam*exp(-3.4*along)*abs(cos(angle))*mix(.27,1.,smoothstep(-.002,.002,ahead));
  float lens=gauss(d*98.)*(.85+.3*sin(.94*t));
  return base+vec3(.85,.901,1.)*(.34*light+lens);
}
void main(){
  float t=night;
  bool tower=place<.5, rails=place>.5&&place<1.5;
  vec2 p=tower?vec2(.500+(st.x-.5)*.96,st.y*.999-.006):
                vec2(centre+(st.x-.5)*.337,st.y*1.16-.032);
  vec3 col=texture2D(skyline,p).rgb;
  float skyLine=tower?.386:rails?.56:.585;
  float sky=smoothstep(skyLine,skyLine+.11,p.y);
  if(rails)sky*=smoothstep(.61,.771,p.y+abs(p.x-.852)*1.55);
  if(!tower&&!rails)sky*=smoothstep(.56,.764,p.y+abs(p.x-.128)*1.83);
  if(tower)sky*=smoothstep(-.001,.021,abs(p.x-.502)-.24*max(0.,.677-p.y));
  if(sky>0.){
    vec2 coord=vec2(p.x*(tower?.78:2.),(p.y-skyLine)/(1.-skyLine));
    vec2 clouds=cloudsAt(coord,t*.47,0.);
    float haze=clouds.x*.73+clouds.y*.27;
    float star=smoothstep(.43,.89,col.b)*smoothstep(.28,.68,col.g);
    col+=sky*(.153*vec3(.73,.72,1.)*haze+star*(stars(p,t)-.42)*.44);
    col*=1.-sky*haze*.26;
    if(spill.y>.0){
      vec3 shift;
      if(spill.x<.5)shift=vec3(.15,.29,.48)*clouds.y-.13*haze;
      else if(spill.x<1.5)shift=polarCurtain(vec2(p.x,coord.y+.204),t)*.78;
      else if(spill.x<2.5)shift=vec3(.56,.231,.049)*(.18+haze);
      else shift=vec3(.31,.083,.59)*(.14+clouds.x);
      col+=shift*sky*spill.y;
    }
  }
  if(!tower&&p.y>.366&&p.y<.62){
    vec2 pixel=vec2(p.x*980.,(1.-p.y)*490.);
    float dim=0.;
    for(int i=0;i<9;i++){
      vec3 pane=flats[i];
      vec2 delta=(pixel-pane.xy)/(rails?vec2(4.9,8.9):vec2(3.46,5.6));
      float activity=cos(.71*t+.16*t*sin(pane.z)+pane.z);
      dim+=smoothstep(.31,.65,activity)*(1.-smoothstep(.54,1.37,length(delta)));
    }
    float glow=smoothstep(.44,.92,col.r)*smoothstep(.18,.33,col.r-col.b);
    col*=1.-.59*glow*min(1.,dim);
  }
  if(tower){
    col=tourEiffel(col,p,t);
    col=boulevard(col,p,t);
  }
  float wet=tower?smoothstep(.523,.597,p.x)*smoothstep(.346-.263*p.x,.356-.263*p.x,p.y)*
        (1.-smoothstep(.275-.052*p.x,.283-.052*p.x,p.y)):
        1.-smoothstep(rails?.18:.263,rails?.205:.283,p.y);
  float wave=0.;
  if(wet>0.){
    vec2 ripples=p*vec2(4.,21.);
    wave=.61*texture2D(foam,ripples+vec2(.035,-.258)*t).r+
         .39*texture2D(foam,ripples*vec2(2.,1.27)-vec2(.171,.32)*t).g;
    vec3 hue=spill.x<.5?vec3(.2,.47,1.):spill.x<1.5?vec3(.12,1.,.68):
             spill.x<2.5?vec3(1.,.43,.062):vec3(.57,.13,1.);
    col+=hue*wave*wet*.38*spill.y;
  }
  if(rails)col=railway(col*(1.+wet*(.52*wave-.19)),p,t,wave);
  else col=river(col,p,t,wave,wet,tower);
  if(fracture>.0){
    float dist=length((st-vec2(.5,.285))*vec2(.94,1.53))+.067*texture2D(foam,st*1.4).g;
    float front=fracture*1.17;
    if(dist<front)discard;
    col+=vec3(1.,.78,.36)*exp(-abs(front-dist)*22.);
  }
  gl_FragColor=vec4(col*vec3(.94,.96,1.),1.);
}`
export function cityMaterial(u,wall,side){
 const [map,x]=sightlines[wall][side>0?1:0]
 const spots=(apartments[map]||[]).filter(([cx])=>Math.abs(cx/980-x)<.174)
 const flats=Array.from({length:9},(_,i)=>{
    const [px,py]=spots[i]||[-100,-100]
    return new T.Vector3(px,py,px*1.27+py*.65)
 })
 return new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{
   night:u.night,head:u.train,fracture:{value:0},flats:{value:flats},spill:u.spill,skyline:u[map],centre:{value:x},
   place:{value:viewIndex({wall,side})},highcloud:u.highcloud,
   foam:u.foam,bateau:u.bateau,traffic:u.traffic,metro:u.metro
 }})
}
