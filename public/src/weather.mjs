export const cityWeather=`
uniform sampler2D highcloud;
float sqrSky(float a){return a*a;}
float shaft(vec2 p,float slope,float width){
  float w=width*(.075+abs(p.y));
  return exp(-sqrSky((p.x+p.y*slope)/w));
}
float veil(vec2 coord){
 return texture2D(highcloud,coord).r;
}
vec2 cloudsAt(vec2 q,float now,float depth){
 // Intersections of the view ray with a close wisp and a higher, thicker deck.
 // Travel parallax is small at the horizon. The texture is mirrored at its edges.
 float y=max(0.,q.y);
 float distanceOnDeck=1./(.85+.79*y);
 vec2 a=vec2(q.x*distanceOnDeck,y);
 // Keep texture detail close to isotropic despite the much wider field
 // of view. Each layer crosses the horizon at a different angle.
 vec2 farUV=mat2(1.06,-.26,.18,.45)*a+vec2(.0083*now,.0018*depth-.0018*now);
 vec2 nearUV=mat2(1.94,.61,-.36,.94)*a+vec2(.024*now+.36,.0032*depth-.0031*now);
 return vec2(veil(farUV),veil(nearUV));
}
float stars(vec2 point,float time){
 float p=dot(floor(point*vec2(1350.,800.)),vec2(78.23,35.27));
 return .5+.5*sin(1.92*time+p+sin(.85*time+p*4.));
}
vec3 polarCurtain(vec2 p,float t){
 float slide=.078*sin(t*.62+p.x*3.)+.045*sin(7.*p.x-t*.91);
 float high=p.y-(.58+.118*sin(p.x*5.1+t*.43)+slide);
 float threads=veil(vec2(p.x*2.18+t*.031,p.y*.28+.036*t));
 float ribs=.73+.27*sin(p.x*176.-4.*t+high*1.53+threads*5.);
 float curtain=exp(-abs(high)*mix(17.,6.8,smoothstep(-.02,.08,high)));
 vec3 band=mix(vec3(.025,.95,.61),vec3(.23,.28,1.),smoothstep(.015,.22,high));
 return band*curtain*(.16+.84*threads)*ribs;
}
`

