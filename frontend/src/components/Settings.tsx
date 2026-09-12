import React, { useState, useEffect, useMemo } from 'react'
import { POPULAR_LOCAL_MODELS, type SuggestedModel } from '../constants/models'

const BACKEND_URL = 'http://localhost:8008'

interface UserProfile {
  name: string
  profile_pic: string
  role_use_case: string
  experience_level: string
  created_at?: string
}

interface InstalledModel {
  name: string
  display_name: string
  size_gb?: number
  parameter_size?: string
}

interface CloudKeyConfig {
  provider: string
  key_last4?: string
  verified_at?: string
}

const ROLE_LABELS: Record<string, string> = {
  developer: 'Developer',
  sysadmin: 'Sysadmin',
  homelab: 'Homelab / Self-hoster',
  student: 'Student',
  'desktop-user': 'Just a regular desktop user',
}

const EXPERIENCE_LABELS: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  'power-user': 'Power User',
  'sysadmin-pro': 'Sysadmin-Pro',
}

const CLOUD_PROVIDERS = [
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'gemini', label: 'Gemini' },
  { value: 'groq', label: 'Groq' },
]

interface SettingsProps {
  onBack?: () => void
  onNavigateHome?: () => void
  onModelDownloadTriggered?: (modelName: string) => void
}

