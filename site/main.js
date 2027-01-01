const one = (selector) => document.querySelector(selector)
const all = (selector) => [...document.querySelectorAll(selector)]
const toggle = one('#toggle')
function menu(open) {
  toggle.setAttribute('aria-expanded', String(open))
  one('nav').classList.toggle('open', open)
}
toggle.onclick = () => menu(toggle.getAttribute('aria-expanded') !== 'true')
document.addEventListener('click', (event) => {
  if (!toggle.contains(event.target)) menu(false)
})
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && one('nav.open')) {
    menu(false)
    toggle.focus()
  }
})
for (const link of all('.lang a'))
  link.addEventListener('click', () => {
    link.hash = location.hash
  })
const links = all('nav a')
function active() {
  const id =
    window.scrollY + innerHeight >= document.body.scrollHeight - 4
      ? '#support'
      : links.filter((link) => one(link.hash).getBoundingClientRect().top <= 120).at(-1)?.hash
  for (const link of links) link.classList.toggle('active', link.hash === id)
}
active()
window.addEventListener('scroll', active, { passive: true })
window.addEventListener('resize', active)

const modal = one('dialog')
const video = one('video')
const photo = one('dialog>img')
const bio = one('.bio')
function openModal(element, title) {
  one('#modal-title').textContent = title
  element.hidden = false
  if (!modal.open) modal.showModal()
}
modal.addEventListener('close', () => {
  if (modal.open) return
  video.pause()
  video.removeAttribute('src')
  video.load()
  video.hidden = photo.hidden = bio.hidden = true
})
one('.close').onclick = () => modal.close()
modal.onclick = (e) => {
  if (e.target === modal) modal.close()
}
one('.trailer').onclick = (e) => {
  video.src = video.dataset.src
  openModal(video, e.currentTarget.textContent)
  video.play().catch(() => {})
}
for (const button of all('.zoom')) {
  button.onclick = () => {
    const img = button.querySelector('img')
    photo.src = img.src
    photo.alt = img.alt
    openModal(photo, img.alt)
  }
}
const deck = all('.card')
const themeNames = new Map(all('.themes button').map((el) => [el.dataset.theme, el.textContent.trim()]))
let currentRole = -1
let variant = 0
function showRole(index, cardIndex = 0) {
  currentRole = index
  const card = deck[index]
  const portraits = card.querySelector('template').content.children
  variant = cardIndex % portraits.length
  const portrait = portraits[variant]
  one('.photo').replaceChildren(portrait.cloneNode(true))
  one('.variants span').textContent = themeNames.get(portrait.dataset.theme)
  one('.variants b').textContent = variant + 1 + ' / ' + portraits.length
  const name = card.querySelector('b').textContent
  one('.bio small').textContent = card.dataset.team
  one('.bio h3').textContent = name
  one('.bio p').textContent = card.dataset.info
  openModal(bio, name)
}
deck.forEach((card, i) => (card.onclick = () => showRole(i)))
one('#draw').onclick = () => {
  const options = deck.map((_, i) => i).filter((i) => i !== currentRole)
  showRole(options[Math.floor(Math.random() * options.length)])
}
one('#another-card').onclick = () => showRole(currentRole, variant + 1)
one('#next-role').onclick = () => {
  const next = (currentRole + 1) % deck.length
  const theme = one('.photo .portrait').dataset.theme
  const nextCards = deck[next].querySelector('template').content.children
  const firstInTheme = [...nextCards].findIndex((p) => p.dataset.theme === theme)
  showRole(next, Math.max(0, firstInTheme))
}
const steps = all('.chapters button')
const screens = all('#rules .screens>div')
steps.forEach(
  (btn, index) =>
    (btn.onclick = () => {
      const before = btn.getBoundingClientRect().top
      steps.forEach((item, j) => {
        item.setAttribute('aria-expanded', String(index === j))
        item.nextElementSibling.hidden = screens[j].hidden = index !== j
      })
      // Keep the clicked heading in place when collapsing a previous longer paragraph.
      if (innerWidth <= 780)
        window.scrollBy({ top: btn.getBoundingClientRect().top - before, behavior: 'instant' })
    }),
)
const themes = all('.themes button')
const preview = one('.showcase img')
const prefix = preview.parentNode.getAttribute('aria-label').split(' · ')[0]
for (const button of themes)
  button.onclick = () => {
    for (const item of themes) item.setAttribute('aria-pressed', String(button === item))
    one('input[name=theme]').value = button.dataset.theme
    preview.src = button.querySelector('img').src
    preview.alt = one('#theme').textContent = button.textContent
    preview.parentNode.setAttribute('aria-label', prefix + ' · ' + preview.alt)
  }
const systems = all('.platform-switch button')
const guides = all('.instructions>div')
function platform(index) {
  systems.forEach((button, j) => {
    button.setAttribute('aria-pressed', String(index === j))
    guides[j].hidden = index !== j
  })
}
systems.forEach((button, j) => (button.onclick = () => platform(j)))
for (const link of all('.platforms a'))
  link.onclick = () => platform(['win', 'macos', 'linux'].indexOf(link.dataset.os))
if (/Mac/.test(navigator.platform)) platform(1)
else if (/Linux/.test(navigator.platform) && !/Android/.test(navigator.userAgent)) platform(2)
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  for (let j = 0; j < 24; j++) {
    const spark = document.createElement('b')
    spark.style.cssText = `left:${Math.random() * 92}%;top:${30 + Math.random() * 68}%;animation-delay:-${Math.random() * 9}s;animation-duration:${5 + Math.random() * 6}s`
    one('.scene').append(spark)
  }
}
