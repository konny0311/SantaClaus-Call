import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'

const read = file => readFileSync(new URL(file, import.meta.url),'utf8')
const key = process.env.OPENAI_API_KEY
if (!key) throw Error('OPENAI_API_KEY が必要です')
const model = process.env.LIVE_MODEL
if (!model) throw Error('LIVE_MODEL が必要です')
const session = { model }
if (process.env.LIVE_INSTRUCTIONS) session.instructions = process.env.LIVE_INSTRUCTIONS
if (process.env.LIVE_VOICE) session.audio = {output:{voice: process.env.LIVE_VOICE}}
const host = '127.0.0.1:4173'
export const server = createServer(async (req,res)=>{
  function send(code,body='',type='application/json'){
    res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'self'; style-src 'unsafe-inline'; media-src 'self' blob:; frame-ancestors 'none'"})
    res.end(body)
  }
  try {
    if(req.headers.host!==host) return send(403)
    if(req.method==='GET' && req.url==='/ring.wav'){res.setHeader('Content-Type','audio/wav');return res.end(readFileSync(new URL('ring.wav',import.meta.url)))}
    if(req.method==='GET' && req.url==='/santa.png'){res.setHeader('Content-Type','image/png');return res.end(readFileSync(new URL('santa.png',import.meta.url)))}
    if(req.method==='GET' && req.url==='/') return send(200,read('index.html'),'text/html')
    if(req.method==='GET' && req.url==='/call.js') return send(200,read('call.js'),'text/javascript')
    if(req.method!=='POST'||req.url!=='/session') return send(404)
    if(req.headers.origin!=='http://'+host || req.headers['content-type']!=='application/json') return send(403)
    let body=''
    req.setEncoding('utf8')
    for await(const chunk of req){
      body+=chunk
      if(body.length>65536) return send(413)
    }
    let sdp
    try { sdp=JSON.parse(body)?.sdp } catch {}
    if(typeof sdp!=='string'||!sdp.startsWith('v=0')) return send(400)
    const response=await fetch('https://api.openai.com/v1/live/sessions',{
      method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({session,transport:{type:'webrtc',sdp}}),signal:AbortSignal.timeout(20000)
    })
    if(!response.ok) return send(response.status)
    const data=await response.json()
    if(!data.session?.id || !data.transport?.sdp) return send(502)
    send(200,JSON.stringify({id:data.session.id,sdp:data.transport.sdp}))
  } catch {send(502)}
})
if(import.meta.main) server.listen(4173,'127.0.0.1',()=>console.log('http://'+host))
