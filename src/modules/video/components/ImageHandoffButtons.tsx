import { useNavigate } from 'react-router'
import { Eraser, Image as ImageIcon, LayoutGrid } from 'lucide-react'
import { blobToTransferFile, isTransferableImageName, useWorkbenchTransfer } from '../../../shared/workbenchTransfer'

interface Props {
  blob: Blob
  name: string
}

/** 将音视频工具产出的图像或动图直接流转至图片工坊、框选消除或拼图工坊 */
export function ImageHandoffButtons({ blob, name }: Props) {
  const navigate = useNavigate()
  const sendToPhoto = useWorkbenchTransfer((s) => s.sendToPhoto)
  const sendToEraser = useWorkbenchTransfer((s) => s.sendToEraser)
  const sendToCollage = useWorkbenchTransfer((s) => s.sendToCollage)

  if (!isTransferableImageName(name)) return null

  const transfer = (dest: 'photo' | 'eraser' | 'collage') => {
    const file = blobToTransferFile(blob, name)
    if (dest === 'photo') {
      sendToPhoto(file)
      navigate('/')
    } else if (dest === 'eraser') {
      sendToEraser(file)
      navigate('/eraser')
    } else {
      sendToCollage(file)
      navigate('/collage')
    }
  }

  return (
    <div className="flex flex-wrap gap-2 justify-center mt-3">
      <button type="button" onClick={() => transfer('photo')} className="btn-secondary text-xs">
        <ImageIcon size={13} /> 发到图片工坊
      </button>
      <button type="button" onClick={() => transfer('eraser')} className="btn-secondary text-xs">
        <Eraser size={13} /> 发到框选消除
      </button>
      <button type="button" onClick={() => transfer('collage')} className="btn-secondary text-xs">
        <LayoutGrid size={13} /> 发到拼图
      </button>
    </div>
  )
}
