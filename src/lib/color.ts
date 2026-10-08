/** 颜色空间转换核心算法（D65 参考白，sRGB 标准） */

export interface RGB {
  r: number
  g: number
  b: number
}

export interface HSL {
  h: number
  s: number
  l: number
}

export interface HSV {
  h: number
  s: number
  v: number
}

export interface CMYK {
  c: number
  m: number
  y: number
  k: number
}

export interface XYZ {
  x: number
  y: number
  z: number
}

export interface LAB {
  l: number
  a: number
  b: number
}

const clamp = (v: number, min = 0, max = 255): number => Math.min(max, Math.max(min, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
const round = (v: number, digits = 0): number => {
  const p = 10 ** digits
  return Math.round(v * p) / p
}

/** #RRGGBB / #RGB → RGB */
export function hexToRgb(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  let h = m[1]
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  }
}

export function rgbToHex({ r, g, b }: RGB): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  )
}

/** RGB → HSL（h: 0-360, s/l: 0-100） */
export function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  const l = (max + min) / 2
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  return { h: round(h), s: round(s * 100), l: round(l * 100) }
}

/** HSL → RGB */
export function hslToRgb({ h, s, l }: HSL): RGB {
  const hn = ((h % 360) + 360) % 360
  const sn = clamp01(s / 100)
  const ln = clamp01(l / 100)
  const c = (1 - Math.abs(2 * ln - 1)) * sn
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1))
  const m = ln - c / 2
  let rn = 0
  let gn = 0
  let bn = 0
  if (hn < 60) [rn, gn, bn] = [c, x, 0]
  else if (hn < 120) [rn, gn, bn] = [x, c, 0]
  else if (hn < 180) [rn, gn, bn] = [0, c, x]
  else if (hn < 240) [rn, gn, bn] = [0, x, c]
  else if (hn < 300) [rn, gn, bn] = [x, 0, c]
  else [rn, gn, bn] = [c, 0, x]
  return { r: Math.round((rn + m) * 255), g: Math.round((gn + m) * 255), b: Math.round((bn + m) * 255) }
}

/** RGB → HSV（h: 0-360, s/v: 0-100） */
export function rgbToHsv({ r, g, b }: RGB): HSV {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6
    else if (max === gn) h = (bn - rn) / d + 2
    else h = (rn - gn) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  const s = max === 0 ? 0 : (d / max) * 100
  return { h: round(h), s: round(s), v: round(max * 100) }
}

/** HSV → RGB */
export function hsvToRgb({ h, s, v }: HSV): RGB {
  const hn = ((h % 360) + 360) % 360
  const sn = clamp01(s / 100)
  const vn = clamp01(v / 100)
  const c = vn * sn
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1))
  const m = vn - c
  let rn = 0
  let gn = 0
  let bn = 0
  if (hn < 60) [rn, gn, bn] = [c, x, 0]
  else if (hn < 120) [rn, gn, bn] = [x, c, 0]
  else if (hn < 180) [rn, gn, bn] = [0, c, x]
  else if (hn < 240) [rn, gn, bn] = [0, x, c]
  else if (hn < 300) [rn, gn, bn] = [x, 0, c]
  else [rn, gn, bn] = [c, 0, x]
  return { r: Math.round((rn + m) * 255), g: Math.round((gn + m) * 255), b: Math.round((bn + m) * 255) }
}

/** RGB → CMYK（0-100） */
export function rgbToCmyk({ r, g, b }: RGB): CMYK {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const k = 1 - Math.max(rn, gn, bn)
  if (k === 1) return { c: 0, m: 0, y: 0, k: 100 }
  return {
    c: round(((1 - rn - k) / (1 - k)) * 100),
    m: round(((1 - gn - k) / (1 - k)) * 100),
    y: round(((1 - bn - k) / (1 - k)) * 100),
    k: round(k * 100),
  }
}

/** CMYK → RGB */
export function cmykToRgb({ c, m, y, k }: CMYK): RGB {
  const cn = clamp01(c / 100)
  const mn = clamp01(m / 100)
  const yn = clamp01(y / 100)
  const kn = clamp01(k / 100)
  return {
    r: Math.round(255 * (1 - cn) * (1 - kn)),
    g: Math.round(255 * (1 - mn) * (1 - kn)),
    b: Math.round(255 * (1 - yn) * (1 - kn)),
  }
}

/** RGB → XYZ（sRGB, D65） */
export function rgbToXyz({ r, g, b }: RGB): XYZ {
  const linear = (c: number): number => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const rn = linear(r)
  const gn = linear(g)
  const bn = linear(b)
  return {
    x: round((rn * 0.4124 + gn * 0.3576 + bn * 0.1805) * 100, 2),
    y: round((rn * 0.2126 + gn * 0.7152 + bn * 0.0722) * 100, 2),
    z: round((rn * 0.0193 + gn * 0.1192 + bn * 0.9505) * 100, 2),
  }
}

