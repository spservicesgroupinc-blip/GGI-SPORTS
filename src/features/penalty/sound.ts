// Small synthesized effects. Only create/resume audio on a player gesture.
export function makeSound() {
  let ctx: AudioContext | undefined;
  let enabled = false;
  function unlock(on: boolean) {
    enabled = on;
    if (!on) { void ctx?.suspend().catch(() => {}); return; }
    try {
      ctx ??= new AudioContext();
      void ctx.resume().catch(() => {});
    } catch { /* audio is optional */ }
  }
  function play(cue:'kick'|'save'|'goal'|'win') {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const audio = ctx;
    const now = audio.currentTime;
    function tone(from:number, to:number, length:number, volume:number, delay=0) {
      const oscillator=audio.createOscillator();
      const env=audio.createGain();
      const t=now+delay;
      oscillator.frequency.setValueAtTime(from,t);
      oscillator.frequency.exponentialRampToValueAtTime(to,t+length);
      env.gain.setValueAtTime(.0001,t);
      env.gain.exponentialRampToValueAtTime(volume,t+.009);
      env.gain.exponentialRampToValueAtTime(.0001,t+length);
      oscillator.connect(env).connect(audio.destination);
      oscillator.start(t); oscillator.stop(t+length);
    }
    if (cue==='kick') {tone(224,44,.24,.45);tone(720,90,.072,.08);return;}
    if (cue==='save') {tone(151,54,.19,.33);tone(88,36,.2,.23,.095);return;}
    // A filtered crowd swell behind the scoring chime.
    const buffer=audio.createBuffer(1,Math.ceil(audio.sampleRate*1.05),audio.sampleRate);
    const data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++) data[i]=(Math.random()-.5)*.36*Math.sin(i/data.length*Math.PI)**2;
    const noise=audio.createBufferSource();
    const filter=audio.createBiquadFilter();
    filter.type='bandpass';filter.frequency.value=760;filter.Q.value=.8;
    noise.buffer=buffer; noise.connect(filter).connect(audio.destination); noise.start();
    (cue==='win' ? [440,554,659,880] : [587,880]).forEach((f,i)=>tone(f,f,.33,.1,i*.097));
  }
  return { unlock, play, close:()=>{void ctx?.close().catch(()=>{});ctx=undefined;} };
}
