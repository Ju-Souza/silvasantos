/* Versão local (no aparelho) da API do programa: mesmas rotas e regras do app.py, dados em IndexedDB. */
(function(){
'use strict';
const KINDS=['texto','cpf','placa','numero','ano','moeda','data','simnao','lista'];
const UFS=["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
const VERSION='1.0';
class ApiError extends Error{}
const fail=m=>{throw new ApiError(m)};
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const digits=s=>String(s??'').replace(/\D/g,'');
const p2=n=>String(n).padStart(2,'0');
const nowStr=()=>{const d=new Date();return `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`};
const blank=v=>v===null||v===undefined||(typeof v==='string'&&!v.trim());
const coll=new Intl.Collator('pt-BR',{sensitivity:'base'});

function validCpf(d){
  if(d.length!==11||/^(\d)\1+$/.test(d))return false;
  for(const n of[9,10]){let s=0;for(let i=0;i<n;i++)s+=+d[i]*(n+1-i);if((s*10%11)%10!==+d[n])return false}
  return true;
}
function fmtCpf(v){
  const d=digits(v);
  if(d.length===11)return `${d.slice(0,3)}.${d.slice(3,6)}.${d.slice(6,9)}-${d.slice(9)}`;
  if(d.length===14)return `${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8,12)}-${d.slice(12)}`;
  return String(v??'').trim();
}
function mkDate(y,m,d){const t=new Date(Date.UTC(y,m-1,d));return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d?`${y}-${p2(m)}-${p2(d)}`:null}
function parseDate(v){
  if(blank(v))return null;
  if(v instanceof Date)return mkDate(v.getFullYear(),v.getMonth()+1,v.getDate());
  if(typeof v==='number'&&v>10000&&v<80000)return new Date(Date.UTC(1899,11,30)+Math.trunc(v)*864e5).toISOString().slice(0,10);
  const s=String(v).trim();let m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(m)return mkDate(+m[1],+m[2],+m[3]);
  m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2}|\d{4})$/);
  if(m){let y=+m[3];if(m[3].length===2)y+=y>=69?1900:2000;return mkDate(y,+m[2],+m[1])}
  return null;
}
function parseMoney(v){
  if(typeof v==='number')return v;
  let s=String(v??'').replace(/[^\d,.\-]/g,'');if(!s)return null;
  if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');else if(/^-?\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
  const n=parseFloat(s);return isNaN(n)?null:n;
}
function parseBool(v){
  if(typeof v==='boolean')return v;const s=norm(v);
  if(['sim','s','true','1','x','yes','verdadeiro'].includes(s))return true;
  if(['nao','n','false','0','no','falso'].includes(s))return false;
  return null;
}
function coerce(kind,v,op){
  if(blank(v))return[null,true];
  switch(kind){
    case'data':{const r=parseDate(v);return[r,r!==null]}
    case'moeda':{const r=parseMoney(v);return[r,r!==null]}
    case'numero':{const r=parseMoney(v);return[r!==null&&Number.isInteger(r)?r:r,r!==null]}
    case'ano':{const d=digits(typeof v==='number'?Math.trunc(v):v);return[d.slice(0,4)||null,!!d]}
    case'simnao':{const r=parseBool(v);return[r,r!==null]}
    case'cpf':return[fmtCpf(v),true];
    case'placa':return[String(v).replace(/\s/g,'').toUpperCase(),true];
    case'lista':if(op&&op.length){for(const o of op)if(norm(o)===norm(v))return[o,true];return[String(v).trim(),true]}
  }
  return[typeof v==='number'?(Number.isInteger(v)?String(v):String(v)):String(v).trim(),true];
}

