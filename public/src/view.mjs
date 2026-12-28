import {buildSeine} from './seine.mjs'
import {SEA,trainX,bridges} from './passage.mjs'
import {metroPassage,trainPosition,viewIndex} from './city.mjs'
import * as T from '../vendor/three.module.js'
import {passages,CX,CY,FW,FH,LENGTH,RISE,C,mix,clamp,smooth,world,local} from './physics.mjs'
import {buildGallery} from './gallery.mjs'
import {makeOcean} from './ocean.mjs'
import {addWater,pictureLight} from './water.mjs'

const space=`
varying vec2 st;varying vec3 wp;
void main(){st=uv;wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`
const inputs=`
varying vec2 st;varying vec3 wp;
uniform float time, fill, goal, reveal;
uniform sampler2D gallery,wood,mirror,storm,foam;
uniform mat4 mirrorVP;
uniform vec3 boat, statue,tint;
uniform float mode;

`
const v3=(...a)=>new T.Vector3(...a)
function mesh(scene,w,h,mat,x,y,z,order=0){
 const m=new T.Mesh(new T.PlaneGeometry(w,h),mat)
 m.position.set(x,y,z);m.renderOrder=order;scene.add(m);return m
}
function matrix(cam){cam.updateMatrixWorld();return new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)}
const shader=(u,src,opts={})=>new T.ShaderMaterial({uniforms:u,vertexShader:space,fragmentShader:inputs+src,...opts})
const basic=(map,opts={})=>new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,...opts})

