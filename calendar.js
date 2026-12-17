(() => {
const el = id => document.getElementById(id);
const storeKey = 'winter-work-calendar-v1';
const localDay = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai'});
const today = () => new Date(localDay.format(new Date()) + 'T00:00:00Z');
const iso = d => d.toISOString().slice(0,10);
const dateAt = (year, month, day=1) => new Date(Date.UTC(year,month,day));
const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
const seasons = [
  {id:'spring',label:'春',name:'Spring',scene:'樱月庭院',alt:'月光下的像素樱树庭院',start:2},
  {id:'summer',label:'夏',name:'Summer',scene:'萤火浮岛',alt:'青绿浮岛与夜色中的瀑布',start:5},
  {id:'autumn',label:'秋',name:'Autumn',scene:'晚枫驿站',alt:'紫色暮空下的枫树与驿站',start:8},
  {id:'winter',label:'冬',name:'Winter',scene:'冰湖星台',alt:'雪林、冰湖与点亮的像素观星台',start:11}
];
const cnMonths = '一 二 三 四 五 六 七 八 九 十 十一 十二'.split(' ');
const asset = name => window.calendarAssets?.[name] || name;
const labels = ['樱花','洒水壶','粉蝶','手帐本','独木舟','草帽','甜橙','搪瓷壶','枫叶','橡果','松枝','雪屋'];
const catalog = labels.map((name,i) => ({id:'s'+i,name,src:asset('art/sticker-'+i+'.png')}));
function read(){
  let data;
  try{ data=JSON.parse(localStorage.getItem(storeKey)); }catch{}
  return {notes:data?.notes || {},plans:data?.plans || [],pieces:data?.pieces || [],images:data?.images || []};
}
let state=read(), selected=today(), month=dateAt(selected.getUTCFullYear(),selected.getUTCMonth());
let moving=null, dragged=null, toastTimer, collageOpen=false;
const drafts=new Map();
function warn(message){
  el('toast').textContent=message;el('toast').hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el('toast').hidden=true,3200);
}
function commit(change){
  const next=change(read());
  try{localStorage.setItem(storeKey,JSON.stringify(next));state=next;return true;}
  catch{const message='保存失败，请检查浏览器存储空间';warn(message);el('uploadStatus').textContent=message;return false;}
}
function create(tag,text,className){
  const node=document.createElement(tag);
  if(text!==undefined) node.textContent=text;
  if(className) node.className=className;
  return node;
}
function picture(src,alt=''){
  const img=create('img');img.src=src;img.alt=alt;img.draggable=false;return img;
}
function stickerInfo(id){return catalog.find(x=>x.id===id)||state.images.find(x=>x.id===id);}
function movePiece(id,date){
  if(!commit(s=>({...s,pieces:s.pieces.map(p=>p.id===id?{...p,date}:p)})))return;
  moving=null;selectDate(new Date(date+'T00:00:00Z'));warn('贴纸已移到 '+date);
}
function seasonAt(m){return seasons[Math.floor(((m+10)%12)/3)];}
const digits=[
  ['01110','11011','11011','11011','11011','11011','01110'],
  ['00110','01110','00110','00110','00110','00110','01111'],
  ['01110','11011','00011','00110','01100','11000','11111'],
  ['11110','00011','00011','01110','00011','00011','11110'],
  ['00011','00111','01111','11011','11111','00011','00011'],
  ['11111','11000','11000','11110','00011','00011','11110'],
  ['01110','11000','11000','11110','11011','11011','01110'],
  ['11111','00011','00110','00110','01100','01100','01100'],
  ['01110','11011','11011','01110','11011','11011','01110'],
  ['01110','11011','11011','01111','00011','00011','01110']
];
function drawMonthDigits(monthNumber){
  const canvas=el('monthPixels'),ctx=canvas.getContext('2d');
  const numeral=String(monthNumber).padStart(2,'0');
  canvas.width=23;canvas.height=14;
  ctx.fillStyle='#f4f3ff';
  [...numeral].forEach((digit,i)=>digits[Number(digit)].forEach((row,y)=>{
    [...row].forEach((on,x)=>{if(on==='1')ctx.fillRect(i*13+x*2,y*2,2,2);});
  }));
}
function renderCover(){
  const m=month.getUTCMonth(),y=month.getUTCFullYear(),s=seasonAt(m);
  document.body.dataset.season=s.id;
  drawMonthDigits(m+1);
  el('year').textContent=y;el('monthTitle').textContent=cnMonths[m]+'月';
  el('english').textContent=month.toLocaleDateString('en',{month:'long',timeZone:'UTC'});
  el('scene').textContent=s.scene;el('seasonWord').textContent=s.label+'季';
  el('monthCode').textContent=y+' / '+String(m+1).padStart(2,'0');
  const imagePath=asset('art/'+s.id+'.png');
  if(el('landscape').getAttribute('src')!==imagePath)el('landscape').src=imagePath;el('landscape').alt=s.alt;
  const tabs=seasons.map(item=>{
    const b=create('button',undefined,'season-tab');b.setAttribute('aria-label','翻到'+item.label+'季');
    b.setAttribute('aria-pressed',String(s===item));
    const img=picture(catalog[{spring:0,summer:2,autumn:8,winter:11}[item.id]].src);img.className='swatch';
    b.append(img,create('span',item.label,'season-name'),create('small',item.name));
    b.onclick=()=>{if(s!==item)selectDate(dateAt(y,item.start));};return b;
  });
  el('seasons').replaceChildren(...tabs);
  const seasonalPicks={spring:[0,1,2],summer:[4,5,6],autumn:[8,9,3],winter:[10,11,7]};
  const quick=seasonalPicks[s.id].map(i=>{
    const info=catalog[i],b=create('button');b.setAttribute('aria-label','贴上'+info.name);
    b.append(picture(info.src),create('small',info.name));b.onclick=()=>addSticker(info);return b;
  });
  el('quickStickers').replaceChildren(...quick);
}
function renderCalendar(){
  const y=month.getUTCFullYear(),m=month.getUTCMonth(),prefix=iso(month).slice(0,7),now=iso(today());
  const byDay=new Map();
  for(const plan of state.plans){if(!byDay.has(plan.due))byDay.set(plan.due,[]);byDay.get(plan.due).push(plan);}
  const offset=(month.getUTCDay()+6)%7;
  const cells=Math.ceil((offset+dateAt(y,m+1,0).getUTCDate())/7)*7;
  const buttons=[];
  for(let i=0;i<cells;i++){
    const d=dateAt(y,m,i-offset+1),id=iso(d),plans=byDay.get(id)||[],note=state.notes[id];
    const pieces=state.pieces.filter(p=>p.date===id);
    const b=create('button',undefined,'day');
    b.classList.toggle('weekend',i%7>=5);b.classList.toggle('out',d.getUTCMonth()!==m);
    b.setAttribute('aria-pressed',String(id===iso(selected)));b.dataset.date=id;
    b.setAttribute('aria-label',[id,note?'有备注':'',plans.length?plans.length+'项计划':'',pieces.length?pieces.length+'枚贴纸':''].filter(Boolean).join('，'));
    if(id===now)b.setAttribute('aria-current','date');
    b.append(create('span',d.getUTCDate(),'number'));
    if(plans.length||note){b.append(create('span',plans.length?'▫ '+plans[0].title:note,'entry'));}
    if(pieces.length){
      const group=create('span',undefined,'pieces');
      for(const piece of pieces.slice(0,2)){
        const info=stickerInfo(piece.ref);if(!info)continue;
        const img=picture(info.src,info.name);img.className='piece'+(/^s[0-9]+$/.test(piece.ref)?' pixel-sprite':'');img.draggable=true;
        img.ondragstart=e=>{dragged=piece.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',piece.id);};
        img.ondragend=()=>{dragged=null;};group.append(img);
      }
      if(pieces.length>2)group.append(create('span','+'+(pieces.length-2),'more'));b.append(group);
    }
    b.ondragover=e=>{if(dragged){e.preventDefault();b.classList.add('drag-over');}};
    b.ondragleave=()=>b.classList.remove('drag-over');
    b.ondrop=e=>{e.preventDefault();if(dragged)movePiece(dragged,id);dragged=null;};
    b.onclick=()=>{if(moving)movePiece(moving,id);else selectDate(d);el('grid').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});};
    buttons.push(b);
  }
  el('grid').replaceChildren(...buttons);
  const notes=Object.keys(state.notes).filter(id=>id.startsWith(prefix)).length;
  const count=state.plans.filter(p=>p.due.startsWith(prefix)).length;
  el('summary').textContent=notes+' 天札记 · '+count+' 项计划';
  if(collageOpen)renderCollage();
}
function renderCollage(){
  const prefix=iso(month).slice(0,7),s=seasonAt(month.getUTCMonth());
  const page=el('collagePage'),photo=create('figure',undefined,'print');
  photo.append(picture(asset('art/'+s.id+'.png'),s.alt),create('figcaption',s.scene+' · '+prefix));
  const dates=new Set([...Object.keys(state.notes),...state.plans.map(p=>p.due),...state.pieces.map(p=>p.date)].filter(d=>d.startsWith(prefix)));
  const cards=[photo];
  for(const id of [...dates].sort()){
    const b=create('button',undefined,'clipping');b.setAttribute('aria-label','查看'+id+'的拼贴');
    b.append(create('b',id.slice(5).replace('-',' / ')));
    if(state.notes[id])b.append(create('span',state.notes[id],'clip-note'));
    for(const plan of state.plans.filter(p=>p.due===id))b.append(create('span',(plan.done?'☑ ':'□ ')+plan.title,'clip-note'));
    const strip=create('div',undefined,'clip-strip');
    for(const p of state.pieces.filter(p=>p.date===id)){
      const info=stickerInfo(p.ref);if(info)strip.append(picture(info.src,info.name));
    }
    b.append(strip);b.onclick=()=>{selectDate(new Date(id+'T00:00:00Z'));setView(false);};cards.push(b);
  }
  if(!dates.size){
    const empty=create('div',undefined,'clipping blank');
    empty.append(picture(catalog[[0,4,8,10][seasons.indexOf(s)]].src),create('p','写下札记或贴一枚贴纸，就会收进本月拼贴。'));cards.push(empty);
  }
  page.replaceChildren(...cards);
}
function setView(collage){
  collageOpen=collage;el('monthView').setAttribute('aria-pressed',String(!collage));
  el('collageView').setAttribute('aria-pressed',String(collage));
  el('calendarPage').hidden=collage;el('collagePage').hidden=!collage;if(collage)renderCollage();
}
el('monthView').onclick=()=>setView(false);
el('collageView').onclick=()=>setView(true);
function renderPlans(){
  const sorted=[...state.plans].sort((a,b)=>a.due.localeCompare(b.due));
  const day=sorted.filter(p=>p.due===iso(selected));
  el('dayPlans').replaceChildren(...(day.length?day.map(p=>create('li',(p.done?'☑ ':'□ ')+p.title,p.done?'done':'')):[create('li','当天暂无计划','empty')]));
  el('pending').textContent=sorted.filter(p=>!p.done).length+' 项待完成';
  const rows=sorted.map(p=>{
    const row=create('li'),box=create('input');box.type='checkbox';box.checked=p.done;box.setAttribute('aria-label','标记完成：'+p.title);
    box.onchange=()=>{if(commit(s=>({...s,plans:s.plans.map(v=>v.id===p.id?{...v,done:box.checked}:v)}))){renderPlans();if(collageOpen)renderCollage();}else box.checked=p.done;};
    const due=create('time',p.due);due.dateTime=p.due;
    const del=create('button','删除','remove');del.setAttribute('aria-label','删除计划：'+p.title);
    del.onclick=()=>{if(commit(s=>({...s,plans:s.plans.filter(v=>v.id!==p.id)}))){renderPlans();renderCalendar();}};
    row.append(box,create('span',p.title,p.done?'done':''),due,del);return row;
  });
  el('planList').replaceChildren(...(rows.length?rows:[create('li','暂无工作计划','empty')]));
}
function renderPieces(){
  const node=el('dayStickers');node.replaceChildren();
  const list=state.pieces.filter(p=>p.date===iso(selected));
  if(!list.length){node.append(create('span','还没有贴纸','empty'));return;}
  for(const p of list){
    const info=stickerInfo(p.ref);if(!info)continue;
    const b=create('button',undefined,'placed');b.setAttribute('aria-label','管理贴纸：'+info.name);
    b.append(picture(info.src,info.name));b.onclick=()=>{
      node.replaceChildren(create('span',info.name,'empty'));
      const move=create('button','移到其他日期','subtle'),del=create('button','揭下','subtle'),back=create('button','取消','subtle');
      move.onclick=()=>{moving=p.id;setView(false);node.replaceChildren(create('span','请选择目标日期','empty'),back);el('calendar').scrollIntoView({block:'nearest'});};
      del.onclick=()=>{if(commit(s=>({...s,pieces:s.pieces.filter(v=>v.id!==p.id)}))){moving=null;renderPieces();renderCalendar();}};
      back.onclick=()=>{moving=null;renderPieces();};node.append(move,del,back);
    };node.append(b);
  }
}
function selectDate(d){
  selected=d;month=dateAt(d.getUTCFullYear(),d.getUTCMonth());const id=iso(d);
  el('dayNumber').textContent=d.getUTCDate();el('dateLabel').textContent=id.replaceAll('-',' / ');
  el('weekday').textContent=d.toLocaleDateString('zh-CN',{weekday:'long',timeZone:'UTC'});
  el('due').value=id;el('note').value=drafts.get(id)??state.notes[id]??'';
  el('status').textContent=drafts.has(id)?'有未保存的修改':'';
  renderCover();renderCalendar();renderPlans();renderPieces();
}
function addSticker(info){
  const date=iso(selected);
  if(!commit(s=>({...s,pieces:[...s.pieces,{id:uid(),date,ref:info.id}]})))return;
  if(el('drawer').open)el('drawer').close();renderCalendar();renderPieces();warn('已贴到 '+date);
}
function renderTray(){
  function sample(info){
    const b=create('button',undefined,'sample');b.setAttribute('aria-label','贴上'+info.name);
    const icon=picture(info.src);if(/^s[0-9]+$/.test(info.id))icon.classList.add('pixel-sprite');
    b.append(icon,create('span',info.name));b.onclick=()=>addSticker(info);return b;
  }
  el('builtins').replaceChildren(...catalog.map(sample));
  el('custom').replaceChildren(...(state.images.length?state.images.map(sample):[create('span','上传后可重复使用','empty custom-empty')]));
}
function openDrawer(){
  moving=null;renderPieces();renderTray();el('targetDate').textContent=iso(selected);
  el('uploadStatus').textContent='';el('drawer').showModal();
}
el('allStickers').onclick=openDrawer;el('showStickers').onclick=openDrawer;el('addDaySticker').onclick=openDrawer;
el('closeDrawer').onclick=()=>el('drawer').close();
el('drawer').onclick=e=>{if(e.target===el('drawer'))el('drawer').close();};
el('upload').onchange=async()=>{
  const input=el('upload'),file=input.files[0];if(!file)return;
  input.disabled=true;el('uploadStatus').textContent='正在整理图片…';const url=URL.createObjectURL(file);
  try{
    const img=picture(url);await img.decode();
    const ratio=Math.min(1,240/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    const info={id:uid(),name:file.name.replace(/\.[^.]+$/,'').slice(0,48)||'自选贴纸',src:canvas.toDataURL('image/webp',.83)};
    if(commit(s=>({...s,images:[...s.images,info]}))){renderTray();el('uploadStatus').textContent='已收入贴纸盒，点图片即可贴上。';}
  }catch{el('uploadStatus').textContent='图片未能读取，请选择 PNG、JPEG 或 WebP。';}
  finally{URL.revokeObjectURL(url);input.value='';input.disabled=false;}
};
el('next').onclick=()=>selectDate(dateAt(month.getUTCFullYear(),month.getUTCMonth()+1));
el('prev').onclick=()=>selectDate(dateAt(month.getUTCFullYear(),month.getUTCMonth()-1));
el('today').onclick=()=>selectDate(today());
el('note').oninput=()=>{drafts.set(iso(selected),el('note').value);el('status').textContent='有未保存的修改';};
el('noteForm').onsubmit=e=>{
  e.preventDefault();const id=iso(selected),value=el('note').value.trim();
  if(commit(s=>{const notes={...s.notes};if(value)notes[id]=value;else delete notes[id];return {...s,notes};})){
    drafts.delete(id);el('note').value=value;el('status').textContent='已保存';renderCalendar();
  }
};
el('planForm').onsubmit=e=>{
  e.preventDefault();const input=el('planName'),title=input.value.trim();
  if(!title){input.setCustomValidity('请输入计划标题');input.reportValidity();return;}
  const p={id:uid(),title,due:el('due').value,done:false};
  if(commit(s=>({...s,plans:[...s.plans,p]}))){input.value='';renderCalendar();renderPlans();}
};
el('planName').oninput=()=>el('planName').setCustomValidity('');
window.addEventListener('storage',e=>{if(e.key===storeKey){state=read();selectDate(selected);if(el('drawer').open)renderTray();}});
selectDate(selected);
})();
