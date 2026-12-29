// The wording of the Salon & Spa setup screen. The backend has no JSON for these texts (they sit in the PHP page custom/salon/admin/setup.php), so they are this
// screen's own text, copied from that page on newecuenta (18 Nov 2026, flags and fields re-read 22 Dec 2026). The values come from JSON (salonSetup.data.ts).

export const SALON_TEXT = {
  heading: "Salon & Spa — setup",
  intro: "Module version 0.1.0. Business feature flags default to OFF; enable only after the relevant phase has passed its acceptance gate.",
  banksTitle: "Bank accounts for salon payments",
  banksIntro: "Where checkout payments are recorded in Ecuenta when the invoice is paid.",
  configTitle: "Activation configuration",
  configIntro: "Set these during activation (staging first). The WhatsApp key is write-only here.",
  howToRecord: "How to record",
  bankModes: [{"value":"single","label":"All payments into one bank account"},{"value":"per_method","label":"A different bank account per payment method"}] as ReadonlyArray<{ value: string; label: string }>,
  note: [
    { text: "Rights are managed under Home > Users & Groups. API entry points: ", code: false },
    { text: "custom/salon/api/login.php", code: true },
    { text: ", ", code: false },
    { text: "custom/salon/api/index.php", code: true },
    { text: ". Public: ", code: false },
    { text: "book.php", code: true },
    { text: ", ", code: false },
    { text: "portal.php", code: true },
    { text: ".", code: false },
  ],
}

export const SALON_FLAGS: ReadonlyArray<{ code: string; description: string }> = [
  { code: "SALON_FINANCE_WRITES", description: "Allow salon checkout to create invoices/payments" },
  { code: "SALON_STOCK_CONSUMPTION", description: "Allow salon consumption to move stock" },
  { code: "SALON_NOTIFICATIONS", description: "Allow outbound salon notifications" },
  { code: "SALON_PUBLIC_BOOKING", description: "Enable the public booking surface" },
  { code: "SALON_REVIEW_AUTOPUBLISH", description: "Auto-publish submitted reviews (skip moderation)" },
  { code: "SALON_LENCO", description: "Enable Lenco card/deposit capture (LIVE money)" },
]

// Main account first, then one select per payment method. `blank` is the text of the empty option.
export const SALON_BANK_FIELDS: ReadonlyArray<{ name: string; label: string; hint: string; blank: string }> = [
  { name: "SALON_BANK_ACCOUNT", label: "Main bank account", hint: "Used for everything in \"one account\" mode, and for any method left on \"use main account\".", blank: "— choose —" },
  { name: "SALON_BANK_CASH", label: "Cash", hint: "", blank: "Use main account" },
  { name: "SALON_BANK_CARD", label: "Card", hint: "", blank: "Use main account" },
  { name: "SALON_BANK_AIRTEL", label: "Airtel Money", hint: "", blank: "Use \"Other mobile money\" account, else main account" },
  { name: "SALON_BANK_MTN", label: "MTN MoMo", hint: "", blank: "Use \"Other mobile money\" account, else main account" },
  { name: "SALON_BANK_MOBILE", label: "Other mobile money", hint: "", blank: "Use main account" },
  { name: "SALON_BANK_LENCO", label: "Lenco (online / card link)", hint: "", blank: "Use main account" },
]

export const SALON_CONFIG_FIELDS: ReadonlyArray<{ name: string; description: string; secret: boolean }> = [
  { name: "SALON_PAYMODE_CASH", description: "Payment mode id for cash (llx_c_paiement.id)", secret: false },
  { name: "SALON_PAYMODE_CARD", description: "Payment mode id for card", secret: false },
  { name: "SALON_PAYMODE_MOBILE", description: "Payment mode id for mobile money", secret: false },
  { name: "SALON_PAYMODE_LENCO", description: "Payment mode id for Lenco", secret: false },
  { name: "SALON_PAYMODE_AIRTEL", description: "Payment mode id for Airtel Money (blank = use mobile money id)", secret: false },
  { name: "SALON_PAYMODE_MTN", description: "Payment mode id for MTN MoMo (blank = use mobile money id)", secret: false },
  { name: "SALON_WALKIN_SOC", description: "Default customer id for walk-ins who give no details (blank = Walk-in Customer / Cash Customer, created if missing)", secret: false },
  { name: "SALON_CLOSE_TIME", description: "Daily cash closing time (HH:MM, default 19:30)", secret: false },
  { name: "SALON_DIRECTOR_PHONE", description: "Director WhatsApp number for low-stock alerts (e.g. 0977123456)", secret: false },
  { name: "SALON_DISPLAY_NAME", description: "Salon name used in client messages (e.g. Nimo)", secret: false },
  { name: "SALON_WAREHOUSE", description: "Stock warehouse id for this company (llx_entrepot.rowid) - retail sales, stock in/out, recipes", secret: false },
  { name: "SALON_AUTO_REMINDERS", description: "Automatic day-before reminders (1 = on, 0 = off; default on)", secret: false },
  { name: "SALON_REMINDER_TIME", description: "Time reminders for tomorrow go out (HH:MM, default 17:00)", secret: false },
  { name: "SALON_REMINDER_TEMPLATE", description: "Reminder text. Placeholders: {name} {when} {time} {salon} {service} {with} {staff} {branch} {date}", secret: false },
  { name: "SALON_HOLD_MINUTES", description: "Online booking: minutes a requested time is held while the salon confirms. Other online clients cannot pick it meanwhile; not confirmed in time, the request expires and the time is offered again (default 1440 = 24 hours)", secret: false },
  { name: "SALON_DEPOSIT_PERCENT", description: "Online booking deposit percentage (0 = none)", secret: false },
  { name: "SALON_DEPOSIT_MIN", description: "Online booking minimum deposit amount", secret: false },
  { name: "SALON_WA_URL", description: "WhatsApp gateway URL (openwa)", secret: false },
  { name: "SALON_WA_SESSION", description: "WhatsApp session name", secret: false },
  { name: "SALON_WA_KEY", description: "WhatsApp gateway API key", secret: true },
  { name: "SALON_SMS_URL", description: "SMS gateway URL (optional; dormant until set)", secret: false },
  { name: "SALON_SMS_KEY", description: "SMS gateway API key (optional)", secret: true },
]
