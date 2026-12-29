import { clips, radio } from './audio/radio.js'

// The Last Call, one encounter. All cue times are on the Web Audio clock.
// unlock() is safe on every user gesture. intro() schedules the 16 s scene.
// stopIntro() also cancels future cues on skip. setMuted(bool) affects every bus.
// launch() starts the shot, hit(1..3) marks a broken core, end(won) ends the shot.
// timeScale(k) controls the weather and flight layers, never the dialogue or hits.
// If the device denies audio, playback calls are safe and gameplay can continue.
export class Sound {
  constructor() {
    this.muted = false
    this.level = this.score = 1
  }

  unlock() {
    try {
      if (!this.ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext
        if (!Audio) return
        this.ctx = new Audio({ latencyHint: 'interactive' })
        this._prepare()
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
    } catch {
      this.ctx?.close().catch(() => {})
      this.ctx = null
    }
  }

  setMuted(muted) {
    this.muted = !!muted
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.level, this.ctx.currentTime, .008)
  }

  preload(c) {
    if (this.drops) return
    // Prepare neutral buffers during model loading. No live audio context or
    // playback is created until an explicit user gesture.
    if (!c) {
      if (typeof AudioBuffer!=='function') return
      c={createBuffer:(numberOfChannels,length,sampleRate)=>new AudioBuffer({numberOfChannels,length,sampleRate})}
    }
    // Unpack once, without a network or asynchronous decoder race on first play.
    const samples = atob(radio)
    const curve = Float32Array.from({ length: 256 }, (_, i) =>
      Math.sign(i - 128) * (128 ** (Math.abs(i - 128) / 127) - 1) / 127)
    this.lines = {}
    for (const [name, [start, frames]] of Object.entries(clips)) {
      const line = this.lines[name] = c.createBuffer(1, frames, 16000)
      const pcm = line.getChannelData(0)
      for (let i = 0; i < frames; ++i) pcm[i] = curve[samples.charCodeAt(start + i)]
    }

    // Independent stereo rain, with scattered, very short impacts on the roof.
    this.air = c.createBuffer(2, 24000 * 7, 24000)
    let seed = 483
    const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296
    for (let ch = 0; ch < 2; ++ch) {
      const pcm = this.air.getChannelData(ch)
      for (let i = 0; i < pcm.length; ++i) pcm[i] = random() * 2 - 1
    }
    const drops = this.drops = c.createBuffer(2, 24000 * 11, 24000)
    for (let ch = 0; ch < 2; ++ch) {
      const pcm = drops.getChannelData(ch)
      for (let i = 0; i < 534; ++i) {
        const start = Math.floor(random() * (pcm.length - 450))
        const level = .065 + .25 * random() ** 3
        const rate = .28 + .96 * random()
        const ring = 2 * Math.cos(rate)
        let last = 0, now = Math.sin(rate), amplitude = level
        for (let j = 0; j < 395; ++j) {
          pcm[start + j] += amplitude * (now + random() - .5)
          const next = ring * now - last
          last = now
          now = next
          amplitude *= .98773
        }
      }
    }

    // A short, coherent pressure front with independent turbulent tails. Keep
    // the front in mono so it survives playback through a single phone speaker.
    const sr = 32000
    this.report = c.createBuffer(2, sr * .32, sr)
    for (let ch = 0; ch < 2; ++ch) {
      const pcm = this.report.getChannelData(ch)
      let mid = 0, bass = 0
      for (let i = 0; i < pcm.length; ++i) {
        const t = i / sr, w = random() * 2 - 1
        mid += (w - mid) * .39
        bass += (mid - bass) * .068
        const crack = (w - mid) * .91 * Math.exp(-t * 106)
        const roar = (mid - bass) * 1.55 * Math.exp(-t * 41) + bass * 2.56 * Math.exp(-t * 22)
        const pulse = Math.sin(2 * Math.PI * (78 * t + 1.52 * (1 - Math.exp(-t * 143))))
        pcm[i] = .83 * Math.tanh((crack + roar + pulse * .56 * Math.exp(-t * 23)) * Math.min(1, i / 5))
      }
    }
  }

