#!/usr/bin/env node
// Look at a page the way its reader will: 2K and phone width, light and dark, scrolled screen by screen.
// usage: node look.mjs <page.html | folder with index.html | http(s) address> --out <folder> [--part <id>]... [--state "name=<js>"]...
//
// Writes one PNG per 2K screen and contact sheets of phone screens (four to a sheet), and prints what is broken:
// cut, covered or colliding text, text too small or too faint, sideways overflow, script errors, requests that fail or leave
// the page's own address. A --part opens the page at #<id> and does the same for what that address opens, from where the
// reader lands to its end, and counts its words. A --state runs its script on a freshly loaded page, then checks and shoots what is on
// screen: use it for each step or option a reader can reach.
// Exit 0: nothing found. 1: problems listed. 2: usage. Needs Node 22+ and Chrome or Edge (CHROME_PATH overrides).
import { spawn } from 'node:child_process'
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

const VIEWS = {
  '2k': { width: 2560, height: 1440, scale: 1, mobile: false, smallest: 13 },
  phone: { width: 412, height: 915, scale: 2, mobile: true, smallest: 12 },
}
const MOST_SCREENS = { '2k': 12, phone: 40 }
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', mp4: 'video/mp4', webm: 'video/webm', wasm: 'application/wasm' }

const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

function usage(message) {
  console.error(`${message}\nusage: node look.mjs <page.html | folder | address> --out <folder> [--part <id>]... [--state "name=<js>"]...`)
  process.exit(2)
}

function findBrowser() {
  const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean)
  const places = [
    process.env.CHROME_PATH,
    ...roots.map((root) => path.join(root, 'Google/Chrome/Application/chrome.exe')),
    ...roots.map((root) => path.join(root, 'Microsoft/Edge/Application/msedge.exe')),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ...['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].map((name) => `/usr/bin/${name}`),
  ]
  return places.find((place) => place && existsSync(place)) ?? usage('no Chrome or Edge found; set CHROME_PATH')
}

/** Serves the page's own folder, so that relative assets, modules and fetch work as they will once published. */
async function serve(target) {
  if (/^https?:/.test(target)) return { address: target, close() {} }
  const full = path.resolve(target)
  if (!existsSync(full)) usage(`there is no ${full}`)
  const page = statSync(full).isDirectory() ? path.join(full, 'index.html') : full
  if (!existsSync(page)) usage(`${full} has no index.html`)
  const root = path.dirname(page)
  const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname))
    if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404).end()
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).slice(1).toLowerCase()] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return { address: `http://127.0.0.1:${server.address().port}/${encodeURIComponent(path.basename(page))}`, close: () => server.close() }
}

async function openBrowser() {
  const profile = mkdtempSync(path.join(os.tmpdir(), 'look-'))
  const child = spawn(findBrowser(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' })
  const portFile = path.join(profile, 'DevToolsActivePort')
  let lines = []
  for (let tries = 0; lines.length < 2; tries++) {
    if (tries === 150) throw new Error('the browser did not start within 15 s')
    await sleep(100)
    lines = existsSync(portFile) ? readFileSync(portFile, 'utf8').trim().split('\n') : []
  }
  const socket = new WebSocket(`ws://127.0.0.1:${lines[0]}${lines[1]}`)
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error('cannot talk to the browser')) })
  const waiting = new Map(), listeners = new Set()
  let last = 0
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    if (!message.id) return listeners.forEach((listen) => listen(message))
    const { done, fail } = waiting.get(message.id)
    waiting.delete(message.id)
    message.error ? fail(new Error(message.error.message)) : done(message.result)
  }
  const send = (method, params = {}, sessionId) => new Promise((done, fail) => {
    waiting.set(++last, { done, fail })
    socket.send(JSON.stringify({ id: last, method, params, sessionId }))
  })
  return {
    send, listeners,
    async close() {
      const gone = new Promise((done) => child.once('exit', done))
      await send('Browser.close').catch(() => child.kill())
      await Promise.race([gone, sleep(5000)])
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch { /* a leftover temp profile harms nothing */ }
    },
  }
}

