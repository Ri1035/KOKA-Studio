import { useCallback, useRef, useState } from 'react'
import Cropper, { type Area } from 'react-easy-crop'
import 'react-easy-crop/react-easy-crop.css'

const RATIOS = [
  ['free', '自由'],
  ['1', '1:1'],
  ['4/3', '4:3'],
  ['3/2', '3:2'],
  ['16/9', '16:9'],
  ['9/16', '9:16'],
] as const

function cropToDataUrl(image: HTMLImageElement, area: Area): string {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(area.width)
  canvas.height = Math.round(area.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 不可用')
  ctx.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

export default function ImageCrop() {
  const [source, setSource] = useState('')
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [ratio, setRatio] = useState<string>('free')
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const cropAreaRef = useRef<Area | null>(null)

  const handleFile = useCallback((file: File) => {
    setError('')
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '')
      const img = new Image()
      img.onload = () => {
        imageRef.current = img
        setSource(dataUrl)
        setCrop({ x: 0, y: 0 })
        setZoom(1)
        setResult('')
      }
      img.onerror = () => setError('图片解析失败，请更换文件')
      img.src = dataUrl
    }
    reader.onerror = () => setError('读取文件失败')
    reader.readAsDataURL(file)
  }, [])

  const onCropComplete = useCallback((_: Area, croppedAreaPixels: Area) => {
    cropAreaRef.current = croppedAreaPixels
  }, [])

  const apply = () => {
    if (!imageRef.current || !cropAreaRef.current) return
    try {
      setResult(cropToDataUrl(imageRef.current, cropAreaRef.current))
    } catch (err) {
      setError(err instanceof Error ? err.message : '裁剪失败')
    }
  }

  const download = () => {
    if (!result) return
    const a = document.createElement('a')
    a.href = result
    a.download = `cropped_${Date.now()}.png`
    a.click()
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="rounded border-2 border-black bg-black px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-blue-600"
        >
          {source ? '重新选择图片' : '选择图片'}
        </button>
        {source && (
          <div className="flex flex-wrap items-center gap-1">
            {RATIOS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setRatio(value)}
                className={[
                  'rounded border-2 border-black px-2 py-1 text-xs font-bold transition-colors',
                  ratio === value ? 'bg-red-500 text-white' : 'bg-white hover:bg-blue-600 hover:text-white',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <div className="rounded border-2 border-red-500 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}

      {source && (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="relative h-80 overflow-hidden rounded border-2 border-black bg-black">
            <Cropper
              image={source}
              crop={crop}
              zoom={zoom}
              aspect={ratio === 'free' ? undefined : Number(ratio)}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="crop-zoom">
              缩放：{zoom.toFixed(2)}×
            </label>
            <input
              id="crop-zoom"
              type="range"
              min={1}
              max={4}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={apply}
                className="rounded border-2 border-black bg-blue-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-black"
              >
                应用裁剪
              </button>
              {result && (
                <button
                  type="button"
                  onClick={download}
                  className="rounded border-2 border-black bg-white px-4 py-2 text-sm font-bold transition-colors hover:bg-red-500 hover:text-white"
                >
                  下载 PNG
                </button>
              )}
            </div>
            {result && (
              <div className="mt-4">
                <span className="mb-2 block text-sm font-bold">裁剪结果</span>
                <img src={result} alt="裁剪结果" className="max-h-56 rounded border-2 border-black" />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
