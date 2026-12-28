// One fixed hall. x and z are in metres. Each frame has local coordinates
// with +z pointing into the room. Only the camera moves between walls.
export const W=128,H=W,DX=17.6/W,DT=1/60,COUNT=W*H,C=8.6
export const CX=-.38,CY=3.18,FW=5.6,FH=3.73
export const PAINT_W=FW*.832,PAINT_H=FH*.738,LIP=(.5-.355-.131)/.738
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b))
export const mix=(a,b,t)=>a+(b-a)*t
export function smooth(a,b,x){const f=clamp((x-a)/(b-a));return f*f*(3-2*f)}
const cos=[1,0,-1,0],sin=[0,1,0,-1]
export function rotate(i,x,z){return {x:x*cos[i]+z*sin[i],z:-x*sin[i]+z*cos[i]}}
export function world(i,x,z){const p=rotate(i,x,z-C);p.z+=C;return p}
export function local(i,x,z){return world((4-i)%4,x,z)}
export const grid=(x,z)=>[x/DX+W*.5-.5,(z-C)/DX+H*.5-.5]
export const X=i=>((i%W)+.5-W*.5)*DX,Z=i=>(Math.floor(i/W)+.5-H*.5)*DX+C
export const passages=[
 {name:'The Tempest',art:'storm',sky:'squall',rate:1.82,jet:1,width:1,tempo:1,color:[.09,.71,.74],hint:'Ride the breaking wave',speed:4.5,amplitude:1.27},
 {name:'Polar Surge',art:'aurora',sky:'fjord',rate:1.65,jet:1.17,width:1,tempo:1.09,color:[.28,.79,1],hint:'Thread the ice floes',speed:5.2,amplitude:.84},
 {name:'The Midas Flood',art:'midas',sky:'empire',rate:1.73,jet:.84,width:.91,tempo:.76,color:[1,.56,.084],hint:'Push through liquid gold',speed:3.85,amplitude:.69},
 {name:'Moon’s Undertow',art:'moon',sky:'vesper',rate:1.94,jet:1.05,width:1.03,tempo:1.04,color:[.66,.36,1],hint:'Escape the whirlpool',speed:4.65,amplitude:1.11}
]
export function breaker(t,impact,x,z){
  const dx=x-impact.x-.103
  if(Math.abs(dx)>3.6)return 0
  // The first upwelling under the sheet splits into separate knuckles.
  // The outgoing bore runs through the standing wave a moment later.
  // Keep the lift sampled by the hull and ice in sync with bedVert.
  const knuckle=Math.sin(dx*8.3-t*5.1)
  const toe=z-impact.z-.34+.13*dx*dx+.106*knuckle
  const pulse=clamp(impact.q*.55)
  const foam=Math.abs(toe)<.71?pulse*(.155+.064*knuckle+.067*impact.roll)*Math.exp(-.69*dx*dx-17*toe*toe):0
  const bow=z-impact.z+.114*dx*dx-impact.front-.064*knuckle
  const wash=foam+(impact.roll>0&&Math.abs(bow)<.78?.209*impact.roll*Math.exp(-.44*dx*dx-14*bow*bow):0)
  const dz=z-impact.z-1.31+.153*dx*dx-.24*Math.sin(t*3.6)+.09*Math.sin((dx+.103)*6.+t*3)
  if(Math.abs(dz)>1.1)return wash
  return wash+(.365+.146*Math.sin(dx*7+t*3.1)+.071*Math.sin(dx*13-t*4.1))*(.55+.23*impact.roll)*pulse*Math.exp(-dx*dx*.36-10.2*dz*dz)
}

// The leading edge reaches the sill at the maximum of the existing
// discharge curve. Heavy gold breaks on every other surge. The floes
// follow their own longer pulse. Phase zero is the instant of release.
export function outlet(leak,uniform){
 const jet=leak.stream()
 uniform.set(.5+jet.offset/PAINT_W,jet.width*1.13/PAINT_W,jet.phase,jet.omega)
}