  _prepare() {
    const c = this.ctx
    const limit = c.createDynamicsCompressor()
    limit.threshold.value = -7
    limit.knee.value = 6
    limit.ratio.value = 4
    limit.attack.value = .002
    limit.release.value = .12
    this.master = c.createGain()
    this.master.gain.value = this.muted ? 0 : this.level
    // Catch isolated transients when two cores burst almost simultaneously.
    const guard = c.createWaveShaper()
    guard.curve = Float32Array.from({length: 2049}, (_, i) => {
      const x = i / 1024 - 1
      return Math.abs(x) <= .76 ? x :
        Math.sign(x) * (.76 + .18 * Math.tanh((Math.abs(x) - .76) / .18))
    })
    limit.connect(guard).connect(this.master).connect(c.destination)
    this.output = limit

    this.preload(c)
    const drops = this.drops
    const room = c.createGain()
    this.weather = []
    this.scale = 1
    this.rain = c.createGain()
    const t = c.currentTime
    room.gain.setValueAtTime(0, t)
    room.gain.linearRampToValueAtTime(1, t + .44)
    room.connect(this.rain).connect(this.output)
    const weather = (sample, rate, hz, level, q, drift) => {
      const wind = this._noise(sample, rate)
      const tone = this._filter(hz, q)
      const volume = c.createGain()
      volume.gain.value = level
      this.weather.push({ rate, hz, pitch: wind.playbackRate, band: tone.frequency })
      wind.connect(tone).connect(volume).connect(room)
      if (drift) {
        const gust = c.createOscillator()
        const depth = c.createGain()
        gust.frequency.value = drift
        depth.gain.value = level * .31
        gust.connect(depth).connect(volume.gain)
        gust.start(t)
      }
      wind.start(t, rate * 2)
    }
    weather(this.air, .83, 2340, .021, .6, .087)
    weather(this.air, .41, 139, .057, .86, .131)
    weather(drops, .97, 2050, .104, .56)
  }

  timeScale(k) {
    if (!this.ctx) return
    const scale = this.flight ? Math.max(.01, Math.min(1, k)) : 1
    // Called every frame. Only schedule audio work for perceptible changes.
    if (Math.abs(this.scale - scale) < .003 && (scale < 1 || this.scale === 1)) return
    const t = this.ctx.currentTime
    const tau = scale < this.scale ? .058 : .088
    this.scale = scale
    // A literal 1/50 playback rate pushes the drops below the audible range.
    // The square root keeps their individual attacks long and still audible.
    const speed = Math.sqrt(scale)
    this.rain.gain.setTargetAtTime(.042 + .958 * speed, t, tau)
    for (const layer of this.weather) {
      layer.pitch.setTargetAtTime(layer.rate * speed, t, tau)
      layer.band.setTargetAtTime(layer.hz * speed, t, tau)
    }
    if (this.flight) {
      const rush = this.flight.rush
      const focus = Math.min(1, Math.max(0, (.07 - scale) / .05))
      rush.level.setTargetAtTime(.131 - .048 * focus, t, tau)
      rush.pitch.setTargetAtTime(.74 - .39 * focus, t, tau)
      rush.band.setTargetAtTime(625 - 375 * focus, t, tau)
    }
  }

  // Tyre spray and the two firing orders have independent envelopes.
  // The same parameters drive the interactive vehicle and the film mix.
  road() {
    const c=this.ctx, bus=c.createGain(), tyres=c.createGain()
    bus.gain.value=tyres.gain.value=0
    bus.connect(this.output);tyres.connect(this.output)
    const hiss=this._noise(this.air,.82), band=this._filter(1120,.53)
    hiss.connect(band).connect(tyres);hiss.start()
    const layers=[ [.5,.32], [1,.83], [1.998,.33], [3.013,.22], [4,.14], [6.02,.058] ].map(([n,level])=>{
      const o=c.createOscillator(),v=c.createGain()
      v.gain.value=level;o.connect(v).connect(bus);o.start()
      return [o.frequency,n]
    })
    let previous=-1,active=false
    return (bike,speed,on,t=c.currentTime)=>{
      if(on===active&&t-previous<.025)return
      active=on;previous=t
      const v=Math.abs(speed),gear=Math.floor(v/(bike?11:9))
      const rpm=(bike?62:38)+v*(bike?5.8:4.8)/(1+gear*.29)
      const power=Math.min(1,v/18)
      for(const [param,n] of layers)param.setTargetAtTime(rpm*n,t,.085)
      bus.gain.setTargetAtTime(on?.047+.039*power:0,t,.055)
      band.frequency.setTargetAtTime(780+power*1220,t,.125)
      tyres.gain.setTargetAtTime(on?.081*power:0,t,.11)
    }
  }

  footstep(t,side,light=false) {
    const g=this._group(),k=light?.66:1
    this._strike(g,t,138+side*9,46,.115*k,.146,.08,.003,.14*side)
    this._strike(g,t+.024,1930+side*210,681,.078*k,.174,.58,.017,.18*side)
    this._strike(g,t+.053,2910,1310,.031*k,.114,.61,.012,.23*side)
    // Each voice removes itself when its envelope is finished.
  }

