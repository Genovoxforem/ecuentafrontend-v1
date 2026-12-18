import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// Job Card create (Sales S-2) on key-authenticated fapi since 4 Dec 2026; the classic fichinter/create.php (accessory picker parsed from its HTML,
// action=create_intervention) and fichinter/add_gadget.php are no longer called:
//   GET  fichinter/fapi/accessories.php          (API #488) -> {items [{id, label, active, status, entity}], total}: the active accessories, as the
//        classic picker (newecuenta: 0, the same as the classic picker, checked by the backend 4 Dec 2026)
//   POST fichinter/fapi/accessories.php {label}  (API #488) -> 201 {id, label, ...}; 422 empty / too long / duplicate (names the existing id)
//   POST fichinter/fapi/create.php               (API #489) -> 201 the saved job card (header, accessories, lines); 404 unknown socid / project /
//        user; 422 errors{field|lines.N.field} before any write. Fichinter::create() + addline() per line in one transaction, then setValid().
// The writes were tested by the backend on its whtest clone (equal to the classic action, then deleted); none was run on newecuenta.
// Backend note: the classic job card page reads gadgetid as a llx_jobcard_updateaccessories row id, so accessories ticked on Create show as
// "--" on the card (a classic bug, kept by the backend).

export interface JobCardLineInput {
  description: string
  day: number
  month: number
  year: number
  hour: number
  min: number
  // Duration (hours + minutes of the form) as decimal hours.
  durationHours: number
}

export interface CreateJobCardInput {
  socid: number
  projectId?: number
  refInput?: string
  vehicleInput?: string
  modelInput?: string
  chassisInput?: string
  engineInput?: string
  odometerInput?: string
  userInput?: number
  description?: string
  gadgetIds: number[]
  validateAfterCreate: boolean
  lines: JobCardLineInput[]
}

const pad = (n: number) => String(n).padStart(2, '0')

export function createJobCardBody(input: CreateJobCardInput): Record<string, unknown> {
  return {
    socid: input.socid,
    ...(input.projectId ? { projectid: input.projectId } : {}),
    ...(input.refInput ? { ref: input.refInput } : {}),
    vehicle: input.vehicleInput ?? '',
    model: input.modelInput ?? '',
    chassis: input.chassisInput ?? '',
    engine: input.engineInput ?? '',
    odometer: input.odometerInput ?? '',
    ...(input.userInput ? { user_id: input.userInput } : {}),
    description: input.description ?? '',
    accessory_ids: input.gadgetIds,
    validate: input.validateAfterCreate,
    lines: input.lines.map((l) => ({ description: l.description, date: `${l.year}-${pad(l.month)}-${pad(l.day)} ${pad(l.hour)}:${pad(l.min)}`, duration_hours: l.durationHours })),
  }
}

export function useCreateJobCard() {
  return useMutation({
    mutationFn: async (input: CreateJobCardInput) => {
      const d = await fapiPost<{ id: number; ref: string }>('/fichinter/fapi/create.php', createJobCardBody(input))
      return { id: d.id, ref: d.ref }
    },
  })
}

export interface JobCardAccessory {
  id: number
  label: string
}

// The accessories the Job Card create page offers (the active rows of llx_jobcardaccessories).
export function useJobCardAccessories() {
  return useQuery({
    queryKey: ['interventions', 'accessories'],
    queryFn: async (): Promise<JobCardAccessory[]> =>
      ((await fapiGet<{ items?: Array<{ id: number; label: string; active?: boolean }> }>('/fichinter/fapi/accessories.php')).items ?? []).filter((a) => a.active !== false).map((a) => ({ id: a.id, label: a.label })),
    staleTime: 1000 * 60,
  })
}

export function useCreateAccessory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (label: string) => {
      const d = await fapiPost<{ id: number; label: string }>('/fichinter/fapi/accessories.php', { label })
      return { id: d.id, label: d.label }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['interventions', 'accessories'] }),
  })
}

interface ProjectOption {
  id: string
  ref: string
  title: string
}

// fichinter/fapi/form_options.php: the Project and "Job Alloted To" dropdowns (key-authenticated JSON; the classic page
// fills them from Dolibarr's core REST API under a per-user DOLAPIKEY, an auth scheme this app does not have). It also
// returns statuses and contracts (the create form has no field for them; the list filters on the contract ref). The third party uses the shared customer picker.
interface FapiJobCardFormOptions {
  users?: Array<{ id: number; name: string }>
  projects?: Array<{ id: number; ref: string; title: string }>
  contracts?: Array<{ id: number; ref?: string }>
}
export function useJobCardFormOptions() {
  return useQuery({
    queryKey: ['interventions', 'formOptions'],
    queryFn: async () => {
      const d = await fapiGet<FapiJobCardFormOptions>('/fichinter/fapi/form_options.php')
      return {
        users: (d.users ?? []).map((u) => ({ value: String(u.id), label: u.name })),
        projects: (d.projects ?? []).map((p): ProjectOption => ({ id: String(p.id), ref: p.ref, title: p.title })),
        contracts: (d.contracts ?? []).map((c) => ({ id: String(c.id), ref: c.ref ?? '' })),
      }
    },
    staleTime: 1000 * 60,
  })
}
