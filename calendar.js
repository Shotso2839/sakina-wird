(() => {
  const pad = value => String(value).padStart(2, '0')
  const parseKey = key => [Number(key.slice(0, 4)), Number(key.slice(4, 6))]

  globalThis.Calendar = {
    today(date = new Date()) {
      return new Date(date.getTime() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10)
    },
    month(key) {
      const [year, month] = parseKey(key)
      const first = new Date(Date.UTC(year, month - 1, 1))
      const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
      return [
        ...Array(first.getUTCDay()).fill(''),
        ...Array.from({length: days}, (_, index) => `${year}-${pad(month)}-${pad(index + 1)}`),
      ]
    },
    shift(key, deltaMonths) {
      const [year, month] = parseKey(key)
      const target = new Date(Date.UTC(year, month - 1 + deltaMonths, 1))
      return `${target.getUTCFullYear()}${pad(target.getUTCMonth() + 1)}01`
    },
    toggle: (mask, bit) => mask ^ (1 << bit),
    count(mask) {
      let bits = 0
      while (mask) {
        bits++
        mask &= mask - 1
      }
      return bits
    },
  }
})()
