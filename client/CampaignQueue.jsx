import React, { useEffect, useRef } from 'react'
import { Clock3, ChevronRight, X, Inbox } from 'lucide-react'

const formatDate = (value) =>
  new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
const PendingBadge = () => (
  <span className="badge amber">
    <Clock3 size={14} />
    Pending Approval
  </span>
)

export function CampaignDetails({ campaign, close }) {
  const dialogRef = useRef()
  useEffect(() => {
    dialogRef.current.showModal()
  }, [])
  return (
    <dialog
      ref={dialogRef}
      onClose={close}
      aria-label="Campaign details"
      onClick={(e) => {
        if (e.target === dialogRef.current) dialogRef.current.close()
      }}
    >
      <div className="p-6">
        <div className="flex justify-between items-center">
          <h2>Campaign details</h2>
          <button
            aria-label="Close details"
            className="plain"
            onClick={() => dialogRef.current.close()}
          >
            <X />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3 my-4">
          <strong>{campaign.campaign_number}</strong>
          <code>{campaign.id}</code>
          <PendingBadge />
        </div>
        <p>
          Created {formatDate(campaign.created)} · {campaign.eligible} of {campaign.total} eligible
          · Not started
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
              {campaign.rows.map((row, i) => (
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

export function CampaignQueue({ campaigns, busyAction, onViewDetails }) {
  return (
    <section className="queue">
      <h2>
        Campaigns <span className="badge neutral">{campaigns.length}</span>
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
            {campaigns.map((campaign) => (
              <tr key={campaign.id}>
                <td>
                  <code>{campaign.id}</code>
                  {campaign.scope === 'retry' && <p>Retry demo</p>}
                </td>
                <td>{campaign.campaign_number}</td>
                <td>{campaign.eligible}</td>
                <td>{formatDate(campaign.created)}</td>
                <td>
                  <PendingBadge />
                </td>
                <td>
                  <button
                    disabled={!!busyAction}
                    className="plain link"
                    onClick={() => onViewDetails(campaign.id)}
                  >
                    View Details <ChevronRight />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!campaigns.length && (
        <div className="empty">
          <span className="icon indigo">
            <Inbox size={26} />
          </span>
          <strong>{busyAction ? 'Loading queue…' : 'No campaigns yet'}</strong>
          <p>Simulate a webhook to review your first batch of leads.</p>
        </div>
      )}
    </section>
  )
}