/* ---------- armazenamento ---------- */
const F=(key,label,kind='texto',lista=false,veiculo=false,opcoes=[])=>({key,label,kind,obrigatorio:false,lista,veiculo,opcoes});
const SEED_TIPOS=[
 ['Automóvel','Dados do veículo',[F('veic_renavam','RENAVAM','texto',false,true),F('veic_placa','Placa do veículo','placa',true,true),F('veic_modelo','Modelo','texto',true,true),F('veic_fabricante','Fabricante','texto',false,true),F('veic_ano_modelo','Ano modelo','ano',false,true),F('veic_ano_fab','Ano de fabricação','ano',false,true),F('veic_condutor','Nome do condutor','texto',false,true),F('veic_condutor_cpf','CPF do condutor','cpf',false,true)]],
 ['Empresarial','Dados do bem segurado',[]],['Saúde','Dados do plano',[]],['Vida','Dados do seguro',[]],
 ['Residencial','Dados da residência',[F('res_endereco','Endereço','texto',true),F('res_moradores','Quantidade de moradores','numero'),F('res_tipo','Tipo de residência','lista',true,false,['Casa','Apartamento','Sobrado','Kitnet / Studio','Chácara / Sítio','Outro']),F('res_condominio','Condomínio fechado','simnao'),F('res_valor','Valor do imóvel','moeda'),F('res_premio','Prêmio do seguro','moeda')]]];
