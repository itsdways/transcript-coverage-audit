// Shared, read-only core used by the Node CLI and static browser demo.
export const SCHEMA = 'transcript-promise/1';
export const LIMIT = 16 * 1024 * 1024;
export const KINDS = ['user_message','assistant_message','call','result','attachment'];
const STATUSES = ['success','error','cancelled_unknown','timeout_unknown','pending','unknown'];
const has = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
const invalid = () => { throw new Error('Invalid or incomparable normalized manifests.'); };
const object = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const keys = (o,required,optional=[]) => object(o) && required.every(k=>has(o,k)) && Object.keys(o).every(k=>required.includes(k)||optional.includes(k));
const alias = s => typeof s === 'string' && s.length > 0 && s.length <= 512 && !!s.trim();
const table = (o,values) => keys(o,KINDS) && KINDS.every(k=>values.includes(o[k]));

// JSON.parse alone silently accepts repeated object keys. Check them while scanning,
// limiting nesting, then use JSON.parse for standard grammar and escapes.
export function parseManifest(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).length > LIMIT) invalid();
  let i=0;
  const white=()=>{while(i<text.length&&/[\x20\t\r\n]/.test(text[i]))i++;};
  function string(){
    const start=i++;
    while(i<text.length){
      const char=text[i++];
      if(char==='\\') i++;
      else if(char==='"') return JSON.parse(text.slice(start,i));
    }
    invalid();
  }
  function scan(depth){
    if(depth>64) invalid();
    white(); const char=text[i];
    if(char==='"'){string(); return;}
    if(char==='{'||char==='['){
      i++; white(); const end=char==='{'?'}':']'; const seen=new Set();
      if(text[i]===end){i++;return;}
      for(;;){
        white();
        if(char==='{'){
          if(text[i]!=='"')invalid();const k=string();if(seen.has(k))invalid();seen.add(k);
          white();if(text[i++]!==':')invalid();
        }
        scan(depth+1);white(); const token=text[i++];
        if(token===end)return;if(token!==',')invalid();
      }
    }
    const start=i;while(i<text.length&&!/[\s,\]}]/.test(text[i]))i++;
    if(i===start)invalid();
    JSON.parse(text.slice(start,i));
  }
  try {scan(0);white();if(i!==text.length)invalid();return JSON.parse(text);} catch {invalid();}
}

export function validate(data, side) {
  const mode=side==='source'?'coverage':'promise';
  if(!keys(data,['schema','side','session','window',mode,'events'],['digest_context']) ||
     data.schema!==SCHEMA || data.side!==side || !alias(data.session) || !alias(data.window) ||
     !table(data[mode], side==='source'?['complete','partial','unknown']:['include','exclude','unspecified']) || !Array.isArray(data.events)) invalid();
  if(has(data,'digest_context')&&!alias(data.digest_context))invalid();
  for(const e of data.events){
    if(!keys(e,['kind','id'],['status','digest'])||!KINDS.includes(e.kind)||!alias(e.id))invalid();
    if(has(e,'status')&&(e.kind!=='result'||!STATUSES.includes(e.status)))invalid();
    if(has(e,'digest')&&(!has(data,'digest_context')||typeof e.digest!=='string'||!/^hmac-sha256:[a-f0-9]{64}$/.test(e.digest)))invalid();
  }
  return data;
}
const key = e => JSON.stringify([e.kind,e.id]);
function group(events){
  const groups=new Map(KINDS.map(k=>[k,new Map()]));
  for(const e of events){
    const items=groups.get(e.kind);
    const old=items.get(e.id);
    if(old)old.count++; else items.set(e.id,{count:1,event:e});
  }
  return groups;
}
const duplicates = entries => [...entries.values()].reduce((n,e)=>n+e.count-1,0);
const recordCount = entries => [...entries.values()].reduce((n,e)=>n+e.count,0);
function row(source,observed,kind){
  const coverage=source.coverage[kind], promise=observed.promise[kind];
  const s=source.groups.get(kind), o=observed.groups.get(kind);
  const out={source_coverage:coverage, export_promise:promise, source_records:recordCount(s), export_records:recordCount(o),
    known_missing_records:0, known_additional_records:0, additional_records_unverified:0,
    excluded_source_records:0, excluded_kind_present_records:0, matched_unique_records:0,
    duplicate_source_records:duplicates(s), duplicate_export_records:duplicates(o),
    status_compared:0, status_changed:0, status_not_comparable:0,
    digest_compared:0, digest_changed:0, digest_not_comparable:0};
  let anomaly = !!(out.duplicate_source_records || out.duplicate_export_records);
  let unverified = promise==='unspecified' || (promise==='include' && coverage!=='complete');
  if(promise==='exclude'){
    out.excluded_source_records=out.source_records;
    out.excluded_kind_present_records=out.export_records;
    return {out,anomaly:anomaly||out.export_records>0,unverified};
  }
  if(promise!=='include')return {out,anomaly,unverified};
  for(const [id,a] of s){
    const b=o.get(id);
    out.known_missing_records+=Math.max(0,a.count-(b?.count||0));
    if(!b||a.count!==1||b.count!==1)continue;
    out.matched_unique_records++;
    const x=a.event,y=b.event;
    if(kind==='result'){
      if(x.status&&y.status&&x.status!=='unknown'&&y.status!=='unknown'){
        out.status_compared++;if(x.status!==y.status)out.status_changed++;
      } else out.status_not_comparable++;
    }
    if(x.digest||y.digest){
      if(x.digest&&y.digest&&source.digest_context===observed.digest_context){
        out.digest_compared++;if(x.digest!==y.digest)out.digest_changed++;
      } else out.digest_not_comparable++;
    }
  }
  for(const [id,b] of o){
    const extra=Math.max(0,b.count-(s.get(id)?.count||0));
    if(coverage==='complete')out.known_additional_records+=extra;
    else out.additional_records_unverified+=extra;
  }
  anomaly ||= !!(out.known_missing_records||out.known_additional_records||out.status_changed||out.digest_changed);
  return {out,anomaly,unverified};
}

export function audit(sourceData,exportData){
  const source={...validate(sourceData,'source')}, observed={...validate(exportData,'export')};
  if(source.session!==observed.session||source.window!==observed.window)invalid();
  source.groups=group(source.events);observed.groups=group(observed.events);
  let anomaly=false,unverified=false, matched=0;
  const kinds={};
  for(const kind of KINDS){
    const result=row(source,observed,kind);kinds[kind]=result.out;
    anomaly ||= result.anomaly;unverified ||= result.unverified;matched+=result.out.matched_unique_records;
  }
  // Only compare the relative order of common, unambiguous included identities.
  // Missing events and declared exclusions do not create a fake reorder.
  const comparable=e=>observed.promise[e.kind]==='include'&&source.groups.get(e.kind).get(e.id)?.count===1&&observed.groups.get(e.kind).get(e.id)?.count===1;
  const a=source.events.filter(comparable).map(key), b=observed.events.filter(comparable).map(key);
  const reordered=a.some((id,i)=>id!==b[i]);
  anomaly ||= reordered;
  // An empty or entirely excluded comparison is never positive evidence.
  unverified ||= matched===0;
  const status=anomaly?'differences_or_anomalies':unverified?'coverage_unverified':'matches_supplied_source_window';
  return {status,exit_code:anomaly?1:unverified?3:0,
    scope:'Supplied source window and declared export promise only; server history completeness is not established.',
    matched_unique_records:matched, order:{comparable_records:a.length,relative_order_changed:reordered}, kinds};
}
