import { CheckCircle, Clock, Loader2, XCircle } from 'lucide-react'

const statusConfig = {
  queued: {
    label: 'Queued',
    icon: Clock,
    color: 'text-warning',
    bg: 'bg-warning/10',
    border: 'border-warning/30',
    description: 'Waiting in queue...',
  },
  building: {
    label: 'Building',
    icon: Loader2,
    color: 'text-primary',
    bg: 'bg-primary/10',
    border: 'border-primary/30',
    description: 'Installing & building project...',
    spin: true,
  },
  success: {
    label: 'Deployed',
    icon: CheckCircle,
    color: 'text-success',
    bg: 'bg-success/10',
    border: 'border-success/30',
    description: 'Live and running!',
  },
  failed: {
    label: 'Failed',
    icon: XCircle,
    color: 'text-danger',
    bg: 'bg-danger/10',
    border: 'border-danger/30',
    description: 'Deployment encountered an error.',
  },
}

const steps = ['queued', 'building', 'success']

export default function DeployStatus({ status }) {
  const current = statusConfig[status]
  const Icon = current?.icon

  const getStepState = (stepKey) => {
    const stepOrder = ['queued', 'building', 'success']
    const currentIdx = stepOrder.indexOf(status)
    const stepIdx = stepOrder.indexOf(stepKey)
    if (status === 'failed') return stepIdx <= 1 ? 'done' : 'idle'
    if (stepIdx < currentIdx) return 'done'
    if (stepIdx === currentIdx) return 'active'
    return 'idle'
  }

  return (
    <div className="space-y-5">
      {/* Badge */}
      <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-semibold ${current?.bg} ${current?.border} ${current?.color}`}>
        {Icon && (
          <Icon className={`w-4 h-4 ${status === 'building' ? 'animate-spin' : ''}`} />
        )}
        {current?.label}
      </div>

      <p className="text-sm text-gray-400">{current?.description}</p>

      {/* Pipeline Steps */}
      <div className="space-y-3 pt-2">
        {steps.map((step) => {
          const state = getStepState(step)
          const cfg = statusConfig[step]
          const StepIcon = cfg.icon
          const isFailed = status === 'failed' && step === 'building'

          let iconClass = 'text-gray-600'
          let labelClass = 'text-gray-500'
          let lineClass = 'bg-gray-700'

          if (state === 'active') {
            iconClass = cfg.color
            labelClass = 'text-white font-medium'
            lineClass = 'bg-primary'
          } else if (state === 'done') {
            iconClass = 'text-success'
            labelClass = 'text-gray-300'
            lineClass = 'bg-success'
          }
          if (isFailed) {
            iconClass = 'text-danger'
            labelClass = 'text-danger'
          }

          return (
            <div key={step} className="flex items-center gap-3">
              <div className={`flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center border-2 transition-all duration-500 ${
                state === 'active' ? 'border-primary bg-primary/20' :
                state === 'done' ? 'border-success bg-success/20' :
                isFailed ? 'border-danger bg-danger/10' :
                'border-gray-700 bg-gray-800'
              }`}>
                {isFailed
                  ? <XCircle className="w-3.5 h-3.5 text-danger" />
                  : state === 'done'
                  ? <CheckCircle className="w-3.5 h-3.5 text-success" />
                  : <StepIcon className={`w-3.5 h-3.5 ${iconClass} ${state === 'active' && cfg.spin ? 'animate-spin' : ''}`} />
                }
              </div>
              <span className={`text-sm transition-colors duration-300 ${labelClass}`}>
                {cfg.label}
              </span>
            </div>
          )
        })}

        {/* Failed step */}
        {status === 'failed' && (
          <div className="flex items-center gap-3">
            <div className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center border-2 border-danger bg-danger/10">
              <XCircle className="w-3.5 h-3.5 text-danger" />
            </div>
            <span className="text-sm text-danger font-medium">Failed</span>
          </div>
        )}
      </div>
    </div>
  )
}
