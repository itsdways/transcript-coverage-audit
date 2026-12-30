import {SCHEMA,KINDS} from './audit.mjs';
const map = value => Object.fromEntries(KINDS.map(k=>[k,value]));
export function example(name='missing-results'){
  const common={schema:SCHEMA,session:'synthetic-session',window:'synthetic-window'};
  const events=[{kind:'user_message',id:'u1'},{kind:'assistant_message',id:'a1'},...Array.from({length:21},(_,i)=>[
    {kind:'call',id:`tool-${i+1}`},{kind:'result',id:`result-${i+1}`,status:'success'}]).flat(),{kind:'attachment',id:'attached-1'}];
  const source={...common,side:'source',coverage:map('complete'),events};
  const observed={...common,side:'export',promise:map('include'),events:structuredClone(events)};
  if(name==='missing-results') observed.events=observed.events.filter(e=>e.kind!=='result'||Number(e.id.split('-')[1])<=13);
  else if(name==='declared-exclusions'){observed.promise.attachment='exclude';observed.events=observed.events.filter(e=>e.kind!=='attachment');}
  else if(name==='source-partial')source.coverage.attachment='partial';
  else if(name==='status-changed')observed.events.find(e=>e.kind==='result').status='error';
  else if(name==='reordered'){[observed.events[0],observed.events[1]]=[observed.events[1],observed.events[0]];}
  else if(name!=='match')throw Error('Unknown example');
  return {source,observed};
}
