/* global tr, $, dialog, openPanel */
'use strict'
// Community discussion screen inside the existing dialog.
// Integration contract:
// globalThis.showDiscussion({verse, label, connect, favorites, merge})
;(() => {
  const MAX_TEXT = 500
  const MAX_NAME = 40
  let generation = 0

  function el(tag, cls, text) {
    const node = document.createElement(tag)
    if (cls) node.className = cls
    if (text !== undefined) node.textContent = text
    return node
  }

  function button(cls, text, action) {
    const node = el('button', cls, text)
    node.type = 'button'
    if (action) node.addEventListener('click', action)
    return node
  }

  function num(value) {
    return tr(String(value).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]), String(value))
  }

  function accountTitle() {
    return tr('حسابي', 'My account')
  }

  function verseTitle(ctx) {
    const text = typeof ctx.label === 'string' ? ctx.label.trim() : ''
    return tr('التعليقات · ', 'Comments · ') + (text || String(ctx.verse ?? ''))
  }

  function setHeading(text) {
    const heading = $('heading')
    if (heading) heading.textContent = text
    if (dialog.open) dialog.scrollTop = 0
  }

  function countText(value) {
    const n = Math.max(0, Number.isFinite(value) ? Math.trunc(value) : 0)
    if (n === 0) return tr('لا تعليقات', 'No comments')
    if (n === 1) return tr('تعليق واحد', '1 comment')
    if (n === 2) return tr('تعليقان', '2 comments')
    if (n <= 10) return tr(num(n) + ' تعليقات', n + ' comments')
    return tr(num(n) + ' تعليقًا', n + ' comments')
  }

  function formatTime(value) {
    const date = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(date.getTime())) return ''
    try {
      return new Intl.DateTimeFormat(tr('ar-SA-u-ca-gregory', 'en-GB'), {
        day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh'
      }).format(date)
    } catch {
      return date.toISOString().slice(0, 16).replace('T', ' ')
    }
  }

  function timeOf(date) {
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date.getTime() : 0
  }

  function normalizeProfile(value) {
    const blocked = []
    if (value && Array.isArray(value.blocked)) {
      for (const uid of value.blocked) {
        if (typeof uid === 'string' && uid && !blocked.includes(uid)) blocked.push(uid)
      }
    }
    const favorites = []
    if (value && Array.isArray(value.favorites)) {
      for (const n of value.favorites) {
        if (Number.isInteger(n) && n >= 0 && !favorites.includes(n)) favorites.push(n)
      }
    }
    favorites.sort((a, b) => a - b)
    return {name: value && typeof value.name === 'string' ? value.name.trim() : '', blocked, favorites}
  }

  function localFavorites(ctx) {
    try {
      const list = typeof ctx.favorites === 'function' ? ctx.favorites() : []
      const out = []
      if (Array.isArray(list)) {
        for (const n of list) if (Number.isInteger(n) && n >= 0 && !out.includes(n)) out.push(n)
      }
      return out.sort((a, b) => a - b)
    } catch {
      return []
    }
  }

  function union(left, right) {
    const out = []
    for (const n of [...left, ...right]) {
      if (Number.isInteger(n) && n >= 0 && !out.includes(n)) out.push(n)
    }
    return out.sort((a, b) => a - b)
  }

  function normalizeItem(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) return null
    const likes = typeof raw.likes === 'number' && Number.isFinite(raw.likes) ? Math.max(0, Math.trunc(raw.likes)) : 0
    let createdAt = raw.createdAt
    if (!(createdAt instanceof Date)) createdAt = new Date(createdAt)
    return {
      id: raw.id,
      uid: typeof raw.uid === 'string' ? raw.uid : '',
      name: typeof raw.name === 'string' ? raw.name : '',
      text: typeof raw.text === 'string' ? raw.text : '',
      parent: typeof raw.parent === 'string' ? raw.parent : '',
      createdAt,
      likes
    }
  }

  function safePhoto(url) {
    if (typeof url !== 'string' || !url) return ''
    try {
      const parsed = new URL(url, location.href)
      return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : ''
    } catch {
      return ''
    }
  }

  function initials(name) {
    const chars = Array.from(String(name || '').trim())
    return chars.length ? chars[0].toUpperCase() : '?'
  }

  function avatar(photoURL, name, cls, self) {
    const box = el('span', cls || 'disc-avatar')
    box.setAttribute('aria-hidden', 'true')
    box.append(el('span', 'disc-initials', initials(name)))
    const src = self ? safePhoto(photoURL) : ''
    if (src) {
      const img = document.createElement('img')
      img.className = 'disc-photo'
      img.alt = ''
      img.referrerPolicy = 'no-referrer'
      img.src = src
      img.addEventListener('error', () => img.remove())
      box.append(img)
    }
    return box
  }

  function contextAlive(ctx) {
    return ctx.id === generation && ctx.root.isConnected && dialog.open
  }

  function live(ctx, view) {
    return contextAlive(ctx) && ctx.view === view && view.isConnected
  }

  function clearAlert(view) {
    const box = view.querySelector('.disc-alert')
    if (box) {
      box.hidden = true
      box.textContent = ''
    }
  }

  function alertView(view, text) {
    const box = view.querySelector('.disc-alert')
    if (box) {
      box.textContent = text
      box.hidden = false
    }
  }

  function clearStatus(view) {
    const box = view.querySelector('.disc-status')
    if (box) {
      box.hidden = true
      box.textContent = ''
    }
  }

  function setStatus(view, text) {
    const box = view.querySelector('.disc-status')
    if (box) {
      box.textContent = text || ''
      box.hidden = !text
    }
  }

  function startBusy(ctx, view) {
    ctx.busy = true
    if (live(ctx, view)) view.setAttribute('aria-busy', 'true')
  }

  function stopBusy(ctx, view) {
    ctx.busy = false
    if (live(ctx, view)) view.removeAttribute('aria-busy')
  }

  async function act(ctx, view, failure, work) {
    if (ctx.busy || !live(ctx, view)) return
    clearAlert(view)
    clearStatus(view)
    startBusy(ctx, view)
    try {
      await work()
    } catch {
      if (live(ctx, view)) alertView(view, failure)
    } finally {
      stopBusy(ctx, view)
    }
  }

  function applyApi(ctx, api) {
    if (!api || typeof api !== 'object') throw Error('Invalid API')
    ctx.api = api
    ctx.user = api.user && typeof api.user === 'object' && typeof api.user.uid === 'string' ? api.user : null
    ctx.profile = normalizeProfile(api.profile)
  }

  async function refreshApi(ctx) {
    const api = await ctx.connect()
    if (!api || typeof api !== 'object') throw Error('Invalid API')
    return api
  }

  async function persistProfile(ctx, next) {
    if (!ctx.api || typeof ctx.api.saveProfile !== 'function') throw Error('Profile unavailable')
    const clean = normalizeProfile(next)
    const saved = await ctx.api.saveProfile({name: clean.name, blocked: clean.blocked, favorites: clean.favorites})
    ctx.profile = normalizeProfile(saved || clean)
  }

  function resetPrivateState(ctx) {
    ctx.draft = ''
    ctx.replyTo = null
    ctx.aliasDraft = ''
    ctx.reported = new Set()
    ctx.knownNames = new Map()
    ctx.sort = 'new'
  }

  function makeScreenView(ctx, screen, opts) {
    const view = el('div', 'disc-view')
    view.dataset.screen = screen
    const alert = el('div', 'disc-alert')
    alert.setAttribute('role', 'alert')
    alert.hidden = true
    if (opts && opts.alert) {
      alert.textContent = opts.alert
      alert.hidden = false
    }
    const status = el('div', 'disc-status')
    status.setAttribute('role', 'status')
    status.hidden = true
    if (opts && opts.status) {
      status.textContent = opts.status
      status.hidden = false
    }
    view.append(alert, status)
    return view
  }

  function renderLoading(ctx) {
    const view = el('div', 'disc-loading')
    view.setAttribute('role', 'status')
    view.textContent = tr('جارٍ التحميل…', 'Loading…')
    ctx.view = view
    ctx.root.replaceChildren(view)
  }

  function renderFatal(ctx, message, canRetry = true) {
    const view = el('div', 'disc-fatal')
    view.setAttribute('role', 'alert')
    view.append(el('p', 'disc-error-text', message || tr('تعذّر الاتصال. تحقق من اتصالك ثم أعد المحاولة.', 'Could not connect. Check your connection and try again.')))
    if (canRetry && typeof ctx.connect === 'function') {
      view.append(button('disc-retry disc-btn disc-primary', tr('إعادة المحاولة', 'Try again'), () => {
        globalThis.showDiscussion({verse: ctx.verse, label: ctx.label, connect: ctx.connect, favorites: ctx.favorites, merge: ctx.merge})
      }))
    }
    ctx.view = view
    ctx.root.replaceChildren(view)
  }

  function renderAuth(ctx, view) {
    const slot = view.querySelector('.disc-auth-slot')
    if (!slot) return
    if (ctx.api.preview) {
      slot.replaceChildren(el('div', 'disc-status disc-demo', tr(
        'تجربة خاصة بك. لا تُرسل تعليقاتك إلى أحد وتختفي عند تحديث الصفحة.',
        'Demo · Only you can see these comments. Reloading clears them.')))
      return
    }
    const bar = el('div', 'disc-auth')
    if (ctx.user) {
      const who = el('span', 'disc-who')
      who.append(avatar(ctx.user.photoURL, ctx.profile.name, 'disc-avatar disc-avatar-sm', true))
      const alias = el('span', 'disc-alias', ctx.profile.name || tr('بلا اسم', 'No alias'))
      alias.dir = 'auto'
      who.append(alias)
      bar.append(who)
      bar.append(button('disc-account-link disc-link', tr('الحساب', 'Account'), () => {
        if (ctx.busy || !live(ctx, view)) return
        renderAccount(ctx)
      }))
    } else {
      bar.append(el('span', 'disc-who disc-guest', tr('زائر', 'Guest')))
      bar.append(button('disc-login disc-btn disc-primary', tr('تسجيل الدخول بـ Google', 'Sign in with Google'), () => authenticate(ctx, view, 'login')))
      bar.append(button('disc-account-link disc-link', tr('الحساب', 'Account'), () => {
        if (ctx.busy || !live(ctx, view)) return
        renderAccount(ctx)
      }))
    }
    slot.replaceChildren(bar)
  }

  function renderComposer(ctx, view) {
    const slot = view.querySelector('.disc-composer-slot')
    if (!slot) return
    if (!ctx.user) {
      slot.replaceChildren(el('p', 'disc-note disc-guest-note', tr('سجّل الدخول للتعليق والإعجاب والإبلاغ.', 'Sign in to comment, like and report.')))
      return
    }
    if (!ctx.profile.name) {
      const box = el('div', 'disc-alias-box')
      box.append(el('p', 'disc-hint', tr('اختر اسمًا مستعارًا للنشر. لا يظهر اسم Google أو صورتك للآخرين.', 'Choose a pseudonym to post. Your Google name and photo stay private.')))
      const row = el('div', 'disc-row')
      const input = el('input', 'disc-alias-input')
      input.type = 'text'
      input.maxLength = MAX_NAME
      input.dir = 'auto'
      input.autocomplete = 'nickname'
      input.placeholder = tr('الاسم المستعار', 'Pseudonym')
      input.setAttribute('aria-label', tr('الاسم المستعار', 'Pseudonym'))
      input.value = ctx.aliasDraft
      input.addEventListener('input', () => { ctx.aliasDraft = input.value })
      const save = button('disc-alias-save disc-btn disc-primary', tr('حفظ الاسم', 'Save alias'), () => {
        act(ctx, view, tr('تعذّر حفظ الاسم. حاول مجددًا.', 'Could not save the alias. Try again.'), async () => {
          const name = input.value.trim()
          if (!name) {
            alertView(view, tr('أدخل اسمًا مستعارًا.', 'Enter a pseudonym.'))
            return
          }
          if (name.length > MAX_NAME) {
            alertView(view, tr('الاسم المستعار طويل جدًا.', 'The pseudonym is too long.'))
            return
          }
          await persistProfile(ctx, {...ctx.profile, name})
          ctx.aliasDraft = ''
          if (!live(ctx, view)) return
          renderAuth(ctx, view)
          renderComposer(ctx, view)
          setStatus(view, tr('حُفظ الاسم المستعار.', 'Alias saved.'))
          const next = view.querySelector('.disc-input')
          if (next) next.focus()
        })
      })
      row.append(input, save)
      box.append(row)
      slot.replaceChildren(box)
      return
    }
    const box = el('div', 'disc-composer')
    if (ctx.replyTo) {
      const banner = el('div', 'disc-replying')
      banner.append(el('span', 'disc-replying-text', tr('ردًا على ', 'Replying to ') + ctx.replyTo.name))
      banner.append(button('disc-cancel-reply disc-link', tr('إلغاء', 'Cancel'), () => {
        if (ctx.busy || !live(ctx, view)) return
        ctx.replyTo = null
        renderComposer(ctx, view)
        const next = view.querySelector('.disc-input')
        if (next) next.focus()
      }))
      box.append(banner)
    }
    const input = el('textarea', 'disc-input')
    input.rows = 3
    input.maxLength = MAX_TEXT
    input.dir = 'auto'
    input.placeholder = ctx.api.preview ? tr('اكتب تعليقًا تجريبيًا…','Try a comment…') : tr('اكتب تعليقًا عامًا…', 'Write a public comment…')
    if (!ctx.api.preview) box.append(el('small','disc-hint',tr('آراء القرّاء وليست تفسيرًا. انتظر ١٠ ثوانٍ بين التعليقات.', 'Reader opinions, not tafsir. Allow 10 seconds between posts.')))
    input.setAttribute('aria-label', tr('تعليق', 'Comment'))
    input.value = ctx.draft
    input.addEventListener('input', () => { ctx.draft = input.value })
    const send = button('disc-send disc-btn disc-primary', ctx.replyTo ? tr('رد', 'Reply') : tr('نشر', 'Post'), () => {
      act(ctx, view, tr('تعذّر نشر التعليق. حاول مجددًا.', 'Could not post the comment. Try again.'), async () => {
        const text = ctx.draft.trim()
        if (!text) {
          alertView(view, tr('اكتب نصًا أولًا.', 'Write something first.'))
          return
        }
        if (text.length > MAX_TEXT) {
          alertView(view, tr('التعليق طويل جدًا.', 'The comment is too long.'))
          return
        }
        const parent = ctx.replyTo ? ctx.replyTo.id : ''
        await ctx.api.post(ctx.verse, text, parent)
        ctx.draft = ''
        ctx.replyTo = null
        ctx.aliasDraft = ''
        ctx.sort = 'new'
        if (!live(ctx, view)) return
        updateSortControls(view, ctx.sort)
        renderComposer(ctx, view)
        setStatus(view, parent ? tr('أُرسل الرد.', 'Reply posted.') : tr('نُشر التعليق.', 'Comment posted.'))
        await loadFirst(ctx, view)
      })
    })
    const row = el('div', 'disc-row disc-compose-row')
    row.append(send)
    box.append(input, row)
    slot.replaceChildren(box)
  }

  function buildSortBar(ctx, view) {
    const bar = el('div', 'disc-bar')
    const sort = el('div', 'disc-sort')
    sort.setAttribute('role', 'group')
    sort.setAttribute('aria-label', tr('ترتيب التعليقات', 'Sort comments'))
    for (const [key, arabic, english] of [['new', 'الأحدث', 'New'], ['popular', 'الأكثر إعجابًا', 'Popular']]) {
      const item = button('disc-sort-' + key, tr(arabic, english), () => {
        if (ctx.busy || ctx.sort === key || !live(ctx, view)) return
        ctx.sort = key
        updateSortControls(view, key)
        clearAlert(view)
        clearStatus(view)
        loadFirst(ctx, view)
      })
      item.dataset.sort = key
      item.setAttribute('aria-pressed', String(ctx.sort === key))
      sort.append(item)
    }
    bar.append(sort, el('span', 'disc-count'))
    return bar
  }

  function updateSortControls(view, sort) {
    for (const item of view.querySelectorAll('.disc-sort button')) {
      item.setAttribute('aria-pressed', String(item.dataset.sort === sort))
    }
  }

  function updateCount(ctx, view) {
    const box = view.querySelector('.disc-count')
    if (!box) return
    const list = ctx.list
    if (!list || list.error || (list.loading && !list.loaded)) {
      box.textContent = ''
      return
    }
    box.textContent = countText(list.total)
  }

  function fetchPage(ctx, view, list, cursor, append) {
    return (async () => {
      if (ctx.list !== list || !live(ctx, view)) return
      try {
        const res = await ctx.api.list(ctx.verse, ctx.sort, cursor)
        if (ctx.list !== list || !live(ctx, view)) return
        const rawItems = res && Array.isArray(res.items) ? res.items : []
        if (!append) {
          list.items = []
          list.byId = new Map()
        }
        for (const raw of rawItems) {
          const item = normalizeItem(raw)
          if (!item || list.byId.has(item.id)) continue
          list.items.push(item)
          list.byId.set(item.id, item)
        }
        const total = res && typeof res.total === 'number' && Number.isFinite(res.total)
          ? Math.max(0, Math.trunc(res.total))
          : list.items.length
        list.total = total
        list.cursor = res && res.cursor !== null && typeof res.cursor !== 'undefined' ? res.cursor : null
        list.loading = false
        list.loaded = true
        list.error = false
        list.moreError = false
        renderList(ctx, view)
      } catch {
        if (ctx.list !== list || !live(ctx, view)) return
        list.loading = false
        if (append && list.loaded) {
          list.moreError = true
          renderList(ctx, view)
          alertView(view, tr('تعذّر تحميل المزيد. حاول مجددًا.', 'Could not load more. Try again.'))
        } else {
          list.error = true
          list.loaded = false
          renderList(ctx, view)
        }
      }
    })()
  }

  function loadFirst(ctx, view) {
    const list = {items: [], byId: new Map(), cursor: null, total: 0, loading: true, loaded: false, error: false, moreError: false}
    ctx.list = list
    renderList(ctx, view)
    return fetchPage(ctx, view, list, null, false)
  }

  function loadMore(ctx, view, list) {
    if (ctx.busy || ctx.list !== list || !live(ctx, view) || list.loading || !list.loaded || list.cursor === null) return
    clearAlert(view)
    clearStatus(view)
    list.loading = true
    list.moreError = false
    renderList(ctx, view)
    return fetchPage(ctx, view, list, list.cursor, true)
  }

  function buildComment(ctx, view, item, depth, orphan) {
    const own = !!(ctx.user && item.uid === ctx.user.uid)
    const name = item.name || tr('مستخدم', 'User')
    const card = el('div', 'disc-item')
    if (item.parent) card.classList.add('disc-reply')
    card.dataset.id = item.id
    card.dataset.uid = item.uid
    card.dataset.depth = String(depth)
    if (item.parent) card.dataset.parent = item.parent
    card.append(avatar(own && ctx.user ? ctx.user.photoURL : '', name,
      'disc-avatar' + (depth > 0 ? ' disc-avatar-sm' : ''), own && !!ctx.user))
    const body = el('div', 'disc-body')
    const head = el('div', 'disc-head')
    const nameEl = el('span', 'disc-name', name)
    nameEl.dir = 'auto'
    head.append(nameEl)
    if (own) head.append(el('span', 'disc-badge', tr('أنت', 'You')))
    if (orphan) head.append(el('span', 'disc-reply-tag', tr('رد', 'Reply')))
    const timeText = formatTime(item.createdAt)
    if (timeText) {
      const time = document.createElement('time')
      time.className = 'disc-time'
      time.dateTime = item.createdAt instanceof Date && !Number.isNaN(item.createdAt.getTime()) ? item.createdAt.toISOString() : ''
      time.textContent = timeText
      head.append(time)
    }
    body.append(head)
    const text = el('p', 'disc-text', item.text)
    text.dir = 'auto'
    body.append(text)
    const actions = el('div', 'disc-actions')
    const likeLabel = tr('إعجاب', 'Like')
    const likesText = '♥ ' + num(item.likes)
    if (ctx.user) {
      const vote = button('disc-vote', '', () => {
        act(ctx, view, tr('تعذّر تحديث الإعجاب.', 'Could not update the like.'), async () => {
          await ctx.api.vote(ctx.verse, item.id)
          if (!live(ctx, view)) return
          await loadFirst(ctx, view)
        })
      })
      vote.setAttribute('aria-label', likeLabel + ' · ' + num(item.likes))
      vote.append(el('span', 'disc-likes', likesText))
      actions.append(vote)
      actions.append(button('disc-reply-btn', tr('رد', 'Reply'), () => {
        if (ctx.busy || !live(ctx, view)) return
        ctx.replyTo = {id: item.parent || item.id, uid: item.uid, name}
        renderComposer(ctx, view)
        const next = view.querySelector('.disc-input')
        if (next) next.focus()
      }))
      if (!own) {
        const reported = ctx.reported.has(item.id)
        const report = button('disc-report', reported ? tr('تم الإبلاغ', 'Reported') : tr('إبلاغ', 'Report'), () => {
          act(ctx, view, tr('تعذّر إرسال البلاغ. حاول مجددًا.', 'Could not send the report. Try again.'), async () => {
            await ctx.api.report(ctx.verse, item.id)
            ctx.reported.add(item.id)
            if (!live(ctx, view)) return
            renderList(ctx, view)
            setStatus(view, tr('أُرسل البلاغ.', 'Report sent.'))
          })
        })
        if (reported) report.disabled = true
        actions.append(report)
        actions.append(button('disc-block', tr('حظر', 'Block'), () => {
          act(ctx, view, tr('تعذّر حظر الحساب.', 'Could not block the account.'), async () => {
            if (!item.uid) throw Error('Missing author')
            const blocked = ctx.profile.blocked.includes(item.uid) ? ctx.profile.blocked : [...ctx.profile.blocked, item.uid]
            await persistProfile(ctx, {...ctx.profile, blocked})
            if (!live(ctx, view)) return
            if (ctx.replyTo && ctx.replyTo.uid === item.uid) {
              ctx.replyTo = null
              renderComposer(ctx, view)
            }
            renderList(ctx, view)
            setStatus(view, tr('حُظر الحساب. يمكنك إلغاء الحظر من الحساب.', 'Account blocked. You can unblock it in Account.'))
          })
        }))
      } else {
        actions.append(button('disc-remove', tr('حذف', 'Delete'), () => {
          act(ctx, view, tr('تعذّر حذف التعليق.', 'Could not delete the comment.'), async () => {
            await ctx.api.remove(ctx.verse, item.id)
            if (ctx.replyTo && ctx.replyTo.id === item.id) ctx.replyTo = null
            if (!live(ctx, view)) return
            renderComposer(ctx, view)
            setStatus(view, tr('حُذف التعليق.', 'Comment deleted.'))
            await loadFirst(ctx, view)
          })
        }))
      }
    } else {
      actions.append(el('span', 'disc-likes', likesText))
    }
    body.append(actions)
    card.append(body)
    return card
  }

  function renderList(ctx, view) {
    if (!live(ctx, view)) return
    const box = view.querySelector('.disc-list')
    if (!box) return
    const list = ctx.list
    updateCount(ctx, view)
    if (!list || (list.loading && !list.loaded)) {
      box.replaceChildren(el('p', 'disc-list-loading', tr('جارٍ تحميل التعليقات…', 'Loading comments…')))
      return
    }
    if (list.error) {
      const fail = el('div', 'disc-list-error')
      fail.append(el('p', 'disc-hint', tr('تعذّر تحميل التعليقات.', 'Could not load comments.')))
      fail.append(button('disc-retry-list disc-btn', tr('إعادة المحاولة', 'Try again'), () => {
        if (ctx.busy || !live(ctx, view)) return
        clearAlert(view)
        clearStatus(view)
        loadFirst(ctx, view)
      }))
      box.replaceChildren(fail)
      return
    }
    for (const item of list.items) {
      if (item.uid && item.name) ctx.knownNames.set(item.uid, item.name)
    }
    const blocked = new Set(ctx.profile.blocked)
    const hidden = new Set()
    for (const item of list.items) if (blocked.has(item.uid)) hidden.add(item.id)
    let grew = true
    while (grew) {
      grew = false
      for (const item of list.items) {
        if (item.parent && hidden.has(item.parent) && !hidden.has(item.id)) {
          hidden.add(item.id)
          grew = true
        }
      }
    }
    const visible = new Map()
    for (const item of list.items) if (!hidden.has(item.id)) visible.set(item.id, item)
    const children = new Map()
    for (const item of list.items) {
      if (hidden.has(item.id) || !item.parent || item.parent === item.id || !visible.has(item.parent)) continue
      if (!children.has(item.parent)) children.set(item.parent, [])
      children.get(item.parent).push(item)
    }
    for (const rows of children.values()) {
      rows.sort((a, b) => timeOf(a.createdAt) - timeOf(b.createdAt) || (a.id < b.id ? -1 : 1))
    }
    const nodes = []
    const seen = new Set()
    const renderNode = (item, depth) => {
      if (seen.has(item.id) || depth > 6) return
      seen.add(item.id)
      const orphan = !!item.parent && !visible.has(item.parent)
      nodes.push(buildComment(ctx, view, item, depth, orphan))
      for (const child of children.get(item.id) || []) renderNode(child, depth + 1)
    }
    for (const item of list.items) {
      if (hidden.has(item.id) || seen.has(item.id)) continue
      if (item.parent && item.parent !== item.id && visible.has(item.parent)) continue
      renderNode(item, item.parent ? 1 : 0)
    }
    for (const item of list.items) {
      if (hidden.has(item.id) || seen.has(item.id)) continue
      renderNode(item, item.parent ? 1 : 0)
    }
    const frag = []
    if (list.items.length === 0) {
      frag.push(el('p', 'disc-empty', ctx.user
        ? tr('لا تعليقات بعد. ابدأ النقاش.', 'No comments yet. Start the discussion.')
        : tr('لا تعليقات بعد. سجّل الدخول لبدء النقاش.', 'No comments yet. Sign in to start the discussion.')))
    } else if (visible.size === 0) {
      frag.push(el('p', 'disc-empty', tr('كل التعليقات من حسابات محظورة.', 'All comments are from blocked accounts.')))
    } else {
      frag.push(...nodes)
    }
    if (list.cursor !== null) {
      const more = button('disc-more disc-btn', list.loading
        ? tr('جارٍ التحميل…', 'Loading…')
        : list.moreError ? tr('إعادة المحاولة', 'Try again') : tr('عرض المزيد', 'Show more'),
      () => loadMore(ctx, view, list))
      more.disabled = list.loading
      frag.push(more)
    }
    box.replaceChildren(...frag)
  }

  async function renderVerse(ctx, opts = {}) {
    const view = makeScreenView(ctx, 'verse', opts)
    const authSlot = el('div', 'disc-auth-slot')
    const composerSlot = el('div', 'disc-composer-slot')
    const sortBar = buildSortBar(ctx, view)
    const listBox = el('div', 'disc-list')
    view.append(authSlot, composerSlot, sortBar, listBox)
    ctx.screenName = 'verse'
    ctx.root.dataset.screen = 'verse'
    setHeading(verseTitle(ctx))
    ctx.root.replaceChildren(view)
    ctx.view = view
    renderAuth(ctx, view)
    renderComposer(ctx, view)
    await loadFirst(ctx, view)
  }

  function showVerse(ctx, opts) {
    renderVerse(ctx, opts).catch(() => {
      if (contextAlive(ctx)) renderFatal(ctx, tr('تعذّر تحميل التعليقات.', 'Could not load comments.'))
    })
  }

  async function authenticate(ctx, view, kind) {
    if (ctx.busy || !live(ctx, view)) return
    clearAlert(view)
    clearStatus(view)
    startBusy(ctx, view)
    try {
      if (kind === 'login') await ctx.api.login()
      else await ctx.api.logout()
    } catch {
      stopBusy(ctx, view)
      if (live(ctx, view)) alertView(view, kind === 'login'
        ? tr('تعذّر تسجيل الدخول. حاول مجددًا.', 'Could not sign in. Try again.')
        : tr('تعذّر تسجيل الخروج. حاول مجددًا.', 'Could not sign out. Try again.'))
      return
    }
    let fresh
    try {
      fresh = await refreshApi(ctx)
    } catch {
      stopBusy(ctx, view)
      if (live(ctx, view)) renderFatal(ctx)
      return
    }
    stopBusy(ctx, view)
    if (!contextAlive(ctx)) return
    applyApi(ctx, fresh)
    if (kind === 'logout') resetPrivateState(ctx)
    const status = kind === 'login' ? tr('تم تسجيل الدخول.', 'Signed in.') : tr('تم تسجيل الخروج.', 'Signed out.')
    if (ctx.screenName === 'account') renderAccount(ctx, {status})
    else showVerse(ctx, {status})
  }

  async function deleteAccount(ctx, view) {
    if (ctx.busy || !live(ctx, view)) return
    clearAlert(view)
    clearStatus(view)
    startBusy(ctx, view)
    try {
      await ctx.api.removeAccount()
    } catch {
      stopBusy(ctx, view)
      if (live(ctx, view)) alertView(view, tr('تعذّر حذف الحساب. حاول مجددًا.', 'Could not delete the account. Try again.'))
      return
    }
    let fresh
    try {
      fresh = await refreshApi(ctx)
    } catch {
      stopBusy(ctx, view)
      if (live(ctx, view)) renderFatal(ctx)
      return
    }
    stopBusy(ctx, view)
    if (!contextAlive(ctx)) return
    applyApi(ctx, fresh)
    resetPrivateState(ctx)
    renderAccount(ctx, {status: tr('تم حذف الحساب.', 'Account deleted.')})
  }

  function renderAccount(ctx, opts = {}) {
    const view = makeScreenView(ctx, 'account', opts)
    ctx.screenName = 'account'
    ctx.root.dataset.screen = 'account'
    setHeading(accountTitle())
    if (ctx.verse) {
      view.append(button('disc-back disc-link', tr('العودة إلى التعليقات', 'Back to comments'), () => {
        if (ctx.busy || !live(ctx, view)) return
        showVerse(ctx)
      }))
    }
    if (!ctx.user) {
      const profile = el('div', 'disc-profile')
      profile.append(avatar('', tr('زائر', 'Guest'), 'disc-avatar disc-avatar-lg', false))
      const info = el('div', 'disc-identity')
      info.append(el('strong', 'disc-alias-display', tr('زائر', 'Guest')))
      info.append(el('p', 'disc-hint', tr('سجّل الدخول بـ Google للتعليق والإعجاب ومزامنة المفضلة. يبقى اسمك المستعار هو الظاهر للآخرين.', 'Sign in with Google to comment, like and sync favorites. Only your pseudonym is shown to others.')))
      info.append(button('disc-login disc-btn disc-primary', tr('تسجيل الدخول بـ Google', 'Sign in with Google'), () => authenticate(ctx, view, 'login')))
      profile.append(info)
      view.append(profile)
      const fav = el('section', 'disc-section disc-fav-section')
      fav.append(el('h3', '', tr('المفضلة', 'Favorites')))
      const local = localFavorites(ctx)
      const counts = el('div', 'disc-fav-counts')
      counts.append(el('span', 'disc-fav-local', tr('على هذا الجهاز: ', 'On this device: ') + num(local.length)))
      fav.append(counts)
      fav.append(el('p', 'disc-hint', tr('تبقى المفضلة على هذا الجهاز حتى تسجّل الدخول وتدمجها مع حسابك.', 'Favorites stay on this device until you sign in and merge them with your account.')))
      view.append(fav)
      ctx.view = view
      ctx.root.replaceChildren(view)
      return
    }
    const profile = el('div', 'disc-profile')
    profile.append(avatar(ctx.user.photoURL, ctx.profile.name, 'disc-avatar disc-avatar-lg', true))
    const info = el('div', 'disc-identity')
    const aliasDisplay = el('strong', 'disc-alias-display', ctx.profile.name || tr('بلا اسم', 'No alias'))
    aliasDisplay.dir = 'auto'
    info.append(aliasDisplay)
    profile.append(info)
    view.append(profile)

    const nameSection = el('section', 'disc-section disc-name-section')
    nameSection.append(el('h3', '', tr('الاسم المستعار', 'Pseudonym')))
    nameSection.append(el('p', 'disc-hint', tr('يظهر هذا الاسم مع تعليقاتك.', 'This name appears with your comments.')))
    const nameRow = el('div', 'disc-row')
    const nameInput = el('input', 'disc-account-name')
    nameInput.type = 'text'
    nameInput.maxLength = MAX_NAME
    nameInput.dir = 'auto'
    nameInput.autocomplete = 'nickname'
    nameInput.value = ctx.profile.name
    nameInput.placeholder = tr('الاسم المستعار', 'Pseudonym')
    nameInput.setAttribute('aria-label', tr('الاسم المستعار', 'Pseudonym'))
    nameRow.append(nameInput, button('disc-save-name disc-btn disc-primary', tr('حفظ الاسم', 'Save alias'), () => {
      act(ctx, view, tr('تعذّر حفظ الاسم. حاول مجددًا.', 'Could not save the alias. Try again.'), async () => {
        const name = nameInput.value.trim()
        if (!name) {
          alertView(view, tr('أدخل اسمًا مستعارًا.', 'Enter a pseudonym.'))
          return
        }
        if (name.length > MAX_NAME) {
          alertView(view, tr('الاسم المستعار طويل جدًا.', 'The pseudonym is too long.'))
          return
        }
        await persistProfile(ctx, {...ctx.profile, name})
        if (!live(ctx, view)) return
        ctx.aliasDraft = ''
        renderAccount(ctx, {status: tr('حُفظ الاسم المستعار.', 'Alias saved.')})
      })
    }))
    nameSection.append(nameRow)
    view.append(nameSection)

    const favSection = el('section', 'disc-section disc-fav-section')
    favSection.append(el('h3', '', tr('المفضلة', 'Favorites')))
    const local = localFavorites(ctx)
    const counts = el('div', 'disc-fav-counts')
    counts.append(el('span', 'disc-fav-local', tr('على هذا الجهاز: ', 'On this device: ') + num(local.length)))
    counts.append(el('span', 'disc-fav-server', tr('في الحساب: ', 'In account: ') + num(ctx.profile.favorites.length)))
    favSection.append(counts)
    favSection.append(el('p', 'disc-hint', tr('الدمج يضيف مفضلة الحساب إلى هذا الجهاز ويرفع مفضلة الجهاز إلى الحساب.', 'Merging adds account favorites to this device and uploads device favorites to the account.')))
    favSection.append(button('disc-fav-merge disc-btn', tr('دمج المفضلة', 'Merge favorites'), () => {
      act(ctx, view, tr('تعذّر دمج المفضلة. حاول مجددًا.', 'Could not merge favorites. Try again.'), async () => {
        const localNow = localFavorites(ctx)
        const serverNow = [...ctx.profile.favorites]
        const merged = union(localNow, serverNow)
        await persistProfile(ctx, {...ctx.profile, favorites: merged})
        let ok = true
        try {
          const incoming = union(serverNow, ctx.profile.favorites.filter(n => !localNow.includes(n)))
          if (typeof ctx.merge === 'function') ok = ctx.merge(incoming) !== false
        } catch {
          ok = false
        }
        if (!live(ctx, view)) return
        if (!ok) {
          renderAccount(ctx, {alert: tr('حُفظت المفضلة في الحساب، لكن تعذّر الحفظ على هذا الجهاز.', 'Favorites were saved to the account, but could not be saved on this device.')})
          return
        }
        renderAccount(ctx, {status: tr('دُمجت المفضلة.', 'Favorites merged.')})
      })
    }))
    view.append(favSection)

    const blockedSection = el('section', 'disc-section disc-blocked-section')
    blockedSection.append(el('h3', '', tr('الحسابات المحظورة', 'Blocked accounts')))
    if (!ctx.profile.blocked.length) {
      blockedSection.append(el('p', 'disc-hint disc-blocked-empty', tr('لا حسابات محظورة.', 'No blocked accounts.')))
    } else {
      const listEl = el('div', 'disc-blocked-list')
      for (const uid of ctx.profile.blocked) {
        const row = el('div', 'disc-blocked-row')
        row.dataset.uid = uid
        const who = el('div', 'disc-blocked-who')
        const nameEl = el('span', 'disc-blocked-name', ctx.knownNames.get(uid) || tr('مستخدم', 'User'))
        nameEl.dir = 'auto'
        who.append(nameEl)
        const code = el('small', 'disc-uid', uid.length > 10 ? uid.slice(0, 8) + '…' : uid)
        code.dir = 'ltr'
        who.append(code)
        row.append(who)
        row.append(button('disc-unblock disc-btn', tr('إلغاء الحظر', 'Unblock'), () => {
          act(ctx, view, tr('تعذّر إلغاء الحظر. حاول مجددًا.', 'Could not unblock the account. Try again.'), async () => {
            const blocked = ctx.profile.blocked.filter(id => id !== uid)
            await persistProfile(ctx, {...ctx.profile, blocked})
            if (!live(ctx, view)) return
            renderAccount(ctx, {status: tr('أُلغي الحظر.', 'Account unblocked.')})
          })
        }))
        listEl.append(row)
      }
      blockedSection.append(listEl)
    }
    view.append(blockedSection)

    view.append(button('disc-logout disc-btn', tr('تسجيل الخروج', 'Sign out'), () => authenticate(ctx, view, 'logout')))

    const danger = el('section', 'disc-section disc-danger')
    danger.append(el('h3', '', tr('حذف الحساب', 'Delete account')))
    danger.append(el('p', 'disc-hint', tr('يحذف الحساب وتعليقاتك وتقييماتك نهائيًا. لا يمكن التراجع.', 'Permanently deletes your account, comments and votes. This cannot be undone.')))
    const confirm = el('div', 'disc-confirm')
    confirm.hidden = true
    const removeBtn = button('disc-remove-account disc-btn disc-danger-btn', tr('حذف الحساب', 'Delete account'), () => {
      if (ctx.busy || !live(ctx, view)) return
      confirm.hidden = false
      removeBtn.hidden = true
    })
    confirm.append(el('p', 'disc-confirm-text', tr('حذف الحساب وكل تعليقاتك نهائيًا؟', 'Permanently delete your account and all your comments?')))
    const confirmRow = el('div', 'disc-row')
    confirmRow.append(button('disc-confirm-delete disc-btn disc-danger-btn', tr('حذف نهائي', 'Delete permanently'), () => {
      deleteAccount(ctx, view)
    }))
    confirmRow.append(button('disc-cancel-delete disc-btn', tr('إلغاء', 'Cancel'), () => {
      if (ctx.busy || !live(ctx, view)) return
      confirm.hidden = true
      removeBtn.hidden = false
    }))
    confirm.append(confirmRow)
    danger.append(removeBtn, confirm)
    view.append(danger)
    ctx.view = view
    ctx.root.replaceChildren(view)
  }

  globalThis.showDiscussion = async options => {
    const id = ++generation
    const opts = options && typeof options === 'object' ? options : {}
    const verse = opts.verse === undefined ? null : opts.verse
    const isAccount = verse === null
    try {
      openPanel(isAccount ? accountTitle() : verseTitle({verse, label: opts.label}))
    } catch {
      return
    }
    const root = el('div', 'disc')
    root.dataset.screen = isAccount ? 'account' : 'verse'
    $('panel').append(root)
    const ctx = {
      id, root, view: null,
      verse,
      label: opts.label,
      connect: opts.connect,
      favorites: opts.favorites,
      merge: opts.merge,
      api: null, user: null, profile: normalizeProfile(),
      sort: 'new', list: null,
      draft: '', replyTo: null, aliasDraft: '',
      reported: new Set(), knownNames: new Map(),
      busy: false, screenName: isAccount ? 'account' : 'verse'
    }
    renderLoading(ctx)
    if (typeof opts.connect !== 'function') {
      renderFatal(ctx, tr('تعذّر فتح النقاش. أعد المحاولة لاحقًا.', 'Could not open the discussion. Try again later.'))
      return
    }
    if (!isAccount && (typeof verse !== 'string' || !verse)) {
      renderFatal(ctx, tr('رابط الآية غير صالح.', 'Invalid verse link.'), false)
      return
    }
    try {
      const api = await opts.connect()
      if (!contextAlive(ctx)) return
      applyApi(ctx, api)
      if (!contextAlive(ctx)) return
      if (isAccount) renderAccount(ctx)
      else await renderVerse(ctx)
    } catch {
      if (contextAlive(ctx)) renderFatal(ctx)
    }
  }
})()
