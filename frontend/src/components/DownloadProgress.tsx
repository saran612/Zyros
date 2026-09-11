import React, { useEffect, useState, useRef } from 'react'

const BACKEND_WS = 'ws://localhost:8008'
const BACKEND_URL = 'http://localhost:8008'

interface DownloadProgressProps {
  modelName: string
  onComplete: () => void
  onCancel: () => void
}

export const DownloadProgress: React.FC<DownloadProgressProps> = ({
  modelName,
  onComplete,
  onCancel,
}) => {
  const [percent, setPercent] = useState<number>(0)
  const [phase, setPhase] = useState<string>('Starting…')
  const [speedEta, setSpeedEta] = useState<string>('Estimating…')
  const [bytesText, setBytesText] = useState<string>('')
  const [elapsedSec, setElapsedSec] = useState<number>(0)
  const [isReady, setIsReady] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string>('')

  const elapsedAnchorRef = useRef<number>(Date.now())
  const elapsedBaseRef = useRef<number>(0)

  const formatBytes = (bytes?: number) => {
    if (bytes === undefined || bytes === null) return '—'
    const gb = bytes / (1024 ** 3)
    if (gb >= 1) return `${gb.toFixed(2)} GB`
    const mb = bytes / (1024 ** 2)
    return `${mb.toFixed(0)} MB`
  }

  const formatDuration = (seconds: number) => {
    const total = Math.max(Math.round(seconds), 0)
    const m = Math.floor(total / 60)
    const s = total % 60
    return m > 0 ? `${m}m ${s}s` : `${s}s`
  }

  useEffect(() => {
    const timer = setInterval(() => {
      const drift = (Date.now() - elapsedAnchorRef.current) / 1000
      setElapsedSec(elapsedBaseRef.current + drift)
    }, 1000)

    let ws: WebSocket | null = null

    try {
      ws = new WebSocket(`${BACKEND_WS}/linux/local-models/download/ws`)

      ws.onmessage = (raw) => {
        try {
          const event = JSON.parse(raw.data)
          if (event.percent !== undefined) {
            setPercent(event.percent)
          }
          if (event.phase) setPhase(event.phase)

          if (event.downloaded_bytes !== undefined) {
            const down = formatBytes(event.downloaded_bytes)
            const tot = formatBytes(event.total_bytes)
            setBytesText(event.total_bytes ? `${down} of ${tot}` : down)
          }

          if (typeof event.elapsed_seconds === 'number') {
            elapsedBaseRef.current = event.elapsed_seconds
            elapsedAnchorRef.current = Date.now()
            setElapsedSec(event.elapsed_seconds)
          }

          const speed = event.speed_mbps ? `${event.speed_mbps.toFixed(1)} MB/s` : ''
          const eta = event.eta_seconds > 0 ? `${formatDuration(event.eta_seconds)} left` : ''
          const parts = [speed, eta].filter(Boolean)
          if (parts.length > 0) {
            setSpeedEta(parts.join(' · '))
          }

          if (event.status === 'ready' || event.type === 'done') {
            setIsReady(true)
            setTimeout(onComplete, 1200)
          } else if (event.status === 'failed' || event.type === 'error') {
            setErrorMessage(event.error || event.detail || 'Download failed.')
          }
        } catch (err) {
          console.error(err)
        }
      }

      ws.onerror = () => {
        // If websocket is unavailable, fallback or report
      }
    } catch (err) {
      console.error('WS connect error:', err)
    }

    return () => {
      clearInterval(timer)
      if (ws) ws.close()
    }
  }, [onComplete])

  const handleCancel = async () => {
    try {
      await fetch(`${BACKEND_URL}/linux/local-models/download/cancel`, { method: 'POST' })
    } catch {}
    onCancel()
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] max-w-lg mx-auto w-full p-6 text-black font-['Clash_Display',sans-serif] animate-fadeIn">
      <div className="w-full bg-white border border-[#bdbdbd] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
        <div>
          <span className="text-xs uppercase tracking-wider text-neutral-500 font-semibold">
            Downloading Model
          </span>
          <h2 className="text-2xl font-bold text-black mt-1 capitalize">{modelName}</h2>
        </div>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="w-full h-2.5 bg-[#faf5ea] border border-[#bdbdbd]/60 rounded-full overflow-hidden">
            <div
              className="h-full bg-black transition-all duration-300"
              style={{ width: `${Math.min(percent, 100)}%` }}
            />
          </div>

          <div className="flex justify-between items-center text-xs font-medium font-sans">
            <span className="text-black font-bold">{percent.toFixed(1)}%</span>
            <span className="text-neutral-500">{phase}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2 text-xs font-sans text-neutral-600 border-t border-neutral-100">
          <div>
            <span className="text-neutral-400 block text-[11px]">Transferred</span>
            <span className="font-semibold text-black mt-0.5 block">{bytesText || '—'}</span>
          </div>
          <div>
            <span className="text-neutral-400 block text-[11px]">Speed / ETA</span>
            <span className="font-semibold text-black mt-0.5 block">{speedEta}</span>
          </div>
          <div>
            <span className="text-neutral-400 block text-[11px]">Elapsed Time</span>
            <span className="font-semibold text-black mt-0.5 block">{formatDuration(elapsedSec)}</span>
          </div>
        </div>

        {isReady && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2 font-medium">
            <svg className="w-4 h-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
            </svg>
            Ready — taking you home…
          </div>
        )}

        {errorMessage && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl">
            {errorMessage}
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            onClick={handleCancel}
            className="px-4 py-2 text-xs font-medium text-neutral-600 hover:text-black hover:bg-neutral-100 rounded-lg transition-colors border border-transparent hover:border-neutral-200"
          >
            {errorMessage ? 'Back' : 'Cancel Download'}
          </button>
        </div>
      </div>
    </div>
  )
}
