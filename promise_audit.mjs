#!/usr/bin/env node
import {open} from 'node:fs/promises';
import {createHmac} from 'node:crypto';
import {LIMIT, audit, parseManifest} from './space/audit.mjs';
const usage='Usage: node promise_audit.mjs EXPORT.json --source SOURCE.json\nOr: node promise_audit.mjs --digest --key-file KEY < RECORD\nSee README for the normalized transcript-promise/1 format.';
const args=process.argv.slice(2);
async function read(path){
  const f=await open(path,'r');
  try {
    const stat=await f.stat(); if(!stat.isFile()||stat.size>LIMIT)throw Error();
    const buf=Buffer.alloc(LIMIT+1);let offset=0;
    while(offset<buf.length){const {bytesRead}=await f.read(buf,offset,buf.length-offset,null);if(!bytesRead)break;offset+=bytesRead;}
    if(offset>LIMIT)throw Error();
    return parseManifest(new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,offset)));
  } finally {await f.close();}
}
async function digest(path){
  const f=await open(path,'r');let key;
  try {const st=await f.stat();if(!st.isFile()||st.size<32||st.size>4096)throw Error();key=await f.readFile();if(key.length<32||key.length>4096)throw Error();}
  finally {await f.close();}
  try {const hmac=createHmac('sha256',key);for await (const chunk of process.stdin)hmac.update(chunk);console.log('hmac-sha256:'+hmac.digest('hex'));}
  finally {key.fill(0);}
}
if(args.length===1&&['--help','-h'].includes(args[0]))console.log(usage);
else if(args.length===3&&args[0]==='--digest'&&args[1]==='--key-file') {
  try {await digest(args[2]);} catch {console.error('Digest not computed: unreadable key or input, or invalid key size (32–4096 bytes).');process.exitCode=2;}
}
else if(args.length!==3||args[1]!=='--source') {console.error(usage);process.exitCode=2;}
else {
  try {const report=audit(await read(args[2]),await read(args[0]));console.log(JSON.stringify(report,null,2));process.exitCode=report.exit_code;}
  catch {console.error('Audit not run: unreadable, invalid or incomparable normalized manifests.');process.exitCode=2;}
}
