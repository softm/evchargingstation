// Preview only. Fixed origin and two read-only routes, no credentials or cookies forwarded.
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const app=readFileSync('.cache/ev-map-preview.html')
const origin='http://127.0.0.1:4187'
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  const reject=code=>{res.writeHead(code);res.end()}
  if(req.method!=='GET'||req.headers.host!=='127.0.0.1:4187'||
     (req.headers.origin&&req.headers.origin!==origin)||
     !['same-origin','none',undefined].includes(req.headers['sec-fetch-site']))return reject(403)
  if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(app);return}
  if(!/^\/api\/(health|status\?stationId=[A-Za-z0-9_-]{1,40}&region=\d{2})$/.test(req.url))return reject(404)
  try{
    const upstream=await fetch('https://evchargingstation-status.vercel.app'+req.url,
      {signal:AbortSignal.timeout(12000),redirect:'error'})
    const data=await upstream.json()
    res.setHeader('Content-Type','application/json')
    res.writeHead(upstream.status)
    res.end(JSON.stringify(data))
  }catch{reject(502)}
}).listen(4187,'127.0.0.1',()=>console.log(origin))
