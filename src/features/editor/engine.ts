// @ts-nocheck -- ตัวแก้ portfolio (หลังบ้าน) ย้ายมาจากสคริปต์ใน wireframe/src/preview/editor.html แบบ 1:1
//   สิ่งที่เปลี่ยน: ที่เก็บข้อมูล → lib/storage/portfolio-store · กติกาข้อมูล/คำแปล → lib/portfolio, lib/i18n
//   ตัวอย่างหน้าเว็บโหลด route จริง (/site?edit=1) แล้วรับร่างผ่าน window.pfPreviewHandoff แทน srcdoc ของไฟล์เดี่ยว
//   แผนต่อไป: แยกเป็น React component ตามแท็บ (โปรไฟล์ · ผลงาน · วิธีทำงาน · ประวัติ · ติดต่อ · ท้ายเว็บ) โดยใช้ store เดียวกัน
/* eslint-disable */
import { SITE_EN } from '@/lib/i18n/site';
import { setUiLang, uiLang } from '@/lib/i18n/ui';
import { readResume, readWorks, scanWorkFiles, writeText, ym, type WorkData } from '@/lib/ai';
import { fetchMe, signOut } from '@/lib/api';

import { blankPortfolio } from '@/lib/portfolio/defaults';
import { localize } from '@/lib/portfolio/localize';
import { SAMPLE_PORTFOLIO } from '@/lib/portfolio/sample';
import { EDU_LEVELS, MONTHS_TH, derive, experienceYears, normalize, skillCategory, skillsView } from '@/lib/portfolio/model';
import { ROUTES, pageToRoute, publicBase } from '@/lib/routes';
import { uploadMedia } from '@/lib/storage/media';
import { portfolioStore } from '@/lib/storage/portfolio-store';
import { applyCredits, fetchCredits, fetchPricing, spendCredits } from '@/lib/billing';

/** โยนตอน ?reset=new เพื่อหยุดสคริปต์ระหว่างล้างข้อมูลแล้วโหลดหน้าใหม่ */
export const RESETTING = 'pf: resetting';

export function mountEditor(): void {

'use strict';
/* ==========================================================================
   ข้อมูล 3 ชั้น: D = ร่าง (ตัวอย่างเห็นทันที) · S = บันทึกแล้ว · pf-published = บนเว็บ
   พิมพ์ = ลงร่าง · “บันทึก” = คัดฟอร์มที่เปิดอยู่จากร่างลงฉบับบันทึก · “ยกเลิก” = คืนจากฉบับบันทึก
   กลับ/เปลี่ยนแท็บ = เก็บร่างไว้ (จุดส้มบอก) · ลบ/ลากเรียง/ปักหมุด/เปิดปิดส่วน = มีผลทันที · เผยแพร่ = ส่ง S ขึ้นเว็บ
   ผลงาน 1 ชิ้น = ข้อมูลการ์ด + เรื่องหลัก (case แรกใน caseIds) บันทึกพร้อมกัน · เรื่องเพิ่มเติม = case ที่ 2 ขึ้นไป แก้ในแผงข้าง
   ========================================================================== */
document.addEventListener('pointerdown',function(){document.documentElement.classList.add('ptr')},true);document.addEventListener('keydown',function(e){if(/^(Tab|Arrow|Home|End|Escape|Enter| )/.test(e.key))document.documentElement.classList.remove('ptr')},true);
var LS={get:function(k){try{return localStorage.getItem(k)}catch(e){return null}},set:function(k,v){try{localStorage.setItem(k,v);return true}catch(e){return false}}};
var clone=function(o){return o===undefined?undefined:JSON.parse(JSON.stringify(o))},J=function(o){return JSON.stringify(o===undefined?null:o)};
var N=normalize,DEF=SAMPLE_PORTFOLIO;/* DEF = ข้อความแบบร่างของผู้ช่วย AI จำลอง ไม่ใช่พอร์ตของผู้ใช้ */
/* ที่เก็บข้อมูลพอร์ต (ร่าง · ฉบับบันทึก · ฉบับเผยแพร่): หน่วยความจำ + IndexedDB + localStorage → lib/storage/portfolio-store.ts
   ตัวอย่างหน้าเว็บอ่านร่างจากหน่วยความจำของหลังบ้านตรงๆ (pfPreviewHandoff) จึงไม่ต้องรอเขียนลงเครื่อง */
/* เปิดด้วย ?reset=new = เริ่มใหม่แบบผู้ใช้ใหม่: ล้างพอร์ต (ร่าง · ฉบับบันทึก · ฉบับเผยแพร่) บัญชีตัวอย่าง คำตอบแรกเข้า และการตั้งค่าภาษา/ขนาดตัวหนังสือ แล้วกลับไปหน้าเข้าสู่ระบบ */
if(/[?&]reset=new\b/.test(location.search)){portfolioStore.resetAll(function(){location.replace(location.pathname)});throw new Error(RESETTING)}
var PKEYS=['pf-draft','pf-saved','pf-published'];
function put(k,str){return portfolioStore.write(k,str)}
function getS(k){return portfolioStore.read(k)}
function load(keys){for(var i=0;i<keys.length;i++){var s=getS(keys[i]);if(s)try{return N(JSON.parse(s))}catch(e){}}return N(blankPortfolio())}
/* เปิดด้วย ?reset=blank = ล้างข้อมูลที่กรอกทั้งหมดเป็นหน้าว่าง (ร่าง · ฉบับบันทึก · ฉบับเผยแพร่) เก็บสีแบรนด์และโหมดสว่าง/มืดไว้ แล้วเอาพารามิเตอร์ออกจากที่อยู่ กันล้างซ้ำตอนรีเฟรช */
var RESET=/[?&]reset=blank\b/.test(location.search);
if(RESET){var rb='#4C45D2';try{rb=(JSON.parse(getS('pf-draft')||getS('pf-saved')||'{}').theme||{}).brand||rb}catch(e){}
  var blank0=J(N({version:1,sample:false,site:{name:'',logo:null,year:new Date().getFullYear()},theme:{brand:rb},profile:{name:'',fullName:'',role:'',avatar:null,headline:['',''],lede:'',ledeDraft:false,skills:[],skillSets:[],location:'',status:'open',resume:''},works:[],process:[],featuredCase:null,experience:[],education:[],contact:{heading:'ติดต่อ',email:'',links:[]},cases:{}}));
  PKEYS.forEach(function(k){put(k,blank0)});try{history.replaceState(null,'',location.pathname)}catch(e){}}
/* IndexedDB เปิดเสร็จแล้วพบชุดที่ใหม่กว่า localStorage (เช่น รอบก่อน localStorage เต็ม) = ใช้ชุดนั้นแล้ววาดใหม่ */
portfolioStore.hydrate(function(){S=load(['pf-saved','pf-published']);D=load(['pf-draft','pf-saved','pf-published']);tabs();render();frameTo(curPage)},RESET);
var S=load(['pf-saved','pf-published']),D=load(['pf-draft','pf-saved','pf-published']);
portfolioStore.onConflict(function(){S=load(['pf-saved','pf-published']);D=load(['pf-draft','pf-saved','pf-published']);tabs();render();frameTo(curPage);toast('พอร์ตถูกแก้จากที่อื่น โหลดฉบับล่าสุดมาให้แล้ว')});
/* slug และ plan จริงมาจากหลังบ้านเสมอ: ซิงก์เพื่อให้ลิงก์และสิทธิ์การใช้งานตรงกับหลังบ้าน */
fetchMe().then(function(m){if(!m)return;var a=acctData()||{};a.slug=m.slug;a.siteUrl=location.origin+publicBase(m.slug);if(m.plan)a.plan=m.plan;if(m.planExpiresAt)a.passEnd=m.planExpiresAt;LS.set('pf-acct-demo',JSON.stringify(a));credSync()}).catch(function(){});
if(LS.get('pf-edlang')==='en'&&D&&D.site&&D.site.i18n)LG='en';
var $=function(id){return document.getElementById(id)};
var esc=function(t){return String(t==null?'':t).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
/* ---------- สองภาษา ----------
   LG = ภาษาที่กำลังกรอก · ตำแหน่งข้อมูลในฟอร์มและตัวอย่างเป็นของช่องไทยเสมอ ตอนอ่าน/เขียนค่าเท่านั้นที่สลับไปช่อง _en (LP) */
var LG='th',TRK=/^(name|fullName|role|headline|lede|location|title|sum|summary|detail|outputs|org|points|major|faculty|highlights|activities|heading|label|note|team|problem|solution|result|t|text|cap|by|items)$/;
/* ชุดหลัก (ช่องข้อมูลปกติ) = ภาษาที่ผู้ใช้เลือกเป็นภาษาแรกตอนสร้าง (site.base) · ช่อง _en = ภาษาที่สอง ไม่ว่าจะเป็นอังกฤษหรือไทย */
function BASE(){return D&&D.site&&D.site.i18n&&D.site.base==='en'?'en':'th'}function ALTL(){return BASE()==='en'?'th':'en'}function ALT(){return !!(D&&D.site&&D.site.i18n)&&LG!==BASE()}
var LNM={th:'ไทย',en:'อังกฤษ'},LBT={th:'ไทย',en:'English'};function BN(){return LNM[BASE()]}function AN(){return LNM[ALTL()]}
function LP(p){if(!ALT())return p;var q=p.split('.'),i=q.length-1;while(i>0&&/^\d+$/.test(q[i]))i--;if(!TRK.test(q[i])||/^theme\.|^site\.(name|logo)/.test(p))return p;q[i]+='_en';return q.join('.')}
function lgFmt(v){return v==null?'':Array.isArray(v)?v.map(function(x){return Array.isArray(x)?x.join(' | '):(x==null?'':x)}).join('\n'):String(v)}
/* ช่องข้อความในฟอร์ม: โหมด EN แสดงคำแปล ช่องที่ยังไม่แปลขึ้นข้อความไทยเป็นตัวจางให้ดูเทียบ */
function langPass(root){if(!ALT()||!root)return;[].forEach.call(root.querySelectorAll('input[data-k],textarea[data-k]'),function(t){var k=t.dataset.k,e=LP(k);if(e===k||t.type==='checkbox'||t.hasAttribute('data-num'))return;
  var en=lgFmt(get(D,e)),th=lgFmt(get(D,k));if(t.value!==en&&document.activeElement!==t)t.value=en;t.placeholder=en?'':'พิมพ์คำแปลภาษา'+AN();
  var iw=t.closest('.inw');iw&&iw.classList.toggle('has',t.value!=='');var f=t.closest('.fld'),c=f&&f.querySelector('[data-cnt]');if(c)c.textContent=t.value.length+' / '+c.dataset.cnt;
  var lb=f&&f.querySelector('.lb label');if(lb&&!f.querySelector('.lg-t'))lb.insertAdjacentHTML('afterend','<span class="lg-t" title="ช่องนี้กำลังกรอกภาษา'+AN()+'">'+ALTL().toUpperCase()+'</span>');
  var host=f||t.closest('.chap-h')||iw,old=host&&host.querySelector(':scope > .lg-src');if(host&&th&&!old){var sr=document.createElement('p');sr.className='lg-src';sr.innerHTML='<b>'+LBT[BASE()]+'</b><span></span>';sr.lastChild.textContent=th.length>220?th.slice(0,220)+'…':th;host.appendChild(sr)}})}
function enArr(path){var q=path.split('.');q[q.length-1]+='_en';var a=get(D,q.join('.'));return Array.isArray(a)?a:null}
/* ช่องที่ต้องแปล = ช่องข้อความที่มีตัวอักษรไทย (ชื่อเครื่องมือหรือข้อความที่เป็นอังกฤษอยู่แล้วไม่นับ) · p = ตำแหน่งของช่องคำแปล */
function trList(){var o=[],TH0=/[฀-๿]/,BE=BASE()==='en',TH={test:function(v){return BE?/[A-Za-z]{2}/.test(v)&&!/^\S+@\S+$|^(https?:\/\/)?[^\s\/]+\.[a-z]{2,}(\/\S*)?$/i.test(String(v).trim()):TH0.test(v)}},ne=function(v){return typeof v==='string'&&v.trim()!==''};(function w(x,p,top){if(Array.isArray(x)){x.forEach(function(y,i){w(y,p+i+'.')});return}if(!x||typeof x!=='object')return;Object.keys(x).forEach(function(k){var v=x[k];if(/_en$/.test(k)||(top&&/^(theme|workCats|layout|order|sections)$/.test(k)))return;
  if(TRK.test(k)&&k!=='items'){var e=x[k+'_en'];if(typeof v==='string'){if(TH.test(v))o.push({p:p+k+'_en',th:v,en:ne(e)?e:''})}else if(Array.isArray(v)&&v.every(function(y){return typeof y==='string'})){v.forEach(function(y,i){if(TH.test(y))o.push({p:p+k+'_en.'+i,th:y,en:Array.isArray(e)&&ne(e[i])?e[i]:''})})}else w(v,p+k+'.')}else w(v,p+k+'.')})})(D,'',true);return o}
function trStat(){var l=trList();return{all:l.length,done:l.filter(function(e){return e.en}).length}}
function trTodo(){return trList().filter(function(e){return !e.en})}
/* ใส่คำแปลที่ได้จาก AI: เติมเฉพาะช่องที่ยังว่าง ช่องที่เจ้าของแปลเองแล้วไม่แตะ · เลิกทำได้ */
function trApply(map){var ok={},n=0;trTodo().forEach(function(e){ok[e.p]=1});var ks=Object.keys(map||{}).filter(function(k){return ok[k]&&typeof map[k]==='string'&&map[k].trim()});if(!ks.length)return 0;snap('AI แปลภาษา');ks.forEach(function(k){set(D,k,map[k].trim());n++});persist();render();return n}
var TR_ASK='Translate the Thai values in this JSON into English for a designer\'s portfolio website. Keep every key exactly as it is and reply with the JSON only.\nWrite plain, short English, the way a working designer would describe their own work. No marketing words, no exclamation marks, no filler. Leave product names, tool names and anything already in English unchanged. Keep the markers **, *, ++, == and [text](link) where they are.';
function trCopyText(){var o={};trTodo().forEach(function(e){o[e.p]=e.th});return TR_ASK+'\n\n'+JSON.stringify(o,null,1)}
function trParse(t){t=String(t||'');var a=t.indexOf('{'),b=t.lastIndexOf('}');if(a<0||b<=a)return null;try{var o=JSON.parse(t.slice(a,b+1));return o&&typeof o==='object'?o:null}catch(e){return null}}
/* AI แปลในตัว: กดปุ่มเดียว เห็นความคืบหน้า แล้วอ่านทวนในโหมด English · ต้นแบบ: เครื่องที่มีตัวแปลของ Chrome ใช้ตัวนั้นแปลจริง เครื่องอื่นใส่ข้อความตัวอย่างที่ขึ้นต้นด้วย [EN] (ตอนทำจริงส่งข้อความไทยให้โมเดลแปล) */
function trDlg(){var todo=trTodo(),n=todo.length,a=crGet(),has=!!window.Translator,cost=Math.ceil(n/10)*AICOST.tr,by={};
  todo.forEach(function(e){var t=trTabOf(e.p);by[t]=(by[t]||0)+1});var parts=TABS.filter(function(t){return by[t[0]]}).map(function(t){return t[1]+' '+by[t[0]]+' ช่อง'});
  if(!n){toast('ไม่มีช่องที่ต้องแปลแล้ว');return}
  var m=modal('<h2 class="dg-t" id="dgT">ให้ AI แปล '+n+' ช่องเป็นภาษา'+AN()+'</h2><p class="dg-d">AI ร่างคำแปลจากข้อความภาษา'+BN()+'ที่คุณกรอกไว้ ใส่ให้ทุกช่องที่ยังว่าง ช่องที่คุณแปลเองแล้วจะไม่ถูกแตะ</p>'+
   '<ul class="ck tr-ck"><li><span class="ms" aria-hidden="true">translate</span><span class="t">ที่จะแปล<small>'+esc(parts.join(' · '))+'</small></span></li><li><span class="ms" aria-hidden="true">toll</span><span class="t">ใช้เครดิต AI ตามจำนวนช่อง<small>'+(a?'ตอนนี้เหลือ '+a.coins+' เครดิต':'เข้าสู่ระบบก่อนใช้ AI')+'</small></span></li><li><span class="ms" aria-hidden="true">rate_review</span><span class="t">แปลเสร็จแล้วอ่านทวนได้<small>ระบบสลับไปโหมด '+LBT[ALTL()]+' ให้ แก้ทีละช่องได้ และกดเลิกทำได้</small></span></li></ul>'+
   '<div class="tr-pg" id="trPg" hidden><div class="mt" role="progressbar" aria-valuemin="0" aria-valuemax="'+n+'" aria-valuenow="0" aria-label="ความคืบหน้าการแปล"><i id="trBar" style="width:0%"></i></div><p class="tr-m" id="trM" role="status"></p></div>'+
   
   '<div class="dg-a"><button type="button" class="btn cancel" data-x>ยกเลิก</button><button type="button" class="btn filled" data-trb><span class="ms" aria-hidden="true">auto_awesome</span><span>แปล '+n+' ช่อง</span></button></div>','md');
  var q=function(x){return m.box.querySelector(x)},M=q('#trM'),tb=q('[data-trb]'),stop=false,done=function(k){m.close();if(k){if(!ALT())setLang(ALTL());toast('ใส่คำแปล '+k+' ช่องแล้ว อ่านทวนได้ในโหมด '+LBT[ALTL()],{label:'เลิกทำ',fn:undo})}else toast('ไม่มีช่องไหนถูกเติม')};
  q('[data-x]').onclick=function(){stop=true;m.close()};
  tb.onclick=function(){if(!crSpend('tr',cost,n+' ช่อง')){m.close();return}tb.disabled=true;q('[data-x]').textContent='หยุด';q('#trPg').hidden=false;var map={},i=0,bar=q('#trBar'),pg=q('.mt'),
    step=function(){bar.style.width=Math.round(i/n*100)+'%';pg.setAttribute('aria-valuenow',i);M.textContent='กำลังแปล '+Math.min(i+1,n)+' จาก '+n},
    mock=function(){var nx=function(){if(stop)return;if(i>=n){var k=trApply(map);m.close();if(k&&!ALT())setLang(ALTL());toast(k?(k<n?'แปลให้ '+k+' จาก '+n+' ช่อง อีก '+(n-k)+' ช่องยังแปลไม่ได้ตอนนี้ พิมพ์คำแปลเองได้':'ใส่คำแปล '+k+' ช่องแล้ว'):'ยังแปลข้อความชุดนี้ไม่ได้ตอนนี้ พิมพ์คำแปลเองได้',k?{label:'เลิกทำ',fn:undo}:null);return}step();var r=trKnown(todo[i].th,ALTL());if(r)map[todo[i].p]=r;i++;setTimeout(nx,Math.max(40,Math.min(160,2400/n)))};nx()};
    if(!has){mock();return}M.textContent='กำลังเตรียมตัวแปล ครั้งแรกอาจใช้เวลาสักครู่';
    try{window.Translator.create({sourceLanguage:BASE(),targetLanguage:ALTL(),monitor:function(mo){mo.addEventListener('downloadprogress',function(e){M.textContent='กำลังโหลดตัวแปล '+Math.round((e.loaded||0)*100)+'%'})}}).then(function(tr){var next=function(){if(stop)return;if(i>=n){done(trApply(map));return}step();tr.translate(todo[i].th).then(function(r){map[todo[i].p]=r;i++;next()},function(){i++;next()})};next()},mock)}catch(e){mock()}};
  tb.focus()}
function langUI(){var on=!!(D.site&&D.site.i18n);if(!on)LG='th';var b=$('edLgBtn');if(!b)return;var t=on?'ภาษาที่กำลังกรอก: '+LBT[LG]:'ภาษาของเว็บ';b.setAttribute('aria-label',t);b.title=t;b.classList.toggle('on',on&&ALT())}
/* ป๊อปใต้ปุ่มภาษา: (1) ยังไม่ได้เปิดสองภาษา = อธิบายแล้วให้เปิด (2) สลับมาอังกฤษแล้วยังมีช่องไม่แปล = ถามว่าจะให้ AI ช่วยไหม */
var LGP=null;function lgPopX(){if(!LGP)return;var had=LGP.contains(document.activeElement);LGP.remove();LGP=null;var lb=$('edLgBtn');if(lb)lb.setAttribute('aria-expanded','false');if(had){var bk=lb&&!lb.hidden?lb:$('edLgBtn');bk&&bk.focus()}}
function lgPop(anchor,html){lgPopX();closeMenu&&closeMenu(false);var el=document.createElement('div');el.className='tour lgp';el.setAttribute('role','dialog');el.setAttribute('aria-labelledby','lgpT');el.innerHTML=html;document.body.appendChild(el);LGP=el;var r=anchor.getBoundingClientRect(),w=el.offsetWidth;el.style.left=Math.max(8,Math.min(r.left+r.width/2-w/2,innerWidth-w-8))+'px';el.style.top=(r.bottom+8)+'px';var f=el.querySelector('.btn.filled');f&&f.focus({preventScroll:true});return el}
/* ครั้งแรกที่สลับไปกรอกอังกฤษ: ให้เลือกวิธีใส่คำแปล (AI ใช้เครดิต · แปลเองไม่ใช้) เก็บไว้ที่ site.trMode เปลี่ยนได้จากแถบสีด้านบนฟอร์ม */
function trChoose(){var n=trTodo().length,a=crGet(),m=modal('<h2 class="dg-t" id="dgT">จะใส่คำแปลภาษา'+AN()+'แบบไหน</h2><p class="dg-d">สลับภาษาแล้วระบบไม่แปลให้เอง เลือกวิธีที่สะดวก เปลี่ยนใจทีหลังได้</p><ul class="hub">'+
   '<li><button type="button" class="hub-o" data-trm="ai"><span class="ms" aria-hidden="true">auto_awesome</span><span><b>ให้ AI ร่างคำแปลให้</b><small>ใช้เครดิต AI ตามจำนวนช่องที่แปล'+(a?' ตอนนี้เหลือ '+a.coins+' เครดิต':'')+' คุณอ่านทวนและแก้ได้ทุกช่อง</small></span><span class="ms" aria-hidden="true">chevron_right</span></button></li>'+
   '<li><button type="button" class="hub-o" data-trm="self"><span class="ms" aria-hidden="true">edit</span><span><b>แปลเอง</b><small>ไม่ใช้เครดิต ระบบพาไปทีละช่องที่ยังไม่แปล มีข้อความภาษา'+BN()+'ให้ดูใต้ช่อง</small></span><span class="ms" aria-hidden="true">chevron_right</span></button></li></ul>'+
   '<p class="hint">'+(n?'ตอนนี้มี '+n+' ช่องที่ยังไม่มีคำแปล':'ตอนนี้ยังไม่มีข้อความภาษา'+BN()+'ให้แปล กรอกภาษา'+BN()+'ก่อนแล้วค่อยกลับมาได้')+' ช่องที่ยังไม่แปลจะขึ้นเป็นภาษา'+BN()+'บนเว็บ</p><div class="dg-a"><button type="button" class="btn cancel" data-x>กลับไปกรอกภาษา'+BN()+'</button></div>','md');
  m.box.querySelector('[data-x]').onclick=function(){m.close();setLang(BASE())};m.box.querySelector('.hub-o').focus();
  m.box.querySelectorAll('.hub-o').forEach(function(b){b.onclick=function(){var k=b.dataset.trm;D.site.trMode=k;persist();m.close();render();if(k==='ai'){if(trTodo().length)trDlg();else toast('จำวิธีไว้แล้ว พอมีข้อความภาษา'+BN()+' กด “ให้ AI แปล” ที่แถบด้านบนได้เลย')}else trNext(true)}})}
var TRTAB=[['profile','profile'],['works','works'],['cases','works'],['process','process'],['experience','exp'],['education','exp'],['contact','contact'],['site','footer'],['footer','footer']];
function trTabOf(p){for(var i=0;i<TRTAB.length;i++)if(p.indexOf(TRTAB[i][0]+'.')===0||p===TRTAB[i][0])return TRTAB[i][1];return 'profile'}
/* แปลเอง: พาไปช่องถัดไปที่ยังไม่แปล (เรียงตามลำดับแท็บ) เปิดผลงานหรือ Case study ให้ถ้าช่องอยู่ข้างใน */
function trNext(first){var used={};(D.works||[]).forEach(function(w){(w.caseIds||[]).forEach(function(k){used[k]=1})});var td=trTodo().filter(function(e){var c=/^cases\.([^.]+)\./.exec(e.p);return !c||used[c[1]]});   /* เรื่องที่ไม่ได้ผูกกับผลงานไหนไม่ขึ้นเว็บ ข้ามไป */
  if(!td.length){toast(first?'ยังไม่มีข้อความภาษา'+BN()+'ให้แปล กรอกภาษา'+BN()+'ก่อน แล้วสลับมา '+LBT[ALTL()]+' อีกครั้ง':'แปลครบทุกช่องแล้ว');return}
  var ord=TABS.map(function(t){return t[0]}),cur=document.activeElement&&document.activeElement.dataset?document.activeElement.dataset.k:'';td.sort(function(a,b){return ord.indexOf(trTabOf(a.p))-ord.indexOf(trTabOf(b.p))});
  var ci=-1;var bp=function(x){return String(x).replace(/_en(?=\.|$)/,'')};td.forEach(function(e,i){if(bp(e.p)===cur||(!first&&bp(e.p)===trNext.last))ci=i});var e=td[(ci+1)%td.length],p=bp(e.p),mo=/^(process|experience|education)\.(\d+)\./.exec(p),tab=trTabOf(p),sub=null,sd=null,mw=/^works\.(\d+)\./.exec(p),mc=/^cases\.([^.]+)\./.exec(p);
  trNext.last=p;if(mw&&D.works[+mw[1]])sub={kind:'works',id:D.works[+mw[1]].id};if(mo&&(D[mo[1]]||[])[+mo[2]])sub={kind:mo[1],id:D[mo[1]][+mo[2]].id};
  if(mc){var w=(D.works||[]).filter(function(x){return (x.caseIds||[]).indexOf(mc[1])>=0})[0];if(w){sub={kind:'works',id:w.id};sd=mc[1]}}
  go(tab,sub);if(sd&&D.cases[sd])openSide(sd);
  setTimeout(function(){var pp=p.replace(/\.\d+$/,''),f=document.querySelector('[data-k="'+p+'"]')||document.querySelector('[data-chips="'+pp+'"] input')||document.querySelector('[data-ln="'+pp+'"]')||document.querySelector('[data-k="'+pp+'"]');if(!f&&(trNext.hop=(trNext.hop||0)+1)<8){trNext();return}trNext.hop=0;var n=td.length,at=(ci+1)%n+1;if(f){f.scrollIntoView({block:'center'});f.focus({preventScroll:true});var fl=f.closest('.fld')||f.closest('.inw')||f;fl.classList.add('tr-hit');setTimeout(function(){fl.classList.remove('tr-hit')},1600);say('ช่องที่ยังไม่แปล '+at+' จาก '+n)}else toast('ช่องที่ยังไม่แปลอยู่ในหน้านี้ มองหาช่องที่ขึ้นว่า “พิมพ์คำแปลภาษา'+AN()+'”')},160)}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-trnext]');if(b)trNext();var c=e.target.closest&&e.target.closest('[data-trmode]');if(c)trChoose()});
function lgAsk(){if(!ALT())return;if(!D.site.trMode){trChoose();return}if(D.site.trMode==='self')return;var n=trTodo().length;if(!n)return;var el=lgPop($('edLgBtn'),'<h3 id="lgpT">ยังไม่มีคำแปลภาษา'+AN()+' '+n+' ช่อง</h3><p class="d">สลับภาษาแล้วระบบไม่แปลให้เอง ช่องที่ยังไม่แปลจะขึ้นเป็นภาษา'+BN()+'บนเว็บ จะให้ AI ร่างคำแปลให้ก่อน หรือพิมพ์เองทีละช่องก็ได้</p><div class="tour-a"><button type="button" class="btn ghost sm" data-lgp="x">พิมพ์เอง</button><span class="sp"></span><button type="button" class="btn filled sm" data-lgp="ai"><span class="ms" aria-hidden="true">auto_awesome</span>ให้ AI ช่วยแปล</button></div>')}
document.addEventListener('click',function(e){var t=e.target;if(t.closest&&t.closest('#edLgBtn')){if(LGP){lgPopX();return}if(D.site&&D.site.i18n){var lb=$('edLgBtn');if(MN&&MN.trig===lb){closeMenu(true);return}openMenu(lb,{label:'ภาษาที่กำลังกรอก',w:240,value:LG,back:'#edLgBtn',items:[{head:'ภาษาที่กำลังกรอก'}].concat(['th','en'].map(function(l){return{v:l,label:LBT[l],sub:l===BASE()?'ภาษาแรก':''}})).concat([{v:'__set',label:'ตั้งค่าภาษาของเว็บ',icon:'settings'}]),onPick:function(v){if(v==='__set')go('look');else setLang(v)}});return}$('edLgBtn').setAttribute('aria-expanded','true');lgPop($('edLgBtn'),'<h3 id="lgpT">ทำเว็บสองภาษา</h3><p class="d">'+(D.site.only==='en'?'ตอนนี้เว็บเป็นภาษาอังกฤษภาษาเดียว หัวข้อบนเว็บเป็นอังกฤษ และคุณพิมพ์เนื้อหาเป็นอังกฤษได้เลย':'ตอนนี้เว็บเป็นภาษาไทยภาษาเดียว')+' เปิดสองภาษาแล้วคนดูกดสลับไทยกับอังกฤษได้ มี AI ช่วยแปลให้อัตโนมัติ หรือพิมพ์คำแปลเองทีละช่องก็ได้</p><div class="tour-a"><button type="button" class="btn ghost sm" data-lgp="x">ยังก่อน</button><span class="sp"></span><button type="button" class="btn filled sm" data-lgp="on">เปิดสองภาษา</button></div>');return}
  var b=t.closest&&t.closest('[data-lgp]');if(b){var k=b.dataset.lgp;lgPopX();if(k==='ai')trDlg();else if(k==='on'){if(D.site.only==='en'){confirmDlg({title:'เปิดสองภาษา?',body:'ระบบสองภาษาใช้ภาษาไทยเป็นชุดหลัก เนื้อหาอังกฤษที่พิมพ์ไว้จะไปอยู่ฝั่งภาษาไทยก่อน คุณต้องย้ายหรือพิมพ์ใหม่ในโหมด English',ok:'เปิดสองภาษา'},function(){delete D.site.only;set(D,'site.i18n',true);persist();langUI();render();reloadPrev()});return}set(D,'site.i18n',true);persist();langUI();render();reloadPrev();toast('เปิดสองภาษาแล้ว สลับภาษาที่กรอกได้จากปุ่ม ไทย | English ด้านบน');var f=document.querySelector('[data-edlang="th"]');f&&f.focus()}return}
  if(LGP&&!(t.closest&&t.closest('.lgp')))lgPopX()});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&LGP){e.stopPropagation();lgPopX()}},true);
/* กลุ่มตัวเลือกแบบ seg: ลูกศรซ้ายขวา (และขึ้นลง) ย้ายและเลือกตัวถัดไป Home/End ไปตัวแรกหรือตัวสุดท้าย ตามแบบ radiogroup */
document.addEventListener('keydown',function(e){var t=e.target;if(!t.matches||!t.matches('[role=radio]')||!/^(Arrow(Left|Right|Up|Down)|Home|End)$/.test(e.key)||e.metaKey||e.ctrlKey||e.altKey)return;var g=t.closest('[role=radiogroup]');if(!g)return;var a=[].filter.call(g.querySelectorAll('[role=radio]'),function(b){return !b.disabled&&b.offsetWidth>0}),i=a.indexOf(t);if(i<0||a.length<2)return;e.preventDefault();var n=e.key==='Home'?0:e.key==='End'?a.length-1:(i+(/Right|Down/.test(e.key)?1:a.length-1))%a.length;a[n].click();var f=document.contains(a[n])?a[n]:null;if(!f){var gl=g.getAttribute('aria-labelledby')||g.getAttribute('aria-label'),g2=gl&&[].filter.call(document.querySelectorAll('[role=radiogroup]'),function(x){return (x.getAttribute('aria-labelledby')||x.getAttribute('aria-label'))===gl})[0];f=g2&&g2.querySelector('[role=radio][aria-checked=true]')}f&&f.focus()});

function setLang(l){l=l==='en'&&D.site&&D.site.i18n?'en':'th';if(l===LG){langUI();return}LG=l;LS.set('pf-edlang',l);closeAip&&closeAip(false);langUI();render();reloadPrev();say(l==='en'?'กำลังกรอกภาษาอังกฤษ':'กำลังกรอกภาษาไทย');if(ALT())setTimeout(lgAsk,250);else lgPopX()}
function get(o,p){return p.split('.').reduce(function(x,k){return x==null?undefined:x[k]},o)}
function set(o,p,v){var ks=p.split('.');for(var i=0;i<ks.length-1;i++){if(o[ks[i]]==null)o[ks[i]]=/^\d+$/.test(ks[i+1])?[]:{};o=o[ks[i]]}o[ks[ks.length-1]]=v}
var idx=function(arr,id){for(var i=0;i<(arr||[]).length;i++)if(arr[i].id===id)return i;return -1};
var nid=function(p){return p+Date.now().toString(36)+Math.random().toString(36).slice(2,5)};
var YEAR=new Date().getFullYear();

/* ---------- หน่วยบันทึก ---------- */
function U(kind,key){return{kind:kind,key:key}}
function uRead(d,u){if(u.kind==='obj')return u.key==='look'?{theme:d.theme,site:Object.assign({},d.site,{footer:undefined})}:u.key==='footer'?(d.site||{}).footer:d[u.key];if(u.kind==='case')return d.cases[u.key];var a=get(d,u.kind),i=idx(a,u.key);return i<0?undefined:a[i]}
function uWrite(d,u,v){if(u.kind==='obj'){if(u.key==='look'){var ft=d.site&&d.site.footer;d.theme=v.theme;d.site=v.site;d.site.footer=ft}else if(u.key==='footer')d.site.footer=v;else d[u.key]=v;return}if(u.kind==='case'){if(v===undefined)delete d.cases[u.key];else d.cases[u.key]=v;return}
  var a=get(d,u.kind);if(!a){a=[];set(d,u.kind,a)}var i=idx(a,u.key);if(v===undefined){if(i>=0)a.splice(i,1);return}if(i>=0){a[i]=v;return}
  var da=get(D,u.kind)||[],di=idx(da,u.key),pos=0;for(var k=0;k<di;k++)if(idx(a,da[k].id)>=0)pos++;a.splice(pos,0,v)}
function wCases(d,id){var w=uRead(d,U('works',id));return w?(w.caseIds||[]):[]}
function caseDirty(k){return J(D.cases[k])!==J(S.cases[k])}
function dirty(u){if(J(uRead(D,u))!==J(uRead(S,u)))return true;if(u.kind==='works')return wCases(D,u.key).some(caseDirty);return false}
function linked(d){var m={};(d.works||[]).forEach(function(w){(w.caseIds||[]).forEach(function(k){m[k]=(m[k]||0)+1})});return m}
function mainOf(k){return (D.works||[]).filter(function(x){return (x.caseIds||[])[0]===k})[0]||null}
function allUnits(){var a=[U('obj','profile'),U('obj','contact'),U('obj','look'),U('obj','footer')],L=linked(D);['works','process','experience','education','contact.links'].forEach(function(k){(get(D,k)||[]).forEach(function(x){a.push(U(k,x.id))})});Object.keys(D.cases).forEach(function(k){if(!L[k])a.push(U('case',k))});return a}
var TABU={profile:['obj:profile'],works:['works','case'],process:['process'],exp:['experience','education'],contact:['obj:contact','contact.links'],footer:['obj:footer'],look:['obj:look']};
function tabDirty(t){return allUnits().some(function(u){var tag=u.kind==='obj'?'obj:'+u.key:u.kind;return TABU[t].indexOf(tag)>=0&&dirty(u)})}

/* ---------- เก็บลงเครื่อง ---------- */
function syncSk(d){derive(d)}
var pT=0,pNo=true;function persist(noPrev){derive(D);if(!noPrev)pNo=false;clearTimeout(pT);pT=setTimeout(function(){if(!put('pf-draft',J(D)))toast('พื้นที่เก็บในเครื่องเต็ม ลองใช้ภาพเล็กลง หรือลบภาพบางภาพ');if(!pNo)reloadPrev();pNo=true},350);status()}
function persistS(){if(!put('pf-saved',J(S)))toast('พื้นที่เก็บในเครื่องเต็ม บันทึกไม่ได้')}
/* ตรวจทั้งพอร์ตจากข้อมูล (ไม่ต้องเปิดฟอร์มนั้นอยู่): ช่องที่ต้องแก้ก่อนบันทึก = อีเมล ลิงก์ ปี เกรด · ใช้ทำป้ายแดงที่เมนูซ้ายและกันบันทึก/เผยแพร่ (ข้อ 7, 11) */
function errs(skipActive){var E=[],ak=skipActive&&document.activeElement&&document.activeElement.dataset?document.activeElement.dataset.k:null,
  add=function(tab,sub,sd,path,kind,v,lab){if(path===ak)return;var e=vCheck(kind,0,v);if(e&&e.hard)E.push({tab:tab,sub:sub,side:sd,path:path,msg:e.msg,lab:lab})};
  add('profile',null,null,'profile.resume','url',(D.profile||{}).resume,'ลิงก์ไฟล์ Resume');
  add('contact',null,null,'contact.email','email',(D.contact||{}).email,'อีเมล');
  ((D.contact||{}).links||[]).forEach(function(l,i){add('contact',null,null,'contact.links.'+i+'.url',l.label==='เบอร์โทร'?'phone':l.label==='LINE'?'line':'url',l.url,(l.label==='เบอร์โทร'||l.label==='LINE'?'':'ลิงก์ ')+(l.label||''))});
  (D.works||[]).forEach(function(w,i){var sb={kind:'works',id:w.id};add('works',sb,null,'works.'+i+'.year','year',w.year,'ปีของ '+(w.title||'ผลงาน'));
   (w.caseIds||[]).forEach(function(k){var c=D.cases[k];if(!c)return;(c.chapters||[]).forEach(function(ch,ci){(ch.b||[]).forEach(function(b,bi){var bp='cases.'+k+'.chapters.'+ci+'.b.'+bi,lb='ลิงก์ในบท “'+(ch.t||'')+'”';
    if(b.type==='image')add('works',sb,k,bp+'.href','url',b.href,lb);if(b.type==='video'&&!/^data:/.test(b.src||''))add('works',sb,k,bp+'.src','url',b.src,lb);if(b.type==='links')(b.items||[]).forEach(function(r,ri){add('works',sb,k,bp+'.items.'+ri+'.3','url',r&&r[3],lb)})})})})});
  [['experience','งาน'],['education','การศึกษา']].forEach(function(K){(D[K[0]]||[]).forEach(function(x,i){var sb={kind:K[0],id:x.id},nm=x.title||x.degree||K[1];['from','to'].forEach(function(f){if(f==='to'&&x.now)return;add('exp',sb,null,K[0]+'.'+i+'.'+f+'.y','year',x[f]&&x[f].y,'ปีของ '+nm)});if(K[0]==='education')add('exp',sb,null,'education.'+i+'.gpa','gpa',x.gpa,'เกรดเฉลี่ยของ '+nm)})});
  return E}
var ERR=[];
function goErr(e){go(e.tab,e.sub);if(e.side&&D.cases[e.side])openSide(e.side);setTimeout(function(){var f=document.querySelector('[data-k="'+e.path+'"]');if(f){markErr(f,false);f.scrollIntoView({block:'center'});f.focus({preventScroll:true})}},0)}
function status(){var n=allUnits().filter(dirty).length,E=ERR=errs(true),el=$('edSave'),same=!n&&getS('pf-published')===J(S),lv=same?'บันทึกและเผยแพร่แล้ว':'บันทึกแล้ว ยังไม่ขึ้นเว็บ',w=$('edSaveW');
  if(E.length)w.innerHTML='<button type="button" class="ed-save bad" id="edSave" title="กดเพื่อไปยังจุดแรกที่ต้องแก้"><span class="ms" aria-hidden="true">error</span><span class="txt">ต้องแก้ '+E.length+' จุดก่อนบันทึก</span><span class="vh">ต้องแก้ '+E.length+' จุดก่อนบันทึก กดเพื่อไปยังจุดแรก</span></button>';
  else w.innerHTML='<span class="ed-save" id="edSave">'+(n?'<span class="dirt" aria-hidden="true"></span><span class="txt">ยังไม่บันทึก '+n+' จุด</span><span class="vh">ยังไม่บันทึก '+n+' จุด</span>':'<span class="ms" aria-hidden="true">cloud_done</span><span class="txt">'+lv+'</span><span class="vh">'+lv+'</span>')+'</span>';
  var sb=$('edSaveAll');sb.disabled=!n;sb.title=n?'บันทึกทุกจุดที่แก้ไว้ (⌘S)':'ไม่มีอะไรต้องบันทึก';$('edDiscard').hidden=!n;
  var b=$('edPub');b.disabled=false;b.classList.toggle('filled',!same);b.classList.toggle('outlined',same);b.dataset.share=same?'1':'';b.innerHTML=same?'<span class="ms" aria-hidden="true">ios_share</span>แชร์ลิงก์':n?'<span><span class="pb-l">บันทึกและ</span>เผยแพร่</span>':'เผยแพร่';b.setAttribute('aria-label',same?'แชร์ลิงก์ หน้าเว็บเป็นฉบับล่าสุดแล้ว':n?'บันทึกและเผยแพร่':'เผยแพร่');b.title=same?'หน้าเว็บเป็นฉบับล่าสุดแล้ว กดเพื่อดูลิงก์ คัดลอก แชร์ หรือบันทึก QR':n?'บันทึกทุกจุดที่แก้ไว้ แล้วเอาขึ้นเว็บจริง':'เอาฉบับที่บันทึกไว้ขึ้นเว็บจริง';
  document.querySelectorAll('#edTabs .ed-tab').forEach(function(t){var dt=t.querySelector('.dirt'),on=tabDirty(t.dataset.tab);if(on&&!dt)t.insertAdjacentHTML('beforeend','<span class="dirt" title="ยังไม่บันทึก"></span><span class="vh">(ยังไม่บันทึก)</span>');if(!on&&dt){dt.nextSibling&&dt.nextSibling.remove();dt.remove()}
   var ne=E.filter(function(e){return e.tab===t.dataset.tab}).length,eb=t.querySelector('.errn');t.classList.toggle('has-err',!!ne);if(eb)eb.remove();if(ne)t.querySelector('.tl').insertAdjacentHTML('afterend','<span class="errn" title="มี '+ne+' จุดต้องแก้"><span aria-hidden="true">'+ne+'</span><span class="vh">มี '+ne+' จุดต้องแก้</span></span>')});
  foot();sideFoot()}
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('button#edSave')&&ERR.length)goErr(ERR[0])});
/* บันทึกทุกจุดในครั้งเดียว: ฉบับบันทึก = ร่างทั้งหมด (ข้อ 7) */
function saveAll(quiet){var E=errs();if(E.length){goErr(E[0]);toast('ยังบันทึกไม่ได้ มี '+E.length+' จุดต้องแก้ก่อน เช่น '+(E[0].lab||'ช่องที่ขึ้นสีแดง'));return false}
  (D.works||[]).forEach(function(w){var k=(w.caseIds||[])[0],c=k&&D.cases[k];if(c&&!c.title&&w.title)c.title=w.title});
  S=clone(D);persistS();persist();render();if(!quiet){say('บันทึกแล้ว');toast('บันทึกแล้ว กด “เผยแพร่” เมื่อพร้อมขึ้นเว็บ')}return true}
/* โหมดสว่าง/มืด: ทั้งหลังบ้านและตัวอย่างใช้ค่าเดียวกัน (localStorage theme) */
function themeUI(){var dk=document.documentElement.getAttribute('data-theme')==='dark',b=$('edTheme');b.querySelector('.ms').textContent=dk?'light_mode':'dark_mode';b.setAttribute('aria-label',dk?'เปลี่ยนเป็นโหมดสว่าง':'เปลี่ยนเป็นโหมดมืด')}
/* สลับโหมด: หลังบ้านกับตัวอย่างค่อยๆ เปลี่ยนสีไปพร้อมกัน 160ms · ตัวอย่างไม่โหลดใหม่ */
function setTheme(t,fromPrev){var r=document.documentElement,ap=function(){r.setAttribute('data-theme',t);LS.set('theme',t);themeUI();acctMsg({type:'pf:mode',theme:t})};if(r.getAttribute('data-theme')===t)return;
  if(!fromPrev)msg({type:'pf:mode',theme:t});
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)ap();else{r.classList.add('thm');ap();setTimeout(function(){r.classList.remove('thm')},200)}
  say(t==='dark'?'โหมดมืด':'โหมดสว่าง')}
$('edTheme').onclick=function(){setTheme(document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark')};themeUI();
addEventListener('message',function(e){var m=e.data||{};if(m.type==='pf:mode'&&m.from==='preview'&&IF&&IF.contentWindow&&e.source===IF.contentWindow)setTheme(m.theme,1);if(m.type==='pf:lang'&&IF&&IF.contentWindow&&e.source===IF.contentWindow)setLang(m.lang)});
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-edlang]');if(b){setLang(b.dataset.edlang);var nb=document.querySelector('[data-edlang="'+LG+'"]');if(b.closest('#edBody')){nb=document.querySelector('#edBody [data-edlang="'+LG+'"]')}nb&&nb.focus();return}if(e.target.closest&&e.target.closest('[data-trdlg]')){trDlg();return}var c=e.target.closest&&e.target.closest('[data-deflang]');if(c){D.site.lang=c.dataset.deflang;persist();render();var nc=document.querySelector('[data-deflang="'+D.site.lang+'"]');nc&&nc.focus()}});
$('edAI').onclick=function(){hub()};$('edNavAI').onclick=function(){hub()};
/* ---------- บัญชีและตั้งค่า (หน้า account.html ฝังในหลังบ้าน) ---------- */
var acctOn=false,GATE=false,acctPre=false;   /* acctPre = โหลดหน้าบัญชีรอไว้ในกรอบที่ซ่อนอยู่แล้ว (เปิดแล้วเนื้อหาอยู่ครบ ไม่เห็นกรอบว่างก่อน) */
function acctMsg(m){try{var f=$('edAcctIf');if(f&&f.contentWindow)f.contentWindow.postMessage(m,'*')}catch(e){}}
function acctPlace(){if(GATE)return;var n=$('edNav').getBoundingClientRect(),v=n.height>n.width,el=$('edAcct');el.style.left=(v?n.right:0)+'px';el.style.top=(v?n.top:n.bottom)+'px'}
function acctCoin(){var c=$('edNavCoin');try{var a=JSON.parse(LS.get('pf-acct-demo')||'null');if(a&&a.signed){c.textContent=a.coins;c.hidden=false;c.setAttribute('aria-label','เครดิต AI คงเหลือ '+a.coins);return}}catch(e){}c.hidden=true}
(function(){var m=/[?&]dev=([01])/.exec(location.search);if(m){if(m[1]==='1')LS.set('pf-dev','1');else try{localStorage.removeItem('pf-dev')}catch(e){}}})();
function acctData(){try{return JSON.parse(LS.get('pf-acct-demo')||'null')}catch(e){return null}}
function openAcct(hash){hash=hash||'overview';var f=$('edAcctIf'),u=ROUTES.account+'?embed=1&h='+hash,h=pageHtml(u,1);closeAip(false);if(acctOn||acctPre)acctMsg({type:'pf:acct-go',hash:'#'+hash});else if(h){f.removeAttribute('src');f.srcdoc=h}else f.src=u;
  acctOn=hash;$('edAcct').hidden=false;acctPlace();$('edNav').classList.add('acct-on');$('edTop').classList.add('acct-on');$('edNavAcct').setAttribute('aria-pressed','true')}
function closeAcct(force){crUI();if(GATE&&!force)return;if(!acctOn)return;acctOn=false;$('edAcct').hidden=true;$('edNav').classList.remove('acct-on');$('edTop').classList.remove('acct-on');$('edNavAcct').setAttribute('aria-pressed','false')}
/* เมนูผู้ใช้ (ซ้ายล่าง): บัญชี · ตั้งค่า · ออกจากระบบ แยกเป็นสามรายการ */
/* ประตูเข้าสู่ระบบ: ออกจากระบบหรือยังไม่เคยเข้า = เห็นแต่หน้าเข้าสู่ระบบ · เข้าได้แล้วกลับมาที่ตัวแก้ และถามคำถามแรกเข้าถ้ายังไม่เคยตอบ */
function gate(quiet){if(crGet()){if(GATE){GATE=false;$('edAcct').classList.remove('full');closeAcct(true);firstRun()}return}
  if(GATE){if(!quiet)$('edAcct').hidden=false;return}   /* หน้าเข้าสู่ระบบเปิดอยู่แล้ว ไม่โหลดซ้ำ (เดิมโหลดซ้ำทุกครั้งที่หน้านั้นส่งสถานะกลับมา จอเลยกระพริบ) */
  closeMenu(false);closeAip(false);closeCr();if(acctOn){acctOn=false;$('edAcct').hidden=true;$('edNav').classList.remove('acct-on');$('edTop').classList.remove('acct-on');$('edNavAcct').setAttribute('aria-pressed','false')}
  GATE=true;$('edAcct').classList.add('full');var f=$('edAcctIf'),u=ROUTES.account+'?embed=1&h=overview',h=pageHtml(u,1);if(h){f.removeAttribute('src');f.srcdoc=h}else f.src=u;acctOn='overview';$('edAcct').hidden=!!quiet;setTimeout(function(){try{f.focus()}catch(e){}},300)}
function isNewUser(){return !getS('pf-draft')&&!getS('pf-saved')}
function firstRun(){portfolioStore.whenReady().then(function(){if(isNewUser())setTimeout(function(){if(!document.querySelector('.dlg')&&!GATE)onboard()},600)})}
$('edNavAcct').onclick=function(){var b=this;if(MN&&MN.trig===b){closeMenu(false);return}var a=acctData(),inn=!!(a&&a.signed);
  openMenu(b,{label:'บัญชี',w:240,value:acctOn||'',back:'#edNavAcct',items:inn?[{v:'overview',label:'บัญชีของฉัน',icon:'account_circle',sub:(a.email||'')+' · '+a.coins+' เครดิต'},{v:'settings',label:'ตั้งค่า',icon:'settings'},{v:'help',label:'ติดต่อทีมงาน',icon:'support_agent',sub:'support@migma.site'},{v:'out',label:'ออกจากระบบ',icon:'logout'}]:[{v:'overview',label:'เข้าสู่ระบบ',icon:'login'},{v:'settings',label:'ตั้งค่า',icon:'settings',sub:'ต้องเข้าสู่ระบบก่อน'}],
   onPick:function(v){if(v==='help'){location.href='mailto:support@migma.site';return}if(v==='out'){var d=acctData();if(d){d.signed=false;LS.set('pf-acct-demo',JSON.stringify(d))}signOut().catch(function(){}).then(function(){portfolioStore.clearLocal();location.href=ROUTES.account});return}openAcct(v)}})};
$('edBack').onclick=function(){closeAcct();$('edH')&&$('edH').focus()};
addEventListener('resize',function(){if(acctOn)acctPlace()});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&acctOn&&!GATE&&!document.querySelector('.dlg')){closeAcct();$('edNavAcct').focus()}});
addEventListener('message',function(e){var m=e.data||{},f=$('edAcctIf');if(!f||!f.contentWindow||e.source!==f.contentWindow)return;if(m.type==='pf:acct')acctCoin();if(m.type==='pf:acct'){if(m.data){try{JSON.parse(m.data);LS.set('pf-acct-demo',m.data)}catch(x){}}crUI();if(GATE||!crGet())gate()}if(m.type==='pf:fs')fsApply();if(m.type==='pf:ui'){try{sessionStorage.setItem('pf-ui-back','1')}catch(x){}location.reload();return}if(m.type==='pf:mode'&&(m.theme==='dark'||m.theme==='light'))setTheme(m.theme);if(m.type==='pf:acct-restart'){closeAcct();onboard()}if(m.type==='pf:acct-close'){closeAcct();$('edNavAcct').focus()}if(m.type==='pf:acct-site'){var vb=document.querySelector('.ed-view');vb&&vb.click()}});
/* ---------- เครดิต AI (ตัวจริงอยู่ที่หลังบ้าน · ในเครื่องเก็บ cache ชุดเดียวกับหน้าบัญชีไว้แสดงผลทันที แล้วซิงก์กลับด้วย credSync) ----------
   base = ยอดหลังเติมครั้งล่าสุด · ใช้ไปกี่เปอร์เซ็นต์ = (base − คงเหลือ) / base · เตือนตอนข้าม 75% และ 90% · หมด = ปุ่ม AI พาไปเติม */
var AICOST={polish:1,steps:2,resume:10,'case':5,tr:2};
/* ราคาเครดิตต่องานที่แอดมินตั้งไว้ (/admin) · ค่าข้างบนเป็นแค่ค่าตั้งต้นระหว่างรอโหลด */
fetchPricing().then(function(p){p.costs.forEach(function(c){AICOST[c.kind]=c.credits})}).catch(function(){});
/* ยอดเครดิตจริงจากหลังบ้านลง cache แล้ววาดใหม่ · เรียกหลังงาน AI ทุกครั้ง (หักหรือคืนที่หลังบ้านไปแล้ว) */
function credSync(){return fetchCredits().then(function(c){var a=acctData();if(!a||!a.signed)return;applyCredits(a,c);LS.set('pf-acct-demo',JSON.stringify(a));crUI()}).catch(function(){})}
function crGet(){var a=acctData();return a&&a.signed?a:null}
function crPct(a){var b=Math.max(a.base||a.coins,1);return Math.min(100,Math.max(0,Math.round((b-a.coins)/b*100)))}
function crLv(a){var p=crPct(a);return a.coins<=0?'out':p>=90?'crit':p>=75?'warn':''}
function crUI(){var a=crGet(),c=$('edCr');if(!c)return;c.hidden=!a;if(!a){closeCr();return}var lv=crLv(a);$('edCrN').textContent=a.coins;if(lv)c.setAttribute('data-lv',lv);else c.removeAttribute('data-lv');
  $('edCrS').textContent='เครดิต AI คงเหลือ '+a.coins+(lv==='out'?' หมดแล้ว':lv?' ใช้ไปแล้ว '+crPct(a)+'%':'');if(CRP)drawCr()}
var CRP=null;
function drawCr(){var a=crGet();if(!a||!CRP)return;var p=crPct(a),lv=crLv(a),b=Math.max(a.base||a.coins,1),W={warn:['warning','ใช้ไปเกิน 75% แล้ว เติมไว้ก่อนได้ เครดิตไม่มีวันหมดอายุ'],crit:['warning','เหลือไม่ถึง 10% ใช้ AI ได้อีกไม่กี่ครั้ง'],out:['error','เครดิตหมดแล้ว ปุ่ม AI ใช้ไม่ได้จนกว่าจะเติม ส่วนอื่นของเว็บใช้ได้ปกติ']}[lv];
  CRP.innerHTML='<p class="cr-l" id="crT">เครดิต AI คงเหลือ</p><p class="cr-n"><b>'+a.coins+'</b>เครดิต</p><div class="cr-bar"'+(lv?' data-lv="'+lv+'"':'')+' role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+p+'" aria-label="ใช้ไปแล้ว '+p+' เปอร์เซ็นต์"><i style="width:'+p+'%"></i></div><p class="cr-s"><span>ใช้ไป '+(b-a.coins)+' จาก '+b+'</span><span>'+p+'%</span></p>'+
   (W?'<p class="cr-w" data-lv="'+lv+'"><span class="ms" aria-hidden="true">'+W[0]+'</span><span>'+W[1]+'</span></p>':'')+'<div class="cr-a"><button type="button" class="btn '+(lv?'filled':'outlined')+' sm" data-crgo="credits">เติมเครดิต</button><button type="button" class="btn ghost sm" data-crgo="usage">ดูการใช้</button></div>'}
function openCr(){if(!crGet())return;closeMenu(false);closeAip(false);var c=$('edCr');CRP=document.createElement('div');CRP.className='crpop';CRP.setAttribute('role','dialog');CRP.setAttribute('aria-labelledby','crT');document.body.appendChild(CRP);drawCr();var r=c.getBoundingClientRect(),w=CRP.offsetWidth;CRP.style.top=(r.bottom+8)+'px';CRP.style.left=Math.max(8,Math.min(r.right-w,innerWidth-w-8))+'px';c.setAttribute('aria-expanded','true');CRP.querySelector('button').focus()}
function closeCr(back){if(!CRP)return;CRP.remove();CRP=null;var c=$('edCr');c.setAttribute('aria-expanded','false');if(back)c.focus()}
$('edCr').onclick=function(){if(CRP)closeCr();else openCr()};
document.addEventListener('mousedown',function(e){if(CRP&&!CRP.contains(e.target)&&!$('edCr').contains(e.target))closeCr()});
document.addEventListener('keydown',function(e){if(CRP&&e.key==='Escape'){e.stopPropagation();closeCr(true)}},true);
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-crgo]');if(b){closeCr();openAcct(b.dataset.crgo)}});
function crOut(need,a){var m=modal('<h2 class="dg-t" id="dgT">'+(a.coins<=0?'เครดิต AI หมดแล้ว':'เครดิต AI ไม่พอ')+'</h2><p class="dg-d">'+(a.coins<=0?'ตอนนี้ไม่มีเครดิตเหลือ':'เครดิตที่เหลือ '+a.coins+' ไม่พอสำหรับงานนี้')+' เติมเครดิตแล้วกลับมาทำต่อได้ ข้อมูลที่กรอกไว้ยังอยู่ครบ และส่วนอื่นของเว็บใช้ได้ปกติ</p><div class="dg-a"><button type="button" class="btn cancel" data-x>ไว้ทีหลัง</button><button type="button" class="btn filled" data-ok>เติมเครดิต</button></div>');m.box.querySelector('[data-x]').onclick=m.close;m.box.querySelector('[data-ok]').onclick=function(){m.close();openAcct('credits')};m.box.querySelector('[data-ok]').focus()}
/* ใช้เครดิต: คืน true เมื่อหักได้ · false = ไม่พอ (ขึ้นหน้าต่างพาไปเติม) หรือยังไม่เข้าสู่ระบบ */
function crSpend(kind,n,desc,real){var a=crGet();if(!a){toast('เข้าสู่ระบบก่อนใช้ AI',{label:'เข้าสู่ระบบ',fn:function(){openAcct('overview')}});return false}var c=n||AICOST[kind]||1;if(a.coins<c){crOut(c,a);return false}
  var b0=crPct(a);a.coins-=c;a.log=a.log||[];a.log.unshift({t:new Date().toISOString(),k:kind,d:desc||'',c:-c});LS.set('pf-acct-demo',JSON.stringify(a));crUI();if(!real)spendCredits(kind,Math.max(1,Math.round(c/Math.max(AICOST[kind]||1,1))),desc||'').then(credSync,credSync);var p=crPct(a),go=function(){openAcct('credits')};
  setTimeout(function(){if(a.coins<=0)toast('เครดิต AI หมดแล้ว เติมเพื่อใช้ AI ต่อ',{label:'เติมเครดิต',fn:go});else if(b0<90&&p>=90)toast('ใช้เครดิตไปแล้ว 90% เหลือ '+a.coins+' เครดิต',{label:'เติมเครดิต',fn:go});else if(b0<75&&p>=75)toast('ใช้เครดิตไปแล้ว 75% เหลือ '+a.coins+' เครดิต',{label:'เติมเครดิต',fn:go})},900);return true}
/* ---------- คำถามแรกเข้า 3 ข้อ: เลือกชุดตั้งต้นให้ตรงเป้าหมายและสายงาน แล้วเริ่มจากช่องว่าง (ไม่ใช่ข้อความของคนอื่น) ---------- */
var ONB={goal:[['job','หางานประจำ'],['intern','หาที่ฝึกงาน'],['study','ยื่นเรียนต่อ'],['free','รับงานฟรีแลนซ์'],['other','อย่างอื่น']],
 field:[['design','ออกแบบ'],['dev','โปรแกรมเมอร์'],['edu','การศึกษา'],['office','บัญชีและสำนักงาน'],['other','อื่นๆ']],
 have:[['resume','มี Resume แล้ว'],['files','มีรูปหรือไฟล์ผลงาน'],['none','ยังไม่มี ขอเริ่มกรอกเอง']]};
var ONBSET={design:{sk:['UX/UI','เครื่องมือ'],cat:['Mobile app','Website'],proc:true,cs:true},dev:{sk:['ภาษาและเฟรมเวิร์ก','เครื่องมือ'],cat:['Web app','Open source'],proc:false,cs:true},edu:{sk:['วิชาที่สอน','ทักษะ'],cat:['แผนการสอน','ผลงานนักเรียน','รางวัล'],proc:false,cs:false},office:{sk:['ทักษะหลัก','โปรแกรมที่ใช้'],cat:['งานประจำ','โครงการ'],proc:false,cs:false},other:{sk:['ทักษะหลัก'],cat:[],proc:false,cs:false}};
function onboard(){var fs=LS.get('pf-fs')==='lg';var m=modal('<h2 class="dg-t" id="dgT">เริ่มทำพอร์ตของคุณ</h2><p class="dg-d">ตอบ 4 ข้อ ระบบจัดหัวข้อและคำแนะนำให้ตรงกับสายงานของคุณ เปลี่ยนทีหลังได้ทุกอย่าง</p><form id="onbF" novalidate>'+
   [['goal','1. ทำพอร์ตไปใช้ทำอะไร'],['field','2. คุณทำงานหรือเรียนสายไหน'],['have','3. ตอนนี้มีอะไรอยู่แล้วบ้าง']].map(function(q){return '<fieldset class="onb-q" data-q="'+q[0]+'"><legend>'+q[1]+'</legend><div class="onb-o">'+ONB[q[0]].map(function(o){return '<label><input type="radio" name="'+q[0]+'" value="'+o[0]+'">'+o[1]+'</label>'}).join('')+'</div>'+
     (q[0]==='field'?'<div class="fld onb-x" id="onbX" hidden><label class="lb" for="onbOther"><span>สายงานของคุณ</span><span class="opt">ไม่บังคับ</span></label><span class="inw"><input class="in" id="onbOther" data-max="40" maxlength="40" placeholder="เช่น พยาบาล ช่างภาพ เชฟ" autocomplete="off">'+clrBtn('สายงาน')+'</span></div>':'')+
     '<p class="err onb-e" hidden><span class="ms" aria-hidden="true">error</span>เลือก 1 ข้อ</p></fieldset>'}).join('')+
   '<fieldset class="onb-q onb-lgq" data-q="lang"><legend>4. เว็บของคุณมีภาษาอะไรบ้าง <span class="opt">เลือกได้ทั้งสอง</span></legend><div class="onb-o"><label><input type="checkbox" name="lgth" checked>ไทย</label><label><input type="checkbox" name="lgen">English</label></div><p class="err onb-e" hidden><span class="ms" aria-hidden="true">error</span>เลือกอย่างน้อย 1 ภาษา</p>'+
   '<div id="onbDf" hidden><div class="onb-fs onb-lg2"><span class="lab" id="onbDfL">ภาษาแรก<small>ภาษาที่คุณกรอกก่อน และคนเข้าเว็บเห็นก่อน</small></span><div class="seg" role="radiogroup" aria-labelledby="onbDfL"><button type="button" role="radio" aria-checked="true" data-onbdf="th">ไทย</button><button type="button" role="radio" aria-checked="false" data-onbdf="en">English</button></div></div><p class="lg-n onb-n"><span class="ms" aria-hidden="true">info</span><span id="onbLn">คุณกรอกภาษาไทยก่อน แล้วให้ AI แปลเป็นอังกฤษให้อัตโนมัติ หรือพิมพ์คำแปลเองทีละช่องก็ได้ แก้คำแปลได้ทุกช่อง</span></p></div></fieldset>'+
   '<div class="onb-fs"><span class="lab" id="onbFsL">ขนาดตัวหนังสือ<small>เปลี่ยนแล้วเห็นผลทันที</small></span><div class="seg" role="radiogroup" aria-labelledby="onbFsL"><button type="button" role="radio" aria-checked="'+!fs+'" data-onbfs="md">ปกติ</button><button type="button" role="radio" aria-checked="'+fs+'" data-onbfs="lg">ใหญ่</button></div></div>'+
   '</form><div class="dg-a">'+(D.sample||isNewUser()?'':'<button type="button" class="btn cancel" data-x>ยกเลิก</button>')+'<button type="button" class="btn filled" data-ok>ถัดไป</button></div>','md');
  LS.set('pf-onb','1');if(m.box.querySelector('[data-x]'))m.box.querySelector('[data-x]').onclick=m.close;var f=m.box.querySelector('#onbF'),v=function(n){return (f.querySelector('input[name='+n+']:checked')||{}).value};
  f.addEventListener('change',function(e){var q=e.target.closest('.onb-q');if(!q)return;q.querySelector('.onb-e').hidden=true;if(q.dataset.q==='lang'){f.querySelector('#onbDf').hidden=!(f.lgth.checked&&f.lgen.checked);return}if(e.target.name==='field'){var o=e.target.value==='other';f.querySelector('#onbX').hidden=!o;if(o)f.querySelector('#onbOther').focus()}});
  f.addEventListener('click',function(e){var g=e.target.closest('[data-onbdf]');if(g){[].forEach.call(g.parentNode.children,function(x){x.setAttribute('aria-checked',x===g)});f.querySelector('#onbLn').textContent=g.dataset.onbdf==='en'?'คุณกรอกภาษาอังกฤษก่อน แล้วให้ AI แปลเป็นไทยให้อัตโนมัติ หรือพิมพ์คำแปลเองทีละช่องก็ได้ แก้คำแปลได้ทุกช่อง':'คุณกรอกภาษาไทยก่อน แล้วให้ AI แปลเป็นอังกฤษให้อัตโนมัติ หรือพิมพ์คำแปลเองทีละช่องก็ได้ แก้คำแปลได้ทุกช่อง';return}var b=e.target.closest('[data-onbfs]');if(!b)return;LS.set('pf-fs',b.dataset.onbfs);fsApply();[].forEach.call(b.parentNode.children,function(x){x.setAttribute('aria-checked',x===b)})});
  f.addEventListener('submit',function(e){e.preventDefault()});
  m.box.querySelector('[data-ok]').onclick=function(){var miss=null;['goal','field','have'].forEach(function(n){var q=f.querySelector('[data-q='+n+']'),bad=!v(n);q.querySelector('.onb-e').hidden=!bad;if(bad&&!miss)miss=q});
    if(!f.lgth.checked&&!f.lgen.checked){var lq=f.querySelector('[data-q=lang]');lq.querySelector('.onb-e').hidden=false;if(!miss)miss=lq}
    if(miss){miss.scrollIntoView({block:'nearest'});miss.querySelector('input').focus();return}
    var ot=v('field')==='other'?f.querySelector('#onbOther').value.trim():'';var two=f.lgth.checked&&f.lgen.checked,df=f.querySelector('[data-onbdf="en"]').getAttribute('aria-checked')==='true'?'en':'th';m.close();setup(v('goal'),v('field'),v('have'),ot,two?df:f.lgen.checked?'only-en':'')};m.box.querySelector('input').focus()}
var EN0={'เครื่องมือ':'Tools','ภาษาและเฟรมเวิร์ก':'Languages & frameworks','วิชาที่สอน':'Subjects','ทักษะ':'Skills','ทักษะหลัก':'Core skills','โปรแกรมที่ใช้':'Software','แผนการสอน':'Lesson plans','ผลงานนักเรียน':'Student work','รางวัล':'Awards','งานประจำ':'Day-to-day work','โครงการ':'Projects','ติดต่อ':'Contact','มีงานอยากให้ช่วย ทักมาได้เลย':'Have a project in mind? Say hello.','สนใจร่วมงาน ติดต่อได้ที่นี่':'Interested in working together? Get in touch.'};
/* ต้นแบบที่ยังไม่มี AI จริง: แปลได้เฉพาะคำที่ระบบรู้จัก (ค่าตั้งต้นและคำของหน้าเว็บ) ทั้งสองทิศ · คำที่ผู้ใช้พิมพ์เองปล่อยว่างไว้ ไม่ใส่ข้อความปลอม */
function trKnown(t,to){t=String(t||'').trim();var E=SITE_EN,k;if(to==='en')return EN0[t]||E[t]||'';for(k in EN0)if(EN0[k]===t)return k;for(k in E)if(E[k]===t)return k;return ''}
function setup(goal,field,have,ftext,lang2){var old=[clone(D),clone(S)],T=ONBSET[field]||ONBSET.other,a=acctData(),nm=(a&&a.name)||'',stu=goal==='intern'||goal==='study';
  D=N({version:1,sample:false,site:{name:'',logo:null,year:YEAR},theme:{brand:D.theme.brand},profile:{name:'',fullName:'',role:'',avatar:null,headline:['',''],lede:'',ledeDraft:false,skills:[],skillSets:[],location:'',status:'open',resume:''},works:[],process:[],featuredCase:null,experience:[],education:[],contact:{heading:'ติดต่อ',email:'',links:[]},cases:{}});D.profile.name=nm;D.profile.status=goal==='job'&&field!=='edu'?'open':goal==='free'?'freelance':'';
  D.profile.skillSets=T.sk.map(function(n,i){return{id:'g'+(i+1),name:n,items:[]}});if(T.sk.length>1)D.profile.skillsView='group';D.workCats=T.cat.slice();D.sections.process=!!T.proc;D.sections['case']=!!T.cs&&!/^(intern|study|free)$/.test(goal);
  D.contact.heading=goal==='free'?'มีงานอยากให้ช่วย ทักมาได้เลย':goal==='job'||goal==='intern'?'สนใจร่วมงาน ติดต่อได้ที่นี่':'ติดต่อ';D.setup={goal:goal,field:field,have:have};if(ftext)D.setup.fieldText=ftext;if(/^(intern|study)$/.test(goal))D.order.eduFirst=true;if(lang2==='only-en'){D.site.only='en';D.site.lang='en'}else if(lang2){D.site.i18n=true;D.site.lang=lang2;D.site.base=lang2}LG=lang2==='en'?'en':'th';LS.set('pf-edlang',LG);if(lang2==='en'||lang2==='only-en'){D.profile.skillSets.forEach(function(g){g.name=EN0[g.name]||g.name});D.workCats=D.workCats.map(function(c){return EN0[c]||c});D.contact.heading=goal==='free'?'Have a project in mind? Say hello.':goal==='job'||goal==='intern'?'Interested in working together? Get in touch.':'Contact'}laterNow=false;try{localStorage.removeItem('pf-imp-later')}catch(e){}
  S=clone(D);side=null;persistS();persist();go('profile',null);
  ONBU={d:old[0],s:old[1],j:J(D)};tabs();langUI();
  /* สอนก่อน แล้วค่อยให้กรอก: จอมีทัวร์อย่างเดียว ไม่มี toast แถบขั้นตอนและกล่อง AI ซ่อนไว้จนทัวร์จบ */
  setTimeout(function(){tourStart(have)},350)}
var ONBU=null;
function onbUndo(){if(!ONBU)return;D=ONBU.d;S=ONBU.s;ONBU=null;persistS();persist();tabs();go('profile',null)}
/* ---------- 4 ขั้นที่ต้องมีก่อนเว็บใช้ได้ ---------- */
function wFull(w){return !!(String(w.title||'').trim()||w.cover||String(w.sum||'').trim())}
function steps(){var P=D.profile||{},C=D.contact||{},ok1=!D.sample&&!!String(P.name||'').trim()&&!!(String(P.role||'').trim()||(P.headline||[]).some(function(x){return String(x||'').trim()})),ok3=!D.sample&&(!!String(C.email||'').trim()||(C.links||[]).some(function(l){return String(l.url||'').trim()}));
  return [{k:'profile',t:'ใส่ชื่อและตำแหน่งของคุณ',ok:ok1},{k:'works',t:'เพิ่มผลงาน 1 ชิ้น',ok:!D.sample&&(D.works||[]).some(wFull)},{k:'contact',t:'ใส่ช่องทางติดต่อ ข้ามได้ถ้ายังไม่พร้อม',ok:ok3||(!D.sample&&!!(D.setup&&D.setup.skipContact)),has:ok3},{k:'pub',t:'เผยแพร่ขึ้นเว็บ',ok:!D.sample&&!!getS('pf-published')&&getS('pf-published')===J(S)}]}
function nextBar(){if(D.sample)return '<div class="nx nx-r" style="margin-top:0;border-top:1px solid var(--border)"><span class="nx-t"><b>นี่คือพอร์ตตัวอย่าง</b>ดูแนวได้เต็มที่ พร้อมแล้วกดเริ่มทำของคุณ</span><button type="button" class="btn filled sm" data-act="onb">เริ่มทำของฉัน</button></div>';
  var st=steps(),i=-1,SL=['โปรไฟล์','ผลงาน','ติดต่อ','เผยแพร่'];st.forEach(function(x,n){if(i<0&&!x.ok)i=n});if(i<0)return '';var x=st[i],here=x.k===view.tab;ONBU=null;
  return '<div class="nx" role="group" aria-label="ขั้นตอนทำพอร์ต"><ol class="nx-s">'+st.map(function(y,n){return '<li><button type="button" class="nx-b'+(y.ok?' ok':'')+(n===i?' cur':'')+'" data-nx="'+y.k+'"'+(n===i?' aria-current="step"':'')+' aria-label="ขั้นที่ '+(n+1)+' '+SL[n]+(y.ok?' เสร็จแล้ว':n===i?' ทำอยู่':'')+'"><span class="nx-n" aria-hidden="true">'+(y.ok?'<span class="ms">'+(y.k==='contact'&&!y.has?'remove':'check')+'</span>':(n+1))+'</span><span class="nx-l">'+SL[n]+'</span></button></li>'}).join('')+'</ol><div class="nx-r" role="status"><span class="nx-t"><b>ขั้นที่ '+(i+1)+' จาก 4</b>'+x.t+'</span>'+(x.k==='contact'?'<button type="button" class="btn text sm" data-nx="skipc">ข้าม</button>':'')+(x.k==='pub'?'<button type="button" class="btn filled sm" data-nx="pub">เผยแพร่</button>':here&&!view.sub?'':'<button type="button" class="btn filled sm" data-nx="'+x.k+'">ไปทำ</button>')+'</div></div>'}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-nx]');if(!b)return;if(b.dataset.nx==='pub')$('edPub').click();else if(b.dataset.nx==='skipc'){D.setup=D.setup||{};D.setup.skipContact=true;persist();render();toast('ข้ามช่องทางติดต่อไว้ก่อน กลับมาใส่ได้ที่แท็บ “ติดต่อ”')}else if(b.dataset.nx==='undo')onbUndo();else go(b.dataset.nx,null)});
/* ---------- ตรวจก่อนเผยแพร่ → หน้าสำเร็จที่แชร์ลิงก์ได้ ---------- */
function slugOf(t){return String(t||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,30)}
function slugGuess(){var a=acctData(),P=D.profile||{},c=[a&&a.slug!=='yourname'&&a.slug,slugOf(P.name),slugOf(P.fullName),slugOf(String((D.contact||{}).email||(a&&a.email)||'').split('@')[0])].filter(function(x){return x&&x.length>=3});return c[0]||''}
/* ลิงก์เว็บที่เผยแพร่ = โดเมนที่เปิดอยู่ + /u/<slug> ของบัญชี (slug จากหลังบ้าน) · ไม่ใช้ PUBLIC_ORIGIN ของหลังบ้าน: เปิดผ่านโดเมนไหนก็ได้ลิงก์ของโดเมนนั้น (http ตอน dev · https ตอนจริง) */
function siteHref(){var a=acctData(),s=a&&a.slug&&a.slug!=='yourname'?a.slug:slugGuess();return location.origin+publicBase(s||'yourname')}
function siteUrl(){return siteHref().replace(/^https?:\/\//,'')}
function pubNow(){put('pf-published',J(S));status();say('เผยแพร่แล้ว');render()}
/* QR ขนาดเล็กสำหรับลิงก์ (byte mode · EC ระดับ L · รุ่น 1–5 บล็อกเดียว · mask 0) คืนตาราง true = จุดดำ · ลิงก์ยาวเกิน 106 ไบต์คืน null */
function qrMake(text){var bytes=[],i,j;var u=unescape(encodeURIComponent(text));for(i=0;i<u.length;i++)bytes.push(u.charCodeAt(i));
  var CAP=[0,19,34,55,80,108],ECN=[0,7,10,15,20,26],ver=0;for(i=1;i<=5;i++)if(bytes.length+2<=CAP[i]){ver=i;break}if(!ver)return null;
  var nd=CAP[ver],ne=ECN[ver],bits=[],push=function(v,n){for(var k=n-1;k>=0;k--)bits.push((v>>k)&1)};
  push(4,4);push(bytes.length,8);bytes.forEach(function(b){push(b,8)});for(i=0;i<4&&bits.length<nd*8;i++)bits.push(0);while(bits.length%8)bits.push(0);
  var data=[];for(i=0;i<bits.length;i+=8){var v=0;for(j=0;j<8;j++)v=(v<<1)|bits[i+j];data.push(v)}var pad=[236,17];for(i=0;data.length<nd;i++)data.push(pad[i%2]);
  var EXP=[],LOG=[],x=1;for(i=0;i<255;i++){EXP[i]=x;LOG[x]=i;x<<=1;if(x&256)x^=285}for(i=255;i<512;i++)EXP[i]=EXP[i-255];
  var gen=[1];for(i=0;i<ne;i++){var ng=[];for(j=0;j<=gen.length;j++)ng[j]=0;for(j=0;j<gen.length;j++){ng[j]^=gen[j];ng[j+1]^=EXP[(LOG[gen[j]]+i)%255]}gen=ng}
  var rem=data.concat(new Array(ne).fill(0));for(i=0;i<nd;i++){var c=rem[i];if(c)for(j=0;j<gen.length;j++)rem[i+j]^=EXP[LOG[gen[j]]+LOG[c]]}
  var cw=data.concat(rem.slice(nd)),n=17+4*ver,M=[],F=[];for(i=0;i<n;i++){M.push(new Array(n).fill(false));F.push(new Array(n).fill(false))}
  var set=function(r,c,v){if(r<0||c<0||r>=n||c>=n)return;M[r][c]=!!v;F[r][c]=true};
  var finder=function(r0,c0){for(var r=-1;r<=7;r++)for(var c=-1;c<=7;c++){var on=r>=0&&r<=6&&c>=0&&c<=6&&(r===0||r===6||c===0||c===6||(r>=2&&r<=4&&c>=2&&c<=4));set(r0+r,c0+c,on)}};
  finder(0,0);finder(0,n-7);finder(n-7,0);
  for(i=8;i<n-8;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
  if(ver>1){var a=4*ver+10;for(var r=-2;r<=2;r++)for(var c=-2;c<=2;c++)set(a+r,a+c,Math.max(Math.abs(r),Math.abs(c))!==1)}
  set(n-8,8,true);
  /* จองที่ของ format info */
  for(i=0;i<9;i++){if(!F[8][i])set(8,i,false);if(!F[i][8])set(i,8,false)}for(i=0;i<8;i++){set(8,n-1-i,false);set(n-1-i,8,M[n-1-i][8])}set(n-8,8,true);
  var all=[];cw.forEach(function(b){for(var k=7;k>=0;k--)all.push((b>>k)&1)});
  var idx=0,up=true;for(var col=n-1;col>0;col-=2){if(col===6)col--;for(var t=0;t<n;t++){var row=up?n-1-t:t;for(var k2=0;k2<2;k2++){var cc=col-k2;if(F[row][cc])continue;var bit=idx<all.length?all[idx]:0;idx++;if((row+cc)%2===0)bit^=1;M[row][cc]=!!bit}}up=!up}
  var fmt=[1,1,1,0,1,1,1,1,1,0,0,0,1,0,0];   /* ระดับ L + mask 0 */
  for(i=0;i<=5;i++)M[8][i]=!!fmt[i];M[8][7]=!!fmt[6];M[8][8]=!!fmt[7];M[7][8]=!!fmt[8];for(i=9;i<15;i++)M[14-i][8]=!!fmt[i];
  for(i=0;i<7;i++)M[n-1-i][8]=!!fmt[i];for(i=7;i<15;i++)M[8][n-15+i]=!!fmt[i];
  return M}
/* QR แบบของระบบ: จุดข้อมูลเป็นวงกลม ตาสามมุมเป็นสี่เหลี่ยมมุมมน ใจกลางตาเป็นสีม่วงของโลโก้ และจุดเล็งมุมขวาล่างเป็นจุดชมพูเดียวกับจุดท้ายโลโก้ m.
   สีพื้นขาวและจุดเข้มคงที่ทั้งโหมดสว่างและมืด เพราะกล้องต้องการคอนทราสต์สูง · opt.mono = ขาวดำล้วนสำหรับเอกสารพิมพ์ */
function qrSvg(text,px,opt){opt=opt||{};var M=qrMake(text);if(!M)return '';var n=M.length,q=3,s=n+q*2,ver=(n-17)/4,cs=typeof getComputedStyle==='function'&&typeof document!=='undefined'?getComputedStyle(document.documentElement):null,
   tk=function(v,d){var x=cs&&cs.getPropertyValue(v).trim();return x||d},ink=opt.mono?'#111':(opt.ink||'#1D1B33'),dark=function(c){var m=/^#([0-9a-f]{6})$/i.exec(c);if(!m)return false;var v=parseInt(m[1],16),L=(.2126*(v>>16&255)+.7152*(v>>8&255)+.0722*(v&255))/255;return L<.45},pick=function(v,d){var c=tk(v,d);return dark(c)?c:d},
   /* ใช้ค่าสีของโหมดสว่างเสมอ (QR อยู่บนพื้นขาว) และถ้าสีแบรนด์ที่ผู้ใช้เลือกอ่อนเกินจนสแกนยาก ใช้สีตั้งต้นแทน */
   c1=opt.mono?'#111':(opt.c1||pick('--brand-500','#4B45D0')),c2=opt.mono?'#111':(opt.c2||pick('--brand-accent','#E0457B'));
  var eye=function(r,c){return r<7&&c<7||r<7&&c>=n-7||r>=n-7&&c<7},al=ver>1?4*ver+10:-9,inAl=function(r,c){return ver>1&&Math.abs(r-al)<=2&&Math.abs(c-al)<=2},d='';
  M.forEach(function(row,y){row.forEach(function(v,x){if(v&&!eye(y,x)&&!inAl(y,x))d+='M'+(x+q+.5)+' '+(y+q+.04)+'a.46 .46 0 1 0 .001 0z'})});
  var E=function(r,c){var x=c+q,y=r+q;return '<path fill="'+ink+'" fill-rule="evenodd" d="M'+(x+2)+' '+y+'h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2zM'+(x+2)+' '+(y+1)+'a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1z"/><rect x="'+(x+2)+'" y="'+(y+2)+'" width="3" height="3" rx="1" fill="'+c1+'"/>'};
  var A=ver>1?'<path fill="'+ink+'" fill-rule="evenodd" d="M'+(al-2+q+1.2)+' '+(al-2+q)+'h2.6a1.2 1.2 0 0 1 1.2 1.2v2.6a1.2 1.2 0 0 1-1.2 1.2h-2.6a1.2 1.2 0 0 1-1.2-1.2v-2.6a1.2 1.2 0 0 1 1.2-1.2zM'+(al-1+q+.4)+' '+(al-1+q)+'a.4 .4 0 0 0-.4 .4v2.2a.4 .4 0 0 0 .4 .4h2.2a.4 .4 0 0 0 .4-.4v-2.2a.4 .4 0 0 0-.4-.4z"/><circle cx="'+(al+q+.5)+'" cy="'+(al+q+.5)+'" r=".5" fill="'+c2+'"/>':'';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+s+' '+s+'" width="'+(px||160)+'" height="'+(px||160)+'" role="img" aria-label="QR ของลิงก์ '+String(text).replace(/[<>&"]/g,'')+'"><rect width="'+s+'" height="'+s+'" rx="'+(opt.mono?0:2.2)+'" fill="#fff"/><path d="'+d+'" fill="'+ink+'"/>'+E(0,0)+E(0,n-7)+E(n-7,0)+A+'</svg>'}
/* บันทึก QR เป็น PNG (วาด SVG ลง canvas) */
function qrSave(text,name){var svg=qrSvg(text,640),im=new Image();im.onload=function(){var c=document.createElement('canvas');c.width=c.height=640;c.getContext('2d').drawImage(im,0,0,640,640);var a=document.createElement('a');a.download=(name||'qr')+'.png';a.href=c.toDataURL('image/png');document.body.appendChild(a);a.click();a.remove()};im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)}
/* (ปิดไว้ก่อน: ยังไม่มีปุ่มเรียกในหน้าจอ รอระบบสร้างไฟล์ฝั่งเซิร์ฟเวอร์) */
/* ---------- ส่งออก PDF: สร้างหน้าเอกสาร A4 จากข้อมูลเดียวกับเว็บ แล้วเปิดหน้าพิมพ์ของเบราว์เซอร์ (เลือก “บันทึกเป็น PDF”) · kind = resume | book ---------- */
function pdfDoc(kind){var X=ALT()?localize(clone(D)):D,P=X.profile||{},C=X.contact||{},EN=CL()==='en',T=function(th,en){return EN?en:th},e=esc,has=function(v){return Array.isArray(v)?v.some(function(y){return String(y||'').trim()}):!!String(v==null?'':v).trim()},
   plain=function(t){return e(String(t||'').replace(/\*\*|\+\+|==/g,'').replace(/\*(\S[^*]*)\*/g,'$1').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1'))},url=siteHref();
  var ct=[C.email].concat((C.links||[]).filter(function(l){return has(l.url)}).map(function(l){return (l.label?l.label+': ':'')+String(l.url).replace(/^https?:\/\//,'')})).filter(has);if(has(P.location))ct.push(P.location);
  var skills=(P.skillSets||[]).filter(function(g){return has(g.items)}),sk=skills.length?skills.map(function(g){return '<p class="sk"><b>'+e(g.name||'')+'</b> '+g.items.map(e).join(' · ')+'</p>'}).join(''):has(P.skills)?'<p class="sk">'+P.skills.map(e).join(' · ')+'</p>':'';
  var li=function(a){a=(a||[]).filter(has);return a.length?'<ul>'+a.map(function(x){return '<li>'+plain(x)+'</li>'}).join('')+'</ul>':''};
  var jobs=(X.experience||[]).map(function(j){return '<div class="it"><div class="yr">'+e(j.period||'')+'</div><div><h3>'+e(j.title||'')+'</h3><p class="org">'+e([j.org,j.type].filter(has).join(' · '))+'</p>'+li(j.points)+'</div></div>'}).join('');
  var edu=(X.education||[]).map(function(d){return '<div class="it"><div class="yr">'+e(d.period||'')+'</div><div><h3>'+e(d.degree||'')+'</h3><p class="org">'+e([d.org,d.faculty,d.gpa&&(T('เกรดเฉลี่ย ','GPA ')+d.gpa),d.honors].filter(has).join(' · '))+'</p>'+li(d.highlights)+li(d.activities)+'</div></div>'}).join('');
  var secJ=jobs?'<section><h2>'+T('ประสบการณ์','Experience')+'</h2>'+jobs+'</section>':'',secE=edu?'<section><h2>'+T('การศึกษา','Education')+'</h2>'+edu+'</section>':'',hist=(X.order&&X.order.eduFirst)?secE+secJ:secJ+secE;
  var works=(X.works||[]).filter(wFull),wl=works.length?'<section><h2>'+T('ผลงาน','Work')+'</h2>'+works.slice(0,kind==='resume'?5:99).map(function(w){return '<div class="it"><div class="yr">'+e(w.wip?T('กำลังทำ','Ongoing'):w.year||'')+'</div><div><h3>'+e(w.title||'')+'</h3><p class="org">'+e([w.cat].concat(w.tags||[]).filter(has).join(' · '))+'</p>'+(has(w.sum)?'<p>'+plain(w.sum)+'</p>':'')+'</div></div>'}).join('')+'</section>':'';
  var head='<header><div><h1>'+e(P.fullName||P.name||'')+'</h1>'+(has(P.role)?'<p class="role">'+e(P.role)+'</p>':'')+'<p class="ct">'+ct.map(e).join('  ·  ')+'</p></div><div class="qr">'+qrSvg(url,84,{mono:1})+'<span>'+e(siteUrl())+'</span></div></header>'+((P.headline||[]).some(has)||has(P.lede)?'<p class="lede">'+plain([(P.headline||[]).filter(has).join(' '),P.lede].filter(has).join(' — ').replace(' — ',' '))+'</p>':'');
  var body=head+(sk?'<section><h2>'+T('ทักษะ','Skills')+'</h2>'+sk+'</section>':'');
  if(kind==='resume')body+=hist+wl;
  else{body+=hist;works.forEach(function(w){var k=(w.caseIds||[])[0],c=k&&X.cases[k],t=(c&&c.teaser)||{},ch='';
     if(c)(c.chapters||[]).forEach(function(cp){var inner='';(cp.b||[]).forEach(function(b){if((b.type==='p'||b.type==='callout'||b.type==='quote')&&has(b.text))inner+='<p'+(b.type==='quote'?' class="q"':'')+'>'+plain(b.text)+'</p>';else if(b.type==='h'&&has(b.text))inner+='<h4>'+plain(b.text)+'</h4>';else if(b.type==='image'&&b.src)inner+='<img class="im" src="'+e(b.src)+'" alt="">';else if(b.type==='stats')inner+=li((b.items||[]).filter(function(r){return r&&has(r[0])&&r[0]!=='—'}).map(function(r){return r[0]+' '+(r[1]||'')}));else if(b.type==='steps'||b.type==='out')inner+=li((b.items||[]).map(function(r){return Array.isArray(r)?r.filter(has).join(' — '):r}))});if(inner)ch+=(has(cp.t)?'<h3 class="cp">'+e(cp.t)+'</h3>':'')+inner});
     body+='<section class="wk"><p class="k">'+e([w.cat,w.wip?T('กำลังทำ','Ongoing'):w.year].filter(has).join(' · '))+'</p><h2 class="big">'+e(w.title||'')+'</h2>'+(has(w.sum)?'<p class="lede">'+plain(w.sum)+'</p>':'')+(w.cover?'<img class="cv" src="'+e(w.cover)+'" alt="">':'')+
      (c&&(has(c.role)||has(c.time)||has(c.team))?'<p class="org">'+e([c.role,c.time,c.team].filter(has).join(' · '))+'</p>':'')+
      ([['ปัญหา','Problem',t.problem],['ทางแก้','Solution',t.solution],['ผลลัพธ์','Result',t.result]].filter(function(r){return has(r[2])}).map(function(r){return '<p><b>'+T(r[0],r[1])+'</b> '+plain(r[2])+'</p>'}).join(''))+ch+'</section>'})}
  var ff=getComputedStyle(document.body).fontFamily;
  /* สีของเอกสารพิมพ์: ขาวดำเทาเท่านั้นเพื่อให้พิมพ์และอ่านบนกระดาษได้ชัด ไม่ใช้สีแบรนด์ของหลังบ้าน */
  return '<!doctype html><html lang="'+(EN?'en':'th')+'"><head><meta charset="utf-8"><title>'+e((P.name||'portfolio')+(kind==='resume'?' Resume':' Portfolio'))+'</title><style>:root{--ink:#111;--mut:#555;--line:#ccc}@page{size:A4;margin:16mm 15mm}*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0;font:400 10.5pt/1.55 '+ff.replace(/"/g,"'")+';color:var(--ink);background:#fff}'+
   '.pg{max-width:180mm;margin:0 auto;padding:12mm 0}header{display:flex;justify-content:space-between;gap:10mm;align-items:flex-start;border-bottom:1.5pt solid var(--ink);padding-bottom:5mm}h1{font-size:22pt;line-height:1.2;margin:0}.role{font-size:12pt;margin:1mm 0 0}.ct{color:var(--mut);margin:2mm 0 0;font-size:9.5pt}.qr{flex:none;text-align:center;font-size:7.5pt;color:var(--mut)}.qr svg{display:block;margin:0 auto 1mm}.qr span{display:block}'+
   '.lede{font-size:11.5pt;margin:5mm 0 0}section{margin-top:7mm}h2{font-size:10pt;letter-spacing:.04em;text-transform:uppercase;color:var(--mut);border-bottom:.5pt solid var(--line);padding-bottom:1.5mm;margin:0 0 3mm}.it{display:grid;grid-template-columns:30mm 1fr;gap:4mm;margin:0 0 4mm;break-inside:avoid}.yr{color:var(--mut);font-size:9.5pt}h3{font-size:11pt;margin:0}.org{color:var(--mut);margin:0 0 1mm;font-size:9.5pt}p{margin:0 0 1.5mm}ul{margin:1mm 0 0;padding-left:5mm}li{margin:0 0 .5mm}.sk{margin:0 0 1mm}.sk b{display:inline-block;min-width:30mm}'+
   '.wk{break-before:page}.wk .k{color:var(--mut);font-size:9.5pt;margin:0}.big{font-size:18pt;text-transform:none;letter-spacing:0;color:var(--ink);border:0;padding:0;margin:0 0 2mm;line-height:1.25}.cv{display:block;width:100%;max-height:95mm;object-fit:cover;object-position:top;border:.5pt solid var(--line);margin:4mm 0}.im{display:block;max-width:100%;max-height:80mm;margin:3mm 0;border:.5pt solid var(--line);break-inside:avoid}.cp{margin:5mm 0 1.5mm}h4{font-size:10.5pt;margin:3mm 0 1mm}.q{border-left:2pt solid var(--line);padding-left:3mm;color:var(--mut)}'+
   '.bar{position:sticky;top:0;display:flex;gap:8px;align-items:center;justify-content:center;padding:10px;background:#f2f2f2;border-bottom:1px solid var(--line);font:400 14px/1.4 '+ff.replace(/"/g,"'")+'}.bar button{font:inherit;padding:8px 16px;border-radius:999px;border:1px solid var(--ink);background:var(--ink);color:#fff;cursor:pointer}@media print{.bar{display:none}.pg{padding:0;max-width:none}}</style></head><body><div class="bar"><span>'+T('ในหน้าพิมพ์ เลือกปลายทางเป็น “บันทึกเป็น PDF”','In the print dialog, choose “Save as PDF”')+'</span><button onclick="print()">'+T('บันทึกเป็น PDF','Save as PDF')+'</button></div><div class="pg">'+body+'</div></body></html>'}
function pdfOpen(kind){if(D.sample){toast('นี่ยังเป็นพอร์ตตัวอย่าง เริ่มทำของคุณก่อนแล้วค่อยบันทึก PDF');return}
  var old=$('edPdfF');old&&old.remove();var f=document.createElement('iframe');f.id='edPdfF';f.setAttribute('aria-hidden','true');f.tabIndex=-1;f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  f.onload=function(){setTimeout(function(){try{f.contentWindow.focus();f.contentWindow.print()}catch(x){toast('เบราว์เซอร์นี้เปิดหน้าบันทึก PDF ไม่ได้ ลองใช้ Chrome หรือ Safari')}},350)};
  f.srcdoc=pdfDoc(kind||'book');document.body.appendChild(f);toast('หน้าบันทึกกำลังเปิด เลือกปลายทางเป็น “บันทึกเป็น PDF” แล้วกดบันทึก')}
document.addEventListener('change',function(e){var t=e.target;if(!(t.hasAttribute&&t.hasAttribute('data-edufirst')))return;D.order.eduFirst=t.checked;persist();render();reloadPrev()});
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-pdf]');if(b)pdfOpen(b.dataset.pdf)});
/* ---------- Resume: อัปโหลดไฟล์ PDF ตรงๆ (เก็บในเครื่องเหมือนรูป) หรือวางลิงก์ ---------- */
var RSMAX=3*1024*1024;
function resumeUI(){var P=D.profile,f=P.resumeFile;
  return '<div class="fld rs" data-hl=".hero .cta"><span class="lb"><span>Resume</span><span class="opt">ไม่บังคับ</span>'+info('อัปโหลดไฟล์ PDF หรือวางลิงก์อย่างใดอย่างหนึ่ง\nถ้ามีทั้งสอง เว็บจะใช้ไฟล์ที่อัปโหลด\nไม่ใส่ เว็บจะไม่มีปุ่ม Resume')+'</span>'+
   (f?'<div class="rs-f"><span class="ms" aria-hidden="true">picture_as_pdf</span><span class="rs-n"><b>'+esc(f.name||'resume.pdf')+'</b><small>'+(f.size?Math.max(1,Math.round(f.size/1024))+' KB · ':'')+'ปุ่ม Resume บนเว็บจะดาวน์โหลดไฟล์นี้</small></span><button type="button" class="btn ghost icon sm" data-rsdel aria-label="เอาไฟล์ Resume ออก"><span class="ms" aria-hidden="true">delete</span></button></div>'
     :'<div class="rs-a"><button type="button" class="btn outlined sm" data-rsup><span class="ms" aria-hidden="true">upload_file</span>อัปโหลดไฟล์ PDF</button></div>')+
   '</div>'+(f?'':fld('หรือวางลิงก์ไฟล์ Resume','profile.resume',{type:'url',opt:1,ph:'เช่น drive.google.com/…',hl:'.hero .cta',tip:'ลิงก์ไฟล์ PDF เช่น จาก Google Drive\nตั้งให้ทุกคนที่มีลิงก์เปิดดูได้'}))}
document.addEventListener('click',function(e){var t=e.target;if(t.closest&&t.closest('[data-rsup]')){$('edResume').click();return}if(t.closest&&t.closest('[data-rsdel]')){snap('เอาไฟล์ Resume ออก');var old=D.profile.resumeFile;delete D.profile.resumeFile;persist();render();toast('เอาไฟล์ Resume ออกแล้ว',{label:'เลิกทำ',fn:function(){D.profile.resumeFile=old;persist();render()}})}});
function pubDone(again){var u=siteUrl(),m=modal('<h2 class="dg-t" id="dgT">'+(again?'แชร์พอร์ตของคุณ':'เผยแพร่แล้ว')+'</h2><p class="dg-d">'+(again?'หน้าเว็บเป็นฉบับล่าสุดแล้ว ส่งลิงก์นี้ให้คนที่อยากให้ดูได้เลย':'ส่งลิงก์นี้ให้คนที่อยากให้ดูได้เลย แก้พอร์ตเมื่อไรก็กดเผยแพร่อีกครั้ง ลิงก์เดิมไม่เปลี่ยน')+'</p><button type="button" class="pub-u" data-cp aria-label="คัดลอกลิงก์ '+esc(u)+'"><span id="pubU">'+esc(u)+'</span><span class="pub-c"><span class="ms" aria-hidden="true">content_copy</span><span data-cpt>คัดลอก</span></span></button><div class="pub-a">'+(navigator.share?'<button type="button" class="btn filled" data-sh><span class="ms" aria-hidden="true">ios_share</span>แชร์ลิงก์</button>':'<a class="btn filled" target="_blank" rel="noopener" href="https://line.me/R/share?text='+encodeURIComponent(siteHref())+'"><span class="ms" aria-hidden="true">chat</span>แชร์ทาง LINE</a>')+'<button type="button" class="btn outlined" data-vw><span class="ms" aria-hidden="true">arrow_outward</span>เปิดดูหน้าเว็บ</button></div><div class="pub-q">'+qrSvg(siteHref(),112)+'<div class="t"><b>QR ของพอร์ต</b>สแกนแล้วเปิดพอร์ตนี้ทันที ใส่ในโพสต์ นามบัตร หรือใบสมัครได้<div class="a"><button type="button" class="btn outlined sm" data-qrsave><span class="ms" aria-hidden="true">download</span>บันทึก QR</button></div></div></div><p class="pub-n">สมัครหลายที่ สร้างลิงก์แยกให้แต่ละบริษัทแล้วดูว่าใครเปิดแล้วได้ <button type="button" class="btn text sm btn-inline" data-lk>สร้างลิงก์แยก</button></p><div class="dg-a"><button type="button" class="btn cancel" data-x>ปิด</button></div>','md');
  var q=function(x){return m.box.querySelector(x)};q('[data-x]').onclick=m.close;q('[data-qrsave]').onclick=function(){qrSave(siteHref(),'qr-'+u.split('/').pop())};q('[data-vw]').onclick=function(){window.open(siteHref(),'_blank','noopener')};q('[data-lk]').onclick=function(){m.close();openAcct('stats')};
  q('[data-cp]').onclick=function(){var b=this,t=siteHref(),ok=function(){b.querySelector('[data-cpt]').textContent='คัดลอกแล้ว';b.querySelector('.ms').textContent='check';b.classList.add('ok');say('คัดลอกลิงก์แล้ว');setTimeout(function(){if(!b.isConnected)return;b.querySelector('[data-cpt]').textContent='คัดลอก';b.querySelector('.ms').textContent='content_copy';b.classList.remove('ok')},2400)};if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(ok,function(){toast('คัดลอกไม่ได้ ลองเลือกข้อความเอง')});else toast('คัดลอกไม่ได้ ลองเลือกข้อความเอง')};var sh=q('[data-sh]');if(sh)sh.onclick=function(){navigator.share({title:(D.profile.name||'Portfolio'),url:siteHref()}).catch(function(){})};q('[data-cp]').focus()}
function pubCheck(){var st=steps(),a=acctData(),free=!a||a.plan==='free',nw=(D.works||[]).filter(wFull).length,nwe=(D.works||[]).length-(D.works||[]).filter(wFull).length,rows=[];
  rows.push(D.sample?{c:'no',t:'ยังเป็นพอร์ตตัวอย่าง',s:'ข้อความของคนอื่นขึ้นเว็บในชื่อคุณไม่ได้',go:'onb',gl:'เริ่มทำของฉัน'}:{c:'',t:'เป็นข้อมูลของคุณแล้ว'});
  var hasN=!!String(D.profile.name||'').trim();rows.push(st[0].ok?{c:'',t:'มีชื่อและตำแหน่ง',s:(D.profile.name||'')}:hasN?{c:'no',t:'ยังไม่มีตำแหน่ง',s:'ใส่ตำแหน่ง หรือประโยคแนะนำตัวอย่างใดอย่างหนึ่ง คนเปิดเว็บจะได้รู้ว่าคุณทำอะไร',go:'profile',gl:'ไปใส่'}:{c:'no',t:'ยังไม่มีชื่อ',s:'คนเปิดเว็บจะไม่รู้ว่าเป็นพอร์ตของใคร',go:'profile',gl:'ไปใส่'});
  rows.push(st[2].has?{c:'',t:'มีช่องทางติดต่อ'}:{c:'wr',t:'ยังไม่มีช่องทางติดต่อ',s:'เผยแพร่ได้ แต่คนดูจะติดต่อคุณจากหน้าเว็บไม่ได้',go:'contact',gl:'ไปใส่'});
  if(nwe)rows.push({c:'no',t:'มีผลงานว่าง '+nwe+' ชิ้น',s:'ยังไม่มีชื่อหรือรูป จะขึ้นเว็บเป็นการ์ดว่าง ใส่ชื่อหรือลบออกก่อน',go:'works',gl:'ไปดู'});
  rows.push(nw?{c:'',t:'มีผลงาน '+nw+' ชิ้น'}:{c:'wr',t:'ยังไม่มีผลงาน',s:'เผยแพร่ได้ แต่หน้าเว็บจะไม่มีส่วนผลงาน',go:'works',gl:'ไปเพิ่ม'});
  if(free&&nw>3)rows.push({c:'wr',t:'แพ็ก Free โชว์ได้ 3 ชิ้น',s:'ตอนนี้มี '+nw+' ชิ้น เว็บจะโชว์ 3 ชิ้นแรก',go:'plan',gl:'ดูแพ็กเกจ'});
  var bad=rows.some(function(r){return r.c==='no'});
  var m=modal('<h2 class="dg-t" id="dgT">ตรวจก่อนเผยแพร่</h2><p class="dg-d">'+(bad?'แก้ข้อที่ขึ้นสีแดงก่อน แล้วค่อยเผยแพร่':'พร้อมแล้ว กดเผยแพร่ได้เลย')+'</p>'+(bad?'':'<div class="fld pub-s" id="pubSF"><span class="lb"><span>ที่อยู่เว็บของคุณ</span></span><p class="hint"><b>'+esc(siteUrl())+'</b></p></div>')+'<ul class="ck">'+rows.map(function(r){return '<li class="'+r.c+'"><span class="ms" aria-hidden="true">'+(r.c==='no'?'cancel':r.c==='wr'?'error':'check_circle')+'</span><span class="t">'+esc(r.t)+(r.s?'<small>'+esc(r.s)+'</small>':'')+'</span>'+(r.go?'<button type="button" class="btn '+(r.c==='no'?'outlined':'text')+' sm" data-ckgo="'+r.go+'">'+r.gl+'</button>':'')+'</li>'}).join('')+'</ul><div class="dg-a"><button type="button" class="btn cancel" data-x>ยกเลิก</button><button type="button" class="btn filled" data-ok'+(bad?' disabled':'')+'>เผยแพร่</button></div>','md');
  m.box.querySelector('[data-x]').onclick=m.close;var si=m.box.querySelector('#pubS'),sc=function(){if(!si)return;var v=slugOf(si.value.replace(/\s+/g,'-'));if(si.value!==v&&!/-$/.test(si.value))si.value=v;m.box.querySelector('#pubSC').textContent=si.value.length+'/30';si.closest('.inw').classList.toggle('has',!!si.value);var e=m.box.querySelector('#pubSF');e.classList.remove('err');m.box.querySelector('#pubSH').textContent='ใช้ตัวอังกฤษพิมพ์เล็ก ตัวเลข และขีดกลาง 3–30 ตัว เปลี่ยนทีหลังได้ในตั้งค่า'};if(si){si.addEventListener('input',sc);sc()}
  m.box.querySelector('[data-ok]').onclick=function(){if(si){var v=slugOf(si.value);if(v.length<3){m.box.querySelector('#pubSF').classList.add('err');m.box.querySelector('#pubSH').textContent=v?'สั้นไป ใส่อย่างน้อย 3 ตัว':'ใส่ที่อยู่เว็บก่อน เช่น ชื่อของคุณเป็นตัวอังกฤษ';si.focus();return}var a=acctData();if(a){a.slug=v;LS.set('pf-acct-demo',JSON.stringify(a))}}m.close();pubNow();pubDone()};
  [].forEach.call(m.box.querySelectorAll('[data-ckgo]'),function(b){b.onclick=function(){var g=b.dataset.ckgo;m.close();if(g==='onb')onboard();else if(g==='plan')openAcct('plan');else go(g,null)}});
  (m.box.querySelector('.ck .no [data-ckgo]')||si||m.box.querySelector('[data-ok]')).focus()}
/* ---------- วิธีใช้และคีย์ลัด ---------- */
function helpDlg(){var mac=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent),K=mac?'⌘':'Ctrl',k=function(){return [].map.call(arguments,function(x){return '<kbd>'+x+'</kbd>'}).join(' ')};
  var m=modal('<div class="hp"><h2 class="dg-t" id="dgT">วิธีใช้และคีย์ลัด</h2><p class="dg-d">ทำพอร์ตให้เสร็จได้ใน 4 ขั้น ที่เหลือเป็นส่วนเสริม ใส่เมื่อพร้อม</p>'+
   '<div class="hp-g"><div>'+
   '<h3>เริ่มจากตรงไหน</h3><ol><li>แท็บ <b>โปรไฟล์</b> ใส่ชื่อ ตำแหน่ง และประโยคแนะนำตัว</li><li>แท็บ <b>ผลงาน</b> เพิ่มงานที่ภูมิใจที่สุด 1 ชิ้นก่อน</li><li>แท็บ <b>ติดต่อ</b> ใส่อีเมลหรือเลือกช่องทางอย่าง LINE, LinkedIn</li><li>กด <b>เผยแพร่</b> มุมขวาบน ระบบตรวจให้ก่อนขึ้นเว็บ แล้วให้ลิงก์ไปส่งต่อ</li></ol>'+
   '<h3>แก้ได้สองทาง</h3><ol><li>พิมพ์ในฟอร์มด้านซ้าย</li><li>หรือกดที่ข้อความในตัวอย่างด้านขวา แล้วพิมพ์ตรงนั้น</li></ol>'+
   '<h3>ตัวหนังสือเล็กไป</h3><div class="onb-fs" style="margin:0;padding:0;border:0"><span class="lab" id="hpFsL">ขนาดตัวหนังสือ</span><div class="seg" role="radiogroup" aria-labelledby="hpFsL"><button type="button" role="radio" aria-checked="'+(LS.get('pf-fs')!=='lg')+'" data-onbfs="md">ปกติ</button><button type="button" role="radio" aria-checked="'+(LS.get('pf-fs')==='lg')+'" data-onbfs="lg">ใหญ่</button></div></div>'+
   '<div class="onb-fs" style="margin:var(--space-3) 0 0;padding:0;border:0"><span class="lab" id="hpUiL">ภาษาของหลังบ้าน</span><div class="seg" role="radiogroup" aria-labelledby="hpUiL"><button type="button" role="radio" aria-checked="'+(uiLang()==='en')+'" data-uil="en">English</button><button type="button" role="radio" aria-checked="'+(uiLang()==='th')+'" data-uil="th">ไทย</button></div></div>'+
   '<h3>ติดตรงไหน</h3><p class="dg-d" style="margin:0">เขียนมาที่ <a href="mailto:support@migma.site">support@migma.site</a> หรืออยากเริ่มใหม่ ไปที่ บัญชีและตั้งค่า › ตั้งค่า › ข้อมูลของคุณ</p></div><div>'+
   '<h3>คีย์ลัด</h3><dl><dt>บันทึกทุกจุดที่แก้</dt><dd>'+k(K,'S')+'</dd><dt>เลิกทำครั้งล่าสุด (ลบ ลาก ปักหมุด)</dt><dd>'+k(K,'Z')+'</dd><dt>ตัวหนา · ตัวเอียง · ขีดเส้นใต้ ในช่องย่อหน้า</dt><dd>'+k(K,'B')+' '+k(K,'I')+' '+k(K,'U')+'</dd><dt>ไฮไลต์ · ใส่ลิงก์ ในช่องย่อหน้า</dt><dd>'+k(K,'⇧','H')+' '+k(K,'K')+'</dd><dt>เพิ่มทักษะ แท็ก หรือข้อย่อย</dt><dd>'+k('Enter')+'</dd><dt>ปิดหน้าต่าง เมนู หรือออกจากหน้าบัญชี</dt><dd>'+k('Esc')+'</dd><dt>เลื่อนในเมนูและตัวเลือก</dt><dd>'+k('↑','↓')+'</dd><dt>เปิดหน้านี้</dt><dd>'+k('?')+'</dd></dl>'+'</div></div></div><div class="dg-a"><button type="button" class="btn outlined" data-tr><span class="ms" aria-hidden="true">tour</span>พาดูทีละส่วน</button><button type="button" class="btn filled" data-x>เข้าใจแล้ว</button></div>','md');
  m.box.querySelector('[data-x]').onclick=m.close;m.box.querySelector('[data-tr]').onclick=function(){m.close();tourStart()};m.box.addEventListener('click',function(e){var b=e.target.closest('[data-onbfs]');if(!b)return;LS.set('pf-fs',b.dataset.onbfs);fsApply();[].forEach.call(b.parentNode.children,function(x){x.setAttribute('aria-checked',x===b)})});m.box.querySelector('[data-x]').focus()}
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('#grpFeat'))setTimeout(function(){lastHl='#case';msg({type:'pf:hl',sel:'#case',go:1})},450)});document.addEventListener('change',function(e){if(e.target.closest&&e.target.closest('#grpFeat'))setTimeout(function(){lastHl='#case';msg({type:'pf:hl',sel:'#case',go:1})},450)});
$('edResume').onchange=function(){var f=this.files[0];this.value='';if(!f)return;if(f.type!=='application/pdf'&&!/\.pdf$/i.test(f.name)){toast('ไฟล์นี้ไม่ใช่ PDF บันทึก Resume เป็น PDF ก่อนแล้วลองอีกครั้ง');return}if(f.size>RSMAX){toast('ไฟล์ใหญ่ '+(f.size/1048576).toFixed(1)+' MB เกิน 3 MB ลองบีบไฟล์หรือวางลิงก์แทน');return}upTo(f,f.name,function(src){snap('อัปโหลด Resume');D.profile.resumeFile={name:f.name,size:f.size,src:src};persist();render();toast('อัปโหลด '+f.name+' แล้ว อย่าลืมกดบันทึก')})};
$('edBody').addEventListener('scroll',function(){var nx=this.querySelector(':scope>.nx');if(nx&&nx.querySelector('.nx-s'))nx.classList.toggle('mini',this.scrollTop>120)},{passive:true});
$('edNavHelp').onclick=helpDlg;
/* ---------- ทัวร์แนะนำ 8 จุด: เริ่มเองหลังตอบคำถามแรกเข้า · เปิดซ้ำได้จาก “วิธีใช้และคีย์ลัด” · ข้ามได้ทุกเมื่อ ---------- */
var TOUR=[{tab:'profile',t:'โปรไฟล์',d:'ส่วนบนสุดของหน้าแรก มีชื่อ ตำแหน่ง ประโยคแนะนำตัว และทักษะ เริ่มกรอกจากตรงนี้'},
 {tab:'works',t:'ผลงาน',d:'การ์ดผลงานและเรื่องเล่าของแต่ละงาน มี 1 ชิ้นก็เผยแพร่ได้แล้ว ที่เหลือค่อยเติม'},
 {tab:'process',t:'วิธีทำงาน',d:'ขั้นตอนที่คุณใช้ทำงาน ส่วนนี้ไม่บังคับ ไม่ใส่ก็ไม่ขึ้นบนเว็บ'},
 {tab:'exp',t:'ประวัติ',d:'ประสบการณ์ทำงานและการศึกษา พิมพ์ปีเป็น พ.ศ. ได้ ระบบแปลงให้'},
 {tab:'contact',t:'ติดต่อ',d:'อีเมล และช่องทางอย่าง LINE เบอร์โทร หรือ LinkedIn เลือกจากรายการแล้ววางลิงก์'},
 {tab:'look',t:'หน้าตา',d:'สีแบรนด์ ลำดับส่วนบนหน้าแรก และเว็บสองภาษา ส่วนข้อความท้ายเว็บอยู่ที่แท็บ “ท้ายเว็บ”'},
 {sel:'#edFrame',t:'ตัวอย่างหน้าเว็บ',d:'ที่เห็นคือหน้าเว็บของคุณตอนนี้ กดที่ข้อความในตัวอย่างแล้วพิมพ์แก้ตรงนั้นได้เลย',mob:'#edMPrev'},
 {sel:'#edPub',t:'เผยแพร่',d:'พร้อมเมื่อไรกดปุ่มนี้ ระบบตรวจให้ก่อนขึ้นเว็บ แล้วให้ลิงก์ไปส่งต่อ'}],TR=null;
/* ผังหน้าเว็บย่อ: 6 แถบเรียงตามหน้าแรกจริง (โปรไฟล์ · ผลงาน · วิธีทำงาน · ประวัติ · ติดต่อ · ท้ายเว็บ) · k = แถบที่เน้น */
function tourPic(st){var W=288,rows=[['profile',30],['works',34],['process',16],['exp',22],['contact',20],['footer',8]],y=10,h='<rect class="pg" x="48" y="4" width="192" height="'+(rows.reduce(function(a,r){return a+r[1]+4},0)+8)+'" rx="6"/>',k=st.tab==='look'?'':st.tab,H;
  rows.forEach(function(r){var on=r[0]===k,x=56,w=176;
    if(r[0]==='profile')h+='<rect class="'+(on?'on':'b')+'" x="'+x+'" y="'+y+'" width="'+w+'" height="'+r[1]+'" rx="4"/>'+(on?'':'')+'<circle class="'+(on?'on2':'l')+'" cx="'+(x+12)+'" cy="'+(y+10)+'" r="5"/><rect class="'+(on?'on2':'l')+'" x="'+(x+22)+'" y="'+(y+7)+'" width="60" height="5" rx="2.5"/><rect class="'+(on?'on2':'l')+'" x="'+(x+8)+'" y="'+(y+20)+'" width="110" height="4" rx="2"/>';
    else if(r[0]==='works'){for(var i=0;i<3;i++)h+='<rect class="'+(on?'on':'b')+'" x="'+(x+i*60)+'" y="'+y+'" width="56" height="'+r[1]+'" rx="4"/>'}
    else if(r[0]==='process'){h+='<rect class="'+(on?'on':'b')+'" x="'+x+'" y="'+y+'" width="'+w+'" height="'+r[1]+'" rx="4"/>';for(var j=0;j<4;j++)h+='<circle class="'+(on?'on2':'l')+'" cx="'+(x+16+j*46)+'" cy="'+(y+8)+'" r="3"/>'}
    else if(r[0]==='footer')h+='<rect class="b" x="'+x+'" y="'+y+'" width="'+w+'" height="'+r[1]+'" rx="2"/>';
    else h+='<rect class="'+(on?'on':'b')+'" x="'+x+'" y="'+y+'" width="'+w+'" height="'+r[1]+'" rx="4"/><rect class="'+(on?'on2':'l')+'" x="'+(x+8)+'" y="'+(y+6)+'" width="'+(r[0]==='exp'?90:70)+'" height="4" rx="2"/>'+(r[0]==='exp'?'<rect class="'+(on?'on2':'l')+'" x="'+(x+8)+'" y="'+(y+13)+'" width="120" height="3" rx="1.5"/>':'');
    y+=r[1]+4});H=y+8;
  if(st.tab==='look')h+='<g transform="translate(250 16)"><circle class="on2" cx="10" cy="8" r="7"/><circle class="l" cx="10" cy="28" r="7"/><circle class="l" cx="10" cy="48" r="7"/></g><text x="8" y="'+(H/2+4)+'">สี</text>';
  if(st.sel==='#edFrame')h+='<rect class="on" x="50" y="6" width="188" height="'+(H-8)+'" rx="5" fill-opacity=".35"/><rect class="cur" x="150" y="28" width="1.5" height="9"/>';
  if(st.sel==='#edPub')h+='<rect class="on" x="78" y="'+(H/2-13)+'" width="132" height="24" rx="12"/><text x="144" y="'+(H/2+3)+'" text-anchor="middle">ชื่อ.migma.site</text>';
  return '<svg class="tour-i" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="ผังหน้าเว็บ เน้นส่วน'+esc(st.t)+'">'+h+'</svg>'}
function tourList(){return TOUR.filter(function(st){return !st.tab||TABS_ON().some(function(t){return t[0]===st.tab})})}
function tourEnd(){if(!TR)return;var first=TR.first;TR.el.remove();if(TR.on)TR.on.classList.remove('tour-on');TR=null;LS.set('pf-tour','1');document.documentElement.classList.remove('touring');
  if(first==null&&(!document.activeElement||document.activeElement===document.body)){var hb=$('edNavHelp');hb&&hb.offsetWidth&&hb.focus({preventScroll:true})}
  if(first!=null){go('profile',null);setTimeout(function(){var n=document.querySelector('[data-k="'+LP('profile.name')+'"]');if(n&&!document.querySelector('.dlg'))n.focus({preventScroll:true})},200)}}
function tourGo(i){if(!TR)return;var L=TR.list;if(i<0)i=0;if(i>=L.length){var f0=TR.first;tourEnd();if(f0==null)toast('จบแล้ว เปิดดูอีกครั้งได้ที่ปุ่ม “วิธีใช้”');return}var st=L[i],last=i===L.length-1,f=TR.first;TR.i=i;if(TR.on)TR.on.classList.remove('tour-on');
  if(st.tab&&(view.tab!==st.tab||view.sub))go(st.tab,null,{tour:1});
  var tg=st.tab?$('tab-'+st.tab):document.querySelector(innerWidth<720&&st.mob?st.mob:st.sel);TR.on=tg;if(tg){tg.classList.add('tour-on');tg.scrollIntoView({block:'nearest',inline:'nearest'})}
  var end=last&&f!=null?(f==='resume'?'<button type="button" class="btn outlined sm" data-tour="n">กรอกเอง</button><button type="button" class="btn filled sm" data-tour="resume">เลือกไฟล์ Resume</button>':f==='files'?'<button type="button" class="btn outlined sm" data-tour="n">กรอกเอง</button><button type="button" class="btn filled sm" data-tour="files">เลือกไฟล์ผลงาน</button>':'<button type="button" class="btn filled sm" data-tour="n">เริ่มกรอกโปรไฟล์</button>'):'<button type="button" class="btn filled sm" data-tour="n">'+(last?'เสร็จ':'ถัดไป')+'</button>';
  TR.el.innerHTML=tourPic(st)+'<p class="tour-k">'+(f!=null&&!i?'ดูก่อนเริ่ม · ':'')+(i+1)+' จาก '+L.length+'</p><h3 id="tourT">'+esc(st.t)+'</h3><p class="d">'+esc(st.d)+(last&&f==='resume'?' ส่วนตอนนี้ ถ้ามี Resume ให้ AI อ่านแล้วกรอกให้ก่อนได้':last&&f==='files'?' ส่วนตอนนี้ ถ้ามีไฟล์ผลงาน ให้ AI อ่านแล้วสร้างการ์ดให้ก่อนได้':'')+'</p><div class="tour-a">'+(last&&f!=null?'':'<button type="button" class="btn ghost sm" data-tour="x">ข้าม</button>')+'<span class="sp"></span>'+(i&&!(last&&f!=null&&f!=='none')?'<button type="button" class="btn outlined sm" data-tour="p">ก่อนหน้า</button>':'')+end+'</div>';
  tourPlace();(TR.el.querySelector('.btn.filled')||TR.el.querySelector('[data-tour=n]')).focus({preventScroll:true})}
function tourPlace(){if(!TR||!TR.on)return;var r=TR.on.getBoundingClientRect(),el=TR.el,w=el.offsetWidth,h=el.offsetHeight,side=r.height<120&&r.right+12+w<=innerWidth&&r.width<innerWidth/2,l,t;
  if(side){l=r.right+12;t=r.top+r.height/2-40}else if(r.height>innerHeight/2){l=r.left+(r.width-w)/2;t=r.top+24}else{l=r.right-w;t=r.bottom+12}
  el.style.left=Math.max(8,Math.min(l,innerWidth-w-8))+'px';el.style.top=Math.max(8,Math.min(t,innerHeight-h-8))+'px'}
function tourStart(first){if(GATE)return;closeAcct();closeMenu(false);closeAip(false);closeCr();if(TR){TR.first=null;tourEnd()}$('edToast').classList.remove('on');var el=document.createElement('div');el.className='tour';el.setAttribute('role','dialog');el.setAttribute('aria-labelledby','tourT');document.body.appendChild(el);TR={el:el,i:0,on:null,list:tourList(),first:typeof first==='string'?first:null};if(TR.first!=null)document.documentElement.classList.add('touring');tourGo(0)}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-tour]');if(!b||!TR)return;var k=b.dataset.tour;if(k==='x')tourEnd();else if(k==='resume'||k==='files'){tourEnd();docMode=k==='resume'?'all':'works';openDoc()}else tourGo(TR.i+(k==='n'?1:-1))});
document.addEventListener('keydown',function(e){if(!TR||document.querySelector('.dlg'))return;if(e.key==='Escape'){e.stopPropagation();tourEnd();return}var t=e.target;if(t.matches&&t.matches('input,textarea,[contenteditable="true"]'))return;if(e.key==='ArrowRight'){e.preventDefault();tourGo(TR.i+1)}else if(e.key==='ArrowLeft'){e.preventDefault();tourGo(TR.i-1)}},true);
addEventListener('resize',tourPlace);
document.addEventListener('keydown',function(e){if(e.key!=='?'||e.metaKey||e.ctrlKey||e.altKey)return;var t=e.target;if(t.matches&&t.matches('input,textarea,select,[contenteditable="true"]'))return;if(document.querySelector('.dlg'))return;e.preventDefault();helpDlg()});
/* ตัวหนังสือใหญ่ (ตั้งที่ บัญชี › ตั้งค่า) */
function fsApply(){document.documentElement.classList.toggle('fs-lg',LS.get('pf-fs')==='lg')}fsApply();
/* ภาษาของหลังบ้าน: ปุ่ม data-uil สลับแล้วโหลดหน้าใหม่ (ข้อความแปลตอนแสดงผลโดย js/ui-i18n.js) */
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-uil]');if(!b||b.dataset.uil===uiLang())return;setUiLang(b.dataset.uil)});
acctCoin();crUI();
$('edSaveAll').onclick=function(){saveAll()};
$('edPub').onclick=function(){if(this.dataset.share==='1'&&!D.sample){pubDone(true);return}if(!D.sample&&allUnits().some(dirty)&&!saveAll(true))return;if(!D.sample&&errs().length){saveAll(true);return}var st=steps(),first=!getS('pf-published')||D.sample||!st[0].ok||!st[2].ok;if(first){pubCheck();return}pubNow();toast('เผยแพร่แล้ว ลิงก์เดิมใช้ได้เลย',{label:'ดูลิงก์',fn:pubDone})};
$('edDiscard').onclick=function(){if(!allUnits().some(dirty))return;snap('ทิ้งการแก้ที่ยังไม่บันทึก');D=clone(S);side=null;persist();go(view.tab,null);toast('คืนเป็นฉบับที่บันทึกล่าสุดแล้ว',{label:'เลิกทำ',fn:undo})};

/* ---------- ตัวอย่าง ---------- */
var IF=$('edIf'),curPage='landing-preview.html?edit=1',lastHl=null;
var SEC={profile:'profile',works:'works',process:'process',exp:'experience',contact:'contact',footer:'footer',look:null};
var pinPage=null;   /* หน้าที่ผู้ใช้กดไปเองในตัวอย่าง (เช่น ผลงานทั้งหมด) ค้างไว้จนกว่าจะเปลี่ยนแท็บ */
/* ให้ตัวอย่างชี้ส่วน/รายการที่กำลังแก้ในฟอร์ม · jump = เลื่อนไปหา (ใช้ตอนผู้ใช้เปลี่ยนแท็บหรือเปิดรายการเอง ไม่ใช้ตอนตัวอย่างโหลดซ้ำ) */
function syncPrev(jump){var sec=SEC[view.tab],s=view.sub;msg({type:'pf:cur',section:sec});if(!jump||!sec)return;
  if(s&&(s.kind==='process'||s.kind==='experience'||s.kind==='education')){msg({type:'pf:open',section:sec,item:s.id});return}
  if(!s)msg({type:'pf:focus',section:sec})}
function msg(m){try{IF.contentWindow.postMessage(m,'*')}catch(e){}}
/* ไฟล์เดี่ยว: หน้าเว็บทุกหน้าฝังมาใน window.PF_PAGES (สร้างตอน bundle) → ตัวอย่างใช้ srcdoc · ไม่ต้องมีไฟล์อื่นข้างๆ */
function pageHtml(){return null}   /* ต้นแบบไฟล์เดี่ยวฝังหน้าเว็บเป็น srcdoc · Next ใช้ route จริง + pfPreviewHandoff */
/* still = โหลดซ้ำหน้าเดิมหลังแก้ข้อมูล: ไม่เล่นแอนิเมชันเข้าหน้า (หัวเรื่องเลื่อนขึ้น · ส่วนต่างๆ จางเข้า) ซ้ำ ไม่งั้นตัวอย่างจะวูบทุกครั้งที่บันทึกหรือพิมพ์ในฟอร์ม */
function loadInto(f,u,still){f.src=pageToRoute(u)+(still?(u.indexOf('?')>=0?'&':'?')+'still=1':'')}
/* เปลี่ยนหน้าตัวอย่าง (หน้าแรก ↔ Case study): โหลดหน้าใหม่ในกรอบสำรองที่ซ่อนอยู่ก่อน พร้อมแล้วค่อยสลับ จึงไม่มีจังหวะจอว่างวาบ (เห็นชัดในโหมดมืด) */
function flipPrev(){var o=IF;IF=BK;BK=o;IF.classList.remove('bk');BK.classList.add('bk');IF.removeAttribute('aria-hidden');IF.removeAttribute('tabindex');IF.title='ตัวอย่างหน้าเว็บ';BK.setAttribute('aria-hidden','true');BK.tabIndex=-1;BK.title='ตัวอย่างหน้าเว็บ (กำลังโหลด)'}
function frameTo(u){clearTimeout(rT);/* ตัวอย่างรับร่างล่าสุดจากหน่วยความจำ (PF_DATA) จึงไม่ต้องเขียนลงเครื่องก่อน */BK.onload=function(){BK.onload=null;requestAnimationFrame(function(){flipPrev();syncPrev(true);if(lastHl)msg({type:'pf:hl',sel:lastHl})})};loadInto(BK,u)}
/* ตัวอย่างไม่กระพริบ: โหลดฉบับใหม่ในกรอบสำรองที่ซ่อนอยู่ เลื่อนให้ตรงตำแหน่งเดิม แล้วสลับ */
var BK=$('edIf2'),rT=0;
function swapPrev(){var y=0;try{y=IF.contentWindow.scrollY}catch(e){}BK.onload=function(){BK.onload=null;var keep=function(w){try{w.scrollTo({top:y,left:0,behavior:'instant'})}catch(e){}};keep(BK.contentWindow);try{BK.contentWindow.postMessage({type:'pf:cur',section:SEC[view.tab]},'*');if(lastHl)BK.contentWindow.postMessage({type:'pf:hl',sel:lastHl,quiet:1},'*')}catch(e){}requestAnimationFrame(function(){keep(BK.contentWindow);flipPrev();msg({type:'pf:cur',section:SEC[view.tab]});if(lastHl)msg({type:'pf:hl',sel:lastHl,quiet:1})})};loadInto(BK,curPage,1)}
function formTo(path){var par=path.replace(/\.\d+$/,''),val=get(D,path),el=document.querySelector('[data-k="'+path+'"]');
  if(!el&&typeof val==='string'){var cs=document.querySelectorAll('[data-chips="'+par+'"]');if(cs.length){var box=cs[0].closest('.skg,.fld');el=[].filter.call(box.querySelectorAll('.ic'),function(x){return (x.dataset.v||x.textContent.trim())===val})[0]||cs[0]}}
  el=el||document.querySelector('[data-list="'+par+'"],[data-lnadd="'+par+'"],[data-chips="'+par+'"]');if(!el)return;
  var tg=el.classList.contains('ic')?el:(el.closest('.fld')||el);document.querySelectorAll('.fl-on').forEach(function(x){x.classList.remove('fl-on')});
  tg.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});tg.classList.add('fl-on');setTimeout(function(){tg.classList.remove('fl-on')},1600)}
function setField(path,v){var f=document.querySelector('[data-k="'+path+'"]');if(!f||f===document.activeElement)return;f.value=v;var iw=f.closest('.inw');iw&&iw.classList.toggle('has',v!=='');var c=f.closest('.fld')&&f.closest('.fld').querySelector('[data-cnt]');if(c){var mx=+c.dataset.cnt;c.textContent=v.length+' / '+mx;c.classList.toggle('over',v.length>mx)}if(f.dataset.val||f.dataset.max)markErr(f,false)}
var pfOpenSite=function(u,w,ex){if(!w){window.open(pageToRoute(u)+(ex?(u.indexOf('?')>=0?'&':'?')+'example=1':''),'_blank','noopener');return}var h=pageHtml(u,1);w=w||window.open('','_blank');if(w&&ex)try{w.name='pfex'}catch(q){}if(!w){toast('เบราว์เซอร์ไม่ให้เปิดหน้าต่างใหม่ ดูในช่องตัวอย่างข้างๆ แทนได้');return}w.document.open();w.document.write(h||'');w.document.close()};
function prevPage(p){if(p!==curPage){curPage=p;frameTo(p)}}
function reloadPrev(){clearTimeout(rT);rT=setTimeout(swapPrev,60)}
document.querySelector('.ed-view').addEventListener('click',function(e){if(D.site&&D.site.i18n)LS.set('pf-lang',LG);});
frameTo(curPage);
/* หน้าตัวอย่างใน iframe ขอข้อมูลจากตรงนี้ตอนเปิด (ร่างล่าสุดในหน่วยความจำ + ภาษาที่กำลังกรอก) */
window.pfPreviewHandoff=function(){return {data:D,lang:D.site&&D.site.i18n?LG:D.site&&D.site.only==='en'?'en':'th',theme:document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light'}};
addEventListener('message',function(e){var m=e.data||{};
  if(e.source&&BK&&BK.contentWindow===e.source)return;
  if(m.type==='pf:nav'&&m.href){var nu=/[?&]edit=1/.test(m.href)?m.href:m.href.replace(/(#.*)?$/,function(hs){return (m.href.indexOf('?')>=0?'&':'?')+'edit=1'+(hs||'')}),qs=new URLSearchParams((nu.split('?')[1]||'').split('#')[0]),pk=qs.get('p'),wk=qs.get('w'),tt=qs.get('t');
   /* กดการ์ดผลงาน / ลิงก์ case ในตัวอย่าง = เปิดฟอร์มของงานนั้นด้วย ตัวอย่างกับฟอร์มอยู่ที่เดียวกันเสมอ */
   if(/^case\.html/.test(nu)){var W=(D.works||[]).filter(function(x){return x.id===wk})[0]||(pk&&(D.works||[]).filter(function(x){return (x.caseIds||[]).indexOf(pk)>=0})[0])||(tt&&(D.works||[]).filter(function(x){return x.title===tt})[0]);
    if(W){pinPage=null;go('works',{kind:'works',id:W.id},{fromPrev:1});var ks=(W.caseIds||[]).filter(function(k){return D.cases[k]});if(pk&&ks.indexOf(pk)>0)openSide(pk);return}}
   pinPage=/^work\.html/.test(nu)?nu:null;if(pinPage&&(view.tab!=='works'||view.sub||side)){go('works',null,{fromPrev:1});return}
   if(/^landing-preview\.html/.test(nu)&&(view.sub||side)){go(view.tab,null,{fromPrev:1})}
   curPage=nu;frameTo(nu);return}
  if(m.type==='pf:ready'){syncPrev(true);if(lastHl)msg({type:'pf:hl',sel:lastHl})}
  if(m.type==='pf:select'){var t={profile:'profile',works:'works','case':'works',process:'process',experience:'exp',contact:'contact',footer:'footer'}[m.section],sub=null;
   if(m.item){var kd=m.section==='process'?'process':idx(D.experience,m.item)>=0?'experience':idx(D.education,m.item)>=0?'education':null;if(kd&&idx(D[kd],m.item)>=0)sub={kind:kd,id:m.item}}
   if(t&&!side&&!(m.path&&/^cases\./.test(m.path))){if(sub||view.tab!==t||(view.sub&&!m.path))go(t,sub,{fromPrev:1})}
   var grp=m.section==='case'?$('grpFeat'):m.section==='footer'?$('grpFooter'):m.path?document.querySelector('[data-k="'+m.path+'"]'):null;if(grp)grp.scrollIntoView({block:m.path?'center':'start'})}
  /* แก้ข้อความตรงตัวอย่าง: ลงร่างทันที ช่องในฟอร์มเปลี่ยนตาม · ไม่โหลดตัวอย่างใหม่ระหว่างพิมพ์ (ข้อ 2) */
  if(m.type==='pf:newcat'&&m.value){addCat(String(m.value));return}
  /* กดข้อความในตัวอย่าง: ฟอร์มไปที่ช่องเดียวกัน · อยู่หน้านั้นอยู่แล้ว = แค่เลื่อนไปหา ไม่วาดใหม่ · ไม่แย่งโฟกัสจากตัวอย่าง */
  if(m.type==='pf:goto'&&m.path){var gp=m.path.split('.'),GK=gp[0]==='contact'&&gp[1]==='links'?'contact.links':gp[0],GN=+(GK==='contact.links'?gp[2]:gp[1]),gt={profile:'profile',works:'works',process:'process',experience:'exp',education:'exp',contact:'contact','contact.links':'contact',site:'footer'}[GK],gs=null;
   /* ข้อความในหน้า Case study: เปิดแผงของตอนนั้นข้างฟอร์มผลงาน แล้วเลื่อนไปช่องเดียวกัน · ไม่เปลี่ยนหน้าตัวอย่างและไม่แย่งโฟกัส (กำลังพิมพ์อยู่ในตัวอย่าง) */
   if(GK==='cases'){var ck=gp[1];if(!D.cases[ck])return;var cw=view.sub&&view.sub.kind==='works'&&D.works[idx(D.works,view.sub.id)];if(!cw||(cw.caseIds||[]).indexOf(ck)<0)cw=(D.works||[]).filter(function(x){return (x.caseIds||[]).indexOf(ck)>=0})[0];if(!cw)return;
    var mv=!(view.tab==='works'&&view.sub&&view.sub.id===cw.id),op=!side||side.k!==ck;if(mv){view={tab:'works',sub:{kind:'works',id:cw.id}};tabs()}if(mv||op){side={k:ck,from:cw.id,keepPage:1};render();if(mv)slideIn('fwd');if(op)$('sdBody').scrollTop=0}
    clearTimeout(formTo.t);formTo.t=setTimeout(function(){formTo(m.path)},mv?340:op?80:0);return}
   if(!gt)return;if(side&&GK!=='works')return;if(/^(process|experience|education)$/.test(GK)&&!isNaN(GN)){var gi0=(get(D,GK)||[])[GN];if(gi0)gs={kind:GK,id:gi0.id}}
   if(GK==='works')gs=view.tab==='works'?view.sub:null;if(GK==='profile'&&gp[1]==='fullName')gt='footer';
   var moved=view.tab!==gt||J(view.sub)!==J(gs);if(moved)go(gt,gs,{fromPrev:1});clearTimeout(formTo.t);formTo.t=setTimeout(function(){formTo(m.path)},moved?340:0);/* เปลี่ยนหน้าฟอร์ม = รอให้เลื่อนเข้าจบก่อน แล้วค่อยเลื่อนไปหาช่อง */return}
  /* ลากสลับลำดับในตัวอย่าง: มีผลทันทีทั้งร่างและฉบับบันทึก เหมือนลากเรียงในฟอร์ม */
  if(m.type==='pf:order'&&m.path==='process'&&Array.isArray(m.ids)){var oi=m.ids,was=(D.process||[]).map(function(x){return x.id}).join('|');snap('สลับลำดับขั้นตอน');bothArr('process',function(a){a.sort(function(x,y){var i=oi.indexOf(x.id),j=oi.indexOf(y.id);return (i<0?999:i)-(j<0?999:j)})});
   if((D.process||[]).map(function(x){return x.id}).join('|')===was){UNDO.pop();return}persistS();persist();render();toast('สลับลำดับขั้นตอนแล้ว',{label:'เลิกทำ',fn:undo});return}
  /* กด “+ เพิ่ม” ในตัวอย่าง: ต่อท้ายรายการนั้น (ทักษะซ้ำกลุ่มอื่น = บอกแล้วไม่เพิ่ม) */
  if(m.type==='pf:add'&&m.path&&m.value){var av=String(m.value).trim(),ap=m.path;if(!av)return;
   if(/^profile\.skillSets\./.test(ap)){var og=skGroupOf(av);if(og){toast('มี “'+av+'” อยู่ในกลุ่ม '+(og.name||'อื่น')+' แล้ว');return}if(!get(D,ap)){addSkills([av]);persist();render();say('เพิ่ม '+av+' แล้ว');return}remember(av)}
   /* เพิ่มบล็อก/บทจากตัวอย่างหน้า Case study */
   if(m.kind){var ka=get(D,ap);if(!Array.isArray(ka))return;if(m.kind!=='chap'&&ka.length>=MAXBLK){toast('บทนี้ครบ '+MAXBLK+' บล็อกแล้ว เพิ่มเป็นบทใหม่ได้');return}snap('เพิ่มจากตัวอย่าง');if(m.kind==='chap')ka.push(ALT()?{t:av,t_en:av,b:[{type:'p',text:''}]}:{t:av,b:[{type:'p',text:''}]});else{var nb0=newBlk(m.kind);nb0.text=av;if(ALT())nb0.text_en=av;ka.push(nb0)}persist();render();say('เพิ่มแล้ว');return}
   var aa=get(D,ap);if(!Array.isArray(aa)){if(get(D,ap.split('.').slice(0,-1).join('.'))==null)return;aa=[];set(D,ap,aa)}if(aa.indexOf(av)>=0){toast('มี “'+av+'” อยู่แล้ว');return}snap('เพิ่มรายการ');aa.push(av);persist(true);render();say('เพิ่ม '+av+' แล้ว');return}
  if(m.type==='pf:edit'&&m.path){var pv=m.path.split('.'),pr=pv.slice(0,-1).join('.'),ok=get(D,pr)!=null||(m.raw&&/\.(from|to)$/.test(pr)&&get(D,pv.slice(0,-2).join('.'))!=null);if(!ok)return;
   /* raw = ค่าจากตัวเลือกเด้งในตัวอย่าง (ตัวเลข · จริง/เท็จ · ว่าง) เก็บตามชนิดจริง */
   if(m.raw){set(D,m.path,m.value);if(/\.now$/.test(m.path)&&m.value)set(D,pr+'.to',null)}else{set(D,LP(m.path),String(m.value==null?'':m.value));setField(m.path,String(m.value||''))}persist(true)}
  if(m.type==='pf:editend'){var rm0=false;/* ลบข้อความในชิปหรือข้อย่อยจนว่าง = เอารายการนั้นออก */
   if(m.path&&/(\.(skills|points|outputs|highlights|activities|tags|tools|scope)|skillSets\.\d+\.items|\.b\.\d+\.items)\.\d+$/.test(m.path)){var es=m.path.split('.'),ea=get(D,es.slice(0,-1).join('.')),ei=+es[es.length-1];if(!ALT()&&Array.isArray(ea)&&typeof ea[ei]==='string'&&!ea[ei].trim()){snap('ลบรายการ');ea.splice(ei,1);var ee0=enArr(es.slice(0,-1).join('.'));ee0&&ee0.splice(ei,1);rm0=true;persist(true);toast('เอารายการที่ว่างออกแล้ว',{label:'เลิกทำ',fn:undo})}}
   /* พิมพ์แก้ในตัวอย่าง: หน้าตัวอย่างแสดงค่าใหม่อยู่แล้ว ไม่ต้องโหลดซ้ำ (โหลดเฉพาะตอนค่ากระทบหลายจุด: ลบรายการ · ชื่อที่แสดง · ชื่อบท/ตอนที่อยู่ในสารบัญ · สถานะรับงาน) */
   var needRe=rm0||(ALT()&&m.path&&LP(m.path)!==m.path&&!String(get(D,LP(m.path))||'').trim())||/^profile\.(name|fullName|status)$|\.chapters\.\d+\.t$|^cases\.[^.]+\.title$/.test(m.path||'');if(rm0||needRe||(m.path&&(document.querySelector('[data-k="'+m.path+'"]')||/skill|points|outputs|scope|items|highlights|activities|tags|tools/.test(m.path))))render();else status();if(needRe)reloadPrev()}});
document.querySelectorAll('#edDev button').forEach(function(b){b.onclick=function(){document.querySelectorAll('#edDev button').forEach(function(x){x.setAttribute('aria-checked',x===b)});$('edFrame').setAttribute('data-dev',b.dataset.d)}});
$('edMPrev').onclick=function(){$('edPrev').classList.add('open');$('edPClose').focus()};
$('edPClose').onclick=function(){$('edPrev').classList.remove('open');$('edMPrev').focus()};
document.addEventListener('focusin',function(e){var w=e.target.closest&&e.target.closest('[data-hl]');if(w){lastHl=w.dataset.hl;msg({type:'pf:hl',sel:lastHl})}});

/* ---------- toast · ประกาศ ---------- */
/* เลิกทำ: ลบ/เอาออก/แทนที่ ทุกอย่างกด ⌘Z / Ctrl+Z ได้ (ในช่องพิมพ์ใช้เลิกทำของช่องนั้นตามปกติ) */
var UNDO=[];function snap(label){UNDO.push({d:clone(D),s:clone(S),side:side&&side.k,label:label});if(UNDO.length>30)UNDO.shift()}
function undo(){var u=UNDO.pop();if(!u){toast('ไม่มีอะไรให้เลิกทำแล้ว');return}D=u.d;S=u.s;persistS();persist();render();toast('เลิกทำ: '+u.label)}
document.addEventListener('keydown',function(e){if((e.metaKey||e.ctrlKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'){var t=e.target;if(t.matches&&t.matches('input:not([type=checkbox]),textarea'))return;if(document.querySelector('.dlg'))return;e.preventDefault();undo()}});
var tT=0;function toast(t,act){var el=$('edToast');el.innerHTML='<span>'+esc(t)+'</span>'+(act?'<button type="button" class="act">'+esc(act.label)+'</button>':'');el.classList.add('on');if(act)el.querySelector('.act').onclick=function(){el.classList.remove('on');act.fn()};clearTimeout(tT);tT=setTimeout(function(){el.classList.remove('on')},act?6000:4000)}
function say(t){var l=$('edLive');l.textContent='';setTimeout(function(){l.textContent=t},30)}

/* ---------- ภาพ ---------- */
var fileCb=null;$('edFile').onchange=function(){var f=this.files[0];this.value='';if(!f||!fileCb)return;var cb=fileCb;fileCb=null;if(cb.crop)cropFile(f,cb);else readImg(f,cb)};
/* ปรับภาพก่อนใช้: ลากเลื่อน + ซูม · กรอบตามที่ใช้จริง (วงกลม / 4:5 / 16:9) */
var CROP={round:{ar:1,w:480,h:480,round:1},cover:{ar:4/5,w:800,h:1000},wide:{ar:16/9,w:1280,h:720},sq:{ar:1,w:320,h:320,fit:1}};
/* อัปโหลดขึ้นหลังบ้าน (lib/storage/media.ts) แล้วส่ง URL ให้ cb · ข้อมูลพอร์ตเก็บแค่ URL ไม่เก็บตัวไฟล์ */
function upTo(file,name,cb){say('กำลังอัปโหลด');uploadMedia(file,name).then(function(r){cb(r.url)},function(e){toast((e&&e.message)||'อัปโหลดไม่สำเร็จ ลองอีกครั้ง')})}
function cropFile(f,cb){if(!/^image\//.test(f.type)){toast('ไฟล์นี้ไม่ใช่ภาพ ใช้ JPG, PNG, WebP หรือ SVG');return}if(f.type==='image/svg+xml')return readImg(f,cb);var rd=new FileReader();rd.onload=function(){cropSrc(rd.result,cb)};rd.readAsDataURL(f)}
function cropSrc(src,cb){var C=CROP[cb.crop],im=new Image();if(/^https?:/i.test(src))im.crossOrigin='anonymous';im.onload=function(){
  var m=modal('<h2 class="dg-t" id="dgT">ปรับภาพ</h2><p class="dg-d">'+(C.fit?'ซูมเข้าออกให้โลโก้พอดีกรอบ ซูมออกได้ถ้าอยากให้มีขอบว่างรอบโลโก้ ลากเพื่อเลื่อนตำแหน่ง':'ลากเพื่อเลือกส่วนของภาพที่จะโชว์ แล้วซูมด้วยแถบด้านล่าง กรอบนี้คือสิ่งที่คนเห็นบนเว็บ')+'</p><div class="crp" tabindex="0" aria-label="ภาพที่จะใช้ ลากหรือกดลูกศรเพื่อเลื่อน กด + − เพื่อซูม" style="aspect-ratio:'+C.ar+'"><img alt="" src="'+src+'"><span class="crp-m'+(C.round?' round':'')+'"></span><span class="crp-g" aria-hidden="true"></span></div><div class="crp-z"><button type="button" class="btn ghost icon sm" data-z="-1" aria-label="ซูมออก"><span class="ms" aria-hidden="true">zoom_out</span></button><input type="range" min="'+(C.fit?0.4:1)+'" max="4" step="0.01" value="1" aria-label="ซูม"><button type="button" class="btn ghost icon sm" data-z="1" aria-label="ซูมเข้า"><span class="ms" aria-hidden="true">zoom_in</span></button></div><div class="dg-a"><button type="button" class="btn cancel" data-x>ยกเลิก</button><button type="button" class="btn filled" data-ok>ใช้ภาพนี้</button></div>','md');
  var st=m.box.querySelector('.crp'),ig=st.querySelector('img'),rg=m.box.querySelector('input[type=range]'),W=st.clientWidth,H=W/C.ar,iw=im.naturalWidth,ih=im.naturalHeight,s0=C.fit?Math.min(W/iw,H/ih):Math.max(W/iw,H/ih),z=1,x,y,zmin=C.fit?0.4:1;
  function sc(){return s0*z}function clamp(){var s=sc(),ws=iw*s,hs=ih*s;x=ws<=W?(W-ws)/2:Math.min(0,Math.max(W-ws,x));y=hs<=H?(H-hs)/2:Math.min(0,Math.max(H-hs,y))}
  function draw(){clamp();var s=sc();ig.style.width=iw*s+'px';ig.style.height=ih*s+'px';ig.style.transform='translate('+x+'px,'+y+'px)';rg.value=z}
  function zoom(nz){var s=sc(),cx=(W/2-x)/s,cy=(H/2-y)/s;z=Math.max(zmin,Math.min(4,nz));var s2=sc();x=W/2-cx*s2;y=H/2-cy*s2;draw()}
  x=(W-iw*s0)/2;y=cb.crop==='cover'&&ih*s0>H*1.15?0:(H-ih*s0)/2;draw();st.focus();
  var dr=null;st.addEventListener('pointerdown',function(e){e.preventDefault();st.focus();dr={x:e.clientX-x,y:e.clientY-y};try{st.setPointerCapture(e.pointerId)}catch(q){}});
  st.addEventListener('pointermove',function(e){if(!dr)return;x=e.clientX-dr.x;y=e.clientY-dr.y;draw()});st.addEventListener('pointerup',function(){dr=null});
  st.addEventListener('wheel',function(e){e.preventDefault();zoom(z-e.deltaY*0.002)},{passive:false});
  st.addEventListener('keydown',function(e){var k=e.key,d=e.shiftKey?40:10;if(k==='ArrowLeft')x+=d;else if(k==='ArrowRight')x-=d;else if(k==='ArrowUp')y+=d;else if(k==='ArrowDown')y-=d;else if(k==='+'||k==='=')return zoom(z+.1);else if(k==='-')return zoom(z-.1);else return;e.preventDefault();draw()});
  rg.oninput=function(){zoom(+rg.value)};m.box.querySelectorAll('[data-z]').forEach(function(b){b.onclick=function(){zoom(z+(+b.dataset.z)*.25)}});
  m.box.querySelector('[data-x]').onclick=m.close;
  m.box.querySelector('[data-ok]').onclick=function(){var s=sc(),c=document.createElement('canvas');c.width=C.w;c.height=C.h;c.getContext('2d').drawImage(im,-x/s,-y/s,W/s,H/s,0,0,C.w,C.h);var u=c.toDataURL(cb.png?'image/png':'image/jpeg',.88);m.close();upTo(u,'image',cb)};
  };im.onerror=function(){toast('เปิดภาพนี้ไม่ได้ ลองไฟล์อื่น')};im.src=src}
function readImg(f,cb){
  if(!/^image\//.test(f.type)){toast('ไฟล์นี้ไม่ใช่ภาพ ใช้ JPG, PNG, WebP หรือ SVG');return}
  var rd=new FileReader();rd.onload=function(){if(f.type==='image/svg+xml')return upTo(f,f.name,cb);var im=new Image();im.onload=function(){/* ภาพคมบนจอ 2x: ยาวสุด 2560px · ภาพที่เล็กพออยู่แล้ว ส่งไฟล์เดิมไม่บีบซ้ำ */var max=cb.max||2560,s=Math.min(1,max/Math.max(im.width,im.height));if(s===1&&f.size<=4.5*1024*1024&&/^image\/(jpeg|png|webp)$/.test(f.type))return upTo(f,f.name,cb);var c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);var g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(im,0,0,c.width,c.height);upTo(c.toDataURL(cb.png?'image/png':'image/jpeg',.92),f.name.replace(/\.[^.]+$/,''),cb)};im.src=rd.result};rd.readAsDataURL(f)}
/* ลากไฟล์ภาพมาวางบนกรอบอัปโหลด (checklist: Uploading media) */
document.addEventListener('dragover',function(e){var p=e.target.closest&&e.target.closest('.pv[data-up]');document.querySelectorAll('.pv.drop').forEach(function(x){if(x!==p)x.classList.remove('drop')});if(p){e.preventDefault();p.classList.add('drop')}});
document.addEventListener('dragleave',function(e){var p=e.target.closest&&e.target.closest('.pv[data-up]');if(p&&!p.contains(e.relatedTarget))p.classList.remove('drop')});
document.addEventListener('drop',function(e){var p=e.target.closest&&e.target.closest('.pv[data-up]');if(!p)return;e.preventDefault();p.classList.remove('drop');var f=e.dataTransfer.files[0];if(!f)return;var pu=p.dataset.up,fn=function(u){set(D,pu,u);persist();render()};fn.max=+p.dataset.max;fn.png=p.hasAttribute('data-png');fn.crop=p.dataset.crop;if(!/^image\//.test(f.type)){toast('ไฟล์นี้ไม่ใช่ภาพ ใช้ JPG, PNG, WebP หรือ SVG');return}if(fn.crop)cropFile(f,fn);else readImg(f,fn)});
function pick(max,png,fn,crop){fn.max=max;fn.png=png;fn.crop=crop;fileCb=fn;$('edFile').click()}
function trap(box,e){if(e.key!=='Tab')return;var f=[].filter.call(box.querySelectorAll('button,input,textarea,select'),function(x){return !x.disabled&&x.offsetParent!==null&&x.tabIndex>=0});if(!f.length)return;var a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}
function lightbox(src,alt){var d=document.createElement('div');d.className='lbx';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label',alt);d.innerHTML='<img src="'+src+'" alt="'+esc(alt)+'"><button type="button" class="btn outlined sm"><span class="ms" aria-hidden="true">close</span>ปิด</button>';var back=document.activeElement;document.body.appendChild(d);var b=d.querySelector('button');b.focus();function close(){d.remove();back&&back.focus()}b.onclick=close;d.onclick=function(e){if(e.target===d)close()};d.onkeydown=function(e){if(e.key==='Escape'){e.preventDefault();close()}if(e.key==='Tab')e.preventDefault()}}

/* ---------- dialog ---------- */
function modal(html,cls){var d=document.createElement('div');d.className='dlg';d.innerHTML='<div class="dg '+(cls||'')+'" role="dialog" aria-modal="true" aria-labelledby="dgT">'+html+'</div>';var back=document.activeElement;document.body.appendChild(d);
  var api={el:d,box:d.firstChild,close:function(){d.remove();if(back&&document.body.contains(back))back.focus()}};
  d.addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();api.close()}trap(api.box,e)});
  d.addEventListener('mousedown',function(e){if(e.target===d)api.close()});return api}
/* บทในแผง case: กาง/ยุบได้ (บทแรกกางไว้) · จำต่อแท็บ ไม่บันทึกลงข้อมูล */
var CHO={};
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-chapx]');if(!b)return;var o=b.getAttribute('aria-expanded')!=='true';CHO[b.dataset.chapx]=o;b.setAttribute('aria-expanded',o);b.setAttribute('aria-label',(o?'ยุบ':'กาง')+b.getAttribute('aria-label').replace(/^(ยุบ|กาง)/,''));b.closest('.chap').classList.toggle('closed',!o)});
/* ตาราง: ย้าย ลบ หรือเพิ่มคอลัมน์ = ข้อมูลในทุกแถวย้ายตามทั้งคอลัมน์ · ไฮไลต์ตามคอลัมน์เดิม */
function tblCols(path,op,arg){if(!/\.cols$/.test(path||''))return;var t=get(D,path.replace(/\.cols$/,''));if(!t||t.type!=='table')return;var R=t.rows||[],n=(t.cols||[]).length,hi=t.hi===''||t.hi==null?-1:+t.hi;
  if(op==='del'){R.forEach(function(r){r.splice(2+arg,1)});if(hi===arg)t.hi='';else if(hi>arg)t.hi=String(hi-1)}
  if(op==='add')R.forEach(function(r){while(r.length<2+n)r.push('')});
  if(op==='ord'){R.forEach(function(r){var c=r.slice(2);r.length=2;arg.forEach(function(i){r.push(c[i]==null?'':c[i])})});if(hi>=0)t.hi=String(arg.indexOf(hi))}}
/* ไอคอนจาก Iconify: เก็บเป็น "prefix:name" · Google Material แบบมนเส้น (material-symbols) และโลโก้แบรนด์ (simple-icons) · ธ.ค. 2026 */
var ICO_RE=/^[a-z0-9-]+:[a-z0-9-]+$/;
function icoHTML(v,ms){if(v&&/^(https?:|\/)/.test(v))return '<img class="ico-im" src="'+esc(v)+'" alt="">';if(v&&ICO_RE.test(v)){var p=v.split(':');return '<span class="ico-if" aria-hidden="true" style="--ico:url(https://api.iconify.design/'+p[0]+'/'+p[1]+'.svg)"></span>'}return '<span class="ms" aria-hidden="true">'+esc(ms||'open_in_new')+'</span>'}
var ICO_SETS=[['material-symbols','ไอคอน Google'],['simple-icons','โลโก้แบรนด์']],ICO_START={'material-symbols':['language','public','link','chat','forum','mail','call','smartphone','web','code','draw','design-services','play-circle','article','description','folder','storefront','shopping-bag','school','work'],'simple-icons':['line','facebook','instagram','tiktok','youtube','x','linkedin','github','figma','behance','dribbble','notion','medium','discord','telegram','whatsapp','shopee','lazada','vercel','apple']};
function icRow(lab,p,arr,k,unit){arr=arr||[];if(!arr.length)return '';return '<div class="fld"><span class="lb"><span>'+esc(lab)+'</span>'+info('ไม่เลือก = ใช้ไอคอนวงกลม\nเลือกได้จาก Google Material (มนเส้น) หรือโลโก้แบรนด์')+'</span><div class="lk-ics">'+arr.map(function(x,i){var nm=(x&&x[0])||(unit+'ที่ '+(i+1));return '<button type="button" class="btn outlined sm lk-ic" data-icopick="'+p+'.'+i+'.'+k+'" aria-label="เลือกไอคอนของ '+esc(nm)+'">'+icoHTML(x&&x[k],(x&&x[k])||'circle')+'<span>'+esc(nm)+'</span></button>'}).join('')+'</div></div>'}
function icoPick(path,onDone,opt){opt=opt||{};var set0=opt.brand?'simple-icons':'material-symbols',q='',tm=null,rq=0;
  var m=modal('<h2 class="dg-t" id="dgT">เลือกไอคอน</h2><div class="seg ico-tabs" role="radiogroup" aria-label="ชุดไอคอน">'+ICO_SETS.map(function(x,i){return '<button type="button" role="radio" aria-checked="'+(x[0]===set0)+'" data-set="'+x[0]+'">'+x[1]+'</button>'}).join('')+'</div><input class="in ico-q" type="search" placeholder="ค้นหา เช่น chat, line, figma" aria-label="ค้นหาไอคอน" autocomplete="off"><div class="ico-grid" role="listbox" aria-label="ไอคอน"></div><p class="hint ico-st" aria-live="polite"></p><div class="dg-a">'+(opt.upload?'<label class="btn outlined sm ico-up"><span class="ms" aria-hidden="true">upload</span>อัปโหลดโลโก้<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" class="vh" data-icoup></label>':'')+'<button type="button" class="btn text" data-auto>'+(opt.upload?'ไม่ใส่โลโก้':'ใช้แบบอัตโนมัติ')+'</button><button type="button" class="btn cancel" data-x>ปิด</button></div>','ico-dg');
  var G=m.box.querySelector('.ico-grid'),st=m.box.querySelector('.ico-st'),inp=m.box.querySelector('.ico-q');
  function pick(v){set(D,path,v);persist();m.close();render();onDone&&onDone(v)}
  function show(list){G.innerHTML=list.length?list.map(function(v){var p=v.split(':');return '<button type="button" role="option" class="ico-o" data-v="'+esc(v)+'" title="'+esc(p[1])+'" aria-label="'+esc(p[1].replace(/-/g,' '))+'"><span class="ico-if" aria-hidden="true" style="--ico:url(https://api.iconify.design/'+p[0]+'/'+p[1]+'.svg)"></span></button>'}).join(''):'';st.textContent=list.length?'':'ไม่เจอไอคอนนี้ ลองคำอื่น'}
  function rounded(a){if(set0!=='material-symbols')return a;var o={};a.forEach(function(v){o[v]=1});return a.filter(function(v){if(/-outline-rounded$/.test(v))return true;if(/-rounded$/.test(v))return !o[v.replace(/-rounded$/,'-outline-rounded')];return false})}
  function load(){var me=++rq;if(!q){show(ICO_START[set0].map(function(n){return set0+':'+n+(set0==='material-symbols'?'-outline-rounded':'')}));return}st.textContent='กำลังค้นหา…';
   fetch('https://api.iconify.design/search?limit=96&prefix='+set0+'&query='+encodeURIComponent(q)).then(function(r){return r.json()}).then(function(j){if(me!==rq)return;show(rounded(j.icons||[]).slice(0,60))},function(){if(me!==rq)return;G.innerHTML='';st.textContent='ค้นหาไม่ได้ตอนนี้ ลองใหม่อีกครั้ง'})}
  m.box.querySelectorAll('[data-set]').forEach(function(t){t.onclick=function(){set0=t.dataset.set;m.box.querySelectorAll('[data-set]').forEach(function(x){x.setAttribute('aria-checked',x===t)});load()}});
  inp.oninput=function(){clearTimeout(tm);tm=setTimeout(function(){q=inp.value.trim();load()},250)};
  G.onclick=function(e){var o=e.target.closest('.ico-o');if(o)pick(o.dataset.v)};
  m.box.querySelector('[data-auto]').onclick=function(){pick('')};var up=m.box.querySelector('[data-icoup]');if(up)up.onchange=function(){var fl=up.files&&up.files[0];if(!fl)return;st.textContent='กำลังอัปโหลด…';upTo(fl,fl.name,function(u){pick(u)})};m.box.querySelector('[data-x]').onclick=m.close;
  load();inp.focus()}
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('[data-icopick]');if(!t)return;e.preventDefault();icoPick(t.dataset.icopick,null,{upload:t.hasAttribute('data-up'),brand:t.hasAttribute('data-up')})});
function confirmDlg(o,fn){var m=modal('<h2 class="dg-t" id="dgT">'+esc(o.title)+'</h2><p class="dg-d">'+esc(o.body)+'</p><div class="dg-a"><button type="button" class="btn cancel" data-x>ยกเลิก</button><button type="button" class="btn danger filled" data-ok>'+esc(o.ok||'ลบ')+'</button></div>');
  m.box.querySelector('[data-x]').onclick=m.close;m.box.querySelector('[data-ok]').onclick=function(){m.close();fn()};m.box.querySelector('[data-x]').focus()}

/* ---------- ตัวเลือกแนะนำ ---------- */
var ROLES=['UX/UI designer','Product designer','UX designer','UI designer','UX researcher','Visual designer','Interaction designer','Design system designer','Service designer','Content designer','Graphic designer','Frontend developer','Design lead'];
var PROV=['กรุงเทพฯ','นนทบุรี','ปทุมธานี','สมุทรปราการ','เชียงใหม่','ขอนแก่น','ภูเก็ต','ชลบุรี','นครราชสีมา','สงขลา','เชียงราย','พิษณุโลก','อุดรธานี','อุบลราชธานี','สุราษฎร์ธานี','นครปฐม','สมุทรสาคร','ระยอง','พระนครศรีอยุธยา','ลำปาง','กระบี่','นครศรีธรรมราช','ประจวบคีรีขันธ์','เพชรบุรี','กาญจนบุรี','ราชบุรี','สระบุรี','ลพบุรี','นครสวรรค์','แพร่','น่าน','พะเยา','แม่ฮ่องสอน','ลำพูน','อุตรดิตถ์','สุโขทัย','ตาก','กำแพงเพชร','พิจิตร','เพชรบูรณ์','ชัยภูมิ','บุรีรัมย์','สุรินทร์','ศรีสะเกษ','ยโสธร','อำนาจเจริญ','มุกดาหาร','นครพนม','สกลนคร','บึงกาฬ','หนองคาย','หนองบัวลำภู','เลย','กาฬสินธุ์','มหาสารคาม','ร้อยเอ็ด','สระแก้ว','ปราจีนบุรี','ฉะเชิงเทรา','นครนายก','จันทบุรี','ตราด','สิงห์บุรี','อ่างทอง','ชัยนาท','อุทัยธานี','สุพรรณบุรี','สมุทรสงคราม','ชุมพร','ระนอง','พังงา','ตรัง','สตูล','พัทลุง','ปัตตานี','ยะลา','นราธิวาส','ทำงานทางไกล (Remote)'];
var COUNTRY=['ญี่ปุ่น','สิงคโปร์','เกาหลีใต้','ไต้หวัน','จีน','ฮ่องกง','เวียดนาม','มาเลเซีย','อินโดนีเซีย','ฟิลิปปินส์','ออสเตรเลีย','นิวซีแลนด์','สหรัฐอเมริกา','แคนาดา','สหราชอาณาจักร','เยอรมนี','เนเธอร์แลนด์','ฝรั่งเศส','สวีเดน','เดนมาร์ก','ฟินแลนด์','สวิตเซอร์แลนด์','ไอร์แลนด์','สหรัฐอาหรับเอมิเรตส์'];
var SK={ux:['UX research','UI design','Design system','Prototyping','Usability testing','Wireframing','User interview','Interaction design','Information architecture','Accessibility','Visual design','UX writing','Motion design'],code:['HTML/CSS','JavaScript','React','TypeScript','Vue','Tailwind CSS','Git','Swift'],tool:['Figma','FigJam','Framer','ProtoPie','Miro','Notion','Maze','Adobe Illustrator','Adobe Photoshop'],soft:['Workshop facilitation','Data analysis','Presentation','Stakeholder management','Mentoring'],lang:['ภาษาอังกฤษ','ภาษาญี่ปุ่น','ภาษาจีน']};
var SKILLS=SK.ux.concat(SK.tool,SK.code,SK.soft);
var SKG=['UX/UI','Coding','เครื่องมือ','Soft skills','ภาษา','อื่นๆ'];
function skQuick(n){var p=fpk();if(p.skq)return p.skq[n]||p.skq[trKnown(n,'th')]||fpSkills();n=String(n||'').toLowerCase();return /ux|ui|design|ออกแบบ/.test(n)?SK.ux:/cod|dev|โค้ด|program|front|โปรแกรม/.test(n)?SK.code:/tool|เครื่องมือ|soft?ware|โปรแกรมที่ใช้/.test(n)?SK.tool:/soft|ทักษะคน|ทำงานกับคน/.test(n)?SK.soft:/ภาษา|lang/.test(n)?SK.lang:SKILLS}
function skGroupOf(v){var G=D.profile.skillSets||[];for(var i=0;i<G.length;i++)if((G[i].items||[]).indexOf(v)>=0)return G[i];return null}
function addSkills(list){var P=D.profile,G=P.skillSets=P.skillSets||[];list.forEach(function(v){if(skGroupOf(v))return;var c=skillCategory(v),g=G.filter(function(x){return x.name===c})[0];if(!g){g={id:nid('g'),name:c,items:[]};G.push(g)}g.items.push(v)});syncSk(D)}
var OUTS=['สรุปปัญหา','User flow','Wireframe','Prototype','UI ครบทุกหน้า','Component','ผลทดสอบ','รายงานสัมภาษณ์','Persona','Journey map','Spec ส่ง dev'];
function CATS(){var s={};(D.workCats||[]).forEach(function(c){s[c]=1});(D.works||[]).forEach(function(w){if(w.cat)s[w.cat]=1});return Object.keys(s)}
function addCat(v){v=String(v||'').trim();if(!v)return;[D,S].forEach(function(o){o.workCatMode='custom';o.workCats=o.workCats||[];if(o.workCats.indexOf(v)<0)o.workCats.push(v)});persistS()}
function bank(){try{return JSON.parse(LS.get('pf-skill-bank')||'[]')}catch(e){return[]}}
function remember(v){var b=bank();if(SKILLS.indexOf(v)<0&&b.indexOf(v)<0){b.push(v);LS.set('pf-skill-bank',J(b))}}
/* ชุดคำแนะนำตามสายงาน (คำถามข้อ 2 ตอนแรกเข้า) · ไม่มี setup = ข้อมูลตัวอย่างหรือพอร์ตเก่า ใช้ชุดออกแบบ */
var FP={design:{roles:ROLES,skills:null,tags:null,cats:null,scope:['UX research','UI design','Prototype','Usability test','Design system','Content','Frontend','Backend','Workshop','Handoff'],ch:['LinkedIn','Behance','Dribbble'],ph:{sum:'เช่น แอปธนาคารที่ทำให้โอนเงินจบในหน้าเดียว',tag:'เช่น Fintech · ใช้งานจริงแล้ว',role:'เช่น Lead UX/UI',team:'เช่น PM 1 · Dev 2 · Designer 2'}},
 dev:{roles:['Frontend developer','Backend developer','Full-stack developer','Mobile developer','Software engineer','Data analyst','Data engineer','QA engineer','DevOps engineer','Tech lead'],
  skq:{'ภาษาและเฟรมเวิร์ก':['JavaScript','TypeScript','Python','Java','Go','React','Next.js','Vue','Node.js','Flutter','SQL','HTML/CSS'],'เครื่องมือ':['Git','Docker','PostgreSQL','MongoDB','AWS','Firebase','Postman','Jira','Figma']},
  tags:['ใช้งานจริงแล้ว','Open source','Side project','งานเรียน','Hackathon','Freelance','Web','Mobile','API','Data'],cats:['Web app','Mobile app','Open source','API','Data','เครื่องมือ','Game'],scope:['Frontend','Backend','Database','API','Testing','Deploy','Code review','ออกแบบระบบ'],ch:['GitHub','LinkedIn','เว็บไซต์'],
  ph:{sum:'เช่น ระบบจองคิวร้านอาหารที่รองรับ 200 โต๊ะ',tag:'เช่น Open source · ใช้งานจริงแล้ว',role:'เช่น Frontend developer',team:'เช่น Dev 3 · Designer 1 · PM 1'}},
 edu:{simple:1,roles:['ครู','ครูผู้ช่วย','ครูประจำชั้น','อาจารย์','ติวเตอร์','วิทยากร','นักวิชาการศึกษา','ครูพี่เลี้ยง'],
  skq:{'วิชาที่สอน':['คณิตศาสตร์','วิทยาศาสตร์','ภาษาไทย','ภาษาอังกฤษ','สังคมศึกษา','คอมพิวเตอร์','ศิลปะ','พลศึกษา'],'ทักษะ':['เขียนแผนการสอน','จัดการชั้นเรียน','วัดและประเมินผล','ทำสื่อการสอน','สอนออนไลน์','วิจัยในชั้นเรียน','Google Classroom','Canva','Microsoft PowerPoint']},
  tags:['ประถม','มัธยมต้น','มัธยมปลาย','อุดมศึกษา','กิจกรรม','งานวิจัย','รางวัล','อบรม','สื่อการสอน'],cats:['แผนการสอน','สื่อการสอน','ผลงานนักเรียน','รางวัล','งานวิจัย','กิจกรรม','อบรม'],scope:['เขียนแผนการสอน','สอน','ทำสื่อ','วัดผล','ดูแลกิจกรรม','ประสานผู้ปกครอง'],ch:['เบอร์โทร','LINE','Facebook'],
  ph:{sum:'เช่น แผนการสอนเศษส่วน ม.1 ที่ใช้เกมแทนใบงาน',tag:'เช่น มัธยมต้น · สื่อการสอน',role:'เช่น ครูผู้สอน',team:'เช่น ครู 3 คน · นักเรียน 2 ห้อง'}},
 office:{simple:1,roles:['นักบัญชี','เจ้าหน้าที่บัญชี','เจ้าหน้าที่การเงิน','ผู้ตรวจสอบบัญชี','เจ้าหน้าที่ธุรการ','เจ้าหน้าที่จัดซื้อ','เจ้าหน้าที่ทรัพยากรบุคคล','เลขานุการ','ผู้จัดการสำนักงาน'],
  skq:{'ทักษะหลัก':['ปิดงบการเงิน','บัญชีเจ้าหนี้ลูกหนี้','ภาษีมูลค่าเพิ่ม','ภาษีหัก ณ ที่จ่าย','กระทบยอดบัญชี','ทำงบประมาณ','ทำเงินเดือน','จัดซื้อ','งานเอกสาร','ประสานงาน'],'โปรแกรมที่ใช้':['Microsoft Excel','Google Sheets','Express','SAP','PEAK','FlowAccount','Microsoft Word']},
  tags:['งานประจำ','โครงการ','ปรับปรุงขั้นตอน','ลดต้นทุน','ระบบใหม่','รายงาน','อบรม','รางวัล'],cats:['งานประจำ','โครงการ','ปรับปรุงขั้นตอน','รายงาน','อบรม','รางวัล'],scope:['วางแผน','ลงมือทำ','ตรวจสอบ','ทำรายงาน','ประสานงาน','สอนงานทีม'],ch:['เบอร์โทร','LINE','LinkedIn'],
  ph:{sum:'เช่น ย้ายงานปิดบัญชีรายเดือนจากกระดาษมาเป็นไฟล์เดียว',tag:'เช่น งานประจำ · ปรับปรุงขั้นตอน',role:'เช่น ผู้รับผิดชอบหลัก',team:'เช่น ทีมบัญชี 4 คน'}},
 other:{simple:1,roles:[],skq:{'ทักษะหลัก':['การสื่อสาร','การนำเสนอ','การวางแผน','ทำงานเป็นทีม','แก้ปัญหาเฉพาะหน้า','บริการลูกค้า','Microsoft Excel','Microsoft PowerPoint','Canva','ภาษาอังกฤษ']},
  tags:['ใช้งานจริงแล้ว','งานประจำ','โครงการ','Freelance','งานเรียน','งานอาสา','รางวัล'],cats:['งานประจำ','โครงการ','งานอิสระ','งานเรียน','รางวัล'],scope:['วางแผน','ลงมือทำ','ประสานงาน','สรุปผล'],ch:['เบอร์โทร','LINE','Facebook'],
  ph:{sum:'เช่น งานนี้คืออะไร ทำให้ใคร เล่าใน 1 บรรทัด',tag:'เช่น โครงการ · ใช้งานจริงแล้ว',role:'เช่น ผู้รับผิดชอบหลัก',team:'เช่น ทีม 4 คน'}}};
function fpk(){return FP[D.setup&&D.setup.field]||FP.design}
function fpSkills(){var p=fpk(),a=[];if(!p.skq)return SKILLS;Object.keys(p.skq).forEach(function(k){p.skq[k].forEach(function(x){if(a.indexOf(x)<0)a.push(x)})});return a}
/* ผลงานแบบสั้น: สายที่ไม่ใช้ Case study และเป้าหมายฝึกงาน เรียนต่อ ฟรีแลนซ์ (เปลี่ยนเป็นแบบเต็มได้จากฟอร์มผลงาน) */
function GOAL(){return (D.setup&&D.setup.goal)||''}function STU(){return /^(intern|study)$/.test(GOAL())}
function simple(){return !!fpk().simple||(!!D.setup&&!D.setup.fullCase&&/^(intern|study|free)$/.test(GOAL()))}
function chOrd(){return (GOAL()==='free'?['LINE','เบอร์โทร','Instagram','Facebook']:[]).concat(fpk().ch)}
var SUG={scope:function(){return fpk().scope},year:function(){return YEARS},uni:function(){return UNIS},fac:function(){return FACS},maj:function(){return MAJS},tag:function(){var s={};(D.works||[]).forEach(function(w){(w.tags||[]).forEach(function(t){s[t]=1})});(STU()?['งานเรียน','โครงงาน','กิจกรรม','รางวัล','งานอาสา']:[]).concat((fpk().tags||TAGS).filter(function(t){return !STU()||!/^(งานประจำ|Freelance|Fintech|E-commerce|SaaS|Logistics|Government)$/.test(t)})).forEach(function(t){s[t]=1});return Object.keys(s)},role:function(){var f=D.setup&&D.setup.fieldText;return (f?[f]:[]).concat(fpk().roles)},loc:function(){return PROV.concat(COUNTRY)},cat:CATS,skill:function(){return bank().concat(fpSkills())},out:function(){return OUTS}};
/* คำแนะนำตามภาษาที่กำลังพิมพ์: กรอกอังกฤษอยู่ (หรือเว็บอังกฤษภาษาเดียว) ได้รายการอังกฤษ คำที่ไม่มีคู่อังกฤษจะไม่ขึ้น */
function CL(){return D&&D.site&&D.site.only==='en'&&!D.site.i18n?'en':(D&&D.site&&D.site.i18n?LG:'th')}
var FPEN={'ครู':'Teacher','ครูผู้ช่วย':'Assistant teacher','ครูประจำชั้น':'Homeroom teacher','อาจารย์':'Lecturer','ติวเตอร์':'Tutor','วิทยากร':'Trainer','นักวิชาการศึกษา':'Education officer','ครูพี่เลี้ยง':'Teaching assistant',
 'นักบัญชี':'Accountant','เจ้าหน้าที่บัญชี':'Accounting officer','เจ้าหน้าที่การเงิน':'Finance officer','ผู้ตรวจสอบบัญชี':'Auditor','เจ้าหน้าที่ธุรการ':'Administrative officer','เจ้าหน้าที่จัดซื้อ':'Purchasing officer','เจ้าหน้าที่ทรัพยากรบุคคล':'HR officer','เลขานุการ':'Secretary','ผู้จัดการสำนักงาน':'Office manager',
 'คณิตศาสตร์':'Mathematics','วิทยาศาสตร์':'Science','ภาษาไทย':'Thai','ภาษาอังกฤษ':'English','สังคมศึกษา':'Social studies','คอมพิวเตอร์':'Computing','ศิลปะ':'Art','พลศึกษา':'Physical education',
 'เขียนแผนการสอน':'Lesson planning','จัดการชั้นเรียน':'Classroom management','วัดและประเมินผล':'Assessment','ทำสื่อการสอน':'Teaching materials','สอนออนไลน์':'Online teaching','วิจัยในชั้นเรียน':'Classroom research',
 'ปิดงบการเงิน':'Financial closing','บัญชีเจ้าหนี้ลูกหนี้':'Accounts payable and receivable','ภาษีมูลค่าเพิ่ม':'VAT','ภาษีหัก ณ ที่จ่าย':'Withholding tax','กระทบยอดบัญชี':'Account reconciliation','ทำงบประมาณ':'Budgeting','ทำเงินเดือน':'Payroll','จัดซื้อ':'Purchasing','งานเอกสาร':'Documentation','ประสานงาน':'Coordination',
 'การสื่อสาร':'Communication','การนำเสนอ':'Presentation','การวางแผน':'Planning','ทำงานเป็นทีม':'Teamwork','แก้ปัญหาเฉพาะหน้า':'Problem solving','บริการลูกค้า':'Customer service',
 'ใช้งานจริงแล้ว':'Shipped','งานเรียน':'Coursework','ประถม':'Primary','มัธยมต้น':'Lower secondary','มัธยมปลาย':'Upper secondary','อุดมศึกษา':'Higher education','กิจกรรม':'Activities','งานวิจัย':'Research','รางวัล':'Awards','โครงงาน':'Project work','อบรม':'Training','สื่อการสอน':'Teaching materials',
 'งานประจำ':'Day-to-day work','โครงการ':'Projects','ปรับปรุงขั้นตอน':'Process improvement','ลดต้นทุน':'Cost reduction','ระบบใหม่':'New system','รายงาน':'Reports','งานอาสา':'Volunteering','งานอิสระ':'Freelance work','เครื่องมือ':'Tools',
 'แผนการสอน':'Lesson plans','ผลงานนักเรียน':'Student work',
 'สอน':'Teaching','ทำสื่อ':'Materials','วัดผล':'Assessment','ดูแลกิจกรรม':'Activities','ประสานผู้ปกครอง':'Parent liaison','วางแผน':'Planning','ลงมือทำ':'Delivery','ตรวจสอบ':'Review','ทำรายงาน':'Reporting','สอนงานทีม':'Team training','สรุปผล':'Wrap-up','ออกแบบระบบ':'System design',
 'สรุปปัญหา':'Problem summary','UI ครบทุกหน้า':'Full UI','ผลทดสอบ':'Test results','รายงานสัมภาษณ์':'Interview report','Spec ส่ง dev':'Dev handoff spec',
 'ภาษาญี่ปุ่น':'Japanese','ภาษาจีน':'Chinese'};
var LOC_EN=['Bangkok','Chiang Mai','Phuket','Khon Kaen','Chonburi','Nonthaburi','Pathum Thani','Samut Prakan','Nakhon Ratchasima','Songkhla','Chiang Rai','Rayong','Remote','Thailand','Japan','Singapore','South Korea','Taiwan','Hong Kong','Vietnam','Malaysia','Australia','United States','Canada','United Kingdom','Germany','Netherlands'];
function sugEn(a){var TH=/[\u0E00-\u0E7F]/,o=[];(a||[]).forEach(function(x){var e=FPEN[x]||x;if(!TH.test(e)&&o.indexOf(e)<0)o.push(e)});return o}
function sugL(kind){if(CL()!=='en'||kind==='year')return SUG[kind]();if(kind==='loc')return LOC_EN;if(kind==='cat')return SUG[kind]();return sugEn(SUG[kind]())}
var SUGNEW={skill:'เพิ่มทักษะใหม่',out:'เพิ่ม',cat:'เพิ่มหมวด',tag:'เพิ่มแท็ก'},SUGNEWF={cat:1},SUGALL={year:1};
var YEARS=[];for(var yy=YEAR+1;yy>=1970;yy--)YEARS.push(String(yy));
var UNIS=['จุฬาลงกรณ์มหาวิทยาลัย','มหาวิทยาลัยธรรมศาสตร์','มหาวิทยาลัยมหิดล','มหาวิทยาลัยเกษตรศาสตร์','มหาวิทยาลัยเชียงใหม่','มหาวิทยาลัยขอนแก่น','มหาวิทยาลัยสงขลานครินทร์','มหาวิทยาลัยศิลปากร','มหาวิทยาลัยศรีนครินทรวิโรฒ','สถาบันเทคโนโลยีพระจอมเกล้าเจ้าคุณทหารลาดกระบัง','มหาวิทยาลัยเทคโนโลยีพระจอมเกล้าธนบุรี','มหาวิทยาลัยเทคโนโลยีพระจอมเกล้าพระนครเหนือ','มหาวิทยาลัยกรุงเทพ','มหาวิทยาลัยรังสิต','มหาวิทยาลัยอัสสัมชัญ','มหาวิทยาลัยหอการค้าไทย','มหาวิทยาลัยแม่ฟ้าหลวง','มหาวิทยาลัยบูรพา','มหาวิทยาลัยนเรศวร','มหาวิทยาลัยวลัยลักษณ์','มหาวิทยาลัยมหาสารคาม','มหาวิทยาลัยอุบลราชธานี','มหาวิทยาลัยแม่โจ้','มหาวิทยาลัยพะเยา','มหาวิทยาลัยรามคำแหง','มหาวิทยาลัยสุโขทัยธรรมาธิราช','มหาวิทยาลัยเทคโนโลยีราชมงคลธัญบุรี','มหาวิทยาลัยเทคโนโลยีราชมงคลพระนคร','มหาวิทยาลัยเทคโนโลยีราชมงคลกรุงเทพ','มหาวิทยาลัยเทคโนโลยีราชมงคลล้านนา','สถาบันเทคโนโลยีไทย-ญี่ปุ่น','มหาวิทยาลัยศรีปทุม','มหาวิทยาลัยสยาม','มหาวิทยาลัยธุรกิจบัณฑิตย์','มหาวิทยาลัยมหิดล วิทยาลัยนานาชาติ','วิทยาลัยช่างศิลป','โรงเรียนเตรียมอุดมศึกษา'];
var FACS=['ศิลปกรรมศาสตร์','สถาปัตยกรรมศาสตร์','มัณฑนศิลป์','วิศวกรรมศาสตร์','วิทยาศาสตร์','เทคโนโลยีสารสนเทศ','นิเทศศาสตร์','ครุศาสตร์อุตสาหกรรม','บริหารธุรกิจ','อักษรศาสตร์','มนุษยศาสตร์','สังคมศาสตร์','จิตวิทยา','ดิจิทัลมีเดีย','ศิลปะและการออกแบบ','การสื่อสารมวลชน'];
var MAJS=['ออกแบบนิเทศศิลป์','ออกแบบอุตสาหกรรม','ออกแบบผลิตภัณฑ์','การออกแบบปฏิสัมพันธ์','ออกแบบสื่อดิจิทัล','ออกแบบเกม','มัลติมีเดีย','แอนิเมชัน','วิทยาการคอมพิวเตอร์','วิศวกรรมคอมพิวเตอร์','วิศวกรรมซอฟต์แวร์','เทคโนโลยีสารสนเทศ','วิทยาการข้อมูล','นิเทศศาสตร์','การตลาดดิจิทัล','จิตวิทยา','สถาปัตยกรรม','สถาปัตยกรรมภายใน','Human-Computer Interaction'];
var TAGS=['Fintech','E-commerce','Healthcare','Education','Government','Travel','Food','Logistics','SaaS','ใช้งานจริงแล้ว','Side project','Freelance','Hackathon','งานเรียน','Research','Figma','Prototype','Design system','Accessibility'];

/* ---------- AI ช่วยเขียน (prototype: ข้อความตัวอย่าง · ตอนทำจริงส่งข้อมูลในฟอร์ม + คำขอของผู้ใช้ให้โมเดลร่าง) ---------- */
function aiFor(kind){var P=D.profile||{},role=P.role||'นักออกแบบ',sk=(P.skills||[]),sk1=sk[0]||'UX research',sk2=sk[1]||'UI design';
  var A={
   head:[['ออกแบบแอปและระบบ','ที่ทีมเอาไปใช้ต่อได้จริง'],['ทำให้งานซับซ้อน','ใช้ง่ายสำหรับทุกคน'],['ออกแบบจากสิ่งที่ผู้ใช้เจอ','ไม่ใช่จากสิ่งที่เดาเอา'],['เปลี่ยนปัญหาของผู้ใช้','เป็นหน้าจอที่ใช้ได้จริง'],['ออกแบบให้คนใช้ง่าย','และทีมทำต่อได้เร็ว']],
   lede:['เริ่มจากคุยกับผู้ใช้ แล้วออกแบบด้วย design system ที่ทีม dev หยิบไปทำต่อได้ทันที','เป็น '+role+' ที่ถนัด '+sk1+' และ '+sk2+' ชอบทำงานใกล้ชิดกับทีม dev ตั้งแต่วันแรก','ช่วยทีมตัดสินใจจากข้อมูลผู้ใช้จริง แล้วทำ prototype ให้ลองก่อนลงมือสร้าง','ชอบงานที่ผู้ใช้เยอะและขั้นตอนซับซ้อน ทำให้เรียบง่ายโดยไม่ทิ้งรายละเอียด'],
   sum:['ออกแบบ flow ใหม่ให้ผู้ใช้ทำงานหลักจบได้ในหน้าเดียว','ปรับหน้าจอเดิมให้คนใช้ครั้งแรกเข้าใจได้โดยไม่ต้องมีคนสอน','หาว่าผู้ใช้ติดตรงไหน แล้วแก้จุดที่กระทบมากที่สุดก่อน'],
   problem:['ผู้ใช้ทำงานไม่จบเพราะขั้นตอนเยอะ และไม่รู้ว่าอยู่ตรงไหนของ flow','ผู้ใช้ใหม่หาฟีเจอร์หลักไม่เจอ และเลิกใช้ในสัปดาห์แรก','ทีมแต่ละฝ่ายทำหน้าจอไม่เหมือนกัน ผู้ใช้สับสนเวลาย้ายหน้า'],
   solution:['รวมขั้นตอนไว้หน้าเดียว และโชว์สรุปก่อนกดยืนยัน','จัดเมนูใหม่ตามงานที่ผู้ใช้ทำบ่อย และเพิ่มคำอธิบายตอนใช้ครั้งแรก','ทำ component ชุดเดียวให้ทุกทีมใช้ร่วมกัน'],
   stepTitle:['ทำความเข้าใจ','กำหนดโจทย์','ออกแบบ','ทดสอบกับผู้ใช้','ส่งต่อและวัดผล'],
   stepSum:['คุยกับผู้ใช้และทีมก่อนเริ่มออกแบบ','ตกลงว่าจะแก้อะไรก่อน และวัดผลจากอะไร','ทำ wireframe แล้วต่อเป็น UI จริง','ให้ผู้ใช้ลองใช้ ดูว่าติดตรงไหน'],
   detail:['คุยกับผู้ใช้และดูข้อมูลการใช้งานเดิม เพื่อให้รู้ว่าปัญหาจริงคืออะไรก่อนออกแบบ','วาด flow ของงานหลัก แล้วตกลงกับทีมว่าจะวัดผลจากอะไร','ทำ prototype ให้ผู้ใช้ลองทำงานจริง แล้วแก้จุดที่ติดก่อนส่งต่อทีม dev'],
   outputs:[['สรุปปัญหา','User flow'],['Wireframe','Prototype'],['ผลทดสอบ','รายการสิ่งที่ต้องแก้'],['UI ครบทุกหน้า','Spec ส่ง dev']],
   para:['เริ่มจากดูว่าผู้ใช้ทำงานนี้อยู่แล้วอย่างไร แล้วจดจุดที่ช้าหรือผิดบ่อยที่สุด','ลองทำ 2–3 ทางเลือก แล้วให้ผู้ใช้ลองกดจริงก่อนเลือกทางที่ใช้','หลังปล่อยจริง ติดตามว่าผู้ใช้ทำงานจบมากขึ้นหรือไม่ แล้วปรับต่อ'],
   points:['ออกแบบ flow หลักของแอป ทำงานคู่กับ PM และทีม dev\nทำ usability test ก่อนปล่อยฟีเจอร์ใหม่ทุกครั้ง','ดูแล design system ของทีม ให้ทุกหน้าหน้าตาเหมือนกัน\nช่วยทีม dev ตรวจหน้าจอก่อนขึ้นจริง','สัมภาษณ์ผู้ใช้และสรุปสิ่งที่เจอให้ทีม\nวาด wireframe และทำ prototype ให้ทีมเลือก']};
  return A[kind]||[]}
function aiText(x){return Array.isArray(x)?x.join(' / '):x}
/* ปุ่ม ✦ มุมขวาบนในช่อง → popover: ถามว่าอยากได้แบบไหน (ชิปคำขอ + พิมพ์เอง) → เสนอ 3 แบบ → เลือก หรือปรับต่อ */
function aiIn(kind,path,label){return '<button type="button" class="ai-in" data-aip="'+esc(path)+'" data-kind="'+kind+'" data-lab="'+esc(label)+'" data-tip="ให้ AI ช่วยเขียน" aria-haspopup="dialog" aria-expanded="'+(!!(AIP&&AIP.path===path))+'" aria-label="ให้ AI ช่วยเขียน'+esc(label)+'"><span class="ms" aria-hidden="true">auto_awesome</span></button>'}
var GENP=['จากผลงานของฉัน','Design thinking','Double diamond','แบบ Agile / Sprint','สั้นๆ 3 ขั้น'],AIP=null,AIEMPTY=['เขียนให้เลย','สั้น กระชับ','เป็นกันเอง','ดูมืออาชีพ'],AIEDIT=['สั้นลง','เป็นกันเองขึ้น','ทางการขึ้น','แก้คำผิด','เขียนใหม่'],AIMORE=['สั้นลงอีก','เป็นกันเองขึ้น','ขอแบบอื่น'];
function aiCur(p,kind){if(kind==='genProcess')return '';if(kind==='head')return (D.profile.headline||[]).filter(Boolean).join(' / ');var v=get(D,p);return Array.isArray(v)?v.join(', '):String(v||'')}
function aiOpts(){return (AIP&&AIP.opts)||[]}
/* ผลจากหลังบ้าน (แต่ละแบบเป็นรายการบรรทัด) → รูปแบบที่ช่องนั้นเก็บ */
function aiShape(kind,lines){return kind==='head'||kind==='outputs'?lines:kind==='points'?lines.join('\n'):lines.join(' ')}
/* ข้อมูลประกอบให้ AI: โปรไฟล์ + ชื่อเรื่อง/ที่ทำงานของรายการที่ช่องนี้อยู่ (เช่น ผลงาน · งาน) */
function aiCtx(p){var P=D.profile||{},o=[],sk=(P.skills||[]).slice(0,12),cur=D,seg=String(p||'').split('.');
  if(P.name||P.fullName)o.push('ชื่อ: '+(P.fullName||P.name));if(P.role)o.push('ตำแหน่ง: '+P.role);if(sk.length)o.push('ทักษะ: '+sk.join(', '));if(P.lede&&!/lede/.test(p))o.push('แนะนำตัว: '+P.lede);
  for(var i=0;i<seg.length-1&&cur;i++){cur=cur[seg[i]];if(cur&&typeof cur==='object'&&!Array.isArray(cur)){if(cur.title)o.push('เรื่อง: '+cur.title);if(cur.org)o.push('ที่: '+cur.org)}}
  return o.join('\n').slice(0,1800)}
function aiMax(A){var f=document.querySelector('[data-k="'+(A.kind==='head'?'profile.headline.0':A.path)+'"]');return f&&+f.dataset.max||0}
function aiBox(ph,lab){return '<div class="aipop-in"><label class="vh" for="aipQ">บอก AI เอง</label><textarea id="aipQ" rows="1" placeholder="'+esc(ph)+'"></textarea><button type="button" class="btn filled icon sm" data-aisend aria-label="'+esc(lab)+'"><span class="ms" aria-hidden="true">arrow_upward</span></button></div>'}
function drawAip(){var A=AIP,cur=aiCur(A.path,A.kind).trim(),h;
  h='<div class="aipop-h"><span class="ms" aria-hidden="true">auto_awesome</span><b id="aipT">'+(A.step==='err'?'ใช้ AI ไม่ได้':A.kind==='genProcess'?'อยากได้ขั้นตอนแบบไหน':A.step==='res'?'เลือก 1 แบบ':A.step==='load'?'กำลังเขียน'+esc(A.label):cur?'อยากปรับ'+esc(A.label)+'แบบไหน':'อยากให้เขียน'+esc(A.label)+'แบบไหน')+'</b><button type="button" class="btn ghost icon sm" data-aipx aria-label="ปิด"><span class="ms" aria-hidden="true">close</span></button></div>';
  var ca=crGet();if(ca)h+='<p class="aip-cost"><span class="ms" aria-hidden="true">toll</span>เครดิต AI เหลือ '+ca.coins+'</p>';
  if(A.step==='ask'&&A.kind==='genProcess')h+='<p class="aipop-q">AI ร่างขั้นตอนให้ แล้วคุณติ๊กเลือกและเรียงเอง</p><div class="aipop-c" role="group" aria-label="คำขอที่ใช้บ่อย">'+GENP.map(function(x){return '<button type="button" class="fc" data-aireq="'+esc(x)+'">'+esc(x)+'</button>'}).join('')+'</div>'+aiBox('หรือพิมพ์เอง เช่น ทำงานกับทีม dev ทุกสัปดาห์','เสนอขั้นตอน');
  else if(A.step==='ask')h+='<p class="aipop-q">'+(cur?'AI ปรับจากข้อความที่คุณมีอยู่':'AI เขียนจากโปรไฟล์และผลงานของคุณ')+' เลือกคำขอ หรือพิมพ์เองก็ได้</p><div class="aipop-c" role="group" aria-label="คำขอที่ใช้บ่อย">'+(cur?AIEDIT:AIEMPTY).map(function(x){return '<button type="button" class="fc" data-aireq="'+esc(x)+'">'+esc(x)+'</button>'}).join('')+'</div>'+aiBox(cur?'หรือพิมพ์เอง เช่น ใส่คำว่า fintech':'หรือพิมพ์เอง เช่น เน้นงานแอปธนาคาร','เขียนให้');
  if(A.step==='err')h+='<div class="ai-fail" role="alert"><span class="ms" aria-hidden="true">error</span><div><p>'+esc(A.err)+'</p><p class="d">ไม่เสียเครดิต แก้ข้อความเองในช่องได้เลย</p></div></div><div class="aipop-c">'+(A.again?'<button type="button" class="fc" data-airetry>ลองใหม่</button>':'')+'<button type="button" class="fc" data-aipx>เขียนเอง</button></div>';
  if(A.step==='load')h+='<div class="aipop-load" role="status"><span class="spin" aria-hidden="true"></span><span>กำลังเขียนตาม “'+esc(A.req)+'”…</span></div>';
  if(A.step==='res')h+='<p class="aipop-q">ตาม “'+esc(A.req)+'” กดแบบที่ชอบเพื่อใส่ลงช่อง</p><ol class="aipop-o">'+aiOpts().map(function(x,i){return '<li><button type="button" data-aipick="'+i+'">'+esc(aiText(x)).replace(/\n/g,'<br>')+'</button></li>'}).join('')+'</ol><div class="aipop-c" role="group" aria-label="ปรับต่อ">'+AIMORE.map(function(x){return '<button type="button" class="fc" data-aireq="'+esc(x)+'">'+esc(x)+'</button>'}).join('')+'</div>'+aiBox('ปรับต่อ เช่น เน้นผลลัพธ์มากขึ้น','ปรับต่อ');
  h+='<div class="aipop-f">'+(A.step==='res'?'<button type="button" class="btn text sm" data-aiback><span class="ms" aria-hidden="true">arrow_back</span>เปลี่ยนคำขอ</button>':'<span></span>')+'<p class="aip-note">อ่านทวนก่อนบันทึก</p></div>';
  A.el.innerHTML=h;A.el.setAttribute('aria-labelledby','aipT')}
function aipTrig(){var A=AIP;if(!A)return null;if(!document.body.contains(A.trig))A.trig=document.querySelector('[data-aip="'+A.path+'"]')||A.trig;return A.trig}
function placeAip(){if(!AIP)return;var b=aipTrig(),el=AIP.el,r=b.getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight,l=Math.max(8,Math.min(r.right-w,innerWidth-w-8)),below=innerHeight-r.bottom-8,tp=(below>=h+8||below>=r.top)?r.bottom+8:r.top-h-8;el.style.left=l+'px';el.style.top=Math.max(8,Math.min(tp,innerHeight-h-8))+'px'}
function openAip(b){closeAip();closeMenu(false);hideTip();var el=document.createElement('div');el.className='aipop';el.setAttribute('role','dialog');document.body.appendChild(el);
  AIP={el:el,trig:b,path:b.dataset.aip,kind:b.dataset.kind,label:b.dataset.lab,step:'ask',req:'',round:0};b.setAttribute('aria-expanded','true');drawAip();placeAip();var f=el.querySelector('.aipop-c .fc');f&&f.focus()}
function closeAip(back){if(!AIP)return;var A=AIP;AIP=null;A.el.remove();var b=document.querySelector('[data-aip="'+A.path+'"]');if(b){b.setAttribute('aria-expanded','false');if(back)b.focus()}}
function aiRun(req){var A=AIP;if(A.kind==='genProcess'){closeAip(false);runGen('process',{text:req,ask:1});return}
  var other=/ขอแบบอื่น/.test(req);if(A.step==='res'&&!other)A.req=A.req+' · '+req;else if(A.step!=='res')A.req=req;
  /* ขอแบบอื่น = บอก AI ว่าแบบไหนเสนอไปแล้ว · ปรับต่อ = ปรับจากแบบที่ได้ ไม่ต้องหลบ */
  A.avoid=other?(A.avoid||[]).concat(aiOpts().map(aiText)).slice(-12):[];aiCall(A)}
function aiCall(A){if(!crSpend('polish',1,A.label,true)){closeAip(false);return}A.step='load';drawAip();placeAip();say('กำลังเขียน');
  writeText({kind:A.kind,label:A.label,current:aiCur(A.path,A.kind),request:A.req,lang:LG==='en'?'en':'th',max:aiMax(A),context:aiCtx(A.path),avoid:A.avoid||[]}).then(function(o){
   if(AIP!==A)return;credSync();A.opts=o.map(function(l){return aiShape(A.kind,l)});A.round++;A.step='res';drawAip();placeAip();var f=A.el.querySelector('[data-aipick]');f&&f.focus();say('AI เสนอ '+A.opts.length+' แบบแล้ว')
  },function(err){crRefund('polish');if(AIP!==A)return;A.step='err';A.err=(err&&err.message)||'ตอนนี้ AI ใช้ไม่ได้ชั่วคราว';A.again=!(err&&(err.status===429||err.status===413));drawAip();placeAip();
   var f=A.el.querySelector('[data-airetry],[data-aipx]');f&&f.focus();say('ใช้ AI ไม่ได้ · '+A.err)})}
function aiPick(i){var A=AIP,x=aiOpts()[i],p=A.path,kd=A.kind;LS.set('pf-ai-used','1');
  if(kd==='head')set(D,LP('profile.headline'),x.slice());else if(kd==='points')set(D,LP(p),x.split('\n'));else if(kd==='outputs'){var cur=get(D,p)||[];x.forEach(function(v){if(cur.indexOf(v)<0)cur.push(v)});set(D,p,cur)}else set(D,LP(p),x);
  closeAip(false);persist();render();var fi=document.querySelector('[data-k="'+(kd==='head'?'profile.headline.0':p)+'"]')||document.querySelector('[data-chips="'+p+'"] input');fi&&fi.focus();toast('ใส่ให้แล้ว อ่านทวนแล้วกดบันทึกได้เลย')}
document.addEventListener('click',function(e){if(!AIP||!AIP.el.contains(e.target))return;var b=e.target.closest('button');if(!b)return;var d=b.dataset;
  if(b.hasAttribute('data-aipx')){closeAip(true);return}
  if(d.aireq){aiRun(d.aireq);return}
  if(b.hasAttribute('data-aisend')){var q=$('aipQ'),v=q.value.trim();if(!v){q.focus();return}aiRun(v);return}
  if(d.aipick!=null){aiPick(+d.aipick);return}
  if(b.hasAttribute('data-airetry')){aiCall(AIP);return}
  if(b.hasAttribute('data-aiback')){AIP.step='ask';AIP.req='';drawAip();placeAip();var f=AIP.el.querySelector('.aipop-c .fc');f&&f.focus()}});
document.addEventListener('keydown',function(e){if(!AIP)return;var inP=AIP.el.contains(e.target);if(!inP&&e.target!==aipTrig())return;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeAip(true);return}
  if(inP&&e.target.id==='aipQ'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();AIP.el.querySelector('[data-aisend]').click();return}
  if(inP)trap(AIP.el,e)},true);
document.addEventListener('input',function(e){if(e.target.id==='aipQ'){var t=e.target;t.style.height='auto';t.style.height=Math.min(120,Math.max(40,t.scrollHeight))+'px';placeAip()}});
document.addEventListener('mousedown',function(e){if(AIP&&!AIP.el.contains(e.target)&&!aipTrig().contains(e.target))closeAip(false)});
addEventListener('resize',function(){placeAip()});document.addEventListener('scroll',function(e){if(AIP&&!AIP.el.contains(e.target))placeAip()},true);

/* ---------- ตัวช่วยวาดฟอร์ม ---------- */
var uid=0;function fid(){return 'f'+(++uid)}
function info(t){return '<button type="button" class="info" data-tip="'+esc(t)+'" aria-label="ข้อมูลเพิ่มเติม"><span class="ms" aria-hidden="true">info</span></button>'}
function lab(id,label,o){return '<span class="lb"><label for="'+id+'">'+esc(label)+'</label>'+(o.opt?'<span class="opt">ไม่บังคับ</span>':'')+(o.tip?info(o.tip):'')+(o.mid||'')+(o.max?'<span class="cnt cnt-end" data-cnt="'+o.max+'">'+String(o.v).length+' / '+o.max+'</span>':'')+(o.rm?'<button type="button" class="btn ghost icon sm lb-rm" '+o.rm+'><span class="ms" aria-hidden="true">close</span></button>':'')+'</span>'}
/* ตรวจช่อง: hard = ต้องแก้ก่อนบันทึก (อีเมล ลิงก์ ปี) · soft = ยาวเกิน (เตือน บันทึกได้) */
var VMSG={email:'อีเมลยังไม่ครบ ลองเช็กว่ามี @ และโดเมน เช่น name@gmail.com ถ้าไม่อยากใส่ ลบออกให้ว่างได้',url:'ลิงก์ยังไม่ครบ เช่น linkedin.com/in/ชื่อ (ไม่ต้องพิมพ์ https://)',year:'ใส่ปี 4 หลัก เช่น 2024 หรือ 2567 (พ.ศ. ระบบแปลงให้เอง)'};
/* อีเมล: บอกให้ตรงจุดที่ผิด · โดเมนที่พิมพ์พลาดบ่อยเป็นแค่คำเตือน (บันทึกได้) */
var MAILFIX={'gmial.com':'gmail.com','gmai.com':'gmail.com','gmail.co':'gmail.com','gmail.con':'gmail.com','gamil.com':'gmail.com','gnail.com':'gmail.com','gmail.cm':'gmail.com','hotmial.com':'hotmail.com','hotmail.con':'hotmail.com','hotmai.com':'hotmail.com','outlok.com':'outlook.com','outlook.con':'outlook.com','yaho.com':'yahoo.com','yahoo.con':'yahoo.com','icloud.con':'icloud.com','iclod.com':'icloud.com'};
function mailErr(v){var h=function(m){return{hard:1,msg:m}},at=v.split('@');
  if(/\s/.test(v))return h('อีเมลมีเว้นวรรคไม่ได้');
  if(/[\u0E00-\u0E7F]/.test(v))return h('อีเมลใช้ตัวอังกฤษ สลับแป้นพิมพ์แล้วพิมพ์ใหม่');
  if(at.length<2)return h('ยังไม่มี @ เช่น name@company.com');
  if(at.length>2)return h('มี @ ได้ตัวเดียว');
  if(!at[0])return h('ยังไม่มีชื่อหน้า @');
  if(!at[1])return h('ยังไม่มีชื่อเว็บหลัง @ เช่น gmail.com');
  if(/\.\./.test(v)||/^\.|\.$/.test(at[0])||/^\.|\.$/.test(at[1]))return h('มีจุดซ้อนกันหรืออยู่ผิดที่');
  if(!/\.[a-z]{2,}$/i.test(at[1]))return h('ชื่อเว็บหลัง @ ยังไม่ครบ เช่น gmail.com');
  if(!/^[a-z0-9._%+-]+$/i.test(at[0])||!/^[a-z0-9.-]+$/i.test(at[1]))return h('มีตัวอักษรที่อีเมลใช้ไม่ได้');
  var fx=MAILFIX[at[1].toLowerCase()];if(fx)return{hard:0,msg:'หมายถึง '+at[0]+'@'+fx+' หรือเปล่า'};return null}
var NEEDMSG='ยังไม่ได้ใส่ แถวนี้จะไม่ขึ้นบนเว็บ';
function vCheck(kind,max,val,dom){val=String(val==null?'':val);if(val==='')return null;
  if(kind==='phone'){var dg=val.replace(/[\s\-().]/g,'');if(/[^\d+]/.test(dg)||dg.lastIndexOf('+')>0)return{hard:1,msg:'เบอร์โทรใช้ได้แค่ตัวเลข เช่น 081 234 5678'};var nn=dg.replace(/^\+66/,'0').replace(/^\+/,'');if(nn.length<9)return{hard:1,msg:'เบอร์ยังไม่ครบ ตอนนี้มี '+nn.length+' หลัก'};if(nn.length>15||(/^0/.test(nn)&&nn.length>10))return{hard:1,msg:'เบอร์ยาวเกิน เบอร์ไทยมี 9–10 หลัก'};return null}
  if(kind==='line'){if(/line\.me\/|lin\.ee\//i.test(val))return null;var id=val.replace(/^@/,'');if(/\s/.test(val))return{hard:1,msg:'ไอดี LINE มีเว้นวรรคไม่ได้'};if(/[\u0E00-\u0E7F]/.test(val))return{hard:1,msg:'ไอดี LINE ใช้ตัวอังกฤษและตัวเลข ไม่ใช่ชื่อที่แสดง'};if(!/^[a-z0-9._-]+$/i.test(id))return{hard:1,msg:'ไอดี LINE ใช้ได้แค่ตัวอังกฤษ ตัวเลข จุด ขีด และขีดล่าง'};if(id.length<4)return{hard:1,msg:'ไอดี LINE สั้นไป ต้องมีอย่างน้อย 4 ตัว'};if(id.length>20)return{hard:1,msg:'ไอดี LINE ยาวเกิน 20 ตัว'};return null}
  if(kind==='email'){var em=mailErr(val);if(em)return em}
  if(kind==='url'&&!/^(https?:\/\/)?[^\s.\/]+\.[^\s]{2,}/i.test(val)&&!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(val))/* ไฟล์ที่อัปโหลดตอน dev อยู่ที่ localhost:9000 (MinIO) ก็ถือว่าใช้ได้ */return{hard:1,msg:dom?'ลิงก์ยังไม่ครบ เช่น '+dom+'/ชื่อของคุณ':VMSG.url};
  if(kind==='year'&&!(/^\d{4}$/.test(val)&&+val>=1950&&+val<=YEAR+5))return{hard:1,msg:VMSG.year};
  if(kind==='gpa'&&!(/^\d(\.\d{1,2})?$/.test(val)&&+val<=4))return{hard:1,msg:'ใส่เกรดเฉลี่ย 0.00–4.00 เช่น 3.52'};
  if(kind==='url'&&dom&&val.toLowerCase().indexOf(dom)<0)return{hard:0,msg:'ลิงก์นี้ไม่มี '+dom+' ตรวจอีกครั้งว่าเลือกช่องทางถูก'};
  if(kind==='url'&&dom&&new RegExp(dom.replace(/\./g,'\\.')+'/?(in/|@)?(ชื่อ)?$','i').test(val.replace(/^https?:\/\/(www\.)?/i,'')))return{hard:1,msg:'ยังไม่มีชื่อบัญชีต่อท้าย เช่น '+dom+'/ชื่อของคุณ'};
  if(max&&val.length>max)return{hard:0,msg:'ยาวเกิน '+max+' ตัวอักษร ('+val.length+') บนเว็บอาจตัดบรรทัดแปลกๆ ลองย่อให้สั้นลงหน่อย'};return null}
function markErr(inp,live){var fl=inp.closest('.fld');if(!fl)return;var e=vCheck(inp.dataset.val,+inp.dataset.max||0,inp.value,inp.dataset.dom),old=fl.querySelector(':scope>.err-msg');if(!e&&inp.hasAttribute('data-need')&&!inp.value.trim()&&!(live&&!fl.classList.contains('err'))&&!(LKNEW&&get(D,String(inp.dataset.k).replace(/\.url$/,''))===LKNEW))e={hard:0,msg:NEEDMSG};
  if(e&&e.hard&&live&&!fl.classList.contains('err'))e=null;
  fl.classList.toggle('err',!!e);if(e){inp.setAttribute('aria-invalid','true');inp.toggleAttribute('data-hard',!!e.hard)}else{inp.removeAttribute('aria-invalid');inp.removeAttribute('data-hard')}
  var id=inp.id+'-e';if(e){if(!old){old=document.createElement('span');old.className='err-msg';old.id=id;fl.appendChild(old)}old.innerHTML='<span class="ms" aria-hidden="true">error</span><span>'+esc(e.msg)+'</span>';inp.setAttribute('aria-describedby',id)}else if(old){old.remove();inp.removeAttribute('aria-describedby')}}
function checkAll(){document.querySelectorAll('[data-val],[data-max]').forEach(function(i){if(i!==document.activeElement)markErr(i,false);else markErr(i,true)})}
function hardErrs(box){return box?box.querySelectorAll('[aria-invalid="true"][data-hard]').length:0}
function clrBtn(label){return '<button type="button" class="clr" data-clr tabindex="-1" aria-label="ล้าง'+esc(label)+'"><span class="ms" aria-hidden="true">close</span></button>'}
function fld(label,path,o){o=o||{};var id=fid(),v=get(D,path);v=v==null?'':v;if(Array.isArray(v))v=v.map(function(x){return Array.isArray(x)?x.join(' | '):x}).join('\n');o.v=v;o.path=path;var inp,has=v!==''?' has':'';
  var ai=o.ai?' has-ai':'',aib=o.ai?aiIn(o.ai,path,label):'';
  if(o.area)inp=(o.rt?rtBar(id):'')+'<span class="inw ta'+has+ai+'"><textarea class="in" id="'+id+'" data-k="'+path+'"'+(o.rt?' data-rt':'')+(o.lines?' data-lines':'')+(o.pairs?' data-pairs':'')+(o.max?' data-max="'+o.max+'"':'')+' rows="'+(o.rows||3)+'" placeholder="'+esc(o.ph||'')+'">'+esc(v)+'</textarea>'+aib+clrBtn(label)+'</span>';
  else if(o.opts)inp=dselBtn(id,path,o.opts,v,o);
  else inp='<span class="inw'+has+ai+'"><input class="in" id="'+id+'" data-k="'+path+'" value="'+esc(v)+'" type="'+(o.type||'text')+'"'+(o.num?' data-num inputmode="numeric" maxlength="4" pattern="[0-9]*"':'')+(o.sug?' data-sug="'+o.sug+'" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="'+id+'-l"':'')+(o.type==='email'||o.type==='url'?' data-val="'+o.type+'"':o.num?' data-val="year"':o.gpa?' data-val="gpa" inputmode="decimal" maxlength="4"':'')+(o.max?' data-max="'+o.max+'"':'')+' placeholder="'+esc(o.ph||'')+'" autocomplete="off">'+aib+clrBtn(label)+'</span>';
  return '<div class="fld"'+(o.hl?' data-hl="'+o.hl+'"':'')+'>'+lab(id,label,o)+inp+(o.hint?'<span class="hint">'+o.hint+'</span>':'')+'</div>'}
/* จัดรูปแบบข้อความ (ย่อหน้า/กล่องเน้น): เก็บเป็นเครื่องหมายสั้นๆ **หนา** *เอียง* ++ขีดเส้นใต้++ ==ไฮไลต์== [ข้อความ](ลิงก์) · หน้าเว็บแปลงเป็นรูปแบบจริง */
var RT=[['b','format_bold','ตัวหนา','⌘B','**','**'],['i','format_italic','ตัวเอียง','⌘I','*','*'],['u','format_underlined','ขีดเส้นใต้','⌘U','++','++'],['h','ink_highlighter','ไฮไลต์','⌘⇧H','==','=='],['a','link','ใส่ลิงก์','⌘K','[','](https://)']];
function rtBar(id){return '<div class="rt-bar" role="toolbar" aria-label="จัดรูปแบบข้อความ" aria-controls="'+id+'">'+RT.map(function(r){return '<button type="button" class="btn ghost icon sm" data-rt="'+r[0]+'" data-for="'+id+'" aria-pressed="false" aria-label="'+r[2]+'" title="'+r[2]+' ('+r[3]+')"><span class="ms" aria-hidden="true">'+r[1]+'</span></button>'}).join('')+'<span class="rt-tip">ครอบข้อความแล้วกดปุ่ม</span></div>'}
function rtApply(ta,k){var r=RT.filter(function(x){return x[0]===k})[0];if(!r||!ta)return;var v=ta.value,s=ta.selectionStart,e=ta.selectionEnd,a=r[4],z=r[5],sel=v.slice(s,e);
  if(k!=='a'&&v.slice(s-a.length,s)===a&&v.slice(e,e+z.length)===z){ta.value=v.slice(0,s-a.length)+sel+v.slice(e+z.length);ta.setSelectionRange(s-a.length,e-a.length)}
  else if(k!=='a'&&sel.length>a.length+z.length-1&&sel.slice(0,a.length)===a&&sel.slice(-z.length)===z){ta.value=v.slice(0,s)+sel.slice(a.length,-z.length)+v.slice(e);ta.setSelectionRange(s,e-a.length-z.length)}
  else{var t=sel||(k==='a'?'ข้อความลิงก์':'');ta.value=v.slice(0,s)+a+t+z+v.slice(e);if(k==='a'){var u=s+a.length+t.length+2;ta.setSelectionRange(u,u+8)}else ta.setSelectionRange(s+a.length,s+a.length+t.length)}
  ta.focus();ta.dispatchEvent(new Event('input',{bubbles:true}))}
/* ---------- ช่องย่อหน้าแบบเห็นผลจริง ----------
   ค่าที่เก็บยังเป็นข้อความมีเครื่องหมายเหมือนเดิม (**หนา** *เอียง* ++ขีด++ ==ไฮไลต์== [ลิงก์](url)) หน้าเว็บและข้อมูลไม่ต้องเปลี่ยน
   rtHtml แปลงเครื่องหมายเป็น HTML ไว้โชว์ในช่อง · rtText แปลงกลับตอนพิมพ์ แล้วส่ง event input ที่ textarea ตัวเดิม ระบบบันทึกเดิมจึงทำงานต่อได้ */
function rtHtml(v){return esc(v||'').replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g,'<a href="$2">$1</a>').replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/\*([^*\n]+)\*/g,'<i>$1</i>').replace(/\+\+([^+\n]+)\+\+/g,'<u>$1</u>').replace(/==([^=\n]+)==/g,'<mark>$1</mark>').replace(/\n/g,'<br>')}
function rtText(el){var w=function(n){if(n.nodeType===3)return n.nodeValue.replace(/​/g,'');if(n.nodeType!==1)return '';var t=n.tagName,c=[].map.call(n.childNodes,w).join('');if(t==='BR')return '\n';var st=n.style||{},wrap=function(a,x,z){return x.split('\n').map(function(l){var m=l.match(/^(\s*)(.*?)(\s*)$/);return m[2]?m[1]+a+m[2]+z+m[3]:l}).join('\n')};
    if(t==='B'||t==='STRONG'||(t==='SPAN'&&/bold|[6-9]00/.test(st.fontWeight)))c=wrap('**',c,'**');if(t==='I'||t==='EM'||(t==='SPAN'&&st.fontStyle==='italic'))c=wrap('*',c,'*');if(t==='U'||(t==='SPAN'&&/underline/.test(st.textDecoration||'')))c=wrap('++',c,'++');if(t==='MARK')c=wrap('==',c,'==');
    if(t==='A'){var h=n.getAttribute('href')||'';c=c.trim()&&h?'['+c.trim().replace(/\n/g,' ')+']('+h+')':c}if(t==='DIV'||t==='P')c='\n'+c;return c};
  var o=[].map.call(el.childNodes,w).join('');if(o.charAt(0)==='\n'&&el.firstChild&&/^(DIV|P)$/.test(el.firstChild.tagName||''))o=o.slice(1);return o.replace(/\n$/,'')}
function rtMount(ta){if(ta._rt||!ta.matches||!ta.matches('textarea[data-rt]'))return;var ed=document.createElement('div');ed.className='in rt-ed';ed.contentEditable='true';ed.setAttribute('role','textbox');ed.setAttribute('aria-multiline','true');ed.setAttribute('data-ph',ta.placeholder||'');
  var lab=document.querySelector('label[for="'+ta.id+'"]');if(lab){if(!lab.id)lab.id=ta.id+'L';ed.setAttribute('aria-labelledby',lab.id)}ed.style.minHeight=Math.max(88,(+ta.rows||3)*26+20)+'px';ed.innerHTML=rtHtml(ta.value);
  ta._rt=ed;ed._ta=ta;ta.classList.add('rt-src');ta.tabIndex=-1;ta.setAttribute('aria-hidden','true');ta.parentNode.insertBefore(ed,ta);
  /* โค้ดส่วนอื่นตั้งค่า ta.value ตรงๆ (ปุ่มล้าง AI แก้จากตัวอย่าง) ช่องที่เห็นต้องตามด้วย */
  var d=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value');Object.defineProperty(ta,'value',{configurable:true,get:function(){return d.get.call(ta)},set:function(v){d.set.call(ta,v);if(!ta._rtBusy&&rtText(ed)!==v)ed.innerHTML=rtHtml(v)}});
  ta.addEventListener('focus',function(){ed.focus()})}
function rtSync(ed){var ta=ed._ta;if(!ta)return;if(!ed.textContent&&!ed.querySelector('br+br'))ed.innerHTML='';ta._rtBusy=1;ta.value=rtText(ed);ta._rtBusy=0;ta.dispatchEvent(new Event('input',{bubbles:true}))}
function rtIn(ed){var s=getSelection();return s.rangeCount&&ed.contains(s.anchorNode)?s:null}
function rtUp(n,tag,ed){while(n&&n!==ed){if(n.nodeType===1&&n.tagName===tag)return n;n=n.parentNode}return null}
function rtState(){var s=getSelection(),n=s.rangeCount?s.anchorNode:null,ed=n&&(n.nodeType===1?n:n.parentNode).closest('.rt-ed');[].forEach.call(document.querySelectorAll('.rt-bar button[data-rt]'),function(b){var ta=document.getElementById(b.dataset.for),on=false;if(ed&&ta&&ta._rt===ed){var k=b.dataset.rt;try{on=k==='b'?document.queryCommandState('bold'):k==='i'?document.queryCommandState('italic'):k==='u'?document.queryCommandState('underline'):k==='h'?!!rtUp(n,'MARK',ed):!!rtUp(n,'A',ed)}catch(x){}}b.setAttribute('aria-pressed',on)})}
function rtUnwrap(el){var p=el.parentNode;while(el.firstChild)p.insertBefore(el.firstChild,el);p.removeChild(el)}
function rtCmd(ed,k){ed.focus();var s=rtIn(ed);if(!s)return;
  if(k==='b'||k==='i'||k==='u'){document.execCommand('styleWithCSS',false,false);document.execCommand(k==='b'?'bold':k==='i'?'italic':'underline')}
  else if(k==='h'){var mk=rtUp(s.anchorNode,'MARK',ed);if(mk)rtUnwrap(mk);else if(!s.isCollapsed){var r=s.getRangeAt(0),m=document.createElement('mark');try{m.appendChild(r.extractContents());[].forEach.call(m.querySelectorAll('mark'),rtUnwrap);r.insertNode(m);s.selectAllChildren(m)}catch(x){}}else{toast('ครอบข้อความก่อน แล้วค่อยกดไฮไลต์');return}}
  else if(k==='a'){rtLink(ed);return}
  rtSync(ed);rtState()}
/* ใส่ลิงก์: กล่องเล็กใต้ช่อง ไม่ใช้ prompt ของเบราว์เซอร์ */
var RTL=null;function rtLinkX(){if(RTL){RTL.remove();RTL=null}}
function rtLink(ed){var s=rtIn(ed);if(!s)return;var a=rtUp(s.anchorNode,'A',ed);if(!a&&s.isCollapsed){toast('ครอบข้อความก่อน แล้วค่อยกดใส่ลิงก์');return}var rg=s.getRangeAt(0).cloneRange();rtLinkX();
  var el=document.createElement('div');el.className='tour lgp rt-lk';el.setAttribute('role','dialog');el.setAttribute('aria-label','ใส่ลิงก์');
  el.innerHTML='<label class="lab" for="rtLkU">ลิงก์ที่จะเปิด</label><input class="in sm" id="rtLkU" inputmode="url" autocomplete="off" placeholder="example.com" value="'+esc(a?a.getAttribute('href'):'')+'"><div class="tour-a">'+(a?'<button type="button" class="btn ghost sm" data-rtl="rm">เอาลิงก์ออก</button>':'<button type="button" class="btn ghost sm" data-rtl="x">ยกเลิก</button>')+'<span class="sp"></span><button type="button" class="btn filled sm" data-rtl="ok">ใส่ลิงก์</button></div>';
  document.body.appendChild(el);RTL=el;var r=ed.getBoundingClientRect(),w=el.offsetWidth;el.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+'px';el.style.top=Math.min(r.bottom+6,innerHeight-el.offsetHeight-8)+'px';var inp=el.querySelector('input');inp.focus();inp.select();
  var back=function(){ed.focus();var z=getSelection();z.removeAllRanges();z.addRange(rg)},ok=function(){var u=inp.value.trim();if(!u){inp.focus();return}if(!/^(https?:|mailto:|tel:)/i.test(u))u='https://'+u;rtLinkX();back();if(a)a.setAttribute('href',u);else{var l=document.createElement('a');l.setAttribute('href',u);try{l.appendChild(rg.extractContents());[].forEach.call(l.querySelectorAll('a'),rtUnwrap);rg.insertNode(l)}catch(x){}}rtSync(ed);rtState()};
  el.addEventListener('click',function(e){var b=e.target.closest('[data-rtl]');if(!b)return;if(b.dataset.rtl==='ok')ok();else{rtLinkX();back();if(b.dataset.rtl==='rm'&&a){rtUnwrap(a);rtSync(ed)}}});
  el.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();ok()}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();rtLinkX();back()}})}
document.addEventListener('mousedown',function(e){if(RTL&&!RTL.contains(e.target))rtLinkX()});
document.addEventListener('input',function(e){var t=e.target;if(t.classList&&t.classList.contains('rt-ed'))rtSync(t)});
document.addEventListener('focusin',function(e){var t=e.target;if(t.classList&&t.classList.contains('rt-ed')&&t._ta)t._ta.dispatchEvent(new FocusEvent('focusin',{bubbles:true}))});
document.addEventListener('focusout',function(e){var t=e.target;if(t.classList&&t.classList.contains('rt-ed')&&t._ta){t._ta.dispatchEvent(new FocusEvent('focusout',{bubbles:true}));t._ta.dispatchEvent(new Event('change',{bubbles:true}))}});
document.addEventListener('selectionchange',function(){if(document.querySelector('.rt-ed'))rtState()});
document.addEventListener('keydown',function(e){var t=e.target;if(!t.classList||!t.classList.contains('rt-ed'))return;if(e.key==='Enter'&&!e.isComposing){e.preventDefault();document.execCommand('insertLineBreak');return}if(!(e.metaKey||e.ctrlKey))return;var k=e.key.toLowerCase(),m=e.shiftKey?(k==='h'?'h':''):{b:'b',i:'i',u:'u',k:'a'}[k];if(m){e.preventDefault();rtCmd(t,m)}});
document.addEventListener('paste',function(e){var t=e.target.closest&&e.target.closest('.rt-ed');if(!t)return;e.preventDefault();document.execCommand('insertText',false,(e.clipboardData||window.clipboardData).getData('text/plain'))});
new MutationObserver(function(ms){ms.forEach(function(m){[].forEach.call(m.addedNodes,function(n){if(n.nodeType!==1)return;if(n.matches&&n.matches('textarea[data-rt]'))rtMount(n);[].forEach.call(n.querySelectorAll?n.querySelectorAll('textarea[data-rt]'):[],rtMount)})})}).observe(document.documentElement,{childList:true,subtree:true});
/* เฉพาะปุ่มบนแถบจัดรูปแบบ (button[data-rt]) · ช่องข้อความเองก็มี data-rt จึงต้องไม่โดนกันคลิก ไม่งั้นกดเมาส์ในช่องแล้วเคอร์เซอร์ไม่เข้า ครอบข้อความไม่ได้ */
document.addEventListener('mousedown',function(e){if(e.target.closest&&e.target.closest('button[data-rt]'))e.preventDefault()});
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button[data-rt]');if(!b)return;var ta=document.getElementById(b.dataset.for);if(ta&&ta._rt)rtCmd(ta._rt,b.dataset.rt);else rtApply(ta,b.dataset.rt)});
document.addEventListener('keydown',function(e){var t=e.target;if(!(e.metaKey||e.ctrlKey)||!t.matches||!t.matches('textarea[data-rt]'))return;var k=e.key.toLowerCase(),m=e.shiftKey?(k==='h'?'h':''):{b:'b',i:'i',u:'u',k:'a'}[k];if(m){e.preventDefault();rtApply(t,m)}});
function sw(label,path,o){o=o||{};var id=fid(),on=o.val!==undefined?o.val:!!get(D,path);return '<label class="swr" for="'+id+'"><span class="lab">'+esc(label)+(o.sub?'<small>'+esc(o.sub)+'</small>':'')+'</span><input type="checkbox" role="switch" id="'+id+'" '+(o.data||'data-k="'+path+'" data-bool')+(on?' checked':'')+'><span class="trk" aria-hidden="true"><i></i></span></label>'}
function cbx(label,path){var id=fid();return '<label class="cbr" for="'+id+'"><input type="checkbox" class="cb" id="'+id+'" data-k="'+path+'" data-bool'+(get(D,path)?' checked':'')+'>'+esc(label)+'</label>'}
/* ชิป: ช่องค้นหา/พิมพ์ด้านบน + ชิปที่เลือกด้านล่าง (input chip ของระบบ บนพื้นแผง) */
function chips(label,path,o){o=o||{};var a=get(D,path)||[],id=fid();
  var q=o.sug?sugL(o.sug).filter(function(x){return a.indexOf(x)<0}).slice(0,o.quick||6):[];
  return '<div class="fld"'+(o.hl?' data-hl="'+o.hl+'"':'')+'><span class="lb'+(o.vh?' vh':'')+'"><label for="'+id+'">'+esc(label)+'</label>'+(o.opt?'<span class="opt">ไม่บังคับ</span>':'')+(o.tip?info(o.tip):'')+'</span>'+
   '<span class="inw'+(o.ai?' has-ai':'')+'" data-chips="'+path+'"'+(o.sug==='skill'?' data-remember':'')+'><input class="in" id="'+id+'" placeholder="'+esc(o.ph||(o.sug?'ค้นหา หรือพิมพ์แล้วกด Enter':'พิมพ์แล้วกด Enter'))+'" autocomplete="off"'+(o.sug?' data-sug="'+o.sug+'" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="'+id+'-l"':'')+'>'+(o.ai?aiIn(o.ai,path,label):'')+clrBtn('คำค้น')+'</span>'+
   (a.length?'<div class="ics" role="list" aria-label="'+esc(label)+'ที่เลือก">'+a.map(function(t,i){return '<span class="ic" role="listitem"><span>'+esc(t)+'</span><button type="button" class="x" data-chipdel="'+i+'" data-p="'+esc(path)+'" aria-label="เอา '+esc(t)+' ออก"><span class="ms" aria-hidden="true">close</span></button></span>'}).join('')+'</div>':'')+
   (q.length?'<div class="quick" role="group" aria-label="แนะนำ'+esc(label)+'">'+q.map(function(x){return '<button type="button" class="fc" data-quick="'+esc(path)+'" data-v="'+esc(x)+'"><span class="ms" aria-hidden="true">add</span>'+esc(x)+'</button>'}).join('')+'</div>':'')+(o.hint?'<span class="hint">'+esc(o.hint)+'</span>':'')+'</div>'}
/* ภาพ: ว่าง = กดกรอบเพื่ออัปโหลด · มีภาพ = กดดูใหญ่ + ปุ่มเปลี่ยน/ลบ */
function img(label,path,o){o=o||{};var v=get(D,path),cr=CROP[o.cls]&&!o.nocrop?' data-crop="'+o.cls+'"':'',up=' data-up="'+path+'" data-max="'+(o.max||1600)+'"'+(o.png?' data-png':'')+cr;
  var tip=(o.empty?o.empty+'\n':'')+'กดกรอบ หรือลากไฟล์มาวาง'+(cr?'\nเลือกแล้วซูมและเลื่อนจัดภาพได้':'')+'\nใช้ JPG PNG WebP หรือ SVG ได้';
  return '<div class="fld img-f"'+(o.hl?' data-hl="'+o.hl+'"':'')+'><span class="lb">'+esc(label)+(o.opt?'<span class="opt">ไม่บังคับ</span>':'')+info(tip)+'</span><div class="img">'+
   (v?'<button type="button" class="pv '+(o.cls||'')+'" data-img style="background-image:url(\''+v+'\')" data-zoom="'+esc(path)+'" aria-label="ดู'+esc(label)+'ขนาดใหญ่"></button><span class="side"><span class="bt"><button type="button" class="btn outlined sm"'+up+'>เปลี่ยนภาพ</button>'+(cr&&!/^data:image\/svg/.test(v)?'<button type="button" class="btn ghost sm" data-recrop="'+path+'"'+cr+'>ปรับ</button>':'')+'<button type="button" class="btn ghost sm" data-imgdel="'+path+'">ลบ</button></span></span>'
     :'<button type="button" class="pv '+(o.cls||'')+'"'+up+' aria-label="อัปโหลด'+esc(label)+' (กด หรือลากไฟล์มาวาง)"><span class="ms" aria-hidden="true">add_photo_alternate</span>'+(o.cls==='round'||o.cls==='logo'||o.cls==='sq'?'':'<span>อัปโหลด</span>')+'</button>')+
   '</div>'+(o.hint?'<span class="hint">'+esc(o.hint)+'</span>':'')+'</div>'}
function dur(p){var c=get(D,p)||{},id=fid(),n=c.timeN==null?'':c.timeN;return '<div class="fld"><span class="lb"><label for="'+id+'">ระยะเวลา</label><span class="opt">ไม่บังคับ</span><span class="vh" id="'+id+'u">หน่วยเวลา</span></span><div class="dur"><input class="in dur-n" id="'+id+'" data-k="'+p+'.timeN" data-num inputmode="numeric" pattern="[0-9]*" maxlength="3" value="'+esc(n)+'" placeholder="'+esc(c.timeN===undefined&&c.time?c.time:'8')+'" autocomplete="off">'+dselBtn(id+'s',p+'.timeU',[['วัน','วัน'],['สัปดาห์','สัปดาห์'],['เดือน','เดือน'],['ปี','ปี']],c.timeU||'สัปดาห์',{lab:id+'u'})+'</div></div>'}
function lines(label,path,o){o=o||{};var a=get(D,path)||[],id=fid();
  return '<div class="fld lns-f"><span class="lb"><label for="'+id+'">'+esc(label)+'</label>'+(o.opt?'<span class="opt">ไม่บังคับ</span>':'')+(o.tip?info(o.tip):'')+'</span>'+
   (a.length?'<ol class="lns" data-list="'+path+'" aria-label="'+esc(label)+'">'+a.map(function(t,i){return '<li data-i="'+i+'">'+hdl('ข้อ '+(i+1))+'<span class="inw"><input class="in sm" data-k="'+path+'.'+i+'" data-ln="'+path+'" data-n="'+i+'" value="'+esc(t)+'" aria-label="'+esc(label)+' ข้อ '+(i+1)+'" autocomplete="off"></span><button type="button" class="btn ghost icon sm" data-lndel="'+path+'" data-i="'+i+'" aria-label="ลบข้อ '+(i+1)+'"><span class="ms" aria-hidden="true">close</span></button></li>'}).join('')+'</ol>':'')+
   '<span class="inw'+(o.ai?' has-ai':'')+'"><input class="in sm" id="'+id+'" data-lnadd="'+path+'" placeholder="'+esc(o.ph||'พิมพ์แล้วกด Enter เพื่อเพิ่มข้อ')+'" autocomplete="off">'+(o.ai?aiIn(o.ai,path,label):'')+clrBtn('ข้อความ')+'</span>'+(o.hint?'<span class="hint">'+esc(o.hint)+'</span>':'')+'</div>'}
function yearIn(path,v,lab,ph){var id=fid();return '<span class="inw'+(v?' has':'')+'"><input class="in" id="'+id+'" data-k="'+path+'" data-num data-val="year" data-sug="year" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="'+id+'-l" inputmode="numeric" maxlength="4" pattern="[0-9]*" value="'+esc(v||'')+'" placeholder="'+esc(ph||'ปี ค.ศ.')+'" aria-label="'+esc(lab)+'" autocomplete="off">'+clrBtn(lab)+'</span>'}
var MONO=[['','ไม่ระบุเดือน']].concat(MONTHS_TH.map(function(n,i){return[String(i+1),n]}));
function period(p,o){o=o||{};var x=get(D,p)||{},row=function(k,lab){var id=fid(),v=x[k]||{};return '<div class="per-r"><span class="per-l" id="'+id+'">'+lab+'</span>'+dselBtn(id+'m',p+'.'+k+'.m',MONO,v.m||'',{lab:id})+yearIn(p+'.'+k+'.y',v.y,'ปีที่'+lab)+'</div>'};
  return '<div class="fld per" role="group" aria-labelledby="'+(o.id||'perL')+'"><span class="lb"><span id="'+(o.id||'perL')+'">ช่วงเวลา</span>'+info('เดือนไม่บังคับ\nติ๊ก “'+(o.now||'ยังทำอยู่')+'” ถ้ายังไม่จบ\nหน้าเว็บขึ้นเป็น เช่น “มี.ค. 2024 – ปัจจุบัน”')+'</span>'+row('from','เริ่ม')+(x.now?'':row('to','ถึง'))+cbx(o.now||'ยังทำอยู่ (ถึงปัจจุบัน)',p+'.now')+'</div>'}
function attach(label,path){var a=get(D,path)||[];return '<div class="fld"><span class="lb"><span>'+esc(label)+'</span><span class="opt">ไม่บังคับ</span>'+info('เช่น เกียรติบัตร ใบรับรอง หรือรูปกิจกรรม\nใช้ PDF หรือภาพ ไฟล์ละไม่เกิน 2 MB\nคนดูกดดาวน์โหลดได้จากหน้าเว็บ')+'</span>'+
  (a.length?'<ul class="att">'+a.map(function(f,i){return '<li><span class="ms" aria-hidden="true">'+(/^data:image/.test(f.src)?'image':'description')+'</span><span class="n">'+esc(f.name)+'</span><button type="button" class="btn ghost icon sm" data-attdel="'+path+'" data-i="'+i+'" aria-label="ลบ '+esc(f.name)+'"><span class="ms" aria-hidden="true">delete</span></button></li>'}).join('')+'</ul>':'')+
  '<button type="button" class="btn outlined sm" data-attadd="'+path+'"><span class="ms" aria-hidden="true">attach_file</span>แนบไฟล์</button></div>'}
function head(t,sub,back,act){return (back?'<button type="button" class="btn ghost sm ed-back" data-back><span class="ms" aria-hidden="true">arrow_back</span>'+esc(back)+'</button>':'')+'<div class="ed-h"><h2 id="edH" tabindex="-1">'+esc(t)+'</h2>'+(act||'')+'</div>'+(sub?'<p class="ed-sub">'+esc(sub)+'</p>':'')}
function grp(t,inner,o){o=o||{};return '<div class="grp"><div class="grp-h"><h3>'+esc(t)+(o.tip?info(o.tip):'')+(o.opt?'<span class="opt">ไม่บังคับ</span>':'')+'</h3></div>'+(o.d?'<p class="grp-d">'+esc(o.d)+'</p>':'')+inner+'</div>'}
function hdl(t){return '<button type="button" class="btn ghost icon sm hdl" data-drag aria-label="ย้าย '+esc(t)+' · ลาก หรือกดลูกศรขึ้นลง"><span class="ms" aria-hidden="true">drag_indicator</span></button>'}
/* รายการ: ลากที่จับเพื่อเรียง (หรือโฟกัสที่จับแล้วกด ↑↓) · ลบ = ถามยืนยัน */
function list(path,rows,o){var a=get(D,path)||[],man=o.okey?true:o.manual!==false,show=o.order?o.order(a.slice()):a;
  var EMPTY={works:['ยังไม่มีผลงาน','เริ่มจากงานที่ภูมิใจที่สุด 1 ชิ้นก่อน ที่เหลือค่อยเติม'],process:['ยังไม่มีขั้นตอน','ใส่ 3–5 ขั้น หรือให้ AI เสนอจากด้านบน'],experience:['ยังไม่มีประวัติงาน','ใส่งานล่าสุดก่อน ระบบนับปีประสบการณ์ให้เอง'],education:['ยังไม่มีการศึกษา','ไม่ใส่ก็ได้ ส่วนนี้จะไม่ขึ้นบนเว็บ'],'contact.links':['ยังไม่มีช่องทางอื่น','เช่น LinkedIn หรือ Behance มีแค่อีเมลก็พอแล้ว']}[path];
  if(!a.length&&EMPTY)return '<div class="es-box"><div class="es sm"><p class="es-t">'+EMPTY[0]+'</p><p class="es-d">'+EMPTY[1]+'</p><div class="es-a"><button type="button" class="btn filled" data-add="'+path+'"><span class="ms" aria-hidden="true">add</span>'+esc(o.add)+'</button>'+(o.extra||'')+'</div></div></div>';
  return '<ul class="lst" aria-label="'+esc(o.label)+'" data-list="'+path+'" data-both'+(o.okey&&o.manual===false?' data-okey="'+o.okey+'"':'')+'>'+show.map(function(x,n){var i=a.indexOf(x),r=rows(ALT()?localize(x):x,n),u=U(path,x.id),dt=dirty(u),isNew=uRead(S,u)===undefined,t=r.t||'';
  var ne=ERR.filter(function(e){return e.sub&&e.sub.id===x.id}).length;
  return '<li data-i="'+i+'" data-id="'+x.id+'">'+(man?hdl(t||o.noun):'')+(r.th!==undefined?'<span class="th"'+(r.th?' data-img style="background-image:url(\''+r.th+'\')"':'')+' aria-hidden="true"></span>':'')+
   '<button type="button" class="open" data-open="'+path+'" data-id="'+x.id+'"><b>'+(dt?'<span class="dirt" aria-hidden="true"></span>':'')+(r.no?'<span class="no">'+r.no+'</span>':'')+'<span class="t'+(t?'':' empty')+'">'+esc(t||'(ยังไม่มีชื่อ)')+'</span></b>'+(ne?'<span class="row-err"><span class="ms" aria-hidden="true">error</span>มี '+ne+' จุดต้องแก้</span>':r.s||dt?'<span>'+(dt?(isNew?'ใหม่ ยังไม่บันทึก':'ยังไม่บันทึก')+(r.s?' · ':''):'')+esc(r.s||'')+'</span>':'')+'</button>'+
   '<span class="tools">'+(o.pin?'<button type="button" class="btn ghost icon" data-pin="'+x.id+'" aria-pressed="'+!!x.pinned+'" aria-label="ปักหมุด '+esc(t||o.noun)+' ไว้บนสุด"><span class="ms" aria-hidden="true">keep</span></button>':'')+'<button type="button" class="btn ghost icon" data-del="'+path+'" data-id="'+x.id+'" aria-label="ลบ '+esc(t||o.noun)+'"><span class="ms" aria-hidden="true">delete</span></button></span></li>'}).join('')+'</ul>'+
  '<div class="lst-act"><button type="button" class="btn outlined add-btn" data-add="'+path+'"'+(o.max&&a.length>=o.max?' disabled':'')+'><span class="ms" aria-hidden="true">add</span>'+esc(o.add)+(o.max&&a.length>=o.max?' (ครบ '+o.max+')':'')+'</button>'+(o.extra||'')+'</div>'}
var STATUS=[['open','Open to work'],['freelance','Open to freelance'],['both','Open to work + freelance'],['closed','Not available']];
/* บล็อก: [type, ชื่อ, ไอคอน, กลุ่ม, คำอธิบาย] */
var BLK=[['p','ย่อหน้า','notes','ข้อความ','ข้อความเล่าเรื่อง ใส่ตัวหนา ตัวเอียง ขีดเส้นใต้ ไฮไลต์ และลิงก์ได้'],['h','หัวข้อย่อย','title','ข้อความ','หัวข้อเล็กแบ่งเนื้อหาในบท'],['quote','คำพูดผู้ใช้','format_quote','ข้อความ','คำพูดจริงจากการสัมภาษณ์หรือทดสอบ'],['callout','กล่องเน้น','lightbulb','ข้อความ','ข้อสรุป หรือสิ่งที่ตัดทิ้ง ที่อยากให้คนอ่านเห็นชัด'],
 ['image','ภาพเดียว','image','ภาพและวิดีโอ','ภาพใหญ่เต็มความกว้าง กดขยายดูได้ หรือใส่ลิงก์ให้กดไปหน้าอื่น'],['gallery','หลายภาพ (กริด)','grid_view','ภาพและวิดีโอ','หน้าจอหลายหน้า เช่น prototype ทั้ง flow'],['ba','ภาพก่อน / หลัง','compare','ภาพและวิดีโอ','เลื่อนเทียบหน้าจอเดิมกับหน้าจอใหม่'],['video','วิดีโอ','play_circle','ภาพและวิดีโอ','ลิงก์ YouTube / Vimeo หรือไฟล์ MP4 สั้นๆ'],
 ['steps','ขั้นตอน','timeline','ข้อมูล','ลำดับสิ่งที่ทำ: ชื่อขั้น + คำอธิบาย'],['stats','ตัวเลขผลลัพธ์','monitoring','ข้อมูล','ตัวเลขที่เกิดขึ้นจริง + ความหมาย'],['table','ตารางเปรียบเทียบ','table_chart','ข้อมูล','เทียบคุณสมบัติกับคู่แข่งหรือทางเลือกอื่น เป็นข้อมูลจริง ไม่ใช่ภาพ'],['persona','User persona','person','ข้อมูล','ตัวแทนผู้ใช้: ชื่อ บทบาท ลักษณะ คำพูด เป้าหมาย ปัญหา'],['flow','User flow','account_tree','ข้อมูล','ขั้นตอนที่ผู้ใช้ทำ แบ่งตามช่องทาง เช่น ใน LINE · ในเว็บแอป'],['prio','จัดลำดับฟีเจอร์','grid_view','ข้อมูล','ฟีเจอร์ 4 ช่องตามผลต่อผู้ใช้กับแรงที่ใช้ พร้อมเหตุผล'],['type','ตัวอักษร (Typography)','text_fields','ข้อมูล','ฟอนต์และขนาดตัวอักษร แสดงด้วยฟอนต์จริง'],['palette','ชุดสี (Colors)','palette','ข้อมูล','สีแต่ละกลุ่มไล่เฉดเป็นแถบเดียว'],['icons','ชุดไอคอน','interests','ข้อมูล','ไอคอนทั้งหมดที่ใช้ในงาน พร้อมจำนวน'],['tflow','Design token flow','conversion_path','ข้อมูล','ขั้นตอนจากดีไซน์ถึงโค้ด ข้างละขั้นมีภาพประกอบสั้นๆ'],['deliv','สิ่งที่ส่งมอบ','inventory_2','ข้อมูล','งานที่ส่งมอบพร้อมจำนวน แบบรายการหรือการ์ดมีรูป'],['journey','User journey map','route','ข้อมูล','เส้นทางผู้ใช้ทีละขั้น: สิ่งที่ทำ ความรู้สึก ปัญหา โอกาส · มีแบบก่อน/หลัง'],['out','สิ่งที่ส่งมอบ','inventory_2','ข้อมูล','รายการชิ้นงานที่ได้ เช่น Wireframe, Prototype มีหัวข้อกำกับ'],['links','ลิงก์','link','ข้อมูล','Figma · GitHub · เว็บที่ใช้งานจริง'],
 ['ai','AI ทำ / คนทำ','smart_toy','งานที่ใช้ AI','แบ่งให้เห็นว่าส่วนไหน AI ช่วย ส่วนไหนคุณทำเอง'],['prompt','Prompt ที่ใช้','terminal','งานที่ใช้ AI','คำสั่งที่พิมพ์ให้ AI จริง คนอ่านกดคัดลอกได้'],
 ['hr','เส้นคั่น','horizontal_rule','อื่นๆ','เส้นบางๆ แบ่งช่วงเนื้อหา'],['tbd','โน้ตกันลืม','sticky_note_2','อื่นๆ','โน้ตเตือนตัวเองว่ายังต้องเติมอะไร คนดูเว็บจะไม่เห็น']];
function newBlk(t,hint){var b={type:t};if(t==='p'||t==='tbd'||t==='h')b.text='';if(t==='quote'){b.text='';b.by=''}if(t==='callout'||t==='prompt'){b.title='';b.text=''}if(t==='image'||t==='video'){b.src='';b.cap=''}if(t==='image'){b.href='';b.click='zoom'}if(t==='gallery'){b.items=[];b.cols=3;b.cap=''}if(t==='ba'){b.before=null;b.after=null}if(t==='out'){b.title='';b.items=[]}if(t==='steps'||t==='stats')b.items=[['','']];if(t==='persona'){b.emoji='🙂';b.name='';b.role='';b.traits=[];b.quote='';b.facts=[['','']];b.goals='';b.pains='';b.behav='';b.note=''}if(t==='journey'){b.emoji='🙂';b.name='';b.scenario='';b.asis={label:'As-is',expectT:'Expectations',expect:'',lanes:'Actions;Emotions;Pain points;Opportunities',stages:[['','','','','','']]};b.tobe={label:'To-be',expectT:'Expectations met',expect:'',lanes:'Actions;Emotions;How it helps',stages:[]}}if(t==='flow'){b.title='';b.sub='';b.note='';b.lanes=[['','']];b.steps=[['','','1','','']]}if(t==='prio'){b.items=[['','1','✓','']];b.whyT='';b.why='';b.crit=''}if(t==='type'){b.font='';b.grad='';b.note='';b.chars='';b.sample='';b.rows=[['','','16','400','']]}if(t==='palette'){b.title='';b.sub='';b.groups=[['','','']]}if(t==='icons'){b.names='';b.unit='';b.note=''}if(t==='deliv'){b.style='';b.items=[['','','','','']]}if(t==='tflow'){b.acc='';b.steps=[['','','','','','','']]}if(t==='table'){b.head='Feature';b.cols=[['',''],['','']];b.rows=[['','','','']];b.hi='0'}if(t==='links')b.items=[['open_in_new','','','']];if(t==='ai')b.rows=[['AI ทำ',''],['คนทำ','']];if(hint)b.hint=hint;return b}
function blkEmpty(b){var e=function(v){return v==null||v===''||(Array.isArray(v)&&v.every(e))||(typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(function(k){return e(v[k])}))};var c=JSON.parse(J(b));delete c.type;delete c.hint;delete c.cols;delete c.click;if(b.type==='ai')c.rows=(c.rows||[]).map(function(r){return r.slice(1)});if(b.type==='links')c.items=(c.items||[]).map(function(r){return [r[1],r[3]]});return b.type==='tbd'||e(c)}
/* ภาพร่างคร่าวๆ ของบล็อก (ใช้ในตัวอย่างตอนชี้เมนู) */
function wf(t){return '<span class="wf wf-'+t+'" aria-hidden="true">'+({gallery:'<i></i><i></i><i></i>',stats:'<i></i><i></i><i></i>',steps:'<i></i><i></i><i></i>',ba:'<i></i><i></i>',out:'<i></i><i></i><i></i>',links:'<i></i><i></i>',ai:'<i></i><i></i>',p:'<i></i><i></i><i></i>',tbd:'<i></i>'}[t]||'<i></i>')+'</span>'}
var BNAME={};BLK.forEach(function(b){BNAME[b[0]]=b});
function newCase(title){var c={title:title||'',sum:'',cat:'',tags:[],role:'',scope:[],time:'',team:'',real:false,teaser:{problem:'',solution:'',result:'',before:null,after:null},chapters:tplChapters(simple()?'short':'basic')};if(simple())c.lite=true;c.real=!D.sample;return c}
/* ปักหมุดได้สูงสุด 5 ชิ้น: งานที่ปักขึ้นก่อนและเป็นปกในวงผลงานตอนเปิดพอร์ต (เจ้าของเคาะ ธ.ค. 2026) */
var PIN_MAX=5,PIN_MSG='ปักหมุดได้สูงสุด 5 ชิ้น เลิกปักชิ้นอื่นก่อน';
function pinFull(id){return (D.works||[]).filter(function(w){return w.pinned&&w.id!==id}).length>=PIN_MAX}
var NEW={works:function(){var cid=nid('c');D.cases[cid]=newCase();return{id:nid('w'),title:'',cat:'',year:YEAR,wip:false,pinned:false,tags:[],cover:null,caseIds:[cid]}},
 process:function(){return{id:nid('p'),title:'',summary:'',detail:'',outputs:[]}},
 experience:function(){return{id:nid('e'),from:{y:YEAR,m:null},to:null,now:true,title:'',org:'',logo:null,type:'งานประจำ',points:[],skills:[],related:null}},
 education:function(){return{id:nid('d'),from:{y:null,m:null},to:null,now:false,level:'ปริญญาตรี',major:'',degree:'',org:'',logo:null,honors:'',faculty:'',gpa:'',highlights:[],skills:[],activities:[],files:[]}},
 'contact.links':function(){return{id:nid('l'),label:'',icon:'link',url:''}}};
var NOUN={works:'ผลงาน',process:'ขั้นตอน',experience:'งาน',education:'การศึกษา','contact.links':'ช่องทาง'};
var yr=function(x){return +x.start||+((String(x.period||'').match(/\d{4}/)||[])[0])||0};
function sorter(mode){return function(a){return mode==='manual'?a:a.sort(function(x,y){return mode==='asc'?yr(x)-yr(y):yr(y)-yr(x)})}}
function ordSel(key,label){var v=D.order[key]||'auto';return sortBtn(key,{auto:'ใหม่สุดก่อน',asc:'เก่าสุดก่อน',manual:'เรียงเอง (ลากได้)'}[v],'ลำดับ'+label+'บนหน้าเว็บ')}
function sortBtn(key,cur,aria){return '<button type="button" class="btn ghost sm sortb" data-menu="order:'+key+'" aria-haspopup="listbox" aria-expanded="false" aria-label="'+esc(aria)+': '+esc(cur)+'">ลำดับบนเว็บ: '+esc(cur)+'<span class="ms" aria-hidden="true">expand_more</span></button>'}

/* ---------- หน้าฟอร์ม ---------- */
var TABS=[['profile','โปรไฟล์','person'],['works','ผลงาน','work'],['process','วิธีทำงาน','route'],['exp','ประวัติ','history_edu'],['contact','ติดต่อ','mail'],['footer','ท้ายเว็บ','dock_to_bottom'],['look','หน้าตา','palette']];
var view={tab:'profile',sub:null},side=null;
function sampleNote(){return ''}
function sampleNote0(){return D.sample?'<p class="hint sample-n">ที่เห็นอยู่เป็นพอร์ตตัวอย่างให้ดูแนว ยังไม่ใช่ของคุณ และเผยแพร่ไม่ได้ <button type="button" class="btn text sm btn-inline" data-act="mine">เริ่มทำของฉัน</button></p>':''}
function aiUsed(){return !!LS.get('pf-ai-used')}
var laterNow=false;function ownData(){var P=D.profile||{};return !D.sample&&!!(P.name||P.role||(D.works||[]).length||(D.experience||[]).length)}
/* กล่อง AI บนแท็บโปรไฟล์: อยู่จนกว่า 3 ขั้นแรก (ชื่อและตำแหน่ง · ผลงาน · ช่องทางติดต่อ) จะครบ หรือผู้ใช้กด “ไว้ทีหลัง” · เดิมหายทันทีที่มีชื่อ คนที่เลือกกรอกเองเลยไม่เห็นทางลัดนี้อีก */
function startCard(){var st3=steps();if(D.sample||laterNow||LS.get('pf-imp-later')||(st3[0].ok&&st3[1].ok&&st3[2].ok))return '';return '<div class="imp"><h3><span class="ms" aria-hidden="true">auto_awesome</span>เริ่มเร็วด้วย AI</h3><p>ส่ง Resume ไฟล์ผลงาน หรือเล่าให้ฟัง ก็ได้ AI จะแยกใส่ให้ทุกแท็บ แล้วคุณค่อยเลือกว่าจะเก็บอะไร ไม่ใช้ก็กรอกเองด้านล่างได้เลย</p><div class="bt"><button type="button" class="btn filled sm" data-hub>เริ่มเลย</button><button type="button" class="btn ghost sm" data-later>ไว้ทีหลัง</button></div></div>'}
function impCard(t,d,b1,b2){if(aiUsed())return '<div class="imp mini"><span><span class="ms" aria-hidden="true">auto_awesome</span>ให้ AI ช่วยเติม</span><button type="button" class="btn outlined sm" '+b1[0]+'>'+esc(b1[1])+'</button><button type="button" class="btn outlined sm" '+b2[0]+'>'+esc(b2[1])+'</button></div>';return '<div class="imp"><h3><span class="ms" aria-hidden="true">auto_awesome</span>'+esc(t)+'</h3><p>'+esc(d)+'</p><div class="bt"><button type="button" class="btn outlined sm" '+b1[0]+'><span class="ms" aria-hidden="true">'+(b1[2]||'upload_file')+'</span>'+esc(b1[1])+'</button><button type="button" class="btn outlined sm" '+b2[0]+'><span class="ms" aria-hidden="true">chat</span>'+esc(b2[1])+'</button></div></div>'}
function featUI(fw){var F=D.featuredCases||[],tt=function(k){var w=(D.works||[]).filter(function(x){return (x.caseIds||[]).indexOf(k)>=0})[0],n=w?w.caseIds.indexOf(k):0,t=(D.cases[k]||{}).title;return ((w&&w.title)||t||'(ยังไม่มีชื่อ)')+(n>0?' · ตอน '+(n+1)+(t&&w&&t!==w.title?' '+t:''):'')},left=fw.filter(function(w){return F.indexOf(w.caseIds[0])<0});
  return (F.length?'<ol class="lst feat" data-list="featuredCases" data-feat aria-label="Case study เด่น">'+F.map(function(k,i){return '<li data-i="'+i+'">'+(F.length>1?hdl(tt(k)):'')+'<span class="feat-n">'+(i+1)+'</span><span class="feat-t">'+esc(tt(k))+'</span><button type="button" class="btn ghost icon" data-featdel="'+esc(k)+'" aria-label="เอา '+esc(tt(k))+' ออกจากหน้าแรก"><span class="ms" aria-hidden="true">close</span></button></li>'}).join('')+'</ol>':'<p class="hint hint-flush">ยังไม่ได้เลือก หน้าแรกจะไม่มีส่วนนี้</p>')+
   '<button type="button" class="btn outlined sm add-btn" data-menu="feat" aria-haspopup="listbox" aria-expanded="false"><span class="ms" aria-hidden="true">'+(F.length?'edit':'add')+'</span>'+(F.length?'เปลี่ยน ':'เลือก ')+'('+F.length+'/3)</button>'}
var CATWORDS=['Mobile app','Website','Web app','Dashboard','Design system','Branding','Research','UX/UI','Frontend','Game','Illustration','Motion','AR/VR','Service design','Hackathon'];
var WCSET={platform:['Mobile','Web','Desktop'],role:['UX/UI','Web dev','Branding','Research']};
function wcMode(){if(fpk().cats)return 'custom';var C=(D.workCats||[]).join('|');return D.workCatMode||(C===WCSET.platform.join('|')?'platform':C===WCSET.role.join('|')?'role':'custom')}
document.addEventListener('click',function(e){if(!(e.target.closest&&e.target.closest('[data-fullcase]')))return;D.setup=D.setup||{};D.setup.fullCase=true;D.sections['case']=true;persist();render();toast('เปลี่ยนเป็น Case study เต็มแล้ว แบ่งเป็นบทและหลายตอนได้')});
var WCOPEN=false;document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-wctoggle]');if(!b)return;WCOPEN=!WCOPEN;render();var n=document.querySelector(WCOPEN?'.wcats [data-wctoggle]':'[data-wctoggle]');n&&n.focus()});
function wcatsUI(){var C=D.workCats||[],md=wcMode(),n=function(c){return (D.works||[]).filter(function(w){return w.cat===c}).length};
  if(!WCOPEN)return '<div class="grp grp-sep wcats wc-min"><button type="button" class="btn outlined sm" data-wctoggle aria-expanded="false"><span class="ms" aria-hidden="true">tune</span>จัดการหมวด</button></div>';
  return '<div class="grp grp-sep wcats"><div class="grp-h"><h3>หมวดผลงาน'+info('ใช้แบบเดียวทั้งพอร์ต\nงาน 1 ชิ้นอยู่ได้ 1 หมวด\nบนเว็บจะเป็นแท็บให้กรอง\nรายละเอียดอื่นใส่เป็นแท็กแทน')+'</h3><button type="button" class="btn ghost sm" data-wctoggle aria-expanded="true">ซ่อน</button></div><p class="grp-d">'+(fpk().cats?'ตั้งชื่อหมวดเอง หรือกดเพิ่มจากคำที่ใช้บ่อย แล้วเลือกหมวดให้แต่ละงานในรายการด้านล่าง':'เลือกว่าจะแบ่งงานแบบไหน แล้วเลือกหมวดให้แต่ละงานได้ในรายการด้านล่างนี้เลย')+'</p>'+
   (fpk().cats?'':'<div class="seg wc-seg" role="radiogroup" aria-label="แบ่งหมวดแบบ"><button type="button" role="radio" data-wmode="platform" aria-checked="'+(md==='platform')+'">ตามแพลตฟอร์ม</button><button type="button" role="radio" data-wmode="role" aria-checked="'+(md==='role')+'">ตามสายงาน</button><button type="button" role="radio" data-wmode="custom" aria-checked="'+(md==='custom')+'">ตั้งเอง</button></div>')+
   (C.length?'<div class="ics" role="list" aria-label="หมวดผลงาน">'+C.map(function(c){var k=n(c);return '<span class="ic wc-ic'+(md==='custom'?'':' ro')+'" role="listitem"><span>'+esc(c)+'</span><span class="wc-n'+(k?'':' z')+'" aria-label="'+k+' งาน">'+k+'</span>'+(md==='custom'?'<button type="button" class="x" data-wcatdel="'+esc(c)+'" aria-label="ลบหมวด '+esc(c)+'"><span class="ms" aria-hidden="true">close</span></button>':'')+'</span>'}).join('')+'</div>':'<p class="hint">ยังไม่มีหมวด หน้าเว็บจะไม่มีแท็บกรอง</p>')+
   (md==='custom'?'<span class="inw"><input class="in sm" data-wcatadd placeholder="พิมพ์ชื่อหมวด แล้วกด Enter" aria-label="เพิ่มหมวดผลงาน" autocomplete="off">'+clrBtn('หมวด')+'</span>'+
    (function(){var q=(fpk().cats||CATWORDS).filter(function(x){return C.indexOf(x)<0}).slice(0,6);return q.length?'<div class="quick" role="group" aria-label="หมวดที่ใช้บ่อย"><span>เพิ่มเร็ว</span>'+q.map(function(x){return '<button type="button" class="fc" data-wcatset="'+esc(x)+'"><span class="ms" aria-hidden="true">add</span>'+esc(x)+'</button>'}).join('')+'</div>':''})():'')+
   (C.length?(function(){var o=(D.works||[]).filter(function(w){return C.indexOf(w.cat)<0}).length;return o?'<p class="hint">อีก '+o+' งานยังไม่มีหมวด เลือกได้ในรายการด้านล่าง</p>':''})():'')+
   ((D.works||[]).length?'<p class="lb wc-asl"><span>งานแต่ละชิ้นอยู่หมวดไหน</span></p><ul class="lst wc-as" aria-label="หมวดของแต่ละงาน">'+D.works.map(function(w,i){var ok=w.cat&&C.indexOf(w.cat)>=0;return '<li><span class="lay-t">'+esc(w.title||'(ยังไม่มีชื่อ)')+(ok?'':'<small>ยังไม่มีหมวด</small>')+'</span><button type="button" class="in sm dsel'+(ok?'':' ph')+'" data-menu="wcat:works.'+i+'.cat" aria-haspopup="listbox" aria-expanded="false" aria-label="หมวดของ '+esc(w.title||'ผลงาน')+': '+esc(ok?w.cat:'ยังไม่เลือก')+'"><span>'+esc(ok?w.cat:'เลือกหมวด')+'</span><span class="ms" aria-hidden="true">expand_more</span></button></li>'}).join('')+'</ul>':'')+
   '</div>'}
/* ช่องทางติดต่อ: เลือกช่องทางจากเมนู (ได้ชื่อ ไอคอน และตัวอย่างลิงก์มาเลย) แล้วใส่ลิงก์ในแถวนั้น ไม่ต้องเปิดหน้าย่อย · “อื่นๆ” = พิมพ์ชื่อเอง */
var CH=[['LinkedIn','person','linkedin.com/in/ชื่อ'],['Behance','palette','behance.net/ชื่อ'],['Dribbble','palette','dribbble.com/ชื่อ'],['GitHub','code','github.com/ชื่อ'],['Instagram','photo_camera','instagram.com/ชื่อ'],['Facebook','public','facebook.com/ชื่อ'],['LINE','chat','ไอดี LINE หรือลิงก์ line.me'],['X','alternate_email','x.com/ชื่อ'],['YouTube','play_circle','youtube.com/@ชื่อ'],['Medium','article','medium.com/@ชื่อ'],['เบอร์โทร','call','081 234 5678'],['เว็บไซต์','language','yourname.com']],MAXLK=6;
function chOf(l){return CH.filter(function(c){return c[0]===l.label})[0]}
function hostOf(u){var m=String(u||'').replace(/^https?:\/\//i,'').replace(/^www\./i,'').split(/[\/?#]/)[0];return m}
document.addEventListener('focusout',function(e){var t=e.target,k=t.dataset&&t.dataset.k,m=k&&/^contact\.links\.(\d+)\.(label|url)$/.exec(k);if(!m)return;var l=(D.contact.links||[])[+m[1]];if(!l||!l.custom)return;var v=t.value.trim(),isU=/^(https?:\/\/)?[^\s\/]+\.[a-z]{2,}(\/\S*)?$/i.test(v);
  if(m[2]==='label'&&isU){if(!String(l.url||'').trim())l.url=v;l.label=hostOf(v).slice(0,24);persist();setTimeout(function(){render();var f=document.querySelector('[data-k="contact.links.'+m[1]+'.label"]');if(f){f.focus();f.select()}toast('ย้ายลิงก์ไปไว้ช่องลิงก์ให้แล้ว ตั้งชื่อช่องทางได้ที่ช่องนี้')},0)}
  else if(m[2]==='url'&&v&&!String(l.label||'').trim()&&isU){l.label=hostOf(v).slice(0,24);persist();setTimeout(render,0)}});
var LKNEW=null;document.addEventListener('focusout',function(e){if(e.target.hasAttribute&&e.target.hasAttribute('data-need'))LKNEW=null},true);
function linksUI(){var a=(D.contact.links=D.contact.links||[]);
  return '<div class="grp" data-hl=".ct-side"><div class="grp-h"><h3>ช่องทางอื่น<span class="opt">ไม่บังคับ</span></h3></div><p class="grp-d">เลือกช่องทาง แล้ววางลิงก์โปรไฟล์ของคุณ</p>'+
   (a.length?'<ul class="lkr" aria-label="ช่องทางอื่น" data-list="contact.links">'+a.map(function(l,i){var c=chOf(l),cus=!c||l.custom,p='contact.links.'+i,er=ERR.some(function(e){return e.path===p+'.url'}),emp=!String(l.url||'').trim()&&l!==LKNEW,dm=c&&!cus&&/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(c[2])?c[2].split('/')[0]:'';
    return '<li class="lk-row'+(cus?' cus':'')+'" data-i="'+i+'" data-id="'+esc(l.id||'')+'">'+hdl(l.label||'ช่องทางที่ '+(i+1))+'<div class="lk-f"><button type="button" class="in sm dsel" data-menu="lkch:'+i+'" aria-haspopup="listbox" aria-expanded="false" aria-label="ช่องทางที่ '+(i+1)+': '+esc(cus?'อื่นๆ':l.label)+'"><span><span class="ms dsel-i" aria-hidden="true">'+esc(l.icon||'link')+'</span>'+esc(cus?'อื่นๆ':l.label)+'</span><span class="ms" aria-hidden="true">expand_more</span></button>'+
     (cus?'<span class="inw'+(l.label?' has':'')+'"><input class="in sm" data-k="'+p+'.label" value="'+esc(l.label)+'" maxlength="24" placeholder="ชื่อช่องทาง เช่น Portfolio เก่า" aria-label="ชื่อช่องทางที่ '+(i+1)+'" autocomplete="off">'+clrBtn('ชื่อช่องทาง')+'</span>':'')+
     '<div class="fld'+(er||emp?' err':'')+'"><span class="inw'+(l.url?' has':'')+'"><input class="in sm" id="lk'+i+'u" data-need data-k="'+p+'.url" '+(l.label==='เบอร์โทร'?'data-val="phone" type="text" inputmode="tel"':l.label==='LINE'?'data-val="line" type="text" inputmode="text"':'data-val="url"'+(dm?' data-dom="'+esc(dm)+'"':'')+' type="url" inputmode="url"')+(emp?' aria-invalid="true" aria-describedby="lk'+i+'u-e"':'')+' value="'+esc(l.url||'')+'" placeholder="'+esc(c&&!cus?c[2]:'วางลิงก์ เช่น example.com/ชื่อ')+'" aria-label="ลิงก์ '+esc(l.label||'ช่องทางที่ '+(i+1))+'" autocomplete="off">'+clrBtn('ลิงก์')+'</span>'+(emp?'<span class="err-msg" id="lk'+i+'u-e"><span class="ms" aria-hidden="true">error</span><span>'+NEEDMSG+'</span></span>':'')+'</div></div>'+
     '<button type="button" class="btn ghost icon sm" data-lkdel="'+i+'" aria-label="ลบช่องทาง '+esc(l.label||'ที่ '+(i+1))+'"><span class="ms" aria-hidden="true">delete</span></button></li>'}).join('')+'</ul>':'')+
   '<button type="button" class="btn outlined add-btn" data-menu="lkch:new" aria-haspopup="listbox" aria-expanded="false"'+(a.length>=MAXLK?' disabled':'')+'><span class="ms" aria-hidden="true">add</span>'+(a.length>=MAXLK?'ครบ '+MAXLK+' ช่องทางแล้ว':a.length?'เพิ่มช่องทาง':'เพิ่มช่องทางแรก')+'</button></div>'}
var YTYPES=['งานประจำ','ฟรีแลนซ์','สัญญาจ้าง','ฝึกงาน'];
function yrsUI(){var Y=D.profile.years||{mode:'auto',types:YTYPES.slice()},man=Y.mode==='manual',R=experienceYears(D);
  return '<div class="fld yrs" data-hl=".hero-meta"><span class="lb"><span id="yrsL">ประสบการณ์ (ปี)</span>'+info('หน้าแรกขึ้นเป็น “ประสบการณ์ N ปี”\nคำนวณจากประวัติงานเท่านั้น ไม่นับการศึกษา\nงานที่ทำพร้อมกันนับครั้งเดียว')+'</span>'+
   '<div class="seg" role="radiogroup" aria-labelledby="yrsL"><button type="button" role="radio" aria-checked="'+!man+'" data-yrs="auto">คำนวณให้</button><button type="button" role="radio" aria-checked="'+man+'" data-yrs="manual">ใส่เอง</button></div>'+
   (man?'<div class="yrs-n"><input class="in" data-k="profile.years.n" data-num inputmode="numeric" maxlength="2" value="'+esc(Y.n||'')+'" placeholder="4" aria-label="จำนวนปีประสบการณ์" autocomplete="off"><span>ปี</span><span class="hint hint-flush">เว้นว่างไว้ได้ จะไม่ขึ้นบนเว็บ</span></div>'
    :sw('นับรวมช่วงฝึกงาน','',{val:(Y.types||YTYPES).indexOf('ฝึกงาน')>=0,data:'data-yrintern',sub:R.n?'ตอนนี้ได้ '+R.n+' ปี จากประวัติงาน '+R.count+' รายการ':'ใส่ประวัติงานในแท็บ “ประวัติ” ก่อน ระบบถึงคำนวณได้'}))+'</div>'}
function skillsUI(){var G=D.profile.skillSets||[],all=D.profile.skills||[];
  var body=G.length?'<div class="skgs" data-list="profile.skillSets">'+G.map(function(g,gi){var gp='profile.skillSets.'+gi,id=fid(),nm=g.name||'ไม่มีชื่อ',q=(CL()==='en'?sugEn(skQuick(g.name)):skQuick(g.name)).filter(function(x){return all.indexOf(x)<0}).slice(0,4);
   return '<div class="skg" data-i="'+gi+'">'+
    '<span class="skg-l" id="'+id+'n">ชื่อกลุ่ม</span><div class="skg-h"><input class="in skg-n" aria-labelledby="'+id+'n" data-k="'+gp+'.name" value="'+esc(g.name)+'" placeholder="เช่น UX/UI หรือ เครื่องมือ" maxlength="30" autocomplete="off"><button type="button" class="btn ghost icon sm" data-skgdel="'+gi+'" aria-label="ลบกลุ่ม '+esc(nm)+'"><span class="ms" aria-hidden="true">delete</span></button>'+hdl('กลุ่ม '+nm)+'</div>'+
    '<span class="skg-l">ทักษะในกลุ่มนี้ '+(g.items||[]).length+' อย่าง</span><div class="ics skc" role="list" data-skg="'+gi+'" aria-label="ทักษะในกลุ่ม '+esc(nm)+'">'+(g.items||[]).map(function(t,ti){return '<span class="ic" role="listitem" data-v="'+esc(t)+'"><button type="button" class="ic-h" data-chipdrag aria-label="'+esc(t)+' · ลาก หรือกดลูกศรเพื่อย้าย">'+esc(t)+'</button><button type="button" class="x" data-chipdel="'+ti+'" data-p="'+gp+'.items" aria-label="เอา '+esc(t)+' ออก"><span class="ms" aria-hidden="true">close</span></button></span>'}).join('')+'</div>'+
    '<span class="inw" data-chips="'+gp+'.items" data-remember><input class="in sm" id="'+id+'" placeholder="เพิ่มทักษะ พิมพ์แล้วกด Enter" aria-label="เพิ่มทักษะในกลุ่ม '+esc(nm)+'" autocomplete="off" data-sug="skill" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="'+id+'-l">'+clrBtn('คำค้น')+'</span>'+
    (q.length?'<div class="quick" role="group" aria-label="แนะนำสำหรับกลุ่ม '+esc(nm)+'">'+q.map(function(x){return '<button type="button" class="fc" data-quick="'+gp+'.items" data-v="'+esc(x)+'"><span class="ms" aria-hidden="true">add</span>'+esc(x)+'</button>'}).join('')+'</div>':'')+'</div>'}).join('')+'</div>'
   :'<div class="es-box"><div class="es sm"><p class="es-t">ยังไม่มีทักษะ</p><p class="es-d">เริ่มจากกลุ่มที่ถนัดที่สุด เช่น UX/UI</p></div></div>';
  return '<div class="fld" data-hl=".hero-skg, .hero-sk">'+body+'<button type="button" class="btn outlined add-btn" data-menu="skgrp" aria-haspopup="listbox" aria-expanded="false"><span class="ms" aria-hidden="true">add</span>เพิ่มกลุ่มทักษะ</button></div>'}
var HSZ=[['h1','ใหญ่ (H1)'],['h2','กลาง (H2)'],['h3','เล็ก (H3)']];
function headUI(){var P=D.profile,H=P.headline=(P.headline&&P.headline.length?P.headline:['']).slice(0,3),Z=P.headlineSizes=H.map(function(l,i){return (P.headlineSizes||[])[i]||P.headlineSize||'h1'});
  return '<p class="hint hsz-n">เลือกขนาดของแต่ละบรรทัดได้ H1 ใหญ่สุด H3 เล็กสุด บนมือถือย่อให้พอดีจอเอง</p>'+
   H.map(function(l,i){return fld('บรรทัดที่ '+(i+1),'profile.headline.'+i,{max:28,hl:'.hero h1',ai:i?null:'head',mid:'<span class="seg hsz" role="radiogroup" aria-label="ขนาดบรรทัดที่ '+(i+1)+'">'+['h1','h2','h3'].map(function(z){return '<button type="button" role="radio" data-hsize="'+i+':'+z+'" aria-checked="'+(Z[i]===z)+'" aria-label="ขนาด '+z.toUpperCase()+'">'+z.toUpperCase()+'</button>'}).join('')+'</span>',rm:H.length>1?'data-hdel="'+i+'" aria-label="ลบบรรทัดที่ '+(i+1)+'" title="ลบบรรทัดนี้"':''})}).join('')+
   '<button type="button" class="btn text sm hl-add" data-hadd'+(H.length>=3?' disabled':'')+'><span class="ms" aria-hidden="true">add</span>'+(H.length>=3?'ครบ 3 บรรทัดแล้ว':'เพิ่มบรรทัด ('+H.length+'/3)')+'</button>'}
function langGrp(){var on=!!(D.site&&D.site.i18n),df=D.site.lang==='en'?'en':'th',st=on?trStat():null,sg=function(attr,cur,lab){return '<div class="lg-row"><span class="lab" id="'+attr+'L">'+lab+'</span><div class="seg" role="radiogroup" aria-labelledby="'+attr+'L">'+[['th','ไทย'],['en','English']].map(function(o){return '<button type="button" role="radio" data-'+attr+'="'+o[0]+'" aria-checked="'+(cur===o[0])+'">'+o[1]+'</button>'}).join('')+'</div></div>'};
  var left=st?st.all-st.done:0;
  return '<div class="grp grp-sep" id="grpLang"><div class="grp-h"><h3>ภาษาของเว็บ</h3></div><p class="grp-d">เปิดแล้วหน้าเว็บมีปุ่มสลับ TH / EN ที่มุมขวาบน</p>'+
   sw('ทำเว็บสองภาษา ไทยและอังกฤษ','site.i18n')+
   (on?'<p class="lg-n"><span class="ms" aria-hidden="true">info</span><span>สลับภาษาที่กรอกด้วยปุ่ม ไทย / English บนแถบด้านบน เว็บไม่แปลให้เอง ช่องที่ยังไม่แปลจะขึ้นเป็นภาษาไทยไปก่อน</span></p>'+
    sg('deflang',df,'ภาษาแรกที่คนเข้าเว็บเห็น')+
    '<div class="lg-st"><span>'+(st.all?(left?'แปลแล้ว '+st.done+' จาก '+st.all+' ช่อง':'แปลครบ '+st.all+' ช่องแล้ว'):'ยังไม่มีข้อความไทยให้แปล')+'</span>'+(left?'<button type="button" class="btn outlined sm" data-trdlg><span class="ms" aria-hidden="true">auto_awesome</span>ให้ AI แปล '+left+' ช่องที่เหลือ</button>':'')+'</div>'+
    '<p class="hint">ภาพ ลิงก์ วันที่ ทักษะ และแท็ก ใช้ร่วมกันทั้งสองภาษา</p>':'')+'</div>'}
var LAYN={works:['work','ผลงาน','การ์ดผลงานทั้งหมด'],process:['route','วิธีทำงาน','ขั้นตอนการทำงาน'],'case':['auto_stories','Case study เด่น','เล่าย่อ: โจทย์ ทางแก้ ผลลัพธ์'],experience:['history_edu','ประวัติ','ประสบการณ์และการศึกษา']};
function layoutUI(){var L=D.layout||[],fx=function(ic,t,d){return '<li data-fixed><span class="lay-sp" aria-hidden="true"></span><span class="ms" aria-hidden="true">'+ic+'</span><span class="lay-t">'+t+'<small>'+d+'</small></span><span class="ms" aria-hidden="true" title="ตำแหน่งคงที่">lock</span></li>'};
  return '<div class="grp grp-sep" id="grpLay"><div class="grp-h"><h3>ลำดับส่วนบนหน้าแรก'+info('ลาก ⠿ หรือกดลูกศรขึ้นลงเพื่อสลับลำดับ\nปิดสวิตช์ = ซ่อนส่วนนั้นจากหน้าเว็บ\nโปรไฟล์อยู่บนสุด ติดต่อและท้ายเว็บอยู่ล่างสุดเสมอ')+'</h3></div><p class="grp-d">จัดโครงหน้าแรกเองได้ ลากเรียงส่วนที่อยากให้คนเห็นก่อน</p>'+
   '<ul class="lst lay" data-list="layout" aria-label="ลำดับส่วนบนหน้าแรก">'+fx('person','โปรไฟล์','บนสุดเสมอ')+L.map(function(k,i){var n=LAYN[k],on=D.sections[k]!==false;return '<li data-i="'+i+'">'+hdl(n[1])+'<span class="ms" aria-hidden="true">'+n[0]+'</span><span class="lay-t">'+n[1]+'<small>'+(on?n[2]:'ซ่อนอยู่ ไม่ขึ้นบนเว็บ')+'</small></span><label class="swr sw-c"><span class="vh">โชว์ส่วน'+n[1]+'บนหน้าเว็บ</span><input type="checkbox" role="switch" data-sec="'+k+'"'+(on?' checked':'')+'><span class="trk" aria-hidden="true"><i></i></span></label></li>'}).join('')+fx('mail','ติดต่อและท้ายเว็บ','ล่างสุดเสมอ แก้ได้ที่แท็บ “ติดต่อ”')+'</ul></div>'}
var V={
 profile:function(){var P=D.profile;return head('โปรไฟล์','ส่วนบนสุดของหน้าแรก')+
  startCard()+sampleNote()+
  grp('ตัวตน',img('รูปโปรไฟล์','profile.avatar',{cls:'round',max:400,opt:1,hl:'.hero-id',empty:'ไม่ใส่ก็ได้ จะใช้ตัวอักษรแรกของชื่อแทน'})+'<div class="row2">'+fld('ชื่อที่แสดง','profile.name',{max:80,hl:'.hero-id',tip:'ขึ้นบนหน้าแรก\nและเป็นชื่อเว็บมุมซ้ายบนด้วย'})+fld('ตำแหน่ง','profile.role',{max:80,ph:'เลือกหรือพิมพ์เอง',sug:'role',hl:'.hero-id'})+'</div>')+
  grp('ประโยคแนะนำตัว',headUI()+fld('คำเกริ่น','profile.lede',{area:1,max:140,opt:1,hl:'.hero-lede',ai:'lede',hint:'ประโยคเล็กใต้หัวข้อ เล่าว่าคุณทำงานแบบไหน หรือทำให้ใคร'}),{opt:1,d:'ตัวหนังสือใหญ่ที่สุดบนหน้าแรก บอกสั้นๆ ว่าคุณทำอะไร ให้ใคร'})+
  grp('ทักษะ',skillsUI()+((D.profile.skillSets||[]).length>1?(function(){var g2=(D.profile.skillSets||[]).filter(function(g){return (g.items||[]).length}).length>1;return '<div class="skv">'+sw('โชว์ชื่อกลุ่มบนหน้าเว็บ','',{data:'data-skvsw',val:P.skillsView?P.skillsView==='group':skillsView(P)==='group',sub:g2?'ปิดไว้ ทักษะทุกกลุ่มเรียงต่อกันเป็นแถวเดียว ไม่มีชื่อกลุ่ม':'จะเห็นผลเมื่อมีทักษะอย่างน้อย 2 กลุ่ม'})+'</div>'})():'')+'<span hidden>'+'</span>',{opt:1,d:'พิมพ์ทักษะทีละอย่างแล้วกด Enter จัดเป็นกลุ่มได้ ลาก ⠿ เพื่อเรียงกลุ่ม หรือลากชิปไปกลุ่มอื่น',tip:'หน้าแรกโชว์ทักษะตามลำดับนี้\nกลุ่มบนสุดขึ้นก่อน\nย้ายทักษะไปกลุ่มอื่นได้ด้วยการลาก'})+
  grp('ข้อมูลย่อ',fld('จังหวัด / ประเทศ','profile.location',{opt:1,ph:'เช่น เชียงใหม่ หรือ ญี่ปุ่น',sug:'loc',hl:'.hero-meta',tip:'อยู่ไทย ใส่ชื่อจังหวัด\nอยู่ต่างประเทศ ใส่ชื่อประเทศ\nทำงานทางไกล เลือก “Remote” ได้'})+(STU()?'':yrsUI())+fld('สถานะรับงาน','profile.status',{opts:STATUS,hl:'.hero-st'})+resumeUI())},
 works:function(){var a=D.works||[],om=D.order.works,fw=a.filter(function(w){return (w.caseIds||[])[0]&&D.cases[w.caseIds[0]]}),cur=D.featuredCase;
  var ac0=acctData(),lim=(!ac0||ac0.plan==='free')&&!D.sample&&a.length>=3;
  return head('ผลงาน','กดผลงานเพื่อแก้การ์ดและเรื่องเล่าของงาน')+(lim?'<p class="lg-n" style="margin:0 0 var(--space-4)"><span class="ms" aria-hidden="true">info</span><span>แพ็ก Free โชว์บนเว็บได้ 3 ชิ้น ตอนนี้มี '+a.length+' ชิ้น'+(a.length>3?' เว็บจะโชว์ 3 ชิ้นแรก':'')+' <button type="button" class="btn text sm btn-inline" data-crgo="plan">ดูแพ็กเกจ</button></span></p>':'')+
  sw('โชว์ส่วนผลงานบนหน้าเว็บ','',{val:D.sections.works!==false,data:'data-sec="works"'})+
  '<div class="lhead"><span class="lab">'+a.length+' ชิ้น</span>'+sortBtn('works',{manual:'เรียงเอง (ลากได้)',new:'ใหม่สุดก่อน',type:'ตามหมวด'}[om]||'เรียงเอง (ลากได้)','เรียงผลงานบนหน้าเว็บ')+'</div>'+
  list('works',function(w){return{t:w.title,s:[w.cat,w.wip?'กำลังทำ':w.year,(w.caseIds||[]).length>1?(w.caseIds.length+' เรื่อง'):''].filter(Boolean).join(' · '),th:w.cover||null}},{label:'ผลงานทั้งหมด',add:'เพิ่มผลงาน',noun:'ผลงาน',manual:om==='manual',okey:'works',pin:1,order:function(x){return x.sort(function(p1,q1){return (q1.pinned?1:0)-(p1.pinned?1:0)})},extra:'<button type="button" class="btn outlined ai-g" data-doc="works"><span class="ms" aria-hidden="true">auto_awesome</span>เพิ่มจากไฟล์</button>'})+
  (a.length>1?'<p class="hint">'+(om==='manual'?'ลาก ⠿ เพื่อเรียง ':'')+'งานที่ปักหมุดจะอยู่บนสุดเสมอ</p>':'')+wcatsUI()+
  (simple()&&D.sections['case']===false?'':'<div class="grp grp-sep" id="grpFeat" data-hl="#case"><div class="grp-h"><h3>Case study เด่นบนหน้าแรก'+info('หน้าแรกเล่าย่อๆ: โจทย์ ทางแก้ ผลลัพธ์\nใช้ข้อมูลจาก Case study หลักของงานนั้น\nเลือกได้ 3 งาน หน้าเว็บมีปุ่มสลับ')+'</h3></div>'+sw('โชว์บนหน้าแรก','',{val:D.sections['case']!==false,data:'data-sec="case"'})+
   (D.sections['case']!==false?featUI(fw):'')+'</div>')},
 work:function(id){var i=idx(D.works,id),p='works.'+i,w=D.works[i],ids=(w.caseIds||[]).filter(function(k){return D.cases[k]}),mk=ids[0],c=mk?D.cases[mk]:null,cp='cases.'+mk,extra=ids.slice(1),others=Object.keys(D.cases).filter(function(k){return ids.indexOf(k)<0}),L=linked(D);
  return head(w.title||'ผลงานใหม่',null,'ผลงาน','<button type="button" class="btn ghost icon" data-pin="'+w.id+'" aria-pressed="'+!!w.pinned+'" aria-label="ปักหมุดงานนี้ไว้บนสุด" title="'+(w.pinned?'ปักหมุดอยู่ กดเพื่อเลิกปัก':'ปักหมุดไว้บนสุด ขึ้นก่อนผลงานอื่นเสมอ')+'"><span class="ms" aria-hidden="true">keep</span></button>')+
  '<div class="imp mini"><span><span class="ms" aria-hidden="true">auto_awesome</span>ให้ AI เติมงานนี้</span><span class="mini-bt"><button type="button" class="btn outlined sm" data-doc="work">จากไฟล์งาน</button><button type="button" class="btn outlined sm" data-tell="work">เล่าให้ฟัง</button></span></div>'+
  grp('ข้อมูลการ์ด',img('ภาพปก',p+'.cover',{cls:'cover',hl:'#cpCover',empty:'ภาพหน้าจอจริงของงาน\nกรอบแนวตั้ง 4:5 ใช้ทั้งบนการ์ดและหัวหน้า Case study\nภาพแนวตั้งยาวจะเริ่มจัดจากขอบบนให้ก่อน'})+
   fld('ชื่องาน',p+'.title',{max:80,hl:'#cpTitle'})+fld('งานนี้คืออะไร',p+'.sum',{opt:1,max:90,hl:'#cpSum',ph:fpk().ph.sum,tip:'สรุปทั้งงานใน 1–2 บรรทัด\nขึ้นบนการ์ดตอนชี้ ในมุมมองรายการ และบนหัว Case study'})+'<div class="row2">'+'<div class="fld"><span class="lb"><span id="wcL'+i+'">หมวด</span>'+info('งาน 1 ชิ้นอยู่ได้ 1 หมวด\nเป็นแท็บกรองบนหน้าเว็บ\nเปลี่ยนแบบหมวดได้ที่หน้า “ผลงาน”')+'</span><button type="button" class="in dsel'+(w.cat?'':' ph')+'" id="wc'+i+'" data-menu="wcat:'+p+'.cat" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="wcL'+i+' wc'+i+'"><span>'+esc(w.cat||'เลือกหมวด')+'</span><span class="ms" aria-hidden="true">expand_more</span></button></div>'+'<div class="fld"><span class="lb"><span>ปี (พ.ศ. หรือ ค.ศ.)</span></span>'+yearIn(p+'.year',w.year,'ปี (พ.ศ. หรือ ค.ศ.)',String(YEAR))+cbx('ยังทำอยู่',p+'.wip')+'</div></div>'+
   chips('แท็ก',p+'.tags',{opt:1,sug:'tag',quick:4,hl:'#cpTags',ph:fpk().ph.tag,tip:'รายละเอียดเสริม ใส่ได้หลายอัน\nเช่น อุตสาหกรรม เครื่องมือ หรือสถานะงาน\nคนดูกดแท็กเพื่อกรองเพิ่มได้'}),{d:'สิ่งที่คนเห็นบนการ์ดผลงานในหน้าแรก'})+
  grp(simple()?'หน้ารายละเอียดงาน':'Case study',
   (ids.length?'<ul class="lst cs-l" aria-label="Case study ของงานนี้" data-list="'+p+'.caseIds">'+ids.map(function(k,n){var x=D.cases[k],dt=caseDirty(k),on=side&&side.k===k,ri=w.caseIds.indexOf(k);return '<li data-i="'+ri+'"'+(n?'':' data-fixed')+(on?' class="on"':'')+'>'+(n&&ids.length>2?hdl(x.title||'Case study'):'')+'<button type="button" class="open" data-side="'+k+'" aria-expanded="'+!!on+'"><span class="ms" aria-hidden="true">'+(n?'article':'star')+'</span><span class="cs-tx"><b>'+(dt?'<span class="dirt" aria-hidden="true"></span>':'')+'<span class="t">'+(simple()&&ids.length<2?'':'ตอน '+(n+1)+' · ')+esc(x.title||(n?'ยังไม่มีชื่อ':w.title||'ภาพรวม'))+'</span></b><span'+(ERR.some(function(e){return e.side===k})?' class="row-err"><span class="ms" aria-hidden="true">error</span>มีลิงก์ที่ต้องแก้ · ':'>')+(dt?'ยังไม่บันทึก · ':'')+(simple()?'กดเพื่อเขียนหรือแก้':(x.chapters||[]).length+' บท · '+esc(tplName(x)))+(L[k]>1?' · ใช้ร่วม '+L[k]+' ผลงาน':'')+'</span></span><span class="ms" aria-hidden="true">chevron_right</span></button>'+(n?'<span class="tools"><button type="button" class="btn ghost icon" data-mkmain="'+k+'" aria-label="ตั้ง '+esc(x.title||'Case study นี้')+' เป็นอันหลัก"><span class="ms" aria-hidden="true">star</span></button><button type="button" class="btn ghost icon" data-unlink="'+k+'" aria-label="เอา '+esc(x.title||'Case study นี้')+' ออกจากงานนี้"><span class="ms" aria-hidden="true">link_off</span></button></span>':'')+'</li>'}).join('')+'</ul>'
     :'<div class="es-box"><div class="es sm"><p class="es-t">'+(simple()?'ยังไม่มีหน้ารายละเอียด':'ยังไม่มี Case study')+'</p><p class="es-d">หน้าที่เปิดเมื่อคนกดผลงานนี้</p><div class="es-a"><button type="button" class="btn filled" data-newcase>เริ่มเล่าเรื่องงานนี้</button></div></div></div>')+
   '<div class="cs-a">'+(ids.length&&!(simple()&&ids.length<2)?'<button type="button" class="btn outlined sm" data-newextra><span class="ms" aria-hidden="true">add</span>เพิ่มตอน</button>':'')+(simple()&&!fpk().simple?'<button type="button" class="btn text sm" data-fullcase>เล่าเป็น Case study เต็ม</button>':'')+(others.length?'<button type="button" class="btn ghost sm" data-menu="link" aria-haspopup="dialog" aria-expanded="false"><span class="ms" aria-hidden="true">link</span>ใช้จากผลงานอื่น</button>':'')+'</div>',
   simple()?{d:'หน้าที่เปิดเมื่อคนกดการ์ดนี้ เล่าสั้นๆ ว่าทำอะไร ได้ผลอย่างไร ไม่ใส่ก็ได้',opt:1}:{tip:'ตอนบนสุดคือหน้าที่เปิดเมื่อคนกดการ์ด\nงานใหญ่แบ่งเป็นหลายตอนได้ เช่น Research กับ Design\nท้ายแต่ละตอนมีลิงก์ไปตอนถัดไปให้เอง',d:'กดตอนเพื่อแก้ ลาก ⠿ เพื่อเรียง'})},
 process:function(){return head('วิธีทำงาน','เล่าเป็น 3–5 ขั้นสั้นๆ จะอ่านง่ายสุด เกิน 5 ขั้นจะแบ่งเป็นหลายแถวให้เอง ไม่ใส่ก็ได้')+sw('โชว์ส่วนวิธีทำงานบนหน้าเว็บ','',{val:D.sections.process!==false,data:'data-sec="process"'})+
  '<div class="lhead"><span class="lab">หน้าเว็บเรียงตามนี้ ลาก ⠿ เพื่อสลับ</span><button type="button" class="btn outlined sm ai" data-aip="process" data-kind="genProcess" data-lab="ขั้นตอน" aria-haspopup="dialog" aria-expanded="false"><span class="ms" aria-hidden="true">auto_awesome</span>ให้ AI เสนอขั้นตอน</button></div>'+list('process',function(s,n){return{no:(n+1)+'.',t:s.title,s:s.summary}},{label:'ขั้นตอนการทำงาน',add:'เพิ่มขั้นตอน',noun:'ขั้นตอน'})},
 step:function(id){var p='process.'+idx(D.process,id);return head(get(D,p).title||'ขั้นตอนใหม่',null,'วิธีทำงาน')+fld('ชื่อขั้น',p+'.title',{max:24,ph:'เช่น ทำความเข้าใจ',ai:'stepTitle'})+fld('สรุปสั้นใต้ชื่อ',p+'.summary',{max:48,ai:'stepSum'})+fld('รายละเอียด',p+'.detail',{area:1,rows:4,max:200,ai:'detail'})+chips('ได้อะไรจากขั้นนี้',p+'.outputs',{sug:'out',quick:5,ai:'outputs'})},
 exp:function(){var oe=D.order.experience,od=D.order.education;return head('ประวัติ')+'<p class="ed-sub">ปีประสบการณ์บนหน้าแรกนับจากประวัติงานด้านล่าง <button type="button" class="btn text sm btn-inline" data-goyrs>ตั้งค่าการนับปี</button></p>'+sampleNote()+sw('โชว์ส่วนประวัติบนหน้าเว็บ','',{val:D.sections.experience!==false,data:'data-sec="experience"'})+

  sw('ให้การศึกษาขึ้นก่อนประสบการณ์','',{val:!!D.order.eduFirst,data:'data-edufirst',sub:'เหมาะกับนักเรียน นักศึกษา และคนที่ยังไม่มีประวัติงาน'})+
  (function(){var gj='<div class="grp"><div class="lhead"><span class="lab">ประสบการณ์ทำงาน</span>'+ordSel('experience','ประสบการณ์')+'</div>'+
  list('experience',function(j){return{t:j.title,s:[j.period,j.org].filter(Boolean).join(' · ')}},{label:'ประสบการณ์ทำงาน',add:'เพิ่มงาน',noun:'งาน',manual:oe==='manual',okey:'experience',order:sorter(oe)})+'</div>',ge=
  '<div class="grp"><div class="lhead"><span class="lab">การศึกษา</span>'+ordSel('education','การศึกษา')+'</div>'+list('education',function(e){return{t:e.degree,s:[e.period,e.org].filter(Boolean).join(' · ')}},{label:'การศึกษา',add:'เพิ่มการศึกษา',noun:'การศึกษา',manual:od==='manual',okey:'education',order:sorter(od)})+'</div>';return D.order.eduFirst?ge+gj:gj+ge})()},
 job:function(id){var p='experience.'+idx(D.experience,id),cs=(D.works||[]).filter(function(w){return (w.caseIds||[])[0]}).map(function(w){return[w.caseIds[0],w.title||'(ยังไม่มีชื่อ)']});return head(get(D,p).title||'งานใหม่',null,'ประวัติ')+fld('ตำแหน่ง',p+'.title',{sug:'role',max:80})+fld('ที่ทำงาน',p+'.org',{ph:'ชื่อบริษัท · เมือง',max:80})+img('โลโก้บริษัท',p+'.logo',{cls:'sq',max:240,png:1,opt:1,empty:'โลโก้ขึ้นหน้าชื่อตำแหน่งบนเว็บ\nภาพสี่เหลี่ยมจัตุรัส พื้นโปร่งหรือพื้นขาวจะสวยสุด'})+fld('ประเภท',p+'.type',{opts:[['งานประจำ','งานประจำ'],['ฟรีแลนซ์','ฟรีแลนซ์'],['ฝึกงาน','ฝึกงาน'],['สัญญาจ้าง','สัญญาจ้าง']]})+period(p,{now:'ยังทำอยู่ (ถึงปัจจุบัน)'})+lines('ทำอะไรบ้าง',p+'.points',{ai:'points',ph:'เช่น ออกแบบ flow โอนเงิน แล้วกด Enter',hint:'1–3 ข้อ ใส่แค่ตัวเลขที่เกิดขึ้นจริง'})+chips('ทักษะที่ใช้',p+'.skills',{sug:'skill',quick:4,opt:1})+fld('ผลงานที่เกี่ยวข้อง',p+'.related',{opts:[['','ไม่มี']].concat(cs),search:cs.length>6,opt:1})},
 edu:function(id){var p='education.'+idx(D.education,id);return head(get(D,p).degree||'การศึกษาใหม่',null,'ประวัติ')+'<div class="row2">'+fld('วุฒิ',p+'.level',{opts:EDU_LEVELS.map(function(l){return[l,l]}),ph:'เลือกวุฒิ'})+fld('สาขา',p+'.major',{sug:'maj',ph:'ค้นหา หรือพิมพ์เอง',max:80})+'</div>'+fld('คณะ',p+'.faculty',{sug:'fac',opt:1,ph:'ค้นหา หรือพิมพ์เอง',max:80})+fld('สถาบัน',p+'.org',{sug:'uni',ph:'ค้นหา หรือพิมพ์ชื่อเอง',max:80})+img('โลโก้สถาบัน',p+'.logo',{cls:'sq',max:240,png:1,opt:1,empty:'ตรามหาวิทยาลัยหรือโรงเรียน\nภาพสี่เหลี่ยมจัตุรัส พื้นโปร่งหรือพื้นขาวจะสวยสุด'})+period(p,{now:'ยังเรียนอยู่',id:'perE'})+
  '<div class="row2">'+fld('เกรดเฉลี่ย',p+'.gpa',{opt:1,gpa:1,ph:'เช่น 3.52'})+fld('เกียรตินิยม',p+'.honors',{opts:[['','ไม่มี'],['เกียรตินิยมอันดับ 1','อันดับ 1'],['เกียรตินิยมอันดับ 1 (เหรียญทอง)','อันดับ 1 เหรียญทอง'],['เกียรตินิยมอันดับ 2','อันดับ 2']],opt:1})+'</div>'+
  lines('ผลงานเด่น',p+'.highlights',{opt:1,ph:'เช่น ปริญญานิพนธ์ แอปนัดหมอ แล้วกด Enter'})+chips('ทักษะที่ได้',p+'.skills',{sug:'skill',quick:4,opt:1})+lines('กิจกรรม',p+'.activities',{opt:1,ph:'เช่น ฝ่ายออกแบบ งานนิทรรศการคณะ แล้วกด Enter'})+attach('เอกสารแนบ',p+'.files')},
 contact:function(){return head('ติดต่อ','ส่วนท้ายหน้าแรก')+fld('อีเมล','contact.email',{type:'email',opt:1,hl:'.ct-mail',ph:'name@company.com',hint:'ไม่ใส่ก็ได้ ถ้ามีช่องทางอื่นด้านล่าง'})+linksUI()},
 footer:function(){return head('ท้ายเว็บ','แถบล่างสุดของทุกหน้า ต่อจากส่วนติดต่อ')+
  '<div id="grpFooter" data-hl=".ftr">'+
   fld('ชื่อท้ายเว็บ','profile.fullName',{opt:1,max:80,ph:(D.profile||{}).name||'',tip:'ใส่ชื่อ-นามสกุลเต็มได้\nเว้นว่างไว้ จะใช้ชื่อที่แสดง',hint:'บนเว็บจะเป็น: <b>© '+((D.site&&D.site.year)||YEAR)+' '+esc((D.profile||{}).fullName||(D.profile||{}).name||'')+'</b>'})+
   fld('ข้อความต่อท้าย','site.footer.note',{opt:1,max:60,ph:'เช่น ออกแบบและเขียนเองทั้งหมด'})+
   sw('โชว์ลิงก์หน้าในเว็บ','site.footer.links',{sub:'หน้าแรก · ผลงานทั้งหมด'})+'</div>'},
 link:function(id){var p='contact.links.'+idx(D.contact.links,id);return head(get(D,p).label||'ช่องทางใหม่',null,'ติดต่อ')+fld('ชื่อ',p+'.label',{ph:'LinkedIn'})+fld('ลิงก์',p+'.url',{type:'url',ph:'เช่น linkedin.com/in/ชื่อ'})+('<p class="err-msg soft lk-warn"'+(get(D,p).url?' hidden':'')+'><span class="ms" aria-hidden="true">info</span><span>ยังไม่ใส่ลิงก์ ช่องทางนี้จะไม่ขึ้นบนหน้าเว็บ ใส่ลิงก์แล้วจะขึ้นให้เอง</span></p>')+fld('ไอคอน',p+'.icon',{opts:[['person','คน · LinkedIn','person'],['palette','จานสี · Dribbble / Behance','palette'],['code','โค้ด · GitHub','code'],['photo_camera','กล้อง · Instagram','photo_camera'],['mail','จดหมาย','mail'],['link','ลิงก์','link']]})},
 look:function(){return head('หน้าตา','เลือกสีแบรนด์ และจัดลำดับส่วนบนหน้าแรกเองได้')+
  '<div class="grp"><div class="grp-h"><h3>สีแบรนด์'+info('ใช้กับปุ่มหลัก ลิงก์ และกรอบโฟกัส\nโหมดมืดปรับสีให้เอง')+'</h3></div><div class="sw sw-row" role="group" aria-label="สีแนะนำ">'+PRE.map(function(c){return '<button type="button" data-brand="'+c[0]+'" style="background:'+c[0]+'" aria-label="'+c[1]+'" aria-pressed="'+(c[0].toUpperCase()===(D.theme.brand||'').toUpperCase())+'"></button>'}).join('')+'</div>'+
  '<div class="clrp"><button type="button" class="clr-sw" id="edClr" aria-haspopup="dialog" aria-expanded="false" aria-label="เลือกสีเอง" style="background:'+esc(D.theme.brand)+'"><span class="ms" aria-hidden="true">colorize</span></button><input class="in hex" id="edHex" value="'+esc(D.theme.brand)+'" aria-label="รหัสสี" maxlength="7"><span class="demo-btn" id="edDemo" style="background:'+esc(D.theme.brand)+'">ปุ่มตัวอย่าง</span></div><ul class="ck" id="edCk"></ul></div>'+
  layoutUI()+langGrp()+
  '<div hidden></div>'}
};
var PRE=[['#4C45D2','คราม (ค่าเริ่ม)'],['#0F766E','เขียวน้ำทะเล'],['#BE185D','ชมพูเข้ม'],['#C2410C','ส้มอิฐ'],['#1D4ED8','น้ำเงิน'],['#334155','เทาหมึก']];
function prs(label,path,cols,o){o=o||{};var a=get(D,path)||[];
  return '<div class="fld"><span class="lb"><span>'+esc(label)+'</span>'+(o.tip?info(o.tip):'')+'</span>'+
   (a.length?'<ol class="prs" data-list="'+path+'" aria-label="'+esc(label)+'">'+a.map(function(r,i){return '<li data-i="'+i+'">'+hdl('แถวที่ '+(i+1))+'<span class="prs-c" style="grid-template-columns:'+cols.map(function(c){return c.w||'minmax(0,1fr)'}).join(' ')+'">'+cols.map(function(c){return '<input class="in sm" data-k="'+path+'.'+i+'.'+c.i+'" value="'+esc(r[c.i]==null?'':r[c.i])+'" placeholder="'+esc(c.ph)+'" aria-label="'+esc(c.lab)+' แถวที่ '+(i+1)+'"'+(c.url?' data-val="url"':'')+' autocomplete="off">'}).join('')+'</span><button type="button" class="btn ghost icon sm" data-lndel="'+path+'" data-i="'+i+'" aria-label="ลบแถวที่ '+(i+1)+'"><span class="ms" aria-hidden="true">close</span></button></li>'}).join('')+'</ol>':'')+
   '<button type="button" class="btn text sm prs-add" data-prsadd="'+path+'" data-row="'+esc(J(o.blank||['','']))+'"><span class="ms" aria-hidden="true">add</span>'+esc(o.add||'เพิ่มแถว')+'</button>'+(o.hint?'<span class="hint">'+esc(o.hint)+'</span>':'')+'</div>'}
function blk(path,b,bi){var t=BNAME[b.type]||[b.type,b.type,'notes','',''],f='',ph=b.hint||'';
  switch(b.type){
   case 'p':f=fld('ข้อความ',path+'.text',{area:1,rows:3,ai:'para',rt:1,ph:ph||'เล่าสิ่งที่เกิดขึ้นในช่วงนี้'});break;
   case 'h':f=fld('หัวข้อ',path+'.text',{max:60,ph:ph||'เช่น สิ่งที่เรียนรู้'});break;
   case 'hr':f='<p class="hint">เส้นบางๆ คั่นเนื้อหา ไม่ต้องกรอกอะไร</p>';break;
   case 'tbd':f=fld('โน้ต',path+'.text',{area:1,rows:2,ph:'เช่น ขอภาพหน้าจอจากทีม dev'});break;
   case 'quote':f=fld('คำพูด',path+'.text',{area:1,rows:2,ph:ph||'เช่น “กดโอนแล้วไม่แน่ใจว่าเงินไปถึงไหม”',tip:'ใช้คำพูดจริงของผู้ใช้\nขออนุญาตเจ้าของคำพูดก่อน'})+fld('ใครพูด',path+'.by',{ph:'เช่น ผู้ใช้ อายุ 34 · พนักงานบริษัท'});break;
   case 'callout':f=fld('หัวข้อ',path+'.title',{ph:ph||'เช่น สิ่งที่ตัดทิ้ง'})+fld('ข้อความ',path+'.text',{area:1,rows:3,rt:1});f+=fld('สี',path+'.tone',{opts:[['muted','เทาอ่อน (แบบเดิม)'],['ink','เข้ม']]})+fld('จำนวนคอลัมน์',path+'.cols',{opts:[['1','1 คอลัมน์ (เรียงลง)'],['2','2 คอลัมน์'],['3','3 คอลัมน์'],['4','4 คอลัมน์']]})+'<p class="hint">ตั้งที่ callout ตัวแรก แล้ววาง callout ตัวถัดไปต่อกันทันที จะเรียงเป็นกริดให้เอง</p>';break;
   case 'prompt':f=fld('ชื่อ',path+'.title',{ph:'เช่น คำสั่งตอบแชตลูกค้า'})+fld('Prompt ที่ใช้',path+'.text',{area:1,rows:4,ph:'วางคำสั่งที่พิมพ์ให้ AI จริง'});break;
   case 'image':f=img('ภาพ',path+'.src',{cls:'wide',nocrop:1,empty:ph||'ภาพหน้าจอ หรือภาพประกอบ'})+fld('แบบแสดง',path+'.show',{opts:[['','ภาพปกติ'],['1','ส่วนโชว์ภาพ (เต็มกว้าง พื้นสีอ่อน)']]})+(b.show?fld('สีพื้นส่วนโชว์ภาพ',path+'.tint',{opt:1,ph:'#2F6F6A',hint:'ไม่ใส่ = สีหลักของเว็บ ระบบทำให้อ่อนลงเอง'}):'')+img('ภาพสำหรับโหมดมืด (ไม่บังคับ)',path+'.dark',{cls:'wide',nocrop:1,empty:'ใส่แล้ว คนที่เปิดเว็บแบบมืดจะเห็นภาพนี้แทน'})+fld('คำอธิบายใต้ภาพ',path+'.cap',{opt:1})+fld('ลิงก์หรือที่มา',path+'.href',{opt:1,type:'url',ph:'เช่น figma.com/… หรือหน้าที่มาของภาพ',tip:'ใส่แล้วใต้ภาพจะมีลิงก์ ดูต้นฉบับ\nเลือกได้ว่ากดที่ภาพแล้วจะขยายดู หรือเปิดลิงก์นี้'})+(b.href?fld('กดที่ภาพแล้ว',path+'.click',{opts:[['zoom','ขยายดูภาพ'],['link','เปิดลิงก์']]}):'');break;
   case 'gallery':var gi=b.items||[];f='<div class="fld"><span class="lb"><span>ภาพ '+gi.length+' ภาพ</span>'+info('เลือกหลายไฟล์พร้อมกันได้ สูงสุด 8 ภาพต่อกริด\nลากภาพเพื่อเรียง\nบนเว็บกดดูภาพใหญ่ได้')+'</span>'+(gi.length?'<ul class="gal" data-list="'+path+'.items" data-grid aria-label="ภาพในกริด">'+gi.map(function(g,i){return '<li data-i="'+i+'"><button type="button" class="gal-h" data-drag style="background-image:url(\''+g.src+'\')" aria-label="ภาพที่ '+(i+1)+' · ลาก หรือกดลูกศรเพื่อย้าย"></button><button type="button" class="gal-x" data-lndel="'+path+'.items" data-i="'+i+'" aria-label="ลบภาพที่ '+(i+1)+'"><span class="ms" aria-hidden="true">close</span></button></li>'}).join('')+'</ul>':'')+'<button type="button" class="btn outlined sm" data-galadd="'+path+'.items"'+(gi.length>=MAXGAL?' disabled':'')+'><span class="ms" aria-hidden="true">add_photo_alternate</span>'+(gi.length>=MAXGAL?'ครบ '+MAXGAL+' ภาพแล้ว':'เพิ่มภาพ ('+gi.length+' / '+MAXGAL+')')+'</button></div>'+fld('จำนวนคอลัมน์',path+'.cols',{opts:[['2','2 คอลัมน์'],['3','3 คอลัมน์'],['4','4 คอลัมน์']]})+fld('หัวข้อชุดภาพ',path+'.title',{opt:1,ph:'เช่น Building blocks'})+fld('การวางภาพในช่อง',path+'.fit',{opts:[['','เต็มช่อง ภาพชิดบน'],['contain','วางกลางช่อง เห็นทั้งภาพ (เหมาะกับคอมโพเนนต์)']]})+fld('การจัดวาง',path+'.layout',{opts:[['','กริดเท่ากัน'],['bento','Bento · ภาพแรกกับภาพที่ 4 สูง'],['p-left','Bento · ใหญ่ซ้าย (5 ภาพ)'],['p-top','Bento · แถวบนใหญ่ (5 ภาพ)'],['p-3col','Bento · สามคอลัมน์ (5 ภาพ)'],['p-23','Bento · สองบน สามล่าง (5 ภาพ)'],['p-brick','Bento · ก้อนอิฐ (5 ภาพ)'],['p-strip','Bento · แถบแนวตั้ง (5 ภาพ)'],['fill','เต็มสี่เหลี่ยม (ตั้งขนาดแต่ละภาพได้)']]})+(gi.length?'<details class="gal-more"><summary>ชื่อใต้ภาพ ขนาดช่อง และภาพโหมดมืด</summary>'+gi.map(function(g,i){return fld('ชื่อใต้ภาพที่ '+(i+1),path+'.items.'+i+'.cap',{opt:1,ph:'เช่น Summary card'})+(b.layout==='fill'?fld('ขนาดช่องของภาพที่ '+(i+1),path+'.items.'+i+'.size',{opts:[['','ช่องเดียว'],['tall','สูง 2 ช่อง'],['wide','กว้าง 2 ช่อง'],['big','ใหญ่ 2×2']]}):'')+img('ภาพที่ '+(i+1)+' สำหรับโหมดมืด',path+'.items.'+i+'.dark',{nocrop:1,empty:'ไม่บังคับ'})}).join('')+'</details>':'')+fld('คำอธิบาย',path+'.cap',{opt:1});break;
   case 'video':f=fld('ลิงก์วิดีโอ',path+'.src',{type:/^data:/.test(b.src||'')?'':'url',ph:'วางลิงก์ YouTube / Vimeo / Google Drive',tip:'วางลิงก์ หน้าเว็บจะฝังวิดีโอให้เอง\nหรืออัปโหลด MP4 สั้นๆ ไม่เกิน 3 MB',hint:/^data:/.test(b.src||'')?'ใช้ไฟล์ที่อัปโหลดแล้ว':''})+'<button type="button" class="btn outlined sm vid-up" data-vidup="'+path+'.src"><span class="ms" aria-hidden="true">upload</span>อัปโหลดไฟล์ MP4</button>'+fld('คำอธิบาย',path+'.cap',{opt:1});f+=fld('การเล่น',path+'.loop',{opts:[['','มีปุ่มเล่น'],['1','เล่นวนเองแบบไม่มีเสียง (เหมาะกับคลิปสั้น)']]});break;
   case 'ba':f='<div class="row2">'+img('ภาพก่อนแก้',path+'.before',{cls:'wide',opt:1,empty:'ว่างไว้ จะใช้ภาพก่อนแก้จาก “ภาพรวมงาน”'})+img('ภาพหลังแก้',path+'.after',{cls:'wide',opt:1,empty:'ว่างไว้ จะใช้ภาพหลังแก้จาก “ภาพรวมงาน”'})+'</div>';f+='<p class="hint">ค่าด้านล่างใช้กับทั้งภาพก่อนและหลัง ภาพจะตรงกันเสมอ</p><div class="row2">'+fld('การวางภาพ',path+'.fit',{opts:[['cover','เต็มกรอบ'],['contain','พอดีกรอบ']]})+fld('พื้นหลัง',path+'.bg',{opts:[['','เทาอ่อน'],['white','ขาว'],['cream','ครีม'],['dark','เข้ม']]})+'</div><div class="row2">'+fld('ซูม',path+'.zoom',{opts:[['80','80%'],['90','90%'],['100','100%'],['110','110%'],['125','125%'],['150','150%'],['200','200%']]})+fld('เลื่อนซ้ายขวา',path+'.ox',{opts:[['-20','ซ้าย 20%'],['-10','ซ้าย 10%'],['0','กลาง'],['10','ขวา 10%'],['20','ขวา 20%']]})+'</div>'+fld('คำบรรยายใต้ภาพ',path+'.cap',{opt:1,ph:'เช่น หน้าแรกก่อนและหลังออกแบบใหม่'})+'<div class="row2">'+fld('เครดิตภาพ',path+'.credit',{opt:1,ph:'เช่น Before image: © Siam Commercial Bank',hint:'ใส่เมื่อใช้ภาพของคนอื่น'})+fld('ลิงก์ต้นทาง',path+'.href',{opt:1,ph:'เช่น scb.co.th'})+'</div>';break;
   case 'out':f=fld('หัวข้อ',path+'.title',{opt:1,ph:'สิ่งที่ส่งมอบ',hint:'เว้นว่างไว้ จะใช้คำว่า สิ่งที่ส่งมอบ'})+chips('รายการ',path+'.items',{sug:'out',quick:4});break;
   case 'steps':f=prs('ขั้นตอน',path+'.items',[{i:0,ph:'ชื่อขั้น เช่น สัมภาษณ์',lab:'ชื่อขั้น'},{i:1,ph:'ทำอะไร เช่น คุย 8 คน',lab:'คำอธิบาย',w:'minmax(0,1.4fr)'},{i:2,ph:'เวลา เช่น 4–5 ชม.',lab:'ระยะเวลา',w:'minmax(0,.6fr)'},{i:4,ph:'badge คั่นด้วย , เช่น Persona, Low-fi',lab:'badge',w:'minmax(0,1fr)'}],{add:'เพิ่มขั้น',blank:['','','','','']})+fld('ไอคอนหน้าแต่ละขั้น',path+'.icons',{opts:[['off','ไม่มีไอคอน (จุดแบบเดิม)'],['on','มีไอคอน']]})+'<p class="hint">เปิดไอคอนแล้ว ระบบใส่ไอคอนตามลำดับให้เอง</p>';break;
   case 'stats':f=fld('แบบ',path+'.style',{opts:[['','เรียบ มีเส้นคั่น (แบบเดิม)'],['big','ตัวเลขใหญ่ ไม่มีกล่อง'],['cards','การ์ดสี']]})+prs('ตัวเลข',path+'.items',[{i:0,ph:'เช่น +18%',lab:'ตัวเลข',w:'minmax(0,.7fr)'},{i:1,ph:'ความหมาย เช่น โอนสำเร็จเพิ่ม',lab:'ความหมาย',w:'minmax(0,1.3fr)'},{i:2,ph:'good / bad',lab:'ความหมายดีหรือแย่',w:'minmax(0,.6fr)'},{i:3,ph:'ไอคอน เช่น group',lab:'ไอคอน',w:'minmax(0,.6fr)'},{i:4,ph:'#B9B4FF',lab:'สีการ์ด',w:'minmax(0,.6fr)'}],{add:'เพิ่มตัวเลข',blank:['','','','',''],hint:'ใส่แค่ตัวเลขที่เกิดขึ้นจริง ยังไม่มีก็ใส่ — ไว้ก่อน\nแบบตัวเลขใหญ่: good = สีเขียว · bad = สีแดง · ว่าง = สีตัวหนังสือ\nแบบการ์ดสี: สีการ์ดเว้นว่างได้ ระบบเลือกให้\nตัวเลขนับขึ้นตอนเลื่อนถึง'});break;
   case 'deliv':f=fld('แบบ',path+'.style',{opts:[['','ไอคอน + ชื่อ + จำนวน'],['cards','การ์ดมีรูปพรีวิว']]})+prs('สิ่งที่ส่งมอบ',path+'.items',[{i:0,ph:'เช่น Wireframe',lab:'ชื่อ'},{i:1,ph:'เช่น 8 หน้าจอ',lab:'จำนวน / รายละเอียด'},{i:2,ph:'อัตโนมัติ',lab:'ไอคอน',w:'minmax(0,.6fr)'},{i:4,ph:'เลขบท เช่น 5 หรือลิงก์',lab:'กดแล้วไป',w:'minmax(0,.8fr)'}],{add:'เพิ่มรายการ',blank:['','','','',''],hint:'ไอคอนเลือกให้เองจากชื่อ แก้ได้\nกดแล้วไป: ใส่เลขบทเพื่อเลื่อนไปบทนั้น หรือวางลิงก์ เช่น Figma'})+(b.style==='cards'&&(b.items||[]).length?'<details class="gal-more"><summary>รูปพรีวิวของแต่ละการ์ด</summary>'+(b.items||[]).map(function(x,i){return img('รูปพรีวิว · '+((x&&x[0])||('รายการที่ '+(i+1))),path+'.items.'+i+'.3',{nocrop:1,empty:'ไม่บังคับ ไม่ใส่ = ไอคอน'})}).join('')+'</details>':'');break;
   case 'links':f=prs('ลิงก์',path+'.items',[{i:1,ph:'ชื่อ เช่น ดู prototype',lab:'ชื่อลิงก์'},{i:3,ph:'เช่น figma.com/…',lab:'ลิงก์',url:1,w:'minmax(0,1.3fr)'}],{add:'เพิ่มลิงก์',blank:['open_in_new','','',''],hint:'ไอคอนและชื่อเว็บใส่ให้เองจากลิงก์'});f+=fld('แบบ',path+'.style',{opts:[['card','การ์ด (แบบเดิม)'],['pill','ปุ่มมีไอคอน'],['row','แถวรายการ'],['icon','ไอคอนกลมล้วน'],['preview','การ์ดพรีวิวมีรูป']]});var lki=b.items||[];if(b.style==='preview'&&lki.length)f+='<details class="gal-more"><summary>รูปพรีวิวของแต่ละลิงก์</summary>'+lki.map(function(l,i){return img('รูปพรีวิว · '+((l&&l[1])||('ลิงก์ที่ '+(i+1))),path+'.items.'+i+'.5',{nocrop:1,empty:'แนวนอน เช่น ภาพหน้าเว็บ หรือภาพแอป'})}).join('')+'</details>';f+=fld('ตำแหน่ง',path+'.head',{opts:[['','ในบทนี้'],['1','ย้ายไปเป็นปุ่มที่หัวเคส (ข้างปุ่มเริ่มอ่าน)']]});var lki=b.items||[];if(lki.length)f+='<div class="fld"><span class="lb"><span>ไอคอนของแต่ละลิงก์</span>'+info('ไม่เลือก = ระบบเลือกให้จากลิงก์\nเลือกได้จาก Google Material (มนเส้น) หรือโลโก้แบรนด์')+'</span><div class="lk-ics">'+lki.map(function(l,i){return '<button type="button" class="btn outlined sm lk-ic" data-icopick="'+path+'.items.'+i+'.4" aria-label="เลือกไอคอนของ '+esc(l[1]||('ลิงก์ที่ '+(i+1)))+'">'+icoHTML(l[4],l[0])+'<span>'+esc(l[1]||('ลิงก์ที่ '+(i+1)))+'</span></button>'}).join('')+'</div></div>';
   if(b.style==='pill')f+=fld('ปุ่มแรก',path+'.tone',{opts:[['primary','ปุ่มหลัก (สีของเว็บ)'],['outline','ขอบบางทุกปุ่ม']]});break;
   case 'persona':f=fld('หน้าตา',path+'.style',{opts:[['editorial','แบบบทความ (ไม่มีกล่อง)'],['card','แบบการ์ด (ซ้ายตัวละคร ขวาเนื้อหา)']]})+'<div class="row2">'+fld('อีโมจิแทนตัว',path+'.emoji',{max:/^face:/.test(String((get(D,path)||{}).emoji||''))?0:4,ph:'เช่น 👩',tip:'ใส่อีโมจิ 1 ตัว หรืออัปโหลดรูปด้านล่างแทน'})+fld('ชื่อ',path+'.name',{ph:'เช่น Pim'})+'</div>'+img('รูปแทนตัว (ไม่บังคับ)',path+'.img',{opt:1,empty:'ใช้อีโมจิแทนได้'})+fld('บทบาท',path+'.role',{ph:'เช่น Small shop owner'})+chips('ลักษณะ',path+'.traits',{opt:1,ph:'เช่น Busy all day'})+fld('คำพูดหรือเรื่องสั้นๆ',path+'.quote',{area:1,rows:3,opt:1})+prs('ข้อมูลย่อ',path+'.facts',[{i:0,ph:'เช่น อายุ',lab:'หัวข้อ',w:'minmax(0,.7fr)'},{i:1,ph:'เช่น 34',lab:'ค่า'}],{add:'เพิ่มข้อมูล',blank:['','']})+fld('เป้าหมาย (บรรทัดละข้อ)',path+'.goals',{area:1,rows:3,opt:1})+fld('ปัญหา (บรรทัดละข้อ)',path+'.pains',{area:1,rows:3,opt:1})+fld('พฤติกรรม (บรรทัดละข้อ)',path+'.behav',{area:1,rows:3,opt:1})+fld('หมายเหตุใต้ภาพ',path+'.note',{opt:1,ph:'เช่น Based on 3 user interviews'});break;
   case 'journey':var jv=function(k,lab){var V=b[k]||{},ln=String(V.lanes||'').split(';');return '<h4 class="blk-sub">'+lab+'</h4><div class="row2">'+fld('ชื่อแท็บ',path+'.'+k+'.label',{ph:k==='asis'?'As-is':'To-be'})+fld('หัวข้อความคาดหวัง',path+'.'+k+'.expectT',{ph:'Expectations'})+'</div>'+fld('ความคาดหวัง (บรรทัดละข้อ)',path+'.'+k+'.expect',{area:1,rows:3,opt:1})+((D.profile.faces||[]).length?'<p class="hint">หน้าของคุณที่ใช้แทนอีโมจิได้: '+(D.profile.faces||[]).map(function(x){return 'face:'+x[0]+' ('+x[1]+')'}).join(' · ')+'</p>':'')+fld('ชื่อแถว (คั่นด้วย ;)',path+'.'+k+'.lanes',{ph:'Actions;Emotions;Pain points;Opportunities',tip:'แถวที่ 1 = สิ่งที่ทำ · 2 = ความรู้สึก · 3 และ 4 = ปัญหา / โอกาส\nเว้นแถวไหนว่าง แถวนั้นไม่ขึ้นบนเว็บ'})+prs('ขั้นตอน',path+'.'+k+'.stages',[{i:0,ph:'ชื่อขั้น',lab:'ขั้น'},{i:1,ph:ln[0]||'สิ่งที่ทำ',lab:ln[0]||'สิ่งที่ทำ'},{i:2,ph:'คำพูด เช่น “เดี๋ยวค่อยจด”',lab:ln[1]||'ความรู้สึก'},{i:3,ph:'อีโมจิ หรือ face:ชื่อ',lab:'อีโมจิ',w:'minmax(0,.6fr)'},{i:4,ph:(ln[2]||'ปัญหา')+' (คั่นข้อด้วย ;)',lab:ln[2]||'ปัญหา'},{i:5,ph:(ln[3]||'โอกาส')+' (คั่นข้อด้วย ;)',lab:ln[3]||'โอกาส'}],{add:'เพิ่มขั้น',blank:['','','','','','']})};
     f='<div class="row2">'+fld('อีโมจิแทนตัว',path+'.emoji',{max:/^face:/.test(String((get(D,path)||{}).emoji||''))?0:4,ph:'เช่น 👩'})+fld('ชื่อ',path+'.name',{ph:'เช่น Pim'})+'</div>'+fld('สถานการณ์',path+'.scenario',{area:1,rows:2,opt:1})+fld('หน้าตา',path+'.style',{opts:[['grid','ตาราง (bento)'],['curve','เส้นอารมณ์']]})+jv('asis','แบบเดิม (As-is)')+jv('tobe','แบบใหม่ (To-be) · ไม่ใส่ขั้นตอน = ไม่มีปุ่มสลับ');break;
   case 'flow':f=fld('หัวข้อ',path+'.title',{ph:'เช่น Main user flow',opt:1})+fld('คำอธิบายสั้น',path+'.sub',{opt:1})+fld('ป้ายเสริม',path+'.note',{opt:1})+prs('ช่องทาง',path+'.lanes',[{i:0,ph:'เช่น In LINE',lab:'ชื่อช่องทาง'}],{add:'เพิ่มช่องทาง',blank:['','']})+icRow('ไอคอนของช่องทาง',path+'.lanes',b.lanes,1,'ช่องทาง')+prs('ขั้นตอน',path+'.steps',[{i:0,ph:'ชื่อขั้น',lab:'ชื่อขั้น'},{i:1,ph:'ทำอะไร',lab:'คำอธิบาย',w:'minmax(0,1.4fr)'},{i:2,ph:'ช่องทางที่ (1, 2…)',lab:'ช่องทาง',w:'minmax(0,.4fr)'},{i:4,ph:'ป้าย คั่นด้วย ;',lab:'ป้าย'}],{add:'เพิ่มขั้น',blank:['','','1','','']})+icRow('ไอคอนของแต่ละขั้น',path+'.steps',b.steps,3,'ขั้น');break;
   case 'type':f=fld('ชื่อฟอนต์',path+'.font',{ph:'เช่น Prompt',hint:'ใช้ชื่อจาก Google Fonts ระบบโหลดฟอนต์ให้เอง'})+fld('สีไล่ของชื่อฟอนต์',path+'.grad',{opt:1,ph:'#F5A441 #E0782A',hint:'ใส่รหัสสี 2 ตัวเว้นวรรค ชื่อฟอนต์และชื่อกลุ่มจะไล่สีตามนี้ ไม่ใส่ = สีตัวหนังสือปกติ'})+fld('คำอธิบาย',path+'.note',{opt:1,ph:'เช่น ฟอนต์หลักของแอป ใช้ทั้งภาษาไทยและตัวเลข'})+fld('ตัวอักษรตัวอย่าง',path+'.chars',{area:1,rows:3,opt:1,ph:'เช่น กขฃค… / 0123456789 ฿ %'})+fld('ข้อความตัวอย่าง',path+'.sample',{opt:1,ph:'เช่น นากนับ 1,250'})+prs('ขนาดตัวอักษร',path+'.rows',[{i:0,ph:'กลุ่ม เช่น Display',lab:'กลุ่ม'},{i:1,ph:'ชื่อขนาด เช่น Large',lab:'ชื่อขนาด'},{i:2,ph:'px',lab:'ขนาด (px)',w:'minmax(0,.45fr)'},{i:3,ph:'400',lab:'น้ำหนัก',w:'minmax(0,.45fr)'}],{add:'เพิ่มขนาด',blank:['','','16','400',''],hint:'แถวที่กลุ่มเหมือนแถวก่อนหน้า ไม่ต้องพิมพ์กลุ่มซ้ำ เว้นว่างได้'});break;
   case 'icons':f=fld('ชื่อไอคอน',path+'.names',{area:1,rows:5,ph:'account_balance add arrow_back …',hint:'ชื่อจาก Google Material Symbols คั่นด้วยเว้นวรรค ใส่ชื่อจาก Iconify ได้ เช่น simple-icons:figma'})+fld('ป้ายต่อท้ายจำนวน',path+'.unit',{opt:1,ph:'เช่น icons in use'})+fld('คำอธิบาย',path+'.note',{area:1,rows:2,opt:1});break;
   case 'tflow':var tfs=b.steps||[];f=fld('สีเน้น',path+'.acc',{opt:1,ph:'#B8600E',hint:'สีของไอคอนและป้ายขั้น ไม่ใส่ = สีหลักของเว็บ'})+prs('ขั้นตอน',path+'.steps',[{i:0,ph:'ป้าย เช่น Design in Figma',lab:'ป้าย'},{i:1,ph:'หัวข้อขั้น',lab:'หัวข้อ'},{i:2,ph:'อธิบายสั้นๆ',lab:'คำอธิบาย',w:'minmax(0,1.4fr)'},{i:3,ph:'ไอคอน เช่น palette',lab:'ไอคอน',w:'minmax(0,.6fr)'},{i:4,ph:'ภาพประกอบ (ดูวิธีพิมพ์ด้านล่าง)',lab:'ภาพประกอบ',w:'minmax(0,1.2fr)'},{i:5,ph:'คำใต้ภาพประกอบ',lab:'คำใต้ภาพ'}],{add:'เพิ่มขั้น',blank:['','','','','','',''],hint:'ภาพประกอบ: A > B > C = ลำดับ · 1,452 tokens = ตัวเลขใหญ่ · a <> b = แปลงชื่อ · ขึ้นบรรทัดใหม่แต่ละข้อ ขึ้นต้น ✓ หรือ ✗ = รายการทำ/ไม่ทำ'})+(tfs.length?'<details class="gal-more"><summary>รูปประกอบของแต่ละขั้น</summary>'+tfs.map(function(x,i){return img('รูปของขั้นที่ '+(i+1)+((x&&x[1])?' · '+x[1]:''),path+'.steps.'+i+'.6',{nocrop:1,empty:'ไม่บังคับ'})}).join('')+'</details>':'');break;
   case 'palette':f=fld('หัวข้อ',path+'.title',{opt:1,ph:'เช่น Light theme'})+fld('คำอธิบายสั้น',path+'.sub',{opt:1})+prs('กลุ่มสี',path+'.groups',[{i:0,ph:'เช่น Brand',lab:'ชื่อกลุ่ม'},{i:1,ph:'ใช้ทำอะไร',lab:'ใช้ทำอะไร'},{i:2,ph:'50 #FAFBFB; 100 #F5F7F7; …',lab:'เฉดสี',w:'minmax(0,2fr)'}],{add:'เพิ่มกลุ่มสี',blank:['','',''],hint:'เฉดสีพิมพ์เป็น ชื่อเฉด ตามด้วยรหัสสี คั่นแต่ละเฉดด้วย ;'});break;
   case 'prio':f=prs('ฟีเจอร์',path+'.items',[{i:0,ph:'ชื่อฟีเจอร์',lab:'ฟีเจอร์'},{i:1,ph:'ช่อง 1–4',lab:'ช่อง',w:'minmax(0,.35fr)'},{i:2,ph:'✓ = หลัก',lab:'หลัก',w:'minmax(0,.35fr)'},{i:3,ph:'ทำไม (กดดูบนเว็บ)',lab:'เหตุผล',w:'minmax(0,1.4fr)'}],{add:'เพิ่มฟีเจอร์',blank:['','1','',''],hint:'ช่อง 1 = ทำก่อน · 2 = วางแผนให้ดี · 3 = ทำเมื่อว่าง · 4 = ไว้ทีหลัง · ใส่ ✓ = ฟีเจอร์หลัก'})+fld('หัวข้อเหตุผล',path+'.whyT',{opt:1,ph:'เช่น Why start in LINE?'})+fld('ทำไมจัดแบบนี้',path+'.why',{area:1,rows:3,opt:1})+fld('เกณฑ์ที่ใช้ (บรรทัดละข้อ)',path+'.crit',{area:1,rows:2,opt:1});break;
   case 'table':var tc=b.cols||[];f=fld('หัวคอลัมน์แรก',path+'.head',{ph:'เช่น Feature'})+prs('คอลัมน์ (ตัวเลือกที่เทียบ)',path+'.cols',[{i:0,ph:'ชื่อ เช่น NakNub',lab:'ชื่อ'},{i:1,ph:'คำอธิบายสั้น เช่น LINE + web',lab:'คำอธิบาย'}],{add:'เพิ่มคอลัมน์',blank:['','']})
     +prs('แถว (คุณสมบัติ)',path+'.rows',[{i:0,ph:'คุณสมบัติ',lab:'คุณสมบัติ'},{i:1,ph:'คำอธิบาย (ไม่บังคับ)',lab:'คำอธิบาย'}].concat(tc.map(function(c,j){return {i:2+j,ph:(c[0]||('คอลัมน์ '+(j+1)))+': ✓ / — / ข้อความ',lab:c[0]||('คอลัมน์ '+(j+1))}})),{add:'เพิ่มแถว',blank:['',''].concat(tc.map(function(){return ''})),hint:'พิมพ์ ✓ = มี · — = ไม่มี · ✓ ตามด้วยข้อความ = มีพร้อมหมายเหตุ เช่น ✓ Paid plan'})
     +(tc.length?'<div class="fld"><span class="lb"><span>โลโก้บนหัวคอลัมน์</span>'+info('ไม่บังคับ\nเลือกโลโก้แบรนด์ ไอคอน หรืออัปโหลดรูปโลโก้ของคุณ\nบนเว็บขึ้นเป็นวงกลมเหนือชื่อ')+'</span><div class="lk-ics">'+tc.map(function(c,j){return '<button type="button" class="btn outlined sm lk-ic" data-up data-icopick="'+path+'.cols.'+j+'.2" aria-label="เลือกโลโก้ของ '+esc(c[0]||('คอลัมน์ '+(j+1)))+'">'+(c[2]?icoHTML(c[2]):'<span class="ms" aria-hidden="true">add_photo_alternate</span>')+'<span>'+esc(c[0]||('คอลัมน์ '+(j+1)))+'</span></button>'}).join('')+'</div></div>':'')+fld('ไฮไลต์คอลัมน์',path+'.hi',{opts:[['','ไม่ไฮไลต์']].concat(tc.map(function(c,j){return [String(j),c[0]||('คอลัมน์ '+(j+1))]}))})+fld('คำอธิบายใต้ตาราง',path+'.cap',{opt:1});break;
   case 'ai':f=prs('แบ่งงาน',path+'.rows',[{i:0,ph:'เช่น AI ทำ',lab:'ใครทำ',w:'minmax(0,.6fr)'},{i:1,ph:'ทำอะไร',lab:'รายละเอียด',w:'minmax(0,1.4fr)'}],{add:'เพิ่มแถว'});break;
  }
  return '<div class="blk" data-i="'+bi+'"><div class="blk-h">'+hdl(t[1])+'<b><span class="ms" aria-hidden="true">'+t[2]+'</span>'+t[1]+'</b>'+(t[4]?info(t[4]):'')+'<button type="button" class="btn ghost icon sm" data-delin="'+path.replace(/\.\d+$/,'')+'" data-i="'+bi+'" aria-label="ลบบล็อก'+t[1]+'"><span class="ms" aria-hidden="true">delete</span></button></div>'+f+'</div>'}
/* แผงหน้ารายละเอียด */
/* โครงเรื่อง: [id, ชื่อ, สายงาน, [[ชื่อบท, [บล็อก], คำใบ้]], คำอธิบาย] */
var TPL=[
 ['short','เล่าสั้น','ทั่วไป',[['เรื่องย่อ',['p','image'],'ทำอะไร ให้ใคร และได้ผลอย่างไร เล่า 2–3 ประโยค']],'บทเดียวจบ ใส่รูปประกอบได้ เพิ่มบททีหลังได้'],
 ['basic','พื้นฐาน','ทั่วไป',[['โจทย์',['p'],'ปัญหาหรือเป้าหมายของงานนี้ 1–2 ประโยค'],['ทางแก้',['p','image'],'สิ่งที่ออกแบบหรือสร้าง'],['ผลลัพธ์',['stats','p'],'สิ่งที่เปลี่ยนไปหลังปล่อยใช้งาน']],'สั้น อ่านจบเร็ว เหมาะกับงานเล็ก'],
 ['star','เล่าแบบ STAR','ทั่วไป',[['สถานการณ์',['p'],'ตอนนั้นเกิดอะไรขึ้น ทำให้ใคร'],['หน้าที่ของฉัน',['p'],'คุณรับผิดชอบส่วนไหน'],['สิ่งที่ทำ',['p','gallery'],'ลงมือทำอะไรบ้าง'],['ผลลัพธ์',['stats','p'],'ผลที่เกิดขึ้นจริง']],'แบบที่คนสัมภาษณ์งานคุ้นเคย'],
 ['ux','UX case study เต็ม','UX/UI',[['ภาพรวม',['p'],'งานนี้คืออะไร ทำให้ใคร'],['ปัญหา',['p','quote'],'ผู้ใช้เจออะไร'],['Research',['p','quote','image'],'คุยกับใคร กี่คน ใช้วิธีไหน'],['Insight',['callout','p'],'สิ่งสำคัญที่ค้นพบ'],['Design',['gallery','p'],'หน้าจอที่ออกแบบ และเหตุผล'],['ทดสอบกับผู้ใช้',['p','stats'],'ผลทดสอบ และสิ่งที่แก้'],['ผลลัพธ์และสิ่งที่ได้เรียนรู้',['stats','p'],'ถ้าทำใหม่จะทำอะไรต่าง']],'ครบทุกช่วง เหมาะกับงานหลักของ portfolio'],
 ['dt','Design thinking','UX/UI',[['Research',['p','quote'],'เข้าใจผู้ใช้'],['Define',['callout'],'สรุปปัญหาที่จะแก้'],['Ideate',['p','image'],'ไอเดียที่ลอง'],['Prototype',['gallery'],'ต้นแบบที่ทำ'],['Test',['p','stats'],'ผลทดสอบ']],'5 ขั้นตามกระบวนการ design thinking'],
 ['ui','UI / Visual design','UX/UI',[['โจทย์',['p'],'ทำหน้าตาอะไร ให้ใคร'],['ทิศทางและ Moodboard',['gallery','p'],'แรงบันดาลใจและเหตุผล'],['ระบบที่ใช้',['image','p'],'สี ตัวอักษร component'],['หน้าจอจริง',['gallery'],'หน้าจอทั้งหมด'],['ก่อน / หลัง',['ba'],'']],'เน้นภาพ เล่าน้อย'],
 ['research','งานวิจัย (Research)','Research',[['คำถามวิจัย',['p'],'อยากรู้อะไร ทำไม'],['วิธีวิจัย',['steps'],'วิธีที่ใช้และจำนวนคน'],['สิ่งที่เจอ',['callout','quote'],'ข้อค้นพบพร้อมหลักฐาน'],['ข้อเสนอ',['p'],'ทีมควรทำอะไรต่อ'],['ผลกระทบ',['stats','p'],'ทีมเอาไปใช้แล้วเกิดอะไร']],'เล่าจากคำถามไปถึงข้อเสนอ'],
 ['dev','Dev project','Developer',[['โจทย์',['p'],'สร้างอะไร แก้ปัญหาอะไร'],['Tech stack',['out'],''],['โครงสร้างระบบ',['image','p'],'ภาพ architecture และเหตุผล'],['สิ่งที่ท้าทาย',['p','callout'],'ปัญหายากที่แก้ได้'],['Demo',['video','links'],''],['ผลลัพธ์',['stats','p'],'']],'โชว์โค้ด ระบบ และ demo'],
 ['ds','Design system','Design system',[['ปัญหาเดิม',['p','image'],'ทำไมต้องมี design system'],['Audit',['gallery'],'ของเดิมที่ไม่ตรงกัน'],['Foundation',['image','p'],'สี ตัวอักษร ระยะห่าง'],['Components',['gallery'],''],['การนำไปใช้',['p','stats'],'ทีมใช้แล้วเร็วขึ้นแค่ไหน']],'จากปัญหาไปถึงการนำไปใช้'],
 ['brand','Branding','Branding',[['Brief',['p'],'โจทย์ของแบรนด์'],['Moodboard',['gallery'],''],['Concept',['p','image'],'ไอเดียหลัก'],['งานจริง',['gallery'],''],['การนำไปใช้',['gallery','p'],'บนสื่อจริง']],'เน้นภาพงานจริง'],
 ['aiw','งานที่ใช้ AI','AI',[['โจทย์',['p'],'ใช้ AI แก้ปัญหาอะไร'],['AI ทำ / คนทำ',['ai'],''],['Prompt ที่ใช้',['prompt'],''],['Demo',['video'],''],['ผลลัพธ์',['stats','p'],'']],'โชว์ว่าใช้ AI อย่างไร และคนคุมตรงไหน']];
function tplOf(c){var t=(c.chapters||[]).map(function(x){return x.t}).join('|');for(var i=0;i<TPL.length;i++)if(TPL[i][3].map(function(x){return x[0]}).join('|')===t)return TPL[i];return null}
function tplName(c){var t=tplOf(c);return t?'โครง '+t[1]:'จัดเอง'}
function tplChapters(id){var t=TPL.filter(function(x){return x[0]===id})[0];return t[3].map(function(ch){return{t:ch[0],b:ch[1].map(function(bt,i){return newBlk(bt,i===0?ch[2]:'')})}})}
function tplRec(k){var c=D.cases[k]||{},w=mainOf(k),q=[c.cat,c.role,(c.scope||[]).join(' '),w&&w.cat,D.profile.role].join(' ').toLowerCase(),r=[];
  if(/research|วิจัย/.test(q))r.push('research');if(/front|dev|engineer|code|โค้ด/.test(q))r.push('dev');if(/design system/.test(q))r.push('ds');if(/brand|graphic|visual/.test(q))r.push('brand','ui');if(/\bai\b|prompt/.test(q))r.push('aiw');if(/ux|ui|product|mobile|web|app/.test(q))r.push('ux','dt');
  r=r.filter(function(x,i){return r.indexOf(x)===i});return r.length?r.slice(0,3):['ux','basic']}
function isPristine(c){return (c.chapters||[]).every(function(ch){return (ch.b||[]).every(blkEmpty)})}
function tplWire(t){return '<p class="pv-t">'+esc(t[1])+'</p><p class="pv-d">'+esc(t[4])+'</p><ol class="pv-ch">'+t[3].map(function(ch,i){return '<li><span class="pv-n">'+(i+1)+'</span><span class="pv-b"><b>'+esc(ch[0])+'</b>'+ch[1].map(wf).join('')+'</span></li>'}).join('')+'</ol>'}
function sideView(k){var p='cases.'+k,c=D.cases[k];c.chapters=c.chapters||[];var isMain=!!mainOf(k);
  var hw=mainOf(k)||(side&&side.from&&D.works[idx(D.works,side.from)]),hn=hw?(hw.caseIds||[]).filter(function(x){return D.cases[x]}).indexOf(k):0,hp=hn>0?".cp-part[data-case='"+k+"']":'',hSum=hp?hp+' .cp-sum':'#cpSum',hMeta=hp?hp+' .cp-meta':'#cpMeta',hCh=function(ci){return ".cp-ch[data-case='"+k+"'][data-ci='"+ci+"']"};
  var cur=tplName(c);
  return grp('ภาพรวมงาน',(isMain?'':fld('ชื่อ Case study',p+'.title',{max:80,ph:'เช่น ช่วง research',hl:hp?hp+' .cp-pt':'#cpTitle'}))+
   fld('สรุป 1 ประโยค',p+'.sum',{area:1,rows:2,max:90,ai:'sum',opt:1,hl:hSum})+
   fld('โจทย์หรือปัญหา',p+'.teaser.problem',{area:1,rows:2,ai:'problem',opt:1,ph:'ผู้ใช้เจออะไร ทำไมต้องแก้'})+
   fld('ทางแก้',p+'.teaser.solution',{area:1,rows:2,ai:'solution',opt:1,ph:'คุณออกแบบหรือทำอะไร'})+
   fld('ผลลัพธ์',p+'.teaser.result',{opt:1,ph:'เช่น ผู้ใช้โอนเงินสำเร็จเพิ่มขึ้น 18%',tip:'ใส่แค่ตัวเลขที่เกิดขึ้นจริง\nยังไม่มีก็เว้นว่างไว้\nหน้าเว็บจะไม่โชว์บรรทัดนี้'})+
   fld('สีประจำโปรเจกต์',p+'.color',{opt:1,ph:'#609D97',hint:'ใส่รหัสสี เช่น สีแบรนด์ของงานนี้ จะใช้ที่แถบหัว เลขบท สารบัญ ลิงก์ และพื้นการ์ดอ่อน ระบบปรับเฉดให้อ่านออกเอง · ไม่ใส่ = สีของเว็บ'})+'<div class="row2">'+fld('บทบาทของคุณ',p+'.role',{sug:'role',opt:1,ph:fpk().ph.role,hl:hMeta})+dur(p)+'</div>'+fld('ทีม',p+'.team',{opt:1,hl:hMeta,ph:fpk().ph.team,tip:'ใส่ตำแหน่งกับจำนวนคน (รวมคุณ)\nทำคนเดียว พิมพ์ว่า “ทำคนเดียว”'})+chips('ส่วนที่คุณทำ',p+'.scope',{opt:1,sug:'scope',quick:4,hl:hMeta,ph:'เช่น Research · UI · Prototype',tip:'ใส่เฉพาะส่วนที่คุณลงมือทำเอง\nบนเว็บขึ้นเป็น “ขอบเขตงาน”'})+
   '<div class="row2">'+img('ภาพก่อนแก้',p+'.teaser.before',{cls:'wide',opt:1,empty:'หน้าจอเดิม ก่อนออกแบบใหม่'})+img('ภาพหลังแก้',p+'.teaser.after',{cls:'wide',opt:1,empty:'หน้าจอหลังออกแบบ\nขนาดเท่าภาพก่อนแก้'})+'</div>',
   {d:isMain?'ส่วนบนสุดของหน้า ใช้ชื่องาน “'+(mainOf(k).title||'ผลงานใหม่')+'” กรอกเท่าที่มีก็พอ':'ส่วนบนสุดของหน้า กรอกเท่าที่มีก็พอ',tip:isMain?'โจทย์ ทางแก้ และผลลัพธ์ตรงนี้\nใช้ในส่วน “ผลงานเด่น” บนหน้าแรกด้วย':''})+
  sw('ขึ้นป้าย “ข้อมูลตัวอย่าง” บนหน้านี้','',{val:!c.real,data:'data-realsw="'+k+'"',sub:'บอกคนดูว่าหน้านี้ยังเป็นตัวอย่าง ปิดได้เมื่อเนื้อหาเป็นของจริงหมดแล้ว'})+
  '<div class="grp grp-near"><div class="grp-h"><h3>โครงเรื่อง'+info('เลือกแล้วได้บทพร้อมบล็อกแนะนำ\nเปลี่ยนชื่อ เพิ่ม ลบ หรือลากเรียงบทได้ทีหลัง\nชี้ที่แต่ละแบบในเมนูเพื่อดูหน้าตาคร่าวๆ')+'</h3></div><button type="button" class="in dsel" id="tplB" data-menu="tpl:'+k+'" aria-haspopup="listbox" aria-expanded="false"><span>'+esc(cur)+'</span><span class="ms" aria-hidden="true">expand_more</span></button></div>'+
  '<div class="grp"><div class="grp-h"><h3>บทในหน้า</h3></div><p class="grp-d">เนื้อหาหลักของหน้า ลาก ⠿ เพื่อเรียงบทและบล็อก</p><div data-list="'+p+'.chapters">'+c.chapters.map(function(ch,ci){var cp=p+'.chapters.'+ci;var ck=k+':'+ci,cop=CHO[ck]==null?ci===0:CHO[ck],cid='chb'+ci;return '<div class="chap'+(cop?'':' closed')+'" data-i="'+ci+'" data-hl="'+hCh(ci)+'"><div class="chap-h">'+hdl('บทที่ '+(ci+1))+'<span class="no">'+(ci+1)+'</span><input class="in" data-k="'+cp+'.t" value="'+esc(ch.t)+'" aria-label="ชื่อบทที่ '+(ci+1)+'"><span class="chap-n">'+(ch.b||[]).length+' บล็อก</span><button type="button" class="btn ghost icon chap-x" data-chapx="'+esc(ck)+'" aria-expanded="'+cop+'" aria-controls="'+cid+'" aria-label="'+(cop?'ยุบ':'กาง')+'บทที่ '+(ci+1)+'"><span class="ms" aria-hidden="true">expand_more</span></button><button type="button" class="btn ghost icon" data-delin="'+p+'.chapters" data-i="'+ci+'" aria-label="ลบบทที่ '+(ci+1)+'"><span class="ms" aria-hidden="true">delete</span></button></div>'+
   '<div class="chap-body" id="'+cid+'"><div data-list="'+cp+'.b">'+(ch.b||[]).map(function(b,bi){return blk(cp+'.b.'+bi,b,bi)}).join('')+'</div>'+
   ((ch.b||[]).length>=MAXBLK?'<p class="hint">บทนี้ครบ '+MAXBLK+' บล็อกแล้ว ถ้ายังมีเรื่องเล่าต่อ เพิ่มเป็นบทใหม่จะอ่านง่ายกว่า</p>':'<button type="button" class="btn text sm add-blk" data-menu="blk:'+cp+'.b" aria-haspopup="listbox" aria-expanded="false"><span class="ms" aria-hidden="true">add</span>เพิ่มบล็อก</button>')+'</div>'+'</div>'}).join('')+'</div>'+
  '<button type="button" class="btn outlined add-btn" data-addchap="'+p+'.chapters"><span class="ms" aria-hidden="true">add</span>เพิ่มบท</button></div>'}

/* ---------- บันทึก / ยกเลิก ---------- */
function curUnit(){var s=view.sub;if(!s)return view.tab==='profile'?U('obj','profile'):view.tab==='contact'?U('obj','contact'):view.tab==='look'?U('obj','look'):null;return U(s.kind,s.id)}
function isNewU(u){return u.kind!=='obj'&&uRead(S,u)===undefined}
function footFor(u,f,st,sv,cn,box){if(!u||uRead(D,u)===undefined){f.hidden=true;return}f.hidden=false;var d=dirty(u),nw=isNewU(u),he=hardErrs(box);
  if(he){st.innerHTML='<span class="ms ms-sm" aria-hidden="true">error</span>แก้ช่องที่ผิด '+he+' จุดก่อนบันทึก';sv.disabled=true;cn.disabled=!d&&!nw;return}
  st.innerHTML=nw?'<span class="dirt" aria-hidden="true"></span>ใหม่ ยังไม่บันทึก':d?'<span class="dirt" aria-hidden="true"></span>มีการแก้ที่ยังไม่บันทึก':'<span class="ms ms-sm" aria-hidden="true">check</span>บันทึกแล้ว';
  sv.disabled=!d&&!nw;cn.disabled=!d&&!nw}
/* v4: บันทึกจุดเดียวที่แถบบน · แถบบันทึกท้ายแผงเลิกใช้ (ข้อ 7) */
function foot(){$('edFoot').hidden=true}
function sideFoot(){$('sdFoot').hidden=true}
function saveUnit(u){
  if(u.kind==='works'){var w0=uRead(D,u);(w0.caseIds||[]).forEach(function(k,n){var c=D.cases[k];if(c&&!c.title&&w0.title&&n===0)c.title=w0.title;if(c)S.cases[k]=clone(c)})}
  uWrite(S,u,clone(uRead(D,u)));
  if(u.kind==='case'){(D.works||[]).forEach(function(w){if((w.caseIds||[]).indexOf(u.key)>=0){var si=idx(S.works,w.id);if(si<0)return;if((S.works[si].caseIds||[]).indexOf(u.key)<0)S.works[si].caseIds=(S.works[si].caseIds||[]).concat(u.key)}})}
  persistS();persist();render();say('บันทึกแล้ว')}
function cancelUnit(u){
  if(u.kind==='case'){var k=u.key,mw=mainOf(k);
   if(!S.cases[k]){if(mw){D.cases[k]=newCase(mw.title);say('ล้างเนื้อหาที่ยังไม่บันทึกแล้ว')}else{delete D.cases[k];(D.works||[]).forEach(function(w){w.caseIds=(w.caseIds||[]).filter(function(x){return x!==k})});side=null;say('ยกเลิกเรื่องใหม่แล้ว')}}
   else{D.cases[k]=clone(S.cases[k]);say('คืนค่าที่บันทึกล่าสุดแล้ว')}persist();render();return}
  if(isNewU(u)){var a=get(D,u.kind),i=idx(a,u.key),x=a[i];a.splice(i,1);(x.caseIds||[]).forEach(function(k){if(!S.cases[k])delete D.cases[k]});side=null;persist();go(view.tab,null);say('ยกเลิกรายการใหม่แล้ว');return}
  if(u.kind==='works'){var ks={};wCases(D,u.key).concat(wCases(S,u.key)).forEach(function(k){ks[k]=1});Object.keys(ks).forEach(function(k){if(S.cases[k])D.cases[k]=clone(S.cases[k]);else{delete D.cases[k];if(side&&side.k===k)side=null}})}
  uWrite(D,u,clone(uRead(S,u)));persist();render();say('คืนค่าที่บันทึกล่าสุดแล้ว')}
$('edSaveBtn').onclick=function(){var u=curUnit();if(u)saveUnit(u)};
/* ยกเลิก: ไม่มี modal ถาม · ทำทันทีแล้วให้เอาคืนได้จาก toast หรือ ⌘Z (ปุ่มกดได้เฉพาะตอนมีของที่ยังไม่บันทึก) */
$('edCancel').onclick=function(){var u=curUnit();if(!u)return;snap('ยกเลิกการแก้');cancelUnit(u);toast('ยกเลิกการแก้แล้ว',{label:'เลิกทำ',fn:undo})};
$('sdSave').onclick=function(){if(side)saveUnit(U('case',side.k))};
$('sdCancel').onclick=function(){if(side)cancelUnit(U('case',side.k))};
$('sdClose').onclick=function(){closeSide()};
document.addEventListener('keydown',function(e){if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(document.querySelector('.dlg'))return;var ae=document.activeElement;if(ae&&ae.blur&&ae.dataset&&ae.dataset.k){ae.blur();ae.focus({preventScroll:true})}if(allUnits().some(dirty))saveAll()}});

/* ---------- วาดแผง ---------- */
function TABS_ON(){return TABS.filter(function(t){return t[0]!=='process'||!D.setup||D.sections.process!==false||(D.process||[]).length})}
function tabs(){$('edTabs').innerHTML=TABS_ON().map(function(t){return '<button type="button" class="ed-tab" role="tab" id="tab-'+t[0]+'" aria-selected="'+(view.tab===t[0])+'" aria-controls="edBody" tabindex="'+(view.tab===t[0]?0:-1)+'" data-tab="'+t[0]+'"><span class="ms" aria-hidden="true">'+t[2]+'</span><span class="tl">'+t[1]+'</span></button>'}).join('')}
function layoutNav(){var w=innerWidth;$('ed').classList.toggle('rail',w>=720&&(w<1280||!!side));$('edTabs').setAttribute('aria-orientation',w<720?'horizontal':'vertical')}
function keepFocus(){var ae=document.activeElement;if(!ae||ae===document.body)return null;var cw=ae.closest&&ae.closest('[data-chips]');return{k:ae.dataset&&ae.dataset.k,chips:cw&&cw.dataset.chips,id:ae.id&&/^(edHex)$/.test(ae.id)?ae.id:null,ss:ae.selectionStart}}
function restoreFocus(f){if(!f)return;var el=f.k?document.querySelector('[data-k="'+f.k+'"]'):f.chips?document.querySelector('[data-chips="'+f.chips+'"] input'):f.id?$(f.id):null;if(!el)return;el.focus({preventScroll:true});try{if(f.ss!=null&&el.setSelectionRange&&(el.tagName==='TEXTAREA'||/^(text|search|url|tel)$/.test(el.type)))el.setSelectionRange(f.ss,f.ss)}catch(e){}}
function render(focusHead){derive(D);if($('edTabs').children.length!==TABS_ON().length)tabs();ERR=errs(true);var s=view.sub,h,f=focusHead?null:keepFocus();var ns=noSug;noSug=true;
  if(s&&idx(get(D,s.kind),s.id)<0){view.sub=s=null}
  if(!s)h=V[view.tab]();else if(s.kind==='works')h=V.work(s.id);else if(s.kind==='process')h=V.step(s.id);else if(s.kind==='experience')h=V.job(s.id);else if(s.kind==='education')h=V.edu(s.id);else if(s.kind==='contact.links')h=V.link(s.id);
  var body=$('edBody'),y=body.scrollTop;h=nextBar()+h;
  if(ALT()&&view.tab!=='look'){var ts=trStat(),lf=ts.all-ts.done;h='<div class="lg-bar" role="status"><span class="ms" aria-hidden="true">translate</span><span class="t"><b>กำลังกรอกภาษา'+AN()+'</b>'+(lf?'แปลแล้ว '+ts.done+' จาก '+ts.all+' ช่อง ช่องที่ยังไม่แปลจะขึ้นเป็นภาษา'+BN()+'บนเว็บ':'แปลครบทุกช่องแล้ว')+'</span>'+(lf?(D.site.trMode==='self'?'<button type="button" class="btn outlined sm" data-trnext>ไปช่องถัดไป</button>':'<button type="button" class="btn outlined sm" data-trdlg>ให้ AI แปล</button>'):'')+'<button type="button" class="btn ghost sm" data-trmode>เปลี่ยนวิธีแปล</button><button type="button" class="btn ghost sm" data-edlang="'+BASE()+'">กลับไป'+LBT[BASE()]+'</button></div>'+h}
  body.innerHTML=h;body.setAttribute('aria-labelledby','tab-'+view.tab);langUI();langPass(body);
  renderSide();
  if(focusHead){body.scrollTop=0;var hh=$('edH');hh&&hh.focus({preventScroll:true})}else{body.scrollTop=y;restoreFocus(f)}
  noSug=ns;
  checkAll();
  if(view.tab==='look'&&!s)brandUI();
  document.title=(TABS.filter(function(t){return t[0]===view.tab})[0]||[0,''])[1]+' · Migma';
  if(AIP)placeAip();
  var ow=!side&&view.sub&&view.sub.kind==='works'&&D.works[idx(D.works,view.sub.id)],omk=ow&&(ow.caseIds||[]).filter(function(k){return D.cases[k]})[0];
  if(side&&side.keepPage&&/^case\.html/.test(curPage)){status();return}   /* แผงเปิดจากการกดในตัวอย่าง: ตัวอย่างอยู่หน้าเดิม ตำแหน่งเดิม */
  prevPage(side?'case.html?p='+encodeURIComponent(side.k)+(side.from?'&w='+encodeURIComponent(side.from):'')+'&edit=1':omk?'case.html?p='+encodeURIComponent(omk)+'&w='+encodeURIComponent(ow.id)+'&edit=1':(pinPage&&view.tab==='works'&&!view.sub)?pinPage:'landing-preview.html?edit=1');status()}
function renderSide(){var el=$('edSide');if(side&&!D.cases[side.k])side=null;$('ed').classList.toggle('has-side',!!side);layoutNav();el.hidden=!side;if(!side){$('sdBody').innerHTML='';return}var c=D.cases[side.k],w=mainOf(side.k),fw=side.from&&D.works[idx(D.works,side.from)];
  var ow2=w||fw,ids2=ow2?(ow2.caseIds||[]):[],no2=ids2.indexOf(side.k)+1;$('sdT').textContent=w?(w.title||'ผลงานใหม่'):(c.title||'ตอนใหม่');$('sdS').textContent=(no2?'ตอน '+no2+' จาก '+ids2.length:'Case study')+(w?' · หน้าที่เปิดก่อน':' · '+((fw&&fw.title)||'ผลงานนี้'));
  var b=$('sdBody'),y=b.scrollTop;b.innerHTML=sideView(side.k);langPass(b);b.scrollTop=y;setW(+RS.getAttribute('aria-valuenow'))}
function openSide(k){side={k:k,from:view.sub&&view.sub.kind==='works'?view.sub.id:null};closeAip(false);$('sdBody').scrollTop=0;render();$('sdClose').focus()}
function closeSide(){var k=side&&side.k;side=null;render();var o=k&&document.querySelector('[data-side="'+k+'"]');(o||$('edH')).focus()}
/* opt.fromPrev = ผู้ใช้กดมาจากตัวอย่างเอง: ฟอร์มตามไป แต่ตัวอย่างอยู่กับที่ และไม่แย่งโฟกัสออกจากตัวอย่าง (ข้อ 2, 4, 6) */
/* เปลี่ยนหน้าฟอร์ม = เนื้อหาเลื่อนเข้าแบบนุ่ม: แท็บถัดลงไปเลื่อนขึ้นจากล่าง แท็บก่อนหน้าเลื่อนลงจากบน · เปิดรายการเลื่อนจากขวา · กลับเลื่อนจากซ้าย (เคารพ reduced motion) */
function slideIn(dir){var b=$('edBody');b.classList.remove('sl-up','sl-down','sl-fwd','sl-back');void b.offsetWidth;b.classList.add('sl-'+dir);clearTimeout(slideIn.t);slideIn.t=setTimeout(function(){b.classList.remove('sl-'+dir)},360)}
function go(tab,sub,opt){opt=opt||{};closeAcct();if(TR&&!opt.tour&&TR.list[TR.i]&&TR.list[TR.i].tab!==tab){TR.first=null;tourEnd()}var ch=tab!==view.tab||J(sub)!==J(view.sub),ti=function(t){for(var i=0;i<TABS.length;i++)if(TABS[i][0]===t)return i;return 0},sdir=tab!==view.tab?(ti(tab)>ti(view.tab)?'up':'down'):(sub&&!view.sub?'fwd':!sub&&view.sub?'back':'fwd');if(ch){side=null;lastHl=null;msg({type:'pf:hl',sel:null});if(!opt.fromPrev||tab!=='works')pinPage=null}view={tab:tab,sub:sub};closeAip(false);tabs();
  if(opt.fromPrev){render(false);if(ch)$('edBody').scrollTop=0}else render(ch);
  if(ch)slideIn(sdir);
  var tb=$('tab-'+tab);tb&&tb.scrollIntoView({block:'nearest',inline:'nearest'});syncPrev(ch&&!opt.fromPrev)}

/* ---------- แก้ข้อมูล ---------- */
document.addEventListener('input',function(e){var t=e.target,k=t.dataset&&t.dataset.k;if(t.id==='aipQ')return;if(t.hasAttribute&&t.hasAttribute('data-skvsw')){D.profile.skillsView=t.checked?'group':'flat';persist();render();var ns=document.querySelector('[data-skvsw]');ns&&ns.focus();return}if(/^contact\.links\.\d+\.url$/.test(k||'')){var lw=document.querySelector('.lk-warn');if(lw)lw.hidden=t.value.trim()!==''}if(t.closest&&t.closest('.inw'))t.closest('.inw').classList.toggle('has',t.value!=='');
  if(t.dataset&&t.dataset.sug)suggest(t);
  if(t.hasAttribute&&t.hasAttribute('data-num')){var dg=t.value.replace(/\D/g,'').slice(0,4);if(dg!==t.value)t.value=dg;
   /* พิมพ์ปี พ.ศ. (เช่น 2552) = แปลงเป็น ค.ศ. ให้ทันที แล้วบอกว่าแปลงจากอะไร */
   if(t.dataset.val==='year'&&/^\d{4}$/.test(dg)&&+dg>=2400&&+dg<=YEAR+548){t.value=String(+dg-543);toast('แปลง พ.ศ. '+dg+' เป็น ค.ศ. '+t.value+' ให้แล้ว')}}
  if(!k)return;var v;
  if(t.hasAttribute('data-bool'))v=t.checked;
  else if(t.hasAttribute('data-lines')){var ls=t.value.split('\n').map(function(x){return x.trim()}).filter(Boolean);v=t.hasAttribute('data-pairs')?ls.map(function(x){return x.split('|').map(function(y){return y.trim()})}):ls}
  else if(t.hasAttribute('data-num'))v=t.value===''?'':/^\d+$/.test(t.value)?+t.value:t.value;
  else v=t.tagName==='SELECT'&&t.value===''?null:t.value;
  set(D,t.type==='checkbox'||t.hasAttribute('data-num')?k:LP(k),v);if(t.dataset.val||t.dataset.max)markErr(t,true);
  var c=t.closest('.fld')&&t.closest('.fld').querySelector('[data-cnt]');if(c){var m=+c.dataset.cnt,l=t.value.length;c.textContent=l+' / '+m;c.classList.toggle('over',l>m)}
  if(t.tagName==='SELECT'||t.hasAttribute('data-bool'))render();
  else if(k==='profile.fullName'||k==='profile.name')renderIdle();
  /* พิมพ์ในฟอร์ม: ถ้าข้อความนั้นมีอยู่บนหน้าตัวอย่าง เปลี่ยนตรงนั้นสดๆ ไม่ต้องโหลดตัวอย่างใหม่ (ลื่นกว่าและไม่วูบ) · ค่าที่กระทบโครงหน้า (ว่าง · ชื่อที่แสดง · สวิตช์ · ตัวเลือก) ยังโหลดใหม่ */
  persist(livePatch(k,v,t));
  /* แถบขั้นถัดไป: อัปเดตทันทีที่ขั้นนั้นครบ โดยไม่วาดฟอร์มใหม่ (ไม่ให้เคอร์เซอร์หลุด) */
  clearTimeout(nextBar.t);nextBar.t=setTimeout(function(){var nx=document.querySelector('#edBody>.nx');if(!nx)return;var h=nextBar(),tmp=document.createElement('div');tmp.innerHTML=h;if(!tmp.firstChild){nx.remove();return}if(tmp.firstChild.textContent!==nx.textContent)nx.replaceWith(tmp.firstChild)},400)});
/* พิมพ์ชื่อ: วาดฟอร์มใหม่เมื่อหยุดพิมพ์ ไม่ใช่ทุกตัวอักษร (ไม่งั้นฟอร์มกระพริบ และพิมพ์ภาษาไทยค้างกลางคำไม่ได้) · กำลังประกอบคำด้วย IME = รอก่อน */
var IMEON=false;document.addEventListener('compositionstart',function(){IMEON=true});document.addEventListener('compositionend',function(){IMEON=false;renderIdle()});
function renderIdle(){clearTimeout(renderIdle.t);renderIdle.t=setTimeout(function(){if(IMEON){renderIdle();return}render()},400)}
function livePatch(k,v,t){if(typeof v!=='string'||!v.trim()||t.hasAttribute('data-bool')||t.tagName==='SELECT'||/^profile\.(name|fullName)$/.test(k))return false;
  if(/\*|\+\+|==|\]\(|\n/.test(v))return false;
  try{var d=IF.contentDocument,els=d&&d.querySelectorAll('[data-pe="'+k+'"]');if(!els||!els.length)return false;if([].some.call(els,function(e){return e.hasAttribute('data-ph')||!e.textContent}))return false;[].forEach.call(els,function(e){if(d.activeElement!==e)e.textContent=v});return true}catch(e){return false}}
/* combobox: ค้นหาในรายการ (ตัวที่ตรงเป็นตัวหนา) + ใช้คำที่พิมพ์เองได้เสมอ */
var sgEl=null,sgI=-1;
function closeSug(){if(sgEl){var inp=sgEl.inp;sgEl.remove();sgEl=null;sgI=-1;if(inp){inp.setAttribute('aria-expanded','false');inp.removeAttribute('aria-activedescendant')}}}
function hiQ(x,q){if(!q)return '<span class="hq">'+esc(x)+'</span>';var i=x.toLowerCase().indexOf(q);return '<span class="hq">'+(i<0?esc(x):esc(x.slice(0,i))+'<mark>'+esc(x.slice(i,i+q.length))+'</mark>'+esc(x.slice(i+q.length)))+'</span>'}
function suggest(inp){closeSug();hideTip();var kind=inp.dataset.sug;if(!kind||!SUG[kind])return;var raw=inp.value.trim(),q=raw.toLowerCase(),cw=inp.closest('[data-chips]'),have=cw?(/^profile\.skillSets\./.test(cw.dataset.chips)?(D.profile.skills||[]):(get(D,cw.dataset.chips)||[])):[];
  var full=SUGALL[kind]&&raw&&sugL(kind).indexOf(raw)>=0;if(full)q='';
  var m=sugL(kind).filter(function(x){return have.indexOf(x)<0&&(!q||x.toLowerCase().indexOf(q)>=0)}).slice(0,SUGALL[kind]?999:8),exact=m.some(function(x){return x.toLowerCase()===q});
  var opts=[];if((cw||SUGNEWF[kind])&&raw&&!exact&&!full&&have.indexOf(raw)<0)opts.push({v:raw,nw:1});m.forEach(function(x){opts.push({v:x})});
  if(!opts.length||(!cw&&!full&&m.length===1&&m[0]===raw))return;
  var ul=document.createElement('ul');ul.className='sg';ul.id=inp.getAttribute('aria-controls');ul.setAttribute('role','listbox');
  ul.innerHTML=opts.map(function(o,i){return '<li role="option" id="'+ul.id+'-'+i+'" data-v="'+esc(o.v)+'" aria-selected="false">'+(o.nw?'<span class="ms" aria-hidden="true">add</span>'+esc(SUGNEW[kind]||'เพิ่ม')+' “'+esc(o.v)+'”':hiQ(o.v,q))+'</li>'}).join('');
  (cw||inp.closest('.inw')).appendChild(ul);sgEl=ul;ul.inp=inp;inp.setAttribute('aria-expanded','true');
  [].forEach.call(ul.querySelectorAll('li[data-v]'),function(li){li.title=li.dataset.v});
  if(kind==='cat'&&!raw)ul.insertAdjacentHTML('beforeend','<li class="sg-tip" aria-hidden="true"><span class="ms" aria-hidden="true">edit</span>พิมพ์ชื่อใหม่เพื่อเพิ่มหมวด</li>');
  if(full){var lis=ul.querySelectorAll('li[data-v]');for(var fi=0;fi<lis.length;fi++)if(lis[fi].dataset.v===raw){sgI=fi;lis[fi].setAttribute('aria-selected','true');ul.scrollTop=lis[fi].offsetTop-ul.clientHeight/2+20;break}}
  ul.onmousedown=function(e){e.preventDefault();var li=e.target.closest('li[data-v]');if(li)choose(inp,li.dataset.v)}}
function choose(inp,v){var w=inp.closest('[data-chips]');closeSug();if(w){addChip(w.dataset.chips,v);return}if(inp.dataset.sug==='cat')addCat(v);inp.value=v;inp.dispatchEvent(new Event('input',{bubbles:true}));closeSug()}
var noSug=false;
function addChip(p,v){var a=get(D,p)||[];if(!v||a.indexOf(v)>=0)return;if(/^profile\.skillSets\./.test(p)){var og=skGroupOf(v);if(og){toast('มี “'+v+'” อยู่ในกลุ่ม '+(og.name||'อื่น')+' แล้ว ลากชิปไปกลุ่มอื่นได้');return}}a.push(v);set(D,p,a);var w=document.querySelector('[data-chips="'+p+'"]');if(w&&w.hasAttribute('data-remember'))remember(v);persist();noSug=true;render();var ni=document.querySelector('[data-chips="'+p+'"] input');ni&&ni.focus();noSug=false;var cwp=document.querySelector('[data-chips="'+p+'"]'),ic=cwp&&cwp.parentNode.querySelector('.ics .ic:last-child');if(ic){ic.classList.add('new');ic.scrollIntoView({block:'nearest'})}say('เพิ่ม '+v+' แล้ว · มี '+a.length+' อัน')}
document.addEventListener('focusin',function(e){var d=e.target.dataset;if(d&&d.sug&&!noSug&&(!e.target.closest('[data-chips]')||e.target.value))suggest(e.target)});
document.addEventListener('mousedown',function(e){var t=e.target;if(t.dataset&&t.dataset.sug&&document.activeElement===t&&!sgEl)setTimeout(function(){suggest(t)},0)});
document.addEventListener('click',function(e){var t=e.target;if(t.dataset&&t.dataset.sug&&!sgEl)suggest(t)});
document.addEventListener('focusout',function(e){var ft=e.target;if(ft.dataset&&ft.dataset.lnadd&&ft.value.trim()){var lp=ft.dataset.lnadd,la=get(D,lp)||[];la.push(ft.value.trim());set(D,lp,la);ft.value='';persist();setTimeout(render,0)}if(ft.dataset&&ft.dataset.val==='url'&&ft.value.trim()&&!/^[a-z]+:/i.test(ft.value.trim())&&/\./.test(ft.value)){ft.value='https://'+ft.value.trim();ft.dispatchEvent(new Event('input',{bubbles:true}))}if(ft.dataset&&ft.dataset.val==='gpa'&&/^\d(\.\d{1,2})?$/.test(ft.value)&&+ft.value<=4&&ft.value!==(+ft.value).toFixed(2)){ft.value=(+ft.value).toFixed(2);ft.dispatchEvent(new Event('input',{bubbles:true}))}if(ft.dataset&&(ft.dataset.val||ft.dataset.max)){markErr(ft,false);setTimeout(status,0)}});
document.addEventListener('focusout',function(e){if(e.target.dataset&&e.target.dataset.sug)setTimeout(function(){if(sgEl&&document.activeElement!==sgEl.inp)closeSug()},120)});
document.addEventListener('keydown',function(e){var t=e.target;
  if(sgEl&&t===sgEl.inp){var lis=sgEl.querySelectorAll('li[data-v]');if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sgI=(sgI+(e.key==='ArrowDown'?1:-1)+lis.length)%lis.length;lis.forEach(function(l,i){l.setAttribute('aria-selected',i===sgI)});t.setAttribute('aria-activedescendant',lis[sgI].id);lis[sgI].scrollIntoView({block:'nearest'});return}
   if(e.key==='Enter'&&sgI>=0){e.preventDefault();choose(t,lis[sgI].dataset.v);return}if(e.key==='Escape'){e.preventDefault();closeSug();return}}
  var w=t.closest&&t.closest('[data-chips]');if(w&&t.tagName==='INPUT'){var p=w.dataset.chips,a=get(D,p)||[];
   if((e.key==='Enter'||e.key===',')&&t.value.trim()){e.preventDefault();addChip(p,t.value.trim())}
   if(e.key==='Backspace'&&!t.value&&a.length){var rm=a.pop();set(D,p,a);persist();render();var bi=document.querySelector('[data-chips="'+p+'"] input');bi&&bi.focus();say('เอา '+rm+' ออกแล้ว')}}
  if(e.isComposing||e.keyCode===229)return;
  if(t.hasAttribute&&t.hasAttribute('data-wcatadd')&&e.key==='Enter'){e.preventDefault();var cv=t.value.trim();if(!cv)return;addCat(cv);persist();render();var wa=document.querySelector('[data-wcatadd]');wa&&wa.focus();say('เพิ่มหมวด '+cv+' แล้ว');return}
  if(t.dataset&&t.dataset.lnadd&&e.key==='Enter'){e.preventDefault();var lp=t.dataset.lnadd,lv=t.value.trim();if(!lv)return;var la=get(D,lp)||[];la.push(lv);set(D,lp,la);t.value='';persist();render();var na=document.querySelector('[data-lnadd="'+lp+'"]');na&&na.focus();say('เพิ่มข้อแล้ว ตอนนี้มี '+la.length+' ข้อ');return}
  if(t.dataset&&t.dataset.ln&&e.key==='Enter'){e.preventDefault();var lp2=t.dataset.ln,li2=+t.dataset.n,la2=get(D,lp2),ee2=enArr(lp2);la2.splice(li2+1,0,'');if(ee2&&ee2.length>li2+1)ee2.splice(li2+1,0,'');persist();render();var ni2=document.querySelector('[data-k="'+lp2+'.'+(li2+1)+'"]');ni2&&ni2.focus();return}
  if(t.dataset&&t.dataset.ln&&e.key==='Backspace'&&!t.value&&!(ALT()&&String(get(D,t.dataset.ln)[+t.dataset.n]||'').trim())){e.preventDefault();var lp3=t.dataset.ln,li3=+t.dataset.n,la3=get(D,lp3),ee3=enArr(lp3);la3.splice(li3,1);ee3&&ee3.splice(li3,1);persist();render();var pv3=document.querySelector('[data-k="'+lp3+'.'+(li3-1)+'"]')||document.querySelector('[data-lnadd="'+lp3+'"]');if(pv3){pv3.focus();try{pv3.setSelectionRange(pv3.value.length,pv3.value.length)}catch(q){}}return}
  if(e.key==='Escape'&&$('tip'))hideTip();
  if(e.key==='Escape'&&side&&!document.querySelector('.dlg,.lbx')&&!sgEl&&$('edSide').contains(t)){closeSide();return}
  /* ที่จับลาก: ↑↓ ย้าย */
  if(t.hasAttribute&&t.hasAttribute('data-drag')&&(e.key==='ArrowUp'||e.key==='ArrowDown'||(/^Arrow(Left|Right)$/.test(e.key)&&t.closest('[data-grid]')))){e.preventDefault();var it=t.closest('[data-i]'),ls=it.parentNode,items=[].filter.call(ls.children,function(x){return x.hasAttribute('data-i')}),pos=items.indexOf(it),np=pos+(/Up|Left/.test(e.key)?-1:1);if(np<0||np>=items.length||items[np].hasAttribute('data-fixed'))return;
   if(ls.hasAttribute('data-local')){ls.insertBefore(it,e.key==='ArrowUp'?items[np]:items[np].nextSibling);renum(ls);t.focus();say('ย้ายไปลำดับที่ '+(np+1)+' จาก '+items.length);return}var ord=items.map(function(x){return +x.dataset.i});ord.splice(np,0,ord.splice(pos,1)[0]);var lp=ls.dataset.list;applyOrder(ls,ord);focusHandle(lp,np);say('ย้ายไปลำดับที่ '+(np+1)+' จาก '+items.length)}});
$('edTabs').addEventListener('keydown',function(e){var TABS=TABS_ON(),i=TABS.findIndex(function(t){return t[0]===view.tab}),nx=/^Arrow(Right|Down)$/.test(e.key),pv=/^Arrow(Left|Up)$/.test(e.key);if(e.key==='Home'||e.key==='End'||nx||pv){e.preventDefault();var n=TABS[e.key==='Home'?0:e.key==='End'?TABS.length-1:(i+(nx?1:TABS.length-1))%TABS.length][0];go(n,null);$('tab-'+n).focus()}});
/* ⓘ tooltip ของระบบ: ชี้ค้าง 500ms · โฟกัส/กด ทันที · Esc ปิด · ลอยตามตำแหน่งปุ่ม ไม่โดนขอบแผงตัด */
var tipT=0,tipAt=0;
function showTip(b){hideTip();tipAt=Date.now();var d=document.createElement('div');d.className='tip';d.id='tip';d.setAttribute('role','tooltip');var tp=String(b.dataset.tip).split('\n').filter(Boolean);if(tp.length>1){var ul=document.createElement('ul');tp.forEach(function(x){var li=document.createElement('li');li.textContent=x;ul.appendChild(li)});d.appendChild(ul)}else d.textContent=tp[0]||'';document.body.appendChild(d);var r=b.getBoundingClientRect(),w=d.offsetWidth,h=d.offsetHeight,l=Math.max(8,Math.min(r.left+r.width/2-w/2,innerWidth-w-8)),tp=r.bottom+8;if(tp+h>innerHeight-8)tp=r.top-h-8;d.style.left=l+'px';d.style.top=tp+'px';b.setAttribute('aria-describedby','tip')}
function hideTip(){var t=$('tip');if(t){var b=document.querySelector('[aria-describedby="tip"]');b&&b.removeAttribute('aria-describedby');t.remove()}}
document.addEventListener('mouseover',function(e){var b=e.target.closest&&e.target.closest('.info,.ai-in:not([aria-expanded=true])');clearTimeout(tipT);if(b)tipT=setTimeout(function(){showTip(b)},500)});
document.addEventListener('mouseout',function(e){var b=e.target.closest&&e.target.closest('.info,.ai-in');if(b&&document.activeElement!==b){clearTimeout(tipT);hideTip()}});
document.addEventListener('focusin',function(e){if(e.target.classList&&e.target.classList.contains('info'))showTip(e.target)});
document.addEventListener('focusout',function(e){if(e.target.classList&&e.target.classList.contains('info'))hideTip()});
document.addEventListener('scroll',function(){if(Date.now()-tipAt>200)hideTip()},true);

/* ---------- ลากวาง (pointer · เมาส์และนิ้ว) · ใช้กับรายการ บท และบล็อก ---------- */
/* ย้ายแถว = เลื่อนไปที่ใหม่แบบนุ่มๆ (เคารพ reduced motion) */
function flipRec(){var m={};document.querySelectorAll('.lst>li[data-id]').forEach(function(el){m[el.dataset.id]=el.getBoundingClientRect().top});return m}
function flipPlay(m){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;document.querySelectorAll('.lst>li[data-id]').forEach(function(el){var o=m[el.dataset.id];if(o==null)return;var dy=o-el.getBoundingClientRect().top;if(Math.abs(dy)<1)return;el.style.transition='none';el.style.transform='translateY('+dy+'px)';el.getBoundingClientRect();el.style.transition='transform 240ms var(--ease-emphasized)';el.style.transform='';setTimeout(function(){el.style.transition=''},280)})}
function applyOrder(ls,ord){var fm=flipRec(),p=ls.dataset.list,arr=get(D,p),na=ord.map(function(i){return arr[i]});set(D,p,na);tblCols(p,'ord',ord);
  var ok=ls.dataset.okey;if(ok&&D.order[ok]!=='manual'){var was=D.order[ok];D.order[ok]='manual';S.order[ok]='manual';setTimeout(function(){toast('เปลี่ยนเป็นเรียงเองแล้ว หน้าเว็บจะเรียงตามที่ลาก',{label:'กลับแบบเดิม',fn:function(){D.order[ok]=was;S.order[ok]=was;persistS();persist();render()}})},0)}
  if(p==='layout'){S.layout=D.layout.slice();persistS();setTimeout(function(){say('หน้าแรกเรียงเป็น '+D.layout.map(function(k){return LAYN[k][1]}).join(' ตามด้วย '))},0)}
  if(ls.hasAttribute('data-feat')){S.featuredCases=D.featuredCases.slice();S.featuredCase=D.featuredCase=D.featuredCases[0];persistS()}
  if(ls.hasAttribute('data-both')){var ids=na.map(function(x){return x.id}),sa=get(S,p);if(sa)sa.sort(function(x,y){var i=ids.indexOf(x.id),j=ids.indexOf(y.id);return (i<0?999:i)-(j<0?999:j)});persistS()}
  persist();render();flipPlay(fm)}
function renum(ls){[].forEach.call(ls.querySelectorAll(':scope>[data-i] .pk-no'),function(x,i){x.textContent=i+1})}
function focusHandle(lp,n){var nl=document.querySelector('[data-list="'+lp+'"]'),it=nl&&[].filter.call(nl.children,function(x){return x.hasAttribute('data-i')})[n],h=it&&it.querySelector('[data-drag]');h&&h.focus({preventScroll:true})}
/* ชิปทักษะ: ลากได้ทุกทิศ ข้ามกลุ่มได้ · คีย์บอร์ด ←↑ ก่อน →↓ หลัง (สุดกลุ่ม = ข้ามไปกลุ่มข้างๆ) */
var cd=null;
document.addEventListener('pointerdown',function(e){var h=e.target.closest&&e.target.closest('[data-chipdrag]');if(!h||e.button>0)return;e.preventDefault();h.focus({preventScroll:true});cd={ic:h.closest('.ic'),x:e.clientX,y:e.clientY,moved:false};try{h.setPointerCapture(e.pointerId)}catch(x){}});
document.addEventListener('pointermove',function(e){if(!cd)return;if(!cd.moved&&Math.abs(e.clientX-cd.x)+Math.abs(e.clientY-cd.y)<4)return;if(!cd.moved){cd.moved=true;cd.ic.classList.add('drag');document.body.classList.add('skdrag')}
  var el=document.elementFromPoint(e.clientX,e.clientY);if(!el)return;var t=el.closest('.skc .ic');if(t&&t!==cd.ic){var r=t.getBoundingClientRect();t.parentNode.insertBefore(cd.ic,e.clientX<r.left+r.width/2?t:t.nextSibling);return}
  var g=!t&&el.closest('.skg');if(g){var L=g.querySelector('.skc');if(L&&cd.ic.parentNode!==L&&!el.closest('.skc .ic'))L.appendChild(cd.ic)}});
function skFromDom(){var G=D.profile.skillSets;[].forEach.call(document.querySelectorAll('.skg'),function(g){var gi=+g.dataset.i;if(G[gi])G[gi].items=[].map.call(g.querySelectorAll('.skc .ic'),function(x){return x.dataset.v})})}
function skFocus(v){var x=document.querySelector('.skc .ic[data-v="'+v.replace(/"/g,'\\"')+'"] .ic-h');x&&x.focus({preventScroll:true})}
document.addEventListener('pointerup',function(){if(!cd)return;var c=cd;cd=null;document.body.classList.remove('skdrag');c.ic.classList.remove('drag');if(!c.moved)return;var v=c.ic.dataset.v;skFromDom();persist();render();skFocus(v);var g=skGroupOf(v);say('ย้าย '+v+' ไปกลุ่ม '+((g&&g.name)||'')+' แล้ว')});
document.addEventListener('keydown',function(e){var t=e.target;if(!t.hasAttribute||!t.hasAttribute('data-chipdrag')||!/^Arrow/.test(e.key))return;e.preventDefault();var G=D.profile.skillSets,v=t.closest('.ic').dataset.v,gi=+t.closest('.skg').dataset.i,a=G[gi].items,ti=a.indexOf(v),back=e.key==='ArrowLeft'||e.key==='ArrowUp';
  if(back&&ti>0){a.splice(ti,1);a.splice(ti-1,0,v)}else if(!back&&ti<a.length-1){a.splice(ti,1);a.splice(ti+1,0,v)}else if(back&&gi>0){a.splice(ti,1);G[gi-1].items.push(v)}else if(!back&&gi<G.length-1){a.splice(ti,1);G[gi+1].items.unshift(v)}else return;
  persist();render();skFocus(v);var g=skGroupOf(v);say(v+' อยู่ลำดับที่ '+(g.items.indexOf(v)+1)+' ในกลุ่ม '+(g.name||''))});
var drag=null;
document.addEventListener('pointerdown',function(e){var h=e.target.closest&&e.target.closest('[data-drag]');if(!h||e.button>0)return;e.preventDefault();var it=h.closest('[data-i]');drag={it:it,ls:it.parentNode,y:e.clientY,x0:e.clientX,moved:false};it.classList.add('drag');try{h.setPointerCapture(e.pointerId)}catch(x){}});
document.addEventListener('pointermove',function(e){if(!drag)return;if(drag.ls.hasAttribute('data-grid')){if(Math.abs(e.clientX-drag.x0)+Math.abs(e.clientY-drag.y)>3)drag.moved=true;var ge=document.elementFromPoint(e.clientX,e.clientY),gt=ge&&ge.closest('[data-i]');if(gt&&gt!==drag.it&&gt.parentNode===drag.ls){var gr=gt.getBoundingClientRect();drag.ls.insertBefore(drag.it,e.clientX<gr.left+gr.width/2?gt:gt.nextSibling)}return}var dy=e.clientY-drag.y;if(Math.abs(dy)>2)drag.moved=true;drag.it.style.transform='translateY('+dy+'px)';var sibs=[].filter.call(drag.ls.children,function(x){return x!==drag.it&&x.hasAttribute('data-i')&&!x.hasAttribute('data-fixed')}),lr=drag.it.getBoundingClientRect();
  for(var i=0;i<sibs.length;i++){var r=sibs[i].getBoundingClientRect(),mid=r.top+r.height/2,before=sibs[i].compareDocumentPosition(drag.it)&Node.DOCUMENT_POSITION_FOLLOWING;
   if(dy<0&&before&&lr.top<mid){drag.ls.insertBefore(drag.it,sibs[i]);drag.y=e.clientY;drag.it.style.transform='';break}
   if(dy>0&&!before&&lr.bottom>mid){drag.ls.insertBefore(drag.it,sibs[i].nextSibling);drag.y=e.clientY;drag.it.style.transform='';break}}});
document.addEventListener('pointerup',function(){if(!drag)return;var d=drag;drag=null;d.it.classList.remove('drag');d.it.style.transform='';if(!d.moved)return;if(d.ls.hasAttribute('data-local')){renum(d.ls);d.it.querySelector('[data-drag]').focus();say('ย้ายไปลำดับที่ '+([].indexOf.call(d.ls.children,d.it)+1));return}var ord=[].filter.call(d.ls.children,function(x){return x.hasAttribute('data-i')}).map(function(x){return +x.dataset.i});if(ord.every(function(v,i){return v===i}))return;var lp=d.ls.dataset.list,np=ord.indexOf(+d.it.dataset.i);applyOrder(d.ls,ord);focusHandle(lp,np);say('ย้ายไปลำดับที่ '+(np+1))});

/* ---------- AI: เลือกส่วนที่จะใส่ (dialog ใหญ่) ---------- */
function tg(a){return '<span class="tg">'+a.map(function(x){return '<span>'+esc(x)+'</span>'}).join('')+'</span>'}
function pickDlg(o){var m=modal('<div class="bg-h"><div><h2 class="dg-t" id="dgT">'+esc(o.title)+'</h2><p class="dg-d">'+esc(o.sub)+(o.real?'':' (ข้อความตัวอย่าง)')+'</p></div><button type="button" class="btn ghost icon" data-x aria-label="ปิด"><span class="ms" aria-hidden="true">close</span></button></div><div class="bg-b" id="pkB"><div class="bg-load" role="status"><span class="spin" aria-hidden="true"></span><span>'+esc(o.loading)+'</span></div></div><div class="bg-f"><span class="n" id="pkN"></span><button type="button" class="btn cancel" data-x>ยกเลิก</button><button type="button" class="btn filled" id="pkGo" disabled>ใส่ส่วนที่เลือก</button></div>','big');
  m.box.querySelectorAll('[data-x]').forEach(function(b){b.onclick=m.close});m.box.querySelector('[data-x]').focus();
  var live=function(){return document.body.contains(m.el)};
  setTimeout(function(){if(!live())return;if(!o.load){show(o.make());return}
   o.load().then(function(it){if(o.real)credSync();if(!live())return;if(!it.length){aiFail(m,o,{status:200,message:'AI ไม่พบข้อมูลที่ใช้ได้ในไฟล์นี้'});return}show(it)},function(err){if(live())aiFail(m,o,err);else if(o.refund)credSync()})},o.load?0:(o.wait||1400));
  function show(items){var B=m.box.querySelector('#pkB');
   B.innerHTML='<p class="pk-note">'+esc(o.note||(o.order?'ติ๊กขั้นที่อยากใช้ ลาก ⠿ เรียงได้':'ติ๊กส่วนที่อยากใช้ จะยังไม่ขึ้นเว็บจนกว่าจะกดบันทึก'))+'</p><div class="pk-tools"><span>'+items.length+' ส่วน</span><button type="button" class="btn text sm" id="pkAll">ไม่เลือกเลย</button></div><ul class="pks'+(o.order?' ord':'')+'"'+(o.order?' data-local data-list="pick"':'')+'>'+items.map(function(x,i){return (x.group&&(!i||items[i-1].group!==x.group)?'<li class="pk-gh">'+esc(x.group)+'</li>':'')+'<li class="pk" data-i="'+i+'">'+(o.order?hdl(x.title)+'<span class="pk-no" aria-hidden="true">'+(i+1)+'</span>':'')+'<label for="pk'+i+'"><input type="checkbox" class="cb" id="pk'+i+'" data-pk="'+i+'" checked><span class="pk-c"><b>'+esc(x.title)+(x.mode?'<em>'+esc(x.mode)+'</em>':'')+'</b>'+x.html+'</span></label></li>'}).join('')+'</ul>';
   var go=m.box.querySelector('#pkGo'),all=m.box.querySelector('#pkAll');
   function cnt(){var n=B.querySelectorAll('[data-pk]:checked').length;go.disabled=!n;go.textContent=n?'ใส่ '+n+' ส่วนที่เลือก':'ใส่ส่วนที่เลือก';$('pkN').textContent='เลือก '+n+' จาก '+items.length+' ส่วน';all.textContent=n?'ไม่เลือกเลย':'เลือกทั้งหมด'}
   B.addEventListener('change',cnt);all.onclick=function(){var on=!B.querySelector('[data-pk]:checked');B.querySelectorAll('[data-pk]').forEach(function(c){c.checked=on});cnt()};cnt();
   go.onclick=function(){LS.set('pf-ai-used','1');var n=0;B.querySelectorAll('[data-pk]:checked').forEach(function(c){items[+c.dataset.pk].apply();n++});m.close();if(o.after)o.after();persist();render();say('ใส่ข้อมูล '+n+' ส่วนแล้ว · ตรวจแล้วกดบันทึก')};
   var f=B.querySelector('[data-pk]');f&&f.focus()}}
/* AI ใช้ไม่ได้: คืนเครดิต แล้วบอกเหตุผลในกล่องเดิม ให้ลองใหม่หรือกรอกเอง (ข้อมูลเดิมไม่ถูกแตะ) */
function aiFail(m,o,err){var kept=err&&err.status===200;if(o.refund&&!kept)crRefund(o.refund,o.refundAmount);var B=m.box.querySelector('#pkB'),msg=(err&&err.message)||'ตอนนี้ AI ใช้ไม่ได้ชั่วคราว',again=o.retry&&!(err&&(err.status===413||err.status===415||err.status===429));
  B.innerHTML='<div class="ai-fail" role="alert"><span class="ms" aria-hidden="true">error</span><div><b>ใช้ AI อ่านไฟล์ไม่ได้</b><p>'+esc(msg)+'</p><p class="d">'+(kept?'AI อ่านไฟล์แล้วแต่ไม่พบข้อมูล เครดิตถูกใช้ไปแล้ว':'ไม่เสียเครดิต')+' กรอกข้อมูลเองในแต่ละแท็บได้เลย</p></div></div>';
  var go=m.box.querySelector('#pkGo');go.disabled=false;go.textContent=again?'ลองใหม่':'กรอกเอง';$('pkN').textContent='';
  var cx=m.box.querySelector('.bg-f [data-x]');if(again)cx.textContent='กรอกเอง';
  go.onclick=function(){m.close();if(again)o.retry()};go.focus();say('ใช้ AI อ่านไฟล์ไม่ได้ · '+msg)}
function crRefund(kind,amount){var a=crGet();if(!a)return;var c=amount||AICOST[kind]||1;a.coins+=c;if(a.log&&a.log[0]&&a.log[0].k===kind)a.log.shift();LS.set('pf-acct-demo',JSON.stringify(a));crUI();credSync()}
function tellDlg(mode){if(mode==='all')mode='profile',ALL=1;else ALL=0;var T={profile:['เล่าเรื่องของคุณให้ฟังหน่อย','เขียนแบบคุยกันได้เลย เช่น ตอนนี้ทำงานอะไร มากี่ปี ถนัดอะไร งานไหนที่ภูมิใจ','เช่น เป็น UX/UI designer มา 4 ปี ตอนนี้ทำแอปธนาคาร ถนัด UX research กับ Figma…'],work:['เล่าเรื่องงานนี้ให้ฟังหน่อย','เล่าเหมือนเล่าให้เพื่อนฟัง: ทำให้ใคร เจอปัญหาอะไร คุณแก้ยังไง ผลเป็นยังไง','เช่น งานนี้ทำแอปจองคิวคลินิก คนไข้โทรจองไม่ติด เลยออกแบบให้จองในแอป…'],process:['ปกติคุณทำงานยังไง','เล่าขั้นตอนตั้งแต่ได้โจทย์จนส่งงาน เดี๋ยว AI แบ่งเป็นขั้นให้','เช่น เริ่มจากคุยกับผู้ใช้ แล้ววาด flow คุยกับ dev ก่อนทำ UI…']}[mode];
  var m=modal('<h2 class="dg-t" id="dgT">'+T[0]+'</h2><p class="dg-d">'+T[1]+'</p><div class="fld"><label class="vh" for="tlT">เรื่องที่เล่า</label><span class="inw ta"><textarea class="in" id="tlT" rows="6" placeholder="'+esc(T[2])+'"></textarea>'+clrBtn('ข้อความ')+'</span></div><div class="dg-a"><button type="button" class="btn cancel" data-x>ยกเลิก</button><button type="button" class="btn filled" data-ok><span class="ms" aria-hidden="true">auto_awesome</span>เริ่มเลย</button></div>','md');
  var ta=m.box.querySelector('textarea'),cl=m.box.querySelector('.clr');ta.focus();m.box.querySelector('[data-x]').onclick=m.close;
  ta.addEventListener('input',function(){ta.parentNode.classList.toggle('has',ta.value!=='')});cl.onclick=function(){ta.value='';ta.parentNode.classList.remove('has');ta.focus()};
  m.box.querySelector('[data-ok]').onclick=function(){var v=ta.value.trim();if(!v){var fl=ta.closest('.fld');fl.classList.add('err');ta.setAttribute('aria-invalid','true');if(!fl.querySelector('.err-msg'))fl.insertAdjacentHTML('beforeend','<span class="err-msg" id="tlT-e"><span class="ms" aria-hidden="true">error</span><span>เล่าสั้นๆ สักประโยคก่อนนะ</span></span>');ta.setAttribute('aria-describedby','tlT-e');ta.focus();return}m.close();runGen(ALL?'all':mode,{text:v})}}
/* AI ตาม journey: ครั้งแรก = การ์ด “เริ่มเร็วด้วย AI” บนโปรไฟล์ · ทุกเวลา = ปุ่ม “เติมด้วย AI” บนแถบบน (เติมทุกแท็บในครั้งเดียว)
   ในแท็บ = เฉพาะงานที่เกี่ยวกับตรงนั้น (เพิ่มผลงานจากไฟล์ · เติมงานนี้ · เสนอขั้นตอน · ✦ ช่วยเขียนข้างช่อง) */
function catDlg(fn){var m=modal('<h2 class="dg-t" id="dgT">สร้างหมวดใหม่</h2><p class="dg-d">หมวดใหม่จะเป็นแท็บกรองบนหน้าเว็บ และเลือกใช้กับงานอื่นได้ด้วย</p><div class="fld"><label class="vh" for="ncT">ชื่อหมวด</label><span class="inw"><input class="in" id="ncT" maxlength="30" placeholder="เช่น Mobile app" autocomplete="off">'+clrBtn('ชื่อหมวด')+'</span></div><div class="dg-a"><button type="button" class="btn cancel" data-x>ยกเลิก</button><button type="button" class="btn filled" data-ok>สร้างและใช้หมวดนี้</button></div>','md');
  var inp=m.box.querySelector('#ncT'),ok=function(){var v=inp.value.trim(),fl=inp.closest('.fld');if(!v){fl.classList.add('err');inp.setAttribute('aria-invalid','true');if(!fl.querySelector('.err-msg'))fl.insertAdjacentHTML('beforeend','<span class="err-msg" id="ncT-e"><span class="ms" aria-hidden="true">error</span><span>พิมพ์ชื่อหมวดก่อนนะ</span></span>');inp.setAttribute('aria-describedby','ncT-e');inp.focus();return}m.close();fn(v)};
  inp.focus();m.box.querySelector('[data-x]').onclick=m.close;m.box.querySelector('[data-ok]').onclick=ok;m.box.querySelector('.clr').onclick=function(){inp.value='';inp.parentNode.classList.remove('has');inp.focus()};inp.addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.isComposing){e.preventDefault();ok()}})}
function hub(){var m=modal('<h2 class="dg-t" id="dgT">ให้ AI ช่วยกรอก portfolio</h2><p class="dg-d">เลือกสิ่งที่มีอยู่ AI อ่านแล้วแยกใส่ให้ทุกแท็บ คุณเลือกเองว่าจะเก็บอะไร และจะยังไม่ขึ้นเว็บจนกว่าจะกดบันทึก</p><ul class="hub">'+
  [['resume','description','Resume (PDF)','ได้ ชื่อ ตำแหน่ง ทักษะ ประวัติงาน การศึกษา'],['works','folder_open','ไฟล์ผลงาน','PDF สไลด์ หรือภาพหน้าจอ เลือกหลายไฟล์พร้อมกันได้'],['tell','chat','เล่าให้ฟัง','เล่าเหมือนคุยกับเพื่อน แล้วให้ AI แยกใส่ให้']].map(function(o){return '<li><button type="button" class="hub-o" data-src="'+o[0]+'"><span class="ms" aria-hidden="true">'+o[1]+'</span><span><b>'+o[2]+'</b><small>'+o[3]+'</small></span><span class="ms" aria-hidden="true">chevron_right</span></button></li>'}).join('')+
  '</ul><div class="dg-a"><button type="button" class="btn cancel" data-x>ปิด</button></div>','md');
  m.box.querySelector('[data-x]').onclick=m.close;m.box.querySelector('.hub-o').focus();
  m.box.querySelectorAll('.hub-o').forEach(function(b){b.onclick=function(){var k=b.dataset.src;m.close();if(k==='tell')tellDlg('all');else{docMode=k==='resume'?'all':'works';openDoc()}}})}
function openDoc(){var d=$('edDoc');d.multiple=docMode==='works';d.accept=docMode==='all'?'application/pdf,.pdf':'application/pdf,.pdf,image/*';d.click()}
function worksConfirmDlg(mode, files){var a=crGet();if(!a){toast('เข้าสู่ระบบก่อนใช้ AI',{label:'เข้าสู่ระบบ',fn:function(){openAcct('overview')}});return}
  var isSingle=mode==='work',rate=AICOST.case||5,fnNames=files.map(function(f){return f.name}).join(', ');
  var cancelled=false;
  var m=modal('<h2 class="dg-t" id="dgT">'+(isSingle?'ให้ AI เติมข้อมูลงานจากไฟล์':'ให้ AI สกัดผลงานจากไฟล์')+'</h2>'+
    '<p class="dg-d">'+(isSingle?'AI จะอ่านไฟล์ คัดเลือกข้อมูล และดึงรูปภาพมาใส่ในงานนี้':'AI จะอ่านไฟล์ แยกแต่ละโปรเจกต์ และดึงภาพหน้าจอมาสร้างเป็นการ์ดและ Case study ให้อัตโนมัติ')+'</p>'+
    '<div class="wk-cf-box">'+
      '<div class="wk-cf-file"><span class="ms" aria-hidden="true">'+(files.length>1?'folder_open':'description')+'</span><span class="wk-cf-fn">'+esc(fnNames)+'</span></div>'+
      '<div class="wk-scan-load" role="status">'+
        '<span class="spin" aria-hidden="true"></span>'+
        '<div class="wk-scan-load-t">'+
          '<b>กำลังสแกนหาโปรเจกต์ในไฟล์…</b>'+
          '<small>AI กำลังวิเคราะห์เอกสารเพื่อแยกชิ้นงานให้อัตโนมัติ (ใช้เวลาครู่หนึ่ง)</small>'+
        '</div>'+
      '</div>'+
    '</div>'+
    '<div class="dg-a"><button type="button" class="btn cancel" data-x>ยกเลิก</button></div>','md');
  m.box.querySelector('[data-x]').onclick=function(){cancelled=true;m.close()};

  scanWorkFiles(files).then(function(res){
    if(cancelled||!document.body.contains(m.el))return;
    var projs=res.projects||[];
    var hasProjs=!isSingle&&projs.length>0;
    var count=isSingle?1:hasProjs?projs.length:Math.max(1,Math.min(10,res.count));
    m.box.innerHTML='<h2 class="dg-t" id="dgT">'+(isSingle?'ให้ AI เติมข้อมูลงานจากไฟล์':'ให้ AI สกัดผลงานจากไฟล์')+'</h2>'+
      '<p class="dg-d">'+(isSingle?'AI จะอ่านไฟล์ คัดเลือกข้อมูล และดึงรูปภาพมาใส่ในงานนี้':'AI จะอ่านไฟล์ แยกแต่ละโปรเจกต์ และดึงภาพหน้าจอมาสร้างเป็นการ์ดและ Case study ให้อัตโนมัติ')+'</p>'+
      '<div class="wk-cf-box">'+
        '<div class="wk-cf-file"><span class="ms" aria-hidden="true">'+(files.length>1?'folder_open':'description')+'</span><span class="wk-cf-fn">'+esc(fnNames)+'</span></div>'+
        (isSingle?'':(hasProjs?(
          '<div class="wk-cf-projs">'+
            '<div class="wk-cf-projs-head">'+
              '<div><span class="wk-cf-projs-title">เลือกโปรเจกต์ที่ต้องการสร้าง</span><small id="wkSelCount">เลือก '+projs.length+' จาก '+projs.length+' งาน</small></div>'+
              '<button type="button" class="btn text sm" id="wkSelAll">ไม่เลือกเลย</button>'+
            '</div>'+
            '<ul class="wk-projs-list">'+
              projs.map(function(p, i){
                return '<li class="wk-proj-row"><label for="wkPrj'+i+'">'+
                  '<input type="checkbox" class="cb wk-prj-cb" id="wkPrj'+i+'" data-pki="'+i+'" checked>'+
                  '<div class="wk-proj-body">'+
                    '<div class="wk-proj-title"><b>'+esc(p.title)+'</b>'+(p.cat?'<span class="wk-proj-cat">'+esc(p.cat)+'</span>':'')+'</div>'+
                    (p.sum?'<small class="wk-proj-sum">'+esc(p.sum)+'</small>':'')+
                  '</div>'+
                '</label></li>';
              }).join('')+
            '</ul>'+
            '<div style="display:none"><button type="button" id="wkStDec"></button><span id="wkStVal">'+count+'</span><button type="button" id="wkStInc"></button></div>'+
          '</div>'
        ):('<div class="wk-cf-stepper">'+
          '<div class="wk-cf-st-l"><span>จำนวนผลงานที่ต้องการสร้าง</span><small>'+(res.isMultiPage?'ตรวจพบประมาณ '+res.count+' งานในไฟล์ (ปรับเพิ่ม/ลดได้)':'ปรับจำนวนผลงานที่ต้องการสร้าง (1–10 งาน)')+'</small></div>'+
          '<div class="wk-cf-st-c"><button type="button" class="btn ghost icon wk-st-btn" id="wkStDec" aria-label="ลดจำนวนผลงาน"><span class="ms" aria-hidden="true">remove</span></button><span class="wk-st-val" id="wkStVal">'+count+'</span><button type="button" class="btn ghost icon wk-st-btn" id="wkStInc" aria-label="เพิ่มจำนวนผลงาน"><span class="ms" aria-hidden="true">add</span></button></div></div>')))+
        '<div class="wk-cf-cr">'+
          '<div class="wk-cr-row"><span>อัตราเครดิต AI</span><b>'+rate+' เครดิต / ผลงาน</b></div>'+
          '<div class="wk-cr-row main"><span>เครดิตที่ต้องใช้</span><b id="wkCrCost">'+(count*rate)+' เครดิต</b></div>'+
          '<div class="wk-cr-row"><span>เครดิตปัจจุบันของคุณ</span><b>'+a.coins+' เครดิต</b></div>'+
          '<div class="wk-cr-row rem"><span>เครดิตคงเหลือหลังใช้</span><b id="wkCrRem">'+(a.coins-count*rate)+' เครดิต</b></div>'+
        '</div>'+
        '<p class="wk-cf-note"><span class="ms" aria-hidden="true">verified_user</span>หากอ่านไฟล์ไม่สำเร็จหรือไม่พบข้อมูล ระบบจะคืนเครดิตให้อัตโนมัติ</p>'+
      '</div>'+
      '<div class="dg-a"><button type="button" class="btn cancel" data-x>ยกเลิก</button><button type="button" class="btn filled" id="wkGo"><span class="ms" aria-hidden="true">auto_awesome</span><span id="wkGoTx">เริ่มเลย</span></button></div>';
    m.box.querySelector('[data-x]').onclick=m.close;
    var selectedTitles = hasProjs ? projs.map(function(p){return p.title}) : [];
    function sync(){
      if(hasProjs){
        var checked = [].slice.call(m.box.querySelectorAll('.wk-prj-cb:checked'));
        count = checked.length;
        selectedTitles = checked.map(function(cb){return projs[+cb.dataset.pki].title});
        var scEl = m.box.querySelector('#wkSelCount');
        if(scEl) scEl.textContent = 'เลือก ' + count + ' จาก ' + projs.length + ' งาน';
        var saEl = m.box.querySelector('#wkSelAll');
        if(saEl) saEl.textContent = count === 0 ? 'เลือกทั้งหมด' : 'ไม่เลือกเลย';
      }
      var cost=count*rate,rem=a.coins-cost,vEl=m.box.querySelector('#wkStVal');
      if(vEl)vEl.textContent=count;m.box.querySelector('#wkCrCost').textContent=cost+' เครดิต';m.box.querySelector('#wkCrRem').textContent=rem+' เครดิต';
      var go=m.box.querySelector('#wkGo'),goTx=m.box.querySelector('#wkGoTx');
      if(count===0){
        go.disabled=true;go.classList.remove('filled');go.classList.add('outlined');goTx.textContent='เลือกอย่างน้อย 1 งาน';
      }else if(a.coins<cost){
        go.disabled=false;go.classList.remove('filled');go.classList.add('outlined');goTx.textContent='เครดิตไม่พอ เติมเครดิต';go.onclick=function(){m.close();openAcct('credits')}
      }else{
        go.disabled=false;go.classList.remove('outlined');go.classList.add('filled');goTx.textContent=isSingle?'เริ่มเติมข้อมูล ('+cost+' เครดิต)':'เริ่มสร้าง '+count+' งาน ('+cost+' เครดิต)';
        go.onclick=function(){m.close();executeGen(mode,files,count,isSingle,hasProjs?selectedTitles:null)}
      }
    }
    var sa=m.box.querySelector('#wkSelAll');
    if(sa){
      sa.onclick=function(){
        var anyChecked=m.box.querySelectorAll('.wk-prj-cb:checked').length>0;
        m.box.querySelectorAll('.wk-prj-cb').forEach(function(c){c.checked=!anyChecked});
        sync();
      };
    }
    m.box.querySelectorAll('.wk-prj-cb').forEach(function(c){c.onchange=sync});
    var dec=m.box.querySelector('#wkStDec'),inc=m.box.querySelector('#wkStInc');
    if(dec&&inc){dec.onclick=function(){if(count>1){count--;sync()}};inc.onclick=function(){if(count<10){count++;sync()}}}
    sync();m.box.querySelector('#wkGo').focus()
  }).catch(function(err){
    if(cancelled||!document.body.contains(m.el))return;
    m.close();
    toast('ไม่สามารถสแกนไฟล์ได้: '+(err&&err.message?err.message:'ข้อผิดพลาดเครือข่าย'));
  })}
function executeGen(mode,files,units,isSingle,selectedTitles){var rate=AICOST.case||5,cost=units*rate,fileNames=files.map(function(f){return f.name}).join(', '),desc=(isSingle?'อ่านไฟล์งาน ':'สกัดผลงาน '+units+' ชิ้น ')+fileNames;
  if(!crSpend('case',cost,desc,true))return;
  var lab='กำลังให้ AI อ่านไฟล์ '+files.length+' ไฟล์ และสกัดภาพ…';
  pickDlg({title:isSingle?'AI สกัดข้อมูลงานนี้ให้แล้ว':'AI สกัดผลงาน '+units+' ชิ้นให้แล้ว',sub:'จาก '+fileNames,loading:lab,real:1,refund:'case',refundAmount:cost,retry:function(){executeGen(mode,files,units,isSingle,selectedTitles)},
    load:function(){return readWorks(files,units,isSingle,selectedTitles).then(function(works){return isSingle?genSingleWorkFromAI(works[0]):genWorksFromAI(works)})},
    after:isSingle?null:function(){go('works',null)}})}
function genWorksFromAI(works){return works.map(function(rw,i){return{group:'ผลงาน',title:rw.title||('ผลงานชิ้นที่ '+(i+1)),mode:'ผลงานใหม่',
  html:(rw.cover?'<div class="pk-cover"><img src="'+esc(rw.cover)+'" alt="" /></div>':'')+'<p><b>'+esc(rw.cat?rw.cat+' · ':'')+esc(rw.sum||'')+'</b></p>'+(rw.tags&&rw.tags.length?tg(rw.tags):'')+
       '<p class="pk-det">'+esc([rw.role,rw.team,rw.year?'ปี '+rw.year:''].filter(Boolean).join(' · '))+(rw.chapters&&rw.chapters.length?' · Case study '+rw.chapters.length+' บท':'')+(rw.images&&rw.images.length?' · ภาพ '+rw.images.length+' ภาพ':'')+'</p>',
  apply:function(){var w=NEW.works(),cid=w.caseIds[0],c=D.cases[cid];
    w.title=rw.title||'ผลงานใหม่';if(rw.cat)w.cat=rw.cat;if(rw.year)w.year=rw.year;if(rw.tags&&rw.tags.length)w.tags=rw.tags.slice();if(rw.cover)w.cover=rw.cover;if(rw.sum)w.sum=rw.sum;
    c.title=rw.title||'ภาพรวม';c.sum=rw.sum||'';c.cat=rw.cat||'';c.tags=rw.tags?rw.tags.slice():[];c.role=rw.role||'';c.team=rw.team||'';if(rw.scope&&rw.scope.length)c.scope=rw.scope.slice();
    c.teaser=c.teaser||{};if(rw.problem)c.teaser.problem=rw.problem;if(rw.solution)c.teaser.solution=rw.solution;if(rw.result)c.teaser.result=rw.result;
    if(rw.chapters&&rw.chapters.length){c.chapters=rw.chapters.map(function(ch,idx){var blks=[];if(ch.text)blks.push({type:'p',text:ch.text});if(ch.items&&ch.items.length)blks.push({type:'out',title:'ประเด็นสำคัญ',items:ch.items.slice()});if(rw.images&&rw.images[idx+1])blks.push({type:'image',src:rw.images[idx+1],cap:''});if(!blks.length)blks.push(newBlk('p'));return{t:ch.title||('บทที่ '+(idx+1)),b:blks}})}
    D.works.push(w)}}})}
function genSingleWorkFromAI(rw){if(!rw||!view.sub||!view.sub.id)return [];var w=D.works[idx(D.works,view.sub.id)];if(!w)return [];var it=[];
  it.push({title:'ข้อมูลการ์ดและภาพรวม',mode:'แทนของเดิม',html:(rw.cover?'<div class="pk-cover"><img src="'+esc(rw.cover)+'" alt="" /></div>':'')+'<p><b>'+esc(rw.title)+'</b>'+(rw.cat?' · '+esc(rw.cat):'')+(rw.year?' ('+rw.year+')':'')+'</p>'+(rw.sum?'<p>'+esc(rw.sum)+'</p>':'')+(rw.tags&&rw.tags.length?tg(rw.tags):''),
    apply:function(){if(rw.title)w.title=rw.title;if(rw.cat)w.cat=rw.cat;if(rw.year)w.year=rw.year;if(rw.tags&&rw.tags.length)w.tags=rw.tags.slice();if(rw.cover)w.cover=rw.cover;if(rw.sum)mc(w).sum=rw.sum}});
  if(rw.problem||rw.solution||rw.result){it.push({title:'โจทย์ ทางแก้ และผลลัพธ์',mode:'แทนของเดิม',html:(rw.problem?'<p><b>โจทย์:</b> '+esc(rw.problem)+'</p>':'')+(rw.solution?'<p><b>ทางแก้:</b> '+esc(rw.solution)+'</p>':'')+(rw.result?'<p><b>ผลลัพธ์:</b> '+esc(rw.result)+'</p>':''),
    apply:function(){var c=mc(w);c.teaser=c.teaser||{};if(rw.problem)c.teaser.problem=rw.problem;if(rw.solution)c.teaser.solution=rw.solution;if(rw.result)c.teaser.result=rw.result}})}
  if(rw.role||rw.team||(rw.scope&&rw.scope.length)){it.push({title:'บทบาทและทีม',mode:'แทนของเดิม',html:'<p>'+esc([rw.role,rw.team].filter(Boolean).join(' · '))+'</p>'+(rw.scope&&rw.scope.length?tg(rw.scope):''),
    apply:function(){var c=mc(w);if(rw.role)c.role=rw.role;if(rw.team)c.team=rw.team;if(rw.scope&&rw.scope.length)c.scope=rw.scope.slice()}})}
  if(rw.chapters&&rw.chapters.length){it.push({title:'เนื้อหา Case study '+rw.chapters.length+' บท',mode:'แทนบทเดิม',html:'<ul>'+rw.chapters.map(function(ch){return '<li>'+esc(ch.title)+'</li>'}).join('')+'</ul>'+(rw.images&&rw.images.length>1?'<p class="hint">พร้อมภาพประกอบ '+(rw.images.length-1)+' ภาพ</p>':''),
    apply:function(){var c=mc(w);c.chapters=rw.chapters.map(function(ch,idx){var blks=[];if(ch.text)blks.push({type:'p',text:ch.text});if(ch.items&&ch.items.length)blks.push({type:'out',title:'ประเด็นสำคัญ',items:ch.items.slice()});if(rw.images&&rw.images[idx+1])blks.push({type:'image',src:rw.images[idx+1],cap:''});if(!blks.length)blks.push(newBlk('p'));return{t:ch.title||('บทที่ '+(idx+1)),b:blks}})}})}
  return it}
function workFrom(name){var B=DEF.cases.bank,t=name.replace(/\.[a-z0-9]+$/i,'').replace(/[_-]+/g,' ').trim()||'ผลงานใหม่';return{title:t,apply:function(){var w=NEW.works(),k=w.caseIds[0],c=D.cases[k];w.title=t;w.cat=B.cat;c.title=t;c.sum='';c.teaser.problem=(B.teaser||{}).problem||'';c.teaser.solution=(B.teaser||{}).solution||'';c.role=B.role;c.chapters=clone(B.chapters);D.works.push(w)}}}
function genWorks(files){return files.map(function(n){var x=workFrom(n);return{group:'ผลงาน',title:x.title,mode:'ผลงานใหม่',html:'<p>จาก '+esc(n)+' · การ์ด + โจทย์ ทางแก้ (ร่าง) + Case study '+(DEF.cases.bank.chapters||[]).length+' บท · ภาพปกใส่เองทีหลัง</p>',apply:x.apply}})}
function genAll(src){var it=(src.text?genProfileText(src.text):genProfileDoc()).map(function(x){x.group=/ประวัติ|การศึกษา/.test(x.title)?'ประวัติ':'โปรไฟล์';return x});
  var P=DEF.process||[];if(!D.process.length||src.text)it.push({group:'วิธีทำงาน',title:P.length+' ขั้นตอน',mode:'เพิ่มเป็นขั้นใหม่',html:'<p>'+esc(P.map(function(s){return s.title}).join(' → '))+'</p>',apply:function(){genProcess().forEach(function(x){x.apply()})}});
  if(src.text&&/งาน|โปรเจกต์|project|แอป|app/i.test(src.text))it.push({group:'ผลงาน',title:'ผลงานจากที่เล่า',mode:'ผลงานใหม่',html:'<p>ได้การ์ดผลงานกับ Case study ฉบับร่างจากเรื่องที่เล่า ตั้งชื่องานใหม่ให้ตรงอีกทีนะ</p>',apply:workFrom('ผลงานจากที่เล่า').apply});
  return it}
function runGen(mode,src){var ck={process:'steps',all:'resume',profile:'resume',works:'case'}[mode];if(ck&&!crSpend(ck,0,src.file||(src.files&&src.files.join(', '))||(mode==='process'?'วิธีทำงาน':'เรื่องที่เล่า'),!!(src.blob&&(mode==='all'||mode==='profile'))))return;var lab=src.file?'กำลังอ่าน '+src.file+'…':'กำลังเรียบเรียงเรื่องที่เล่า…';
  if(src.blob&&(mode==='all'||mode==='profile')){pickDlg({title:mode==='all'?'AI แยกใส่ให้ทุกแท็บแล้ว':'AI เติมข้อมูลให้แล้ว',sub:'จาก '+src.file,loading:lab,real:1,refund:ck,retry:function(){runGen(mode,src)},load:function(){return readResume(src.blob).then(function(r){return genResume(r,mode==='all')})}});return}
  if(mode==='all')pickDlg({title:'AI แยกใส่ให้ทุกแท็บแล้ว',sub:src.file?'จาก '+src.file:'จากเรื่องที่คุณเล่า',loading:lab,make:function(){return genAll(src)}});
  if(mode==='works')pickDlg({title:'AI เตรียมผลงาน '+src.files.length+' ชิ้นแล้ว',sub:'จาก '+src.files.join(', '),loading:'กำลังอ่าน '+src.files.length+' ไฟล์…',note:'ติ๊กชิ้นที่อยากเพิ่ม ตัวเลขผลลัพธ์ต้องใส่เองนะ',make:function(){return genWorks(src.files)},after:function(){go('works',null)}});
  if(mode==='profile')pickDlg({title:'AI เติมข้อมูลให้แล้ว',sub:src.file?'จาก '+src.file:'จากเรื่องที่คุณเล่า',loading:lab,make:function(){return src.text?genProfileText(src.text):genProfileDoc()}});
  if(mode==='work')pickDlg({title:'AI เติมเรื่องงานนี้ให้แล้ว',sub:src.file?'จาก '+src.file:'จากเรื่องที่คุณเล่า',loading:lab,note:'ติ๊กส่วนที่อยากใช้ ตัวเลขผลลัพธ์ต้องใส่เองนะ',make:genWork});
  if(mode==='process')pickDlg({title:'AI เสนอขั้นตอนให้แล้ว',sub:src.ask?'ตามคำขอ “'+src.text+'”':src.text?'จากเรื่องที่คุณเล่า':'จากโปรไฟล์และผลงานของคุณ',loading:src.ask?'กำลังร่างขั้นตอน…':src.text?lab:'กำลังดูโปรไฟล์และผลงาน…',make:function(){return genProcess(src.text)},order:1,wait:src.text?1100:900})}

function addItems(p,src,same){var a=D[p]||(D[p]=[]),pre={};pre[p]=[];src.forEach(function(x){if(!a.some(function(y){return same(x,y)})){var c=clone(x);delete c.id;pre[p].push(c)}});N(pre)[p].forEach(function(x){x.id=nid(p.charAt(0));a.push(x)})}
function genResume(r,all){var it=[],P=D.profile,has=function(x){return !!String(x||'').trim()},G=function(g){return all?g:undefined};
  if(has(r.name)||has(r.role))it.push({group:G('โปรไฟล์'),title:'ชื่อและตำแหน่ง',mode:'แทนของเดิม',html:'<p>'+esc([r.name||r.fullName,r.role].filter(has).join(' · '))+'</p>',apply:function(){if(has(r.name)||has(r.fullName))P.name=r.name||r.fullName;if(has(r.fullName))P.fullName=r.fullName;if(has(r.role))P.role=r.role}});
  var hd=(r.headline||[]).filter(has).slice(0,2);if(hd.length)it.push({group:G('โปรไฟล์'),title:'ประโยคแนะนำตัว',mode:'แทนของเดิม',html:'<p>'+esc(hd.join(' / '))+'</p>',apply:function(){P.headline=[hd[0]||'',hd[1]||'']}});
  if(has(r.lede))it.push({group:G('โปรไฟล์'),title:'คำเกริ่น',mode:'แทนของเดิม',html:'<p>'+esc(r.lede)+'</p>',apply:function(){P.lede=r.lede.slice(0,140)}});
  var sk=(r.skills||[]).filter(has);if(sk.length)it.push({group:G('โปรไฟล์'),title:'ทักษะ '+sk.length+' อัน',mode:'เพิ่มต่อจากของเดิม',html:tg(sk),apply:function(){addSkills(sk.filter(function(x){return !skGroupOf(x)}))}});
  var ex=(r.experience||[]).filter(function(j){return has(j.title)||has(j.org)});
  if(ex.length)it.push({group:G('ประวัติ'),title:'ประวัติงาน '+ex.length+' ที่',mode:'เพิ่มเป็นรายการใหม่',html:'<ul>'+ex.map(function(j){return '<li>'+esc([j.title,j.org,j.fromYear?(j.fromYear+' – '+(j.now?'ปัจจุบัน':j.toYear||'')):''].filter(has).join(' · '))+'</li>'}).join('')+'</ul>',
   apply:function(){addItems('experience',ex.map(function(j){return{title:j.title,org:j.org,type:j.type||'งานประจำ',from:ym(j.fromYear,j.fromMonth)||{y:null,m:null},to:j.now?null:ym(j.toYear,j.toMonth),now:!!j.now,points:(j.points||[]).filter(has),skills:[],logo:null,related:null}}),function(a,b){return a.title===b.title&&a.org===b.org})}});
  var ed=(r.education||[]).filter(function(j){return has(j.major)||has(j.org)});
  if(ed.length)it.push({group:G('ประวัติ'),title:'การศึกษา '+ed.length+' ที่',mode:'เพิ่มเป็นรายการใหม่',html:'<ul>'+ed.map(function(j){return '<li>'+esc([j.level,j.major,j.org].filter(has).join(' · '))+'</li>'}).join('')+'</ul>',
   apply:function(){addItems('education',ed.map(function(j){return{level:j.level||'ปริญญาตรี',major:j.major,faculty:j.faculty,org:j.org,gpa:j.gpa,honors:j.honors,degree:'',from:ym(j.fromYear)||{y:null,m:null},to:ym(j.toYear),now:false,logo:null,highlights:[],skills:[],activities:[],files:[]}}),function(a,b){return a.major===b.major&&a.org===b.org})}});
  var lk=(r.links||[]).map(aiLink).filter(Boolean);
  if(has(r.phone))lk.push({label:'เบอร์โทร',icon:'call',url:r.phone});
  var ct=[r.email,r.location].concat(lk.map(function(l){return l.label+' '+l.url})).filter(has);
  if(ct.length)it.push({group:G('ติดต่อ'),title:'ช่องทางติดต่อ',mode:'เติมช่องที่ยังว่าง',html:'<ul>'+ct.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul>',
   apply:function(){var C=D.contact;if(has(r.email)&&!has(C.email))C.email=r.email;if(has(r.location)&&!has(P.location))P.location=r.location;lk.forEach(function(l){if(C.links.length>=MAXLK||C.links.some(function(x){return x.url===l.url}))return;C.links.push({id:nid('l'),label:l.label,icon:l.icon,url:l.url})})}});
  return it}
/* ลิงก์จาก AI: เป็นลิงก์อยู่แล้ว = ใช้ตามนั้น (รู้จักโดเมน = ตั้งช่องทางให้) · ได้แค่ชื่อผู้ใช้ + ชื่อแพลตฟอร์มที่รู้จัก = ประกอบลิงก์ตามรูปแบบในช่อง (เช่น GitHub: octocat → github.com/octocat)
   ไม่รู้ว่าเป็นที่ไหน = ไม่ใส่ (ดีกว่าใส่ค่าที่เปิดไม่ได้) */
var CHDOM={'twitter.com':'X','x.com':'X','youtu.be':'YouTube','fb.com':'Facebook','lin.ee':'LINE','line.me':'LINE'};
function aiLink(l){var u=String((l&&l.url)||'').trim(),lab=String((l&&l.label)||'').trim(),low=u.toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'');if(!u)return null;
  var byName=function(n){n=String(n||'').toLowerCase();if(n==='twitter')n='x';return CH.filter(function(x){return x[0].toLowerCase()===n})[0]};
  if(/^[a-z]+:/i.test(u)||/^[^\s@\/]+\.[a-z]{2,}(\/|$)/i.test(low)){var host=low.split('/')[0],c=CH.filter(function(x){return x[2].indexOf('.')>0&&host===x[2].split('/')[0]})[0]||byName(CHDOM[host]);return{label:c?c[0]:(lab||'เว็บไซต์'),icon:c?c[1]:'language',url:u}}
  var h=u.replace(/^@/,''),c2=byName(lab);if(!c2||!/^[a-z0-9_.-]{1,60}$/i.test(h))return null;
  if(c2[0]==='LINE')return{label:'LINE',icon:c2[1],url:h};
  if(c2[2].indexOf('ชื่อ')<0)return null;return{label:c2[0],icon:c2[1],url:c2[2].replace('ชื่อ',h)}}
function genProfileDoc(){var X=DEF,P=X.profile,it=[];
  it.push({title:'ชื่อและตำแหน่ง',mode:'แทนของเดิม',html:'<p>'+esc(P.name)+' · '+esc(P.role)+'</p>',apply:function(){D.profile.name=P.name;D.profile.role=P.role}});
  it.push({title:'ประโยคแนะนำตัว',mode:'แทนของเดิม',html:'<p>'+esc(P.headline.join(' / '))+'</p>',apply:function(){D.profile.headline=P.headline.slice()}});
  it.push({title:'คำเกริ่น',mode:'แทนของเดิม',html:'<p>'+esc(P.lede)+'</p>',apply:function(){D.profile.lede=P.lede}});
  it.push({title:'ทักษะ '+P.skills.length+' อัน',mode:'เพิ่มต่อจากของเดิม',html:tg(P.skills),apply:function(){addSkills(P.skills)}});
  it.push({title:'ประวัติงาน '+X.experience.length+' ที่',mode:'เพิ่มเป็นรายการใหม่',html:'<ul>'+X.experience.map(function(j){return '<li>'+esc(j.title)+' · '+esc(j.org)+' · '+esc(j.period)+'</li>'}).join('')+'</ul>',apply:function(){addItems('experience',X.experience,function(a,b){return a.title===b.title&&a.org===b.org})}});
  it.push({title:'การศึกษา '+X.education.length+' ที่',mode:'เพิ่มเป็นรายการใหม่',html:'<ul>'+X.education.map(function(j){return '<li>'+esc(j.degree)+' · '+esc(j.org)+'</li>'}).join('')+'</ul>',apply:function(){addItems('education',X.education,function(a,b){return a.degree===b.degree&&a.org===b.org})}});
  return it}
function genProfileText(t){var low=t.toLowerCase(),sk=SKILLS.concat(bank()).filter(function(s){return low.indexOf(s.toLowerCase())>=0}),role=ROLES.filter(function(r){return low.indexOf(r.toLowerCase())>=0})[0],yrs=(t.match(/(\d{1,2})\s*ปี/)||[])[1],it=[];
  if(role)it.push({title:'ตำแหน่ง',mode:'แทนของเดิม',html:'<p>'+esc(role)+'</p>',apply:function(){D.profile.role=role}});
  var hd=aiFor('head')[0];it.push({title:'ประโยคแนะนำตัว',mode:'แทนของเดิม',html:'<p>'+esc(hd.join(' / '))+'</p>',apply:function(){D.profile.headline=hd.slice()}});
  var ld=(role?'เป็น '+role+(yrs?' มา '+yrs+' ปี':'')+' ':'')+(sk.length?'ถนัด '+sk.slice(0,2).join(' และ ')+' ':'')+'ชอบเริ่มงานจากการคุยกับผู้ใช้ แล้วทำงานใกล้ชิดกับทีม dev';
  it.push({title:'คำเกริ่น',mode:'แทนของเดิม',html:'<p>'+esc(ld)+'</p>',apply:function(){D.profile.lede=ld.slice(0,140)}});
  if(sk.length)it.push({title:'ทักษะ '+sk.length+' อัน',mode:'เพิ่มต่อจากของเดิม',html:tg(sk),apply:function(){addSkills(sk)}});
  if(yrs)it.push({title:'ประวัติงาน',mode:'เพิ่มเป็นรายการใหม่',html:'<p>'+esc((role||'ตำแหน่งงาน')+' · เริ่มปี '+(YEAR-yrs))+' (ใส่ชื่อบริษัทเองในแท็บ “ประวัติ”)</p>',apply:function(){var e=NEW.experience();e.title=role||'';e.start=YEAR-yrs;e.period=(YEAR-yrs)+' – ปัจจุบัน';D.experience.push(e)}});
  return it}
function mc(w){if(!(w.caseIds||[])[0]||!D.cases[w.caseIds[0]]){var k=nid('c');D.cases[k]=newCase(w.title);w.caseIds=[k].concat((w.caseIds||[]).filter(function(x){return D.cases[x]}))}return D.cases[w.caseIds[0]]}
function genWork(){var w=D.works[idx(D.works,view.sub.id)],B=DEF.cases.bank,t=B.teaser||{},it=[];
  it.push({title:'ชื่องานและประเภท',mode:'แทนของเดิม',html:'<p>'+esc(B.title)+' · '+esc(B.cat)+'</p>',apply:function(){w.title=B.title;w.cat=B.cat}});
  it.push({title:'สรุป 1 ประโยค',mode:'แทนของเดิม',html:'<p>'+esc(B.sum)+'</p>',apply:function(){mc(w).sum=B.sum}});
  it.push({title:'โจทย์และทางแก้',mode:'แทนของเดิม',html:'<p>โจทย์: '+esc(t.problem)+'</p><p>ทางแก้: '+esc(t.solution)+'</p>',apply:function(){var c=mc(w);c.teaser=c.teaser||{};c.teaser.problem=t.problem;c.teaser.solution=t.solution}});
  it.push({title:'บทบาท ทีม และระยะเวลา',mode:'แทนของเดิม',html:'<p>'+esc([B.role,B.team,B.time].filter(Boolean).join(' · '))+'</p>',apply:function(){var c=mc(w);c.role=B.role;c.team=B.team;c.time=B.time}});
  it.push({title:'ขอบเขตงาน',mode:'แทนของเดิม',html:tg(B.scope||[]),apply:function(){mc(w).scope=(B.scope||[]).slice()}});
  it.push({title:'เนื้อหาหน้ารายละเอียด '+(B.chapters||[]).length+' บท',mode:'แทนบทเดิม',html:'<ul>'+(B.chapters||[]).map(function(c){return '<li>'+esc(c.t)+'</li>'}).join('')+'</ul>',apply:function(){mc(w).chapters=clone(B.chapters)}});
  return it}
var GP={dt:[['Research','คุยกับผู้ใช้ ดูข้อมูลเดิม'],['Define','สรุปปัญหาและเป้าหมาย'],['Ideate','หาไอเดียหลายทาง แล้วเลือก'],['Prototype','ทำต้นแบบให้ลองกด'],['Test','ให้ผู้ใช้ลอง แล้วแก้']],dd:[['Discover','หาข้อมูลให้กว้างที่สุด'],['Define','เลือกปัญหาที่จะแก้'],['Develop','ลองหลายทางออก'],['Deliver','ทดสอบแล้วส่งมอบ']],ag:[['Plan','วางแผนงานของ sprint กับทีม'],['Design','ออกแบบและทำ prototype'],['Build','ทีม dev สร้างจริง'],['Review','ดูผล แล้วปรับใน sprint ถัดไป']]};
function genProcess(t){t=String(t||'');var L=/design thinking/i.test(t)?GP.dt:/double|diamond/i.test(t)?GP.dd:/agile|sprint|สปรินต์/i.test(t)?GP.ag:null;
  if(L)return L.map(function(x){return{title:x[0],mode:'เพิ่มเป็นขั้นใหม่',html:'<p>'+esc(x[1])+'</p>',apply:function(){var n=NEW.process();n.title=x[0];n.summary=x[1];D.process.push(n)}}});
  return genProcessDef().slice(0,/3 ขั้น/.test(t)?3:9)}
function genProcessDef(){return (DEF.process||[]).map(function(s){return{title:s.title,mode:'เพิ่มเป็นขั้นใหม่',html:'<p>'+esc(s.summary)+'</p>',apply:function(){var n=NEW.process();n.title=s.title;n.summary=s.summary;n.detail=s.detail||'';n.outputs=(s.outputs||[]).slice();D.process.push(n)}}})}
/* ---------- Select ของระบบ = ปุ่มทริกเกอร์ + Menu (components: Menu · Popover · Command palette)
   ค้นหาได้ · จัดกลุ่มแบบลงลึก (ผลงาน → Case study) · ↑↓ Enter Esc · พลิกขึ้นเมื่อที่ด้านล่างไม่พอ ---------- */
var MN=null,DS={};
function dselBtn(id,path,opts,v,o){o=o||{};DS[path]={opts:opts,o:o};var cur=opts.filter(function(x){return String(x[0])===String(v==null?'':v)})[0];
  return '<button type="button" class="in dsel'+(cur?'':' ph')+'" id="'+id+'" data-menu="dsel:'+esc(path)+'" aria-haspopup="listbox" aria-expanded="false"'+(o.menu==='feat'?' aria-labelledby="featL '+id+'"':o.lab?' aria-labelledby="'+o.lab+' '+id+'"':'')+'><span>'+(cur&&cur[2]?'<span class="ms dsel-i" aria-hidden="true">'+cur[2]+'</span>':'')+esc(cur?cur[1]:(o.ph||'เลือก…'))+'</span><span class="ms" aria-hidden="true">expand_more</span></button>'}
function menuCfg(key,b){
  if(key.indexOf('order:')===0){var k=key.slice(6),opts=k==='works'?[['manual','เรียงเอง (ลากได้)'],['new','ใหม่สุดก่อน'],['type','ตามหมวด']]:[['auto','ใหม่สุดก่อน'],['asc','เก่าสุดก่อน'],['manual','เรียงเอง (ลากได้)']];
   return{label:'ลำดับบนหน้าเว็บ',note:'หน้าเว็บจะเรียงตามนี้ด้วย',items:opts.map(function(x){return{v:x[0],label:x[1]}}),value:D.order[k]||opts[0][0],onPick:function(v){var was=D.order[k];D.order[k]=v;S.order[k]=v;persistS();persist();render();if(was===v)return;var sec=k==='works'?'works':'experience',nm=opts.filter(function(x){return x[0]===v})[0][1];setTimeout(function(){msg({type:'pf:focus',section:sec})},400);
     toast('เรียงแบบ “'+nm+'” แล้ว หน้าเว็บเรียงตามนี้ด้วย',innerWidth<720?{label:'ดูบนเว็บ',fn:function(){$('edPrev').classList.add('open');$('edPClose').focus();msg({type:'pf:focus',section:sec})}}:null)},back:'[data-menu="'+key+'"]'}}
  if(key.indexOf('lkch:')===0){var li=key.slice(5),La=D.contact.links,curL=li==='new'?null:La[+li],used=La.map(function(x){return x.label});
   return{label:'เลือกช่องทาง',w:260,value:curL?(chOf(curL)&&!curL.custom?curL.label:'__other'):'',back:'#__none',
    items:CH.filter(function(c){return (curL&&curL.label===c[0])||used.indexOf(c[0])<0}).sort(function(a,b){var o=chOrd(),x=o.indexOf(a[0]),y=o.indexOf(b[0]);return (x<0?99:x)-(y<0?99:y)}).map(function(c){return{v:c[0],label:c[0],icon:c[1]}}).concat([{v:'__other',label:'อื่นๆ',sub:'พิมพ์ชื่อช่องทางเอง',icon:'link'}]),
    onPick:function(v){var c=CH.filter(function(x){return x[0]===v})[0],it=curL;if(!it){snap('เพิ่มช่องทาง');it=NEW['contact.links']();La.push(it)}LKNEW=it;
     if(c){it.label=c[0];it.icon=c[1];delete it.custom}else{if(chOf(it)||!it.custom)it.label='';it.icon='link';it.custom=true}
     persist();render();var ix=La.indexOf(it),f=document.querySelector('[data-k="contact.links.'+ix+(c?'.url':'.label')+'"]');f&&f.focus()}}}
  if(key==='feat'){var it3=[];(D.works||[]).forEach(function(w){var ks=(w.caseIds||[]).filter(function(k){return D.cases[k]});if(!ks.length)return;it3.push({head:w.title||'(ยังไม่มีชื่อ)'});ks.forEach(function(k,n){var t=D.cases[k].title;it3.push({v:k,grp:w.title,label:'ตอน '+(n+1)+' · '+(t&&t!==w.title?t:n?'ยังไม่มีชื่อ':'ภาพรวม'),sub:(D.cases[k].teaser||{}).problem||''})})});
   return{label:'เลือก Case study บนหน้าแรก',w:340,search:true,ph:'ค้นหางาน หรือตอน',multi:true,max:3,note:'เลือกได้สูงสุด 3 อัน',items:it3,value:function(){return D.featuredCases||[]},
    onToggle:function(v){[D,S].forEach(function(o){var F=(o.featuredCases||[]).slice(),i=F.indexOf(v);if(i>=0)F.splice(i,1);else if(F.length<3)F.push(v);o.featuredCases=F;o.featuredCase=F[0]||null});persistS();persist()},onClose:function(){render()},back:'#__none'}}
  if(key.indexOf('wcat:')===0){var cp0=key.slice(5),md0=wcMode(),cats0=(D.workCats||[]);
   var useCat=function(v){set(D,cp0,v);persist();render();var t0=document.querySelector('[data-menu="'+key+'"]');t0&&t0.focus()};
   return{label:'เลือกหมวด',search:true,ph:'ค้นหา หรือพิมพ์ชื่อหมวดใหม่',addNew:true,note:'ไม่มีหมวดที่ต้องการ พิมพ์ชื่อใหม่ หรือกด “สร้างหมวดใหม่” ได้เลย',
    items:[{v:'',label:'ไม่ใส่หมวด'}].concat(cats0.map(function(c){return{v:c,label:c}})).concat([{v:'__new',label:'สร้างหมวดใหม่…',icon:'add',keep:1}]),value:get(D,cp0)||'',
    onPick:function(v){if(v==='__new'){catDlg(function(nv){addCat(nv);useCat(nv);toast('สร้างหมวด “'+nv+'” แล้ว ใช้กับงานอื่นได้ด้วย')});return}if(v.indexOf('__add:')===0){v=v.slice(6);addCat(v);toast('สร้างหมวด “'+v+'” แล้ว ใช้กับงานอื่นได้ด้วย')}useCat(v)},back:'#__none'}}
  if(key==='feat-old'){var fw2=(D.works||[]).filter(function(w){var k=(w.caseIds||[])[0];return k&&D.cases[k]&&(D.featuredCases||[]).indexOf(k)<0});
   return{label:'เลือกงานโชว์บนหน้าแรก',search:fw2.length>6,ph:'ค้นหาผลงาน',items:fw2.map(function(w){return{v:w.caseIds[0],label:w.title||'(ยังไม่มีชื่อ)',sub:(D.cases[w.caseIds[0]].teaser||{}).problem||'ยังไม่มีโจทย์ในภาพรวมงาน'}}),value:null,onPick:function(v){[D,S].forEach(function(o){o.featuredCases=(o.featuredCases||[]).filter(function(x){return x!==v}).concat(v).slice(0,3);o.featuredCase=o.featuredCases[0]});persistS();persist();render();say('เพิ่มบนหน้าแรกแล้ว')},back:'#__none'}}
  if(key.indexOf('tpl:')===0){var tk=key.slice(4),tc=D.cases[tk],rec=tplRec(tk),cu=tplOf(tc),it=[{head:'แนะนำสำหรับงานนี้'}],grp0=null,line=function(t){return{v:t[0],label:t[1],sub:t[3].map(function(x){return x[0]}).join(' → ')}};
   rec.forEach(function(id){it.push(line(TPL.filter(function(x){return x[0]===id})[0]))});
   TPL.forEach(function(t){if(rec.indexOf(t[0])>=0)return;if(t[2]!==grp0){grp0=t[2];it.push({head:t[2]})}it.push(line(t))});
   return{label:'เลือกโครงเรื่อง',w:340,search:true,ph:'ค้นหาโครงเรื่อง',items:it,value:cu?cu[0]:null,preview:function(v){var t=TPL.filter(function(x){return x[0]===v})[0];return t?tplWire(t):''},
    onPick:function(v){var nm=TPL.filter(function(x){return x[0]===v})[0][1],apply=function(){snap('เปลี่ยนโครงเรื่อง');tc.chapters=tplChapters(v);persist();render();say('ใช้โครง '+nm+' แล้ว');var b=$('tplB');b&&b.focus()};if(isPristine(tc))apply();else confirmDlg({title:'ใช้โครง “'+nm+'” แทนบทเดิม?',body:'บทและเนื้อหาในหน้านี้จะถูกแทนที่ ถ้าเปลี่ยนใจกด “ยกเลิก” ในแผงนี้ได้',ok:'ใช้โครงนี้'},apply)},back:'#__none'}}
  if(key.indexOf('blk:')===0){var bp=key.slice(4),bi2=[],g1=null;BLK.forEach(function(t){if(t[3]!==g1){g1=t[3];bi2.push({head:t[3]})}bi2.push({v:t[0],label:t[1],sub:t[4],icon:t[2]})});
   return{label:'เพิ่มบล็อก',w:320,items:bi2,value:null,preview:function(v){var t=BNAME[v];return t?'<p class="pv-t">'+esc(t[1])+'</p><p class="pv-d">'+esc(t[4])+'</p><div class="pv-one">'+wf(v)+'</div>':''},
    onPick:function(v){var a=get(D,bp)||[];if(a.length>=MAXBLK){toast('บทนี้ครบ '+MAXBLK+' บล็อกแล้ว เพิ่มเป็นบทใหม่ได้');return}a.push(newBlk(v));set(D,bp,a);persist();render();var bl=document.querySelector('[data-list="'+bp+'"]'),last=bl&&bl.lastElementChild,f=last&&last.querySelector('input,textarea,button.pv,[data-galadd]');if(f){f.focus();last.scrollIntoView({block:'nearest'})}say('เพิ่มบล็อก '+BNAME[v][1]+' แล้ว')},back:'#__none'}}
  if(key==='skgrp'){var have=(D.profile.skillSets||[]).map(function(g){return g.name});
   return{label:'เพิ่มกลุ่มทักษะ',note:'เลือกชื่อกลุ่ม หรือตั้งเอง',items:SKG.filter(function(n){return have.indexOf(n)<0}).map(function(n){return{v:n,label:n}}).concat([{v:'__new',label:'ตั้งชื่อเอง…'}]),value:null,onPick:function(v){var G=D.profile.skillSets=D.profile.skillSets||[];G.push({id:nid('g'),name:v==='__new'?'':v,items:[]});persist();render();var gi=G.length-1,f=document.querySelector(v==='__new'?'[data-k="profile.skillSets.'+gi+'.name"]':'[data-chips="profile.skillSets.'+gi+'.items"] input');f&&f.focus();say('เพิ่มกลุ่ม'+(v==='__new'?'ใหม่':' '+v)+'แล้ว')},back:'[data-menu="skgrp"]'}}
  if(key.indexOf('dsel:')===0){var p=key.slice(5),r=DS[p];
   return{label:'ตัวเลือก',search:r.o.search,ph:'ค้นหา',items:r.opts.map(function(x){return{v:String(x[0]),label:x[1],icon:x[2]}}),value:String(p==='featuredCase'?(D.featuredCase||''):(get(D,p)==null?'':get(D,p))),
    onPick:function(v){if(p==='featuredCase'){D.featuredCase=v||null;S.featuredCase=D.featuredCase;persistS()}else set(D,p,v===''?null:v);persist();render()},back:'[data-menu="'+key+'"]'}}
  if(key==='link'){var w=D.works[idx(D.works,view.sub.id)],mine=w.caseIds||[],groups=[];
   D.works.forEach(function(x){if(x===w)return;var it=(x.caseIds||[]).filter(function(k){return D.cases[k]&&mine.indexOf(k)<0}).map(function(k,n){return{v:k,label:D.cases[k].title||(n?'Case study ใหม่':'Case study หลัก'),sub:x.title||'(ยังไม่มีชื่อ)'}});if(it.length)groups.push({id:x.id,label:x.title||'(ยังไม่มีชื่อ)',items:it})});
   return{label:'เลือก Case study จากผลงานอื่น',search:true,ph:'ค้นหาผลงาน หรือ Case study',groups:groups,onPick:function(v){mc(w);w.caseIds=w.caseIds.concat(v);persist();render();say('เพิ่ม Case study แล้ว อย่าลืมกดบันทึก')},back:'[data-menu="link"]'}}
}
function closeMenu(focusBack){if(!MN)return;var m=MN;MN=null;m.el.remove();if(m.cfg.onClose)m.cfg.onClose();var pv=$('mnPv');pv&&pv.remove();if(document.body.contains(m.trig)){m.trig.setAttribute('aria-expanded','false');if(focusBack)m.trig.focus()}}
function openMenu(trig,cfg){closeMenu();trig.setAttribute('aria-expanded','true');var el=document.createElement('div');el.className='ed-mn';el.setAttribute('role','dialog');el.setAttribute('aria-label',cfg.label);
  el.innerHTML=(cfg.search?'<div class="mn-s"><span class="ms" aria-hidden="true">search</span><input type="text" placeholder="'+esc(cfg.ph||'ค้นหา')+'" aria-label="'+esc(cfg.ph||'ค้นหา')+'" autocomplete="off"></div>':'')+'<div class="mn-l" role="listbox" aria-label="'+esc(cfg.label)+'"></div>';
  document.body.appendChild(el);MN={el:el,trig:trig,cfg:cfg,q:'',lvl:null};drawMenu();placeMenu();
  var s=el.querySelector('.mn-s input');if(s){s.focus();s.oninput=function(){MN.q=s.value.trim();MN.lvl=null;drawMenu();placeMenu()}}else{(el.querySelector('.mi[aria-selected=true]')||el.querySelector('.mi')).focus()}}
function drawMenu(){var c=MN.cfg,q=MN.q.toLowerCase(),L=MN.el.querySelector('.mn-l'),h='',VAL=c.multi?c.value():null,mk=function(it){var on=c.multi?VAL.indexOf(it.v)>=0:String(it.v)===String(c.value),dis=c.multi&&!on&&VAL.length>=(c.max||99);if(c.multi)it.icon=on?'check_box':'check_box_outline_blank';return '<button type="button" class="mi'+(c.multi?' mi-multi':'')+'" role="option" aria-selected="'+on+'"'+(dis?' aria-disabled="true"':'')+' data-v="'+esc(it.v)+'">'+(it.icon?'<span class="ms" aria-hidden="true">'+it.icon+'</span>':'')+'<span class="mi-t"><span>'+hiQ(it.label,q)+'</span>'+(it.sub?'<small>'+hiQ(it.sub,q)+'</small>':'')+'</span>'+(on&&!c.multi?'<span class="ms mi-ck" aria-hidden="true">check</span>':'')+'</button>'};
  if(c.groups){if(q){var flat=[];c.groups.forEach(function(g){g.items.forEach(function(it){if((it.label+' '+g.label).toLowerCase().indexOf(q)>=0)flat.push(it)})});h=flat.map(mk).join('')}
   else if(MN.lvl!=null){var g=c.groups[MN.lvl];h='<button type="button" class="mi mi-back" data-back-g><span class="ms" aria-hidden="true">arrow_back</span>ผลงานทั้งหมด</button><p class="mn-gl">'+esc(g.label)+'</p>'+g.items.map(function(it){return mk({v:it.v,label:it.label})}).join('')}
   else h='<p class="mn-gl">เลือกผลงานก่อน</p>'+c.groups.map(function(g,i){return '<button type="button" class="mi" data-g="'+i+'"><span class="mi-t"><span>'+esc(g.label)+'</span><small>'+g.items.length+' Case study</small></span><span class="ms" aria-hidden="true">chevron_right</span></button>'}).join('')}
  else{var fl=c.items.filter(function(it){return it.head?!q:(!q||(it.label+' '+(it.grp||'')).toLowerCase().indexOf(q)>=0)});h=fl.map(function(it){return it.head?'<p class="mn-gl">'+esc(it.head)+'</p>':mk(it)}).join('');
   if(c.addNew&&q&&!c.items.some(function(it){return !it.head&&it.label.toLowerCase()===q}))h=mk({v:'__add:'+MN.q,label:'เพิ่มหมวด “'+MN.q+'”',icon:'add'})+h}
  if(c.note&&h)h='<p class="mn-note"><span class="ms" aria-hidden="true">info</span>'+esc(c.note)+'</p>'+h;
  L.innerHTML=h||'<p class="mn-e">ไม่พบ “'+esc(MN.q)+'” ลองคำอื่นดูนะ</p>'}
function placeMenu(){if(!MN)return;var r=MN.trig.getBoundingClientRect(),el=MN.el,w=Math.min(Math.max(r.width,MN.cfg.w||260),innerWidth-16),below=innerHeight-r.bottom-12,above=r.top-12;el.style.width=w+'px';el.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+'px';var up=below<240&&above>below,max=Math.max(160,Math.min(360,up?above:below));el.style.maxHeight=max+'px';var hh=Math.min(el.scrollHeight,max);el.style.top=(up?r.top-hh-6:r.bottom+6)+'px'}
document.addEventListener('mousedown',function(e){if(MN&&!MN.el.contains(e.target)&&!MN.trig.contains(e.target))closeMenu(false)});
/* เมนูที่มีภาพตัวอย่าง: ชี้หรือเลื่อนโฟกัสไปที่ตัวเลือก = โชว์หน้าตาคร่าวๆ ข้างเมนู (จอกว้างเท่านั้น) */
function mnPreview(v){if(!MN||!MN.cfg.preview||innerWidth<900)return;var pv=$('mnPv');if(!pv){pv=document.createElement('div');pv.id='mnPv';pv.className='mn-pv';pv.setAttribute('aria-hidden','true');document.body.appendChild(pv)}var h=v==null?'':MN.cfg.preview(v);if(!h){pv.hidden=true;return}pv.hidden=false;pv.innerHTML=h;
  var r=MN.el.getBoundingClientRect(),w=pv.offsetWidth,l=r.right+8;if(l+w>innerWidth-8)l=r.left-w-8;pv.style.left=Math.max(8,l)+'px';pv.style.top=Math.max(8,Math.min(r.top,innerHeight-pv.offsetHeight-8))+'px'}
document.addEventListener('mouseover',function(e){if(!MN||!MN.el.contains(e.target))return;var b=e.target.closest('.mi[data-v]');if(b)mnPreview(b.dataset.v)});
document.addEventListener('focusin',function(e){if(!MN||!MN.el.contains(e.target))return;var b=e.target.closest('.mi[data-v]');if(b)mnPreview(b.dataset.v)});
addEventListener('resize',function(){placeMenu()});document.addEventListener('scroll',function(e){if(MN&&!MN.el.contains(e.target))placeMenu()},true);
document.addEventListener('click',function(e){if(!MN||!MN.el.contains(e.target))return;var b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-g')){MN.lvl=+b.dataset.g;drawMenu();placeMenu();var f=MN.el.querySelector('.mn-l .mi:not(.mi-back)');f&&f.focus();return}
  if(b.hasAttribute('data-back-g')){var lv=MN.lvl;MN.lvl=null;drawMenu();placeMenu();var g=MN.el.querySelector('[data-g="'+lv+'"]');g&&g.focus();return}
  if(b.dataset.v!=null&&MN.cfg.multi){if(b.getAttribute('aria-disabled')==='true'){toast('เลือกได้ 3 อัน เอาอันเดิมออกก่อนนะ');return}var v2=b.dataset.v;MN.cfg.onToggle(v2);drawMenu();var nb=MN.el.querySelector('.mi[data-v="'+v2+'"]');nb&&nb.focus();say(MN.cfg.value().indexOf(v2)>=0?'เลือกแล้ว':'เอาออกแล้ว');return}
  if(b.dataset.v!=null){var c=MN.cfg,v=b.dataset.v;closeMenu(false);c.onPick(v);var t=document.querySelector(c.back);t&&t.focus()}});
document.addEventListener('keydown',function(e){if(!MN)return;var inM=MN.el.contains(e.target);
  if(!inM&&e.target!==MN.trig)return;var items=[].slice.call(MN.el.querySelectorAll('.mi')),i=items.indexOf(document.activeElement);
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(MN.lvl!=null&&!MN.q){var lv=MN.lvl;MN.lvl=null;drawMenu();var g=MN.el.querySelector('[data-g="'+lv+'"]');g&&g.focus();return}closeMenu(true);return}
  if(e.key==='Tab'){closeMenu(false);return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!items.length)return;var n=e.key==='ArrowDown'?(i<0?0:Math.min(items.length-1,i+1)):(i<=0?(MN.el.querySelector('.mn-s input')?-1:0):i-1);if(n<0)MN.el.querySelector('.mn-s input').focus();else items[n].focus();return}
  if(e.key==='ArrowRight'&&document.activeElement.hasAttribute('data-g')){e.preventDefault();document.activeElement.click();return}
  if(e.key==='ArrowLeft'&&MN.lvl!=null&&!MN.q&&inM&&e.target.tagName!=='INPUT'){e.preventDefault();MN.el.querySelector('[data-back-g]').click();return}
  if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();items[0]&&items[0].click()}});
document.addEventListener('keydown',function(e){var t=e.target;if(t.dataset&&t.dataset.menu&&(e.key==='ArrowDown'||e.key==='ArrowUp')&&!MN){e.preventDefault();t.click()}});

var docMode='profile',ALL=0,attachTo=null,galTo=null,vidTo=null;
/* เพดานเนื้อหา: 1 บทไม่เกิน 10 บล็อก (ยาวกว่านี้ควรแบ่งบท คนอ่านไล่ตามง่ายกว่า) · 1 กริดภาพไม่เกิน 8 ภาพ */
var MAXBLK=Infinity,MAXGAL=8;
$('edGal').onchange=function(){var fs=[].slice.call(this.files),p=galTo;this.value='';if(!p)return;var bad=fs.filter(function(f){return !/^image\//.test(f.type)});if(bad.length)toast(bad.length+' ไฟล์ไม่ใช่ภาพ เลยข้ามไป (ใช้ได้ JPG, PNG, WebP)');fs=fs.filter(function(f){return /^image\//.test(f.type)});if(!fs.length)return;var room=MAXGAL-(get(D,p)||[]).length;if(fs.length>room){toast(room>0?'กริดนี้ใส่ได้ '+MAXGAL+' ภาพ เพิ่มให้ '+room+' ภาพแรก':'กริดนี้ครบ '+MAXGAL+' ภาพแล้ว');fs=fs.slice(0,Math.max(0,room));if(!fs.length)return}var gb=document.querySelector('[data-galadd="'+p+'"]');if(gb){gb.disabled=true;gb.innerHTML='<span class="spin" aria-hidden="true"></span>กำลังเพิ่ม '+fs.length+' ภาพ…'}say('กำลังเพิ่ม '+fs.length+' ภาพ');var n=0;fs.forEach(function(f){var fn=function(u){var a=get(D,p)||[];a.push({src:u});set(D,p,a);if(++n===fs.length){persist();render();say('เพิ่ม '+n+' ภาพแล้ว')}};fn.max=2400;readImg(f,fn)})};
$('edVid').onchange=function(){var f=this.files[0],p=vidTo;this.value='';if(!f||!p)return;if(f.size>3*1024*1024){toast('ไฟล์ใหญ่เกิน 3 MB ลองอัปขึ้น YouTube หรือ Google Drive แล้ววางลิงก์แทน');return}upTo(f,f.name,function(src){set(D,p,src);persist();render();say('อัปโหลดวิดีโอแล้ว')})};
$('edAtt').onchange=function(){var fs=[].slice.call(this.files),p=attachTo;this.value='';if(!p)return;fs.forEach(function(f){var add=function(src){var a=get(D,p)||[];a.push({name:f.name,src:src});set(D,p,a);persist();render();say('แนบ '+f.name+' แล้ว')};
  if(/^image\//.test(f.type)&&f.type!=='image/svg+xml'){var fn=function(u){add(u)};fn.max=2400;readImg(f,fn);return}
  if(f.size>2*1024*1024){toast(f.name+' ใหญ่เกิน 2 MB ลองย่อไฟล์ก่อน');return}if(!/pdf$/i.test(f.type)&&!/\.pdf$/i.test(f.name)&&!/^image\//.test(f.type)){toast('ใช้ไฟล์ PDF หรือภาพเท่านั้น');return}
  upTo(f,f.name,add)})};
$('edDoc').onchange=function(){var fs=[].slice.call(this.files),f=fs[0];this.value='';if(!f)return;
  if(docMode==='works'||docMode==='work'){
    var bad=fs.filter(function(x){return !/\.(pdf|jpe?g|png|webp)$/i.test(x.name)&&!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(x.type)});
    if(bad.length){toast('ใช้ไฟล์ PDF หรือภาพ (JPG, PNG, WebP) เท่านั้น');return}
    worksConfirmDlg(docMode,fs);
    return;
  }
  if(docMode==='all'&&!/\.pdf$/i.test(f.name)&&f.type!=='application/pdf'){toast('ใช้ไฟล์ PDF เท่านั้น');return}
  if(docMode==='profile'&&!/\.pdf$/i.test(f.name)&&f.type!=='application/pdf'){toast('ใช้ไฟล์ PDF เท่านั้น');return}
  runGen(docMode,{file:f.name,blob:f})};

/* ---------- การกระทำ ---------- */
function bothArr(p,fn){[D,S].forEach(function(o){var a=get(o,p);if(a)fn(a,o)})}
document.addEventListener('change',function(e){var t=e.target;if(t.closest('.dlg'))return;
  if(t.dataset.sec){var k=t.dataset.sec;D.sections[k]=t.checked;S.sections[k]=t.checked;persistS();persist();render();return}
  if(t.dataset.realsw){D.cases[t.dataset.realsw].real=!t.checked;persist();render();return}
  if(t.hasAttribute('data-yrintern')){var Y3=D.profile.years;Y3.types=t.checked?YTYPES.slice():YTYPES.filter(function(x){return x!=='ฝึกงาน'});persist();render();var yi=document.querySelector('[data-yrintern]');yi&&yi.focus();return}
  if(t.dataset.yrtype){var Y2=D.profile.years,ty=Y2.types=(Y2.types||YTYPES.slice()).filter(function(x){return x!==t.dataset.yrtype});if(t.checked)ty.push(t.dataset.yrtype);Y2.types=YTYPES.filter(function(x){return ty.indexOf(x)>=0});persist();render();var yc=document.querySelector('[data-yrtype="'+t.dataset.yrtype+'"]');yc&&yc.focus();return}
  if(t.hasAttribute('data-logosw')){D.site.logoOff=!t.checked;persist();render();return}
  if(t.dataset.pinsw){var id=t.dataset.pinsw;if(t.checked&&pinFull(id)){t.checked=false;say(PIN_MSG);return}bothArr('works',function(a){var i=idx(a,id);if(i>=0)a[i].pinned=t.checked});persistS();persist();render();return}
});
function delItem(p,id){var a=get(D,p),x=a[idx(a,id)],t=(x.title||x.degree||x.label||'')||'(ยังไม่มีชื่อ)',body={works:'การ์ดและหน้ารายละเอียดของผลงานนี้จะหายจากเว็บ',process:'ขั้นนี้จะหายจากส่วนวิธีทำงาน',experience:'งานนี้จะหายจากประวัติ',education:'รายการนี้จะหายจากประวัติ','contact.links':'ช่องทางนี้จะหายจากส่วนติดต่อ'}[p];
  var run=function(){snap('ลบ'+NOUN[p]);var snap0=[clone(D),clone(S)];bothArr(p,function(arr){var k=idx(arr,id);if(k>=0)arr.splice(k,1)});
   if(p==='works'){[D,S].forEach(function(o){var L=linked(o);(x.caseIds||[]).forEach(function(k){if(!L[k]){delete o.cases[k];if(o.featuredCase===k)o.featuredCase=null}})})}
   if(side&&!D.cases[side.k])side=null;
   persistS();persist();go(view.tab,view.sub&&view.sub.id===id?null:view.sub);toast('ลบ'+NOUN[p]+'แล้ว กด ⌘Z เพื่อเอาคืน',{label:'เลิกทำ',fn:undo})};
  /* ผลงานลบหน้ารายละเอียดไปด้วย = ถามก่อน · รายการเล็กลบทันทีแล้วเลิกทำได้ */
  if(p==='works')confirmDlg({title:'ลบผลงาน “'+t+'”?',body:body+' ลบแล้วเอาคืนได้ภายใน 6 วินาที'},run);else run()}
document.addEventListener('click',function(e){var b=e.target.closest('button');if(!b||b.closest('.dlg,.aipop,.ed-mn'))return;var d=b.dataset;
  if(d.tab){go(d.tab,null);return}
  if(b.hasAttribute('data-back')){go(view.tab,null);return}
  if(d.open){go(view.tab,{kind:d.open,id:d.id});return}
  if(d.side){if(side&&side.k===d.side)closeSide();else openSide(d.side);return}
  if(d.menu){if(MN&&MN.trig===b){closeMenu(false);return}openMenu(b,menuCfg(d.menu,b));return}
  if(d.tpl&&0){var ck=d.k2,cc=D.cases[ck],tid=d.tpl,apply=function(){cc.chapters=tplChapters(tid);persist();render();say('ใช้โครง '+TPL.filter(function(x){return x[0]===tid})[0][1]+' แล้ว')};if(isPristine(cc))apply();else confirmDlg({title:'ใช้โครงนี้แทนบทเดิม?',body:'บทและเนื้อหาในหน้านี้จะถูกแทนที่ ถ้าเปลี่ยนใจกดยกเลิกในแผงนี้ได้',ok:'ใช้โครงนี้'},apply);return}
  if(b.hasAttribute('data-clr')){var inp=b.parentNode.querySelector('input,textarea');inp.value='';inp.dispatchEvent(new Event('input',{bubbles:true}));inp.focus();return}
  if(b.classList.contains('info')){if($('tip')&&Date.now()-tipAt>400)hideTip();else if(!$('tip'))showTip(b);return}
  if(d.aip){if(AIP&&AIP.path===d.aip)closeAip(true);else openAip(b);return}
  if(d.lkdel!=null){snap('ลบช่องทาง');var LK=D.contact.links,lx=LK.splice(+d.lkdel,1)[0];persist();render();toast('ลบช่องทาง '+(lx.label||'')+' แล้ว',{label:'เลิกทำ',fn:undo});var nb=document.querySelector('[data-menu="lkch:new"]');nb&&nb.focus();return}
  if(d.skgdel!=null){snap('ลบกลุ่มทักษะ');var G=D.profile.skillSets,gi=+d.skgdel,gx=G.splice(gi,1)[0];persist();render();toast('ลบกลุ่ม '+(gx.name||'')+' แล้ว',{label:'เลิกทำ',fn:function(){D.profile.skillSets.splice(gi,0,gx);persist();render()}});return}
  if(d.doc){docMode=d.doc;openDoc();return}
  if(b.hasAttribute('data-hub')){hub();return}
  if(b.hasAttribute('data-later')){laterNow=true;LS.set('pf-imp-later','1');render();say('ซ่อนแล้ว เรียกใช้อีกได้จากปุ่ม ให้ AI ช่วยกรอก');(innerWidth<720?$('edAI'):$('edNavAI')).focus();return}
  if(d.tell){tellDlg(d.tell);return}
  if(d.gen){runGen(d.gen,{});return}
  if(d.quick){addChip(d.quick,d.v);return}
  if(d.pin){var fm2=flipRec(),on=b.getAttribute('aria-pressed')!=='true',pid=d.pin;if(on&&pinFull(pid)){say(PIN_MSG);return}bothArr('works',function(a){var i=idx(a,pid);if(i>=0)a[i].pinned=on});persistS();persist();render();flipPlay(fm2);var pb=document.querySelector('[data-pin="'+pid+'"]');pb&&pb.focus();say(on?'ปักหมุดแล้ว':'เลิกปักหมุดแล้ว');return}
  if(d.add){var a=get(D,d.add)||[],it=NEW[d.add]();a.push(it);set(D,d.add,a);persist();go(view.tab,{kind:d.add,id:it.id});return}
  if(d.del){delItem(d.del,d.id);return}
  if(d.delin){snap(/chapters$/.test(d.delin)?'ลบบท':'ลบบล็อก');var a3=get(D,d.delin),k3=+d.i,x3=a3.splice(k3,1)[0],p3=d.delin;persist();render();toast((/chapters$/.test(p3)?'ลบบทแล้ว':'ลบบล็อกแล้ว')+' กด ⌘Z เพื่อเอาคืน',{label:'เลิกทำ',fn:undo});return}
  if(d.chipdel!=null){snap('ลบชิป');var pp=d.p,a4=get(D,pp),rm=a4.splice(+d.chipdel,1)[0],ee4=enArr(pp);ee4&&ee4.splice(+d.chipdel,1);persist();render();var ci=document.querySelector('[data-chips="'+pp+'"] input');ci&&ci.focus();say('เอา '+rm+' ออกแล้ว');return}
  if(d.up){var pu=d.up;pick(+d.max,b.hasAttribute('data-png'),function(u){set(D,pu,u);persist();render();var z=document.querySelector('[data-zoom="'+pu+'"]');z&&z.focus()},d.crop);return}
  if(d.recrop){var pr=d.recrop,cbk=function(u){set(D,pr,u);persist();render();var z=document.querySelector('[data-recrop="'+pr+'"]');z&&z.focus()};cbk.crop=d.crop;cropSrc(get(D,pr),cbk);return}
  if(d.zoom){lightbox(get(D,d.zoom),'ภาพขนาดใหญ่');return}
  if(d.skv){D.profile.skillsView=d.skv==='auto'?'':d.skv;persist();render();var sv=document.querySelector('[data-skv="'+d.skv+'"]');sv&&sv.focus();return}
  if(d.yrs){var Y=D.profile.years=D.profile.years||{};Y.mode=d.yrs;persist();render();var yb=document.querySelector('[data-yrs="'+d.yrs+'"]');yb&&yb.focus();return}
  if(b.hasAttribute('data-goyrs')){go('profile',null);var ys=document.querySelector('[data-yrs][aria-checked="true"]');if(ys){ys.scrollIntoView({block:'center'});ys.focus()}return}
  if(d.wcatdel!=null){var wc=d.wcatdel,used=(D.works||[]).filter(function(w){return w.cat===wc}).length;if(used){toast('มี '+used+' งานอยู่ในหมวด “'+wc+'” ย้ายงานพวกนั้นไปหมวดอื่นก่อนนะ');return}snap('ลบหมวด');[D,S].forEach(function(o){o.workCats=(o.workCats||[]).filter(function(x){return x!==wc})});persistS();persist();render();var wi=document.querySelector('[data-wcatadd]');wi&&wi.focus();say('ลบหมวด '+wc+' แล้ว');return}
  if(d.wcatset){d.wcatset.split('|').forEach(addCat);persist();render();var wq=document.querySelector('[data-wcatadd]');wq&&wq.focus();say('เพิ่มหมวด '+d.wcatset+' แล้ว');return}
  if(d.wmode){var nm0=d.wmode;if(nm0===wcMode())return;snap('เปลี่ยนแบบหมวด');var keep=nm0==='custom'?(D.workCats||[]).slice():WCSET[nm0].slice(),lost=0;
   [D,S].forEach(function(o){o.workCatMode=nm0;o.workCats=keep.slice();(o.works||[]).forEach(function(w){if(w.cat&&keep.indexOf(w.cat)<0){w.cat='';if(o===D)lost++}})});persistS();persist();render();var wm=document.querySelector('[data-wmode="'+nm0+'"]');wm&&wm.focus();
   toast(lost?'เปลี่ยนแบบหมวดแล้ว '+lost+' งานยังไม่มีหมวด เลือกใหม่ในแต่ละงาน':'เปลี่ยนแบบหมวดแล้ว',{label:'เลิกทำ',fn:undo});return}
  if(d.wcatpre){snap('เปลี่ยนชุดหมวด');var used={};(D.works||[]).forEach(function(w){if(w.cat)used[w.cat]=1});[D,S].forEach(function(o){o.workCats=(o.workCats||[]).filter(function(x){return used[x]})});d.wcatpre.split('|').forEach(addCat);persist();render();toast('ใช้ชุดหมวดใหม่แล้ว หมวดที่มีงานอยู่ยังเก็บไว้ให้',{label:'เลิกทำ',fn:undo});return}
  if(d.prsadd){var pa=get(D,d.prsadd)||[];pa.push(JSON.parse(d.row));set(D,d.prsadd,pa);tblCols(d.prsadd,'add');persist();render();var nr=document.querySelector('[data-list="'+d.prsadd+'"]');nr=nr&&nr.lastElementChild&&nr.lastElementChild.querySelector('input');nr&&nr.focus();return}
  if(d.galadd){galTo=d.galadd;$('edGal').click();return}
  if(d.vidup){vidTo=d.vidup;$('edVid').click();return}
  if(d.lndel){snap('ลบรายการ');var la4=get(D,d.lndel),k5=+d.i,x5=la4.splice(k5,1)[0],p5=d.lndel;tblCols(p5,'del',k5);persist();render();var nf=document.querySelector('[data-lnadd="'+p5+'"]');nf&&nf.focus();toast('ลบแล้ว กด ⌘Z เพื่อเอาคืน',{label:'เลิกทำ',fn:undo});return}
  if(d.attadd){attachTo=d.attadd;var af=$('edAtt');af.click();return}
  if(d.attdel){snap('ลบไฟล์แนบ');var aa=get(D,d.attdel),x6=aa.splice(+d.i,1)[0];persist();render();say('ลบ '+x6.name+' แล้ว');return}
  if(d.imgdel){snap('ลบภาพ');var pd=d.imgdel;set(D,pd,null);persist();render();var u2=document.querySelector('[data-up="'+pd+'"]');u2&&u2.focus();return}
  if(d.addblk&&0){var a5=get(D,d.addblk)||[],t=d.t,nb2={type:t};if(t==='p'||t==='tbd')nb2.text='';if(t==='quote'){nb2.text='';nb2.by=''}if(t==='callout'||t==='prompt'){nb2.title='';nb2.text=''}if(t==='image'||t==='video'){nb2.src='';nb2.cap=''}if(t==='out'||t==='steps'||t==='stats'||t==='links')nb2.items=[];if(t==='ai')nb2.rows=[];a5.push(nb2);set(D,d.addblk,a5);persist();render();return}
  if(d.addchap){var a6=get(D,d.addchap)||[];a6.push({t:'บทใหม่',b:[{type:'p',text:''}]});set(D,d.addchap,a6);persist();render();var ins=document.querySelector('[data-k="'+d.addchap+'.'+(a6.length-1)+'.t"]');ins&&ins.select();return}
  if(b.hasAttribute('data-newcase')){mc(D.works[idx(D.works,view.sub.id)]);persist();render();return}
  if(b.hasAttribute('data-newextra')){var w2=D.works[idx(D.works,view.sub.id)],cid=nid('c');mc(w2);D.cases[cid]=newCase('');w2.caseIds=w2.caseIds.concat(cid);persist();openSide(cid);var tf=document.querySelector('[data-k="cases.'+cid+'.title"]');tf&&tf.focus();return}
  if(d.featdel){snap('เอาออกจากหน้าแรก');var fk=d.featdel;[D,S].forEach(function(o){o.featuredCases=(o.featuredCases||[]).filter(function(x){return x!==fk});o.featuredCase=o.featuredCases[0]||null});persistS();persist();render();return}
  if(d.mkmain){var w5=D.works[idx(D.works,view.sub.id)],k6=d.mkmain,old=w5.caseIds.slice(),om=D.cases[old[0]];if(om&&!om.title)om.title=w5.title||'';w5.caseIds=[k6].concat(old.filter(function(x){return x!==k6}));persist();render();toast('ตั้งเป็นตอนแรกแล้ว คนกดการ์ดจะเจออันนี้ก่อน',{label:'เลิกทำ',fn:function(){w5.caseIds=old;persist();render()}});return}
  if(d.unlink){var w3=D.works[idx(D.works,view.sub.id)],k4=d.unlink,c4=D.cases[k4],nm4=(c4&&c4.title)||('ตอนที่ '+(w3.caseIds.indexOf(k4)+1)),sh=(linked(D)[k4]||0)>1,full=c4&&!isPristine(c4);
   var go4=function(){snap('เอา Case study ออก');var oldIds=w3.caseIds.slice();w3.caseIds=w3.caseIds.filter(function(x){return x!==k4});if(side&&side.k===k4)side=null;persist();render();toast((sh?'เอา “'+nm4+'” ออกจากงานแล้ว':'ลบ “'+nm4+'” แล้ว')+' อย่าลืมกดบันทึก',{label:'เลิกทำ',fn:function(){w3.caseIds=oldIds;persist();render()}})};
   confirmDlg({title:sh?'เอา “'+nm4+'” ออกจากงานนี้?':'ลบ “'+nm4+'”?',body:sh?'ตอนนี้ยังใช้อยู่ในผลงานอื่น เนื้อหาไม่หาย แค่ไม่ขึ้นในงานนี้':full?'ตอนนี้ไม่ได้อยู่ในผลงานอื่น ถ้าลบ เนื้อหาที่เขียนไว้จะหายไปด้วย เปลี่ยนใจได้ภายใน 6 วินาที':'ตอนนี้ยังว่างอยู่ ลบได้เลย',ok:sh?'เอาออก':'ลบตอนนี้'},go4);return}
  if(d.act==='mine'||d.act==='onb'){onboard();return}
  if(d.act==='blank'){confirmDlg({title:'เริ่มจากหน้าว่าง?',body:'ทุกช่องจะว่าง (สีแบรนด์ยังอยู่) เปลี่ยนใจได้ภายใน 6 วินาที',ok:'ล้างทั้งหมด'},function(){var old=[clone(D),clone(S)];D=N({version:1,sample:false,site:{name:'',logo:null,year:YEAR},theme:{brand:D.theme.brand},profile:{name:'',fullName:'',role:'',avatar:null,headline:['',''],lede:'',ledeDraft:false,skills:[],skillSets:[],location:'',status:'open',resume:''},works:[],process:[],featuredCase:null,experience:[],education:[],contact:{heading:'ติดต่อ',email:'',links:[]},cases:{}});S=clone(D);side=null;persistS();persist();go('profile',null);toast('ล้างเป็นหน้าว่างแล้ว',{label:'เลิกทำ',fn:function(){D=old[0];S=old[1];persistS();persist();render()}})});return}
  if(d.brand){setBrand(d.brand);return}
  if(d.hsize){var hz=d.hsize.split(':');D.profile.headlineSizes[+hz[0]]=hz[1];persist();render();var hb=document.querySelector('[data-hsize="'+d.hsize+'"]');hb&&hb.focus();say('บรรทัดที่ '+(+hz[0]+1)+' ขนาด '+hz[1].toUpperCase());return}
  if(b.hasAttribute('data-hadd')){var H=D.profile.headline=D.profile.headline||[''];if(H.length>=3)return;H.push('');D.profile.headlineSizes.push(D.profile.headlineSizes[H.length-2]||'h1');persist();render();var nh=document.querySelector('[data-k="profile.headline.'+(H.length-1)+'"]');nh&&nh.focus();say('เพิ่มบรรทัดที่ '+H.length+' แล้ว');return}
  if(d.hdel!=null){snap('ลบบรรทัด');var H2=D.profile.headline,hi=+d.hdel;H2.splice(hi,1);(D.profile.headlineSizes||[]).splice(hi,1);if(!H2.length)H2.push('');persist();render();var ph2=document.querySelector('[data-k="profile.headline.'+Math.max(0,hi-1)+'"]');ph2&&ph2.focus();toast('ลบบรรทัดแล้ว กด ⌘Z เพื่อเอาคืน',{label:'เลิกทำ',fn:undo});return}
});

/* ---------- สีแบรนด์ ---------- */
/* อ่านสีจริงจาก token ของธีม (ไม่ hard-code) · โหมดมืดลิงก์ = แบรนด์ผสมขาว 52% เหมือน template.js */
function toHex(v){v=String(v||'').trim();var m;if(/^#[0-9a-f]{6}$/i.test(v))return v;if((m=v.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i)))return '#'+m[1]+m[1]+m[2]+m[2]+m[3]+m[3];if((m=v.match(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/)))return '#'+[m[1],m[2],m[3]].map(function(x){return ('0'+(+x).toString(16)).slice(-2)}).join('');return '#ffffff'}
function themeHex(name,theme){var r=document.documentElement,old=r.getAttribute('data-theme');r.setAttribute('data-theme',theme);var p=document.createElement('i');p.style.color='var('+name+')';p.style.display='none';document.body.appendChild(p);var v=getComputedStyle(p).color;p.remove();r.setAttribute('data-theme',old);return toHex(v)}
function mixHex(a,b,t){var A=parseInt(a.slice(1),16),B=parseInt(b.slice(1),16),c=[16,8,0].map(function(sh){return Math.round(((A>>sh)&255)*t+((B>>sh)&255)*(1-t))});return '#'+c.map(function(x){return ('0'+x.toString(16)).slice(-2)}).join('')}
function lum(h){var c=h.replace('#','');var v=[0,2,4].map(function(i){var n=parseInt(c.substr(i,2),16)/255;return n<=.03928?n/12.92:Math.pow((n+.055)/1.055,2.4)});return .2126*v[0]+.7152*v[1]+.0722*v[2]}
function ratio(a,b){var x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function brandUI(){var h=D.theme.brand,ck=$('edCk');if(!ck)return;if(!/^#[0-9a-f]{6}$/i.test(h)){ck.innerHTML='<li><span class="ms bad" aria-hidden="true">error</span>รหัสสีต้องเป็น # ตามด้วย 6 ตัว เช่น #4C45D2</li>';return}
  var bgL=themeHex('--background','light'),bgD=themeHex('--background','dark'),fg=themeHex('--primary-foreground','light'),dl=mixHex(h,'#ffffff',.52),r1=ratio(h,fg),r2=ratio(h,bgL),r3=ratio(dl,bgD),row=function(pass,txt,r){return '<li><span class="ms '+(pass?'ok':'bad')+'" aria-hidden="true">'+(pass?'check_circle':'warning')+'</span>'+txt+' <span class="ck-r">'+r.toFixed(1)+':1</span><span class="vh">'+(pass?' ผ่าน':' ไม่ผ่าน')+'</span></li>'};
  ck.innerHTML=row(r1>=4.5,'ตัวหนังสือขาวบนปุ่ม'+(r1>=4.5?'อ่านง่าย':'อ่านยาก ลองสีเข้มขึ้น'),r1)+row(r2>=4.5,'ลิงก์บนพื้นหน้าเว็บ'+(r2>=4.5?'อ่านง่าย':'อ่านยาก ลองสีเข้มขึ้น'),r2)+row(r3>=4.5,'ลิงก์ในโหมดมืด'+(r3>=4.5?'อ่านง่าย':'อ่านยาก ลองสีสว่างขึ้น'),r3);
  $('edDemo').style.background=h;document.querySelectorAll('.sw button').forEach(function(x){x.setAttribute('aria-pressed',x.dataset.brand.toUpperCase()===h.toUpperCase())})}
function setBrand(h,from){D.theme.brand=h.toUpperCase();if(from!=='hex'&&$('edHex'))$('edHex').value=D.theme.brand;if($('edClr'))$('edClr').style.background=h;if(from!=='pk')cpkSync();brandUI();if(/^#[0-9a-f]{6}$/i.test(h))msg({type:'pf:theme',brand:D.theme.brand});persist(true)}
/* ---------- ตัวเลือกสีของระบบ (แทน input type=color ของเบราว์เซอร์): popover + พื้นที่ความอิ่ม/ความสว่าง + แถบเฉดสี + รหัสสี + ดูดสี ---------- */
var CPK=null;
function hx2rgb(h){h=String(h||'').replace('#','');if(!/^[0-9a-f]{6}$/i.test(h))return null;return [0,2,4].map(function(i){return parseInt(h.substr(i,2),16)})}
function rgb2hx(c){return '#'+c.map(function(v){return ('0'+Math.round(Math.max(0,Math.min(255,v))).toString(16)).slice(-2)}).join('').toUpperCase()}
function rgb2hsv(c){var r=c[0]/255,g=c[1]/255,b=c[2]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn,h=0;if(d){h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360}return [h,mx?d/mx:0,mx]}
function hsv2rgb(h,s,v){var c=v*s,x=c*(1-Math.abs((h/60)%2-1)),m=v-c,p=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];return p.map(function(q){return (q+m)*255})}
function cpkSync(){if(!CPK)return;var c=hx2rgb(D.theme.brand);if(!c)return;var hv=rgb2hsv(c);if(hv[1]>0)CPK.h=hv[0];CPK.s=hv[1];CPK.v=hv[2];cpkPaint(true)}
function cpkPaint(noHex){var E=CPK.el,hx=rgb2hx(hsv2rgb(CPK.h,CPK.s,CPK.v));E.style.setProperty('--cpk-h',CPK.h);E.style.setProperty('--cpk-c',hx);var th=E.querySelector('.cpk-th');th.style.left=(CPK.s*100)+'%';th.style.top=((1-CPK.v)*100)+'%';th.setAttribute('aria-valuetext',hx+' ความอิ่มสี '+Math.round(CPK.s*100)+'% ความสว่าง '+Math.round(CPK.v*100)+'%');E.querySelector('.cpk-hue').value=Math.round(CPK.h);if(!noHex)E.querySelector('.cpk-hex').value=hx;else if(document.activeElement!==E.querySelector('.cpk-hex'))E.querySelector('.cpk-hex').value=D.theme.brand}
function cpkSet(){var hx=rgb2hx(hsv2rgb(CPK.h,CPK.s,CPK.v));setBrand(hx,'pk');cpkPaint()}
function cpkClose(back){if(!CPK)return;CPK.el.remove();document.removeEventListener('pointerdown',CPK.out,true);removeEventListener('blur',CPK.blur);$('edClr')&&$('edClr').setAttribute('aria-expanded','false');var b=$('edClr');CPK=null;if(back&&b)b.focus()}
function cpkOpen(){if(CPK){cpkClose(true);return}var btn=$('edClr'),el=document.createElement('div');el.className='cpk';el.setAttribute('role','dialog');el.setAttribute('aria-label','เลือกสีแบรนด์');
  el.innerHTML='<div class="cpk-sv"><span class="cpk-th" role="slider" tabindex="0" aria-label="ความอิ่มสีและความสว่าง (ลูกศรเพื่อปรับ)" aria-valuemin="0" aria-valuemax="100"></span></div>'+
   '<input type="range" class="cpk-hue" min="0" max="359" step="1" aria-label="เฉดสี">'+
   '<div class="cpk-row">'+('EyeDropper' in window?'<button type="button" class="btn ghost icon sm cpk-eye" aria-label="ดูดสีจากหน้าจอ" title="ดูดสีจากหน้าจอ"><span class="ms" aria-hidden="true">colorize</span></button>':'')+'<span class="cpk-now" aria-hidden="true"></span><input class="in sm cpk-hex" maxlength="7" aria-label="รหัสสี" autocomplete="off" spellcheck="false"></div>';
  document.body.appendChild(el);var rc=btn.getBoundingClientRect(),w=el.offsetWidth,hh=el.offsetHeight,top=rc.bottom+8;if(top+hh>innerHeight-8)top=Math.max(8,rc.top-hh-8);el.style.left=Math.max(8,Math.min(innerWidth-w-8,rc.left))+'px';el.style.top=top+'px';
  CPK={el:el,h:0,s:0,v:0};cpkSync();btn.setAttribute('aria-expanded','true');
  var sv=el.querySelector('.cpk-sv'),th=el.querySelector('.cpk-th'),drag=false,at=function(e){var b=sv.getBoundingClientRect();CPK.s=Math.max(0,Math.min(1,(e.clientX-b.left)/b.width));CPK.v=1-Math.max(0,Math.min(1,(e.clientY-b.top)/b.height));cpkSet()};
  sv.addEventListener('pointerdown',function(e){e.preventDefault();drag=true;try{sv.setPointerCapture(e.pointerId)}catch(x){}at(e);th.focus({preventScroll:true})});
  sv.addEventListener('pointermove',function(e){if(drag)at(e)});sv.addEventListener('pointerup',function(){drag=false});
  th.addEventListener('keydown',function(e){var st=e.shiftKey?.1:.01,k=e.key;if(k==='ArrowLeft')CPK.s-=st;else if(k==='ArrowRight')CPK.s+=st;else if(k==='ArrowUp')CPK.v+=st;else if(k==='ArrowDown')CPK.v-=st;else return;e.preventDefault();CPK.s=Math.max(0,Math.min(1,CPK.s));CPK.v=Math.max(0,Math.min(1,CPK.v));cpkSet()});
  el.querySelector('.cpk-hue').addEventListener('input',function(e){CPK.h=+e.target.value;cpkSet()});
  el.querySelector('.cpk-hex').addEventListener('input',function(e){var v=e.target.value.trim();if(v&&v[0]!=='#')v='#'+v;var c=hx2rgb(v);if(c){var hv=rgb2hsv(c);if(hv[1]>0)CPK.h=hv[0];CPK.s=hv[1];CPK.v=hv[2];setBrand(v,'pk');cpkPaint(true)}});
  var eye=el.querySelector('.cpk-eye');if(eye)eye.onclick=function(){if(window.EyeDropper){new window.EyeDropper().open().then(function(r){var c=hx2rgb(r.sRGBHex);if(!c)return;var hv=rgb2hsv(c);if(hv[1]>0)CPK.h=hv[0];CPK.s=hv[1];CPK.v=hv[2];cpkSet()}).catch(function(){})}};
  el.addEventListener('keydown',function(e){if(e.key==='Escape'){e.stopPropagation();cpkClose(true)}if(e.key==='Tab'){var f=[].slice.call(el.querySelectorAll('[tabindex="0"],input,button')),i=f.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus()}}});
  CPK.out=function(e){if(!el.contains(e.target)&&e.target!==btn&&!btn.contains(e.target))cpkClose(false)};document.addEventListener('pointerdown',CPK.out,true);
  CPK.blur=function(){setTimeout(function(){var a=document.activeElement;if(CPK&&a&&a.tagName==='IFRAME')cpkClose(false)},0)};addEventListener('blur',CPK.blur);
  th.focus({preventScroll:true})}
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('#edClr'))cpkOpen()});
document.addEventListener('input',function(e){if(e.target.id==='edHex'){var v=e.target.value.trim();if(v&&v[0]!=='#')v='#'+v;if(/^#[0-9a-f]{6}$/i.test(v))setBrand(v,'hex');else{D.theme.brand=v;brandUI();status()}}});

/* ---------- ลากปรับความกว้างแผงฟอร์ม (320–720 · จำไว้ · ดับเบิลคลิก = 400) ---------- */
/* แผงฟอร์มและแผง Case study ย่อได้ไม่ต่ำกว่าความกว้างเริ่มต้น (แคบกว่านี้ช่องกรอกเบียดกันจนอ่านยาก) · ขยายได้ถึง 720 */
var PW=400,SW=420,RS=$('edRs'),SR=$('sdRs');
function navW(){return innerWidth<720?0:$('edNav').offsetWidth}
function sideW(){return side&&innerWidth>=1280?+SR.getAttribute('aria-valuenow'):0}
function maxW(){return Math.max(PW,Math.min(720,innerWidth-navW()-sideW()-360))}
function setW(w,save){w=Math.round(Math.max(PW,Math.min(maxW(),w||PW)));$('ed').style.setProperty('--pw',w+'px');RS.setAttribute('aria-valuenow',w);RS.setAttribute('aria-valuemax',maxW());if(save)LS.set('pf-ed-w',String(w))}
var rsx=null;
RS.addEventListener('pointerdown',function(e){e.preventDefault();rsx={x:e.clientX,w:+RS.getAttribute('aria-valuenow')};RS.classList.add('on');document.body.classList.add('resizing');try{RS.setPointerCapture(e.pointerId)}catch(x){}});
RS.addEventListener('pointermove',function(e){if(rsx)setW(rsx.w+e.clientX-rsx.x)});
RS.addEventListener('pointerup',function(){if(!rsx)return;rsx=null;RS.classList.remove('on');document.body.classList.remove('resizing');setW(+RS.getAttribute('aria-valuenow'),true)});
RS.addEventListener('dblclick',function(){setW(PW,true)});
RS.addEventListener('keydown',function(e){var w=+RS.getAttribute('aria-valuenow'),s=e.shiftKey?64:16;if(e.key==='ArrowLeft'){e.preventDefault();setW(w-s,true)}if(e.key==='ArrowRight'){e.preventDefault();setW(w+s,true)}if(e.key==='Home'){e.preventDefault();setW(PW,true)}if(e.key==='End'){e.preventDefault();setW(maxW(),true)}});
/* แผง Case study ลากปรับกว้างได้เหมือนกัน (420–720 · จำไว้ · ดับเบิลคลิก = 420) */
function maxS(){return Math.max(SW,Math.min(720,innerWidth-navW()-(+RS.getAttribute('aria-valuenow'))-(innerWidth>=1280?360:0)))}
function setS(w,save){w=Math.round(Math.max(SW,Math.min(maxS(),w||SW)));$('ed').style.setProperty('--sw',w+'px');SR.setAttribute('aria-valuenow',w);SR.setAttribute('aria-valuemax',maxS());if(save)LS.set('pf-sd-w',String(w))}
var srx=null;
SR.addEventListener('pointerdown',function(e){e.preventDefault();srx={x:e.clientX,w:+SR.getAttribute('aria-valuenow')};SR.classList.add('on');document.body.classList.add('resizing');try{SR.setPointerCapture(e.pointerId)}catch(x){}});
SR.addEventListener('pointermove',function(e){if(srx)setS(srx.w+e.clientX-srx.x)});
SR.addEventListener('pointerup',function(){if(!srx)return;srx=null;SR.classList.remove('on');document.body.classList.remove('resizing');setS(+SR.getAttribute('aria-valuenow'),true)});
SR.addEventListener('dblclick',function(){setS(SW,true)});
SR.addEventListener('keydown',function(e){var w=+SR.getAttribute('aria-valuenow'),s=e.shiftKey?64:16;if(e.key==='ArrowLeft'){e.preventDefault();setS(w-s,true)}if(e.key==='ArrowRight'){e.preventDefault();setS(w+s,true)}if(e.key==='Home'){e.preventDefault();setS(SW,true)}if(e.key==='End'){e.preventDefault();setS(maxS(),true)}});
addEventListener('resize',function(){layoutNav();setW(+RS.getAttribute('aria-valuenow'));setS(+SR.getAttribute('aria-valuenow'))});
layoutNav();setW(+(LS.get('pf-ed-w')||PW));setS(+(LS.get('pf-sd-w')||SW));

addEventListener('beforeunload',function(e){if(allUnits().some(dirty)){e.preventDefault();e.returnValue=''}});
/* บอกครั้งแรกครั้งเดียว: ข้อความในตัวอย่างกดแก้ได้ตรงนั้นเลย (ข้อ 2) */
var ACQ=(location.search.match(/[?&]acct=([a-z]+)/)||[])[1];if(ACQ){try{history.replaceState(null,'',location.pathname)}catch(e){}}
setTimeout(function(){if(crGet()){if(ACQ)openAcct(ACQ);else{firstRun();setTimeout(function(){if(acctOn||GATE)return;var pf=$('edAcctIf');if(!pf)return;pf.addEventListener('load',function(){acctPre=!!pf.getAttribute('src')},{once:true});pf.src=ROUTES.account+'?embed=1&h=overview'},1500)}}else fetchMe().catch(function(){return null}).then(function(me){gate(!!me)})},400);
if(false)setTimeout(function(){if(document.querySelector('.dlg'))return;LS.set('pf-tip-inline','1');toast('แก้ได้สองทาง: พิมพ์ในฟอร์มด้านซ้าย หรือกดที่ข้อความในตัวอย่างแล้วพิมพ์ตรงนั้นเลย')},1800);
tabs();render();
try{if(sessionStorage.getItem('pf-ui-back')){sessionStorage.removeItem('pf-ui-back');setTimeout(function(){openAcct('settings')},700)}}catch(e){}
if(RESET)setTimeout(function(){toast('ล้างข้อมูลที่กรอกแล้ว เริ่มจากหน้าว่างได้เลย')},600);

}
