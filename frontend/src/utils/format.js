export const nowText = () => new Date().toLocaleString('zh-CN', { hour12: false })
export const pct = (v) => `${Math.max(0, Math.min(100, Number(v) || 0))}%`
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
export const nextTowerNumber = (waypoints) => {
  const nums = waypoints.map((w) => Number(String(w.tower).replace(/\D/g, '')) || 0)
  return Math.max(32, ...nums) + 1
}
export const fileType = (name = '') => {
  if (/mp4|mov|avi/i.test(name)) return '视频片段'
  if (/png|tif|tiff|ir|thermal/i.test(name)) return '红外'
  return '可见光'
}
