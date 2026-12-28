// Preview only. Fixed origin and two read-only routes, no credentials or cookies forwarded.
import {createServer} from 'node:https'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const clientId=process.env.PUBLIC_NAVER_MAP_CLIENT_ID?.trim()
if(clientId&&!/^[a-zA-Z0-9_-]{4,100}$/.test(clientId))throw Error('Invalid map client ID')
let app=readFileSync('.cache/ev-map-preview.html','utf8')
if(clientId)app=app.replace("?'':window.EV_CONFIG.naverMapClientId","?'':"+JSON.stringify(clientId))
let local
if(process.env.DATA_GO_KR_SERVICE_KEY?.trim()){
  const directory=process.env.EV_STATUS_WORKER_DIR || '../evchargingstation-worker'
  const {createPreviewHandler}=await import(pathToFileURL(resolve(directory,'lib/preview.js')))
  local=createPreviewHandler(process.env.DATA_GO_KR_SERVICE_KEY)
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
