// Generate crawlable Ukrainian and English pages, sharing the actual game assets.
import { mkdirSync, copyFileSync, writeFileSync, cpSync } from 'node:fs'
import { createElement } from 'react'
import studio from '../shared/studio.json' with { type: 'json' }
import { renderToStaticMarkup } from 'react-dom/server'
import * as icons from 'lucide-react'

const out = '.tmp/pages/MafiaHost'
const base = '/MafiaHost/'
const url = 'https://fimsuffix.github.io' + base
const github = 'https://github.com/FimSuffix/MafiaHost'
const release = github + '/releases/latest/download/'
const languages = ['uk', 'en']
for (const path of ['en', 'media', 'fonts']) mkdirSync(out + '/' + path, { recursive: true })
for (const file of ['night.webp', 'street.webp', 'style.css', 'main.js', 'grain.svg', 'social.jpg'])
  copyFileSync('site/' + file, out + '/' + file)
for (const file of [
  'guide',
  'themes',
  'windows-zip.png',
  'windows-launch.png',
  'smartscreen.svg',
  'mafia-demo.mp4',
  'demo-host.jpg',
  'demo-player.jpg',
])
  cpSync('docs/' + file, out + '/media/' + file, { recursive: true })
for (const [pkg, font, weight] of [
  ['@fontsource', 'oswald', '700'],
  ['@fontsource-variable', 'manrope', 'wght'],
]) {
  const from = `node_modules/${pkg}/${font}/`
  copyFileSync(from + 'LICENSE', out + '/fonts/' + font + '.txt')
  for (const set of ['latin', 'cyrillic'])
    copyFileSync(
      from + `files/${font}-${set}-${weight}-normal.woff2`,
      out + `/fonts/${font}-${set}.woff2`,
    )
}
const localePath = (lang) => (lang === 'uk' ? '' : 'en/')
const i = (name, size = 20) =>
  renderToStaticMarkup(createElement(icons[name], { size, strokeWidth: 1.8, 'aria-hidden': true }))
const gitIcon =
  '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5A11.8 11.8 0 0 0 8.3 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.5-1.4-1.3-1.7-1.3-1.7-1.1-.8.1-.8.1-.8 1.2.1 1.8 1.3 1.8 1.3 1 1.9 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.3-3.2-.2-.3-.6-1.6.1-3.2 0 0 1-.3 3.3 1.2a11.6 11.6 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.7 1.6.3 2.9.1 3.2.8.8 1.3 1.9 1.3 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1.1.9 2.2v3.2c0 .4.2.7.8.6A11.8 11.8 0 0 0 12 .5Z"/></svg>'
const play =
  '<svg aria-hidden="true" width="18" height="20" viewBox="0 0 18 20" fill="currentColor"><path d="M2 2Q2 0 4 1L17 9Q18.5 10 17 11L4 19Q2 20 2 18Z"/></svg>'
