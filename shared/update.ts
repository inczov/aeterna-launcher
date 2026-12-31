

export interface UpdatePayload {

  version: string

  releaseName: string

  releaseDate: string

  notes: string
}

export interface UpdateState {

  checking: boolean

  downloading: boolean

  downloaded: boolean

  percent: number

  info: UpdatePayload | null

  error: string | null
}

export type UpdateEvent =
  | { type: 'checking' }
  | { type: 'not-available' }
  | { type: 'available'; info: UpdatePayload }
  | { type: 'progress'; percent: number; transferred: number; total: number }
  | { type: 'downloaded'; info: UpdatePayload }
  | { type: 'error'; message: string }
  | { type: 'unsupported'; message: string }
