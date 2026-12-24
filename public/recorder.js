// Only capture while a player explicitly records. Batch 64 ms at a time.
class VoiceInput extends AudioWorkletProcessor {
 constructor(){super();this.frame=new Float32Array(1024);this.at=0}
 process(inputs){
  const ch=inputs[0]?.[0]
  if(ch)for(const v of ch){
   this.frame[this.at++]=v
   if(this.at===1024){this.port.postMessage(this.frame);this.at=0}
  }
  return true
 }
}
registerProcessor('voice-input',VoiceInput)