export const Settings: React.FC<SettingsProps> = ({ onBack, onNavigateHome, onModelDownloadTriggered }) => {
  const [activeSection, setActiveSection] = useState<'profile' | 'preferences' | 'local' | 'cloud'>('local')

  // Profile state
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null)
  const [profileLoading, setProfileLoading] = useState<boolean>(true)
  const [profileError, setProfileError] = useState<string>('')

  // Preferences state
  const [alwaysApprove, setAlwaysApprove] = useState<boolean>(false)
  const [prefLoading, setPrefLoading] = useState<boolean>(false)
  const [prefError, setPrefError] = useState<string>('')

  // Local models state
  const [installedModels, setInstalledModels] = useState<InstalledModel[]>([])
  const [suggestedModels, setSuggestedModels] = useState<SuggestedModel[]>([])
  const [localLoading, setLocalLoading] = useState<boolean>(true)
  const [localError, setLocalError] = useState<string>('')
  const [deletingModel, setDeletingModel] = useState<string | null>(null)

  // Local model search & category dropdown filter
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [customModelInput, setCustomModelInput] = useState<string>('')
  const [isCategoryMenuOpen, setIsCategoryMenuOpen] = useState<boolean>(false)

  // Cloud models state
  const [cloudKeys, setCloudKeys] = useState<Record<string, CloudKeyConfig>>({})
  const [openForms, setOpenForms] = useState<Record<string, boolean>>({})
  const [keyInputs, setKeyInputs] = useState<Record<string, string>>({})
  const [verifyingProvider, setVerifyingProvider] = useState<string | null>(null)
  const [cloudErrors, setCloudErrors] = useState<Record<string, string>>({})
  const [cloudLoading, setCloudLoading] = useState<boolean>(true)

  const formatDate = (iso?: string) => {
    if (!iso) return '—'
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return '—'
    return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  }

  // Load Profile
  const loadProfile = async () => {
    setProfileLoading(true)
    setProfileError('')
    try {
      const res = await fetch(`${BACKEND_URL}/linux/users`)
      if (!res.ok) throw new Error(`Status: ${res.status}`)
      const users = await res.json()
      if (users && users.length > 0) {
        setUserProfile(users[0])
      }
    } catch {
      // Fallback to onboard/status
      try {
        const res2 = await fetch(`${BACKEND_URL}/onboard/status`)
        if (res2.ok) {
          const data = await res2.json()
          setUserProfile({
            name: data.username || 'Zyros User',
            profile_pic: '/assets/profile/profile-1.jpg',
            role_use_case: 'developer',
            experience_level: 'intermediate',
            created_at: new Date().toISOString(),
          })
        }
      } catch (err) {
        console.error('Failed to load profile:', err)
        setProfileError('Could not load profile information.')
      }
    } finally {
      setProfileLoading(false)
    }
  }

  // Load Preferences
  const loadPreferences = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/preferences`)
      if (res.ok) {
        const data = await res.json()
        setAlwaysApprove(!!data.always_approve)
      }
    } catch {
      const stored = localStorage.getItem('zyros_always_approve')
      if (stored !== null) setAlwaysApprove(stored === 'true')
    }
  }

  const toggleAlwaysApprove = async () => {
    const nextVal = !alwaysApprove
    setAlwaysApprove(nextVal)
    setPrefLoading(true)
    setPrefError('')

    try {
      const res = await fetch(`${BACKEND_URL}/preferences`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ always_approve: nextVal }),
      })
      if (!res.ok) throw new Error('Failed to update preferences')
      localStorage.setItem('zyros_always_approve', String(nextVal))
    } catch (err) {
      console.error(err)
      setPrefError('Failed to save preference.')
    } finally {
      setPrefLoading(false)
    }
  }

  // Load Local Models
  const loadLocalModels = async () => {
    setLocalLoading(true)
    setLocalError('')
    try {
      // 1. Fetch on-device installed models from Ollama
      const res = await fetch(`${BACKEND_URL}/onboard/installed-models`)
      if (res.ok) {
        const modelsData = await res.json()
        if (Array.isArray(modelsData)) {
          setInstalledModels(modelsData)
        }
      }

      // 2. Fetch hardware recommendations
      const res2 = await fetch(`${BACKEND_URL}/onboard/status`)
      if (res2.ok) {
        const d2 = await res2.json()
        if (d2.suggestions) {
          setSuggestedModels(
            d2.suggestions.map((s: any) => ({
              id: s.name.toLowerCase().replace(/[^a-z0-9:._-]/g, '').replace(/\s+/g, ':'),
              display_name: s.name,
              description: s.description,
              parameter_size: s.size,
              size_gb: s.size_gb,
              category: 'recommended',
            }))
          )
        }
      }
    } catch (err) {
      console.error('Error loading local models:', err)
      setLocalError('Could not load local models status.')
    } finally {
      setLocalLoading(false)
    }
  }

  const handleDeleteModel = async (modelName: string) => {
    if (!window.confirm(`Delete ${modelName}? This will remove it from disk.`)) return
    setDeletingModel(modelName)
    try {
      const res = await fetch(`${BACKEND_URL}/linux/local-models/${encodeURIComponent(modelName)}`, {
        method: 'DELETE',
      })
      if (!res.ok) throw new Error('Delete failed')
      setInstalledModels(prev => prev.filter(m => m.name !== modelName))
      loadLocalModels()
    } catch (err) {
      console.error('Delete error:', err)
      alert(`Could not delete ${modelName}.`)
    } finally {
      setDeletingModel(null)
    }
  }

  // Load Cloud Keys
  const loadCloudKeys = async () => {
    setCloudLoading(true)
    try {
      const res = await fetch(`${BACKEND_URL}/linux/byok/keys`)
      if (res.ok) {
        const rows: CloudKeyConfig[] = await res.json()
        const mapped: Record<string, CloudKeyConfig> = {}
        rows.forEach(r => {
          mapped[r.provider] = r
        })
        setCloudKeys(mapped)
      }
    } catch (err) {
      console.error('Error fetching cloud keys:', err)
    } finally {
      setCloudLoading(false)
    }
  }

  const handleVerifyKey = async (provider: string) => {
    const key = keyInputs[provider]?.trim()
    if (!key) {
      setCloudErrors(prev => ({ ...prev, [provider]: 'Please enter an API key.' }))
      return
    }

    setVerifyingProvider(provider)
    setCloudErrors(prev => ({ ...prev, [provider]: '' }))

    try {
      const res = await fetch(`${BACKEND_URL}/linux/byok/key`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, api_key: key }),
      })

      if (!res.ok) {
        if (res.status === 401) {
          throw new Error(`That key was rejected by ${provider}.`)
        } else {
          throw new Error('Verification failed. Please check the key.')
        }
      }

      setCloudKeys(prev => ({
        ...prev,
        [provider]: {
          provider,
          key_last4: key.slice(-4),
          verified_at: new Date().toISOString(),
        },
      }))
      setOpenForms(prev => ({ ...prev, [provider]: false }))
      setKeyInputs(prev => ({ ...prev, [provider]: '' }))
    } catch (err: any) {
      setCloudErrors(prev => ({ ...prev, [provider]: err.message || 'Verification failed.' }))
    } finally {
      setVerifyingProvider(null)
    }
  }

  const handleRemoveKey = async (provider: string, label: string) => {
    if (!window.confirm(`Remove the saved ${label} key?`)) return
    try {
      const res = await fetch(`${BACKEND_URL}/linux/byok/key/${encodeURIComponent(provider)}`, {
        method: 'DELETE',
      })
      if (!res.ok) throw new Error('Failed to remove key')
      setCloudKeys(prev => {
        const copy = { ...prev }
        delete copy[provider]
        return copy
      })
    } catch (err) {
      console.error(err)
      alert(`Could not remove the ${label} key.`)
    }
  }

  // Combine installed models, hardware suggestions, and full catalog
  const allAvailableModels = useMemo(() => {
    const combinedMap = new Map<string, SuggestedModel>()

    // 1. First add all installed models from disk to the top
    installedModels.forEach(m => {
      combinedMap.set(m.name, {
        id: m.name,
        display_name: m.display_name || m.name,
        description: `Locally installed model on disk (${m.parameter_size || 'local'}). Ready for instant execution.`,
        parameter_size: m.parameter_size,
        size_gb: m.size_gb,
        category: 'recommended',
      })
    })

    // 2. Next add suggested models from hardware probe
    suggestedModels.forEach(m => {
      if (!combinedMap.has(m.id)) {
        combinedMap.set(m.id, { ...m, category: 'recommended' })
      }
    })

    // 3. Next add full catalog items
    POPULAR_LOCAL_MODELS.forEach(m => {
      if (!combinedMap.has(m.id)) {
        combinedMap.set(m.id, m)
      }
    })

    return Array.from(combinedMap.values())
  }, [installedModels, suggestedModels])

  // Filter and sort models: Available/Installed models ALWAYS appear at the top
  const filteredModels = useMemo(() => {
    const matched = allAvailableModels.filter(m => {
      const matchesCategory =
        selectedCategory === 'all'
          ? true
          : selectedCategory === 'recommended'
          ? suggestedModels.some(s => s.id === m.id || s.display_name === m.display_name) ||
            installedModels.some(inst => inst.name === m.id || inst.name === m.display_name)
          : m.category === selectedCategory

      const query = searchQuery.trim().toLowerCase()
      const matchesSearch =
        !query ||
        m.display_name.toLowerCase().includes(query) ||
        m.id.toLowerCase().includes(query) ||
        (m.description && m.description.toLowerCase().includes(query)) ||
        (m.parameter_size && m.parameter_size.toLowerCase().includes(query))

      return matchesCategory && matchesSearch
    })

    // Sort: Installed models first, then hardware recommended, then alphabetical
    return matched.sort((a, b) => {
      const aInstalled = installedModels.some(
        inst => inst.name === a.id || inst.name === a.display_name || inst.display_name === a.display_name
      )
      const bInstalled = installedModels.some(
        inst => inst.name === b.id || inst.name === b.display_name || inst.display_name === b.display_name
      )
      if (aInstalled && !bInstalled) return -1
      if (!aInstalled && bInstalled) return 1

      const aRecommended = suggestedModels.some(
        s => s.id === a.id || s.display_name === a.display_name
      )
      const bRecommended = suggestedModels.some(
        s => s.id === b.id || s.display_name === b.display_name
      )
      if (aRecommended && !bRecommended) return -1
      if (!aRecommended && bRecommended) return 1

      return 0
    })
  }, [allAvailableModels, selectedCategory, searchQuery, suggestedModels, installedModels])

  const CATEGORIES = [
    { id: 'all', label: 'All Local Models', count: allAvailableModels.length },
    { id: 'recommended', label: 'Recommended for Hardware', count: suggestedModels.length },
    { id: 'reasoning', label: 'Reasoning & Math (DeepSeek R1 / Phi-4)', count: POPULAR_LOCAL_MODELS.filter(m => m.category === 'reasoning').length },
    { id: 'coding', label: 'Coding & Development (Qwen Coder / Codestral)', count: POPULAR_LOCAL_MODELS.filter(m => m.category === 'coding').length },
    { id: 'general', label: 'General Chat (Llama 3 / Mistral / Gemma)', count: POPULAR_LOCAL_MODELS.filter(m => m.category === 'general').length },
    { id: 'vision', label: 'Vision & Multimodal (LLaVA / Moondream)', count: POPULAR_LOCAL_MODELS.filter(m => m.category === 'vision').length },
    { id: 'light', label: 'Lightweight & Edge (1B - 3B)', count: POPULAR_LOCAL_MODELS.filter(m => m.category === 'light').length },
  ]

  const currentCategoryLabel = CATEGORIES.find(c => c.id === selectedCategory)?.label || 'All Models'

  useEffect(() => {
    loadProfile()
    loadPreferences()
    loadLocalModels()
    loadCloudKeys()
  }, [])

  return (
    <div className="flex w-full min-h-screen bg-[#faf5ea] text-black font-['Clash_Display',sans-serif]">
      {/* Left Navigation (30%) */}
      <div className="w-[30%] min-w-[240px] max-w-[320px] border-r border-[#bdbdbd] p-6 sm:p-8 flex flex-col justify-between h-screen overflow-y-auto box-border">
        <div>
          {/* Header */}
          <div className="flex items-center gap-3 mb-8">
            <button
              onClick={onBack || onNavigateHome}
              className="p-1.5 rounded-lg border border-[#bdbdbd] bg-white hover:bg-[#faf5ea] text-black transition-colors"
              title="Back"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
            <h1 className="text-2xl font-semibold text-black tracking-tight m-0">Settings</h1>
          </div>

          {/* Navigation Items */}
          <nav className="flex flex-col gap-1.5">
            {[
              { id: 'local', label: 'Local Models' },
              { id: 'cloud', label: 'Cloud Models' },
              { id: 'preferences', label: 'Preferences' },
              { id: 'profile', label: 'Profile' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveSection(tab.id as any)}
                className={`flex items-center w-full text-left px-4 py-3 rounded-xl font-medium text-sm transition-all ${
                  activeSection === tab.id
                    ? 'bg-black text-white shadow-sm'
                    : 'text-neutral-600 hover:text-black hover:bg-white/60'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Back Link */}
        <button
          onClick={onNavigateHome || onBack}
          className="flex items-center gap-2 text-xs text-neutral-500 hover:text-black transition-colors pt-4 border-t border-[#bdbdbd]/40"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          <span>Return to Chat</span>
        </button>
      </div>

      {/* Right Content Panels (70%) */}
      <div className="flex-1 p-8 sm:p-12 overflow-y-auto h-screen max-w-3xl">
        {/* Local Models Panel */}
        {activeSection === 'local' && (
          <div className="animate-fadeIn space-y-6">
            <div>
              <h2 className="text-2xl font-semibold text-black tracking-tight">Local Models</h2>
              <p className="font-['Playfair_Display',serif] italic text-sm text-neutral-600 mt-1">
                Download and manage open-weight models executed locally on your hardware via Ollama.
              </p>
            </div>

            {localError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
                {localError}
              </div>
            )}

            {/* Installed Models Section */}
            <div className="space-y-3 pt-2">
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
                  Installed Models
                </h3>
                <span className="text-xs text-neutral-500 font-medium">
                  {installedModels.length} on disk
                </span>
              </div>

              {localLoading ? (
                <div className="space-y-2.5">
                  <div className="h-16 bg-white border border-[#bdbdbd] rounded-xl animate-pulse" />
                  <div className="h-16 bg-white border border-[#bdbdbd] rounded-xl animate-pulse" />
                </div>
              ) : installedModels.length === 0 ? (
                <div className="p-6 bg-white border border-[#bdbdbd] border-dashed rounded-xl text-center text-xs text-neutral-500">
                  No local models installed yet. Choose from the catalog below or pull any model.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {installedModels.map(m => (
                    <div
                      key={m.name}
                      className="flex items-center justify-between p-4 bg-white border border-[#bdbdbd] rounded-xl shadow-sm"
                    >
                      <div>
                        <div className="font-semibold text-sm text-black">{m.display_name || m.name}</div>
                        <div className="text-xs text-neutral-500 font-sans mt-0.5">
                          {m.parameter_size ? `${m.parameter_size} parameters` : 'Local model'}
                          {m.size_gb ? ` · ${m.size_gb.toFixed(1)} GB` : ''}
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteModel(m.name)}
                        disabled={deletingModel === m.name}
                        className="px-3 py-1.5 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium transition-colors disabled:opacity-50"
                      >
                        {deletingModel === m.name ? 'Deleting…' : 'Delete'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Custom Model Pull Input Bar */}
            <div className="bg-white border border-[#bdbdbd] rounded-xl p-4 shadow-sm space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-600 block">
                Pull Any Model by Name
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. deepseek-r1:8b, qwen2.5-coder:14b, mistral-nemo:12b"
                  value={customModelInput}
                  onChange={e => setCustomModelInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && customModelInput.trim() && onModelDownloadTriggered) {
                      onModelDownloadTriggered(customModelInput.trim())
                    }
                  }}
                  className="flex-1 px-3.5 py-2 text-xs bg-[#faf5ea] border border-[#bdbdbd] rounded-lg text-black focus:outline-none focus:border-black font-mono placeholder:text-neutral-400"
                />
                <button
                  onClick={() => {
                    if (customModelInput.trim() && onModelDownloadTriggered) {
                      onModelDownloadTriggered(customModelInput.trim())
                    }
                  }}
                  disabled={!customModelInput.trim()}
                  className="px-4 py-2 bg-black text-white text-xs font-medium rounded-lg hover:opacity-85 disabled:opacity-40 transition-all shrink-0"
                >
                  Pull Model
                </button>
              </div>
            </div>

            {/* Model Catalog Header & Category Dropdown */}
            <div className="space-y-3 pt-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
                    Model Catalog & Downloads
                  </h3>
                  <p className="text-xs text-neutral-500 font-sans mt-0.5">
                    Select by category or search through reasoning, coding, chat, and vision models.
                  </p>
                </div>

                {/* Category Filter Dropdown */}
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsCategoryMenuOpen(!isCategoryMenuOpen)}
                    className="inline-flex items-center justify-between gap-2 px-3.5 py-2 bg-white border border-[#bdbdbd] hover:border-black rounded-xl text-xs font-medium text-black transition-all shadow-sm min-w-[180px]"
                  >
                    <span className="truncate">{currentCategoryLabel}</span>
                    <svg
                      className={`w-3.5 h-3.5 text-neutral-500 transition-transform ${
                        isCategoryMenuOpen ? 'rotate-180' : ''
                      }`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      strokeWidth="2"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>

                  {isCategoryMenuOpen && (
                    <div className="absolute right-0 mt-1.5 w-64 bg-white border border-[#bdbdbd] rounded-xl shadow-xl py-1.5 z-30 overflow-hidden">
                      {CATEGORIES.map(cat => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat.id)
                            setIsCategoryMenuOpen(false)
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
                  placeholder="Search models by name, parameters (e.g. 7B, 14B), or specialty..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full px-3.5 py-2 pl-9 text-xs bg-white border border-[#bdbdbd] rounded-xl text-black focus:outline-none focus:border-black font-sans placeholder:text-neutral-400 shadow-sm"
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
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-2.5 text-xs text-neutral-400 hover:text-black"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Filtered Models List */}
              <div className="space-y-2.5 pt-2">
                {filteredModels.length === 0 ? (
                  <div className="p-8 bg-white border border-[#bdbdbd] border-dashed rounded-xl text-center text-xs text-neutral-500">
                    No models found matching "{searchQuery}". Try a different category or pull it directly above.
                  </div>
                ) : (
                  filteredModels.map(s => {
                    const isInstalled = installedModels.some(m => m.name === s.id || m.name === s.display_name)
                    return (
                      <div
                        key={s.id}
                        className="flex items-center justify-between p-4 bg-white border border-[#bdbdbd] hover:border-neutral-500 rounded-xl shadow-sm transition-all group"
                      >
                        <div className="max-w-[75%]">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-black">{s.display_name}</span>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#faf5ea] border border-[#bdbdbd] text-neutral-700">
                              {s.parameter_size || (s.size_gb ? `${s.size_gb}GB` : 'Local')}
                            </span>
                            {s.category === 'reasoning' && (
                              <span className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-purple-50 border border-purple-200 text-purple-700">
                                Reasoning
                              </span>
                            )}
                            {s.category === 'coding' && (
                              <span className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700">
                                Coding
                              </span>
                            )}
                            {s.category === 'vision' && (
                              <span className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-700">
                                Vision
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-neutral-500 font-sans mt-1 line-clamp-2 leading-relaxed">
                            {s.description || `${s.parameter_size || ''} open model optimized for local inference.`}
                          </div>
                        </div>

                        {isInstalled ? (
                          <span className="px-3.5 py-1 text-xs font-medium bg-emerald-50 border border-emerald-300 text-emerald-700 rounded-full shrink-0">
                            Installed
                          </span>
                        ) : (
                          <button
                            onClick={() => {
                              if (onModelDownloadTriggered) {
                                onModelDownloadTriggered(s.id)
                              }
                            }}
                            className="px-4 py-2 rounded-lg bg-black text-white text-xs font-medium hover:opacity-85 transition-all shrink-0 active:scale-95 shadow-sm"
                          >
                            Download
                          </button>
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* Cloud Models Panel */}
        {activeSection === 'cloud' && (
          <div className="animate-fadeIn space-y-6">
            <div>
              <h2 className="text-2xl font-semibold text-black tracking-tight">Cloud Models</h2>
              <p className="font-['Playfair_Display',serif] italic text-sm text-neutral-600 mt-1">
                Bring your own API keys for cloud intelligence providers.
              </p>
            </div>

            {cloudLoading ? (
              <div className="space-y-3">
                <div className="h-16 bg-white border border-[#bdbdbd] rounded-xl animate-pulse" />
                <div className="h-16 bg-white border border-[#bdbdbd] rounded-xl animate-pulse" />
              </div>
            ) : (
              <div className="space-y-4">
                {CLOUD_PROVIDERS.map(p => {
                  const configured = cloudKeys[p.value]
                  const isFormOpen = openForms[p.value]
                  const isVerifying = verifyingProvider === p.value
                  const error = cloudErrors[p.value]

                  return (
                    <div
                      key={p.value}
                      className="bg-white border border-[#bdbdbd] rounded-xl p-4 shadow-sm space-y-3 transition-all"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-base text-black">{p.label}</div>
                          <div className="text-xs font-sans mt-0.5">
                            {configured ? (
                              <span className="text-emerald-600 font-medium">
                                Connected · ••••{configured.key_last4} · verified {formatDate(configured.verified_at)}
                              </span>
                            ) : (
                              <span className="text-neutral-500">Not configured</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {configured && (
                            <button
                              onClick={() => handleRemoveKey(p.value, p.label)}
                              className="px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg border border-transparent hover:border-red-200 transition-colors"
                            >
                              Remove
                            </button>
                          )}
                          <button
                            onClick={() => setOpenForms(prev => ({ ...prev, [p.value]: !prev[p.value] }))}
                            className="px-3.5 py-1.5 text-xs font-medium bg-[#faf5ea] hover:bg-neutral-200/70 border border-[#bdbdbd] text-black rounded-lg transition-colors"
                          >
                            {configured ? 'Update Key' : 'Add Key'}
                          </button>
                        </div>
                      </div>

                      {/* Expandable Key Entry Form */}
                      {isFormOpen && (
                        <div className="pt-3 border-t border-neutral-100 flex flex-col gap-2">
                          <label className="text-xs font-medium text-neutral-700">
                            {p.label} API Key
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="password"
                              placeholder={`Enter your ${p.label} API key`}
                              value={keyInputs[p.value] || ''}
                              onChange={e =>
                                setKeyInputs(prev => ({ ...prev, [p.value]: e.target.value }))
                              }
                              className="flex-1 px-3 py-2 text-xs bg-[#faf5ea] border border-[#bdbdbd] rounded-lg text-black focus:outline-none focus:border-black font-mono"
                            />
                            <button
                              onClick={() => handleVerifyKey(p.value)}
                              disabled={isVerifying}
                              className="px-4 py-2 bg-black text-white text-xs font-medium rounded-lg hover:opacity-85 disabled:opacity-50 transition-all"
                            >
                              {isVerifying ? 'Verifying…' : 'Verify & Save'}
                            </button>
                          </div>
                          {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Preferences Panel */}
        {activeSection === 'preferences' && (
          <div className="animate-fadeIn space-y-6">
            <div>
              <h2 className="text-2xl font-semibold text-black tracking-tight">Preferences</h2>
              <p className="font-['Playfair_Display',serif] italic text-sm text-neutral-600 mt-1">
                Customize runtime permissions and assistant behaviors.
              </p>
            </div>

            <div className="bg-white border border-[#bdbdbd] rounded-xl p-5 shadow-sm flex items-center justify-between">
              <div className="max-w-[80%]">
                <div className="font-semibold text-base text-black">Always approve commands</div>
                <div className="text-xs text-neutral-600 font-sans mt-1 leading-relaxed">
                  When enabled, Zyros executes inspected commands automatically without prompting in chat every time.
                </div>
              </div>

              {/* Toggle Switch */}
              <button
                type="button"
                onClick={toggleAlwaysApprove}
                disabled={prefLoading}
                className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors ${
                  alwaysApprove ? 'bg-black' : 'bg-neutral-300'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                    alwaysApprove ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {prefError && <p className="text-xs text-red-600">{prefError}</p>}
            <p className="text-xs text-neutral-500 font-sans leading-relaxed">
              * Destructive system modifications are always safeguarded and checked against strict safety bounds.
            </p>
          </div>
        )}

        {/* Profile Panel */}
        {activeSection === 'profile' && (
          <div className="animate-fadeIn space-y-6">
            <div>
              <h2 className="text-2xl font-semibold text-black tracking-tight">User Profile</h2>
              <p className="font-['Playfair_Display',serif] italic text-sm text-neutral-600 mt-1">
                Your onboarded persona and workstation preferences.
              </p>
            </div>

            {profileLoading ? (
              <div className="h-44 bg-white border border-[#bdbdbd] rounded-xl animate-pulse" />
            ) : userProfile ? (
              <div className="bg-white border border-[#bdbdbd] rounded-xl p-6 shadow-sm flex flex-col gap-6">
                <div className="flex items-center gap-4">
                  <img
                    src={userProfile.profile_pic || '/assets/profile/profile-1.jpg'}
                    alt={userProfile.name}
                    className="w-16 h-16 rounded-full object-cover border-2 border-black"
                  />
                  <div>
                    <h3 className="text-xl font-semibold text-black capitalize">{userProfile.name}</h3>
                    <span className="inline-block mt-1 text-xs px-2.5 py-0.5 rounded-full bg-[#faf5ea] border border-[#bdbdbd] font-medium text-neutral-700">
                      {ROLE_LABELS[userProfile.role_use_case] || userProfile.role_use_case}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-neutral-100 font-sans text-xs">
                  <div>
                    <span className="text-neutral-500 block">Experience Level</span>
                    <span className="text-black font-semibold mt-0.5 block">
                      {EXPERIENCE_LABELS[userProfile.experience_level] || userProfile.experience_level}
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">Member Since</span>
                    <span className="text-black font-semibold mt-0.5 block">
                      {formatDate(userProfile.created_at)}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-neutral-500">No profile registered.</p>
            )}

            {profileError && <p className="text-xs text-red-600">{profileError}</p>}
          </div>
        )}
      </div>
    </div>
  )
}
