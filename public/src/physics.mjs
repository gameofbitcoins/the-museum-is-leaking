import {startParis,riverStep,rememberKeel} from './passage.mjs'
import {course,forces,action,breakerDistance} from './seas.mjs'
import {Basin,clamp,mix,smooth,local,world,rotate,C,DT,passages,CX,CY} from './basin.mjs'
export * from './basin.mjs'
export const LENGTH=52,RISE=1.95
const TAU=2*Math.PI
export const approachAngle=(a,b,f)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*f
// Three deep-water components. The GPU uses this same table and phase.
// x is starboard, d is distance towards the frame's lower edge.
export const waves=[
 [.66,1.13,3.58,.156],[-1.33,.84,3.92,.094],[1.76,2.44,5.42,.059],
 [-3.87,2.91,6.88,.025],[.32,.55,2.49,.157]
]
export function waveAt(l,x,d,t,age=0){
  const m=passages[l]
  let h=0
  for(const [a,b,w,A] of waves){
    const q=a*x+b*d+w*t*m.tempo
    h+=A*(Math.sin(q)-.18*Math.cos(q*2))
  }
  if(l===0)h+=.387*Math.exp(-1.59*breakerDistance(x,d,age)**2)*smooth(46,42,d)
  if(l===3)h-=.56*Math.exp(-.109*((x-1.42)**2+(d-27)**2))
  return h*m.amplitude*(1-smooth(LENGTH-5,LENGTH,d))
}
export class Passage{
 constructor(level=0){
   this.basin=new Basin()
   this.events=[];this.time=this.basin.time
   this.boat={x:0,z:0,y:0,vx:0,vz:0,vy:0,pitch:0,roll:0,yaw:.42,stage:'lip',size:1}
   this.crossings=this.score=this.bumps=0
   this.directSeine=false;this.reaction=null
   this.roses=new Set()
   this.trials=new Set()
   this.completed=new Set()
   // One signed track per canvas. Distances, not render frames, set the
   // spacing, so a brake or a collision never fattens a line.
   this.traces=[null,null,null,null]
   this.hint=0;this.lookAtFalls=0;this.called=false
   this.ice=this.basin.ice;this.leaks=this.basin.sources
   this.rudder=this.splash=this.elapsed=this.helm=this.ending=this.rising=this.wind=0
   this.state='aim';this.lastCrack=-1
   this.assign(level)
   this.placeAtLip()
 }
 assign(level){
   this.level=level;this.map=passages[level];this.leak=this.leaks[level]
   this.chaseYaw=2.41;this.lookSide=0
   // Prefer an unvisited sea after a diversion. The initial launch at
   // a painting's lip does not count as sailing through its world.
   let next=(level+1)%4
   for(let step=1;step<passages.length;step++){
     const candidate=(level+step)%passages.length
     if(!this.completed.has(candidate)){next=candidate;break}
   }
   this.route(next)
   this.impact=this.leak.landing;this.surge=this.leak.surge
 }
 route(index){
   this.next=index;this.dest=this.leaks[index]
   // In this basis the selected inlet is always on the -X wall. It
   // changes the sail force, never the position or momentum of the boat.
   this.bearing=(index+3)%4
   this.goalLock=false
 }
 get toParis(){return this.directSeine||this.completed.size===passages.length}
 // During a gallery walk, keep the running water without advancing
 // the player's course, moving obstacles or changing the saved flow.
 previewWater(){
   const basin=new Basin(this.basin),leaks=basin.sources
   return Object.assign(Object.create(this),{basin,leaks,ice:basin.ice,
     leak:leaks[this.level],dest:leaks[this.next],tourTime:this.tourTime||0})
 }
 get canDivert(){return this.state==='sail'&&!this.toParis}
 bend(index,value,steer=false){
   if(!this.canDivert)return
   const frame=this.leaks[index]
   frame.target=clamp(value,-1,1);frame.head=1
   if(steer&&index!==this.level)this.route(index)
   if(index===this.next){
     this.goalLock=false
     this.called=true;this.hint=0
   }
 }
 get angle(){return this.leak.angle}
 get target(){return this.leak.target}
 get volume(){return this.basin.balance().surface}
 stream(a=0){return this.leak.stream(a)}
 balance(){return this.basin.balance()}
 get steerable(){return this.state==='sail'||this.state==='sea'||this.state==='seine'}
 startAtWindow(){
   this.assign(0);this.directSeine=true
   this.ocean=course(0);this.ocean.d=LENGTH
   this.elapsed=0;this.beginFall(true);this.fall()
 }
 // Sound is emitted once at contact. The pose uses the simulation clock
 // so a pause, a camera change or a repeated draw never restarts it.
 react(kind,side=1){
   const prev=this.reaction
   if(kind==='ouch'&&prev&&this.time-prev.start<(prev.kind==='ouch'?.62:.22))return
   const duration=kind==='delight'?1.22:kind==='ouch'?.84:1.03
   this.reaction={kind,start:this.time,duration,side:side<0?-1:1}
   // A pickup already has its compass bell.
   if(kind!=='delight')this.events.push(kind)
 }
 setTilt(t){this.leak.target=clamp(t,-1,1)}
 get goal(){return local(this.bearing,this.dest.landing.x,this.dest.landing.z)}
 get offset(){const b=local(this.bearing,this.boat.x,this.boat.z);return this.goal.z-b.z}
 get inWater(){return this.boat.stage==='surf'}
 get exitBlend(){return this.state==='sea'?smooth(LENGTH-14,LENGTH-9,this.ocean.d):0}
 placeAtLip(){
   const b=this.boat,t=this.time,a=.116+.016*Math.sin(3.7*t)
   const q=this.leak.point(this.stream(a),a)
   Object.assign(b,world(this.level,q.x,q.z+.22))
   b.y=q.y+.04*Math.sin(6*t)
   b.roll=-.18-.21*this.angle+.04*Math.sin(t*3)
   b.yaw=.42-this.level*Math.PI/2
 }
 launch(){
   if(this.state!=='aim')return
   this.chaseYaw=2.41;this.lookSide=0
   this.state='sail';this.elapsed=0;this.events.push('loose')
 }
 beginFall(returning){
   const b=this.boat
   if(returning){this.chaseYaw=-Math.PI/2;this.lookSide=0}
   this.jet=this.stream(returning?0:.116)
   this.age=returning?0:.116
   this.returning=returning
   this.react('tumble',this.angle||this.helm||1)
   this.dropX=returning?-this.ocean.x*.142:0
   this.dropV=returning?-this.ocean.v*.29:0
   b.stage='fall';b.size=1
   this.state='sail';this.wet=0
   this.bumpTimer=0;this.goalLock=false
   this.trail=new Float32Array(2*480);this.trailIndex=0
 }
 fall(){
   const jet=this.jet,b=this.boat,a=this.age
   const q=this.leak.point(jet,a)
   Object.assign(b,world(this.level,q.x+this.dropX+this.dropV*a,q.z+.22))
   b.y=q.y+.025;b.roll=this.returning?-.28-.42*smooth(.06,.56,a):-.15-.17*this.angle-.46*smooth(.15,.55,a)
   b.yaw=(this.returning?1.57:.42)-this.level*Math.PI/2
   b.pitch=.1*this.helm
   this.age+=DT
   if(a<jet.flight-.025)return
   const v=rotate(this.level,jet.vx+this.dropV,jet.vz)
   b.vx=v.x;b.vz=v.z;b.vy=0;b.stage='surf';this.splash=1
   this.events.push('splash');this.basin.impulse(b.x,b.z,.17*b.vx,.16*b.vz,.71)
 }
 // Predict a near miss on the first approach from sideways speed and
 // the current landing. A tap changes the active jet, never the helm.
 advise(p,dz){
   const b=this.boat
   const possible=!this.crossings&&this.level===0&&this.next===1&&!this.called&&
     !this.goalLock&&this.wet>.8&&this.dest.target<0&&p.x<.54
   const residual=dz-.17*b.vz
   // The opposite stop moves the Polar inlet just over 2.5 m. Don't
   // suggest a tap when a short coast will already carry us in.
   // Keep the helm instruction while the captain is steering toward
   // the inlet. After a long drift the tap can still reduce the gap,
   // even when the player will need a second steering correction.
   const help=possible&&this.helm>=0&&residual>(this.hint>.15?1.42:1.67)&&
     (residual<3.81||this.wet>3.2&&residual<5.34)
   this.hint=clamp(this.hint+DT*(help?5.6:-9))
   if(this.hint>0){
     const target=this.dest.landing
     const yaw=Math.atan2(target.z-b.z,target.x-b.x)-b.yaw
     this.lookAtFalls=clamp(Math.atan2(Math.sin(yaw),Math.cos(yaw)),-1.49,1.49)
   }
 }
 sail(){
   const b=this.boat,t=this.time,B=this.basin
   this.wet+=DT
   const p=local(this.bearing,b.x,b.z),dest=this.goal
   const fx=Math.cos(b.yaw),fz=Math.sin(b.yaw)
   const mid=B.sample(b.x,b.z),bow=B.sample(b.x+.36*fx,b.z+.36*fz),tail=B.sample(b.x-.36*fx,b.z-.36*fz)
   const left=B.sample(b.x-.19*fz,b.z+.19*fx),right=B.sample(b.x+.19*fz,b.z-.19*fx)
   const h=(4*mid.h+bow.h+tail.h+left.h+right.h)/8
   const u=(4*mid.u+bow.u+tail.u+left.u+right.u)/8,v=(4*mid.v+bow.v+tail.v+left.v+right.v)/8
   // Forward sail force bends towards the transverse wall. The player must
   // line up with its spray. Outside the inlet the boat heaves to at the bank.
   const dz=dest.z-p.z,dx=dest.x-p.x
   const turn=smooth(.11,1.43,this.wet),power=1-.24*mid.gold-.29*mid.cold*mid.gold
   const capture=Math.hypot(dx,dz)<1.69
   const stop=-4.89+.98*smooth(1.9,4.3,Math.abs(dz))
   let vx=clamp((stop-p.x)*2.15,-2.76,2.41)*turn*power
   // Retain the launch jet's direction even when a different wall is
   // chosen in mid-fall. The helm is relative to the new destination.
   const departure=rotate((4+this.level-this.bearing)%4,0,(1-turn)*2.62)
   vx+=departure.x
   let vz=departure.z+turn*(-this.helm*4.05*power+clamp(dz*.023,-.17,.17))
   if(this.bearing!==this.level){
     // The route to the opposite wall goes around the lion. A straight
     // rudder still slides past the bronze instead of pinning the bow.
     if(p.x>-.28&&p.x<3.2&&Math.abs(p.z-C)<1.58)
       vz+=Math.sign(p.z-C||dz||1)*1.86*(1-Math.abs(this.helm))
     if(Math.abs(dz)>3.2)vz+=clamp(dz*.38,-2,2)
   }
   if(p.z<4.91)vz+=Math.min(2.4,(4.91-p.z)*2.1)
   if(p.z>11.73)vz-=Math.min(4,(p.z-11.73)*4)
   if(Math.abs(dz)<1.18&&p.x< -2.4)this.goalLock=true
   if(this.goalLock){vx=clamp(dx*2,-3.86,0);vz=clamp(dz*2.9,-3.2,3.2)}
   const drive=rotate(this.bearing,vx,vz)
   const drag=(.021+.011*mid.gold+.009*mid.moon)*clamp(h*9,.24,1)
   const thrust=(.042+.053*turn)*(1+.46*this.wind)
   const ax=drag*(u-b.vx)+thrust*(drive.x-b.vx),az=drag*(v-b.vz)+thrust*(drive.z-b.vz)
   b.vx+=ax;b.vz+=az;B.impulse(b.x,b.z,-.13*ax,-.13*az,.015*Math.hypot(b.vx,b.vz))
   b.x+=b.vx*DT;b.z+=b.vz*DT
   this.bumpTimer-=DT
   const collision=(o,r,ice)=>{
     const x=b.x-o.x,z=b.z-o.z,d=Math.hypot(x,z)
     if(d>=r||d<.0001)return
     const dot=Math.min(0,((b.vx-(o.vx||0))*x+(b.vz-(o.vz||0))*z)/d)
     const f=ice?.24:1
     b.x+=x*(r/d-1)*f;b.z+=z*(r/d-1)*f
     b.vx-=1.31*dot*x/d*f;b.vz-=1.31*dot*z/d*f
     if(ice){
       o.x-=x*(r/d-1)*.76;o.z-=z*(r/d-1)*.76
       o.vx+=1.26*dot*x/d;o.vz+=1.26*dot*z/d
     }
     if(dot<-.23&&this.bumpTimer<=0){this.bumps++;this.splash=.4;this.events.push(ice?'clink':'bump');this.react('ouch',z*fx-x*fz);this.bumpTimer=.42}
   }
   collision(B.rock,1.16,false)
   for(const ice of this.ice)if(ice.y<.62)collision(ice,ice.radius+.23,true)
   const at=(this.trailIndex++%480)*2
   this.trail[at]=b.x;this.trail[at+1]=b.z
   const line=.032+.21*(1-Math.exp(-4.2*h))+.015*Math.sin(8*t)+.89*B.lift(b.x,b.z)
   b.vy=.68*b.vy+.23*(line-b.y);b.y=Math.max(.036,b.y+b.vy)
   if(b.vx*b.vx+b.vz*b.vz>.18)b.yaw=approachAngle(b.yaw,Math.atan2(b.vz,b.vx),.087)
   b.pitch=mix(b.pitch,clamp(1.24*(left.h-right.h)+.15*this.helm,-.39,.39),.124)
   b.roll=mix(b.roll,clamp(.05*Math.sin(t*6)+1.89*(bow.h-tail.h),-.42,.42),.12)
   if(!this.crossings)this.advise(p,dz)
   if(capture){
     this.hint=0
     this.state='rise';this.rising=0;this.from={...b};b.stage='rise'
     this.ocean=course(this.next)
     this.ocean.track=new Float32Array(105)
     this.ocean.cursor=1
     this.ocean.pickups.forEach((m,i)=>{
        if(this.roses.has(this.next*3+i)){m.got=true;m.time=-10}
     })
     this.events.push('bell');this.splash=.73
   }
 }
 rise(){
   this.rising+=DT
   const b=this.boat,r=this.rising/RISE,s=this.dest
   const a=(1-smooth(.07,.73,r))*s.stream().flight,q=s.point(s.stream(a),a)
   const f=smooth(0,.36,r),inward=smooth(.49,.9,r)
   const to=world(this.next,mix(q.x,CX,inward),q.z+.31-.76*inward)
   b.x=mix(this.from.x,to.x,f);b.z=mix(this.from.z,to.z,f)
   b.y=mix(this.from.y,mix(q.y,CY,inward),f)+.19*Math.sin(Math.PI*r)
   b.size=mix(1,.51,smooth(.4,.86,r))*(1-smooth(.74,.92,r))
   b.roll=.42*Math.sin(r*Math.PI);b.pitch=.16*Math.sin(r*TAU)
   b.yaw=approachAngle(this.from.yaw,-Math.PI/2-this.next*Math.PI/2,smooth(0,.68,r))
   this.bob()
   if(r>=1){
     this.assign(this.next);this.crossings++;this.state='sea';b.stage='ocean'
     this.elapsed=0;this.events.push('loose')
   }
 }
 bob(){
   const o=this.ocean,h=(x,d)=>waveAt(o.level,x,d,this.time,o.age)
   const {x,d}=o
   const side=Math.sin(o.yaw),ahead=Math.cos(o.yaw)
   const bow=h(x+.45*side,d+.45*ahead),stern=h(x-.45*side,d-.45*ahead)
   const beam=h(x-.24*ahead,d+.24*side)-h(x+.24*ahead,d-.24*side)
   const drop=smooth(LENGTH-1.34,LENGTH,d)
   o.pitch=mix(o.pitch,clamp(beam*1.26-.044*o.v,-.43,.43),.19)
   o.roll=mix(o.roll,clamp(Math.atan2(bow-stern,.9)-.34*drop,-.47,.47),.34)
   const keel=.37*h(x,d)+.315*(bow+stern)
   o.y=keel-.011-.11*drop-clamp(keel-stern-.44*Math.sin(o.roll),0,.097)*.77
 }
 action(down){action(this,down)}
 navigate(){
   const o=this.ocean,t=this.time,l=this.level,m=this.map
   const k=1-smooth(LENGTH-5,LENGTH,o.d)
   const lastX=o.x,lastD=o.d
   const flow=forces(this)
   if(o.surfs>=2||o.clear===2||o.best>=2.5||o.escaped)this.trials.add(l)
   const drift=.42*Math.sin(t*1.86)+flow.drift+.27*Math.sin(o.d*.79)
   const steer=(l===2?3.57:4.46)*this.helm+drift
   o.hit=Math.max(0,o.hit-DT)
   o.v=mix(o.v,steer*k,l===2?.059:.099)
   o.speed=mix(o.speed,m.speed*flow.pace*(1+.34*this.wind+.073*Math.sin(t*3.44)+.1*(l===1?this.surge:0)),.047)
   o.x=clamp(o.x+o.v*DT,-4.46,4.46)*(1-.023*smooth(LENGTH-7,LENGTH,o.d));o.d=Math.min(LENGTH,o.d+o.speed*DT)
   for(const rock of o.rocks){
     const dx=o.x-rock.x,dz=o.d-rock.d,r=rock.r+.33,d=Math.hypot(dx,dz)
     if(d>=r)continue
     o.x=rock.x+(dx<0?-1:1)*Math.sqrt(Math.max(0,r*r-dz*dz))
     if(!rock.hit){
       this.events.push(l===1?'clink':'bump');this.react('ouch',dx);this.bumps++;rock.hit=true;o.hit=.64
       o.v=(dx<0?-2.86:2.86)+.56*rock.v;o.speed*=.46;this.splash=.76
     }
   }
   for(const gem of o.pickups)if(!gem.got&&Math.hypot(o.x-gem.x,o.d-gem.d)<.92){
     gem.got=true;gem.time=t
     this.roses.add(l*3+o.pickups.indexOf(gem));this.score=this.roses.size;this.events.push('gem');this.react('delight',gem.x)
   }
   o.yaw=mix(o.yaw,Math.atan2(o.v,Math.max(3,o.speed)),.11)
   if(o.track)while(o.cursor<=104&&o.d>=o.cursor*.5){
     const a=(o.cursor*.5-lastD)/Math.max(.00001,o.d-lastD)
     o.track[o.cursor++]=mix(lastX,o.x,clamp(a))
   }
   rememberKeel(o)
   this.bob()
   if(o.d>=LENGTH){
     if(o.track)this.traces[l]={path:o.track,finished:t,outlet:this.stream().offset,
         roses:o.pickups.filter(g=>g.got).length}
     this.completed.add(l)
     this.elapsed=0;this.beginFall(true);this.fall();this.events.push('loose')
   }
 }
 step(){
   if(this.state==='sail'){
     // A rate-limited orbit keeps the horizon in view through a new
     // heading. On return start directly behind the painting's lip.
     const yaw=-.135-(this.bearing-this.level)*Math.PI*.5
     const turn=this.returning?smooth(.18,.87,this.elapsed):smooth(.22,.91,this.elapsed)
     const diff=approachAngle(this.chaseYaw,yaw,.058)-this.chaseYaw
     this.chaseYaw+=clamp(diff,-.031,.031)*turn
     this.lookSide=mix(this.lookSide,clamp(this.offset*.29,-1.4,1.4),.079)
   }
   if(this.reaction&&this.time-this.reaction.start>=this.reaction.duration)this.reaction=null
   // Keep the helm animation on the same fixed clock as the hull.
   this.rudder=mix(this.rudder,this.steerable?this.helm:0,.143)
   if(this.ride&&this.ride.d>9){
     this.time+=DT;this.splash*=.944;riverStep(this);return
   }
   this.basin.tick();this.time=this.basin.time
   this.splash*=.944;this.impact=this.leak.landing;this.surge=this.leak.surge
   if(this.ride){riverStep(this);return}
   if(this.state!=='aim')this.elapsed+=DT
   if(this.toParis&&this.state==='sail'&&this.inWater&&this.elapsed>=1.14){
     startParis(this);return
   }
   if(this.state==='aim'||(this.boat.stage==='lip'&&this.elapsed<.34))this.placeAtLip()
   else if(this.state==='rise')this.rise()
   else if(this.state==='sea')this.navigate()
   else{
     if(this.boat.stage==='lip')this.beginFall(false)
     if(this.boat.stage==='fall')this.fall()
     else this.sail()
   }
   if(this.leaks[1].surge>.53&&this.time-this.lastCrack>1.9){
     this.lastCrack=this.time
     if(this.state!=='sea'||this.level===1)this.events.push('ice')
   }
 }
}
