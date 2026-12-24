import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
process.env.OPENAI_API_KEY='test-only'
process.env.LIVE_MODEL='test-model'
delete process.env.LIVE_INSTRUCTIONS
delete process.env.LIVE_VOICE
const {server}=await import('./server.mjs')
import {Readable} from 'node:stream'
let response
global.fetch=async(url,opt)=>{
 const body=JSON.parse(opt.body)
 assert.deepEqual(body.session,{model:'test-model'})
 assert.deepEqual(body.transport,{type:'webrtc',sdp:'v=0'})
 return Response.json({session:{id:'opaque'},transport:{sdp:'answer'},secret:'hidden'})
}
const req=Object.assign(Readable.from(['{"sdp":"v=0"}']),{headers:{host:'127.0.0.1:4173',origin:'http://127.0.0.1:4173','content-type':'application/json'},method:'POST',url:'/session'})
await new Promise(resolve=>server.emit('request',req,{writeHead(){},end(s){response=s;resolve()}}))
assert.deepEqual(JSON.parse(response),{id:'opaque',sdp:'answer'})
for(const outcome of ['closed','timeout','disconnect']){
 let micRequests=0,dc,stopped=false,closed=false,timeout
 const sent=[],els={},element=()=>({items:[],append(x){this.items=this.items.filter(i=>i!==x);this.items.push(x)},replaceChildren(){}})
 class Peer{
 addTrack(){}
 createDataChannel(name){assert.equal(name,'oai-events');return dc={send:s=>sent.push(JSON.parse(s)),close(){closed=true}}}
 createOffer(){return {sdp:'v=0'}}
 setLocalDescription(o){this.localDescription=o}
 setRemoteDescription(){}
 close(){}
 }
 vm.runInNewContext(fs.readFileSync('call.js','utf8'),{document:{querySelector:s=>els[s]=element(),createElement:element},window:{addEventListener(){},removeEventListener(){}},crypto,AbortController,RTCPeerConnection:Peer,navigator:{mediaDevices:{getUserMedia:async()=>{micRequests++;return {getTracks:()=>[{stop(){stopped=true}}]}}}},fetch:async()=>Response.json(JSON.parse(response)),setTimeout:f=>timeout=f,clearTimeout(){}})
 let ringing=false
 Object.assign(els['#ring'],{play:async()=>{ringing=true},pause:()=>{ringing=false}})
 els['#call'].classList={add(){},remove(){}}
 els['#call'].onclick()
 assert(ringing&&!dc&&micRequests===0)
 els['#decline'].onclick()
 assert(!ringing&&!dc&&micRequests===0)
 els['#call'].onclick()
 await els['#call'].onclick()
 assert(!ringing&&dc&&micRequests===1)
 const event=(type,delta,start_ms,end_ms)=>dc.onmessage({data:JSON.stringify({type:'session.'+type,delta,start_ms,end_ms})})
 assert.equal(sent.length,0)
 event('started');event('started')
 assert.equal(sent.length,1)
 assert.equal(sent[0].delegation_id,null)
 assert.ok(sent[0].content.length > 0)
 event('output_transcript.delta',' あ',0,100)
 els['#call'].onclick()
 assert.equal(sent[1].type,'session.close')
 assert.notEqual(sent[1].event_id,sent[0].event_id)
 assert(!closed&&!stopped)
 event('output_transcript.delta',' い ',100,200)
 event('input_transcript.delta','う',50,100)
 assert(!els['#log'])
 if(outcome==='closed') event('closed')
 else if(outcome==='timeout') timeout()
 else dc.onclose()
 assert(closed&&stopped)
 assert.equal(els['#state'].textContent.includes('未完了'),outcome!=='closed')
 console.log(outcome,'passed')
}
