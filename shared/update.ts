

export interface UpdatePayload {

  version: string

  releaseName: string

  releaseDate: string

  notes: string
  releaseUrl?: string
  installerUrl?: string
  installerSize?: number
}

export interface UpdateState {

  checking: boolean

  downloading: boolean

  downloaded: boolean

  installing: boolean

  percent: number

  info: UpdatePayload | null
  latest: UpdatePayload | null

  error: string | null
}

export type UpdateEvent =
  | { type: 'checking' }
  | { type: 'release'; info: UpdatePayload }
  | { type: 'not-available' }
  | { type: 'available'; info: UpdatePayload }
  | { type: 'progress'; percent: number; transferred: number; total: number }
  | { type: 'downloaded'; info: UpdatePayload }
  | { type: 'error'; message: string }
  | { type: 'unsupported'; message: string }