/** XYZ → RGB（sRGB, D65） */
export function xyzToRgb({ x, y, z }: XYZ): RGB {
  const xn = x / 100
  const yn = y / 100
  const zn = z / 100
  const unlinear = (c: number): number => {
    const v = clamp01(c)
    return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
  }
  return {
    r: Math.round(unlinear(xn * 3.2406 + yn * -1.5372 + zn * -0.4986) * 255),
    g: Math.round(unlinear(xn * -0.9689 + yn * 1.8758 + zn * 0.0415) * 255),
    b: Math.round(unlinear(xn * 0.0557 + yn * -0.204 + zn * 1.057) * 255),
  }
}

/** XYZ → Lab（D65） */
export function xyzToLab({ x, y, z }: XYZ): LAB {
  const refX = 0.95047
  const refY = 1.0
  const refZ = 1.08883
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const fx = f(x / 100 / refX)
  const fy = f(y / 100 / refY)
  const fz = f(z / 100 / refZ)
  return {
    l: round(116 * fy - 16),
    a: round(500 * (fx - fy)),
    b: round(200 * (fy - fz)),
  }
}

/** Lab → XYZ（D65） */
export function labToXyz({ l, a, b }: LAB): XYZ {
  const refX = 0.95047
  const refY = 1.0
  const refZ = 1.08883
  const fy = (l + 16) / 116
  const fx = fy + a / 500
  const fz = fy - b / 200
  const inv = (t: number): number => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787)
  return {
    x: round(inv(fx) * refX * 100, 2),
    y: round(inv(fy) * refY * 100, 2),
    z: round(inv(fz) * refZ * 100, 2),
  }
}

/** RGB → Lab（经 XYZ） */
export function rgbToLab(rgb: RGB): LAB {
  return xyzToLab(rgbToXyz(rgb))
}

/** Lab → RGB（经 XYZ） */
export function labToRgb(lab: LAB): RGB {
  return xyzToRgb(labToXyz(lab))
}

/** 解析 CSS 颜色字符串为 RGB（支持 HEX/RGB/HSL/HSV/CMYK/LAB/XYZ），失败返回 null */
export function parseColor(input: string): RGB | null {
  const s = input.trim()
  if (!s) return null

  // HEX
  const hex = hexToRgb(s)
  if (hex) return hex

  // 函数形式：rgb/hsl/hsv/cmyk/lab/xyz，兼容空格/逗号分隔
  const fn = /^(rgb|hsl|hsv|cmyk|lab|xyz)\(([^)]+)\)$/i.exec(s)
  if (!fn) return null
  const name = fn[1].toLowerCase()
  const parts = fn[2]
    .split(/[\s,]+/)
    .map((p) => parseFloat(p))
    .filter((v) => !Number.isNaN(v))
  if (parts.length < 3) return null
  const [a, b2, c2] = parts
  switch (name) {
    case 'rgb':
      return { r: clamp(Math.round(a)), g: clamp(Math.round(b2)), b: clamp(Math.round(c2)) }
    case 'hsl':
      return hslToRgb({ h: a, s: b2, l: c2 })
    case 'hsv':
      return hsvToRgb({ h: a, s: b2, v: c2 })
    case 'cmyk':
      return cmykToRgb({ c: a, m: b2, y: c2, k: parts[3] ?? 0 })
    case 'lab':
      return labToRgb({ l: a, a: b2, b: c2 })
    case 'xyz':
      return xyzToRgb({ x: a, y: b2, z: c2 })
    default:
      return null
  }
}

/** RGB → 各格式展示字符串 */
export function formatAll(rgb: RGB): Record<string, string> {
  const hsl = rgbToHsl(rgb)
  const hsv = rgbToHsv(rgb)
  const cmyk = rgbToCmyk(rgb)
  const xyz = rgbToXyz(rgb)
  const lab = rgbToLab(rgb)
  return {
    HEX: rgbToHex(rgb),
    RGB: `rgb(${clamp(Math.round(rgb.r))}, ${clamp(Math.round(rgb.g))}, ${clamp(Math.round(rgb.b))})`,
    HSL: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
    HSV: `hsv(${hsv.h}, ${hsv.s}%, ${hsv.v}%)`,
    CMYK: `cmyk(${cmyk.c}%, ${cmyk.m}%, ${cmyk.y}%, ${cmyk.k}%)`,
    XYZ: `xyz(${xyz.x}, ${xyz.y}, ${xyz.z})`,
    LAB: `lab(${lab.l}, ${lab.a}, ${lab.b})`,
  }
}

/** 亮度感知文本颜色（黑/白） */
export function readableTextColor(rgb: RGB): string {
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255
  return luminance > 0.6 ? '#000000' : '#FFFFFF'
}