const label = (text) => `<div class="kicker">${text}</div>`
// Build the library from the same studio IDs as the game, excluding the host.
// Hidden templates keep the heavier theme sheets out of the initial page load.
function art(theme, cell) {
  const { columns, rows } = theme === 'lebiga' ? studio : { columns: 4, rows: 4 }
  const crop = theme === 'lebiga' ? 0.99 : 0.976
  const pos = (n, total) => (((n + (1 - crop) / 2) * 100) / (total - crop)).toFixed(4) + '%'
  const x = pos(cell % columns, columns)
  const y = pos(Math.floor(cell / columns), rows)
  const src = base + 'assets/themes/' + theme + '/wide.webp'
  return `<span class="portrait" data-theme="${theme}" data-cell="${cell}" aria-hidden="true"><span style="background-image:url(${src});background-size:${((100 * columns) / crop).toFixed(2)}% ${((100 * rows) / crop).toFixed(2)}%;background-position:${x} ${y}"></span></span>`
}
function render(lang) {
  const en = lang === 'en'
  const t = (ua, eng) => (en ? eng : ua)
  const name = t('Мафія', 'Mafia')
  const title = t(
    'Мафія онлайн із друзями — гра з вебкамерами | MafiaHost',
    'Mafia online with friends — video chat party game | MafiaHost',
  )
  const desc = t(
    'Грайте в «Мафію» онлайн із друзями. Спробуйте інтерактивне демо без камери, дізнайтеся правила й завантажте гру для Windows, macOS або Linux.',
    'Play Mafia with friends over video chat. Try the camera-free interactive demo, learn the rules and download the free host app for Windows, macOS or Linux.',
  )
  const guide = github + t('#докладні-інструкції-для-ведучого', '/blob/main/README.en.md#host-a-match')
  const demo = base + 'demo/?lang=' + lang
  const image = (src, alt) =>
    `<button class="zoom" aria-label="${t('Збільшити', 'Enlarge')} · ${alt}"><img loading="lazy" src="${base}media/${src}" alt="${alt}"><span>${i('Maximize2', 18)}</span></button>`
  const roles = [
    [
      2,
      'Spade',
      t('Мафія', 'Mafia'),
      t('Мафія', 'Mafia'),
      t(
        'Уночі узгодьте ціль із командою. Удень спробуйте переконати місто, що ви на його боці.',
        'Agree on a target with your team at night. In the morning, persuade the town you’re one of them.',
      ),
    ],
    [
      6,
      'Badge',
      t('Шериф', 'Sheriff'),
      t('Місто', 'Town'),
      t(
        'Щоночі вибирайте одного гравця для перевірки. Знайшли мафію? Вирішіть, коли розкритися й кому довірити результат.',
        'Investigate one player each night. Found a mobster? Decide when to reveal yourself and whom to trust.',
      ),
    ],
    [
      4,
      'Crown',
      t('Дон', 'Don'),
      t('Мафія', 'Mafia'),
      t(
        'Ви граєте за мафію. Окрім спільного пострілу, маєте власну нічну перевірку, щоб знайти шерифа.',
        'You’re part of the Mafia. Besides choosing a target with your team, you can search for the sheriff each night.',
      ),
    ],
    [
      9,
      'Cross',
      t('Лікар', 'Doctor'),
      t('Місто', 'Town'),
      t(
        'Спробуйте врятувати когось від нічного нападу. Двічі поспіль лікувати ту саму людину не можна. Якщо в грі є маніяк, ви також можете його шукати.',
        'Protect someone at night. You can’t treat the same player two nights in a row. If the killer is in play, you can also search for them.',
      ),
    ],
    [
      12,
      'Heart',
      t('Спокусниця', 'Seductress'),
      t('Місто', 'Town'),
      t(
        'Ходіть першою вночі. Оберіть гравця, щоб заблокувати його нічну дію. Дві ночі поспіль блокувати ту саму людину не можна.',
        'Act first each night to block another player’s action. You can’t block the same player two nights in a row.',
      ),
    ],
    [
      10,
      'Skull',
      t('Маніяк', 'Killer'),
      t('Одинак', 'Solo'),
      t(
        'Уночі дійте на власний розсуд або пропустіть напад. Ви перемагаєте, якщо залишитесь наодинці чи вдвох із будь-яким суперником.',
        'Strike alone at night or skip your attack. Win by being the last player standing or one of the final two.',
      ),
    ],
    [
      0,
      'UserRound',
      t('Мирний', 'Civilian'),
      t('Місто', 'Town'),
      t(
        'У вас є найважливіше — голос. Запам’ятовуйте суперечності в промовах, робіть приватні нотатки й шукайте союзників.',
        'Your vote matters. Listen for contradictions, take private notes and find allies before making an accusation.',
      ),
    ],
  ]
  const phases = [
    [
      'meet',
      'guide/intro',
      t('Перша ніч', 'First night'),
      t(
        'Ведучий роздає таємні ролі й по черзі знайомиться з ними. Мафія бачить своїх спільників. Першої ночі ніхто не стріляє.',
        'The host deals secret roles and meets each in turn. The Mafia learn who their allies are. No shots are fired on the first night.',
      ),
    ],
    [
      'speech',
      'demo-player',
      t('Денні промови', 'Daytime speeches'),
      t(
        'Кожен має слово. Слухайте інших і стежте за їхніми реакціями. Під час своєї промови натисніть картку одного гравця, щоб висунути підозру. Ведучий підтвердить ваш вибір.',
        'Everyone gets a turn. Read the room and watch for tells. During your speech, click one player’s card to nominate them. The host confirms your choice.',
      ),
    ],
    [
      'vote',
      'guide/vote',
      t('Голосування', 'Voting'),
      t(
        'Якщо підозрюваних кілька, дайте їм захиститися. Щойно ведучий запустить таймер, віддайте голос. Типово є 5 секунд, а невикористані голоси переходять до останнього підозрюваного.',
        'Hear the defenses if there are several suspects. When the host starts the timer, vote. By default you have five seconds and uncast votes go to the last nominee.',
      ),
    ],
    [
      'sheriff',
      'guide/check',
      t('Нічні дії', 'Night moves'),
      t(
        'Місто засинає. Мафія узгоджує постріл, шериф перевіряє підозри, а лікар намагається врятувати жертву. Ведучий підтверджує кожен хід і оголошує результат уранці.',
        'The town sleeps. The Mafia agree on a shot, the sheriff investigates and the doctor tries to save a life. The host locks in each action and reveals the outcome at dawn.',
      ),
    ],
    [
      'discussion',
      'themes/noir',
      t('Перемога', 'Winning'),
      t(
        'Місто перемагає, коли вибули всі члени мафії та маніяк. Без маніяка мафії досить половини живих гравців. Маніяк перемагає, якщо залишається сам або вдвох з іншим гравцем.',
        'The town wins by eliminating the Mafia and the killer. Without the killer, the Mafia win at half the surviving seats. The killer wins alone or among the last two.',
      ),
    ],
  ]
  const themes = [
    ['noir', t('Мафія', 'Mafia')],
    ['club', t('Нічний клуб', 'Nightclub')],
    ['midnight', t('Опівніч', 'Midnight')],
    ['deco', t('Ар-деко', 'Art Deco')],
    ['halloween', t('Гелловін', 'Halloween')],
    ['newyear', t('Новий рік', 'New Year')],
    ['lebiga', t('Лебіга', 'Lebiga')],
  ]
  const os = [
    ['win', 'Windows', '10 / 11 · x64', 'Monitor'],
    ['macos-arm64', 'macOS', 'Apple Silicon', 'Laptop'],
    ['macos-x64', 'macOS', 'Intel', 'Laptop'],
    ['linux', 'Linux', 'x64', 'Terminal'],
  ]
  const logo = `<a class="brand" href="#top"><img src="${base}hat.svg" alt="" width="45" height="45">${name}</a>`
  const links = [
    ['top', t('Про гру', 'Overview')],
    ['roles', t('Ролі', 'Roles')],
    ['rules', t('Як грати', 'How to play')],
    ['themes', t('Теми', 'Themes')],
    ['download', t('Завантажити', 'Download')],
    ['support', t('Підтримати', 'Support')],
  ]
  const switcher = languages
    .map(
      (l) =>
        `<a href="${base + localePath(l)}" hreflang="${l}" lang="${l}" ${l === lang ? 'aria-current="page"' : ''}>${l === 'en' ? 'EN' : 'UA'}</a>`,
    )
    .join('<span>/</span>')
  const draw = t('Витягнути картку', 'Draw a card')
  const tryDemo = t('Спробувати демо', 'Try the demo')
  const canonical = url + localePath(lang)
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name,
    alternateName: 'MafiaHost',
    url: canonical,
    description: desc,
    image: url + 'social.jpg',
    inLanguage: ['uk', 'en'],
    genre: t('Соціальна дедукція', 'Social deduction'),
    gamePlatform: ['Windows', 'macOS', 'Linux', 'Web browser'],
    playMode: 'MultiPlayer',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
    sameAs: github,
  }
  return `<!doctype html>
<html lang="${lang}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${desc}">
<link rel="canonical" href="${canonical}">
${[...languages, 'x-default'].map((l) => `<link rel="alternate" hreflang="${l}" href="${url + localePath(l)}">`).join('')}
<meta name="theme-color" content="#0b0b0d"><meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:site_name" content="MafiaHost"><meta property="og:locale:alternate" content="${t('en_US', 'uk_UA')}">
<meta property="og:locale" content="${t('uk_UA', 'en_US')}"><meta property="og:type" content="website">
<meta property="og:url" content="${canonical}"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}">
<meta property="og:image" content="${url}social.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${t('Мафія · нічне місто під червоним місяцем', 'Mafia · the city beneath a red moon')}">
<meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${desc}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${url}social.jpg">
<script type="application/ld+json">${JSON.stringify(schema)}</script>
<link rel="icon" href="${base}hat.svg"><link rel="preload" as="image" href="${base}night.webp">
<link rel="stylesheet" href="${base}style.css?v=gallery"><script defer src="${base}main.js?v=gallery"></script></head>
<body id="top"><a class="skip" href="#main">${t('До вмісту', 'Skip to content')}</a>
<header><div class="wrap bar">${logo}
<nav id="links">${links.map(([id, text]) => `<a href="#${id}">${id === 'support' ? i('Heart', 16) : ''}${text}</a>`).join('')}</nav>
<div class="lang">${switcher}</div><a class="git btn" href="${github}" aria-label="GitHub">${gitIcon}<span>GitHub</span>${i('ArrowUpRight', 16)}</a>
<button id="toggle" aria-expanded="false" aria-controls="links" aria-label="${t('Меню', 'Menu')}">${i('Menu', 24)}${i('X', 24)}</button>
</div></header>
<main id="main">
<section class="hero">
<div class="scene" aria-hidden="true"></div>
<div class="wrap hero-inner">
<div class="copy">
${label(t('Гра на соціальну дедукцію', 'A game of social deduction'))}
<h1>${name}</h1>
<p>${t('Місто засинає. Мафія прокидається.', 'The town sleeps. The Mafia awaken.')}</p>
<p class="sub">${t('Грайте з друзями онлайн через вебкамери. Таємні ролі, живі дискусії та вирішальне голосування.', 'Play with friends over video chat. Secret roles, heated debates and a vote that decides your fate.')}</p>
<div class="actions"><a class="btn primary" href="#download">${i('Download', 21)}${t('Завантажити гру', 'Download game')}</a><a class="btn dark" href="${demo}">${play}${tryDemo}</a></div>
<ul class="meta"><li>${i('UsersRound')}${t('4–15 гравців', '4–15 players')}</li><li>${i('Video')}${t('Відеочат', 'Video chat')}</li><li>${i('Radio')}${t('Підтримка OBS', 'OBS support')}</li></ul>
</div>
<button class="trailer"><span class="disc">${play}</span><span>${t('Дивитися трейлер', 'Watch trailer')}<small>00:30</small></span></button>
</div><a class="line" href="#roles" aria-label="${t('До ролей', 'Meet the roles')}"><span>${i('ChevronDown', 18)}</span></a>
</section>
<section id="roles" class="wrap block">
<div class="headline"><div>${label(t('Секретні досьє', 'Secret dossiers'))}<h2>${t('Ролі за столом', 'Roles at the table')}</h2></div>
<button class="btn" id="draw">${i('Shuffle')}${draw}</button></div>
<div class="deck">${roles
    .map(([n, icon, role, team, description]) => {
      const roleId = Object.keys(studio.portraits)[Math.floor(n / 2)]
      const cards = themes.flatMap(([theme]) => {
        // Regular sheets have consecutive pairs. Begin with the card the visitor opened.
        const partner = n % 2 ? n - 1 : n + 1
        const cells = theme === 'lebiga' ? studio.portraits[roleId] : [n, partner]
        return cells.map((cell) => art(theme, cell))
      })
      return `<button class="card" data-role="${roleId}" data-team="${team}" data-info="${description}">${cards[0]}<span class="stamp">${i(icon, 20)}</span><b>${role}</b><template>${cards.join('')}</template></button>`
    })
    .join('')}</div>
</section>
<section id="rules" class="band"><div class="wrap block">
${label(t('Правила гри', 'Rules of play'))}<h2>${t('Від першої ночі до фіналу', 'From first night to final vote')}</h2>
<div class="split"><div class="chapters">${phases
    .map(
      ([key, img, title, text], n) => `<div>