const SEED_SEG=['Porto Seguro','Suhai Seguradora','Azul Seguros','Yelum Seguros','Bradesco Seguros','Ituran','Mapfre','HDI Seguros','Tokio Marine','Allianz Seguros'];
function seed(){
  const db={tipos:[],seguradoras:[],clientes:[],anexos:[],config:{},seq:{t:0,s:0,c:0,a:0}};
  SEED_TIPOS.forEach(([nome,secao,campos],i)=>db.tipos.push({id:++db.seq.t,nome,secao,campos,ordem:i}));
  SEED_SEG.forEach(nome=>db.seguradoras.push({id:++db.seq.s,nome}));
  return db;
}
let DB=null;
function idb(){return new Promise((res,rej)=>{const r=indexedDB.open('silvasantos-gestao',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function idbGet(k){const d=await idb();return new Promise((res,rej)=>{const q=d.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
async function idbDel(k){const d=await idb();return new Promise((res,rej)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').delete(k);t.oncomplete=()=>res();t.onerror=()=>rej(t.error)})}
async function idbSet(k,v){const d=await idb();return new Promise((res,rej)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>res();t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})}
async function init(){
  if(DB)return;
  try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
  DB=await idbGet('dados');
  if(!DB){DB=seed();await save()}
  DB.anexos=DB.anexos||[];DB.seq.a=DB.seq.a||0;
}
const save=()=>idbSet('dados',DB);

/* ---------- regras ---------- */
const anexosDe=cid=>DB.anexos.filter(a=>a.cliente_id===cid).map(a=>({id:a.id,nome:a.nome,mime:a.mime,tamanho:a.tamanho}));
const tipoById=id=>DB.tipos.find(t=>t.id===id);
const allowedKeys=()=>new Set(DB.tipos.flatMap(t=>t.campos.map(c=>c.key)));
function cleanCliente(d){
  const nome=(d.nome||'').trim();if(!nome)fail('Informe o nome do cliente.');
  const cpf=fmtCpf(d.cpf),dg=digits(cpf);
  if(dg&&![11,14].includes(dg.length))fail('CPF incompleto. Confira os números digitados.');
  if(dg.length===11&&!validCpf(dg))fail('CPF inválido. Confira os números digitados.');
  if(!tipoById(d.tipo_id))fail('Escolha o tipo de seguro.');
  const sid=d.seguradora_id||null;if(sid&&!DB.seguradoras.some(s=>s.id===sid))fail('Seguradora não encontrada.');
  const nasc=d.nascimento||null;if(nasc&&!parseDate(nasc))fail('Data de nascimento inválida.');
  const uf=(d.uf||'').toUpperCase().trim();if(uf&&!UFS.includes(uf))fail('UF inválida.');
  const ok=allowedKeys(),extras={};
  Object.entries(d.extras||{}).forEach(([k,v])=>{if(ok.has(k)&&v!==null&&v!=='')extras[k]=v});
  return{nome,cpf,tipo_id:d.tipo_id,seguradora_id:sid,email:(d.email||'').trim(),cidade:(d.cidade||'').trim(),uf,nascimento:nasc,extras};
}
function cliSave(d,id){
  const v=cleanCliente(d);let c;
  if(id==null){c=Object.assign({id:++DB.seq.c},v,{criado:nowStr(),atualizado:nowStr()});DB.clientes.push(c)}
  else{c=DB.clientes.find(x=>x.id===id);if(!c)fail('Cliente não encontrado.');Object.assign(c,v,{atualizado:nowStr()})}
  return Object.assign(clone(c),{anexos:anexosDe(c.id)});
}
const clone=o=>JSON.parse(JSON.stringify(o));
const rnd=()=>Array.from(crypto.getRandomValues(new Uint8Array(4)),b=>b.toString(16).padStart(2,'0')).join('');
function cleanTipo(d,tid){
  const nome=(d.nome||'').trim();if(!nome)fail('Informe o nome do tipo de seguro.');
  if(DB.tipos.some(t=>norm(t.nome)===norm(nome)&&t.id!==tid))fail('Já existe um tipo de seguro com esse nome.');
  const campos=[],labels=new Set();
  for(const c of d.campos||[]){
    const label=(c.label||'').trim();if(!label)fail('Todos os campos precisam ter um nome.');
    if(labels.has(norm(label)))fail(`O campo “${label}” aparece mais de uma vez neste tipo.`);labels.add(norm(label));
    const key=/^[a-z0-9_]{3,40}$/.test(c.key||'')?c.key:'c_'+rnd();
    const kind=KINDS.includes(c.kind)?c.kind:'texto';
    const op=(c.opcoes||[]).map(o=>String(o).trim()).filter(Boolean);
    campos.push({key,label,kind,obrigatorio:!!c.obrigatorio,lista:!!c.lista,veiculo:!!c.veiculo,opcoes:kind==='lista'?op:[]});
  }
  return{nome,secao:(d.secao||'').trim()||'Dados do bem segurado',campos};
}
function tipoSave(d,tid){
  const v=cleanTipo(d,tid);let t;
  if(tid==null){t=Object.assign({id:++DB.seq.t,ordem:DB.tipos.length+1},v);DB.tipos.push(t)}
  else{t=tipoById(tid);Object.assign(t,v)}
  return clone(t);
}
function segSave(d,sid){
  const nome=(d.nome||'').trim();if(!nome)fail('Informe o nome da seguradora.');
  if(DB.seguradoras.some(s=>norm(s.nome)===norm(nome)&&s.id!==sid))fail('Essa seguradora já está cadastrada.');
  if(sid==null){const s={id:++DB.seq.s,nome};DB.seguradoras.push(s);return clone(s)}
  const s=DB.seguradoras.find(x=>x.id===sid);s.nome=nome;return clone(s);
}
const state=()=>({tipos:clone([...DB.tipos].sort((a,b)=>a.ordem-b.ordem||a.id-b.id)),
  seguradoras:clone([...DB.seguradoras].sort((a,b)=>coll.compare(a.nome,b.nome))),
  clientes:clone([...DB.clientes].sort((a,b)=>coll.compare(a.nome,b.nome))).map(c=>Object.assign(c,{anexos:anexosDe(c.id)})),
  meta:{anexos_qtd:DB.anexos.length,anexos_bytes:DB.anexos.reduce((t,a)=>t+a.tamanho,0),dados:'Armazenamento interno do aplicativo',ultimo_backup:DB.config.ultimo_backup||null,versao:VERSION}});

/* ---------- anexos ---------- */
const MAX_ANEXO=20*1024*1024;
function detectAnexo(u){
  if(u[0]===0x25&&u[1]===0x50&&u[2]===0x44&&u[3]===0x46&&u[4]===0x2d)return['application/pdf','.pdf'];
  if(u[0]===0xff&&u[1]===0xd8&&u[2]===0xff)return['image/jpeg','.jpg'];
  if(u[0]===0x89&&u[1]===0x50&&u[2]===0x4e&&u[3]===0x47)return['image/png','.png'];
  return[null,null];
}
function b64(buf){const u=new Uint8Array(buf);let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)}
function unb64(str){const bin=atob(str),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u.buffer}
async function anexoAdd(cid,raw){
  const c=DB.clientes.find(x=>x.id===cid);if(!c)fail('Cadastro não encontrado. Salve o cliente antes de anexar.');
  const file=raw.body,buf=await file.arrayBuffer();
  if(!buf.byteLength)fail('Arquivo vazio.');if(buf.byteLength>MAX_ANEXO)fail('Arquivo muito grande (limite de 20 MB).');
  const[mime,ext]=detectAnexo(new Uint8Array(buf));if(!mime)fail('Anexe um arquivo PDF, JPEG ou PNG.');
  let nome=decodeURIComponent((raw.headers&&raw.headers['X-Filename'])||file.name||'apolice').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').trim().slice(0,120)||'apolice';
  if(!/(\.pdf|\.jpe?g|\.png)$/i.test(nome)||!nome.toLowerCase().endsWith(ext)&&!(ext==='.jpg'&&/\.jpeg$/i.test(nome)))nome=nome.replace(/\.[^.]*$/,'')+ext;
  const a={id:++DB.seq.a,cliente_id:cid,nome,mime,tamanho:buf.byteLength,criado:nowStr()};
  await idbSet('anexo:'+a.id,{buf,mime});
  DB.anexos.push(a);c.atualizado=nowStr();
  return{id:a.id,nome,mime,tamanho:a.tamanho};
}
async function anexoGet(id){const a=DB.anexos.find(x=>x.id===id),r=a&&await idbGet('anexo:'+id);if(!r)fail('Arquivo não encontrado no aparelho.');return new Blob([r.buf],{type:r.mime})}
async function anexoDel(id){DB.anexos=DB.anexos.filter(x=>x.id!==id);await idbDel('anexo:'+id)}

/* ---------- exportação ---------- */
function buildXlsx(ids){
  const tmap=Object.fromEntries(DB.tipos.map(t=>[t.id,t])),segs=Object.fromEntries(DB.seguradoras.map(s=>[s.id,s.nome]));
  let clis=[...DB.clientes].sort((a,b)=>coll.compare(a.nome,b.nome));if(ids){const w=new Set(ids);clis=clis.filter(c=>w.has(c.id))}
  const base=[['Nome','texto'],['CPF','texto'],['Tipo de seguro','texto'],['Seguradora','texto'],['E-mail','texto'],['Cidade','texto'],['UF','texto'],['Data de nascimento','data']].map(([label,kind])=>({label,kind}));
  const baseRow=c=>[c.nome,c.cpf,(tmap[c.tipo_id]||{}).nome||'',segs[c.seguradora_id]||'',c.email,c.cidade,c.uf,c.nascimento];
  const val=(k,v)=>v===null||v===undefined||v===''?null:k==='simnao'?(v===true?'Sim':v===false?'Não':v):k==='ano'&&!isNaN(parseInt(v))?parseInt(v):v;
  const used=new Set(),title=t=>{let n=t.replace(/[\[\]:*?\/\\]/g,'-').slice(0,31)||'Planilha',i=2;while(used.has(n.toLowerCase())){n=n.slice(0,28)+' '+i++}used.add(n.toLowerCase());return n};
  const sheets=[{name:title('Todos os clientes'),cols:base,rows:clis.map(baseRow)}];
  DB.tipos.forEach(t=>{
    const mine=clis.filter(c=>c.tipo_id===t.id);if(!mine.length&&!t.campos.length)return;
    sheets.push({name:title(t.nome),cols:base.concat(t.campos.map(f=>({label:f.label,kind:f.kind}))),rows:mine.map(c=>baseRow(c).concat(t.campos.map(f=>val(f.kind,c.extras[f.key]))))});
  });
  return window.XlsxLite.write(sheets);
}
async function buildJson(com){
  const st=state(),out={app:'silva-santos-gestao',versao:VERSION,exportado_em:nowStr(),tipos:st.tipos,seguradoras:st.seguradoras,clientes:st.clientes};
  if(com){out.anexos=[];for(const a of DB.anexos){const r=await idbGet('anexo:'+a.id);if(r)out.anexos.push({id:a.id,cliente_id:a.cliente_id,nome:a.nome,mime:a.mime,tamanho:a.tamanho,criado:a.criado,dados:b64(r.buf)})}}
  return new Blob([JSON.stringify(out,null,1)],{type:'application/json'});
}
async function restore(d){
  if(!d||d.app!=='silva-santos-gestao'||!Array.isArray(d.clientes))fail('Este arquivo não é um backup do programa (.json).');
  const nd={tipos:[],seguradoras:[],clientes:[],anexos:[],config:{ultimo_backup:DB.config.ultimo_backup},seq:{t:0,s:0,c:0,a:0}};
  try{
    (d.tipos||[]).forEach((t,i)=>nd.tipos.push({id:t.id,nome:t.nome,secao:t.secao||'',campos:t.campos||[],ordem:i}));
    (d.seguradoras||[]).forEach(s=>nd.seguradoras.push({id:s.id,nome:s.nome}));
    d.clientes.forEach(c=>nd.clientes.push({id:c.id,nome:c.nome,cpf:c.cpf||'',tipo_id:c.tipo_id,seguradora_id:c.seguradora_id||null,email:c.email||'',cidade:c.cidade||'',uf:c.uf||'',nascimento:c.nascimento||null,extras:c.extras||{},criado:c.criado,atualizado:c.atualizado}));
  }catch(e){fail('Não foi possível restaurar: arquivo incompleto ou corrompido.')}
  nd.seq={t:Math.max(0,...nd.tipos.map(x=>x.id)),s:Math.max(0,...nd.seguradoras.map(x=>x.id)),c:Math.max(0,...nd.clientes.map(x=>x.id)),a:0};
  const antigos=DB.anexos.map(a=>a.id),novos=[];
  try{for(const a of d.anexos||[]){const buf=unb64(a.dados),[mime]=detectAnexo(new Uint8Array(buf));if(!mime)continue;novos.push(a.id);await idbSet('anexo:'+a.id,{buf,mime});nd.anexos.push({id:a.id,cliente_id:a.cliente_id,nome:a.nome,mime,tamanho:buf.byteLength,criado:a.criado});nd.seq.a=Math.max(nd.seq.a,a.id)}}
  catch(e){for(const id of novos)await idbDel('anexo:'+id);fail('Não foi possível restaurar os anexos: arquivo incompleto ou corrompido.')}
  for(const id of antigos)if(!novos.includes(id))await idbDel('anexo:'+id);
  DB=nd;return{ok:true,clientes:nd.clientes.length,anexos:nd.anexos.length};
}

/* ---------- importação ---------- */
const IMPORTS={};
function cleanTable(rows){
  rows=rows.map(r=>Array.from(r||[],v=>v===undefined?null:v));
  while(rows.length&&rows[0].every(blank))rows.shift();
  rows=rows.filter(r=>r.some(v=>!blank(v)));if(!rows.length)return null;
  let width=0;rows.forEach(r=>{for(let i=r.length-1;i>=0;i--)if(!blank(r[i])){width=Math.max(width,i+1);break}});
  const head=[],seen={};
  for(let i=0;i<width;i++){const h=!blank(rows[0][i])?String(rows[0][i]).trim():`Coluna ${i+1}`;seen[h]=(seen[h]||0)+1;head.push(seen[h]===1?h:`${h} (${seen[h]})`)}
  return{colunas:head,linhas:rows.slice(1).map(r=>{const a=r.slice(0,width);while(a.length<width)a.push(null);return a})};
}
function parseCsv(text){
  const first=text.split(/\r?\n/)[0]||'';const delim=[';',',','\t','|'].map(d=>[d,first.split(d).length]).sort((a,b)=>b[1]-a[1])[0][0];
  const rows=[];let row=[],cur='',q=false;
  for(let i=0;i<text.length;i++){const ch=text[i];
    if(q){if(ch==='"'){if(text[i+1]==='"'){cur+='"';i++}else q=false}else cur+=ch}
    else if(ch==='"')q=true;else if(ch===delim){row.push(cur);cur=''}
    else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cur);rows.push(row);row=[];cur=''}
    else cur+=ch}
  if(cur!==''||row.length){row.push(cur);rows.push(row)}
  return rows;
}
const showCell=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v))?String(v).split('-').reverse().join('/'):v==null?'':String(v);
async function importInspect(raw){
  const file=raw.body,name=decodeURIComponent((raw.headers&&raw.headers['X-Filename'])||file.name||'arquivo'),ext=(name.match(/\.[^.]+$/)||[''])[0].toLowerCase();
  if(ext==='.xls')fail('Arquivos .xls antigos não são lidos. Abra no Excel e salve como .xlsx.');
  if(ext==='.accdb'||ext==='.mdb')fail('O celular não abre arquivos do Access. No computador, exporte a tabela para Excel (.xlsx) e importe aqui.');
  if(!['.xlsx','.xlsm','.csv'].includes(ext))fail('Formato não suportado. Use .xlsx ou .csv.');
  const buf=await file.arrayBuffer();let src={};
  try{
    if(ext==='.csv'){let t;try{t=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch(e){t=new TextDecoder('windows-1252').decode(buf)}
      const c=cleanTable(parseCsv(t.replace(/^\uFEFF/,'')));if(c)src['Arquivo CSV']=c}
    else{const raws=await window.XlsxLite.read(buf);Object.entries(raws).forEach(([n,r])=>{const c=cleanTable(r);if(c)src[n]=c})}
  }catch(e){fail('Não foi possível ler o arquivo ('+(e.message||e)+').')}
  if(!Object.keys(src).length)fail('Não encontrei dados no arquivo. A primeira linha de cada aba deve ter os títulos das colunas.');
  const tok=rnd()+rnd();IMPORTS[tok]={fontes:src};
  return{token:tok,fontes:Object.entries(src).map(([n,t])=>({nome:n,colunas:t.colunas,linhas:t.linhas.length,amostra:t.linhas.slice(0,3).map(r=>r.map(showCell))}))};
}
function importRun(d){
  const imp=IMPORTS[d.token];if(!imp||!imp.fontes[d.fonte])fail('Importação expirada. Escolha o arquivo novamente.');
  const src=imp.fontes[d.fonte],mapa=Object.entries(d.mapa||{}).filter(([,v])=>v).map(([k,v])=>[+k,v]);
  if(!mapa.some(([,v])=>v==='nome'))fail('Indique qual coluna contém o nome do cliente.');
  const modo=d.duplicados||'pular',criar=!!d.criar_novos;
  const tn=new Map(DB.tipos.map(t=>[norm(t.nome),t])),tid=new Map(DB.tipos.map(t=>[t.id,t])),sn=new Map(DB.seguradoras.map(s=>[norm(s.nome),s.id]));
  const padrao=tid.get(d.tipo_padrao)||null;
  const ident=(t,cpf,nome,ex)=>{let k='';if(t){const f=t.campos.find(c=>c.lista);if(f)k=norm(ex[f.key]??'')}return[digits(cpf)||'n:'+norm(nome),t?t.id:null,k].join('|')};
  const exist=new Map();DB.clientes.forEach(c=>exist.set(ident(tid.get(c.tipo_id),c.cpf,c.nome,c.extras),c));
  const res={criados:0,atualizados:0,ignorados:0,erros:[],avisos:[],novas_seguradoras:0,novos_tipos:0};
  const err=(n,m)=>{if(res.erros.length<40)res.erros.push(`Linha ${n}: ${m}`)},warn=(n,m)=>{if(res.avisos.length<40)res.avisos.push(`Linha ${n}: ${m}`)};
  const backup=clone(DB);
  try{
    src.linhas.forEach((row,ix)=>{
      const n=ix+2,vals={};
      mapa.forEach(([ci,tg])=>{const v=ci<row.length?row[ci]:null;if(blank(v))return;if(!(tg in vals))vals[tg]=v});
      if(!Object.keys(vals).length)return;
      const nome=String(vals.nome??'').trim();
      if(!nome){err(n,'sem nome, linha ignorada.');res.ignorados++;return}
      let t=padrao;
      if('tipo' in vals){
        t=tn.get(norm(vals.tipo))||null;
        if(!t&&criar){const nm=String(vals.tipo).trim();t={id:++DB.seq.t,nome:nm,secao:'Dados do bem segurado',campos:[],ordem:99};DB.tipos.push(t);tn.set(norm(nm),t);tid.set(t.id,t);res.novos_tipos++}
        if(!t){t=padrao;if(t)warn(n,`tipo “${vals.tipo}” não existe; usado o tipo padrão.`)}
      }
      if(!t){err(n,'tipo de seguro não identificado.');res.ignorados++;return}
      let sid=null;
      if('seguradora' in vals){const sname=String(vals.seguradora).trim();sid=sn.get(norm(sname))||null;
        if(!sid&&criar){sid=++DB.seq.s;DB.seguradoras.push({id:sid,nome:sname});sn.set(norm(sname),sid);res.novas_seguradoras++}
        else if(!sid)warn(n,`seguradora “${sname}” não cadastrada; campo deixado em branco.`)}
      const ex={};
      t.campos.forEach(f=>{const k='x:'+f.key;if(k in vals){const[v,ok]=coerce(f.kind,vals[k],f.opcoes);if(!ok)warn(n,`valor inválido em “${f.label}” (${vals[k]}); ignorado.`);else if(v!==null)ex[f.key]=v}});
      let nasc=null;if('nascimento' in vals){nasc=parseDate(vals.nascimento);if(!nasc)warn(n,'data de nascimento inválida; ignorada.')}
      const cpf=fmtCpf(vals.cpf??'');let uf=String(vals.uf??'').trim().toUpperCase().slice(0,2);
      if(uf&&!UFS.includes(uf)){warn(n,`UF “${uf}” inválida; ignorada.`);uf=''}
      const base={cpf,email:String(vals.email??'').trim(),cidade:String(vals.cidade??'').trim(),uf,nascimento:nasc,seguradora_id:sid};
      const key=ident(t,cpf,nome,ex),old=modo!=='duplicar'?exist.get(key):null;
      if(old&&modo==='pular'){res.ignorados++;return}
      if(old){Object.keys(base).forEach(k=>{if(!blank(base[k]))old[k]=base[k]});old.nome=nome;old.extras=Object.assign({},old.extras,ex);old.atualizado=nowStr();res.atualizados++}
      else{const c=Object.assign({id:++DB.seq.c,nome,tipo_id:t.id,extras:ex,criado:nowStr(),atualizado:nowStr()},base);DB.clientes.push(c);exist.set(key,c);res.criados++}
    });
  }catch(e){DB=backup;fail('A importação foi cancelada e nada foi alterado ('+(e.message||e)+').')}
  return res;
}

/* ---------- roteador ---------- */
async function handle(method,url,body,raw){
  await init();
  let m;
  if(url==='/api/state'&&method==='GET')return state();
  if(m=url.match(/^\/api\/(clientes|tipos|seguradoras)(?:\/(\d+))?$/)){
    const kind=m[1],id=m[2]?+m[2]:null;
    if(method==='POST'&&id===null){const r=kind==='clientes'?cliSave(body):kind==='tipos'?tipoSave(body):segSave(body);await save();return r}
    if(method==='PUT'&&id){const r=kind==='clientes'?cliSave(body,id):kind==='tipos'?tipoSave(body,id):segSave(body,id);await save();return r}
    if(method==='DELETE'&&id){
      if(kind==='clientes'){for(const a of DB.anexos.filter(a=>a.cliente_id===id))await idbDel('anexo:'+a.id);DB.anexos=DB.anexos.filter(a=>a.cliente_id!==id);DB.clientes=DB.clientes.filter(c=>c.id!==id)}
      else if(kind==='tipos'){const n=DB.clientes.filter(c=>c.tipo_id===id).length;if(n)fail(`Este tipo ainda tem ${n} cliente(s) cadastrado(s). Mude o tipo deles antes de excluir.`);DB.tipos=DB.tipos.filter(t=>t.id!==id)}
      else{const n=DB.clientes.filter(c=>c.seguradora_id===id).length;if(n)fail(`Esta seguradora está em ${n} cadastro(s). Mude a seguradora deles antes de excluir.`);DB.seguradoras=DB.seguradoras.filter(s=>s.id!==id)}
      await save();return{ok:true};
    }
  }
  if(url==='/api/export/xlsx'&&method==='POST'){const ids=(body||{}).ids||null;const b=buildXlsx(ids);if(!ids){DB.config.ultimo_backup=nowStr();await save()}return b}
  if(url==='/api/export/json'&&method==='POST'){const b=await buildJson(!!(body||{}).anexos);DB.config.ultimo_backup=nowStr();await save();return b}
  if(url==='/api/restore'&&method==='POST'){const r=await restore(body);await save();return r}
  if((m=url.match(/^\/api\/clientes\/(\d+)\/anexos$/))&&method==='POST'){const r=await anexoAdd(+m[1],raw);await save();return r}
  if((m=url.match(/^\/api\/anexos\/(\d+)$/))){if(method==='GET')return anexoGet(+m[1]);if(method==='DELETE'){await anexoDel(+m[1]);await save();return{ok:true}}}
  if(url==='/api/import/inspect'&&method==='POST')return importInspect(raw);
  if(url==='/api/import/run'&&method==='POST'){const r=importRun(body);await save();return r}
  if(url==='/api/shutdown')return{ok:true};
  fail('Rota não encontrada.');
}
let Q=Promise.resolve();
window.LocalApi={call(method,url,body,raw){const p=Q.then(()=>handle(method,url,body,raw));Q=p.catch(()=>{});return p},
  _debug:{get db(){return DB}}};
})();
