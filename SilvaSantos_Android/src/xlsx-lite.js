/* Leitura e escrita mínima de .xlsx sem dependências (usa DecompressionStream do WebView). */
(function(){
'use strict';
const TD=new TextDecoder(),TE=new TextEncoder();

async function unzip(buf){
  const u8=new Uint8Array(buf),dv=new DataView(buf);
  let e=u8.length-22;while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;
  if(e<0)throw new Error('Arquivo não é um .xlsx válido.');
  const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const files={};
  for(let i=0;i<n;i++){
    if(dv.getUint32(p,true)!==0x02014b50)break;
    const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),el=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lho=dv.getUint32(p+42,true);
    files[TD.decode(u8.subarray(p+46,p+46+nl))]={method,csize,lho};p+=46+nl+el+cl;
  }
  return async name=>{
    const f=files[name];if(!f)return null;
    const nl=dv.getUint16(f.lho+26,true),el=dv.getUint16(f.lho+28,true),st=f.lho+30+nl+el,data=u8.subarray(st,st+f.csize);
    if(f.method===0)return TD.decode(data);
    const ds=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return TD.decode(await new Response(ds).arrayBuffer());
  };
}
const xml=t=>new DOMParser().parseFromString(t,'application/xml');
const all=(n,tag)=>Array.from(n.getElementsByTagNameNS('*',tag));
const colIdx=r=>{let n=0;for(const ch of r.replace(/[^A-Z]/gi,'').toUpperCase())n=n*26+ch.charCodeAt(0)-64;return n-1};
const DATE_IDS=new Set([14,15,16,17,18,19,20,21,22,27,28,29,30,31,32,33,34,35,36,45,46,47,50,51,52,53,54,55,56,57,58]);
const iso=serial=>new Date(Date.UTC(1899,11,30)+Math.round(serial*864e5)).toISOString().slice(0,10);

async function read(buf){
  const get=await unzip(buf);
  const wb=xml(await get('xl/workbook.xml')||'');
  const rels=xml(await get('xl/_rels/workbook.xml.rels')||'');
  const relMap={};all(rels,'Relationship').forEach(r=>relMap[r.getAttribute('Id')]=r.getAttribute('Target'));
  const sst=[];const ss=await get('xl/sharedStrings.xml');
  if(ss)all(xml(ss),'si').forEach(si=>sst.push(all(si,'t').map(t=>t.textContent).join('')));
  const dateXf=new Set();const st=await get('xl/styles.xml');
  if(st){const d=xml(st),custom={};
    all(d,'numFmt').forEach(f=>custom[f.getAttribute('numFmtId')]=f.getAttribute('formatCode'));
    const xfs=all(d,'cellXfs')[0];
    if(xfs)Array.from(xfs.children).forEach((x,i)=>{const id=+x.getAttribute('numFmtId');
      const code=(custom[id]||'').replace(/"[^"]*"|\[[^\]]*\]|\\./g,'');
      if(DATE_IDS.has(id)||(custom[id]&&/[dmyh]/i.test(code)&&!/general/i.test(code)))dateXf.add(i)});}
  const out={};
  for(const sh of all(wb,'sheet')){
    const rid=sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sh.getAttribute('r:id');
    let tg=relMap[rid]||'';tg=tg.startsWith('/')?tg.slice(1):'xl/'+tg;
    const txt=await get(tg);if(!txt)continue;
    const rows=[];
    all(xml(txt),'row').forEach(r=>{
      const arr=[];let seq=0;
      all(r,'c').forEach(c=>{
        const ref=c.getAttribute('r');const ci=ref?colIdx(ref):seq;seq=ci+1;
        const t=c.getAttribute('t'),s=+(c.getAttribute('s')||0);
        const v=all(c,'v')[0],val=v?v.textContent:null;let out_=null;
        if(t==='s')out_=sst[+val]??null;
        else if(t==='inlineStr')out_=all(c,'t').map(x=>x.textContent).join('');
        else if(t==='str'||t==='e')out_=val;
        else if(t==='b')out_=val==='1';
        else if(val!==null&&val!==''){const n=Number(val);out_=dateXf.has(s)&&isFinite(n)?iso(n):n}
        arr[ci]=out_;
      });
      const ri=+(r.getAttribute('r')||rows.length+1)-1;rows[ri]=Array.from(arr,v=>v===undefined?null:v);
    });
    out[sh.getAttribute('name')]=Array.from(rows,r=>r||[]);
  }
  return out;
}

/* ---------- escrita ---------- */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=u8=>{let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=CRC[(c^u8[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
function zip(files){
  const parts=[],cen=[];let off=0;
  const d=new Date(),time=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1),date=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
  for(const [name,text] of files){
    const nb=TE.encode(name),data=TE.encode(text),crc=crc32(data);
    const lh=new DataView(new ArrayBuffer(30));
    lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x0800,true);lh.setUint16(8,0,true);lh.setUint16(10,time,true);lh.setUint16(12,date,true);
    lh.setUint32(14,crc,true);lh.setUint32(18,data.length,true);lh.setUint32(22,data.length,true);lh.setUint16(26,nb.length,true);lh.setUint16(28,0,true);
    parts.push(lh.buffer,nb,data);
    const ch=new DataView(new ArrayBuffer(46));
    ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x0800,true);ch.setUint16(10,0,true);ch.setUint16(12,time,true);ch.setUint16(14,date,true);
    ch.setUint32(16,crc,true);ch.setUint32(20,data.length,true);ch.setUint32(24,data.length,true);ch.setUint16(28,nb.length,true);ch.setUint32(42,off,true);
    cen.push(ch.buffer,nb);off+=30+nb.length+data.length;
  }
  const cs=cen.reduce((a,b)=>a+b.byteLength,0),end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,cs,true);end.setUint32(16,off,true);
  return new Blob([...parts,...cen,end.buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
const colL=i=>{let s='';i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26)}return s};
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main',RNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function sheetXml(cols,rows){
  const nc=cols.length,nr=rows.length+1;
  const widths=cols.map((c,i)=>Math.min(Math.max(String(c.label).length,...rows.map(r=>r[i]==null?0:String(r[i]).length),8)+2,46));
  let x=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>`;
  widths.forEach((w,i)=>x+=`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`);
  x+='</cols><sheetData><row r="1" ht="22" customHeight="1">';
  cols.forEach((c,i)=>x+=`<c r="${colL(i)}1" t="inlineStr" s="1"><is><t>${esc(c.label)}</t></is></c>`);
  x+='</row>';
  rows.forEach((r,ri)=>{
    x+=`<row r="${ri+2}">`;
    cols.forEach((c,i)=>{
      const v=r[i],ref=colL(i)+(ri+2);if(v==null||v==='')return;
      if(c.kind==='data'&&/^\d{4}-\d{2}-\d{2}$/.test(v)){const [y,m,d]=v.split('-').map(Number);x+=`<c r="${ref}" s="2"><v>${(Date.UTC(y,m-1,d)-Date.UTC(1899,11,30))/864e5}</v></c>`}
      else if(c.kind==='moeda'&&typeof v==='number')x+=`<c r="${ref}" s="3"><v>${v}</v></c>`;
      else if(typeof v==='number')x+=`<c r="${ref}"><v>${v}</v></c>`;
      else x+=`<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    });
    x+='</row>';
  });
  return x+`</sheetData><autoFilter ref="A1:${colL(nc-1)}${nr}"/></worksheet>`;
}
const STYLES=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0A2145"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function write(sheets){
  const files=[['[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
   ['_rels/.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RNS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
   ['xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${NS}" xmlns:r="${RNS}"><sheets>${sheets.map((s,i)=>`<sheet name="${esc(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
   ['xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${RNS}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="${RNS}/styles" Target="styles.xml"/></Relationships>`],
   ['xl/styles.xml',STYLES]];
  sheets.forEach((s,i)=>files.push([`xl/worksheets/sheet${i+1}.xml`,sheetXml(s.cols,s.rows)]));
  return zip(files);
}
window.XlsxLite={read,write};
})();
