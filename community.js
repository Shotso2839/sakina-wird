'use strict'

// Explicit preview only. No Firebase, persistence, real identity or access to saved data.
globalThis.createDiscussionDemo=name=>{
  const items=new Map()
  let serial=0
  const api={
    preview:true,user:{uid:'demo'},profile:{name},
    list(verse,sort){
      const rows=[...items.values()].filter(row=>row.verse===verse).reverse()
      if(sort==='popular')rows.sort((a,b)=>b.likes-a.likes)
      return {items:rows,total:rows.length,cursor:null}
    },
    post(verse,text,parent){
      const id=String(++serial)
      items.set(id,{id,verse,text,parent,name,uid:'demo',likes:0,createdAt:new Date()})
    },
    vote(verse,id){
      const row=items.get(id)
      if(row?.verse===verse)row.likes=1-row.likes
    },
    remove(verse,id){
      if(items.get(id)?.verse===verse)items.delete(id)
    }
  }
  return async()=>api
}

// Keep Firebase off the reading path, including its network requests.
let communityReady
async function initializeCommunity(){
  const config=globalThis.communityConfig
  const demo=config.projectId==='demo-scroll'
  if(demo&&location.hostname!=='127.0.0.1')throw Error('Local emulator only')
  const base='https://www.gstatic.com/firebasejs/13.5.1/firebase-'
  const [{initializeApp},a,f]=await Promise.all(['app','auth','firestore'].map(name=>import(base+name+'.js')))
  const app=initializeApp(config,'scroll-quran')
  const auth=a.getAuth(app)
  if(demo)a.connectAuthEmulator(auth,'http://127.0.0.1:9098',{disableWarnings:true})
  const db=f.getFirestore(app)
  if(demo)f.connectFirestoreEmulator(db,'127.0.0.1',8086)
  await auth.authStateReady()
  return {a,f,auth,db}
}

globalThis.connectCommunity=async()=>{
  if(!navigator.onLine)throw Error('Offline')
  communityReady??=initializeCommunity().catch(error=>{communityReady=null;throw error})
  const {a,f,auth,db}=await communityReady
  const user=auth.currentUser
  const uid=user?.uid
  const provider=new a.GoogleAuthProvider()
  provider.setCustomParameters({prompt:'select_account'})
  const account=user&&f.doc(db,'users',uid)
  // A colon in the document ID conflicts with Firestore's :runAggregationQuery route.
  const verseKey=verse=>verse.replace(':','-')
  const comments=verse=>f.collection(db,'verses',verseKey(verse),'comments')
  const own=()=>{
    if(!uid||auth.currentUser?.uid!==uid||!navigator.onLine)throw Error('Reconnect')
  }
  const stored=user&&(await f.getDocFromServer(account)).data()
  const valid=n=>Number.isInteger(n)&&n>=0&&n<6236
  const profile={
    name:stored?.name||'',
    blocked:(stored?.blocked||[]).filter(id=>typeof id==='string'),
    favorites:(stored?.favorites||[]).filter(valid)
  }
  async function toggleVote(ref,onlyRemove=false){
    own()
    const vote=f.doc(ref,'votes',uid)
    await f.runTransaction(db,async tx=>{
      const current=await tx.get(vote)
      const parent=await tx.get(ref)
      own()
      if(current.exists()){
        tx.delete(vote)
        if(parent.exists())tx.update(ref,{likes:f.increment(-1)})
      }else if(!onlyRemove){
        tx.set(vote,{uid})
        tx.update(ref,{likes:f.increment(1)})
      }
    })
  }
  async function removeAccount(){
    own()
    const result=await a.reauthenticateWithPopup(user,provider)
    if(result.user.uid!==uid)throw Error('Wrong account')
    for(const group of ['votes','by','comments']){
      const q=f.query(f.collectionGroup(db,group),f.where('uid','==',uid),f.limit(40))
      for(;;){
        const page=await f.getDocsFromServer(q)
        if(page.empty)break
        own()
        if(group==='votes'){
          for(const row of page.docs)await toggleVote(row.ref.parent.parent,true)
        }else{
          const batch=f.writeBatch(db)
          for(const row of page.docs)batch.delete(row.ref)
          await batch.commit()
        }
      }
    }
    own()
    await f.deleteDoc(account)
    await a.deleteUser(user)
  }
  return {
    user,profile,removeAccount,
    login:()=>a.signInWithPopup(auth,provider),
    logout:()=>a.signOut(auth),
    async saveProfile(next){
      own()
      // Merge concurrent additions from other devices without uploading other local keys.
      const data=await f.runTransaction(db,async tx=>{
        const previous=(await tx.get(account)).data()
        own()
        const favorites=[...new Set([...(previous?.favorites||[]),...next.favorites].filter(valid))]
        const value={name:next.name.trim()||'Reader',blocked:next.blocked,favorites}
        tx.set(account,value)
        return value
      })
      Object.assign(profile,data)
      return data
    },
    async list(verse,sort,cursor){
      const ref=comments(verse)
      const options=[f.orderBy(sort==='popular'?'likes':'createdAt','desc')]
      if(cursor)options.push(f.startAfter(cursor))
      const [page,count]=await Promise.all([
        f.getDocsFromServer(f.query(ref,...options,f.limit(20))),f.getCountFromServer(ref)
      ])
      const items=page.docs.map(row=>{
        const data=row.data()
        return {...data,id:row.id,createdAt:data.createdAt.toDate()}
      })
      return {items,total:count.data().count,cursor:page.size===20?page.docs[19]:null}
    },
    async post(verse,text,parent=''){
      own()
      const ref=f.doc(comments(verse))
      const batch=f.writeBatch(db)
      batch.set(f.doc(db,'limits',uid),{last:f.serverTimestamp(),verse:verseKey(verse),id:ref.id})
      batch.set(ref,{uid,name:profile.name,text:text.trim(),parent,likes:0,createdAt:f.serverTimestamp()})
      await batch.commit()
      return ref.id
    },
    vote:(verse,id)=>toggleVote(f.doc(comments(verse),id)),
    remove(verse,id){
      own()
      return f.deleteDoc(f.doc(comments(verse),id))
    },
    report(verse,id){
      own()
      return f.setDoc(f.doc(db,'reports',id,'by',uid),{uid,verse:verseKey(verse),createdAt:f.serverTimestamp()})
    }
  }
}
