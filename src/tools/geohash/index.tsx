import { useMemo, useState } from 'react'
import CopyButton from '../../components/CopyButton'

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz'

interface Decoded {
  lat: number
  lng: number
  latRange: [number, number]
  lngRange: [number, number]
}

/** 经纬度 → GeoHash（标准交替位：lng 起，每 5 位一个字符） */
export function encodeGeoHash(lat: number, lng: number, precision: number): string {
  const n = Math.max(1, Math.min(12, precision))
  let latRange: [number, number] = [-90, 90]
  let lngRange: [number, number] = [-180, 180]
  let result = ''
  let bit = 0
  let ch = 0
  while (result.length < n) {
    for (const isLng of [true, false]) {
      const range = isLng ? lngRange : latRange
      const mid = (range[0] + range[1]) / 2
      const v = isLng ? lng : lat
      if (v >= mid) {
        range[0] = mid
        ch = ch * 2 + 1
      } else {
        range[1] = mid
        ch = ch * 2
      }
      bit += 1
      if (bit === 5) {
        result += BASE32[ch]
        bit = 0
        ch = 0
      }
    }
  }
  return result
}

/** GeoHash → 中心点 + 覆盖范围 */
export function decodeGeoHash(geohash: string): Decoded | null {
  const s = geohash.trim().toLowerCase()
  if (!/^[0-9bcdefghjkmnpqrstuvwxyz]+$/i.test(s)) return null
  let latRange: [number, number] = [-90, 90]
  let lngRange: [number, number] = [-180, 180]
  let isLng = true
  for (const c of s) {
    const idx = BASE32.indexOf(c)
    if (idx < 0) return null
    for (let b = 4; b >= 0; b--) {
      const bit = (idx >> b) & 1
      if (isLng) {
        const mid = (lngRange[0] + lngRange[1]) / 2
        if (bit === 1) lngRange[0] = mid
        else lngRange[1] = mid
      } else {
        const mid = (latRange[0] + latRange[1]) / 2
        if (bit === 1) latRange[0] = mid
        else latRange[1] = mid
      }
      isLng = !isLng
    }
  }
  return {
    lat: (latRange[0] + latRange[1]) / 2,
    lng: (lngRange[0] + lngRange[1]) / 2,
    latRange,
    lngRange,
  }
}

const PRECISION_HINTS = [
  [1, '约 5000km × 5000km（大洲级）'],
  [3, '约 156km × 156km（省级）'],
  [5, '约 4.9km × 4.9km（区县级）'],
  [6, '约 1.2km × 0.6km（街道级）'],
  [7, '约 153m × 153m（街区级）'],
  [8, '约 38m × 19m（路口级）'],
  [9, '约 4.8m × 4.8m（定位级）'],
] as const

export default function GeoHashTool() {
  const [mode, setMode] = useState<'encode' | 'decode'>('encode')
  const [lat, setLat] = useState('23.1291')
  const [lng, setLng] = useState('113.2644')
  const [precision, setPrecision] = useState(7)
  const [geohash, setGeohash] = useState('wsk0r1c1')

  const encoded = useMemo(() => {
    const la = Number(lat)
    const ln = Number(lng)
    if (Number.isNaN(la) || Number.isNaN(ln) || la < -90 || la > 90 || ln < -180 || ln > 180) return ''
    return encodeGeoHash(la, ln, precision)
  }, [lat, lng, precision])

  const decoded = useMemo<Decoded | null>(() => (mode === 'decode' ? decodeGeoHash(geohash) : null), [mode, geohash])
  const decodeError = mode === 'decode' && geohash.trim() && !decoded ? 'GeoHash 无效：仅支持 0-9 与 b-z（去除 a/i/l/o）字符' : ''

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['encode', '经纬度 → GeoHash'],
            ['decode', 'GeoHash → 经纬度'],
          ] as [typeof mode, string][]
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={[
              'rounded border-2 border-black px-4 py-2 text-sm font-bold transition-colors',
              mode === m ? 'bg-red-500 text-white' : 'bg-white hover:bg-blue-600 hover:text-white',
            ].join(' ')}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === 'encode' ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="gh-lat">
              纬度（-90 ~ 90）
            </label>
            <input
              id="gh-lat"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              className="w-full rounded border-2 border-black p-3 font-mono text-sm outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="gh-lng">
              经度（-180 ~ 180）
            </label>
            <input
              id="gh-lng"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              className="w-full rounded border-2 border-black p-3 font-mono text-sm outline-none focus:border-blue-600"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="gh-precision">
              精度：{precision} 位
            </label>
            <input
              id="gh-precision"
              type="range"
              min={1}
              max={12}
              value={precision}
              onChange={(e) => setPrecision(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
            <p className="mt-1 text-xs text-gray-500">{PRECISION_HINTS.find(([p]) => p === precision)?.[1]}</p>
          </div>
        </div>
      ) : (
        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="gh-input">
            GeoHash 字符串
          </label>
          <input
            id="gh-input"
            value={geohash}
            onChange={(e) => setGeohash(e.target.value)}
            spellCheck={false}
            placeholder="例如 wsk0r1c1"
            className="w-full rounded border-2 border-black p-3 font-mono text-sm outline-none focus:border-blue-600"
          />
        </div>
      )}

      {decodeError && (
        <div className="rounded border-2 border-red-500 bg-red-50 p-3 text-sm font-bold text-red-600">{decodeError}</div>
      )}
      {mode === 'encode' && encoded && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold">GeoHash（{encoded.length} 位）</span>
            <CopyButton text={encoded} />
          </div>
          <pre className="rounded border-2 border-black bg-black p-4 font-mono text-xl font-bold tracking-widest text-white">
            {encoded}
          </pre>
        </div>
      )}

      {decoded && (
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ['中心纬度', decoded.lat.toFixed(6)],
            ['中心经度', decoded.lng.toFixed(6)],
            ['纬度范围', `${decoded.latRange[0].toFixed(6)} ~ ${decoded.latRange[1].toFixed(6)}`],
            ['经度范围', `${decoded.lngRange[0].toFixed(6)} ~ ${decoded.lngRange[1].toFixed(6)}`],
          ].map(([label, value]) => (
            <div key={label} className="rounded border-2 border-black bg-white p-3">
              <p className="text-xs font-black uppercase tracking-widest text-gray-400">{label}</p>
              <p className="mt-1 break-all font-mono text-sm font-bold">{value}</p>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <CopyButton text={`${decoded.lat.toFixed(6)}, ${decoded.lng.toFixed(6)}`} label="复制经纬度" />
            <button
              type="button"
              onClick={() => {
                setMode('encode')
                setLat(decoded.lat.toFixed(6))
                setLng(decoded.lng.toFixed(6))
              }}
              className="rounded border-2 border-black bg-white px-3 py-1.5 text-sm font-bold transition-colors hover:bg-blue-600 hover:text-white"
            >
              反向编码
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
