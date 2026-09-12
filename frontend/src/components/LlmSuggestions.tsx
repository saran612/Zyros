import React, { useState, useMemo } from 'react'
import { POPULAR_LOCAL_MODELS } from '../constants/models'

interface LlmSuggestion {
  name: string
  size: string
  description: string
  gpu_accel: string
}

interface LlmSuggestionsProps {
  suggestions: LlmSuggestion[]
  onGoToByok: () => void
  onSelectModel: (model: LlmSuggestion) => void
  hasApiKeyConfigured: boolean
}

export type { LlmSuggestion }

export const LlmSuggestions: React.FC<LlmSuggestionsProps> = ({
  suggestions,
  onGoToByok,
  onSelectModel,
  hasApiKeyConfigured,
}) => {
  const [activeTab, setActiveTab] = useState<'local' | 'cloud'>('local')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [customModelText, setCustomModelText] = useState<string>('')
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState<boolean>(false)
  const [deviceModels, setDeviceModels] = useState<{ name: string; size_gb: number; parameter_size: string }[]>([])

  // Load models installed in Ollama on this device
  React.useEffect(() => {
    fetch('http://localhost:8008/onboard/installed-models')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setDeviceModels(data)
        }
      })
      .catch(() => {})
  }, [])

  // Map on-device installed models, hardware suggestions, and popular models into unified items
  const allModelsList = useMemo(() => {
    const list: (LlmSuggestion & { category: string; id: string; isInstalledOnDevice?: boolean })[] = []

    // 1. Add all on-device Ollama models first
    deviceModels.forEach(dm => {
      list.push({
        name: dm.name,
        id: dm.name,
        size: `${dm.parameter_size || ''} (~${dm.size_gb}GB VRAM/RAM)`,
        description: `Installed on local machine via Ollama (${dm.name}). Ready for instant zero-download execution.`,
        gpu_accel: 'Hardware Accelerated',
        category: 'recommended',
        isInstalledOnDevice: true,
      })
    })

    // 2. Add hardware recommended models
    suggestions.forEach(s => {
      if (!list.some(item => item.name.toLowerCase() === s.name.toLowerCase() || item.id === s.name)) {
        list.push({
          ...s,
          id: s.name.toLowerCase().replace(/[^a-z0-9:._-]/g, '').replace(/\s+/g, ':'),
          category: 'recommended',
          isInstalledOnDevice: false,
        })
      }
    })

    // 3. Add catalog models if not already present
    POPULAR_LOCAL_MODELS.forEach(m => {
      const exists = list.some(
        item => item.name.toLowerCase() === m.display_name.toLowerCase() || item.id === m.id
      )
      if (!exists) {
        list.push({
          name: m.display_name,
          id: m.id,
          size: m.parameter_size ? `${m.parameter_size} (~${m.size_gb || 4}GB)` : 'Local',
          description: m.description || 'Open-weight model optimized for local inference.',
          gpu_accel: 'Auto (Metal / Vulkan / CUDA / CPU)',
          category: m.category || 'general',
          isInstalledOnDevice: false,
        })
      }
    })

    return list
  }, [suggestions, deviceModels])

  const filteredModels = useMemo(() => {
    const matched = allModelsList.filter(item => {
      const matchesCategory =
        selectedCategory === 'all'
          ? true
          : selectedCategory === 'recommended'
          ? item.category === 'recommended' || item.isInstalledOnDevice || suggestions.some(s => s.name === item.name)
          : item.category === selectedCategory

      const query = searchQuery.trim().toLowerCase()
      const matchesSearch =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.size.toLowerCase().includes(query)

      return matchesCategory && matchesSearch
    })

    // Sort: On-device installed models FIRST on top, then recommended, then catalog
    return matched.sort((a, b) => {
      if (a.isInstalledOnDevice && !b.isInstalledOnDevice) return -1
      if (!a.isInstalledOnDevice && b.isInstalledOnDevice) return 1
      const aRec = a.category === 'recommended' || suggestions.some(s => s.name === a.name)
      const bRec = b.category === 'recommended' || suggestions.some(s => s.name === b.name)
      if (aRec && !bRec) return -1
      if (!aRec && bRec) return 1
      return 0
    })
  }, [allModelsList, selectedCategory, searchQuery, suggestions])

  const CATEGORIES = [
    { id: 'all', label: 'All Models', count: allModelsList.length },
    { id: 'recommended', label: 'Recommended for Hardware', count: suggestions.length },
    { id: 'reasoning', label: 'Reasoning & Math (DeepSeek R1 / Phi-4)', count: allModelsList.filter(m => m.category === 'reasoning').length },
    { id: 'coding', label: 'Coding & Development (Qwen Coder / Codestral)', count: allModelsList.filter(m => m.category === 'coding').length },
    { id: 'general', label: 'General Chat (Llama 3 / Mistral / Gemma)', count: allModelsList.filter(m => m.category === 'general').length },
    { id: 'vision', label: 'Vision & Multimodal (LLaVA / Moondream)', count: allModelsList.filter(m => m.category === 'vision').length },
    { id: 'light', label: 'Lightweight & Edge (1B - 3B)', count: allModelsList.filter(m => m.category === 'light').length },
  ]

  const currentCategoryLabel = CATEGORIES.find(c => c.id === selectedCategory)?.label || 'All Models'

  const handleCustomModelSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = customModelText.trim()
    if (!trimmed) return
    onSelectModel({
      name: trimmed,
      size: 'Custom pull',
      description: `Custom model from Ollama registry: ${trimmed}`,
      gpu_accel: 'Auto-detected',
    })
  }

  return (
    <div className="w-full max-w-3xl py-8 px-4 text-left font-['Clash_Display',sans-serif] text-black">
      {/* Brand & Heading */}
      <div className="flex flex-col items-center mb-6 text-center select-none">
        <img src="/assets/images/logo.png" alt="Zyros" className="w-14 h-14 mb-2 object-contain" />
        <h1 className="text-3xl font-semibold text-black tracking-tight">Configure Your Model</h1>
        <p className="text-neutral-600 text-sm mt-1">
          Choose a recommended local open-weight model or configure cloud API access
        </p>
      </div>

      {/* Tabs */}
      <div className="flex justify-center mb-6">
        <div className="inline-flex p-1 bg-white border border-[#bdbdbd] rounded-full shadow-sm">
          <button
            onClick={() => setActiveTab('local')}
            className={`px-5 py-1.5 rounded-full text-xs font-medium transition-all ${
              activeTab === 'local'
                ? 'bg-black text-white shadow-sm'
                : 'text-neutral-600 hover:text-black'
            }`}
          >
            Local Models
          </button>
          <button
            onClick={() => {
              setActiveTab('cloud')
              onGoToByok()
            }}
            className={`px-5 py-1.5 rounded-full text-xs font-medium transition-all ${
              activeTab === 'cloud'
                ? 'bg-black text-white shadow-sm'
                : 'text-neutral-600 hover:text-black'
            }`}
          >
            Cloud Models (BYOK)
          </button>
        </div>
      </div>

      {/* Local Models Catalog Container */}
      <div className="bg-white border border-[#bdbdbd] rounded-2xl p-6 shadow-sm space-y-4">
        {/* Header with Category Dropdown */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-100">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500 block">
              Local Model Selection
            </span>
            <span className="text-xs text-neutral-500 font-medium mt-0.5 block">
              {filteredModels.length} models available
            </span>
          </div>

          {/* Category Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
              className="inline-flex items-center justify-between gap-2 px-3.5 py-1.5 bg-[#faf5ea] border border-[#bdbdbd] hover:border-black rounded-xl text-xs font-medium text-black transition-all shadow-sm min-w-[190px]"
            >
              <span className="truncate">{currentCategoryLabel}</span>
              <svg
                className={`w-3.5 h-3.5 text-neutral-500 transition-transform ${
                  isCategoryDropdownOpen ? 'rotate-180' : ''
                }`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth="2"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            {isCategoryDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-64 bg-white border border-[#bdbdbd] rounded-xl shadow-xl py-1.5 z-30 overflow-hidden">
                {CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.id)
                      setIsCategoryDropdownOpen(false)
                    }}
                    className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between transition-colors ${
                      selectedCategory === cat.id
                        ? 'bg-black text-white font-semibold'
                        : 'text-neutral-700 hover:bg-[#faf5ea]'
                    }`}
                  >
                    <span className="truncate">{cat.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                        selectedCategory === cat.id
                          ? 'bg-neutral-800 text-neutral-200'
                          : 'bg-neutral-100 text-neutral-500'
                      }`}
                    >
                      {cat.count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <input
            type="text"
            placeholder="Search models (e.g. DeepSeek, Qwen Coder, 8B, Vision)..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full px-3.5 py-2 pl-9 text-xs bg-[#faf5ea] border border-[#bdbdbd] rounded-xl text-black focus:outline-none focus:border-black font-sans placeholder:text-neutral-400"
          />
          <svg
            className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
        </div>

        {/* Models List */}
        <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
          {filteredModels.length === 0 ? (
            <div className="p-6 text-center text-xs text-neutral-500 border border-dashed border-[#bdbdbd] rounded-xl">
              No models found matching "{searchQuery}". Try a different search term or category.
            </div>
          ) : (
            filteredModels.map((model, idx) => {
              const isInstalled = (model as any).isInstalledOnDevice

              return (
                <div
                  key={idx}
                  className={`flex items-center justify-between p-3.5 border rounded-xl transition-all group ${
                    isInstalled
                      ? 'bg-emerald-50/40 border-emerald-300 hover:border-emerald-600 shadow-sm'
                      : 'border-[#bdbdbd] hover:border-black bg-transparent'
                  }`}
                >
                  <div className="flex flex-col pr-3 max-w-[75%]">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-black">{model.name}</span>
                      <span className="text-[10px] font-medium bg-[#faf5ea] border border-[#bdbdbd]/80 px-2 py-0.5 rounded-full text-neutral-700">
                        {model.size}
                      </span>
                      {isInstalled && (
                        <span className="text-[10px] font-bold tracking-wide px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                          Available on Device
                        </span>
                      )}
                    </div>
                    <p className="text-neutral-600 text-xs mt-1 font-sans line-clamp-1">
                      {model.description}
                    </p>
                  </div>

                  <button
                    onClick={() => onSelectModel(model)}
                    className={`rounded-full px-4 py-1.5 text-xs font-medium transition-all shrink-0 active:scale-95 ${
                      isInstalled
                        ? 'bg-black text-white hover:opacity-85 shadow-sm'
                        : 'bg-transparent hover:bg-black hover:text-white text-black border border-[#bdbdbd] hover:border-black'
                    }`}
                  >
                    {isInstalled ? 'Select Active' : 'Configure'}
                  </button>
                </div>
              )
            })
          )}
        </div>

        {/* Custom Model Direct Input */}
        <form onSubmit={handleCustomModelSubmit} className="pt-3 border-t border-neutral-100 flex gap-2">
          <input
            type="text"
            placeholder="Or enter any custom model tag (e.g. deepseek-r1:8b)"
            value={customModelText}
            onChange={e => setCustomModelText(e.target.value)}
            className="flex-1 px-3 py-1.5 text-xs bg-[#faf5ea] border border-[#bdbdbd] rounded-lg text-black focus:outline-none focus:border-black font-mono placeholder:text-neutral-400"
          />
          <button
            type="submit"
            disabled={!customModelText.trim()}
            className="px-3.5 py-1.5 bg-black text-white text-xs font-medium rounded-lg hover:opacity-85 disabled:opacity-40 transition-all"
          >
            Select
          </button>
        </form>

        {/* Footer info link */}
        <div className="pt-2 border-t border-neutral-100 flex items-center justify-between">
          <button
            onClick={onGoToByok}
            className="text-xs text-neutral-600 hover:text-black font-medium underline transition-colors"
          >
            {hasApiKeyConfigured ? 'Change Cloud API Key' : 'Prefer to use OpenAI / Claude / Gemini API?'}
          </button>
        </div>
      </div>
    </div>
  )
}
