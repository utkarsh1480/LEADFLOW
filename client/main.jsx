import axios from 'axios'
import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Layers,
  Webhook,
  Users,
  UserCheck,
  Copy,
  UserMinus,
  Clock3,
  ChevronRight,
  X,
  FlaskConical,
  RotateCcw,
  RefreshCw,
  Unplug,
  ShieldCheck,
  Inbox,
  CircleCheck,
  CircleAlert,
  LoaderCircle,
} from 'lucide-react'
import { fixture } from './fixture'
import './style.css'

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '' })

async function request(url, body, scenario) {
  try {
    const { data } = await api({
      url,
      method: body === undefined ? 'get' : 'post',
      data: body,
      headers: scenario ? { 'X-Demo': scenario } : {},
    })
    return data
  } catch (error) {
    if (!axios.isAxiosError(error) || !error.response) throw error
    const { status, data } = error.response
    throw new Error(status + ' · ' + (data?.error || error.message))
  }
}

const metrics = [
  ['total', 'Total leads', Users, 'indigo'],
  ['eligible', 'Eligible leads', UserCheck, 'green'],
  ['duplicates', 'Duplicate leads', Copy, 'amber'],
  ['optedOut', 'Opted-out leads', UserMinus, 'rose'],
]
const date = (value) =>
  new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
const Pending = () => (
  <span className="badge amber">
    <Clock3 size={14} />
    Pending Approval
  </span>
)

function Details({ item, close }) {
  const ref = useRef()
  useEffect(() => {
    ref.current.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onClose={close}
      aria-label="Campaign details"
      onClick={(e) => {
        if (e.target === ref.current) ref.current.close()
      }}
    >
      <div className="p-6">
        <div className="flex justify-between items-center">
          <h2>Campaign details</h2>
          <button aria-label="Close details" className="plain" onClick={() => ref.current.close()}>
            <X />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3 my-4">
          <strong>{item.campaign_number}</strong>
          <code>{item.id}</code>
          <Pending />
        </div>
        <p>
          Created {date(item.created)} · {item.eligible} of {item.total} eligible · Not started
        </p>
        <div className="overflow-auto mt-6">
          <table>
            <thead>
              <tr>
                {['Customer', 'Mobile', 'Source', 'Eligibility', 'Exclusion reason'].map(
                  (label) => (
                    <th key={label}>{label}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {item.rows.map((row, i) => (
                <tr key={i}>
                  <td>{row.name}</td>
                  <td>{row.mobile}</td>
                  <td>{row.source}</td>
                  <td>
                    <span className={'badge ' + (row.reason ? 'neutral' : 'green')}>
                      {row.reason ? 'Excluded' : 'Eligible'}
                    </span>
                  </td>
                  <td>{row.reason || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </dialog>
  )
}

function App() {
  const [demo, setDemo] = useState(false)
  const [items, setItems] = useState([])
  const [busy, setBusy] = useState('load')
  const [notice, setNotice] = useState(null)
  const [detail, setDetail] = useState(null)
  useEffect(() => {
    run('load')
  }, [])

  async function run(action, id) {
    setBusy(action)
    setNotice(null)
    try {
      if (action === 'load') {
        const health = await request('/api/health')
        setDemo(health.demo)
      }
      if (action === 'details') {
        setDetail(await request('/api/campaigns/' + id))
        return
      }
      if (action === 'reset') {
        await request('/api/demo/reset', {})
        setNotice({ title: 'Demo reset', message: 'The review queue is empty.' })
      } else if (action !== 'load') {
        const isolated = ['fail', 'retry'].includes(action)
        const data = await request('/api/webhook/leads', fixture(isolated), isolated ? action : '')
        const reused = data.result === 'reused'
        setNotice({
          title: reused ? 'Campaign reused' : 'Campaign created',
          message:
            data.campaign.id +
            (reused
              ? ' · Original ID retained. No duplicate added.'
              : ' · ' + data.campaign.eligible + ' eligible leads awaiting approval.'),
        })
      }
      setItems(await request('/api/campaigns'))
    } catch (error) {
      setNotice({
        title: 'Request failed',
        message: error.message,
        retry: () => run(action === 'fail' ? 'retry' : action, id),
      })
    } finally {
      setBusy('')
    }
  }

  function control(action, Icon, label, style = '') {
    return (
      <button disabled={!!busy} className={style} onClick={() => run(action)}>
        {busy === action ? <LoaderCircle className="animate-spin" /> : <Icon />}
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
          {control('simulate', Webhook, 'Simulate Webhook', 'primary')}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {metrics.map(([key, label, Icon, color]) => (
            <section className="metric" key={key}>
              <span className={'icon ' + color}>
                <Icon size={22} />
              </span>
              <div>
                {label}
                <strong>
                  {busy === 'load' ? '…' : items.reduce((sum, row) => sum + row[key], 0)}
                </strong>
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
              <button disabled={!!busy} onClick={notice.retry}>
                <RefreshCw />
                Retry
              </button>
            )}
            <button aria-label="Dismiss" className="plain" onClick={() => setNotice(null)}>
              <X />
            </button>
          </div>
        )}
        <section className="queue">
          <h2>
            Campaigns <span className="badge neutral">{items.length}</span>
          </h2>
          <div className="overflow-auto">
            <table>
              <thead>
                <tr>
                  {[
                    'Campaign ID',
                    'Campaign number',
                    'Eligible leads',
                    'Created',
                    'Status',
                    'Actions',
                  ].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <code>{item.id}</code>
                      {item.scope === 'retry' && <p>Retry demo</p>}
                    </td>
                    <td>{item.campaign_number}</td>
                    <td>{item.eligible}</td>
                    <td>{date(item.created)}</td>
                    <td>
                      <Pending />
                    </td>
                    <td>
                      <button
                        disabled={!!busy}
                        className="plain link"
                        onClick={() => run('details', item.id)}
                      >
                        View Details <ChevronRight />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!items.length && (
            <div className="empty">
              <span className="icon indigo">
                <Inbox size={26} />
              </span>
              <strong>{busy ? 'Loading queue…' : 'No campaigns yet'}</strong>
              <p>Simulate a webhook to review your first batch of leads.</p>
            </div>
          )}
        </section>
        <section className="controls">
          <h2>
            <FlaskConical size={20} color="#584bdf" />
            Demo controls
          </h2>
          <div className="flex flex-wrap gap-3">
            {control('replay', RefreshCw, 'Replay Same Webhook')}
            {demo && control('fail', Unplug, 'Simulate API Failure', 'danger')}
            {demo && control('reset', RotateCcw, 'Reset Demo', 'sm:ml-auto')}
          </div>
        </section>
        <footer>
          <ShieldCheck size={16} />
          Synthetic data only. No live calls or campaigns.
        </footer>
        {detail && <Details item={detail} close={() => setDetail(null)} />}
      </main>
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
