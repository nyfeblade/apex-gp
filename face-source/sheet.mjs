import sharp from 'sharp'
let pieces = [],
  row = 0
const names = process.argv.slice(2)
for (const k of names) {
  const pic = await sharp(k + '.jpg')
    .extract({ left: 102, top: 189, width: 916, height: 343 })
    .jpeg({ quality: 96 })
    .toBuffer()
  pieces.push({ input: pic, left: 0, top: 343 * row })
  row++
}
await sharp({
  create: { width: 916, height: 343 * row, channels: 3, background: 'black' },
})
  .composite(pieces)
  .jpeg({ quality: 96 })
  .toFile('sheet.jpg')
