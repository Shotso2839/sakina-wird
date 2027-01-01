'use strict'
// The URL is scoped to this preview. Only an explicit menu choice persists.
const devParam=new URLSearchParams(location.search).get('dev')
const enabled=devParam===null?storedEnglish():devParam==='en'
function storedEnglish(){
  try{return localStorage.getItem('devLanguage')==='en'}catch{return false}
}
globalThis.toggleLanguage=()=>{
  const url=new URL(location.href)
  if(enabled)url.searchParams.delete('dev')
  else url.searchParams.set('dev','en')
  try{
    if(enabled)localStorage.removeItem('devLanguage')
    else localStorage.setItem('devLanguage','en')
  }catch{if(enabled)url.searchParams.set('dev','ar')}
  location.replace(url.href)
}
if(enabled&&globalThis.EnglishNames&&globalThis.EnglishStudies){
  document.documentElement.lang='en'
  document.documentElement.dir='ltr'
  document.title='Scroll the Quran · English preview'
  const copy={
    'تصفّح القرآن':'Scroll the Quran','السور':'Surahs','كل المواضيع':'All topics','للتدبّر':'Reflect',
    'استكشف الآية':'Explore verse','اسحب لأعلى للبطاقة التالية':'Swipe up for the next card',
    'تفسير الآية':'Study verse','صلوات اليوم':"Today's prayers",'الأذان':'Adhan','اليوم':'Today',
    'آية اليوم':'Verse of the day','اقرأ الآن ←':'Read now →','تدبّر الأيام السابقة':'Past reflections',
    'خطط القراءة':'Reading plans','سبع سور قصيرة':'Seven short surahs','استكشف حسب الموضوع':'Browse by topic',
    'اكتشف':'Discover','القرآن':'Quran','الصلاة':'Prayer','التقويم':'Calendar','تعلّم':'Learn',
    'اضغط على الصلاة لتسجيلها في تقويمك. المواقيت تقديرية بتوقيت السعودية حسب طريقة أم القرى. راجع تقويم مسجدك المحلي.':'Tap a prayer to log it. Times are estimates for Saudi Arabia using the Umm al-Qura method. Check your local mosque’s timetable.',
    'سجلّك خاص بك، يُحفظ على هذا الجهاز فقط. يبدأ اليوم عند منتصف الليل بتوقيت السعودية.':'Your log stays on this device. Each day starts at midnight in Saudi Arabia.',
    'اختر يومًا للقراءة، ثم سجّل إتمامك هنا.':'Choose a day to read, then mark it complete here.',
    'الإعدادات':'Settings','الوضع الليلي':'Dark mode','مكتبتي':'Library','المفضلة':'Favorites',
    'اختر موضوعًا':'Filter by topic','حفظ البطاقة':'Save card','ملاحظة خاصة':'Private note',
    'مشاركة الآية':'Share verse','البطاقة السابقة':'Previous card','البطاقة التالية':'Next card',
    'آية عشوائية':'Random verse','ضع علامة':'Bookmark','إعجاب':'Like','مشاركة':'Share',
    'السابق':'Previous','التالي':'Next','المدينة':'City','الشهر السابق':'Previous month',
    'الشهر التالي':'Next month','اختر خطة القراءة':'Choose a reading plan','إغلاق':'Close'
  }
  // Only visit the initial UI, before loading verses or user notes.
  for(const el of document.querySelectorAll('main, main *, #close')){
    if(el.hasAttribute('aria-label')){
      const label=copy[el.getAttribute('aria-label')]
      if(label)el.setAttribute('aria-label',label)
    }
    for(const node of el.childNodes){
      if(node.nodeType!==3)continue
      const label=copy[node.data.trim()]
      if(label)node.data=label
    }
  }
  document.getElementById('earlier').textContent='❮'
  document.getElementById('later').textContent='❯'
}
