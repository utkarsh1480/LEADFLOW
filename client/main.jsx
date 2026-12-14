import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Layers,
  Webhook,
  Users,
  UserCheck,
  Copy,
  UserMinus,
  X,
  FlaskConical,
  RotateCcw,
  RefreshCw,
  Unplug,
  ShieldCheck,
  CircleCheck,
  CircleAlert,
  LoaderCircle,
} from 'lucide-react'
import { CampaignDetails, CampaignQueue } from './CampaignQueue'
import {
  getHealth,
  getCampaigns,
  getCampaignDetails,
  resetDemo,
  sendWebhook,
  getErrorMessage,
} from './api'
import './style.css'

const metrics = [
  { key: 'total', label: 'Total leads', Icon: Users, color: 'indigo' },
  { key: 'eligible', label: 'Eligible leads', Icon: UserCheck, color: 'green' },
  { key: 'duplicates', label: 'Duplicate leads', Icon: Copy, color: 'amber' },
  { key: 'optedOut', label: 'Opted-out leads', Icon: UserMinus, color: 'rose' },
]

function metricTotal(campaigns, key) {
  let total = 0
  for (const campaign of campaigns) {
    total += campaign[key]
  }
  return total
}

function webhookNotice({ result, campaign }) {
  if (result === 'reused') {
    return {
      title: 'Campaign reused',
      message: campaign.id + ' · Original ID retained. No duplicate added.',
    }
  }
  return {
    title: 'Campaign created',
    message: campaign.id + ' · ' + campaign.eligible + ' eligible leads awaiting approval.',
  }
}

function App() {
  const [demo, setDemo] = useState(false)
  const [campaigns, setCampaigns] = useState([])
  const [busyAction, setBusyAction] = useState('load')
  const [notice, setNotice] = useState(null)
  const [selectedCampaign, setSelectedCampaign] = useState(null)

  useEffect(() => {
    runAction('load')
  }, [])

  async function runAction(action, id) {
    setBusyAction(action)
    setNotice(null)
    try {
      if (action === 'details') {
        setSelectedCampaign(await getCampaignDetails(id))
        return
      }

      if (action === 'load') {
        const health = await getHealth()
        setDemo(health.demo)
      } else if (action === 'reset') {
        await resetDemo()
        setNotice({ title: 'Demo reset', message: 'The review queue is empty.' })
      } else {
        const response = await sendWebhook(action)
        setNotice(webhookNotice(response))
      }

      setCampaigns(await getCampaigns())
    } catch (error) {
     
      const retryAction = action === 'fail' ? 'retry' : action
      setNotice({
        title: 'Request failed',
        message: getErrorMessage(error),
        retry: () => runAction(retryAction, id),
      })
    } finally {
      setBusyAction('')
    }
  }

  function actionButton(action, Icon, label, style = '') {
    return (
      <button disabled={!!busyAction} className={style} onClick={() => runAction(action)}>
        {busyAction === action ? <LoaderCircle className="animate-spin" /> : <Icon />}
        {label}
      </button>
    )
  }
  return (
    <>
      <header>
        <div className="wrap flex items-center">
          <span className="logo">
            <Layers size={23} strokeWidth={2.4} />
          </span>
          <b>LeadFlow</b>
          <span className="badge indigo ml-3">{demo ? 'Local Demo' : 'Demo'}</span>
          <span className="connection ml-auto">
            <i />
            Mock integration
          </span>
        </div>
      </header>
      <main className="wrap">
        <div className="intro flex flex-wrap justify-between items-center gap-5">
          <div>
            <h1>Campaign Review Queue</h1>
            <p>Review incoming leads and campaigns awaiting approval.</p>
          </div>
          {actionButton('simulate', Webhook, 'Simulate Webhook', 'primary')}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {metrics.map(({ key, label, Icon, color }) => (
            <section className="metric" key={key}>
              <span className={'icon ' + color}>
                <Icon size={22} />
              </span>
              <div>
                {label}
                <strong>{busyAction === 'load' ? '…' : metricTotal(campaigns, key)}</strong>
              </div>
            </section>
          ))}
        </div>
        {notice && (
          <div role="status" className={'notice ' + (notice.retry ? 'rose' : 'green')}>
            {notice.retry ? <CircleAlert /> : <CircleCheck />}
            <div className="grow">
              <strong>{notice.title}</strong> {notice.message}
            </div>
            {notice.retry && (
              <button disabled={!!busyAction} onClick={notice.retry}>
                <RefreshCw />
                Retry
              </button>
            )}
            <button aria-label="Dismiss" className="plain" onClick={() => setNotice(null)}>
              <X />
            </button>
          </div>
        )}
        <CampaignQueue
          campaigns={campaigns}
          busyAction={busyAction}
          onViewDetails={(id) => runAction('details', id)}
        />
        <section className="controls">
          <h2>
            <FlaskConical size={20} color="#584bdf" />
            Demo controls
          </h2>
          <div className="flex flex-wrap gap-3">
            {actionButton('replay', RefreshCw, 'Replay Same Webhook')}
            {demo && actionButton('fail', Unplug, 'Simulate API Failure', 'danger')}
            {demo && actionButton('reset', RotateCcw, 'Reset Demo', 'sm:ml-auto')}
          </div>
        </section>
        <footer>
          <ShieldCheck size={16} />
          Synthetic data only. No live calls or campaigns.
        </footer>
        {selectedCampaign && (
          <CampaignDetails campaign={selectedCampaign} close={() => setSelectedCampaign(null)} />
        )}
      </main>
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
