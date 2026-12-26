/** Longest side: sharp on a projector, light on a classroom Wi-Fi. */
const SIDE = 640

/** Any picture the browser can read, as a small JPEG data URL. Redrawing it also drops the metadata (GPS position…). */
export async function toJpeg(file: File): Promise<string> {
  const img = await createImageBitmap(file)
  const k = Math.min(1, SIDE / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.width * k))
  c.height = Math.max(1, Math.round(img.height * k))
  const g = c.getContext('2d')!
  g.fillStyle = '#fff' // JPEG has no transparency
  g.fillRect(0, 0, c.width, c.height)
  g.drawImage(img, 0, 0, c.width, c.height)
  img.close()
  // the server takes 200 KB at most, about 266,000 characters once encoded
  return [0.8, 0.6, 0.4].map((q) => c.toDataURL('image/jpeg', q)).find((s) => s.length < 260_000) ?? c.toDataURL('image/jpeg', 0.2)
}
