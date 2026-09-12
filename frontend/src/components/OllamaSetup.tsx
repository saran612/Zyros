import React, { useState, useEffect, useMemo } from 'react'
import type { LlmSuggestion } from './LlmSuggestions'
import { POPULAR_LOCAL_MODELS } from '../constants/models'

interface InstallingStatus {
  status: string
  percentage: number
  message: string
}

interface OllamaSetupProps {
  model: LlmSuggestion
  allModels?: LlmSuggestion[]
  onBack: () => void
  onConfirm: (modelName: string) => void
  onCancel: () => void
  installingStatus: InstallingStatus | null
}

export const OllamaSetup: React.FC<OllamaSetupProps> = ({
  model,
  allModels = [],
  onBack,
  onConfirm,
  onCancel,
  installingStatus,
}) => {
  const [selectedModelName, setSelectedModelName] = useState<string>(model.name)
  const [deviceModels, setDeviceModels] = useState<{ name: string; size_gb: number; parameter_size: string }[]>([])

  // Load models installed in Ollama on this device
  useEffect(() => {
    fetch('http://localhost:8008/onboard/installed-models')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setDeviceModels(data)
        }
      })
      .catch(() => {})
  }, [])

  // Sync state whenever selected model prop changes
  useEffect(() => {
    if (model?.name) {
      setSelectedModelName(model.name)
    }
  }, [model?.name])

  // Aggregate all available models from props, catalog, and device models
  const combinedModelList = useMemo(() => {
    const list: LlmSuggestion[] = []
    const seenNames = new Set<string>()

    // 1. Ensure the currently selected model is always present at the very top
    if (model && model.name) {
      list.push(model)
      seenNames.add(model.name.toLowerCase())
    }

    // 2. Add device models
    deviceModels.forEach(dm => {
      if (!seenNames.has(dm.name.toLowerCase())) {
        list.push({
          name: dm.name,
          size: `${dm.parameter_size || ''} (~${dm.size_gb}GB)`,
          description: `Installed on local machine via Ollama (${dm.name}). Ready for instant zero-download execution.`,
          gpu_accel: 'Hardware Accelerated',
        })
        seenNames.add(dm.name.toLowerCase())
      }
    })

    // 3. Add all suggestions passed from parent
    allModels.forEach(m => {
      if (m && m.name && !seenNames.has(m.name.toLowerCase())) {
        list.push(m)
        seenNames.add(m.name.toLowerCase())
      }
    })

    // 4. Add full catalog models from constants
    POPULAR_LOCAL_MODELS.forEach(m => {
      if (!seenNames.has(m.display_name.toLowerCase()) && !seenNames.has(m.id.toLowerCase())) {
        list.push({
          name: m.display_name,
          size: m.parameter_size ? `${m.parameter_size} (~${m.size_gb || 4}GB)` : 'Local',
          description: m.description || 'Locally executed open-weight model.',
          gpu_accel: 'Hardware Accelerated',
        })
        seenNames.add(m.display_name.toLowerCase())
      }
    })

    return list
  }, [model, allModels, deviceModels])

  const currentModel = useMemo(() => {
    return (
      combinedModelList.find(
        m => m.name === selectedModelName || m.name.toLowerCase() === selectedModelName.toLowerCase()
      ) || model
    )
  }, [combinedModelList, selectedModelName, model])

  if (installingStatus) {
    const isInstalling = installingStatus.status === 'installing'
    const isDownloading = installingStatus.status === 'downloading'

    return (
      <div className="flex flex-col items-center justify-center min-h-[70vh] py-8 px-4 w-full max-w-xl text-left font-['Clash_Display',sans-serif] text-black animate-fadeIn">
        <div className="bg-white border border-[#bdbdbd] rounded-2xl p-8 w-full shadow-sm space-y-6">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
              {isInstalling ? 'Environment Preparation' : isDownloading ? 'Downloading Model Weights' : 'Setup in Progress'}
            </span>
            <h2 className="text-2xl font-bold text-black mt-1">
              {isInstalling ? 'Configuring Ollama...' : `Pulling ${currentModel.name}`}
            </h2>
          </div>

          <div className="space-y-4">
            {/* Progress status */}
            <div className="space-y-2">
              <div className="w-full h-2.5 bg-[#faf5ea] border border-[#bdbdbd]/60 rounded-full overflow-hidden">
                <div
                  className="h-full bg-black transition-all duration-300"
                  style={{ width: `${Math.min(installingStatus.percentage, 100)}%` }}
                />
              </div>

              <div className="flex justify-between items-center text-xs font-semibold font-sans">
                <span className="text-neutral-600 uppercase">{installingStatus.status}</span>
                <span className="text-black font-mono">{installingStatus.percentage}%</span>
              </div>
            </div>

            {/* Console output */}
            <div className="bg-[#faf5ea] border border-[#bdbdbd] rounded-xl p-3.5 font-mono text-xs text-neutral-700 min-h-[70px] max-h-[120px] overflow-y-auto break-all">
              <span className="text-neutral-400 font-bold mr-1.5">&gt;</span>
              {installingStatus.message}
            </div>

            {/* Cancel Button */}
            <div className="flex justify-end pt-2">
              <button
                onClick={onCancel}
                className="bg-white hover:bg-neutral-100 text-red-600 border border-red-200 rounded-xl px-4 py-2 text-xs font-medium transition-all active:scale-95"
              >
                Cancel Setup
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] py-8 px-4 w-full max-w-xl text-left font-['Clash_Display',sans-serif] text-black animate-fadeIn">
      {/* Back button */}
      <div className="w-full flex justify-start mb-4">
        <button
          onClick={onBack}
          className="text-neutral-600 hover:text-black flex items-center gap-1.5 text-xs font-medium transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Back to Recommendations
        </button>
      </div>

      <div className="bg-white border border-[#bdbdbd] rounded-2xl p-8 w-full shadow-sm space-y-6">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
            Model Setup & Confirmation
          </span>
          <h2 className="text-2xl font-bold text-black mt-1">
            Configure {currentModel.name}
          </h2>
          <p className="text-neutral-600 text-xs mt-1 font-sans">
            Confirm your local model selection to initialize private zero-latency inference on this workstation.
          </p>
        </div>

        {/* Selected Model Detail Card */}
        <div className="p-4 bg-[#faf5ea] border border-[#bdbdbd] rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm text-black">{currentModel.name}</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white border border-[#bdbdbd] text-neutral-700">
              {currentModel.size}
            </span>
          </div>
          <p className="text-xs text-neutral-600 font-sans leading-relaxed">
            {currentModel.description}
          </p>
          <div className="pt-2 border-t border-[#bdbdbd]/40 flex items-center justify-between text-[11px] font-sans text-neutral-500">
            <span>Hardware Execution:</span>
            <span className="text-emerald-700 font-semibold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {currentModel.gpu_accel || 'Supported'}
            </span>
          </div>
        </div>

        {/* Dropdown Selector */}
        <div>
          <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600 block mb-2">
            Select / Switch Model Variant
          </label>
          <select
            value={selectedModelName}
            onChange={e => setSelectedModelName(e.target.value)}
            className="w-full bg-[#faf5ea] border border-[#bdbdbd] rounded-xl p-3 text-black text-xs font-medium outline-none focus:border-black transition-all cursor-pointer font-sans"
          >
            {combinedModelList.map(m => (
              <option key={m.name} value={m.name}>
                {m.name} {m.size ? `[${m.size}]` : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Action Button */}
        <div className="flex justify-end pt-2">
          <button
            onClick={() => onConfirm(selectedModelName)}
            className="bg-black hover:bg-neutral-800 text-white rounded-xl px-6 py-3 text-xs font-medium transition-all shadow-sm active:scale-95"
          >
            Confirm & Initialize
          </button>
        </div>
      </div>
    </div>
  )
}
