'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import {
  getSchedule,
  getScheduleLogs,
  pauseSchedule,
  resumeSchedule,
  updateScheduleMessage,
  listSchedules,
  cronToHuman,
  type Schedule,
  type ExecutionLog,
} from '@/lib/scheduler'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import {
  HiCog6Tooth,
  HiPaperAirplane,
  HiXMark,
  HiChevronDown,
  HiChevronUp,
  HiArrowTopRightOnSquare,
  HiClock,
  HiEnvelope,
  HiNewspaper,
  HiSignal,
  HiCheck,
  HiExclamationTriangle,
  HiInformationCircle,
  HiArrowPath,
  HiTag,
  HiPlusCircle,
  HiXCircle,
  HiBolt,
} from 'react-icons/hi2'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MANAGER_AGENT_ID = '699d47d3baf0a6ab6d7f975c'
const RESEARCH_AGENT_ID = '699d47b057d5fd468c9cf678'
const EMAIL_AGENT_ID = '699d47c1b180522b55d44678'
const INITIAL_SCHEDULE_ID = '699d47d9399dfadeac38ed1b'
const CRON_EXPRESSION = '*/10 * * * *'

const LS_KEY_SETTINGS = 'ainews_settings'
const LS_KEY_HISTORY = 'ainews_history'
const LS_KEY_SCHEDULE_ID = 'ainews_schedule_id'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface NewsItem {
  headline: string
  summary: string
  source_url: string
  category: string
}

interface DigestEntry {
  id: string
  timestamp: string
  newsCount: number
  newsItems: NewsItem[]
  emailSubject: string
  recipientEmail: string
  digestStatus: string
  statusMessage: string
}

interface Settings {
  recipientEmail: string
  keywords: string[]
}

interface Notification {
  type: 'success' | 'error' | 'info'
  message: string
}

// ---------------------------------------------------------------------------
// Sample Data
// ---------------------------------------------------------------------------

const SAMPLE_DIGESTS: DigestEntry[] = [
  {
    id: 'sample-1',
    timestamp: new Date(Date.now() - 600000).toISOString(),
    newsCount: 5,
    newsItems: [
      { headline: 'OpenAI Launches GPT-5 with Enhanced Reasoning', summary: 'OpenAI has announced its latest model, GPT-5, featuring improved multi-step reasoning, reduced hallucinations, and 2x context window. Available to ChatGPT Plus users immediately.', source_url: 'https://example.com/gpt5', category: 'LLM' },
      { headline: 'Google DeepMind Achieves Breakthrough in Protein Folding', summary: 'AlphaFold 4 now predicts protein-drug interactions with 95% accuracy, potentially accelerating drug discovery timelines by years.', source_url: 'https://example.com/alphafold4', category: 'Research' },
      { headline: 'NVIDIA Announces Next-Gen AI Chips at GTC 2026', summary: 'The new Blackwell Ultra B300 GPUs deliver 3x training performance over H100s, with 256GB HBM4 memory per chip.', source_url: 'https://example.com/nvidia-b300', category: 'Hardware' },
      { headline: 'EU AI Act Enforcement Begins with First Audits', summary: 'European regulators have started auditing high-risk AI systems under the AI Act, focusing on hiring algorithms and facial recognition.', source_url: 'https://example.com/eu-ai-act', category: 'Regulation' },
      { headline: 'Anthropic Releases Claude Opus 4 Model Family', summary: 'Claude Opus 4 demonstrates state-of-the-art performance on coding, analysis, and long-context tasks, with a 1M token context window.', source_url: 'https://example.com/claude-opus4', category: 'LLM' },
    ],
    emailSubject: 'AI News Digest - Latest Updates',
    recipientEmail: 'user@example.com',
    digestStatus: 'sent',
    statusMessage: 'Digest compiled and emailed successfully.',
  },
  {
    id: 'sample-2',
    timestamp: new Date(Date.now() - 1200000).toISOString(),
    newsCount: 3,
    newsItems: [
      { headline: 'Meta Open-Sources Llama 4 400B', summary: 'Meta releases their largest open-source model yet, with competitive performance against closed-source alternatives on major benchmarks.', source_url: 'https://example.com/llama4', category: 'Open Source' },
      { headline: 'AI-Generated Code Now Powers 40% of GitHub Commits', summary: 'A new study reveals that AI coding assistants now contribute to nearly half of all new code on GitHub, up from 27% last year.', source_url: 'https://example.com/ai-code', category: 'Industry' },
      { headline: 'Startup Raises $2B for Humanoid Robot Factory', summary: 'Figure AI secures record funding to build its first mass-production facility for general-purpose humanoid robots.', source_url: 'https://example.com/figure-ai', category: 'Robotics' },
    ],
    emailSubject: 'AI News Digest - Afternoon Edition',
    recipientEmail: 'user@example.com',
    digestStatus: 'sent',
    statusMessage: 'Digest sent successfully.',
  },
]

