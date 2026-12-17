import {
  Barcode,
  Binary,
  Braces,
  Clock,
  Code2,
  FileCode2,
  FileText,
  Fingerprint,
  GitBranch,
  Hash,
  KeyRound,
  Link2,
  MapPin,
  Palette,
  Pipette,
  QrCode,
  Shield,
  Sigma,
  TerminalSquare,
  Timer,
  Wrench,
} from 'lucide-react'

const ICON_MAP: Record<string, typeof Braces> = {
  Braces,
  Binary,
  FileCode2,
  Hash,
  Shield,
  Link2,
  KeyRound,
  Fingerprint,
  Clock,
  Code2,
  QrCode,
  Barcode,
  Pipette,
  Palette,
  FileText,
  GitBranch,
  Sigma,
  TerminalSquare,
  Timer,
  MapPin,
}

export function DevToolIcon({
  name,
  size = 16,
  boxed = true,
}: {
  name: string
  size?: number
  boxed?: boolean
}) {
  const Icon = ICON_MAP[name] ?? Wrench
  if (!boxed) return <Icon size={size} className="tools-nav-icon" aria-hidden="true" />
  return (
    <span className="tools-icon-box" aria-hidden="true">
      <Icon size={size} />
    </span>
  )
}