// Painted skies. Use each ImageGen study as the radiance source for its
// own sky. No generic mist or additional aurora is drawn over the artwork.
export const atmosphere=`
float squareAir(float x){return x*x;}
float bellAir(float x){return exp(-x*x);}
float lightBreak(float kind,float t){
  return .61*sin(t*.73+kind*2.6)+.27*sin(t*1.39+kind+.32)+.12*sin(2.21*t-.67);
}
// Conservative skyline traced in each painting's own coordinates.
// UV origin at lower left. The lower edge and all landmarks stay registered.
float skyline(vec2 p,float kind,bool framed){
 float x=p.x;
 if(framed){
   if(kind==0.)return .656+.149*bellAir((x-.125)*8.2);
   if(kind==1.){
     float left=.847-.175*smoothstep(.26,.61,x)+.145*bellAir((x-.207)*12.);
     float right=.662+.237*bellAir((x-.853)*7.)+.067*bellAir((x-.71)*25.);
     return max(left,right);
   }
   if(kind==2.){
     float range=.726+.097*bellAir((x-.051)*10.)+.021*bellAir((x-.211)*14.)-.060*smoothstep(.2,.39,x);
     return max(range,.66+.16*smoothstep(.38,.496,x)+.17*smoothstep(.616,.75,x));
   }
   return max(.712,.855-.152*smoothstep(.31,.706,x)+.025*bellAir((x-.457)*31.));
 }
 if(kind==0.)return .277+.292*(1.-smoothstep(.113,.283,x));
 if(kind==1.)return max(.295+.436*(1.-smoothstep(.048,.40,x)),.29+.597*smoothstep(.51,.92,x));
 if(kind==2.)return max(.32+.579*(1.-smoothstep(.078,.263,x)),.32+.586*smoothstep(.57,.98,x));
 return .276+.58*(1.-smoothstep(.058,.425,x));
}
vec2 paintUV(vec2 p,float kind,bool framed){
 return framed&&kind==0.?vec2(.084,.131)+p*vec2(.832,.738):p;
}
// Intersect the view with a pair of cloud shells above the observer.
// Wind translates the vapour in world space. A low shelf near the eye
// crosses the line of sight faster than high sunlit cirrus. The camera's
// forward travel also affects the intersections inside the sailing view.
vec3 bankRay(vec3 ray,float altitude,vec3 wind,float travel){
 const float radius=1.6;
 vec3 eye=vec3(0.,radius,travel);
 float a=dot(eye,ray);
 float d=sqrt(a*a+squareAir(radius+altitude)-dot(eye,eye))-a;
 vec3 at=eye+d*ray-vec3(0.,radius,0.);
 return at-wind;
}
vec2 directionUV(vec3 ray,float aspect,float horizon){
 return vec2(.5,horizon)+ray.xy/(vec2(aspect,1.)*max(.025,ray.z));
}
vec3 atmosphereAt(sampler2D study,vec3 base,vec2 uv,float kind,float t,float depth,float horizon,float poster,float bloom){
 bool framed=poster>.5;
 float x=uv.x,y=uv.y;
 float aspect=framed?1.5:2.;
 float sunlight=lightBreak(kind,t);
 // Match the glint beneath the break in the clouds, only on the water.
 if(y<horizon){
    if(!framed)return base;
    float strip=kind==0.?.762:kind==1.?.55:kind==2.?.53:.787;
    float shore=kind==0.?.636:kind==1.?.35:kind==2.?.548:.701;
    float glint=bellAir((x-strip)*mix(4.,10.,y))*smoothstep(.32,.86,base.g);
    float reflected=glint*(1.-smoothstep(shore-.016,shore,y));
    float amplitude=kind==3.?.152+.102*bellAir((y-.673)*15.):.145;
    return base*(1.+amplitude*sunlight*reflected);
 }
 float rim=skyline(uv,kind,framed);
 float sky=smoothstep(rim+.006,rim+(framed?.048:.064),y);
 if(framed){
   if(kind==1.)sky*=smoothstep(.229,.31,x)*(1.-smoothstep(.72,.803,x));
   if(kind==2.)sky*=1.-smoothstep(.54,.618,x);
   if(kind==3.)sky*=smoothstep(.219,.261,x);
 }else{
   if(kind==0.)sky*=smoothstep(.11,.18,x);
   if(kind==3.)sky*=smoothstep(.143,.2,x);
 }
 // Never borrow pixels from another side of the gilt mount.
 sky*=smoothstep(.001,.044,min(1.-y,min(x,1.-x)));
 if(sky<.0001)return base;
 vec2 source=kind==0.?(framed?vec2(.784,.89):vec2(.71,.714)):
             kind==2.?(framed?vec2(.671,.853):vec2(.331,.367)):
             kind==3.?(framed?vec2(.771,.906):vec2(.685,.739)):vec2(.5,.78);
 vec2 delta=(uv-source)*vec2(aspect,1.);
 float dist=length(delta);
 float height=(y-horizon)/(1.-horizon);
 vec3 ray=normalize(vec3((x-.5)*aspect,y-horizon,1.));
 float travel=depth*.00019;
 float weight=framed?1.:.86;
 float windT=t+kind*4.27;
 // Broad gusts and a slower return current. Their different periods keep
 // the low bank and the sunlit tops from reversing direction in unison.
 float wind=.78*sin(.405*windT-.36)+.49*sin(.716*windT+.88)+.31*sin(.212*windT-1.4);
 float loft=sin(.34*t+2.4*height+kind)+.47*sin(.89*t-5.*x);
 vec3 radiance=base;
 if(kind==1.){
   // The original green phosphors mark the folds. Phase travels *along*
   // each fold. Keep the negative space, stars and frozen peaks fixed.
   float arc=x*9.+height*3.4;
   float current=sin(arc-1.1*t)+.41*sin(18.*x+3.*height-1.72*t);
   float lift=sin(arc*.56+.71*t)+.61*cos(13.*x+height*4.-t*.91);
   vec3 wind3=vec3(.032*current,.017*lift,.011*wind);
   vec2 curtain=directionUV(bankRay(ray,.91,wind3*weight,travel),aspect,horizon);
   sky*=smoothstep(.0,.023,1.-curtain.y)*smoothstep(.0,.027,curtain.y-skyline(curtain,kind,framed));
   vec3 fold=texture2D(study,paintUV(curtain,kind,framed)).rgb;
   float band=smoothstep(.036,.28,max(fold.g-fold.r,base.g-base.r))
      *smoothstep(-.217,.06,max(fold.g-fold.b,base.g-base.b));
   float star=smoothstep(.43,.74,base.r)*(1.-smoothstep(.025,.148,abs(base.b-base.g)));
   float rayLight=.59*sin(3.63*arc-2.42*t)+.41*sin(6.7*arc-3.1*t+.9*lift);
   float pulse=.178*current+.083*rayLight+.145*bloom;
   // Excitation changes brightness along a fold, preserving its
   // painted blue-green hue even between the strongest pulses.
   vec3 light=fold*(1.+pulse);
   radiance=mix(base,light,band*(1.-star));
   radiance+=vec3(.002,.062,.052)*band*max(0.,rayLight+.61*current)*fold.g;
 }else{
   float nearWeight=kind==0.?.033:kind==2.?.022:.019;
   float slope=kind==0.?-.18:kind==2.?(framed?-.29:.23):-.15;
   float softWind=sin(.302*windT-.95)+.46*cos(.49*t+4.*height);
   vec3 push=vec3(wind,wind*slope+.25*loft,.26*loft);
   vec3 lift=vec3(softWind,softWind*slope+.23*loft,-.33*wind);
   if(kind==0.&&framed){
     float roll=bellAir((x-.421)*5.7)*sin(.515*t-.12);
     push.x+=.78*roll;
     lift.x+=.86*roll;
   }
   if(kind==3.){
     // The violet shelves follow the curved silver rim around the moon.
     push.xy+=vec2(-delta.y,delta.x)*(.91*loft);
     lift.xy+=vec2(delta.y,-delta.x)*(.54*wind);
   }
   vec2 low=directionUV(bankRay(ray,.58,nearWeight*weight*push,travel),aspect,horizon);
   vec2 high=directionUV(bankRay(ray,1.28,.031*weight*lift,travel),aspect,horizon);
   float shelf=kind==0.?smoothstep(.27,.94,height):kind==2.?smoothstep(.09,.9,height):smoothstep(.015,.72,height);
   vec2 cloud=high+(low-high)*(.27+.73*shelf);
   float edge=min(min(cloud.x,1.-cloud.x),1.-cloud.y);
   sky*=smoothstep(.0,.017,edge)*smoothstep(.002,.034,cloud.y-skyline(cloud,kind,framed));
   vec3 vapour=texture2D(study,paintUV(cloud,kind,framed)).rgb;
   float bright=dot(vapour,vec3(.25,.65,.1));
   // Self-shadowing at the existing painted boundaries. One sample made
   // towards the light source gives the lit side of the original impasto.
   vec3 lightSide=texture2D(study,paintUV(cloud-.021*delta,kind,framed)).rgb;
   float rimLight=clamp(dot(lightSide-vapour,vec3(.27,.67,.06)),-.14,.3);
   float gap=.76*sunlight+.24*sin(t*1.16+13.*x+5.*y);
   if(kind==0.){
     float direct=bellAir(dist*2.24);
     float protect=smoothstep(.038,.128,dist);
     // The lighthouse and the little flock are on their own depth plane.
     if(!framed)protect*=1.-smoothstep(.31,.67,base.r)*bellAir((x-.287)*9.)*bellAir((y-.67)*13.);
     radiance=mix(base,vapour,protect);
     float edgeSun=smoothstep(.03,.39,bright)*(.36+.64*direct);
     radiance+=vec3(.99,.77,.44)*(.126*gap+.135*bloom)*edgeSun;
     radiance+=vec3(.84,.84,.87)*(.065*loft*bright+.27*rimLight*gap);
     radiance=mix(base,radiance,smoothstep(.016,.066,dist));
   }else if(kind==2.){
     float sun=framed?.145:.139;
     float pin=smoothstep(sun+.008,sun+.06,dist);
     radiance=mix(base,vapour,pin);
     float hot=smoothstep(.048,.52,vapour.g);
     radiance*=1.+.148*gap*(.39+.61*hot);
     radiance+=vec3(1.,.63,.119)*(.38*gap*rimLight+.087*hot*gap+.086*bloom);
     radiance=mix(base,radiance,pin);
   }else{
     float moon=framed?.082:.094;
     float disc=smoothstep(moon+.003,moon+.045,dist);
     float cloudLow=1.-smoothstep(-.07,-.027,delta.y);
     float under=cloudLow*(1.-smoothstep(.18,.32,abs(delta.x)));
     float occult=under*smoothstep(.024,.145,vapour.b-vapour.r);
     // A foreground cloud can shade the moon's lower rim. The craters
     // and the upper limb are stationary even at maximum wind.
     float travelLight=max(disc,occult);
     if(!framed)travelLight*=1.-smoothstep(.76,.92,y)*(1.-smoothstep(.35,.47,x));
     radiance=mix(base,vapour,travelLight);
     float ray=bellAir(delta.x*3.6)*under;
     float silver=.144*gap*bright+.128*gap*ray+rimLight*.18*gap;
     radiance+=vec3(.82,.79,1.)*(silver+.086*bloom)*travelLight;
   }
 }
 return mix(base,radiance,sky);
}
`
