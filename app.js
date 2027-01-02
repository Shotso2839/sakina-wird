'use strict'
const $ = id=>document.getElementById(id)
const {indexFor,move,source}=Reader
const en=document.documentElement.lang==='en'
const names=en?globalThis.EnglishNames.surahs:Reader.names
const tr=(ar,eng)=>en?eng:ar
const android=navigator.userAgent.includes('SakinaAndroid') || location.hostname==='appassets.androidplatform.net'
if('serviceWorker' in navigator && !android && location.protocol!=='file:'){
  navigator.serviceWorker.register('./sw.js').catch(()=>message(tr('تعذّر تفعيل القراءة دون اتصال','Offline reading unavailable')))
}
const dialog=document.querySelector('dialog'), article=document.querySelector('article')
const toast=document.querySelector('output')
let timer
function message(text){
  clearTimeout(timer)
  toast.textContent=text
  toast.hidden=false
  timer=setTimeout(()=>toast.hidden=true,1800)
}
function load(key){
  try{return JSON.parse(localStorage.getItem(key))}catch{return null}
}
function save(key,value){
  try{localStorage.setItem(key,JSON.stringify(value));return true}catch{message(tr('تعذّر الحفظ على هذا الجهاز','Could not save on this device'));return false}
}

// Optional. Set to a GoatCounter site code only after configuring the account.
const counter=''
const campaign=source(location.search)
const events=new Set()
function track(event){
  if(events.has(event))return
  events.add(event)
  window.goatcounter?.count?.({path:campaign+'-'+event,event:true,title:event,referrer:''})
}
if(counter && location.protocol==='https:'){
  window.goatcounter={no_onload:true}
  const script=document.createElement('script')
  script.dataset.goatcounter=`https://${counter}.goatcounter.com/count`
  script.src='https://gc.zgo.at/count.js'
  script.onload=()=>{
    const pending=[...events]
    events.clear()
    pending.forEach(track)
  }
  document.head.append(script)
}

