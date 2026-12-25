// Preview only. Fixed origin and two read-only routes, no credentials or cookies forwarded.
import {createServer} from 'node:https'
import {readFileSync} from 'node:fs'
const clientId=process.env.PUBLIC_NAVER_MAP_CLIENT_ID?.trim()
if(clientId&&!/^[a-zA-Z0-9_-]{4,100}$/.test(clientId))throw Error('Invalid map client ID')
let app=readFileSync('.cache/ev-map-preview.html','utf8')
if(clientId)app=app.replace("?'':window.EV_CONFIG.naverMapClientId","?'':"+JSON.stringify(clientId))
let local
if(process.env.DATA_GO_KR_SERVICE_KEY?.trim()){
  const {createHandler}=await import('../services/status-api/lib/http.js')
  const {createStatusService}=await import('../services/status-api/lib/status-service.js')
  const registry=JSON.parse(readFileSync('services/status-api/lib/stations.json','utf8'))
  const entries=new Map()
  const cache={
    get(key){
      const hit=entries.get(key)
      if(hit?.until>Date.now())return hit.value
      entries.delete(key)
    },
    set(key,value,{ttl}){
      for(const [k,v] of entries)if(v.until<=Date.now())entries.delete(k)
      entries.set(key,{value,until:Date.now()+ttl*1000})
    }
  }
  const service=createStatusService({registry,cache,serviceKey:process.env.DATA_GO_KR_SERVICE_KEY,maxCalls:30})
  local=createHandler(service,new Set())
}
const origin='https://localhost:4187'
const tls={key:readFileSync('.cache/localhost.key'),cert:readFileSync('.cache/localhost.crt')}
createServer(tls,async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  const reject=code=>{res.writeHead(code);res.end()}
  if(req.method!=='GET'||!['127.0.0.1:4187','localhost:4187'].includes(req.headers.host)||
     (req.headers.origin&&req.headers.origin!=='https://'+req.headers.host)||
     !['same-origin','none',undefined].includes(req.headers['sec-fetch-site']))return reject(403)
  if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(app);return}
  if(!/^\/api\/(health|status\?stationId=[A-Za-z0-9_-]{1,40}&region=\d{2})$/.test(req.url))return reject(404)
  try{
    const upstream=local?await local(new Request(origin+req.url)):await fetch('https://evchargingstation-status.softm.workers.dev'+req.url,
      {signal:AbortSignal.timeout(12000),redirect:'error'})
    const data=await upstream.json()
    res.setHeader('Content-Type','application/json')
    res.writeHead(upstream.status)
    res.end(JSON.stringify(data))
  }catch{reject(502)}
}).listen(4187,'127.0.0.1',()=>console.log(origin))