  _noise(buffer, rate) {
    const n = this.ctx.createBufferSource()
    n.buffer = buffer
    n.playbackRate.value = rate
    n.loop = true
    return n
  }

  _filter(hz, q) {
    const f = this.ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = hz
    f.Q.value = q
    return f
  }

  _group() {
    const bus = this.ctx.createGain()
    bus.connect(this.output)
    return { bus, sources: new Set() }
  }

  _close(group) {
    if (!group) return
    const t = this.ctx.currentTime
    group.closed=true
    group.bus.gain.setTargetAtTime(0, t, .004)
    for (const source of group.sources) source.stop(t + .024)
  }

  _start(group, source, t, length, offset = 0) {
    if (group) {
      group.sources.add(source)
      source.onended = () => group.sources.delete(source)
    }
    if (offset) source.start(t, offset)
    else source.start(t)
    if (length) source.stop(t + length)
  }

  // A band of noise or a resonating surface. Pitch falls as energy dissipates.
  _strike(group, t, hz, to, level, duration, q = 0, attack = .002, pan = 0) {
    const c = this.ctx
    // Bound overlapping transient SFX before allocating any nodes.
    // Evaluate scheduled start times too, as dialogue cues can arrive out of order.
    const now=c.currentTime, end=t+duration+.008
    const list=this.voices??=[]
    for(let i=list.length-1;i>=0;i--)if(list[i].end<=now||list[i].group?.closed)list.splice(i,1)
    for(let i=-1;i<list.length;i++){
      const at=i<0?t:list[i].at
      if(at<t||at>=end)continue
      let count=0
      for(const v of list)if(v.at<=at&&v.end>at&&++count>=10)return
    }
    list.push({at:t,end,group})
    const src = q ? this._noise(this.air, 1) : c.createOscillator()
    const tone = q ? this._filter(hz, q) : src
    if (q) src.connect(tone)
    tone.frequency.setValueAtTime(hz, t)
    tone.frequency.exponentialRampToValueAtTime(to, t + duration * .69)
    const env = c.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(level, t + attack)
    env.gain.exponentialRampToValueAtTime(.00008, t + duration)
    tone.connect(env)
    const target = group ? group.bus : this.output
    if (pan && c.createStereoPanner) {
      const stereo = c.createStereoPanner()
      stereo.pan.value = pan
      env.connect(stereo).connect(target)
    } else env.connect(target)
    this._start(group, src, t, duration + .008, q ? Math.random() * 6.7 : 0)
  }

  intro(when,lead=0) {
    if (!this.ctx) return
    this.stopIntro()
    this.stopFlight()
    const g = this.scene = this._group()
    const t = (when ?? this.ctx.currentTime)+lead
    const voice = (id, at) => {
      const line = this.ctx.createBufferSource()
      line.buffer = this.lines[id]
      line.connect(g.bus)
      this._start(g, line, t + at)
      if (id === 'father') return
      // Receiver opens just before the voice, closes on the last syllable.
      this._strike(g, t + at - .066, 2320, 1090, .065, .15, .86)
      this._strike(g, t + at + line.buffer.duration - .09, 1160, 2880, .054, .092, .68)
    }
    if(lead&&this.lines.prelude)voice('prelude',.86-lead)
    voice('command', .10)
    voice('argus', 4.10)
    voice('father', 8.20)
    voice('daughter', 10)

    // The camera leaves the shelter for the rifle angle. Keep the walkers
    // on the same clock and let only the distant soles carry across the cut.
    const step = (at, side, boot) => {
      const k = t + at
      const close = at < 5.43 || (at >= 6.54 && at < 7.91)
      const level = (close ? 1 : .17) * (side > 0 ? .92 : 1)
      const pan = (boot ? -.15 : .15) + .036 * side
      if (boot) {
        // The hydraulic ankle vents just before the heavy tread seats.
        this._strike(g, k - .15, 1720 + side * 80, 350, .062 * level, .21, 2.2, .095, pan)
        this._strike(g, k, 131 + side * 5, 47, .108 * level, .224, 0, .006, pan)
        this._strike(g, k + .013, 890, 242, .108 * level, .167, .74, .009, pan)
      } else {
        // Lina's soft heel and a short brush of the sole on wet concrete.
        this._strike(g, k, 204 + side * 11, 83, .043 * level, .105, 0, .005, pan)
        this._strike(g, k + .019, 2540 + side * 160, 972, .049 * level, .134, .68, .014, pan)
      }
      // A short return from the opposite wall dies as they clear the door.
      const room = Math.min(1, (5.6 - at) / 1.6)
      if (room > 0) {
        this._strike(g, k + .058, 510, 203, (boot ? .048 : .024) * room * level,
          Math.min(.34, 5.6 - at - .058), 1.26, .018, -pan)
      }
    }
    for (let i = 0; i < 10; ++i) step(.53 + .77 * i, i % 2 ? 1 : -1, true)
    for (let i = 0; i < 16; ++i) step(.35 + .47 * i, i % 2 ? -1 : 1, false)
    // Six's visor repeats the same three acknowledgements at the uplink.
    for (const at of [7.01, 7.34, 7.67]) {
      this._strike(g, t + at, 882, 848, .068, .205, 0, .014, -.15)
    }
    // Three hostile targeting servos engage as the camera pulls out.
    for (const [at, pan] of [[14.56, 0], [14.84, .41], [15.10, -.13]]) {
      this._strike(g, t + at, 480, 1850, .135, .42, 4, .10, pan)
      this._strike(g, t + at + .14, 2510, 780, .19, .10, .8, .001, pan)
      this._strike(g, t + at + .14, 173, 86, .072, .27)
    }
  }

