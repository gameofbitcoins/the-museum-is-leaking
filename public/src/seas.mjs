// Each challenge is computed in hull coordinates at 60 Hz. Water shading,
// the helm prompts and the actual collision shapes use the same positions.
import {DT,clamp,smooth,mix,passages} from './basin.mjs'

export const channel=d=>1.92*Math.cos(.224399475*(d-11))-.18+.28*Math.sin(.45*d+.7)
export const crest=(x,d,t)=>13-1.84*t+.13*x*x-d
export const breakerDistance=(x,d,t)=>((crest(x,d,t)+110)%20)-10
export function course(level){
  const dir=level%2?-1:1
  const pickups=[1.68,-2.24,1.34].map((x,i)=>({x:dir*x,d:11+14*i,got:false}))
  const layout=[
    [[-1.5,10,.85],[.34,17.8,.81],[3.13,24,.95],[1.19,31,.89],[-2.98,38,.85],[-.83,43,.76]],
    [[1.68,10,.84],[-2.1,17.8,.78],[2.1,17.8,.77],[-1.94,31.5,.86],[1.94,31.5,.88],[1.3,43,.8]],
    [[-1.82,8,.76],[3.32,17.8,.87],[.76,23,.86],[-3.45,31,.78],[-1.57,39,.83],[3.4,43,.85]],
    [[1.85,9,.96],[-2.35,16,.73],[-3.4,25,.86],[3.21,33,.78],[1.93,40,.94],[-3.56,44,.76]]
  ]
  const rocks=layout[level].map(([x,d,r],id)=>({x,d,r,id,v:0}))
  const o={x:0,d:0,v:0,speed:passages[level].speed,roll:0,pitch:0,y:0,yaw:0,hit:0,rocks,pickups,level,
    age:0,crest:breakerDistance(0,0,0),caught:-1,surfs:0,boost:0,brake:0,clear:0,ribbon:0,streak:0,best:0,
    pull:0,resist:0,escaped:false,action:false,flash:0}
  if(level===1)moveIce(o)
  return o
}
function moveIce(o){
  for(let i=0;i<2;i++){
    const t=o.age*(i?1.76:1.48)+i*2.32
    const centre=.52*Math.sin(t*.83+.1),gap=2.13+.91*Math.sin(t)
    for(let side=0;side<2;side++){
      const rock=o.rocks[1+i*2+side]
      const x=centre+(side?gap:-gap)
      rock.v=o.age?(x-rock.x)/DT:0;rock.x=x
    }
  }
}
export function action(g,down){
  if(g.state!=='sea')return
  const o=g.ocean
  if(o.level===1)o.action=down
  if(o.level!==0||!down||o.d>43||o.crest>4.6||o.crest<-.85)return
  const id=Math.round((o.crest-crest(o.x,o.d,o.age))/20)
  if(id===o.caught)return
  o.caught=id;o.surfs++
  o.boost=1.5;o.speed+=1.75;o.flash=1
  g.splash=.89;g.events.push('surf')
}
export function forces(g){
  const o=g.ocean,l=o.level
  o.age+=DT;o.boost=Math.max(0,o.boost-DT);o.flash=Math.max(0,o.flash-DT)
  let drift=0,pace=1
  if(l===0){
    const prior=o.crest
    o.crest=breakerDistance(o.x,o.d,o.age)
    if(o.boost>0)pace+=.67*smooth(0,.86,o.boost)
    else if(prior>=0&&o.crest<0&&o.d<43){
      o.speed*=.65;g.splash=.66;g.events.push('wash')
    }
  }else if(l===1){
    moveIce(o)
    o.brake=mix(o.brake,o.action?1:0,.14)
    pace=1-.68*o.brake
    // Count a clean pass only if the hull went between the moving faces.
    for(const i of [1,3]){
      const a=o.rocks[i],b=o.rocks[i+1]
      if(!a.passed&&o.d>a.d+.99){
        a.passed=true
        if(a.inside&&!a.hit&&!b.hit){o.clear++;o.flash=1;g.events.push('slip')}
      }
      if(Math.abs(o.d-a.d)<.095&&o.x>a.x&&o.x<b.x)a.inside=true
    }
  }else if(l===2){
    const gap=Math.abs(o.x-channel(o.d))
    o.ribbon=1-smooth(.63,1.32,gap)
    o.streak=o.ribbon>.52?o.streak+DT:0
    o.best=Math.max(o.streak,o.best)
    if(o.streak>=1.15&&o.streak<1.15+DT){g.events.push('slip');o.flash=1}
    pace=.64+o.ribbon*.43+.45*smooth(.45,1.3,o.streak)
  }else{
    // Inward drag plus clockwise circulation around the same funnel
    // used for the water displacement. Countersteering builds an escape.
    const dx=o.x-1.42,dz=o.d-27,r2=dx*dx+dz*dz
    const reach=Math.exp(-.018*r2),throat=Math.exp(-.092*r2)
    const force=clamp((-dz*.97-dx*.49)*reach,-3.86,3.86)
    o.pull=o.escaped?0:force
    if(!o.escaped){
      drift=o.pull
      pace=1-.65*throat
      if(o.d>15&&o.d<34&&Math.abs(o.pull)>1.26){
        o.resist=clamp(o.resist+(o.pull*g.helm<-.58?1.23:-.45)*DT)
        if(o.resist>=1){
          o.escaped=true;o.boost=2.05;o.flash=1
          o.speed+=1.64;g.splash=1;g.events.push('surf')
        }
      }
    }else pace+=.51*smooth(0,1.29,o.boost)
  }
  return {pace,drift}
}