export async function buildView(el){
 const gl=new T.WebGLRenderer({canvas:el,antialias:true,alpha:false,powerPreference:'high-performance'})
 gl.outputColorSpace=T.SRGBColorSpace
 gl.setClearColor(0x100c09)
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(39,1,.07,80)
 const refEye=v3(-4.62,3.01,5.86),refLook=v3(-.04,2.39,0)

 const refl=new T.PerspectiveCamera()
 const portal=new T.WebGLRenderTarget(960,540,{depthBuffer:true})
 const mirror=new T.WebGLRenderTarget(768,432,{depthBuffer:true})
 // The camera is fixed on the storm until launch. Use the same Image for
 // GPU upload, geometry readback and the HUD. The other rooms keep their
 // full-resolution textures, initialized as soon as each download completes.
 const sculpt=['venus','tresses','teak','yacht','compass']
 const front=[...sculpt,'storm','trim','capital','wall','wood','marin','breton',
   'foam','rapids','spray','spindrift','parisAlive','highcloud','traffic','bateau',
   'medallion','viaduc','metro','moods']
 // At steep or wide angles the cornice and left-hand bay enter the
 // opening composition. Always include them when they're in frame.
 const aspect=innerWidth/innerHeight
 if(aspect>1.79)front.push('quai')
 if(aspect<1.48)front.push('ceiling')
 const sides=['quai','ice','lionmask','aurora','ceiling'].filter(k=>!front.includes(k))
 const hall=['midas','moon']
 const exit=['squall','shard']
 const seas=['fjord','empire','vesper']
 const paris=['seineSky','rue','quayStone','lampadaire','tilleul','eiffel','pont']
 const maps={},files={},images={}
 const eager=!!window.assets||new URLSearchParams(location.search).has('test')
 const ready={room:false,seas:false,paris:false}
 let loaded=0
 for(const key of [...front,...sides,...hall,...exit,...seas,...paris]){
   const tex=new T.Texture()
   if(['wood','rapids','foam','ice','shard','highcloud','spindrift'].includes(key))tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping
   if(['spray','compass'].includes(key))tex.colorSpace=T.SRGBColorSpace
   tex.anisotropy=4;maps[key]=tex
 }
 function load(key,first=false){
   return files[key]??=(async()=>{
     const img=images[key]=new Image()
     img.decoding='async'
     if(key==='quai')img.fetchPriority='high'
     img.src=window.assets?.['art/'+key+'.webp']??'./art/'+key+'.webp'
     await img.decode()
     const tex=maps[key]
     tex.image=img;tex.needsUpdate=true
     if(key==='quai')ready.quai=true
     if(first)document.getElementById('progressArt').value=++loaded/front.length
     if(key!=='moods'&&key!=='medallion')gl.initTexture(tex)
   })()
 }
 const opening=Promise.all(front.map(key=>load(key,true)))
 const batch=(keys,what)=>Promise.all(keys.map(k=>load(k))).then(()=>{
   ready[what]=true;performance.mark('museum-'+what)
 })
 // The crossing reveals the side windows before the other canvases.
 // Start the window exit early for a direct Seine request.
 const sideLoad=(eager?Promise.resolve():opening).then(()=>batch(sides,'sides'))
 const complete=sideLoad.then(async()=>{
   const gallery=batch(hall,'room')
   if(!ready.direct)await gallery
   // The river first becomes visible 1.14 seconds into the escape.
   // Queue its sky and stonework with the outgoing portal for a direct run.
   const foreground=ready.direct?['seineSky','pont','lampadaire']:[]
   await Promise.all([gallery,batch([...exit,...foreground],'portal')])
   ready.entrance=true
   if(ready.direct){
     await batch(paris,'paris')
     await batch(seas,'seas')
   }else await Promise.all([batch(seas,'seas'),batch(paris,'paris')])
 })
 // A failed image must be surfaced even if the first scene is still warming.
 complete.catch(()=>{ready.failed=true})
 // Only the sculpted meshes require pixels while constructing the scene.
 await Promise.all(sculpt.map(k=>files[k]))
 const u={}
 for(const [name,value] of Object.entries({...maps,yachtLight:v3(),night:0,train:0,spill:new T.Vector2(),opening:portal.texture,viewport:new T.Vector2(),mirror:mirror.texture,tint:v3(),mode:0,surge:0,mirrorVP:new T.Matrix4(),time:0,scale:14,fill:1,goal:1,impact:v3(),boat:v3(),statue:v3(),speed:new T.Vector2(),centre:new T.Vector2(),reveal:0,flow:1,hit:0}))u[name]={value}
 const gallery=buildGallery(scene,maps,u)
 const ocean=makeOcean(maps,gallery.traveller,u)
 const floor=mesh(scene,18.04,18.04,shader(u,pictureLight+`
 float sq(float v){return v*v;}
 float shade(vec2 q,vec2 c,vec2 falloff){return exp(-dot((q-c)*falloff,(q-c)*falloff));}
 void main(){
    vec2 p=wp.xz;
    vec2 uv=wp.xz*.188;
    vec3 tex=texture2D(wood,uv).rgb;
    vec4 r=mirrorVP*vec4(wp,1.);
    vec2 mirrorUv=.5+.5*r.xy/r.w;
    vec2 grain=vec2(tex.g-.21,tex.r-.365);
    vec2 q=clamp(mirrorUv+grain*vec2(.009,.038),.001,.999);
    vec3 refl=texture2D(mirror,q).rgb*.47;
    refl+=.265*(texture2D(mirror,q+grain*.024).rgb+texture2D(mirror,q-grain*.024).rgb);
    float f=1.-abs(normalize(cameraPosition-wp).y);
    vec3 col=tex*vec3(.56,.51,.456);
    vec2 corner=p-vec2(0.,8.6);
    float wallDist=min(9.-abs(corner.x),9.-abs(corner.y));
    col*=.48+.52*smoothstep(.0,.92,wallDist);
    col+=refl*(.289+pow(f,2.28)*1.29)*vec3(.99,.91,.86);
    col+=vec3(.19,.093,.03)*tex.r*tex.r;
    float glint=texture2D(foam,uv*1.72-vec2(.04,.19)*time).r;
    col+=tint*glint*.27*shade(p,vec2(0.,1.7),vec2(.46,.53));
    vec2 wall=abs(corner.x)>abs(corner.y)?vec2(corner.y,-corner.x):corner;
    wall*=wall.y>0.?-1.:1.;wall.y+=9.;
    float gleam=shade(wall,vec2(-4.15,1.9),vec2(2.9,.33))+shade(wall,vec2(4.15,1.9),vec2(2.9,.33));
    gleam+=.56*(shade(wall,vec2(-3.05,2.4),vec2(2.42,.32))+shade(wall,vec2(3.05,2.4),vec2(2.42,.32)));
    // Long, broken candle streaks lie along the actual sightline from
    // each sconce to the camera. Grain and running foam break up the gold.
    float light=0.;
    for(int j=0;j<4;j++){
      vec2 lamp=j==0?vec2(4.17,.27):(j==1?vec2(-8.33,4.43):(j==2?vec2(-4.17,16.93):vec2(8.33,12.77)));
      vec2 ray=normalize(cameraPosition.xz-lamp);
      vec2 d=p-lamp;
      float a=dot(d,ray),b=dot(d,vec2(-ray.y,ray.x))+.11*(glint-.3)+.13*(tex.r-.31);
      float wobble=texture2D(wood,vec2(b*.46,a*1.8)).g;
      float taper=exp(-.068*sq(a-2.37))*smoothstep(-.3,.64,a);
      light+=taper*(.85*exp(-sq(b*8.6))+.28*exp(-sq(b*2.47)))*(.171+1.4*wobble+.61*tex.r+.29*glint);
    }
    col+=vec3(1.,.59,.19)*(gleam*(.22+.67*tex.r)+light)+vec3(1.,.92,.64)*.62*light*light;
    col+=gilding(p,glint,tex.r);
    float ribbon=exp(-sq((wall.x+1.42-.56*wall.y+tex.g*.165)*4.8)-sq((wall.y-2.83)*.62));
    col+=vec3(1.,.62,.18)*ribbon*(.21+1.07*tex.r+.51*glint);
    col*=1.-.87*shade(wall,vec2(-4.39,1.94),vec2(1.42,1.46));
    col*=1.-.84*shade(vec2(abs(wall.x),wall.y),vec2(4.875,.30),vec2(1.27,1.56));
    col*=1.-.96*shade(p,statue.xy,vec2(.82/statue.z));
    float foot=shade(vec2(abs(wall.x+4.39),wall.y),vec2(.82,2.78),vec2(4.2,4.2));
    foot+=shade(vec2(abs(wall.x-5.32),wall.y),vec2(.985,1.37),vec2(4.2,4.2));
    col*=1.-foot*.91;
    gl_FragColor=vec4(col,1.);
 }`),0,0,8.6);floor.rotation.x=-Math.PI*.5
 const water=addWater(scene,u,gallery.pictures)
 const seine=buildSeine(scene,maps,u)
 const aim=new T.Vector3()
 let ratio=1, px=1
 function resize(){
   const w=window.innerWidth,h=window.innerHeight
   ratio=w/h;px=Math.min(devicePixelRatio||1,1.75,Math.sqrt(2350000/(w*h)))
   gl.setPixelRatio(px);gl.setSize(w,h,false)
   mirror.setSize(Math.round(w*px*.62),Math.round(h*px*.62))
   gl.getDrawingBufferSize(u.viewport.value);portal.setSize(u.viewport.value.x,u.viewport.value.y)
   ocean.resize(w/h)
   camera.aspect=ratio;u.scale.value=h*px*.014
 }
 resize()
function fromWall(index,x,y,z){
   const p=world(index,x,z);return v3(p.x,y,p.z)
 }
 function render(s,inspect=0,offset=0,tour=null,portrait=0){
   const t=s.time,b=s.boat,l=s.map,n=s.level
   const river=s.ride&&!tour?s.ride:null
   seine.root.visible=!!river
   camera.far=river?370:80
   const openWater=river&&river.d>6.6
   gallery.room.visible=gallery.lion.visible=gallery.floes.visible=!openWater
   const narrow=smooth(1.3,.56,ratio),wide=smooth(1.8,2.8,ratio)
   const rise=s.state==='rise'&&!s.comparing,sea=s.state==='sea',r=rise?s.rising/RISE:0
   const apron=!tour&&s.returning&&s.state==='sail'&&s.elapsed<.34
   const portalView=!tour&&(rise||sea||apron)
   const returning=sea?s.exitBlend:0
   u.night.value=t+(s.tourTime||0)
   u.train.value=trainPosition(u.night.value)
   camera.userData.rail=metroPassage(tour?.city,u.night.value)
   // As the frame opens the sky outside inherits the departing seascape.
   const weather=sea?returning:s.returning?1-smooth(2.4,6.5,s.elapsed):0
   u.spill.value.set(n,weather)
   u.time.value=t;u.fill.value=1;u.tint.value.fromArray(l.color);u.mode.value=n
   u.yachtLight.value.fromArray(river?[.53,.74,1.]:s.state==='rise'?passages[s.next].color:l.color)
   gallery.steer(s)
   if(portalView){
      ocean.update(s)
      ocean.reflect(gl)
      if(sea&&returning<=0){
        gl.setRenderTarget(null);gl.render(ocean.scene,ocean.camera)
        return ocean.camera
      }
      if(rise){
        gl.setRenderTarget(portal);gl.render(ocean.scene,ocean.camera)
        gl.setRenderTarget(null)
      }
   }
   const follow=sea||s.returning?1:smooth(.06,1.26,s.elapsed),p=local(n,b.x,b.z)
   const sailed=s.state==='sail'||rise||!!river
   const after=sailed&&(s.returning||b.stage==='surf'||rise)
   const wet=after?s.wet:0
   const drop=!!s.returning&&(s.state==='sail'||!!river)
   const start=refEye.clone().lerp(v3(-7.02,4.98,7.45),narrow).add(v3(-offset,0,wide*.43))
   const target=refLook.clone().add(v3(-.26*narrow,-.06-.03*narrow,.1))
   const radius=4.36+.82*narrow,eyeY=2.24+.78*narrow
   const chase=v3(),aimAt=v3()
   const back=drop?smooth(.04,1.32,s.elapsed):1
   const arm=mix(3.65,radius,back),cs=Math.cos(s.chaseYaw),sn=Math.sin(s.chaseYaw)
   const side=s.lookSide*smooth(.08,1.07,wet)
   const q=drop?s.jet.y:0
   chase.set(p.x+arm*cs,mix(q+1.78,eyeY,back),p.z+arm*sn)
   aimAt.set(p.x-1.57*cs-side*sn,mix(q+.21,.83,back),p.z-1.57*sn+side*cs)
   // Follow the hull past the pedestal at a steady pitch. Keep a
   // horizontal standoff from the boat even on a shallow wall approach.
   if(sailed&&!river&&(!drop||s.elapsed>1.12)){
     chase.x=clamp(chase.x,-8.05,8.05)
     chase.z=clamp(chase.z,.48,16.72)
     const reach=Math.hypot(chase.x-p.x,chase.z-p.z)
     chase.y=Math.min(chase.y,1.18+.38*reach)
   }
   start.lerp(chase,follow);target.lerp(aimAt,follow)
   let fov=mix(52+narrow*6.6,56+narrow*15,follow)
   let entryDistance=0
   if(rise){
     const close=smooth(0,.96,r)
     const entry=local(s.bearing,s.from.x,s.from.z)
     const line=C-CX
     const a=s.chaseYaw+(s.bearing-n)*Math.PI*.5
     const cx=Math.cos(a),sz=Math.sin(a)
     start.set(mix(entry.x+radius*cx,-C+.57,close),mix(eyeY,CY,close),mix(entry.z+radius*sz,line,close))
     target.set(mix(entry.x-1.57*cx-s.lookSide*sz,-C-.12,smooth(0,.72,r)),mix(.83,CY,smooth(.0,.855,r)),mix(entry.z-1.57*sz+s.lookSide*cx,line,smooth(.0,.86,r)))
     entryDistance=start.x+C
     if(s.bearing!==n){
       for(const v of [start,target]){
         const w=world(s.bearing,v.x,v.z),a=local(n,w.x,w.z)
         v.x=a.x;v.z=a.z
       }
     }
     fov=mix(fov,53,close)
   }
   if(sea&&!tour){
     // We are looking out of the open picture. The 3D sea is clipped
     // along its gilded lip, with the room visible beyond the disappearing sky.
     const jet=s.stream(),o=s.ocean
     const out=o.d-LENGTH
     start.set(jet.x-o.x*.142,jet.y+1.78,out*.58-3.37)
     target.set(jet.x-o.x*.142,jet.y+.21,out*.58+1.76);fov=56+narrow*15
   }
   const view=inspect*(1-smooth(0,.6,r))*(sea?0:1)
   start.lerp(v3(0,14.68+narrow*8.8,C+1.21),view)
   target.lerp(v3(0,.72,C),view)
   fov=mix(fov,94+narrow*9,view)
   camera.position.copy(fromWall(n,start.x,start.y,start.z));aim.copy(fromWall(n,target.x,target.y,target.z));camera.fov=fov
   if(s.comparing){
     // Keep both runs registered to the same eye, including at capture.
     const upright=smooth(1.4,.82,ratio)
     aim.set(2.52,.15,11.47)
     camera.position.set(mix(7.93,-.33,upright),mix(9.3,12.55,upright),16.69)
     camera.fov=48+upright*17+smooth(.6,.32,ratio)*14
   }else if(tour?.album!=null){
     camera.position.copy(fromWall(n,CX-.09,CY+.03,5.46))
     aim.copy(fromWall(n,CX,CY-.29,0))
     camera.fov=2*Math.atan(Math.max(.59,.649/ratio))*180/Math.PI
   }else if(tour){
     const {yaw,pitch,range}=tour
     aim.set(tour.x,1.65,tour.z)
     const length=range*Math.cos(pitch)
     camera.position.set(clamp(aim.x+length*Math.sin(yaw),-8.26,8.26),clamp(aim.y+range*Math.sin(pitch),.54,7.37),clamp(aim.z+length*Math.cos(yaw),.64,16.85))
     camera.fov=54+narrow*16
   }
   camera.userData.city=!!tour?.city
   camera.userData.touring=!!tour
   if(tour?.city){
     const {wall,side}=tour.city,x=side*7.02
     const tower=viewIndex(tour.city)===0
     const distance=(tower?4.21:3.86)+narrow*.87
     const height=tower?3.09:3.05
     camera.position.copy(fromWall(wall,x-.34*side*(1-narrow),height,distance))
     const pan=clamp(tour.yaw,-.72,.72)*2
     aim.copy(fromWall(wall,x+pan,height-2.1*tour.pitch,-.76))
     camera.fov=(tower?65:62)*clamp(tour.range/8,.56,1.26)+narrow*12
   }
   if(river){
     seine.update(s,camera,aim,narrow)
     const j=river.d<58?0:1
     if(Math.abs(river.d-bridges[j])<27)camera.userData.rail=trainX(river.time,j)*.076
   }
   gallery.update(s,follow,!!tour)
   // The lion retracts on its hydraulic base only when it would come
   // between the eye and the skipper. Keep the raised brass cap as a
   // collision marker. The overview and gallery walk stay unchanged.
   const pedestal=gallery.lion
   if(sailed&&!river&&!tour&&view<.9){
     const ax=camera.position.x-b.x,az=camera.position.z-b.z
     const len=Math.max(.001,Math.hypot(ax,az))
     const along=((C-b.z)*az-b.x*ax)/len,across=Math.abs(b.x*az+(C-b.z)*ax)/len
     const sight=b.y+.11+Math.max(0,along-1.14)*(camera.position.y-b.y-.11)/len
     const down=smooth(-.91,.32,along)*smooth(2.14,1.05,across)*smooth(2.64,.38,sight)
     pedestal.position.y=-1.44*down*(1-smooth(.26,.9,view))
   }
   if(portrait>0){
     // Stay in the moving hull's local space while the painting tilts.
     const target=v3(-.331,.279,0)
     const eye=v3(-.472,.477,.799).lerp(target,-.57*narrow)
     camera.position.lerp(gallery.boat.localToWorld(eye),portrait)
     aim.lerp(gallery.boat.localToWorld(target),portrait)
     camera.fov=mix(camera.fov,34+8*narrow,portrait)
   }
   gallery.ceiling.visible=camera.position.y<8.16
   camera.lookAt(aim);camera.updateProjectionMatrix();camera.updateMatrixWorld()
   u.reveal.value=follow
   // Hand off exactly one hull through the picture. Match camera-space
   // position, scale and rotation before switching to the ocean render.
   if(rise&&!tour&&r>.44&&r<.79){
      const a=smooth(.44,.74,r)
      const actual=gallery.boat,copy=gallery.traveller,eye=ocean.camera
      const ray=copy.position.clone().applyMatrix4(eye.matrixWorldInverse)
      const height=clamp(entryDistance*.68,.26,2.52)
      const shrink=height/-ray.z
      const scale=shrink*Math.tan(camera.fov*Math.PI/360)/Math.tan(eye.fov*Math.PI/360)
      ray.x*=scale;ray.y*=scale;ray.z*=shrink
      ray.applyMatrix4(camera.matrixWorld)
      actual.position.lerp(ray,a)
      const rot=camera.quaternion.clone().multiply(eye.quaternion.clone().invert()).multiply(copy.quaternion)
      actual.quaternion.slerp(rot,a)
      actual.scale.lerp(copy.scale.clone().multiplyScalar(scale),a)
      actual.getObjectByName('Canvas').rotation.y=mix(-.81,copy.getObjectByName('Canvas').rotation.y,a)
   }else if(rise&&!tour&&r>=.79)gallery.boat.visible=false
   if(!openWater)water.update(s,camera)
   if(river)gallery.boat.getObjectByName('Canvas').rotation.y=-.86+.066*Math.sin(2.1*t)+.022*river.v
   for(let i=0;i<4;i++){
     gallery.walls[i].visible=!!river||!(i===n&&!tour&&(sea||(drop&&start.z<.72)))
     water.falls[i].root.visible=!openWater&&!(i===n&&!tour&&(sea||(drop&&s.elapsed<.19)))
   }
   // Reflections are re-rendered from the current eye including the
   // falling sheets, the boat, the four paintings and the lamp halos.
   const plane=river?SEA*smooth(-.1,5,river.d):0
   refl.copy(camera);refl.position.y=plane*2-camera.position.y;refl.up.set(0,-1,0)
   refl.lookAt(aim.x,2*plane-aim.y,aim.z);u.mirrorVP.value.copy(matrix(refl))
   floor.visible=water.pool.visible=seine.river.visible=false
   gl.setRenderTarget(mirror);gl.render(scene,refl)
   floor.visible=water.pool.visible=!openWater
   seine.river.visible=!!river
   gl.setRenderTarget(null);gl.render(scene,camera)
   if((sea&&!tour)||apron){
     gl.autoClear=false;gl.clearDepth()
     gl.render(ocean.scene,ocean.camera);gl.autoClear=true
   }
   return camera
 }
 // Compile the window reveal, water and spray before the first launch.
 // Exercise both main and reflected variants on a small offscreen target.
 const small=new T.WebGLRenderTarget(128,72)
 camera.position.set(0,2.27,3);camera.lookAt(0,1,-9)
 camera.far=370;camera.updateProjectionMatrix()
 seine.root.visible=true
 if(gl.compileAsync){
   await gl.compileAsync(scene,camera)
   await gl.compileAsync(ocean.scene,ocean.camera)
 }
 ocean.reflect(gl)
 gl.setRenderTarget(small)
 gl.render(scene,camera);gl.render(ocean.scene,ocean.camera)
 gl.setRenderTarget(null);small.dispose()
 // The canvas uses four samples while the portal is single-sampled.
 // Warm both pipeline variants before the loading curtain opens.
 gl.setScissorTest(true);gl.setScissor(0,0,64,64)
 gl.render(ocean.scene,ocean.camera)
 gl.setScissorTest(false)
 seine.root.visible=false
 await opening
 if(eager)await complete
 return {render,resize,gl,camera,scene,select:gallery.select,ocean,gallery,water,seine,ready,sideLoad,complete,files,images,maps}
}