class Leak{
 constructor(level){
   this.level=level;this.map=passages[level]
   this.angle=this.target=[.46,-.43,.38,-.48][level]
   this.time=this.tiltSpeed=this.inAir=this.emitted=this.head=0
   this.packets=[];this.history=[];this.impact={x:0,z:1.3,q:0}
 }
 stream(age=0){return this.history[Math.min(this.history.length-1,Math.max(0,Math.round(age/DT)))]}
 point(s,age,across=0){
   // Free-surface height above the ballistic centreline. Gravity stretches
   // the wave into a thin sheet. Its lift has vanished before it lands.
   const swell=s.lift*(1-smooth(.085,.36,age))
   return {x:s.x+s.vx*age+across*s.width*(1+age*.2),y:s.y+s.vy*age-4.905*age*age+swell+across*s.width*Math.sin(s.rot),z:s.z+s.vz*age}
 }
 update(basin){
   // Tilting an already pouring frame frees a short surge. Keep it in
   // the falling packets until impact, including its momentum and dye.
   this.head=Math.max(0,this.head-DT/2.65)
   const flush=smooth(0,1,this.head)
   this.tiltSpeed=(this.tiltSpeed+.083*(this.target-this.angle))*.59
   this.angle+=this.tiltSpeed
   this.time=basin.time
   const m=this.map,a=this.angle,t=this.time+this.level*3.22,rot=-.213*a
   const pulse=this.surge=this.level===1?(.5+.5*Math.sin(t*2.08))**5:0
   const q=m.rate*(1+.12*Math.sin(3.5*t)+.068*Math.sin(7*t))*(this.level===1?.74+1.2*pulse:1)*(1+.61*flush)
   const offset=.17+1.37*a+.054*Math.sin(2.3*t)
   const lip=FH*.355,x=CX+offset*Math.cos(rot)+lip*Math.sin(rot),y=CY+offset*Math.sin(rot)-lip*Math.cos(rot)
   const vz=(2.59+.1*Math.sin(3.6*t))*m.jet+.64*pulse+.98*flush
   const vx=(1.48+.22*pulse+.61*flush)*a+.055*Math.sin(t*4.8),vy=-.54
   const flight=(vy+Math.sqrt(vy*vy+19.62*(y-.13)))/9.81
   const omega=this.level===1?2.08:this.level===2?1.75:3.5
   const phase=(omega*t-(this.level===1?Math.PI*.5:this.level===2?.515:1.03))%(Math.PI*2)
   const crest=(.5+.5*Math.cos(phase))**8
   const lift=(.102+.026*flush)*crest
   const s={x,y,z:.06,vz,vx,vy,q,flight,rot,offset,omega,phase,crest,lift,width:m.width*(1.17+.12*Math.sin(t*3))*Math.sqrt(q/1.78),born:this.time}
   this.history.unshift(s);if(this.history.length>64)this.history.pop()
   this.packets.push(s);this.inAir+=q*DT;this.emitted+=q*DT
   for(let i=this.packets.length-1;i>=0;i--){
     const r=this.packets[i]
     if(this.time-r.born<r.flight)continue
     this.inAir-=r.q*DT;this.packets.splice(i,1)
     const p=this.point(r,r.flight)
     // Track the crest that has actually landed, delayed by the flight
     // of its packet. The floor and hull sample the same outgoing wave.
     const since=(((r.phase+1.19)%(2*Math.PI))-1.19)/r.omega
     const roll=smooth(-.25,.04,since)*(1-smooth(.51,1.33,since))*clamp(r.q*.63)
     this.impact={x:p.x,z:p.z,q:r.q,front:.41+1.86*since,roll}
     this.landing=world(this.level,p.x,p.z)
     basin.inject(this,r)
   }
 }
}
const field=()=>new Float32Array(COUNT)
const pigments=()=>Array.from({length:4},field)
// Replaying starts from the same settled pool. Copy the 64-tick solution
// before play can disturb it so a restart does not stall the render thread.
let settled
export class Basin{
 constructor(snapshot=settled){
   if(snapshot&&typeof structuredClone==='function'){
     Object.assign(this,structuredClone(snapshot))
     this.sources=this.sources.map(src=>Object.assign(new Leak(src.level),src,{map:passages[src.level]}))
     return
   }
   this.time=0;this.sources=passages.map((_,i)=>new Leak(i))
   this.depth=field();this.east=field();this.south=field();this.ground=field()
   this.u=field();this.v=field();this.c=field();this.visc=field()
   this.du=field();this.dv=field();this.dh=field();this.curlX=field();this.curlZ=field()
   this.turnX=field();this.turnZ=field();this.churnX=field();this.churnZ=field();this.sink=field();this.eddy=field();this.solid=new Uint8Array(COUNT)
   this.dye=pigments();this.dd=pigments()
   this.initial=new Float64Array(4);this.drained=new Float64Array(4)
   this.ice=[];this.nextIce=0;this.flake=0
   this.rock={x:0,z:C,r:.84}
   for(let i=0;i<COUNT;i++){
     const x=X(i),z=Z(i)-C,ax=Math.abs(x),az=Math.abs(z)
     const d=Math.hypot(x,z),side=Math.min(ax,az)
     if(d<this.rock.r){this.solid[i]=1;continue}
     const bank=2.71+.28*Math.cos(1.71*x+.95*z)+.2*Math.sin(1.9*z-.82*x)
     const wx=x-4.52,wz=z+.18,eddy=Math.exp(-.56*(wx*wx+wz*wz))
     // Impinging jets shed vortices in the lee of the plinth. A time-
     // varying circulation force rolls interfaces into the neighbouring jets.
     const stir=Math.exp(-.183*(d-2.2)**2)
     const tunnel=Math.sin(Math.atan2(z,x)*4+.91*d)
     this.turnX[i]=-z*stir*.56;this.turnZ[i]=x*stir*.56
     this.churnX[i]=(x*tunnel-.47*z)*stir*.57
     this.churnZ[i]=(z*tunnel+.47*x)*stir*.57
     this.eddy[i]=eddy;this.curlX[i]=-wz*eddy;this.curlZ[i]=wx*eddy
     this.ground[i]=.041*d+.18*Math.max(0,side-bank)**2+.14*Math.max(0,d-7.5)**2-.125*eddy
     // Drain under the lion and through recessed skirting. The four jets
     // remain connected in a common pool instead of filling the whole room.
     this.sink[i]=2.15*smooth(2.24,.81,d)+.028+.58*smooth(6.8,8.4,d)
     const h=Math.max(0,.37-this.ground[i])*.88
     this.depth[i]=h
     const type=ax<az?(z<0?0:2):(x<0?1:3)
     this.dye[type][i]=h;this.initial[type]+=h*DX*DX
     this.east[i]=-x*h*.084;this.south[i]=-z*h*.084
   }
   for(let i=0;i<64;i++)this.tick()
   if(typeof structuredClone==='function')settled=structuredClone(this)
 }
 // The comparison keeps every jet, tilt and impact impulse. Replace just
 // the gold with the same mass of Tempest water, including the settled pool.
 replaceGold(){
   if(this.waterOnlyGold)return
   this.waterOnlyGold=true
   const [water,,gold]=this.dye
   for(let i=0;i<COUNT;i++)water[i]+=gold[i]
   gold.fill(0)
   for(const ledger of [this.initial,this.drained]){
     ledger[0]+=ledger[2];ledger[2]=0
   }
 }
 inject(leak,packet){
   const {x,z}=leak.landing,n=leak.level
   const vel=rotate(n,packet.vx,packet.vz*1.19)
   const [a,b]=grid(x,z)
   const rx=n%2===0?packet.width/DX:3.63,rz=n%2===0?3.63:packet.width/DX
   const x0=Math.max(1,Math.floor(a-rx)),x1=Math.min(W-2,Math.ceil(a+rx))
   const z0=Math.max(1,Math.floor(b-rz)),z1=Math.min(H-2,Math.ceil(b+rz))
   let sum=0
   for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++)sum+=Math.max(0,1-((i-a)/rx)**2-((j-b)/rz)**2)
   const scale=packet.q*DT/(DX*DX*sum)
   for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
     const k=j*W+i,h=scale*Math.max(0,1-((i-a)/rx)**2-((j-b)/rz)**2)
     this.depth[k]+=h;this.dye[n===2&&this.waterOnlyGold?0:n][k]+=h
     this.east[k]+=h*(vel.x+.49*(i-a)/rx);this.south[k]+=h*(vel.z+.49*(j-b)/rz)
   }
 }
 // Well-balanced shallow water flux. Pigments follow the very same face
 // flux as water. A small exchange term smooths the contact discontinuity.
 face(i,j,vertical,k){
    const h=this.depth,B=this.ground
    if((h[i]<1e-8&&h[j]<1e-8)||this.solid[i]||this.solid[j])return
    const top=Math.max(B[i],B[j])
    const a=Math.max(0,h[i]+B[i]-top),b=Math.max(0,h[j]+B[j]-top)
    if(a+b<1e-9)return
    const U=vertical?this.v:this.u,V=vertical?this.u:this.v
    const L=U[i],R=U[j],l=V[i],r=V[j]
    const c=Math.max(Math.abs(L)+this.c[i],Math.abs(R)+this.c[j])
    const A=.5*k*(c+L)*a,D=.5*k*(R-c)*b
    const mass=A+D
    const diffusion=k*(this.visc[i]+this.visc[j])*.5/DX*Math.min(a,b)
    const normal=A*L+D*R+diffusion*(L-R)
    const across=A*l+D*r+diffusion*(l-r)
    const pressure=2.4525*k*(a*a-b*b)
    const N=vertical?this.dv:this.du,T=vertical?this.du:this.dv
    this.dh[i]-=mass;this.dh[j]+=mass
    N[i]+=pressure-normal;N[j]+=pressure+normal
    T[i]-=across;T[j]+=across
    const diff=.19*Math.min(A,-D)
    const f=(Math.max(0,mass)+diff)/Math.max(h[i],1e-12),g=(Math.min(0,mass)-diff)/Math.max(h[j],1e-12)
    for(let n=0;n<4;n++){
      const m=this.dye[n],dm=this.dd[n],flux=f*m[i]+g*m[j]
      dm[i]-=flux;dm[j]+=flux
    }
 }
 flow(){
   const h=this.depth,X=this.east,Z=this.south
   const [sea,frost,gold,moon]=this.dye
   let left=DT
   while(left>1e-7){
     let max=1.5
     for(let i=0;i<COUNT;i++){
       if(h[i]<.00002){this.u[i]=this.v[i]=this.c[i]=this.visc[i]=0;continue}
       const inv=1/Math.max(.012,h[i])
       const u=this.u[i]=clamp(X[i]*inv,-4,4),v=this.v[i]=clamp(Z[i]*inv,-4,4)
       const c=this.c[i]=Math.sqrt(9.81*h[i])
       const g=gold[i]*inv,f=frost[i]*inv
       const nu=this.visc[i]=.003+.071*g+.18*g*f
       max=Math.max(max,Math.max(Math.abs(u),Math.abs(v))+c+2*nu/DX)
     }
     const dt=Math.min(left,.405*DX/max),k=dt/DX;left-=dt
     this.dh.fill(0);this.du.fill(0);this.dv.fill(0);for(const dd of this.dd)dd.fill(0)
     for(let i=0;i<COUNT;i++){
       if(i%W!==W-1)this.face(i,i+1,false,k)
       if(i<COUNT-W)this.face(i,i+W,true,k)
     }
     const swirl=4.26+1.54*Math.sin(1.33*this.time)
     const wake=1.03+.52*Math.cos(this.time*1.13)
     const beat=.91*Math.sin(this.time*1.98)
     for(let i=0;i<COUNT;i++){
       const d=Math.max(0,h[i]+this.dh[i])
       if(d===0){h[i]=X[i]=Z[i]=0;continue}
       const frac=this.sink[i]*dt,remaining=1-frac
       for(let n=0;n<4;n++){
          const a=this.dye[n],m=Math.max(0,a[i]+this.dd[n][i])
          this.drained[n]+=frac*m*DX*DX;a[i]=m*remaining
       }
       const inv=1/Math.max(.0001,d*remaining)
       const g=gold[i]*inv,f=frost[i]*inv,l=moon[i]*inv
       // Cold gold thickens on contact, and an incoming stream can dilute
       // the lunar torque. All species share a single momentum vector.
       const drag=.57+.78*g-.17*f+4.25*g*f+.009/Math.max(.008,d)
       const spin=swirl*l*d*dt,damp=1/(1+dt*drag)
       let x=(X[i]+this.du[i]+spin*this.curlX[i]+d*dt*(this.turnX[i]*wake+this.churnX[i]*beat))*damp
       let z=(Z[i]+this.dv[i]+spin*this.curlZ[i]+d*dt*(this.turnZ[i]*wake+this.churnZ[i]*beat))*damp
       if((x<0&&(i%W===0||this.solid[i-1]))||(x>0&&(i%W===W-1||this.solid[i+1])))x=0
       if((z<0&&(i<W||this.solid[i-W]))||(z>0&&(i>=COUNT-W||this.solid[i+W])))z=0
       h[i]=d*remaining;X[i]=clamp(x,-4*d,4*d)*remaining;Z[i]=clamp(z,-4*d,4*d)*remaining
     }
   }
 }