<button aria-expanded="${n === 0}" aria-controls="phase${n}"><span>0${n + 1}</span>${title}${i('ChevronDown')}</button>
<div id="phase${n}" ${n ? 'hidden' : ''}><p>${text}</p><a href="${demo}&amp;chapter=${key}">${t('Спробувати цей етап', 'Try this phase')} ${i('ArrowUpRight', 17)}</a></div></div>`,
    )
    .join('')}</div>
<div class="screens">${phases.map(([, src, title], j) => `<div ${j ? 'hidden' : ''}>${image(src + '.jpg', title)}</div>`).join('')}</div></div>
</div></section>
<section id="themes" class="wrap block">
${label(t('Оформлення столу', 'Table styles'))}<h2>${t('Оберіть свою атмосферу', 'Set the mood')}</h2>
<div class="themes">${themes.map(([id, title], n) => `<button data-theme="${id}" aria-pressed="${!n}"><img src="${base}media/themes/${id}.jpg" alt="" loading="lazy"><b>${title}</b></button>`).join('')}</div>
<div class="split showcase"><div class="screens">${image('themes/noir.jpg', themes[0][1])}</div>
<div class="settings">
<small>${t('Інтерактивне демо', 'Interactive demo')}</small><h3 id="theme" aria-live="polite">${themes[0][1]}</h3>
<p>${t('Погляньте на гру очима гравця, ведучого чи глядача OBS. Усі 16 етапів доступні без камери й реєстрації.', 'Switch between player, host and OBS views. Try all 16 phases without a camera or an account.')}</p>
<form method="get" action="${base}demo/">
<input type="hidden" name="lang" value="${lang}"><input type="hidden" name="theme" value="noir">
<label>${t('Гравців', 'Players')}<select name="seats">${Array.from({ length: 12 }, (_, n) => `<option ${n === 4 ? 'selected' : ''}>${n + 4}</option>`).join('')}</select></label>
<label>${t('Картки', 'Cards')}<select name="layout"><option value="wide">16:9</option><option value="standard">4:3</option><option value="auto">${t('Авто', 'Auto')}</option></select></label>
<button class="btn primary">${play}${t('Запустити демо', 'Launch demo')}</button></form>
</div></div>
</section>
<section id="download" class="band"><div class="wrap block">
${label(t('Безкоштовно · Відкритий код', 'Free · Open source'))}
<h2>${t('Завантажити гру', 'Download the game')}</h2>
<p>${t('Застосунок потрібен лише власнику сервера. Гравці й запрошений ведучий заходять за посиланням у браузері. Рекомендуємо Chrome.', 'Only the server owner needs the app. Players and invited hosts join from a browser link. We recommend Chrome.')}</p>
<div class="platforms">${os.map(([slug, title, arch, icon]) => `<a href="${release}MafiaHost-${slug}.zip" data-os="${slug.split('-')[0]}">${i(icon, 28)}<span>${title}<small>${arch} · ZIP</small></span>${i('Download')}</a>`).join('')}</div>
<div class="minor"><a href="${release}SHA256SUMS.txt">${t('Контрольні суми', 'Checksums')} SHA-256</a><a href="${github}/releases/latest">${t('Останній випуск', 'Latest release')} ${i('ArrowUpRight', 16)}</a></div>
<h3>${t('Як запустити', 'Quick start')}</h3>
<div class="platform-switch">${['Windows', 'macOS', 'Linux'].map((os, n) => `<button aria-pressed="${!n}">${os}</button>`).join('')}</div>
<div class="instructions">
<div class="steps">${[
    [
      'windows-zip.png',
      t('Розпакуйте ZIP', 'Extract the ZIP'),
      t(
        'У Провіднику виділіть завантажений архів. Натисніть «Видобути все» (Extract all) та виберіть теку.',
        'Select the downloaded archive in File Explorer. Click Extract all and choose a folder.',
      ),
    ],
    [
      'windows-launch.png',
      t('Запустіть MafiaHost', 'Open MafiaHost'),
      t(
        'У розпакованій теці відкрийте MafiaHost.exe. Якщо розширення приховані, шукайте застосунок із червоним капелюхом.',
        'Open MafiaHost.exe in the extracted folder. If extensions are hidden, look for the application with a red hat.',
      ),
    ],
    [
      'smartscreen.svg',
      t('Якщо з’явиться SmartScreen', 'If SmartScreen appears'),
      t(
        'Лише для попередження про невідому програму. Перевірте джерело й SHA-256. Якщо довіряєте файлу, виберіть «Докладніше» → «Виконати все одно». Якщо Windows виявила загрозу, зупиніться.',
        'For an unrecognized app warning only. Check the source and SHA-256. If you trust the file, select More info → Run anyway. Stop if Windows detects a threat.',
      ),
    ],
  ]
    .map(
      ([src, heading, text], n) =>
        `<article>${image(src, heading)}<h4>${n + 1}. ${heading}</h4><p>${text}</p></article>`,
    )
    .join('')}</div>
<div hidden><p>${t('Відкрийте меню Apple → «Про цей Mac». Для чипа серії M виберіть Apple Silicon, для процесора Intel — Intel. Розпакуйте ZIP у Finder і перенесіть MafiaHost.app у «Програми». Перед запуском перевірте джерело й SHA-256. Застосунок не пройшов нотаризацію Apple.', 'Check Apple menu → About This Mac. Choose Apple Silicon for M-series chips or Intel for Intel processors. Unzip in Finder and move MafiaHost.app to Applications. Check the source and SHA-256 before opening the app. It isn’t notarized by Apple.')}</p><a href="https://support.apple.com/${t('uk-ua', 'en-us')}/guide/mac-help/mh40617/mac">${t('Довідка Apple', 'Apple support')} ↗</a></div>
<div hidden><p>${t('Розпакуйте весь ZIP у теку з правом запису. Відкрийте в ній термінал. Якщо права на виконання втрачено, введіть', 'Extract the entire ZIP into a writable directory and open a terminal there. To restore execute permissions, run')} <code>chmod +x MafiaHost bin/*</code>. ${t('Запустіть програму командою', 'Launch with')} <code>./MafiaHost</code>.</p></div>
</div>
<details open><summary>${t('Як запросити друзів', 'Invite friends')}${i('ChevronDown')}</summary>
<p>${t('Залиште програму відкритою. У майстрі запуску дочекайтеся зелених індикаторів, натисніть «Далі», виберіть формат і створіть кімнату. Надішліть друзям лише гостьове посилання. Відкрийте пульт, перевірте камери й мікрофони, роздайте ролі та підтвердьте їх.', 'Leave the app running. Wait for the green checks in setup, select Next, pick a format and create a room. Share only the guest link. Open the host panel, check cameras and microphones, deal the roles and confirm them.')}</p></details>
<details><summary>${t('Як підготувати ефір в OBS', 'Stream with OBS')}${i('ChevronDown')}</summary>
<p>${t('Виберіть розмір сцени й видимість ролей у майстрі. В OBS додайте джерело «Браузер», вставте приватне посилання OBS та вкажіть ті самі ширину й висоту. Увімкніть керування аудіо через OBS.', 'Select the scene size and role visibility in setup. Add a Browser Source in OBS, paste the private OBS link and match the width and height. Enable Control audio via OBS.')}</p></details>
<a class="manual" href="${guide}">${i('BookOpenText')}${t('Докладні інструкції для ведучого', 'Host guide')} ${i('ArrowUpRight', 18)}</a>
</div></section>
<section id="support"><div class="wrap block">${label('MafiaHost')}<h2>${t('Підтримати гру', 'Support the game')}</h2>
<p>${t('«Мафія» безкоштовна для всіх. Допоможіть із розробкою на GitHub або підтримайте проєкт внеском.', 'Mafia is free for everyone. Contribute on GitHub or support development with a donation.')}</p>
<div class="actions"><a href="https://donatello.to/FimSuffix" class="btn primary">${i('Heart')}Donatello</a><a href="https://www.patreon.com/fimsuffix" class="btn dark">Patreon ${i('ArrowUpRight')}</a></div>
</div></section>
</main>
<footer><div class="wrap">${logo}<a href="${github}">${gitIcon}GitHub</a><a href="${github}/issues">${t('Повідомити про проблему', 'Report an issue')}</a><a href="${github}/blob/main/LICENSE">MIT</a><a href="#top">${t('Угору', 'Back to top')} ${i('ArrowUp', 17)}</a></div></footer>
<dialog aria-labelledby="modal-title">
<button class="close" aria-label="${t('Закрити', 'Close')}">${i('X', 24)}</button><h2 id="modal-title" class="visually-hidden"></h2>
<div class="bio" hidden><div class="photo"></div>
<div class="role-info"><div aria-live="polite" aria-atomic="true">
<small></small><h3></h3><p></p></div>
<div class="variants" aria-live="polite" aria-atomic="true"><span></span><b></b></div>
<div class="browse"><button class="btn" id="another-card">${i('GalleryHorizontalEnd', 18)}${t('Інша картка', 'Another card')}</button>
<button class="btn primary" id="next-role">${t('Наступна роль', 'Next role')}${i('ArrowRight', 18)}</button></div>
</div></div>
<img hidden alt=""><video hidden preload="none" controls playsinline data-src="${base}media/mafia-demo.mp4" aria-label="${t('Трейлер гри з музикою без озвучення', 'Game trailer with music and no dialogue')}"></video>
</dialog></body></html>`
}
for (const lang of languages) writeFileSync(out + '/' + localePath(lang) + 'index.html', render(lang))
writeFileSync(
  out + '/sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${languages.map((l) => `<url><loc>${url + localePath(l)}</loc></url>`).join('')}</urlset>`,
)
