// The follow-up list spans floors and opens a specific place in the room round.
'use strict';
const run=require('./browser-probe.cjs');
function review(){
 const errors=[],check=(ok,label)=>{if(!ok)errors.push(label)};
 const place=n=>seats().find(o=>o.floor===n&&locationRoom(o)&&!isStand(o));
 const a=place(3),b=place(5),other=seats().find(o=>o!==a&&o!==b);
 const mark=(note,status='issue')=>({date:surveyToday(),by:'QA',note,status});
 a.profile.survey=mark('Проверить розетку');
 b.profile.survey=mark('Замена кабеля');
 other.profile.survey=mark('Закрыто','checked');
 const button=name=>[...root.querySelectorAll('dialog[open] button')].find(o=>o.textContent.startsWith(name));
 const close=()=>root.querySelector('dialog[open]')?.close();
 reviewQueue();
 const entry=button('Расхождения обхода');
 check(entry?.querySelector('b')?.textContent==='2','total issue count across floors');
 entry?.click();
 const list=()=>[...root.querySelectorAll('dialog[open] .atlas-list button')];
 check(list().length===2&&list()[0].textContent.includes('розетку')&&list()[1].textContent.includes('кабеля'),'only unresolved, ordered by floor');
 const q=root.querySelector('dialog[open] input[type=search]');
 if(q){
  q.value='КАБЕЛЯ';q.dispatchEvent(new Event('input'));
  check(list().length===1&&list()[0].textContent.includes(b.id),'search issue by note');
  list()[0]?.click();
  check(root.querySelector('.room-survey[open] [aria-current=true]')?.dataset.place===b.id,'opens exact issue');
  check(root.querySelector('.room-survey[open] .survey-queue select')?.value==='issue','issues remain filtered');
 }else check(false,'issue list search');
 close();
 b.profile.survey=mark('Завершено','checked');
 reviewQueue();check(button('Расхождения обхода')?.querySelector('b')?.textContent==='1','closed item leaves queue');
 close();
 // Invalid publication data must not prevent the operator checking the exits.
 a.profile.publicTitle='Проверка';a.profile.publicPhone='?';
 reviewQueue();button('Проверить маршруты от лифта').click();
 check(list().length===1&&list()[0].textContent.includes('313'),'route check independent of publication fields');
 return {errors};
}
run(review);