/** Runs in the page: what is wrong with the text now on screen. */
function inspect({ smallest, mobile }) {
  const found = []
  const say = (kind, element, detail = '') => {
    const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
    const where = element.id ? `#${element.id}` : element.tagName.toLowerCase() + (element.getAttribute('class') ? `.${element.getAttribute('class').trim().split(/\s+/)[0]}` : '')
    found.push(`${kind}: ${where} "${text}"${detail && ` (${detail})`}`)
  }
  const brush = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  const rgba = (color) => {
    brush.clearRect(0, 0, 1, 1); brush.fillStyle = '#000'; brush.fillStyle = color; brush.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = brush.getImageData(0, 0, 1, 1).data
    return [r, g, b, a / 255]
  }
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]))
  const light = (c) => { const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  const contrast = (a, b) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }
  const pinned = (element) => { for (let e = element; e; e = e.parentElement) if (['fixed', 'sticky'].includes(getComputedStyle(e).position)) return true; return false }
  /** Inside a box with its own scrolling, and not in view there: nobody sees it now. */
  const scrolledAway = (element, box) => { for (let e = element.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflow)) { const r = e.getBoundingClientRect(); if (box.top < r.top - 1 || box.bottom > r.bottom + 1 || box.left > r.right || box.right < r.left) return true } return false }
  const seeThrough = (element) => { for (let e = element; e; e = e.parentElement) if (getComputedStyle(e).opacity === '0') return true; return false }
  /** The color behind a point, or null when a picture or gradient makes it unknowable from styles. */
  const behind = (stack) => {
    const layers = []
    for (const element of stack) {
      const style = getComputedStyle(element)
      if (element instanceof SVGElement && !(element instanceof SVGSVGElement)) {
        if (/^(text|tspan|g)$/.test(element.tagName)) continue
        if (style.fill.startsWith('url') || element.tagName === 'image') return null
        if (style.fill !== 'none') { const c = rgba(style.fill); c[3] *= style.fillOpacity * style.opacity; layers.push(c) }
      } else {
        if (/^(IMG|VIDEO|CANVAS|PICTURE)$/.test(element.tagName) || style.backgroundImage !== 'none') return null
        layers.push(rgba(style.backgroundColor))
      }
      if (layers.at(-1)?.[3] > 0.99) break
    }
    return layers.reverse().reduce((under, layer) => over(layer, under), matchMedia('(prefers-color-scheme: dark)').matches && getComputedStyle(document.documentElement).colorScheme.includes('dark') ? [18, 18, 18] : [255, 255, 255])
  }

  const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth
  if (wide > 1) {
    found.push(`page scrolls sideways by ${wide}px`)
    const right = document.documentElement.clientWidth
    const scrolls = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (p !== document.body && getComputedStyle(p).overflowX !== 'visible') return true; return false }
    const culprits = [...document.body.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > right + 1 && !scrolls(e))
    for (const e of culprits.filter((e) => !culprits.some((other) => other !== e && e.contains(other))).slice(0, 4)) say('sticks out', e, `${Math.round(e.getBoundingClientRect().right - right)}px`)
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const done = new Set()
  let lines = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement
    if (!node.data.trim() || done.has(element) || element.closest('script,style,noscript,template,title,desc')) continue
    if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    const box = range.getBoundingClientRect()
    if (box.width < 2 || box.height < 2 || box.bottom < 0 || box.top > innerHeight) continue
    done.add(element)
    const style = getComputedStyle(element)
    const outlined = parseFloat(style.webkitTextStrokeWidth) > 0
    const ink = rgba(element instanceof SVGElement ? (style.fill.startsWith('url') ? '#000' : style.fill) : style.color)
    if (ink[3] === 0 && !outlined && style.stroke === 'none') continue // hidden on purpose
    if (scrolledAway(element, box)) continue
    // The middle of each line, where the letters are: the boxes of tight lines overlap without harm.
    if (!(element instanceof SVGElement) && !pinned(element)) for (const own of element.childNodes) if (own.nodeType === Node.TEXT_NODE && own.data.trim()) {
      range.selectNodeContents(own)
      for (const r of range.getClientRects()) if (r.width > 2) lines.push({ element, left: r.left, right: r.right, top: r.top + r.height * 0.2, bottom: r.bottom - r.height * 0.2 })
    }
    range.selectNodeContents(node)

    const svg = element.closest('svg')
    const frame = svg?.getBoundingClientRect()
    const zoom = svg && element instanceof SVGElement ? Math.abs(element.getScreenCTM().a) || Math.abs(element.getScreenCTM().b) : element.offsetHeight ? element.getBoundingClientRect().height / element.offsetHeight : 1
    const size = parseFloat(style.fontSize) * zoom
    if (size < smallest - 0.05) say('small text', element, `${size.toFixed(1)}px, wants ${smallest}`)

    if (svg && element instanceof SVGElement && getComputedStyle(svg).overflow !== 'visible' && (box.left < frame.left - 1 || box.right > frame.right + 1 || box.top < frame.top - 1 || box.bottom > frame.bottom + 1)) say('cut by its drawing', element)
    for (let e = element; e && e !== document.body; e = e.parentElement) {
      if (e instanceof SVGElement) continue
      const s = getComputedStyle(e), r = e.getBoundingClientRect()
      const hiddenX = ['hidden', 'clip'].includes(s.overflowX), hiddenY = ['hidden', 'clip'].includes(s.overflowY)
      if ((hiddenX && (box.right > r.right + 1 || box.left < r.left - 1)) || (hiddenY && (box.bottom > r.bottom + 2 || box.top < r.top - 2))) { say('cut off', element); break }
      if (/auto|scroll/.test(s.overflowX + s.overflowY)) break
    }

    // A text is covered when something unrelated is painted over it.
    const line = [...range.getClientRects()].find((r) => r.width > 2 && r.top >= 0 && r.bottom <= innerHeight)
    if (!line || (style.pointerEvents === 'none' && !svg)) continue
    const points = [0.15, 0.5, 0.85].map((part) => [line.left + line.width * part, line.top + line.height / 2]).filter(([x]) => x >= 0 && x < innerWidth)
    const above = points.map(([x, y]) => document.elementFromPoint(x, y)).filter((top) => top && top !== element && !element.contains(top) && !top.contains(element) && !seeThrough(top))
    if (above.some((top) => pinned(top) && !pinned(element))) continue // passing under a bar that stays; readable once scrolled
    const cover = above[0]
    if (cover) lines = lines.filter((l) => l.element !== element)
    if (cover) say('covered', element, `by ${cover.tagName.toLowerCase()} "${(cover.textContent ?? '').trim().slice(0, 30)}"`)

    if (element.closest('[disabled],[aria-disabled=true]') || !points.length || cover) continue
    if (element instanceof SVGElement && style.fill.startsWith('url')) continue
    const stack = document.elementsFromPoint(...points[Math.floor(points.length / 2)])
    const back = behind(element instanceof SVGElement ? stack.filter((e) => e !== element) : stack)
    if (!back) continue
    let faded = ink[3]
    for (let e = element; e; e = e.parentElement) faded *= getComputedStyle(e).opacity
    const seen = (color, alpha) => contrast(over([...color.slice(0, 3), alpha], back), back)
    const ratio = Math.max(seen(ink, faded), outlined ? seen(rgba(style.webkitTextStrokeColor), 1) : 1)
    const wants = size >= 24 || (size >= 18.6 && style.fontWeight >= 700) ? 3 : 4.5
    if (ratio < wants - 0.05) say('faint text', element, `contrast ${ratio.toFixed(1)}, wants ${wants}`)
  }

  const collided = new Set()
  lines.forEach((a, i) => lines.slice(i + 1).forEach((b) => {
    if (a.element.contains(b.element) || b.element.contains(a.element) || collided.has(a.element)) return
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) <= 2 || Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) <= 1) return
    collided.add(a.element)
    say('texts collide', a.element, `with "${b.element.textContent.trim().slice(0, 30)}"`)
  }))

  // Labels drawn in one picture that run into each other.
  for (const svg of document.querySelectorAll('svg')) {
    const labels = [...svg.querySelectorAll('text')].filter((t) => t.textContent.trim() && t.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((t) => [t, t.getBoundingClientRect()]).filter(([, r]) => r.bottom > 0 && r.top < innerHeight && r.width)
    labels.forEach(([a, r], i) => labels.slice(i + 1).forEach(([b, q]) => {
      const across = Math.min(r.right, q.right) - Math.max(r.left, q.left), down = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top)
      if (across > 2 && down > Math.min(r.height, q.height) * 0.3) say('labels collide', a, `with "${b.textContent.trim().slice(0, 30)}"`)
    }))
  }
  if (mobile) {
    for (const e of document.querySelectorAll('button,select,summary,input:not([type=hidden]),[role=button],[role=tab]')) {
      const r = (e.type === 'radio' || e.type === 'checkbox' ? e.closest('label') ?? e : e).getBoundingClientRect()
      if (r.width && r.bottom > 0 && r.top < innerHeight && r.height < 32 && !e.closest('[aria-hidden=true],[inert]')) say('hard to tap', e, `${Math.round(r.height)}px tall`)
    }
  }
  return found
}

