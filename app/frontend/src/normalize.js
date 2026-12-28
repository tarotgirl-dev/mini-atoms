export function normalizeRegion(value) {
  if (!value || typeof value !== 'object' || !value.area || !Array.isArray(value.targets)) return
  const { x, y, width, height } = value.area
  if (![x,y,width,height].every(n=>Number.isInteger(n) && n >= 0 && n <= 100) ||
      x + width > 101 || y + height > 101) return

  const targets = value.targets.slice(0,8)
    .filter(item=>typeof item?.selector === 'string' && item.selector.trim())
    .map(item=>({
      selector:item.selector.trim().slice(0,240),
      text:typeof item.text === 'string' ? item.text.trim().slice(0,100) : ''
    }))

  return { area:{x,y,width,height}, targets }
}