// ---------------------------------------------------------------------------
// ErrorBoundary
// ---------------------------------------------------------------------------

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-sm text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ---------------------------------------------------------------------------
// Markdown helpers
// ---------------------------------------------------------------------------

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-2 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-2 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-3 mb-1">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm leading-relaxed">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm leading-relaxed">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Utility: format relative time
// ---------------------------------------------------------------------------

function formatRelativeTime(isoString: string): string {
  if (!isoString) return ''
  try {
    const date = new Date(isoString)
    if (isNaN(date.getTime())) return isoString
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMin = Math.floor(diffMs / 60000)
    if (diffMin < 1) return 'Just now'
    if (diffMin < 60) return `${diffMin}m ago`
    const diffHr = Math.floor(diffMin / 60)
    if (diffHr < 24) return `${diffHr}h ago`
    const diffDay = Math.floor(diffHr / 24)
    return `${diffDay}d ago`
  } catch {
    return isoString
  }
}

function formatDateTime(isoString: string): string {
  if (!isoString) return ''
  try {
    const date = new Date(isoString)
    if (isNaN(date.getTime())) return isoString
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return isoString
  }
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function NotificationBanner({ notification, onDismiss }: { notification: Notification | null; onDismiss: () => void }) {
  if (!notification) return null
  const bgClass = notification.type === 'success'
    ? 'bg-accent/15 border-accent/30 text-accent'
    : notification.type === 'error'
    ? 'bg-destructive/15 border-destructive/30 text-destructive'
    : 'bg-primary/15 border-primary/30 text-primary'
  const Icon = notification.type === 'success'
    ? HiCheck
    : notification.type === 'error'
    ? HiExclamationTriangle
    : HiInformationCircle
  return (
    <div className={`mx-4 mt-2 px-3 py-2 rounded-sm border flex items-center gap-2 text-sm ${bgClass}`}>
      <Icon className="w-4 h-4 flex-shrink-0" />
      <span className="flex-1">{notification.message}</span>
      <button onClick={onDismiss} className="p-0.5 hover:opacity-70">
        <HiXMark className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}

function DigestCard({
  entry,
  expanded,
  onToggle,
}: {
  entry: DigestEntry
  expanded: boolean
  onToggle: () => void
}) {
  const items = Array.isArray(entry?.newsItems) ? entry.newsItems : []
  const previewItems = items.slice(0, 2)

  return (
    <Card className="border border-border bg-card hover:border-primary/30 transition-colors duration-200">
      <button onClick={onToggle} className="w-full text-left">
        <CardHeader className="py-3 px-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <HiEnvelope className="w-4 h-4 text-primary flex-shrink-0" />
              <span className="text-xs text-muted-foreground">{formatRelativeTime(entry?.timestamp ?? '')}</span>
              <Badge variant="secondary" className="text-xs px-1.5 py-0">
                {entry?.newsCount ?? 0} items
              </Badge>
              {entry?.digestStatus === 'sent' && (
                <Badge variant="outline" className="text-xs px-1.5 py-0 border-accent/40 text-accent">
                  Sent
                </Badge>
              )}
            </div>
            <div className="flex-shrink-0 ml-2">
              {expanded ? <HiChevronUp className="w-4 h-4 text-muted-foreground" /> : <HiChevronDown className="w-4 h-4 text-muted-foreground" />}
            </div>
          </div>
          {entry?.emailSubject && (
            <p className="text-sm font-medium text-foreground mt-1 truncate">{entry.emailSubject}</p>
          )}
        </CardHeader>
      </button>

      {!expanded && previewItems.length > 0 && (
        <CardContent className="pt-0 pb-3 px-4">
          {previewItems.map((item, idx) => (
            <div key={idx} className="flex items-start gap-1.5 mb-1.5">
              <span className="text-primary text-xs mt-0.5">--</span>
              <p className="text-xs text-muted-foreground truncate">{item?.headline ?? ''}</p>
            </div>
          ))}
          {items.length > 2 && (
            <p className="text-xs text-muted-foreground/60 ml-4">+{items.length - 2} more...</p>
          )}
        </CardContent>
      )}

      {expanded && (
        <CardContent className="pt-0 pb-4 px-4">
          <Separator className="mb-3" />
          <div className="flex items-center gap-2 mb-3 text-xs text-muted-foreground">
            <HiClock className="w-3.5 h-3.5" />
            <span>{formatDateTime(entry?.timestamp ?? '')}</span>
            {entry?.recipientEmail && (
              <>
                <span className="mx-1">|</span>
                <HiEnvelope className="w-3.5 h-3.5" />
                <span>{entry.recipientEmail}</span>
              </>
            )}
          </div>
          <div className="space-y-3">
            {items.map((item, idx) => (
              <div key={idx} className="border-l-2 border-primary/30 pl-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-0.5">
                      {item?.category && (
                        <Badge variant="outline" className="text-[10px] px-1 py-0 border-muted-foreground/30">
                          {item.category}
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm font-medium text-foreground leading-tight">{item?.headline ?? 'Untitled'}</p>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{item?.summary ?? ''}</p>
                  </div>
                  {item?.source_url && item.source_url !== 'sample string' && (
                    <a
                      href={item.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="flex-shrink-0 mt-0.5 p-1 text-primary hover:text-primary/80 transition-colors"
                    >
                      <HiArrowTopRightOnSquare className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
          {entry?.statusMessage && (
            <div className="mt-3 pt-2 border-t border-border">
              <p className="text-xs text-muted-foreground">{renderMarkdown(entry.statusMessage)}</p>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}

function SettingsPanel({
  open,
  onClose,
  settings,
  onSaveSettings,
  schedule,
  scheduleLoading,
  executionLogs,
  onToggleSchedule,
  onRefreshSchedule,
  currentScheduleId,
  emailSaved,
}: {
  open: boolean
  onClose: () => void
  settings: Settings
  onSaveSettings: (s: Settings) => Promise<void>
  schedule: Schedule | null
  scheduleLoading: boolean
  executionLogs: ExecutionLog[]
  onToggleSchedule: () => void
  onRefreshSchedule: () => void
  currentScheduleId: string
  emailSaved: boolean
}) {
  const [localEmail, setLocalEmail] = useState(settings.recipientEmail)
  const [localKeywords, setLocalKeywords] = useState<string[]>(settings.keywords)
  const [keywordInput, setKeywordInput] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setLocalEmail(settings.recipientEmail)
      setLocalKeywords([...settings.keywords])
    }
  }, [open, settings.recipientEmail, settings.keywords])

  const handleSave = async () => {
    setSaving(true)
    await onSaveSettings({ recipientEmail: localEmail, keywords: localKeywords })
    setSaving(false)
  }

  const addKeyword = () => {
    const kw = keywordInput.trim()
    if (kw && !localKeywords.includes(kw)) {
      setLocalKeywords((prev) => [...prev, kw])
    }
    setKeywordInput('')
  }

  const removeKeyword = (kw: string) => {
    setLocalKeywords((prev) => prev.filter((k) => k !== kw))
  }

  const isActive = schedule?.is_active === true
  const logs = Array.isArray(executionLogs) ? executionLogs.slice(0, 5) : []

  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(localEmail)

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-card border-l border-border h-full flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">Settings</h2>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded-sm transition-colors">
            <HiXMark className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-4 space-y-5">
            {/* Recipient Email */}
            <div className="space-y-2">
              <Label className="text-xs font-medium text-foreground uppercase tracking-wide">Recipient Email</Label>
              <Input
                type="email"
                value={localEmail}
                onChange={(e) => setLocalEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-8 text-sm bg-input border-border"
              />
              {localEmail && !isValidEmail && (
                <p className="text-xs text-destructive">Enter a valid email address</p>
              )}
              {emailSaved && isValidEmail && localEmail === settings.recipientEmail && (
                <p className="text-xs text-accent flex items-center gap-1"><HiCheck className="w-3 h-3" /> Email synced with schedule</p>
              )}
            </div>

            {/* Keywords */}
            <div className="space-y-2">
              <Label className="text-xs font-medium text-foreground uppercase tracking-wide">Focus Keywords</Label>
              <div className="flex gap-1.5">
                <Input
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addKeyword(); } }}
                  placeholder="e.g. OpenAI, GPU, LLM"
                  className="h-8 text-sm bg-input border-border flex-1"
                />
                <Button size="sm" variant="secondary" onClick={addKeyword} className="h-8 px-2">
                  <HiPlusCircle className="w-4 h-4" />
                </Button>
              </div>
              {localKeywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {localKeywords.map((kw) => (
                    <Badge key={kw} variant="secondary" className="text-xs px-2 py-0.5 flex items-center gap-1">
                      <HiTag className="w-3 h-3" />
                      {kw}
                      <button onClick={() => removeKeyword(kw)} className="ml-0.5 hover:text-destructive">
                        <HiXCircle className="w-3 h-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <Button onClick={handleSave} disabled={saving || !isValidEmail || !localEmail} className="w-full h-8 text-sm">
              {saving ? (
                <span className="flex items-center gap-2"><HiArrowPath className="w-3.5 h-3.5 animate-spin" /> Saving...</span>
              ) : (
                'Save Settings'
              )}
            </Button>

            <Separator />

            {/* Schedule Management */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium text-foreground uppercase tracking-wide">Schedule</Label>
                <button onClick={onRefreshSchedule} className="p-1 hover:bg-muted rounded-sm transition-colors" title="Refresh">
                  <HiArrowPath className={`w-3.5 h-3.5 text-muted-foreground ${scheduleLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-accent' : 'bg-muted-foreground/40'}`} />
                    <span className="text-sm text-foreground">{isActive ? 'Active' : 'Paused'}</span>
                  </div>
                  <Switch
                    checked={isActive}
                    onCheckedChange={onToggleSchedule}
                    disabled={scheduleLoading || (!emailSaved && !isActive)}
                  />
                </div>
                {!emailSaved && !isActive && (
                  <p className="text-xs text-destructive/80 flex items-center gap-1">
                    <HiExclamationTriangle className="w-3 h-3" />
                    Save a recipient email before activating
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="bg-muted/50 rounded-sm p-2">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Frequency</p>
                  <p className="text-xs font-medium text-foreground mt-0.5">{cronToHuman(CRON_EXPRESSION)}</p>
                </div>
                <div className="bg-muted/50 rounded-sm p-2">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Next Run</p>
                  <p className="text-xs font-medium text-foreground mt-0.5">
                    {schedule?.next_run_time ? formatDateTime(schedule.next_run_time) : 'N/A'}
                  </p>
                </div>
              </div>

              <div className="bg-muted/50 rounded-sm p-2">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide mb-0.5">Schedule ID</p>
                <p className="text-[10px] font-mono text-muted-foreground truncate">{currentScheduleId}</p>
              </div>
            </div>

            <Separator />

            {/* Execution Logs */}
            <div className="space-y-2">
              <Label className="text-xs font-medium text-foreground uppercase tracking-wide">Recent Runs</Label>
              {logs.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2">No execution logs yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {logs.map((log) => (
                    <div key={log?.id ?? Math.random()} className="flex items-center gap-2 bg-muted/30 rounded-sm px-2 py-1.5">
                      {log?.success ? (
                        <HiCheck className="w-3.5 h-3.5 text-accent flex-shrink-0" />
                      ) : (
                        <HiXCircle className="w-3.5 h-3.5 text-destructive flex-shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-foreground truncate">{log?.success ? 'Success' : 'Failed'}</p>
                        <p className="text-[10px] text-muted-foreground">{formatDateTime(log?.executed_at ?? '')}</p>
                      </div>
                      <Badge variant="outline" className="text-[10px] px-1 py-0">
                        {log?.response_status ?? '---'}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Separator />

            {/* Agent Info */}
            <div className="space-y-2">
              <Label className="text-xs font-medium text-foreground uppercase tracking-wide">Agents</Label>
              <div className="space-y-1.5">
                {[
                  { name: 'AI News Coordinator', id: MANAGER_AGENT_ID, role: 'Manager -- orchestrates workflow' },
                  { name: 'AI News Research Agent', id: RESEARCH_AGENT_ID, role: 'Searches latest AI news' },
                  { name: 'Email Digest Agent', id: EMAIL_AGENT_ID, role: 'Formats and sends email digest' },
                ].map((agent) => (
                  <div key={agent.id} className="flex items-start gap-2 bg-muted/30 rounded-sm px-2 py-1.5">
                    <HiSignal className="w-3.5 h-3.5 text-primary mt-0.5 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground">{agent.name}</p>
                      <p className="text-[10px] text-muted-foreground">{agent.role}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </ScrollArea>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export default function Page() {
  // State
  const [settings, setSettings] = useState<Settings>({ recipientEmail: '', keywords: [] })
  const [digestHistory, setDigestHistory] = useState<DigestEntry[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [notification, setNotification] = useState<Notification | null>(null)
  const [sending, setSending] = useState(false)
  const [sampleMode, setSampleMode] = useState(false)

  // Schedule state
  const [schedule, setSchedule] = useState<Schedule | null>(null)
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [executionLogs, setExecutionLogs] = useState<ExecutionLog[]>([])
  const [currentScheduleId, setCurrentScheduleId] = useState(INITIAL_SCHEDULE_ID)
  const [emailSaved, setEmailSaved] = useState(false)

  // Active agent tracking
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Mounted ref for safe time formatting
  const [mounted, setMounted] = useState(false)

  // Auto-dismiss notification
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 4000)
      return () => clearTimeout(timer)
    }
  }, [notification])

  // Load settings, history, and schedule from localStorage on mount
  useEffect(() => {
    setMounted(true)
    try {
      const savedSettings = localStorage.getItem(LS_KEY_SETTINGS)
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings)
        setSettings({
          recipientEmail: parsed?.recipientEmail ?? '',
          keywords: Array.isArray(parsed?.keywords) ? parsed.keywords : [],
        })
        if (parsed?.recipientEmail) {
          setEmailSaved(true)
        }
      }
    } catch { /* ignore */ }

    try {
      const savedHistory = localStorage.getItem(LS_KEY_HISTORY)
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory)
        if (Array.isArray(parsed)) {
          setDigestHistory(parsed)
        }
      }
    } catch { /* ignore */ }

    try {
      const savedScheduleId = localStorage.getItem(LS_KEY_SCHEDULE_ID)
      if (savedScheduleId) {
        setCurrentScheduleId(savedScheduleId)
      }
    } catch { /* ignore */ }
  }, [])

  // Load schedule data on mount and when schedule ID changes
  const loadScheduleData = useCallback(async () => {
    if (!currentScheduleId) return
    setScheduleLoading(true)
    try {
      const result = await getSchedule(currentScheduleId)
      if (result.success && result.schedule) {
        setSchedule(result.schedule)
      }
    } catch { /* ignore */ }

    try {
      const logsResult = await getScheduleLogs(currentScheduleId, { limit: 5 })
      if (logsResult.success) {
        setExecutionLogs(Array.isArray(logsResult.executions) ? logsResult.executions : [])
      }
    } catch { /* ignore */ }
    setScheduleLoading(false)
  }, [currentScheduleId])

  useEffect(() => {
    loadScheduleData()
  }, [loadScheduleData])

  // Save settings handler
  const handleSaveSettings = async (newSettings: Settings) => {
    setSettings(newSettings)
    localStorage.setItem(LS_KEY_SETTINGS, JSON.stringify(newSettings))

    // Sync email into schedule message
    if (newSettings.recipientEmail) {
      const newMessage = `Trigger the AI news research and email digest workflow. Search for the latest breaking AI news from the last 10 minutes and send a formatted bullet-point digest email to ${newSettings.recipientEmail}.`
      try {
        const result = await updateScheduleMessage(currentScheduleId, newMessage)
        if (result.success && result.newScheduleId) {
          setCurrentScheduleId(result.newScheduleId)
          localStorage.setItem(LS_KEY_SCHEDULE_ID, result.newScheduleId)
          if (result.schedule) {
            setSchedule(result.schedule)
          }
          setEmailSaved(true)
          setNotification({ type: 'success', message: 'Settings saved. Email synced with schedule.' })
          // Refresh logs with new schedule ID
          try {
            const logsResult = await getScheduleLogs(result.newScheduleId, { limit: 5 })
            if (logsResult.success) {
              setExecutionLogs(Array.isArray(logsResult.executions) ? logsResult.executions : [])
            }
          } catch { /* ignore */ }
        } else {
          setEmailSaved(true)
          setNotification({ type: 'info', message: 'Settings saved locally. Schedule sync failed -- will retry.' })
        }
      } catch {
        setEmailSaved(true)
        setNotification({ type: 'info', message: 'Settings saved locally.' })
      }
    } else {
      setEmailSaved(false)
      setNotification({ type: 'info', message: 'Settings saved.' })
    }
  }

  // Toggle schedule active/paused
  const handleToggleSchedule = async () => {
    if (!currentScheduleId) return
    setScheduleLoading(true)
    try {
      if (schedule?.is_active) {
        await pauseSchedule(currentScheduleId)
      } else {
        await resumeSchedule(currentScheduleId)
      }
      // Refresh schedule list to sync UI state
      const refreshed = await listSchedules()
      if (refreshed.success && Array.isArray(refreshed.schedules)) {
        const found = refreshed.schedules.find((s) => s.id === currentScheduleId)
        if (found) {
          setSchedule(found)
        }
      }
    } catch { /* ignore */ }
    setScheduleLoading(false)
  }

  // Send digest now
  const handleSendDigest = async () => {
    if (!settings.recipientEmail) {
      setNotification({ type: 'error', message: 'Set a recipient email in Settings first.' })
      setSettingsOpen(true)
      return
    }

    setSending(true)
    setActiveAgentId(MANAGER_AGENT_ID)
    setNotification({ type: 'info', message: 'Searching for latest AI news and preparing digest...' })

    try {
      const keywordStr = settings.keywords.length > 0 ? ` Focus on these topics: ${settings.keywords.join(', ')}.` : ''
      const message = `Search for the latest breaking AI news from the last 10 minutes and send a formatted bullet-point email digest to ${settings.recipientEmail}.${keywordStr}`

      const result = await callAIAgent(message, MANAGER_AGENT_ID)

      if (result?.success) {
        const data = result?.response?.result
        const newsItems = Array.isArray(data?.news_items) ? data.news_items : []
        const newsCount = typeof data?.news_count === 'number' ? data.news_count : newsItems.length
        const digestStatus = data?.digest_status ?? data?.status_message ?? 'completed'
        const sentAt = data?.sent_at ?? new Date().toISOString()
        const emailSubject = data?.email_subject ?? 'AI News Digest'
        const recipientEmail = data?.recipient_email ?? settings.recipientEmail
        const statusMessage = data?.status_message ?? ''

        const newEntry: DigestEntry = {
          id: `digest-${Date.now()}`,
          timestamp: sentAt,
          newsCount,
          newsItems: newsItems.map((item: Record<string, unknown>) => ({
            headline: (item?.headline as string) ?? '',
            summary: (item?.summary as string) ?? '',
            source_url: (item?.source_url as string) ?? '',
            category: (item?.category as string) ?? '',
          })),
          emailSubject,
          recipientEmail,
          digestStatus,
          statusMessage,
        }

        setDigestHistory((prev) => {
          const updated = [newEntry, ...prev]
          localStorage.setItem(LS_KEY_HISTORY, JSON.stringify(updated))
          return updated
        })
        setExpandedId(newEntry.id)
        setNotification({ type: 'success', message: `Digest sent with ${newsCount} news items.` })
      } else {
        const errMsg = result?.error ?? result?.response?.message ?? 'Failed to generate digest.'
        setNotification({ type: 'error', message: errMsg })
      }
    } catch {
      setNotification({ type: 'error', message: 'Network error. Please try again.' })
    }

    setSending(false)
    setActiveAgentId(null)
  }

  // Display items
  const displayHistory = sampleMode ? SAMPLE_DIGESTS : digestHistory
  const isActive = schedule?.is_active === true

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground flex flex-col" style={{ lineHeight: '1.3' }}>
        {/* Header */}
        <header className="sticky top-0 z-40 border-b border-border bg-card/80 backdrop-blur-sm">
          <div className="max-w-3xl mx-auto flex items-center justify-between px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <HiNewspaper className="w-5 h-5 text-primary" />
              <h1 className="text-sm font-semibold text-foreground tracking-tight">AI News Analyst</h1>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant={isActive ? 'default' : 'secondary'}
                className={`text-[10px] px-2 py-0.5 flex items-center gap-1.5 ${isActive ? 'bg-accent text-accent-foreground' : ''}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-accent-foreground animate-pulse' : 'bg-muted-foreground/50'}`} />
                {mounted ? (isActive ? 'Schedule Active' : 'Schedule Paused') : 'Loading...'}
              </Badge>
              <div className="flex items-center gap-1.5 ml-2">
                <Label htmlFor="sample-toggle" className="text-[10px] text-muted-foreground">Sample Data</Label>
                <Switch
                  id="sample-toggle"
                  checked={sampleMode}
                  onCheckedChange={setSampleMode}
                  className="scale-75"
                />
              </div>
              <button
                onClick={() => setSettingsOpen(true)}
                className="p-1.5 hover:bg-muted rounded-sm transition-colors ml-1"
              >
                <HiCog6Tooth className="w-4.5 h-4.5 text-muted-foreground" />
              </button>
            </div>
          </div>
        </header>

        {/* Notification Banner */}
        <NotificationBanner notification={notification} onDismiss={() => setNotification(null)} />

        {/* Active Agent Indicator */}
        {activeAgentId && (
          <div className="max-w-3xl mx-auto w-full px-4 mt-2">
            <div className="flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-sm px-3 py-2">
              <HiArrowPath className="w-3.5 h-3.5 text-primary animate-spin" />
              <span className="text-xs text-primary">
                AI News Coordinator is working...
              </span>
              <div className="flex gap-1 ml-auto">
                {[RESEARCH_AGENT_ID, EMAIL_AGENT_ID].map((id) => (
                  <span key={id} className="w-1.5 h-1.5 rounded-full bg-primary/40 animate-pulse" />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-4 pb-20">
          {displayHistory.length === 0 ? (
            // Empty state
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-14 h-14 rounded-sm bg-muted flex items-center justify-center mb-4">
                <HiNewspaper className="w-7 h-7 text-muted-foreground/60" />
              </div>
              <h2 className="text-base font-semibold text-foreground mb-1">No digests yet</h2>
              <p className="text-sm text-muted-foreground max-w-xs mb-6 leading-relaxed">
                Your AI-powered news digest will appear here. Click &quot;Send Digest Now&quot; to get your first report, or activate the scheduler for automatic delivery every 10 minutes.
              </p>
              <div className="flex items-center gap-3">
                <Button onClick={handleSendDigest} disabled={sending} size="sm" className="h-8 gap-1.5 text-sm">
                  {sending ? (
                    <><HiArrowPath className="w-3.5 h-3.5 animate-spin" /> Working...</>
                  ) : (
                    <><HiBolt className="w-3.5 h-3.5" /> Send Digest Now</>
                  )}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)} className="h-8 gap-1.5 text-sm">
                  <HiCog6Tooth className="w-3.5 h-3.5" /> Configure
                </Button>
              </div>
            </div>
          ) : (
            // Digest list
            <div className="space-y-2">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Digest History</h2>
                <span className="text-xs text-muted-foreground">{displayHistory.length} {displayHistory.length === 1 ? 'digest' : 'digests'}</span>
              </div>
              {displayHistory.map((entry) => (
                <DigestCard
                  key={entry?.id ?? Math.random()}
                  entry={entry}
                  expanded={expandedId === entry?.id}
                  onToggle={() => setExpandedId(expandedId === entry?.id ? null : (entry?.id ?? null))}
                />
              ))}
            </div>
          )}
        </main>

        {/* Floating Send Button */}
        <div className="fixed bottom-5 right-5 z-30">
          <Button
            onClick={handleSendDigest}
            disabled={sending}
            className="h-10 px-4 gap-2 shadow-lg shadow-primary/20 text-sm"
          >
            {sending ? (
              <><HiArrowPath className="w-4 h-4 animate-spin" /> Sending...</>
            ) : (
              <><HiPaperAirplane className="w-4 h-4" /> Send Digest Now</>
            )}
          </Button>
        </div>

        {/* Settings Panel */}
        <SettingsPanel
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          onSaveSettings={handleSaveSettings}
          schedule={schedule}
          scheduleLoading={scheduleLoading}
          executionLogs={executionLogs}
          onToggleSchedule={handleToggleSchedule}
          onRefreshSchedule={loadScheduleData}
          currentScheduleId={currentScheduleId}
          emailSaved={emailSaved}
        />
      </div>
    </ErrorBoundary>
  )
}
