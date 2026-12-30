import {audit,parseManifest,KINDS} from './audit.mjs';
import {example} from './examples.mjs';
const $=id=>document.getElementById(id);
const names={user_message:'User messages',assistant_message:'Assistant messages',call:'Tool calls',result:'Tool results',attachment:'Attachments'};
function load(){const {source,observed}=example($('example').value);$('source').value=JSON.stringify(source,null,2);$('export').value=JSON.stringify(observed,null,2);run();}
function run(){
  $('rows').replaceChildren();$('report').textContent='';
  try{
    const out=audit(parseManifest($('source').value),parseManifest($('export').value));
    const label=out.exit_code===1?['Differences found','bad']:out.exit_code===3?['Coverage unverified','unknown']:['Matches supplied window','good'];
    $('verdict').textContent=label[0];$('verdict').className='badge '+label[1];
    const missing=Object.values(out.kinds).reduce((n,r)=>n+r.known_missing_records,0);
    $('summary').textContent=`${missing} known missing record${missing===1?'':'s'} • ${out.matched_unique_records} matching identities • ${out.order.relative_order_changed?'Relative order changed':'No relative order change among comparable records'}.`;
    for(const kind of KINDS){
      const r=out.kinds[kind];const tr=document.createElement('tr');
      for(const [index,value] of [names[kind],`${r.source_coverage} / ${r.export_promise}`,r.source_records,r.export_records,r.known_missing_records,r.excluded_source_records,r.status_changed].entries()){
        const td=document.createElement('td');td.textContent=String(value);if(index>=2)td.classList.add('num');if((index===4||index===6)&&value>0)td.classList.add('gap');tr.append(td);
      }$('rows').append(tr);
    }
    $('report').textContent=JSON.stringify(out,null,2);
  }catch{
    $('verdict').className='badge bad';$('verdict').textContent='Invalid / incomparable';$('summary').textContent='Check schema, source/ export side, coverage and promises, session and window aliases. Input details are not echoed.';
  }
}
$('load').addEventListener('click',load);$('run').addEventListener('click',run);load();
