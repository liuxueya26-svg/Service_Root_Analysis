import {journeys} from './journeys.mjs';
import {peaks} from './wave.mjs';
import {messages,localize} from './messages.mjs';
import {report, mainId} from './model.mjs';

export const cases={
 main:{id:mainId,feedback:'contact',events:[0,1,3,4,5,6,7]},
 missing:{id:mainId,feedback:'contact',events:[0,1,3,4,5]},
 conflict:{id:'S002',feedback:'discrepancy',events:[1,2,3,4]},
 technical:{id:'S007',feedback:'techFeedback',events:[3,4,5,8]},
 many:{id:'DEMO-EX-002'}
};

// Case highlights describe the original snapshot, never the review decision.
const caseTitles={
 S008:'排水管未固定，地板赔付待审',
 S009:'换板后再报修，上门费已撤销',
 S010:'衣柜拉手漏装，原单补件续装',
 S011:'沙发再次开线，是否同处待核'
};
const highlights={
 S008:['工程师履约-作业异常','赔付补偿','排水管未固定，返工已验收，地板赔付仍需跟进。'],
 S009:['业务配置-权益异常','系统优化','按换件保修免收上门费，同时修正返修入口漏查延保的问题。'],
 S010:['商家原因-配件异常','服务补救','仓库确认漏装拉手，免费补寄后沿用原单上门续装。'],
 S011:['其他-待核查','保留判断','照片无法确认是否为原补缝处，待现场复检后再定责。']
};
function caseFocus(id){
 const [cause,action,note]=highlights[id];
 return `<span class="case-tags"><span class="${journeys[id].cause==='暂无法归因'?'pending':''}">${cause}</span><span>${action}</span></span><span class="case-note">${note}</span>`;
}

export function homePanel(t){
 const template=t===messages.en?'sample-en':'sample';
 const lang=t===messages.en?'en':'zh';
 return `<div class="hero" data-enter>
  <div class="intro">
   <span class="kicker" lang="en">${lang==='zh'?'Service Insights':'ServiceHub'}</span>
   <h1>${t.hero}</h1>
   <p>${t.subtitle}</p>
  </div>
 <section class="lookup app-frame" aria-label="${t.panel}">
  <div id="single">
   <label for="sid">${t.order}</label><div class="lookup-row">
    <div class="searchbox"><i></i><input id="sid" aria-label="${t.order}" aria-describedby="hint" placeholder="${t.placeholder}" autocomplete="off"></div>
    <button class="primary" data-act="run">${t.run}<span aria-hidden="true">→</span></button>
   </div>
   <div id="choice"></div>
   <div id="hint" role="status"></div>
   <div id="quick-cases" hidden>${lang==='zh'?'<a href="#case/S009">查看电视延保返修案例 →</a><a href="#case/S008">查看洗衣机漏水案例 →</a>':'<button data-act="show-example">Explore an example →</button>'}</div>
   <textarea hidden id="feedback" maxlength="1000" aria-label="${t.feedback}" placeholder="${t.feedbackHint}"></textarea>
  </div>
  <div id="multi" hidden>
   <label class="filebox">${t.upload}<input id="file" type="file" accept=".xlsx,.csv"></label>
   <p id="filename"></p><p>${t.uploadHelp}</p>
   ${t.template}　<a href="${template}.xlsx" download>Excel ↓</a>　<a href="${template}.csv" download>CSV ↓</a>
  </div>
  <div class="lookup-head">
   <div class="tabs">
    <button data-act="single" aria-pressed="true" class="primary"><i class="sheet"></i>${t.single}</button>
    <button data-act="multi" aria-pressed="false"><i class="stack"></i>${t.multi}</button>
   <div class="feedback-option"><button data-act="feedback" aria-expanded="false" aria-controls="feedback">${t.feedback}</button></div>
    <button data-act="show-example"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="10" cy="10" r="8"/><path d="M8 6.5 13 10 8 13.5Z" fill="currentColor" stroke="none"/></svg>${t.see}</button>
   </div>
  </div>
  <div id="preview"></div>
 </section>
 </div>
 ${lang==='zh'?`<section class="journeys" id="cases"><h2>典型案例</h2>
 <div>${Object.entries(journeys).map(([id,j],i)=>`<a href="#case/${id}"><span class="scene"><span class="visit v${i}" aria-hidden="true"></span></span><span><small>${id} · ${j.name}</small><strong>${caseTitles[id]??j.title}</strong>${caseFocus(id)}<em>${j.states[2]}　→</em></span></a>`).join('')}</div></section>`:''}
 <article class="pain">
  <div class="call-card"><small>${t.badge}</small><h2>${t.quote}</h2>
   <div class="player"><button data-act="play-call" aria-label="${t.playCall}" aria-pressed="false"></button>
    <div class="wave" aria-hidden="true">${peaks[lang].map(h=>`<i style="height:${h}px"></i>`).join('')}</div>
   </div>
   <audio id="caller" hidden preload="none" src="${lang}-E04.wav"></audio>
   <div class="call-caption"><span>15:35 · ${t.secondCall}</span><span>${t.audioNote}</span></div>
   <span id="call-error" role="status"></span>
  </div><div class="context">
  <p>${t.pain}</p><p>${t.estimate} <strong>${t.duration}</strong>${t.risk}</p></div>
 </article>
 <div id="example" tabindex="-1">
  <div class="story-head"><span>${t.badge}</span>
   <select id="scenario" aria-label="${t.casePicker}">${Object.keys(cases).filter(k=>k!=='many').map(k=>`<option value="${k}">${t[k]}</option>`).join('')}</select>
  </div><div id="story">${example(t,'main')}</div>
 </div>
 <article class="closing"><h2>${t.finish}</h2><p>${t.closing}</p><button class="primary" data-act="focus-order">${t.run} →</button></article>`;
}

