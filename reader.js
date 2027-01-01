globalThis.Reader = {
  names: 'الفاتحة البقرة آل_عمران النساء المائدة الأنعام الأعراف الأنفال التوبة يونس هود يوسف الرعد إبراهيم الحجر النحل الإسراء الكهف مريم طه الأنبياء الحج المؤمنون النور الفرقان الشعراء النمل القصص العنكبوت الروم لقمان السجدة الأحزاب سبأ فاطر يس الصافات ص الزمر غافر فصلت الشورى الزخرف الدخان الجاثية الأحقاف محمد الفتح الحجرات ق الذاريات الطور النجم القمر الرحمن الواقعة الحديد المجادلة الحشر الممتحنة الصف الجمعة المنافقون التغابن الطلاق التحريم الملك القلم الحاقة المعارج نوح الجن المزمل المدثر القيامة الإنسان المرسلات النبأ النازعات عبس التكوير الانفطار المطففين الانشقاق البروج الطارق الأعلى الغاشية الفجر البلد الشمس الليل الضحى الشرح التين العلق القدر البينة الزلزلة العاديات القارعة التكاثر العصر الهمزة الفيل قريش الماعون الكوثر الكافرون النصر المسد الإخلاص الفلق الناس'.split(' ').map(n=>n.replace('_',' ')),
  parse(raw) {
    return raw.split(/\r?\n/).filter(line=>/^\d+\|\d+\|/.test(line)).map(line=>{
      const [s,v,text]=line.split('|')
      return {id:`${s}:${v}`, s:+s, v:+v, text}
    })
  },
  searchIndex(rows,alternate=[]) {
    // Keep normalization isolated from the displayed and shared text.
    const normalize=s=>s.replace(/[٠-٩]/g,d=>d.charCodeAt(0)-1632)
      .replace(/\u0640|[\u064b-\u065f]|\u0670|[\u06d6-\u06ed]/g,'')
      .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').trim().replace(/\s+/g,' ')
    const names=this.names.map(normalize)
    const starts=rows.flatMap((r,i)=>r.v===1?[i]:[])
    const texts=rows.map((r,i)=>normalize(r.text)+'\n'+normalize(alternate[i]?.text||''))
    return raw=>{
      const q=normalize(raw)
      if(!q)return starts
      const ref=q.match(/^(.+?)\s*[:： ]\s*(\d+)$/)
      if(ref || /^\d+$/.test(q)){
        const key=ref?ref[1]:q
        const s=/^\d+$/.test(key)?Number(key):names.indexOf(key)+1
        const i=starts[s-1]+(ref?Number(ref[2]):1)-1
        return rows[i]?.s===s?[i]:[]
      }
      const hits=new Set(starts.filter((_,i)=>names[i].includes(q)))
      texts.forEach((text,i)=>{if(text.includes(q))hits.add(i)})
      return [...hits]
    }
  },
  move: (i,delta)=>Math.max(0,Math.min(6235,i+delta)),
  indexFor(rows,hash,saved) {
    const i=rows.findIndex(r=>r.id===hash.slice(1))
    return i>=0 ? i : Number.isInteger(saved) && rows[saved] ? saved : 0
  },
  source(query) {
    const code=new URLSearchParams(query).get('utm_source') || ''
    return /^[a-z0-9_-]{1,24}$/.test(code) ? code : 'direct'
  }
}
