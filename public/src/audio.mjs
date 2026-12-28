// Sound recordings with equal-power stereo positioning, smooth loop seams
// and a sparse network of filtered early/late gallery reflections.
export class MuseumAudio {
  constructor(){
    this.muted=false; this.failed=false
    this.opus=!window.assets&&!!new Audio().canPlayType('audio/ogg; codecs="opus"')
    const read=keys=>Promise.all(keys.map(async key=>{
      const url=window.assets?.['audio/'+key+'.wav']??'./audio/'+key+'.wav'
      let r
      if(this.opus)try{r=await fetch('./listen/'+key+'.ogg',{priority:'low'})}catch{}
      if(!r?.ok)r=await fetch(url,{priority:'low'})
      if(!r.ok)throw Error(key)
      return [key,await r.arrayBuffer()]
    })).catch(()=>{this.failed=true})
    const front=['hinge','tumble','sail','splash','spray','cascade','tide','knock','ouch','ice']
    const later=['gold','vortex','paris','metro','bell','drain','burst']
    this.data=read(front)
    this.background=new Promise(resolve=>{
      this.loadScenes=()=>{this.loadScenes=()=>{};resolve(read(later))}
    })
    if(window.assets||new URLSearchParams(location.search).has('test'))this.loadScenes()
  }
  start(context){
    if(this.failed)return
    if(this.ctx){if(this.ctx.state==='suspended'&&this.now==null)this.ctx.resume();return}
    const c=this.ctx=context??new AudioContext()
    this.master=c.createGain();this.master.gain.value=this.muted?0:.85
    const limit=c.createDynamicsCompressor();limit.threshold.value=-9;limit.knee.value=9;limit.ratio.value=5
    this.master.connect(limit).connect(c.destination)
    this.send=c.createGain();this.send.gain.value=.31
    for(const [i,d] of [.047,.071,.113,.164,.223].entries()){
      const delay=c.createDelay(1);delay.delayTime.value=d
      const decay=c.createGain();decay.gain.value=.51-i*.041
      const low=c.createBiquadFilter();low.frequency.value=4600-500*i
      const pan=c.createStereoPanner();pan.pan.value=(i%2?1:-1)*(.8-i*.09)
      this.send.connect(delay).connect(low).connect(decay)
      decay.connect(delay);decay.connect(pan).connect(this.master)
    }
    const decode=rows=>Promise.all(rows.map(async ([k,d])=>{
        try{return [k,await c.decodeAudioData(d)]}
        catch(e){
          if(!this.opus)throw e
          const wav=await fetch('./audio/'+k+'.wav')
          return [k,await c.decodeAudioData(await wav.arrayBuffer())]
        }
      }))
    this.data.then(decode).then(async buffers=>{
      this.buffers=Object.fromEntries(buffers)
      this.sea=this.play('tide',0,0,1,true)
      this.fall=this.play('cascade',0,0,1,true)
      this.polar=this.play('cascade',0,0,1.34,true,1.57)
      this.polar.filter.frequency.value=6800
      this.hiss=this.play('cascade',0,0,1.24,true,.73)
      this.hiss.filter.type='highpass';this.hiss.filter.frequency.value=3500
      for(const cue of this.pending||[])this.event(...cue)
      this.pending=null
      Object.assign(this.buffers,Object.fromEntries(await this.background.then(decode)))
      this.rail=this.play('metro',0,0,1,true)
      this.rail.filter.frequency.value=3710
      this.city=this.play('paris',0,0,1,true)
      this.gold=this.play('gold',0,0,.86,true)
      this.vortex=this.play('vortex',0,0,1,true)
      for(const cue of this.later||[])this.event(...cue)
      this.later=null
    }).catch(()=>{this.failed=true})
  }
  play(name,volume,position,rate=1,loop=false,start=0,delay=0){
    const c=this.ctx,src=c.createBufferSource()
    let buf=this.buffers[name]
    if(loop){
      const n=Math.round(.32*buf.sampleRate)
      const len=buf.length-n
      const out=c.createBuffer(buf.numberOfChannels,len,buf.sampleRate)
      for(let ch=0;ch<buf.numberOfChannels;ch++){
        const a=buf.getChannelData(ch),dst=out.getChannelData(ch)
        dst.set(a.subarray(n))
        for(let j=0;j<n;j++) dst[len-n+j]=a[len+j]*Math.cos(1.5708*j/n)+a[j]*Math.sin(1.5708*j/n)
      }
      buf=out
    }
    src.buffer=buf;src.loop=loop;src.playbackRate.value=rate
    const gain=c.createGain(),pan=c.createStereoPanner(),filter=c.createBiquadFilter()
    filter.frequency.value=19000;gain.gain.value=volume;pan.pan.value=position
    // Roll off the close microphone's low knocks under the hull wash.
    if(name==='tide'){
      const bass=c.createBiquadFilter()
      bass.type='lowshelf';bass.frequency.value=310;bass.gain.value=-8
      src.connect(bass).connect(filter)
    }else src.connect(filter)
    filter.connect(pan).connect(gain);gain.connect(this.master);gain.connect(this.send)
    src.start((this.now??c.currentTime)+delay,start)
    return {src,gain,pan,filter}
  }
  // Dot the emitter direction with the listener's world-space right axis.
  pan(x,z,fallback){
    if(!this.head)return fallback
    const {px,pz,rx,rz}=this.head,dx=x-px,dz=z-pz
    const right=(dx*rx+dz*rz)/Math.max(.75,Math.hypot(dx,dz))
    return Math.max(-.91,Math.min(.91,right*1.65))
  }
  event(name,x=0){
    if(!this.buffers){
      if(this.ctx&&!this.failed){
        this.pending??=[]
        if(this.pending.length===4)this.pending.shift()
        this.pending.push([name,x])
      }
      return
    }
    if(!this.city&&['bell','gem','burst','miss'].includes(name)){
      this.later??=[];this.later.push([name,x]);return
    }
    const pan=this.inside?this.oceanPan??0:name==='ice'?(this.icePan??0):this.pan(x,this.z??.2,Math.min(.88,Math.max(-.88,x*.27)))
    // Keep the mouse close to the boat and let the knock sound first.
    if(name==='ouch'||name==='tumble'){
      const t=this.now??this.ctx.currentTime
      const pitch=1+.052*Math.sin(3.5*t+1.3*x)
      if(this.squeak&&t<this.squeak.end){
        this.squeak.gain.gain.setTargetAtTime(0,t,.014)
      }
      const volume=name==='ouch'?1.75:.67
      const rate=pitch*(name==='ouch'?1.06:1.16)
      const delay=name==='ouch'?.064:0
      const cue=this.play(name,volume,pan*.57,rate,false,0,delay)
      cue.end=t+delay+this.buffers[name].duration/rate
      this.squeak=cue
    }
    if(name==='burst')this.play('burst',.92,0,.97,false,0)
    if(name==='ice')this.play('ice',.41*(this.iceVolume??.5),pan,.91,false,0)
    if(name==='clink')this.play('ice',.19,pan,1.54,false,.19)
    if(name==='surf'){
      this.play('sail',.53,pan,1.08,false,.12)
      this.play('spray',1.06,pan,.93,false,.055,.08)
    }
    if(name==='wash')this.play('splash',.47,pan,1.07,false,.096)
    if(name==='slip')this.play('spray',.71,pan,this.medium===2?.66:1.26,false,.085)
    if(name==='turn')this.play('hinge',2.32,pan,.93+pan*.23,false,.26)
    if(name==='loose')this.play('sail',.72,pan,.99,false,.088)
    if(name==='bump')this.play('knock',.89,pan,.88,false,.143)
    if(name==='splash'){
      this.play('splash',.86,pan,.93,false,.087)
      this.play('spray',this.medium===2?.54:1.16,pan,this.medium===2?.61:.85,false,.026)
    }
    if(name==='miss'){
      this.play('splash',.46,pan,.75,false,.085)
      this.play('drain',7.6,pan,.93,false,.016)
    }
    if(name==='bell')this.play('bell',2.87,pan,.95,false,.219)
    if(name==='gem')this.play('bell',1.54,pan,1.83,false,.219)
  }
  setGain(state){
    if(this.master)this.master.gain.setTargetAtTime(state&&!this.muted?.85:0,this.ctx.currentTime,.045)
  }
  update(s,overview,camera){
    if(!this.fall)return
    const b=s.boat,t=this.now??this.ctx.currentTime
    const inside=this.inside=s.state==='sea'&&!camera?.userData?.touring
    const o=s.ocean
    this.medium=s.level;this.z=b.z
    if(camera){
      const e=camera.matrixWorld.elements
      this.head={px:e[12],pz:e[14],rx:e[0],rz:e[2]}
    }
    const set=(param,v)=>param.setTargetAtTime(v,t,.102)
    // In the museum each liquid has its own emitter. In a seascape the
    // close hull wash takes over. Re-open the room as the gilt edge appears.
    const exterior=inside?1-s.exitBlend:0
    const focus=camera?.userData?.city?1:0
    const open=s.ride&&!camera?.userData?.touring?Math.max(0,Math.min(1,(s.ride.time-2.1)/2.4)):0
    const room=(1-.77*focus)*(1-open)
    // Low-pass the boulevard behind the glass, open it up near the sill.
    let near=0,balance=0
    if(this.head&&!inside){
      const {px,pz}=this.head,sign=px<0?-1:1,back=pz>8.6
      const a=[7.02*sign,back?17.6:-.4],b=[9*sign,back?15.62:1.58]
      const dist=([x,z])=>Math.hypot(px-x,pz-z)
      const source=dist(a)<dist(b)?a:b
      near=1/(1+.146*dist(source)**2)
      balance=this.pan(...source,0)
    }
    if(this.city){
      set(this.city.filter.frequency,630+2330*near+3300*focus+6650*open)
      set(this.city.gain.gain,(.3+2.2*near+5.85*focus+3.88*open)*(1-exterior))
      set(this.city.pan.pan,balance*(focus?.14:.74)*(1-open))
      const rail=camera?.userData?.rail
      const passing=rail==null?0:Math.max(0,Math.min(1,(1.46-Math.abs(rail))*1.57))
      set(this.rail.gain.gain,2.74*passing**2*(3-2*passing))
      set(this.rail.pan.pan,rail==null?0:Math.tanh(rail)*.82)
    }
    const wind=inside?Math.min(1,o.speed/5):Math.min(1,Math.hypot(b.vx,b.vz)*.42)
    this.oceanPan=inside?Math.max(-.65,Math.min(.65,o.v*.13)):0
    const point=(index)=>{
      const l=s.leaks[index],p=l.landing
      const d=this.head?Math.hypot(this.head.px-p.x,this.head.pz-p.z):5
      const pan=this.pan(p.x,p.z,0)
      const near=1/(1+.029*d*d)
      return {pan,level:Math.sqrt(l.impact.q/1.78)*(.105+.97*near)*(1-exterior)*room}
    }
    const a=point(0),i=point(1),g=point(2),v=point(3)
    this.icePan=i.pan;this.iceVolume=i.level+(s.level===1?exterior:0)
    set(this.send.gain,.32-.26*exterior-.258*open)
    set(this.polar.gain.gain,.58*i.level)
    set(this.polar.pan.pan,i.pan)
    set(this.polar.src.playbackRate,1.17+.28*s.leaks[1].surge)
    if(this.gold){
      set(this.gold.gain.gain,1.21*g.level+(s.level===2?1.05*exterior:0))
      set(this.gold.pan.pan,g.pan*.9*(1-exterior)+this.oceanPan*.42)
      set(this.vortex.gain.gain,1.08*v.level+(s.level===3?1.04*exterior:0))
      set(this.vortex.pan.pan,v.pan*.59*(1-exterior)+.39*Math.sin(t*1.33))
    }
    set(this.fall.gain.gain,.82*a.level+.27*(i.level+g.level+v.level)+exterior*.13)
    set(this.fall.filter.frequency,4400+6400*a.level)
    set(this.fall.pan.pan,a.pan*.87)
    const flow=point(s.state==='rise'?s.next:s.level)
    set(this.hiss.pan.pan,inside?this.oceanPan:flow.pan*.77)
    set(this.hiss.gain.gain,.25*flow.level+.48*s.splash*room+(inside?.13*wind+.062*Math.abs(o.v):0))
    const alongside=b.stage==='surf'||inside?wind:0
    set(this.sea.gain.gain,open*(1.23+.15*Math.min(6,s.ride?.speed||0))+room*(1.4+overview*.41+s.splash*.47+alongside*.78)*(inside&&s.level===2?.72:1))
    set(this.sea.filter.frequency,6100+8800*alongside+2400*s.splash)
    set(this.sea.src.playbackRate,inside?s.map.tempo+.057*o.hit:1)
    set(this.sea.pan.pan,open?Math.tanh(s.ride.v)*.34:inside?this.oceanPan*.57:this.pan(b.x,b.z,0))
  }
}