async function main() {
  let args
  try {
    args = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, part: { type: 'string', multiple: true, default: [] }, state: { type: 'string', multiple: true, default: [] } } })
  } catch (error) { usage(error.message) }
  const [target, ...rest] = args.positionals
  if (!target || rest.length || !args.values.out) usage('needs one page and --out')
  const states = args.values.state.map((text) => {
    const cut = text.indexOf('=')
    if (!/^[\w-]+$/.test(text.slice(0, Math.max(cut, 0)))) usage(`--state "${text}" is not name=<js>`)
    return { name: text.slice(0, cut), script: text.slice(cut + 1) }
  })
  const parts = args.values.part
  for (const part of parts) if (!/^[\w-]+$/.test(part)) usage(`--part "${part}" is not an id`)
  const out = path.resolve(args.values.out)
  mkdirSync(out, { recursive: true })
  const { address, close } = await serve(target)
  const origin = new URL(address).origin
  const browser = await openBrowser()
  const problems = new Map() // text -> where it was seen
  const notes = []
  const report = (where, texts) => texts.forEach((text) => problems.set(text, (problems.get(text) ?? new Set()).add(where)))

  const look = async (viewName, theme) => {
    const view = VIEWS[viewName], where = `${viewName} ${theme}`
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true })
    const send = (method, params) => browser.send(method, params, sessionId)
    const run = async (expression) => {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
      return result.value
    }
    const urls = new Map()
    const listen = ({ method, params, sessionId: from }) => {
      if (from !== sessionId) return
      if (method === 'Runtime.exceptionThrown') report(where, [`script error: ${(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text).split('\n')[0]}`])
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') report(where, [`console error: ${params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 160)}`])
      if (method === 'Network.requestWillBeSent') {
        urls.set(params.requestId, params.request.url)
        if (/^https?:/.test(params.request.url) && new URL(params.request.url).origin !== origin) report(where, [`leaves the page's own address: ${params.request.url.slice(0, 120)}`])
      }
      const failed = method === 'Network.responseReceived' && params.response.status >= 400 ? params.response.status : method === 'Network.loadingFailed' && !params.canceled ? params.errorText : null
      if (failed && !/favicon\.ico$/.test(urls.get(params.requestId))) report(where, [`did not load: ${urls.get(params.requestId)} (${failed})`])
    }
    browser.listeners.add(listen)
    await Promise.all(['Page', 'Runtime', 'Network'].map((domain) => send(`${domain}.enable`)))
    await send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: view.scale, mobile: view.mobile })
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] })
    if (view.mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true })
    const load = async (hash = '') => {
      await send('Page.navigate', { url: 'about:blank' }) // a new #part alone would keep the old page and its state
      await send('Page.navigate', { url: address + hash })
      for (let tries = 0; tries < 100 && !(await run(`location.href !== 'about:blank' && document.readyState === 'complete'`).catch(() => false)); tries++) await sleep(100)
      await run('document.fonts.ready.then(() => 0)')
      await sleep(500)
    }
    const shoot = async () => (await send('Page.captureScreenshot', { format: 'png' })).data
    const save = (name, data) => writeFileSync(path.join(out, `${name}.png`), Buffer.from(data, 'base64'))
    const check = async (place) => report(place, await run(`(${inspect})(${JSON.stringify(view)})`))

    const measure = () => run(`({ height: document.documentElement.scrollHeight, words: document.body.innerText.split(/\\s+/).filter(Boolean).length, title: document.title, shade: getComputedStyle(document.body).backgroundColor + getComputedStyle(document.documentElement).backgroundColor })`)
    const sheets = [] // phone screens, put side by side at the end
    /** Checks and shoots `height` pixels of the page, screen by screen from `top`; returns how many screens that is. */
    const walk = async (top, height, place, prefix = '') => {
      const screens = Math.max(1, Math.ceil((height - 1) / view.height)), shots = []
      for (let i = 0; i < Math.min(screens, MOST_SCREENS[viewName]); i++) {
        await run(`scrollTo({ top: ${top + i * view.height}, behavior: 'instant' })`)
        await sleep(250)
        await check(`${place} screen ${i + 1}`)
        const shot = await shoot()
        viewName === '2k' ? save(`${prefix}2k-${theme}-${String(i + 1).padStart(2, '0')}`, shot) : shots.push(shot)
      }
      if (shots.length) sheets.push({ prefix, shots })
      if (screens > MOST_SCREENS[viewName]) notes.push(`${place}: only the first ${MOST_SCREENS[viewName]} of ${screens} screens were looked at`)
      return screens
    }

    await load()
    const facts = await measure()
    const screens = await walk(0, facts.height, where)
    const opened = []
    for (const part of parts) {
      await load(`#${part}`)
      await shoot() // draws a frame: a page may go to its part only then
      await sleep(250)
      const open = await measure()
      const words = open.words - facts.words
      if (words <= 0) { report(where, [`#${part} opens nothing`]); continue }
      opened.push({ part, words, screens: await walk(await run('scrollY'), open.height - facts.height, `${where} #${part}`, `part-${part}-`) })
    }
    for (const { name, script } of states) {
      await load()
      try { await run(`(async () => { ${script} })().then(() => 0)`) } catch (error) { report(where, [`--state ${name} failed: ${error.message.split('\n')[0]}`]); continue }
      await sleep(900)
      await check(`${where} state ${name}`)
      save(`state-${name}-${viewName}-${theme}`, await shoot())
    }
    browser.listeners.delete(listen)
    if (sheets.length) {
      await send('Page.navigate', { url: 'about:blank' })
      await send('Emulation.setDeviceMetricsOverride', { width: 1800, height: 1000, deviceScaleFactor: 1, mobile: false })
      const { frameTree } = await send('Page.getFrameTree')
      for (const { prefix, shots } of sheets) for (let i = 0; i < shots.length; i += 4) {
        const row = shots.slice(i, i + 4).map((data) => `<img style="height:960px" src="data:image/png;base64,${data}">`).join('')
        await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: `<body style="margin:0;padding:20px;display:flex;gap:10px;background:#888">${row}` })
        await run('Promise.all([...document.images].map((i) => i.decode())).then(() => 0)')
        save(`${prefix}phone-${theme}-${String(i / 4 + 1).padStart(2, '0')}`, await shoot())
      }
    }
    await browser.send('Target.closeTarget', { targetId })
    return { ...facts, screens, opened }
  }

  try {
    const [wide, wideDark, phone] = await Promise.all([look('2k', 'light'), look('2k', 'dark'), look('phone', 'light'), look('phone', 'dark')])
    if (!wide.title) report('page', ['no <title>'])
    if (wide.shade === wideDark.shade) notes.push('light and dark have the same background: is one theme on purpose?')
    console.log(`"${wide.title}": ${wide.words} words, ${wide.screens} screens at 2K, ${phone.screens} on the phone`)
    for (const { part, words, screens } of wide.opened) console.log(`#${part}: ${words} words, ${screens} screens at 2K, ${phone.opened.find((p) => p.part === part)?.screens ?? 'none'} on the phone`)
  } finally {
    await browser.close()
    close()
  }
  for (const note of notes) console.log(`note: ${note}`)
  for (const [text, places] of problems) console.log(`- ${text} [${[...places].sort().slice(0, 3).join(', ')}${places.size > 3 ? `, +${places.size - 3}` : ''}]`)
  console.log(problems.size ? `${problems.size} problems. Pictures: ${out}` : `nothing broken found; now look at the pictures: ${out}`)
  process.exitCode = problems.size ? 1 : 0
}

await main()
