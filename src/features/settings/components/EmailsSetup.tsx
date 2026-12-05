import { useState } from 'react'
import { Mail } from 'lucide-react'
import { OutgoingEmailsTab } from './emails/OutgoingEmailsTab'
import { EmailTemplatesTab } from './emails/EmailTemplatesTab'
import { SenderProfilesTab } from './emails/SenderProfilesTab'
import { SetupShell } from './SetupShell'

const TABS = ['Outgoing emails', 'Outgoing emails (for module Ticket)', 'Email templates', 'Emails sender profiles'] as const
type Tab = (typeof TABS)[number]

// Setup > Emails. Each tab is one of the backend's own email setup pages (mails.php,
// mails_ticket.php, mails_templates.php, mails_senderprofile_list.php), read and changed
// through the same requests those pages send.
export function EmailsSetup({ defaultTab = 'Outgoing emails' }: { defaultTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(defaultTab)

  return (
    <SetupShell
      icon={Mail}
      title="Emails setup"
      description={
        tab === 'Email templates'
          ? undefined
          : tab === 'Emails sender profiles'
            ? <span className="text-xs">You can keep this section empty. If you enter some emails here, they will be added to the list of possible senders into the combobox when you write a new email.</span>
            : 'This page allows you to set parameters or options for email sending.'
      }
      tabs={TABS.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => setTab(t)}
          className={`px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide border-b-2 ${tab === t ? 'border-brand text-brand' : 'border-transparent text-text-muted hover:text-text'}`}
        >
          {t}
        </button>
      ))}
    >
      {tab === 'Outgoing emails' && <OutgoingEmailsTab page="outgoing" />}
      {tab === 'Outgoing emails (for module Ticket)' && <OutgoingEmailsTab page="ticket" />}
      {tab === 'Email templates' && <EmailTemplatesTab />}
      {tab === 'Emails sender profiles' && <SenderProfilesTab />}
    </SetupShell>
  )
}