  stopIntro() {
    this._close(this.scene)
    this.scene = null
  }

  launch() {
    if (!this.ctx) return
    this.stopIntro()
    this.stopFlight()
    const g = this.flight = this._group()
    this.impacts = this._group()
    const t = this.ctx.currentTime
    const shot = this.ctx.createBufferSource()
    shot.buffer = this.report
    shot.connect(g.bus)
    this._start(g, shot, t)
    this._strike(g, t + .007, 93, 39, .235, .62)
    this._strike(g, t + .042, 2950, 1650, .19, .073, 1.9, .001, -.21)
    this._strike(g, t + .071, 1480, 1090, .053, .16, 0, .001, -.19)
    // Early reflections from the two sides of the yard, then the far wall.
    for (const [delay, pan, volume] of [[.062, -.64, .64], [.127, .56, .35], [.271, -.28, .19]]) {
      this._strike(g, t + delay, 1270, 162, volume, .79, .59, .004, pan)
    }
    // The brief pass-by falls into a much slower continuous pressure rush.
    this._strike(g, t + .08, 2350, 295, .28, 1.28, 2.8, .105, .25)
    this._strike(g, t + .12, 430, 98, .47, 1.89, .84, .13, -.22)
    const gain = this.ctx.createGain()
    gain.gain.value = 0
    const air = this._noise(this.air, .74)
    const tone = this._filter(1440, .8)
    g.rush = { level: gain.gain, pitch: air.playbackRate, band: tone.frequency }
    air.connect(tone).connect(gain).connect(g.bus)
    this._start(g, air, t)
    this.timeScale(.07)
  }

  hit(index) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const pan = [0, 0, .37, -.09][index] || 0
    const body = [0, 286, 343, 419][index] || 286
    const g = this.impacts
    this._strike(g, t, 3240, 780, .76, .186, .62, .001, pan)
    this._strike(g, t, 123, 46, .25, .55)
    this._strike(g, t + .012, 744, 95, .65, .54, .73, .004, -pan)
    this._strike(g, t + .017, body, body * .93, .081, .34)
    this._strike(g, t + .016, body * 4.27, body * 4.16, .052, .58, 0, .002, pan)
    // Bright electrical arc followed by isolated pieces striking the casing.
    this._strike(g, t + .026, body * 9, body * .51, .44, .79, 2.8, .005, pan)
    this._strike(g, t + .068, 4160, 645, .24, .42, .78, .01, -.39)
    this._strike(g, t + .139, 1050, 218, .31, .71, .58, .024, .36)
    for (let j = 0; j < 6; ++j) {
      const hz = 1380 + Math.random() * 3160
      this._strike(g, t + .019 + j * j * .014, hz, hz * .87, .42 / (1 + j * .31),
        .139, 4, .001, Math.random() - .5)
    }
  }

  stopFlight() {
    if (this.ctx) {
      this._close(this.flight)
      this._close(this.impacts)
    }
    this.flight = null
    this.impacts = null
    this.timeScale(1)
  }

  end(won) {
    if (!this.ctx) return
    this._close(this.flight)
    this.flight = null
    this.timeScale(1)
    const g = this.impacts
    const t = this.ctx.currentTime
    if (won) {
      // Terminal discharge and a distant, rolling echo. Let the last hit ring out.
      this._strike(g, t + .092, 740, 90, .59, 1.26, .58, .08)
      this._strike(g, t + .158, 82, 39, .158, .94, 0, .043)
      this._strike(g, t + .326, 2700, 112, .305, 1.74, .59, .13)
    } else {
      this._strike(g, t, 1340, 96, .52, .38, .64)
      this._strike(g, t, 122, 38, .23, .55)
      this._strike(g, t + .028, 830, 102, .108, .53, 0, .006)
    }
  }
}

