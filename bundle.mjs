import { deflateRawSync } from 'node:zlib'
import { build } from 'esbuild'
import { readFileSync as read, writeFileSync as write } from 'node:fs'

export async function bundleGame({
  label,
  output,
  resources: extras = {},
  credits = '',
  plugins = [],
}) {
  const inputs = {
    car: 'media/car.dat',
    sky: 'media/clouds.jpg',
    alps: 'media/alps.jpg',
    road: 'media/diff_opt.jpg',
    bump: 'media/nor_gl_opt.jpg',
    rough: 'media/rough_opt.jpg',
  }
  for (let key of [
    'track',
    'trackNormal',
    'pits',
    'wall',
    'wallN',
    'grass',
    'grassN',
    'rock',
    'rockN',
    'rubber',
    'rubberN',
    'rubberR',
  ])
    inputs[key] = 'media/' + key + '.jpg'
  const song = (name) => read('media/' + name + '.mp3').toString('base64')
  let resources = {
    faceRig: read('media/face-rig.dat').toString('base64'),
    story: {
      voices: song('story-voices'),
      radio: song('radio'),
      ...Object.fromEntries(
        ['cover', 'rain', 'duel', 'pit', 'flag'].map((name) => [
          name,
          'data:image/webp;base64,' +
            read('media/' + 'story-' + name + '.webp').toString('base64'),
        ]),
      ),
    },
    pulse: Object.fromEntries(
      ['air', 'garage', 'result'].map((id) => [id, song(id + '-pulse')]),
    ),
    score: {
      ticking: song('dry-metallic-ticking'),
      air: song('half-beat'),
      pit: song('pit-cue'),
      win: song('finish-burst'),
      garage: song('pre-qualifying-garage'),
      result: song('post-race-drift'),
      impact: song('impact-score'),
    },
    grandstand:
      'data:image/png;base64,' +
      read('media/grandstand.png').toString('base64'),
    leaves:
      'data:image/webp;base64,' + read('media/leaves.webp').toString('base64'),
  }
  Object.assign(resources, extras)
  for (const [k, f] of Object.entries(inputs))
    resources[k] =
      (k === 'car' ? '' : 'data:image/jpeg;base64,') +
      read(f).toString('base64')
  for (let name of [
    'crowd',
    'motor',
    'pass',
    'underload',
    'rumble',
    'bark',
    'overrun',
    'fracture',
    'crumple',
    'metal',
    'airgun',
  ])
    resources[name] = read('media/' + name + '.mp3').toString('base64')
  const fonts = {
    inter: '@fontsource-variable/inter/files/inter-latin-wght-normal',
    barlow: '@fontsource/barlow/files/barlow-latin-900-italic',
    cond: '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic',
    tall: '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal',
  }
  const fontcss = Object.entries(fonts)
    .map(
      ([name, file]) =>
        '@font-face{font-family:' +
        name +
        ';src:url(data:font/woff2;base64,' +
        read('node_modules/' + file + '.woff2').toString('base64') +
        ') format("woff2");font-weight:' +
        (name === 'inter' ? '100 900' : '400') +
        ';}',
    )
    .join('')
  // Keep all camera assets offline. They are decoded only on explicit activation.
  const worker = await build({
    entryPoints: ['wheel-worker.js'],
    write: false,
    bundle: true,
    format: 'iife',
    target: 'es2021',
    minify: true,
    legalComments: 'inline',
  })
  const pack = (buf) => deflateRawSync(buf, { level: 8 }).toString('base64')
  const wasm = 'node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal'
  resources.wheel = {
    worker: pack(worker.outputFiles[0].contents),
    loader: pack(read(wasm + '.js')),
    wasm: pack(read(wasm + '.wasm')),
    model: pack(read('media/hand_landmarker.task')),
  }
  const result = await build({
    plugins,
    entryPoints: ['main.js'],
    minify: true,
    write: false,
    bundle: true,
    format: 'iife',
    target: 'es2021',
    legalComments: 'inline',
  })
  let src = read('layout.html', 'utf8')
    .replace('<!--edition-->', label)
    .replace('/*font*/', () => fontcss)
    .replace(
      '/*style*/',
      () =>
        read('style.css', 'utf8') +
        '\n' +
        read('championship.css', 'utf8') +
        '\n' +
        read('story.css', 'utf8') +
        '\n' +
        read('lobby.css', 'utf8') +
        '\n' +
        read('local-hud.css', 'utf8'),
    )
    .replace('/*script*/', () =>
      (
        "globalThis.APEX_LAYOUT=1;globalThis.APEX_STORY=/^#story-[0-5]$/.test(location.hash);try{const which=new URL(location.href).hash.slice(1).replace(/^story-/,'')||localStorage.getItem('apex-circuit');if(['0','1','2','3','4','5'].includes(which))globalThis.APEX_LAYOUT=Number(which)}catch{};" +
        'const DATA=' +
        JSON.stringify(resources) +
        ';/*end-data*/' +
        result.outputFiles[0].text
      ).replaceAll('</script', '<\\/script'),
    )
  write(
    output,
    src.replace(
      '</body>',
      () =>
        '<template id="credits">' +
        (read('CREDITS.txt', 'utf8') + credits)
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;') +
        '</template></body>',
    ),
  )
}
