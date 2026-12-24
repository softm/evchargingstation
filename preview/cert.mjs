import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync} from 'node:fs'
mkdirSync('.cache',{recursive:true})
const key='.cache/localhost.key',cert='.cache/localhost.crt'
if(existsSync(key)||existsSync(cert))throw Error('Existing localhost credentials preserved')
process.umask(0o077)
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','7','-subj','/CN=localhost',
  '-addext','subjectAltName=DNS:localhost,IP:127.0.0.1','-keyout',key,'-out',cert],{stdio:'ignore'})
