const select = s=>document.querySelector(s)
const button=select('#call'), state=select('#state'), audio=select('audio'), play=select('#play')
const idle=button.textContent
const greeting="サンタクロースとして短く挨拶し、相手の返事を待ってください。"
async function startCall(){
  const abort=new AbortController()
  let pc,channel,stream,timer,sessionId,phase='starting'
  function finish(message){
    if(phase==='done') return
    phase='done'
    clearTimeout(timer)
    abort.abort()
    stream?.getTracks().forEach(t=>t.stop())
    channel?.close()
    pc?.close()
    audio.srcObject=null
    play.hidden=true
    state.textContent=message
    button.disabled=false
    button.textContent=idle
    button.onclick=incoming
    window.removeEventListener('pagehide',lost)
  }
  function lost(){
    finish('接続が切れました。終了処理は未完了です。')
  }
  function send(event){
    try {channel.send(JSON.stringify({...event,event_id:crypto.randomUUID()}))}
    catch {lost()}
  }
  function closeCall(){
    if(phase!=='live') return
    phase='closing'
    state.textContent='終了を確認しています…'
    button.disabled=true
    timer=setTimeout(()=>finish('応答がありません。終了処理は未完了です。'),15000)
    send({type:'session.close'})
  }
  async function listen(){
    try {await audio.play();play.hidden=true}
    catch {if(phase!=='done') play.hidden=false}
  }
  function receive({data}){
    if(phase==='done') return
    let e
    try {e=JSON.parse(data)} catch {return}
    if(e.type==='session.started' && phase==='starting'){
      clearTimeout(timer)
      phase='live'
      state.textContent='通話中'
      button.textContent='電話を切る'
      button.onclick=closeCall
      send({type:'session.commentary.append',delegation_id:null,content:greeting})
    } else if(e.type==='session.closed'){
      finish(phase==='starting'?'通話開始前に終了しました':'通話が終了しました')
    } else if(e.type==='error'||e.type==='session.error'){
      state.textContent='通話中にエラーが発生しました'
    }
  }

  button.textContent='キャンセル'
  button.onclick=()=>finish(sessionId?'終了処理は未完了です':'接続をキャンセルしました')
  state.textContent='マイクの使用を許可してください'
  window.addEventListener('pagehide',lost)
  try {
    stream=await navigator.mediaDevices.getUserMedia({audio:true})
    if(phase==='done') return stream.getTracks().forEach(t=>t.stop())
    state.textContent='サンタさんとつないでいます…'
    timer=setTimeout(()=>finish('接続がタイムアウトしました。終了処理は未完了です。'),35000)
    pc=new RTCPeerConnection()
    play.onclick=listen
    pc.ontrack=({track})=>{
      if(phase==='done') return
      audio.srcObject=new MediaStream([track])
      listen()
    }
    pc.onconnectionstatechange=()=>{
      if(['failed','disconnected','closed'].includes(pc.connectionState)) lost()
    }
    for(const track of stream.getTracks()) pc.addTrack(track,stream)
    channel=pc.createDataChannel('oai-events')
    channel.onmessage=receive
    channel.onclose=channel.onerror=lost
    await pc.setLocalDescription(await pc.createOffer())
    const res=await fetch('/session',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({sdp:pc.localDescription.sdp}),signal:abort.signal})
    if(!res.ok) return finish('通話を開始できませんでした（HTTP '+res.status+'）')
    const answer=await res.json()
    sessionId=answer.id
    await pc.setRemoteDescription({type:'answer',sdp:answer.sdp})
  } catch {
    finish(!stream?'マイクの接続と使用許可を確認してください': '接続に失敗しました。終了処理は未完了です。')
  }
}
button.onclick=incoming

const ring=select('#ring'),decline=select('#decline')
function stopRing(){
  ring.pause()
  ring.currentTime=0
  decline.hidden=true
  button.classList.remove('answer')
  button.textContent=idle
  button.onclick=incoming
  window.removeEventListener('pagehide',cancelRing)
}
function cancelRing(){
  stopRing()
  state.textContent=''
}
function incoming(){
  state.textContent='サンタさんから電話だよ！'
  button.textContent='☎　電話に出る'
  button.classList.add('answer')
  decline.hidden=false
  decline.onclick=cancelRing
  window.addEventListener('pagehide',cancelRing)
  button.onclick=()=>{stopRing();return startCall()}
  ring.volume=0.55
  ring.play().catch(()=>{
    if(!decline.hidden)state.textContent='サンタさんから着信中（音声なし）'
  })
}