function openPanel(title){
  $('heading').textContent=title
  $('panel').replaceChildren()
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
function item(label,action){
  const el=document.createElement(typeof action==='string'?'a':'button')
  el.textContent=label
  if(typeof action==='string'){
    el.href=action
    if(!android)el.target='_blank'
    el.rel='noopener noreferrer'
  }else el.onclick=action
  $('panel').append(el)
  return el
}
$('close').onclick=()=>dialog.close()
dialog.onclick=e=>{if(e.target===dialog) {
  const b=dialog.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()
}}
function theme(dark){
  document.body.classList.toggle('night',dark)
  $('theme').textContent=dark?'☀':'☾'
  $('theme').setAttribute('aria-pressed',String(dark))
}
theme(load('dark')===true)
$('theme').onclick=()=>{
  const dark=!document.body.classList.contains('night')
  theme(dark)
  save('dark',dark)
}
function run(uthmani,simple){
  if(uthmani.length!==6236)throw Error('Incomplete Quran')
  if(simple.length!==uthmani.length||!simple.every((r,i)=>r.id===uthmani[i].id&&r.text))simple=[]
  let rows=simple.length&&load('simple')===true?simple:uthmani
  const saved=load('likes')
  const likes=new Set(Array.isArray(saved)?saved.filter(n=>Number.isInteger(n)&&rows[n]):[])
  let bookmark=load('bookmark')
  let pos=indexFor(rows,location.hash,load('last'))
  const seen=new Set()
  const num=n=>en?String(n):String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d])
  const label=r=>`${tr('سورة ','')}${names[r.s-1]} · ${num(r.v)}`
  const last=rows.filter((r,i)=>rows[i+1]?.s!==r.s)
  const tabs={read:'feed',discover:'discoverView',pray:'prayerView',journal:'calendarView',learn:'studyView'}
  const studies=(globalThis.Studies||[]).map(c=>en?{...c,...globalThis.EnglishStudies[c.id],topic:c.topic}:c)
  const topicName=topic=>en?globalThis.EnglishStudies[studies.find(c=>c.topic===topic)?.id]?.topic||topic:topic
  const programs=globalThis.StudyPlans||[]
  const byId=new Map(rows.map((r,i)=>[r.id,i]))
  const initialDiscover=studies.length&&!location.hash&&(new URLSearchParams(location.search).has('discover')||load('landing')==='discover'||load('last')===null)
  $('discover').hidden=!studies.length
  const cardsById=new Map(studies.map(c=>[c.id,c]))
  const storedCards=load('savedCards')
  const savedCards=new Set(Array.isArray(storedCards)?storedCards.filter(id=>cardsById.has(id)):[])
  const savedNotes=load('reflections')
  const notes=new Map(Object.entries(savedNotes||{}).filter(([id,text])=>byId.has(id)&&typeof text==='string'))
  // Alternate topics without changing the order of the Quran reader.
  const groups=new Map()
  for(const card of studies){
    if(!groups.has(card.topic))groups.set(card.topic,[])
    groups.get(card.topic).push(card)
  }
  const mixed=[]
  for(let i=0;mixed.length<studies.length;i++){
    for(const group of groups.values())if(group[i])mixed.push(group[i])
  }
  let deck=mixed,cardIndex=0
  let active='read'
  function switchTab(tab){
    dialog.close()
    active=tab
    for(const [key,view] of Object.entries(tabs)){
      $(view).hidden=key!==tab
      if(key===tab)$(key).setAttribute('aria-current','page')
      else $(key).removeAttribute('aria-current')
    }
    $('sura').hidden=tab!=='read'
    $('pageTitle').hidden=tab==='read'
    $('pageTitle').textContent=$(tab).textContent
    if(tab==='read')fit()
    if(tab==='discover')drawCard()
    if(tab==='discover'||tab==='read')save('landing',tab)
    if(tab==='journal')drawCalendar()
    if(tab==='pray')updatePrayer()
    if(tab==='learn')drawStudy()
  }
  for(const key of Object.keys(tabs))$(key).onclick=()=>switchTab(key)
  function fit(){
    if(active!=='read')return
    $('feed').classList.remove('long')
    $('feed').classList.toggle('long',article.scrollHeight>article.clientHeight+1)
  }
  function flags(){
    $('like').setAttribute('aria-pressed',String(likes.has(pos)))
    $('bookmark').setAttribute('aria-pressed',String(bookmark===pos))
  }
  function show(next){
    dialog.close()
    const delta=next-pos
    pos=next
    const r=rows[pos]
    $('verse').textContent=r.text
    $('sura').textContent=tr('سورة ','')+names[r.s-1]
    $('ref').textContent=label(r)
    const total=last[r.s-1].v
    document.querySelector('#rail i').style.width=`${100*r.v/total}%`
    $('position').textContent=tr(`الآية ${num(r.v)} من ${num(total)}`,`Verse ${r.v} of ${total}`)
    if(active!=='read')switchTab('read')
    article.scrollTop=0
    fit()
    flags()
    if(delta && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      article.animate([{transform:`translateY(${Math.sign(delta)*70}px)`,opacity:.25},{transform:'none',opacity:1}],{duration:210,easing:'ease-out'})
    save('last',pos)
    seen.add(pos)
    if(seen.size===5)track('five')
    if(location.protocol!=='file:' && location.hash && location.hash!=='#'+r.id) history.replaceState(null,'','#'+r.id)
  }
  window.onhashchange=()=>show(indexFor(rows,location.hash,pos))
  window.onresize=fit
  document.fonts.ready.then(fit)
  function step(d){
    const next=move(pos,d)
    if(next===pos)return message(d>0?tr('نهاية المصحف','End of Quran'):tr('بداية المصحف','Start of Quran'))
    show(next)
  }
  function scroll(d,pixels){
    const remaining=d>0?article.scrollHeight-article.clientHeight-article.scrollTop:article.scrollTop
    if(remaining<=2)return step(d)
    article.scrollTop+=d*Math.min(pixels,article.clientHeight*.8)
  }
  let y,lock=0
  $('feed').onpointerdown=e=>{
    if(e.isPrimary && !e.target.closest('button')){
      y=e.clientY
      $('feed').setPointerCapture(e.pointerId)
    }
  }
  $('feed').onpointercancel=()=>y=null
  $('feed').onpointerup=e=>{
    if(y==null||!e.isPrimary)return
    const diff=y-e.clientY
    y=null
    if(Math.abs(diff)>36){
      scroll(Math.sign(diff),Math.abs(diff))
      lock=Date.now()+250
    }
  }
  $('feed').addEventListener('click',e=>{if(Date.now()<lock)e.stopPropagation()},true)
  let wheelTime=0
  $('feed').addEventListener('wheel',e=>{
    if(e.ctrlKey||!e.deltaY)return
    e.preventDefault()
    const now=Date.now()
    if(now-wheelTime>180)scroll(Math.sign(e.deltaY),article.clientHeight*.7)
    wheelTime=now
  },{passive:false})
  document.onkeydown=e=>{
    if(dialog.open||active!=='read'||!['ArrowDown','ArrowUp'].includes(e.key))return
    e.preventDefault()
    scroll(e.key==='ArrowDown'?1:-1,article.clientHeight*.7)
  }
  $('like').onclick=()=>{
    if(likes.has(pos))likes.delete(pos)
    else {likes.add(pos);track('like')}
    flags()
    save('likes',[...likes])
  }
  $('verse').ondblclick=()=>{if(!likes.has(pos))$('like').click()}
  $('bookmark').onclick=()=>{
    bookmark=bookmark===pos?null:pos
    flags()
    message(bookmark===null?tr('أُزيلت العلامة','Bookmark removed'):tr('حُفظت العلامة في القائمة','Bookmarked in Settings'))
    save('bookmark',bookmark)
  }
  $('likes').onclick=()=>{
    openPanel(tr('المفضلة','Favorites'))
    if(!likes.size)$('panel').textContent=tr('اضغط على القلب بجانب الآية لحفظها هنا.','Tap the heart next to a verse to save it here.')
    for(const n of [...likes].reverse())item(label(rows[n])+' — '+rows[n].text.slice(0,55)+(rows[n].text.length>55?'…':''),()=>show(n))
  }
  $('random').onclick=()=>show(Math.floor(Math.random()*rows.length))
  let lookup
  $('sura').onclick=()=>{
    openPanel(tr('السور والبحث','Find a verse'))
    lookup??=Reader.searchIndex(uthmani,simple)
    const field=document.createElement('input')
    field.type='search'
    field.id='search'
    field.placeholder=en?'Surah, Arabic text or 2:255':simple.length?'سورة، كلمات من آية، أو ٢:٢٥٥':'سورة أو رقم آية أو نص بالرسم العثماني'
    field.setAttribute('aria-label',field.placeholder)
    const status=document.createElement('small')
    status.setAttribute('role','status')
    $('panel').append(field,status)
    let hits
    function render(offset=0){
      if(!offset){
        hits=lookup(field.value)
        if(en&&/[a-z]/i.test(field.value)){
          const clean=s=>s.toLowerCase().replace(/[^a-z]/g,'').replace(/^(al|an|ar|as|at|ad|az|ash)/,'')
          const q=clean(field.value)
          const verse=field.value.match(/(\d+)$/)?.[1]
          hits=names.flatMap((name,i)=>{
            const n=byId.get(`${i+1}:${verse||1}`)
            return n!=null&&clean(name).includes(q)?[n]:[]
          })
        }
        while(status.nextSibling)status.nextSibling.remove()
        status.textContent=hits.length?`${num(hits.length)} ${field.value.trim()?'نتيجة':'سورة'}`:'لا توجد نتائج. جرّب رقم السورة والآية مثل ٢:٢٥٥.'
        if(en)status.textContent=hits.length?`${hits.length} ${field.value.trim()?'matches':'surahs'}`:'No matches. Try 2:255.'
      }
      const end=offset+120
      for(const i of hits.slice(offset,end)){
        const r=rows[i]
        item(field.value.trim()?label(r)+' — '+r.text:`${num(r.s)}  ${names[r.s-1]}`,()=>show(i))
      }
      if(hits.length>end)item(tr('عرض المزيد','Show more'),e=>{e.currentTarget.remove();render(end)})
    }
    field.oninput=()=>render()
    field.onkeydown=e=>{
      if(e.key!=='Enter'||e.isComposing)return
      e.preventDefault()
      if(hits.length)show(hits[0])
    }
    render()
  }
  function tafsirs(r){
    const url=`https://quran.com/ar/${r.id}/tafsirs/`
    item(tr('التفسير الميسر · Quran.com ↗','Al-Muyassar (Arabic) ↗'),url+'ar-tafsir-muyassar')
    item(tr('تفسير السعدي · Quran.com ↗','As-Sa’di (Arabic) ↗'),url+'ar-tafseer-al-saddi')
  }
  function note(id){
    openPanel(tr('ملاحظتي · ','My note · ')+label(rows[byId.get(id)]))
    const input=document.createElement('textarea')
    input.id='reflection'
    input.maxLength=3000
    input.placeholder=tr('اكتب ما تتأمله في هذه الآية…','Write your thoughts on this verse…')
    input.dir='auto'
    input.setAttribute('aria-label',tr('ملاحظة شخصية','Private note'))
    input.value=notes.get(id)||''
    const status=document.createElement('small')
    status.setAttribute('role','status')
    status.textContent=tr('تُحفظ تلقائيًا على هذا الجهاز فقط. امسح النص لحذف الملاحظة.','Saved automatically on this device. Clear the text to delete.')
    input.oninput=()=>{
      if(input.value.trim())notes.set(id,input.value)
      else notes.delete(id)
      status.textContent=save('reflections',Object.fromEntries(notes))?
        (notes.has(id)?tr('حُفظت على جهازك','Saved on this device'):tr('حُذفت الملاحظة','Note deleted')):tr('تعذّر الحفظ. انسخ نصّك قبل الإغلاق.','Save failed. Copy your note before closing.')
    }
    $('panel').append(input,status)
    item(tr('قراءة الآية','Read verse'),()=>show(byId.get(id)))
    input.focus()
  }
  function explore(r){
    track('tafsir')
    openPanel(label(r))
    if(en)item('English translation · Quran.com ↗',`https://quran.com/en/${r.s}/${r.v}`)
    const card=cardsById.get(r.id)
    const section=(title,text)=>{
      const el=document.createElement('div')
      const heading=document.createElement('strong')
      heading.textContent=title
      el.append(heading,document.createElement('br'),text)
      $('panel').append(el)
    }
    if(card){
      section(tr('معنى كلمة · ','Word · ')+card.word,card.meaning)
      section(tr('سؤال للتدبّر','Reflect'),card.question)
      section(tr('آيات ذات صلة','Related verses'),'')
      for(const id of card.related){
        const n=byId.get(id)
        item(label(rows[n])+' — '+rows[n].text,()=>show(n)).className='related'
      }
    }
    item(tr('اقرأ ما قبل الآية وما بعدها','See surrounding verses'),()=>{
      openPanel(tr('السياق · ','Context · ')+label(r))
      const i=byId.get(r.id)
      for(let n=i-1;n<=i+1;n++){
        if(rows[n]?.s!==r.s)continue
        const el=item(label(rows[n])+' — '+rows[n].text,()=>show(n))
        el.className='related'
        if(n===i)el.classList.add('currentVerse')
      }
      item(tr('العودة إلى الدراسة','Back to study'),()=>explore(r))
    })
    item(tr('اكتب ملاحظة خاصة','Write a private note'),()=>note(r.id))
    if(active==='discover')item(tr('قراءة الآية في سياقها','Open in Quran'),()=>show(byId.get(r.id)))
    section(tr('التفسير','Tafsir'),tr('يفتح على موقع Quran.com ويتطلب اتصالًا بالإنترنت.','Opens on Quran.com. Internet required.'))
    tafsirs(r)
  }
  $('explain').onclick=()=>explore(rows[pos])
  $('share').onclick=()=>share(rows[pos])
  async function share(r){
    track('share')
    const text=r.text+'\n'+label(r)
    const base=location.protocol==='file:'||android?'https://shotso2839.github.io/sakina-wird/':location.origin+location.pathname
    const url=`${base}?utm_source=share#${r.id}`
    try{
      if(navigator.share)return await navigator.share({text,url})
      await navigator.clipboard.writeText(text+'\n'+url)
      message(tr('تم النسخ','Copied'))
    }catch(e){
      if(e.name==='AbortError')return
      openPanel(tr('مشاركة','Share'))
      $('panel').textContent=text+' '+url
    }
  }
  function setDeck(topic,id){
    $('filter').value=topic
    deck=groups.get(topic)||mixed
    cardIndex=Math.max(0,deck.findIndex(c=>c.id===id))
  }
  function drawCard(){
    const card=deck[cardIndex],r=rows[byId.get(card.id)]
    $('counter').textContent=`${num(cardIndex+1)} ${tr('من','of')} ${num(deck.length)}`
    $('cardTopic').textContent=topicName(card.topic)
    $('cardTitle').textContent=card.title
    $('cardText').textContent=r.text
    $('cardRef').textContent=label(r)+tr('  ←','  →')
    $('question').textContent=card.question
    $('cardBody').scrollTop=0
    $('saveCard').setAttribute('aria-pressed',String(savedCards.has(card.id)))
    save('discoverId',card.id)
    save('discoverTopic',$('filter').value)
  }
  function turn(delta){
    cardIndex=(cardIndex+delta+deck.length)%deck.length
    drawCard()
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      $('cardPaper').animate([{transform:`translateY(${delta*40}px)`,opacity:.35},{transform:'none',opacity:1}],{duration:225,easing:'cubic-bezier(.22,1,.36,1)'})
  }
  for(const name of groups.keys())$('filter').add(new Option(topicName(name),name))
  const previousTopic=load('discoverTopic')
  setDeck(groups.has(previousTopic)?previousTopic:'',load('discoverId'))
  $('filter').onchange=()=>{setDeck($('filter').value);drawCard()}
  $('cardPrev').onclick=()=>turn(-1)
  $('cardNext').onclick=()=>turn(1)
  $('cardRef').onclick=()=>show(byId.get(deck[cardIndex].id))
  $('deeper').onclick=()=>explore(rows[byId.get(deck[cardIndex].id)])
  $('sendCard').onclick=()=>share(rows[byId.get(deck[cardIndex].id)])
  $('writeNote').onclick=()=>note(deck[cardIndex].id)
  const demo=!android&&location.protocol!=='file:'&&new URLSearchParams(location.search).get('demo')==='comments'
    &&globalThis.createDiscussionDemo?.(tr('قارئ تجريبي','Demo reader'))
  const community=!!(globalThis.showDiscussion&&(demo||(globalThis.communityConfig&&globalThis.connectCommunity)))
  function discuss(verse){
    if(demo)return globalThis.showDiscussion({verse,label:label(rows[byId.get(verse)]),connect:demo})
    if(android||location.protocol==='file:'){
      const url=new URL('https://shotso2839.github.io/sakina-wird/')
      url.searchParams.set('dev',en?'en':'ar')
      url.searchParams.set('community',verse?'comments':'account')
      if(verse)url.hash=verse
      openPanel(tr('المجتمع','Community'))
      $('panel').textContent=tr('يفتح في المتصفح. تبقى المفضلة في التطبيق منفصلة.','Opens in your browser. App favorites stay separate.')
      item(verse?tr('فتح التعليقات ↗','Open comments ↗'):tr('فتح الحساب ↗','Open account ↗'),url.href)
      return
    }
    if(!navigator.onLine){
      openPanel(tr('المجتمع','Community'))
      item(tr('اتصل بالإنترنت ثم أعد المحاولة','Connect to the internet and retry'),()=>discuss(verse))
      return
    }
    globalThis.showDiscussion({
      verse,label:verse?label(rows[byId.get(verse)]):'',connect:globalThis.connectCommunity,
      favorites:()=>[...likes],
      merge:indices=>{
        for(const n of indices)if(Number.isInteger(n)&&rows[n])likes.add(n)
        flags()
        return save('likes',[...likes])
      }
    })
  }
  if(community){
    for(const id of ['comments','cardComments']){
      $(id).hidden=false
      $(id).setAttribute('aria-label',tr('التعليقات','Comments'))
    }
    $('comments').onclick=()=>discuss(rows[pos].id)
    $('cardComments').onclick=()=>discuss(deck[cardIndex].id)
  }
  let reviewQueue=[]
  function reviewWord(){
    const card=reviewQueue.shift()
    if(!card){
      openPanel(tr('انتهت المراجعة','Review complete'))
      item(tr('العودة إلى البطاقات','Back to cards'),()=>switchTab('discover'))
      return
    }
    openPanel(tr('ما معنى «'+card.word+'»؟',`What does “${card.word}” mean?`))
    const verse=document.createElement('p')
    verse.className='related'
    verse.textContent=rows[byId.get(card.id)].text
    $('panel').append(verse)
    item(tr('أظهر المعنى','Show meaning'),e=>{
      e.currentTarget.remove()
      const answer=document.createElement('p')
      answer.textContent=card.meaning
      $('panel').append(answer)
      item(tr('أتذكّر المعنى','I remember'),reviewWord)
      item(tr('راجعها مرة أخرى','Review again'),()=>{reviewQueue.push(card);reviewWord()})
      item(tr('إنهاء المراجعة','End review'),()=>dialog.close())
    })
  }
  $('review').onclick=()=>{
    reviewQueue=(savedCards.size?[...savedCards].map(id=>cardsById.get(id)):deck).slice(0,7)
    reviewWord()
  }
  $('saveCard').onclick=()=>{
    const id=deck[cardIndex].id
    if(savedCards.has(id))savedCards.delete(id)
    else savedCards.add(id)
    save('savedCards',[...savedCards])
    $('saveCard').setAttribute('aria-pressed',String(savedCards.has(id)))
  }
  $('cardText').ondblclick=()=>{if(!savedCards.has(deck[cardIndex].id))$('saveCard').click()}
  $('library').onclick=()=>{
    openPanel(tr('مكتبتي','Library'))
    item(tr('الآيات المفضلة · ','Favorite verses · ')+num(likes.size),$('likes').onclick)
    for(const id of [...savedCards].reverse()){
      item(tr('بطاقة · ','Card · ')+cardsById.get(id).title,()=>{
        setDeck('',id)
        switchTab('discover')
      }).className='savedCard'
    }
    for(const [id,text] of notes)item(label(rows[byId.get(id)])+' — '+text.slice(0,80),()=>note(id))
    if(!savedCards.size&&!notes.size){
      const hint=document.createElement('p')
      hint.textContent=tr('ستجد هنا البطاقات التي تحفظها وملاحظاتك الخاصة.','Saved cards and private notes will appear here.')
      $('panel').append(hint)
    }
  }
  const body=$('cardBody')
  let origin=null,lastWheel=0
  function browse(amount){
    const remaining=amount>0?body.scrollHeight-body.clientHeight-body.scrollTop:body.scrollTop
    if(remaining>2)body.scrollTop+=Math.sign(amount)*Math.min(Math.abs(amount),body.clientHeight*.8)
    else turn(Math.sign(amount))
  }
  body.onpointerdown=e=>{
    origin=null
    if(!e.isPrimary||e.target.closest('button'))return
    origin=e.clientY
  }
  body.onpointercancel=()=>origin=null
  body.onpointerup=e=>{
    if(origin===null||!e.isPrimary)return
    const dy=origin-e.clientY
    origin=null
    if(Math.abs(dy)>36)browse(dy)
  }
  body.addEventListener('wheel',e=>{
    if(e.ctrlKey||!e.deltaY)return
    e.preventDefault()
    const now=Date.now()
    if(now-lastWheel>180)browse(Math.sign(e.deltaY)*body.clientHeight*.7)
    lastWheel=now
  },{passive:false})
  document.addEventListener('keydown',e=>{
    if(active!=='discover'||dialog.open||e.target.tagName==='SELECT'||!['ArrowDown','ArrowUp'].includes(e.key))return
    e.preventDefault()
    browse((e.key==='ArrowDown'?1:-1)*body.clientHeight*.7)
  })
  $('menu').onclick=()=>{
    openPanel(tr('تصفّح القرآن','Scroll the Quran · Dev mode'))
    if(community&&!demo)item(tr('حسابي · Google','My account · Google'),()=>discuss(null)).id='account'
    if(globalThis.toggleLanguage)item(en?'Exit dev mode · العربية':'English · Dev mode',globalThis.toggleLanguage).id='langToggle'
    item(tr('المفضلة','Favorites'), $('likes').onclick)
    if(Number.isInteger(bookmark)&&rows[bookmark])item(tr('علامتي: ','Bookmark: ')+label(rows[bookmark]),()=>show(bookmark))
    item(tr('البحث في القرآن وفهرس السور','Search Quran and browse surahs'),$('sura').onclick)
    if(simple.length)item(rows===uthmani?tr('التبديل إلى الرسم الإملائي','Switch to Simple script'):tr('التبديل إلى الرسم العثماني','Switch to Uthmani script'),()=>{
      rows=rows===uthmani?simple:uthmani
      save('simple',rows===simple)
      if(active==='discover'){dialog.close();drawCard()}
      else show(pos)
    })
    item(tr('آية عشوائية','Random verse'),$('random').onclick)
    item(tr('طريقة القراءة','How to read'),()=>{
      openPanel(tr('طريقة القراءة','How to read'))
      if(en)return $('panel').textContent='Swipe up or down or use the arrows. Tap the heart to save favorites, or the bookmark to mark one place. Open Study verse for the English translation on Quran.com.'
      $('panel').textContent='اسحب لأعلى أو لأسفل للتنقّل بين الآيات، أو استخدم السهمين. اضغط على القلب لحفظ آيات متعددة وعلى العلامة لتحديد موضع واحد. روابط التفسير تفتح موقع Quran.com.'
    })
    if(!android && location.protocol==='https:')item(tr('إضافة إلى الشاشة الرئيسية','Add to Home Screen'),()=>{
      openPanel(tr('تثبيت «تصفّح القرآن»','Install Scroll the Quran'))
      if(en)return $('panel').textContent='In Chrome, use Install app or Add to Home Screen. In Safari on iPhone, choose Share → Add to Home Screen.'
      $('panel').textContent='في كروم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية» من قائمة المتصفح. على آيفون افتح الموقع في سفاري، ثم اختر مشاركة ← إضافة إلى الشاشة الرئيسية.'
    })
    item(tr('النص القرآني: ','Quran: ')+'Tanzil Project · 1.1 · '+(rows===uthmani?tr('عثماني','Uthmani'):tr('إملائي','Simple'))+' ↗','https://tanzil.net/')
    item(tr('ترخيص النص','Text license')+' · CC BY 3.0','https://tanzil.net/docs/Text_License')
    item(tr('الأذان','Adhan')+' · Jarih — Wikimedia Commons ↗','https://commons.wikimedia.org/wiki/File:Adhan_wiki.oga')
    item(tr('ترخيص الأذان','Adhan license')+' · CC BY-SA 3.0 ↗','https://creativecommons.org/licenses/by-sa/3.0/')
    item(tr('خط أميري قرآن','Amiri Quran')+' · OFL ↗','https://github.com/aliftype/amiri')
    item(tr('خط نوتو العربي','Noto Arabic')+' · OFL ↗','https://github.com/notofonts/arabic')
    item(tr('الخصوصية','Privacy'),()=>{
      openPanel(tr('الخصوصية','Privacy'))
      if(community&&!demo){
        $('panel').textContent=tr(
          'تبقى الملاحظات وسجلّ الصلاة والبطاقات وموضع القراءة على جهازك. عند فتح المجتمع يتصل المتصفح بخدمات Google وFirebase. التعليقات والأسماء المستعارة ومعرّفات الكتّاب والتوقيت وعدد الإعجابات عامة. تُحفظ قائمة الحظر والمفضلة التي تختار مزامنتها في حسابك. تصل البلاغات إلى المشرفين. مسح بيانات الجهاز لا يحذف التعليقات. قد يسجل المستضيف بيانات الاتصال.',
          'Notes, prayer history, cards and reading position stay on this device. Opening Community connects to Google and Firebase. Comments, aliases, author IDs, timestamps and like counts are public. Blocks and favorites you choose to sync are private to your account. Moderators can access reports. Clearing this device does not delete posts. Hosting providers may log connections.')
        item(tr('خصوصية Google ↗','Google privacy ↗'),'https://policies.google.com/privacy')
        return
      }
      if(en)return $('panel').textContent='City, prayer log, plans, saved cards, favorites, bookmark, notes and reading position stay on this device. Clearing site or app data removes them. Hosting providers may log connections. External sites have their own privacy policies.'+(counter?' GoatCounter records visit sources and actions without verse text or numbers.':'')
      $('panel').textContent='تُحفظ المدينة وسجلّ الصلاة وخطط القراءة والمفضلة والعلامة وموضع القراءة والبطاقات وملاحظاتك على جهازك فقط. مسح بيانات التطبيق أو الموقع يحذفها. قد يسجل المستضيف بيانات الاتصال. عند فتح رابط خارجي تنطبق سياسة الموقع الآخر.'+(counter?' نستخدم GoatCounter لإحصاء الزيارات والتفاعلات حسب مصدر الزيارة دون إرسال نص الآية أو رقمها.':'')
    })
  }
  $('next').onclick=()=>scroll(1,article.clientHeight*.8)
  $('prev').onclick=()=>scroll(-1,article.clientHeight*.8)
  const button=(text,handler)=>{
    const b=document.createElement('button')
    b.textContent=text
    b.onclick=handler
    return b
  }
  const dateLabel=(date,options)=>new Date(date+'T12:00Z').toLocaleDateString(en?'en-GB':'ar-SA-u-ca-gregory',{...options,timeZone:'Asia/Riyadh'})
  const compact=d=>d.replaceAll('-','')
  const prayerNames=en?['Fajr','Dhuhr','Asr','Maghrib','Isha']:['الفجر','الظهر','العصر','المغرب','العشاء']
  let day=new Date(Date.now()+10800000).toISOString().slice(0,10),selected=day,month=compact(day)
  programs.forEach((plan,i)=>$('program').add(new Option(en?globalThis.EnglishNames.plans[i].title:plan.title,i+1)))
  $('program').value=String(programs[load('program')-1]?load('program'):0)
  $('program').onchange=()=>{save('program',+$('program').value);drawStudy()}
  switchTab('read')
  show(pos)
  if(initialDiscover)switchTab('discover')
  if(community&&!android&&location.protocol!=='file:'){
    const url=new URL(location.href)
    const action=url.searchParams.get('community')
    if((action==='account'&&!demo)||(action==='comments'&&location.hash==='#'+rows[pos].id)){
      url.searchParams.delete('community')
      history.replaceState(null,'',url)
      discuss(action==='account'?null:rows[pos].id)
    }
  }
  track('open')
  try{
    if(!globalThis.Calendar)throw Error('calendar unavailable')
    if(!globalThis.Prayers)throw Error('schedule unavailable')
    Prayers.times(0,day)
  }catch{
    $('pray').disabled=$('journal').disabled=true
    $('learn').disabled=!globalThis.Calendar
    $('summary').hidden=true
    message(tr('تعذّر تحميل المواقيت والتقويم. أعد فتح الصفحة للمحاولة مجددًا.','Prayer times unavailable. Please reload.'))
    return
  }
  let city=Number(load('city'))
  if(!Number.isInteger(city)||!Prayers.cities[city])city=0
  const cityNames=en?globalThis.EnglishNames.cities:Prayers.cities
  cityNames.forEach((name,i)=>$('city').add(new Option(name,i)))
  $('city').value=city
  $('city').onchange=()=>{
    city=+$('city').value
    save('city',city)
    updatePrayer()
  }
  const mask=d=>(load('day:'+d)|0)&31
  const saMinutes=now=>((now.getUTCHours()+3)%24)*60+now.getUTCMinutes()
  function checklist(container,d,times,next){
    container.replaceChildren()
    const now=new Date()
    const schedule=d===Calendar.today(now)?(times||Prayers.times(city,d)):null
    prayerNames.forEach((name,i)=>{
      const b=button(name,()=>{
        if(d>Calendar.today())return
        save('day:'+d,Calendar.toggle(mask(d),i))
        if(active==='journal')drawCalendar()
        else updatePrayer()
        container.children[i].focus({preventScroll:true})
      })
      b.setAttribute('aria-pressed',String(!!(mask(d)&(1<<i))))
      b.disabled=!!schedule && minutes(schedule[i])>saMinutes(now) && !(mask(d)&(1<<i))
      if(times){
        const time=document.createElement('time')
        time.dir='ltr'
        time.textContent=num(times[i])
        b.append(time)
        if(i===next)b.className='upcoming'
      }
      container.append(b)
    })
  }
  function drawCalendar(){
    const cells=Calendar.month(month)
    $('month').textContent=dateLabel(cells.find(Boolean),{month:'long',year:'numeric'})
    $('dates').replaceChildren()
    for(const name of en?['Sun','Mon','Tue','Wed','Thu','Fri','Sat']:['أحد','اثنين','ثلاثاء','أربعاء','خميس','جمعة','سبت']){
      const el=document.createElement('small')
      el.textContent=name
      $('dates').append(el)
    }
    for(const d of cells){
      if(!d){$('dates').append(document.createElement('span'));continue}
      const b=button(num(+d.slice(-2)),()=>{selected=d;drawCalendar()})
      b.disabled=d>day
      if(selected===d)b.setAttribute('aria-current','date')
      const bar=document.createElement('i')
      bar.style.width=Calendar.count(mask(d))*12+'%'
      b.append(bar)
      $('dates').append(b)
    }
    $('selected').textContent=dateLabel(selected,{day:'numeric',month:'long'})+' · '+num(Calendar.count(mask(selected)))+tr(' من ٥',' of 5')
    checklist($('checks'),selected)
    $('later').disabled=month.slice(0,6)>=compact(day).slice(0,6)
    $('earlier').disabled=month.slice(0,6)<='190001'
  }
  for(const [id,n] of [['earlier',-1],['later',1]])$(id).onclick=()=>{
    month=Calendar.shift(month,n)
    selected=Calendar.month(month).find(Boolean)
    drawCalendar()
  }
  $('today').onclick=()=>{month=compact(day);selected=day;drawCalendar()}
  const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
  const audio=$('adhan')
  let sound=false,played='',currentMinute=''
  function soundLabel(){
    $('enableSound').textContent=sound?tr('إيقاف الأذان التلقائي','Disable automatic adhan'):tr('تفعيل الأذان لهذه الجلسة','Enable adhan for this session')
    $('enableSound').setAttribute('aria-pressed',String(sound))
    $('soundInfo').textContent=tr('يعمل تلقائيًا فقط ما دامت الصفحة مفتوحة ونشطة، وقد يمنعه المتصفح. لا يعمل في الخلفية. تسجيل Jarih، بترخيص CC BY-SA 3.0.','Only plays while this page is open and active. Your browser may block playback. Recording by Jarih, CC BY-SA 3.0.')
  }
  if(audio.canPlayType('audio/ogg; codecs="vorbis"')){
    $('adhanBox').hidden=false
    if(audio.dataset.src)audio.src=audio.dataset.src
    else fetch('adhan.ogg').then(r=>{
      if(!r.ok)throw Error('Missing recording')
      return r.blob()
    }).then(data=>{audio.src=URL.createObjectURL(data)}).catch(()=>{$('adhanBox').hidden=true})
    soundLabel()
    $('enableSound').onclick=async()=>{
      if(sound){sound=false;audio.pause();soundLabel();return}
      try{
        await audio.play()
        audio.pause()
        audio.currentTime=0
        sound=true
      }catch{message(tr('تعذّر تشغيل الصوت','Audio unavailable'))}
      soundLabel()
    }
  }
  function updatePrayer(ring=false){
    const now=new Date()
    const today=Calendar.today(now)
    if(today!==day){
      if(selected===day){month=compact(today);selected=today}
      day=today
      if(active==='journal')drawCalendar()
      if(active==='learn')drawStudy()
    }
    const times=Prayers.times(city,day)
    const m=saMinutes(now)
    const next=times.findIndex(t=>minutes(t)>m)
    const time=next<0?Prayers.times(city,Calendar.today(new Date(+now+86400000)))[0]:times[next]
    const diff=minutes(time)-m+(next<0?1440:0)
    const title=prayerNames[Math.max(0,next)]
    $('nextPrayer').textContent=tr('الصلاة القادمة · ','Next prayer · ')+title
    $('nextTime').textContent=num(time)
    $('until').textContent=en?`In ${Math.floor(diff/60)} h ${diff%60} min`:`بعد ${num(Math.floor(diff/60))} س و${num(diff%60)} د`
    $('summary').textContent=`${cityNames[city]} · ${title} ${num(time)}`
    $('dateText').textContent=dateLabel(day,{day:'numeric',month:'long'})
    if(active==='pray')checklist($('times'),day,times,next)
    if(active==='journal' && selected===day)checklist($('checks'),day)
    currentMinute=day+':'+m
    if(ring && sound && played!==currentMinute && times.some(t=>minutes(t)===m) && !document.hidden){
      played=currentMinute
      audio.currentTime=0
      audio.play().catch(()=>{sound=false;soundLabel();message(tr('تعذّر تشغيل الأذان','Adhan unavailable'))})
    }
  }
  $('summary').onclick=()=>switchTab('pray')
  function tick(){
    const now=new Date()
    if(!document.hidden && currentMinute!==Calendar.today(now)+':'+saMinutes(now))updatePrayer(true)
  }
  setInterval(tick,5000)
  document.addEventListener('visibilitychange',tick)
  function drawStudy(){
    const daily=Math.floor(Date.parse(day)/86400000)%rows.length
    $('daily').querySelector('strong').textContent=label(rows[daily])
    $('daily').onclick=()=>show(daily)
    $('archive').hidden=$('review').hidden=$('lesson').hidden=!studies.length
    if(studies.length){
      const dailyIndex=Math.floor(Date.parse(day)/86400000)
      const pick=mixed[dailyIndex%mixed.length]
      $('lesson').textContent=tr('تدبّر اليوم · ','Today’s reflection · ')+pick.title
      $('lesson').onclick=()=>{setDeck('',pick.id);switchTab('discover')}
      $('archive').onclick=()=>{
        openPanel(tr('تدبّر الأيام السابقة','Past reflections'))
        for(let i=1;i<Math.min(31,mixed.length);i++){
          const date=new Date((dailyIndex-i)*86400000).toISOString().slice(0,10)
          const card=mixed[(dailyIndex-i)%mixed.length]
          item(dateLabel(date,{day:'numeric',month:'long'})+' · '+card.title,()=>{
            setDeck('',card.id)
            switchTab('discover')
          })
        }
      }
      $('review').textContent=savedCards.size?tr('راجع كلمات بطاقاتك المحفوظة','Review saved words'):tr('راجع كلمات البطاقات','Review vocabulary')
    }
    const program=programs[+$('program').value-1]
    const key=program?'plan:'+program.title:'plan'
    const done=(load(key)|0)&127
    const count=Calendar.count(done)
    $('planStatus').textContent=num(count)+tr(' من ٧',' of 7')
    $('planStatus').dataset.count=count
    $('plan').replaceChildren()
    const days=program?.days||[93,94,97,103,112,113,114].map(s=>({id:s+':1',title:tr('سورة ','Surah ')+names[s-1]}))
    days.forEach(({id,title},i)=>{
      if(en&&program)title=globalThis.EnglishNames.plans[+$('program').value-1].days[i]
      const row=document.createElement('div')
      const read=button(`${num(i+1)} · ${title}`,()=>show(byId.get(id)))
      const check=button('',()=>{save(key,done^(1<<i));drawStudy()})
      check.setAttribute('aria-label',tr('أتممت قراءة ','Completed: ')+title)
      check.setAttribute('aria-pressed',String(!!(done&(1<<i))))
      row.append(read,check)
      $('plan').append(row)
    })
    $('topics').replaceChildren()
    for(const [name,ids] of Object.entries({'الصبر':['2:153','2:155','16:127'],'الشكر':['14:7','2:152','31:12'],'الرحمة':['39:53','7:156','21:107'],'الدعاء':['2:186','40:60','25:74']})){
      $('topics').append(button(topicName(name),()=>{
        openPanel(topicName(name))
        for(const id of ids){
          const n=rows.findIndex(r=>r.id===id)
          item(label(rows[n]),()=>show(n))
        }
      }))
    }
  }
  updatePrayer()
}
async function corpus(id,path){
  if($(id))return Reader.parse($(id).textContent)
  const response=await fetch(path)
  if(!response.ok)throw Error('Missing '+path)
  return Reader.parse(await response.text())
}
const secondary=corpus('simple','simple.txt').catch(()=>[])
corpus('embedded','quran.txt').then(async rows=>{
  const extra=await Promise.race([secondary,new Promise(resolve=>setTimeout(()=>resolve([]),3000))])
  run(rows,extra)
  if(!extra.length)message(tr('الرسم الإملائي غير متاح حاليًا. البحث بالرسم العثماني فقط.','Only Uthmani script is available.'))
}).catch(()=>{
  $('verse').textContent=tr('تعذّر تحميل النص. اضغط للمحاولة مجددًا.','Unable to load the text. Tap to retry.')
  $('verse').onclick=()=>location.reload()
})