sample(x,z){
   const [a,b]=grid(x,z),i=clamp(Math.floor(a),0,W-2),j=clamp(Math.floor(b),0,H-2)
   let h=0,u=0,v=0,gold=0,cold=0,moon=0
   for(let r=j;r<=j+1;r++)for(let c=i;c<=i+1;c++){
     const k=r*W+c,w=Math.max(0,1-Math.abs(c-a))*Math.max(0,1-Math.abs(r-b))
     h+=w*this.depth[k];u+=w*this.east[k];v+=w*this.south[k]
     cold+=w*this.dye[1][k];gold+=w*this.dye[2][k];moon+=w*this.dye[3][k]
   }
   const inv=1/Math.max(.008,h)
   return {h,u:clamp(u*inv,-4,4),v:clamp(v*inv,-4,4),gold:gold*inv,cold:cold*inv,moon:moon*inv}
 }
 lift(x,z){
    const index=Math.abs(x)>Math.abs(z-C)?(x<0?1:3):(z<C?0:2)
    const p=local(index,x,z)
    return breaker(this.time,this.sources[index].impact,p.x,p.z)*(index===2?.59:1)
 }
 impulse(x,z,du,dv,slap=0){
   const [a,b]=grid(x,z)
   for(let j=Math.floor(b)-3;j<=Math.ceil(b)+3;j++)for(let i=Math.floor(a)-3;i<=Math.ceil(a)+3;i++){
     const k=j*W+i,l=i-a,r=j-b,h=this.depth[k],w=1-(l*l+r*r)/11
     if(w<=0||!h||i<0||i>=W)continue
     this.east[k]+=w*h*(du+slap*l);this.south[k]+=w*h*(dv+slap*r)
   }
 }
 driftIce(){
   const src=this.sources[1],jet=src.stream(),t=this.time
   if(t>=this.nextIce&&this.ice.length<34){
     const id=++this.flake,v=rotate(1,jet.vx,jet.vz)
     this.ice.push({source:jet,id,born:t,spin:id*2.7,x:0,z:0,y:0,radius:.07+.066*(1+Math.cos(13.47*id)),across:.88*Math.sin(id*2.342),vx:v.x,vz:v.z})
     this.nextIce=t+.228-.12*src.surge
   }
   for(let i=this.ice.length-1;i>=0;i--){
     const a=this.ice[i],age=t-a.born
     if(age<a.source.flight){
       const p=src.point(a.source,age,a.across)
       Object.assign(a,world(1,p.x,p.z+.17));a.y=p.y+.07;continue
     }
     const f=this.sample(a.x,a.z),du=(f.u-a.vx)*.09,dv=(f.v-a.vz)*.09
     a.vx+=du;a.vz+=dv;a.x+=a.vx*DT;a.z+=a.vz*DT;a.spin+=DT*(a.vx+1.3*a.vz)
     a.y=.028+.20*(1-Math.exp(-f.h*4.2))+this.lift(a.x,a.z)*smooth(0,.12,f.h)
     a.radius-=DT*(.005+.24*f.gold+.07*f.moon)
     if(age>7||f.h<.005||Math.hypot(a.x,a.z-C)<.88||a.radius<.02)this.ice.splice(i,1)
     else this.impulse(a.x,a.z,-.028*du,-.028*dv)
   }
 }
 tick(){
   this.time+=DT
   for(const source of this.sources)source.update(this)
   this.flow();this.driftIce()
 }
 balance(){
   const sum=a=>a.reduce((n,x)=>n+x,0)
   const byType=this.dye.map((m,i)=>sum(m)*DX*DX+this.drained[i]-this.initial[i]-this.sources[i].emitted+this.sources[i].inAir)
   if(this.waterOnlyGold){
     const carried=this.sources[2].emitted-this.sources[2].inAir
     byType[0]-=carried;byType[2]+=carried
   }
   const surface=sum(this.depth)*DX*DX,drained=sum(this.drained)
   const air=this.sources.reduce((v,s)=>v+s.inAir,0),source=this.sources.reduce((v,s)=>v+s.emitted,0)
   return {surface,drained,air,source,byType,error:surface+drained+air-source-sum(this.initial)}
 }
}