export function example(t,key){
 const sample=cases[key];
 const result=report(sample.id,'',[],key==='missing');

 if(key==='main')return walkthrough(t,result.events);
 const entries=sample.events.map(index=>{
  const event=result.events[index];
  const label=localize(t,event.node);
  const attachment=event.clip?t.call+' '+event.clip:event.source==='售后系统'?'DEMO-WO-001':event.photo?t.photo:'';
  return `<details class="point ${index===(key==='conflict'||key==='technical'?4:3)?'exception':''}">
   <summary><time>${event.time}</time><i></i><span>${label}</span><small>${attachment}</small></summary>
   <div><b>${t.original} · ${event.ref.split('/').pop()}</b><p>${localize(t,event.detail)}</p></div>
  </details>`;
 }).join('');
 return `<section class="case">
  <div class="case-head"><span>${t.demoCase}</span>
   <small>${sample.id}</small>

  </div>
  <div class="case-body">
   <div class="trace"><h2>${t.timeline}</h2>${entries}</div>
   <aside><h2>${t.suggestion}</h2><strong>${t[key+'Cause']||t.pending}</strong>
    <p>${t[key+'Reason']}</p><h3>${t.action}</h3><p>${t[key+'Action']}</p></aside>
  </div>
 </section>`;
}

function walkthrough(t,events){
 const lang=t===messages.en?'en':'zh';
 const records=Object.fromEntries(events.map(e=>[e.ref.split('/').pop(),e]));
 const evidence=(code,panel=false)=>{
  const e=records[code];
  return `<article data-ref="${code}" class="source ${panel&&code!=='E06'?'selected':''}">
   <b>${localize(t,e.node)}</b> <small>${e.time} · ${localize(t,e.source)} · ${code}</small>
   <p>${localize(t,e.detail)}</p>
   ${e.clip?`<small>${t.audioNote} · ${e.clip}</small>
   <audio controls preload="none" aria-label="${localize(t,e.node)}" src="${lang}-${code}.wav"></audio>`:''}
  </article>`;
 };
 const groups=[['E01','E02'],['E03'],['E04','E05'],['E06'],['E07','E08']];
 const rows=groups.map((codes,i)=>`<details class="moment">
  <summary><time>${records[codes[0]].time}</time><span>${t['fact'+(i+1)]}</span><span>${t['why'+(i+1)].replace(t.deadline,'<b>'+t.deadline+'</b>')}</span></summary>
  <div>${codes.map(code=>evidence(code)).join('')}</div>
 </details>`).join('');
 return `<h2>${t.question}</h2>
 <section class="chronicle">
  <div class="columns"><b>${t.timeline}</b><b>${t.observed}</b><b>${t.meaning}</b></div>${rows}
 </section>
 <div class="trust"><small>${t.demoCase} · ${mainId}</small><h2>${t.trust}</h2>
 <section class="proof">
  <div class="verdict"><h3>${t.suggestion}</h3>
   <button data-proof="E07 E08" aria-pressed="true">${t.cause}</button>
   <p>${t.basis}</p><h3>${t.next}</h3>
   <p>${t.step} <button data-proof="E06">${t.deadline}</button>${t.notify}</p>
   <div class="proof-tools"><button data-proof="E08">${t.dispatch}</button><button data-proof="E07">${t.reply}</button><button data-proof="E06">${t.listen}</button></div>
  </div>
  <div id="originals" tabindex="-1"><h3>${t.original}</h3>${['E07','E08','E06'].map(code=>evidence(code,true)).join('')}<span role="status"></span></div>
 </section>
 <aside class="gap"><h3>${t.without}</h3><strong>${t.unknown}</strong><p>${t.pending} · ${t.requestLog}</p></aside>
 <details class="photos"><summary>${t.photos} <small>${t.photoVisit}</small></summary><p>${t.compare}</p>
  <figure><img src="visit.png" loading="lazy" alt="${t.compare}"><figcaption><b>${t.before}</b><b>${t.after}</b></figcaption></figure>
 </details></div>`;
}

