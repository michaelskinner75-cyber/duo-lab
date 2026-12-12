// Duo Lab Notebook backup. Bind this script to a PRIVATE Google spreadsheet.
// Run setup once, then deploy as a web app: Execute as Me, access Anyone.
// The endpoint requires the randomly generated secret for every operation.
function setup(){
  const p=PropertiesService.getScriptProperties();
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  if(!ss) throw Error('Open this from Extensions > Apps Script in your backup spreadsheet.');
  if(!p.getProperty('secret')) p.setProperty('secret',Utilities.getUuid()+Utilities.getUuid());
  p.setProperty('spreadsheet',ss.getId());
  const sh=ss.getSheetByName('Notebook backups')||ss.insertSheet('Notebook backups');
  if(!sh.getLastRow()){sh.appendRow(['Backup UTC','Backup ID','Part','Parts','Notebook data']);sh.setFrozenRows(1);}
  console.log('Backup key (keep private): '+p.getProperty('secret'));
}
function doPost(e){
  const out=o=>ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  let lock;
  try{
    const q=JSON.parse(e.postData.contents),p=PropertiesService.getScriptProperties(),secret=p.getProperty('secret');
    if(!secret||q.secret!==secret) return out({ok:false,error:'Incorrect backup key'});
    const sh=SpreadsheetApp.openById(p.getProperty('spreadsheet')).getSheetByName('Notebook backups');
    if(q.action==='ping')return out({ok:true});
    lock=LockService.getScriptLock();lock.waitLock(15000);
    if(q.action==='save'){
      const payload=q.payload;
      if(typeof payload!=='string'||payload.length>2000000)throw Error('Backup exceeds 2 MB');
      const obj=JSON.parse(payload);
      if(obj.version!==1||!obj.data||typeof obj.data!=='object')throw Error('Invalid backup');
      const id=Utilities.getUuid(),date=new Date().toISOString(),chunks=[];
      for(let i=0;i<payload.length;i+=30000)chunks.push(payload.slice(i,i+30000));
      const rows=chunks.map((c,i)=>[date,id,i+1,chunks.length,'~'+c]);
      sh.getRange(sh.getLastRow()+1,1,rows.length,5).setValues(rows);
      SpreadsheetApp.flush();return out({ok:true,date});
    }
    if(q.action==='load'){
      const last=sh.getLastRow();
      if(last<2)return out({ok:false,error:'No backup has been saved yet'});
      const row=sh.getRange(last,1,1,5).getValues()[0],n=Number(row[3]);
      if(!Number.isInteger(n)||n<1||n>last-1)throw Error('Incomplete backup');
      const rows=sh.getRange(last-n+1,1,n,5).getValues();
      if(rows.some((r,i)=>r[1]!==row[1]||Number(r[2])!==i+1||Number(r[3])!==n||!String(r[4]).startsWith('~')))throw Error('Incomplete backup');
      return out({ok:true,date:String(row[0]),payload:rows.map(r=>String(r[4]).slice(1)).join('')});
    }
    return out({ok:false,error:'Unknown action'});
  }catch(err){return out({ok:false,error:String(err.message||err)});}
  finally{if(lock&&lock.hasLock())lock.releaseLock();}
}
