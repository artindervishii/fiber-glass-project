import type { components } from '@/api';

/**
 * Hand-written from the phase-4 contract (§ 3) until `schema.d.ts` is regenerated from the merged backend;
 * then these become `components['schemas'][...]`.
 */
type EmployeeRef = components['schemas']['EmployeeRef'];
type JobSiteRef = components['schemas']['JobSiteRef'];

export type SiteReportStatus = 'DRAFT' | 'SUBMITTED';

export const WEATHER_CONDITIONS = [
  'SUNNY',
  'CLOUDY',
  'RAIN',
  'HEAVY_RAIN',
  'SNOW',
  'FROST',
  'STORM',
  'FOG',
] as const;
export type WeatherCondition = (typeof WEATHER_CONDITIONS)[number];

export const QUANTITY_UNITS = ['METER', 'PIECE', 'SQUARE_METER', 'CUBIC_METER', 'HOUR'] as const;
export type QuantityUnit = (typeof QUANTITY_UNITS)[number];

export interface SiteReportWeather {
  condition: WeatherCondition;
  /** −40..50. */
  temperatureC?: number;
}

export interface SiteReportQuantity {
  activity: string;
  /** > 0, at most 2 decimals, ≤ 1 000 000. */
  quantity: number;
  unit: QuantityUnit;
}

export interface SiteReportCrewMember {
  employee: EmployeeRef;
  firstStartAt: string;
  lastEndAt?: string;
  workedMinutes: number;
  /** A session is still open. */
  working: boolean;
}

export interface SiteReportPhotoResponse {
  id: string;
  caption?: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: EmployeeRef;
}

export interface SiteReportResponse {
  id: string;
  jobSite: JobSiteRef;
  project?: { id: string; name: string };
  /** YYYY-MM-DD. */
  date: string;
  status: SiteReportStatus;
  author: EmployeeRef;
  submittedBy?: EmployeeRef;
  submittedAt?: string;
  weather?: SiteReportWeather;
  workPerformed?: string;
  quantities: SiteReportQuantity[];
  obstructions?: string;
  incidents?: string;
  notes?: string;
  crew: SiteReportCrewMember[];
  crewWorkedMinutes: number;
  photos: SiteReportPhotoResponse[];
  reopenedAt?: string;
  reopenedBy?: EmployeeRef;
  updatedAt: string;
  version: number;
}

export interface SiteReportSummaryResponse {
  id: string;
  jobSite: JobSiteRef;
  project?: { id: string; name: string };
  date: string;
  status: SiteReportStatus;
  author: EmployeeRef;
  submittedAt?: string;
  crewCount: number;
  crewWorkedMinutes: number;
  photoCount: number;
  hasObstructions: boolean;
  hasIncidents: boolean;
  weather?: SiteReportWeather;
}

export interface SiteReportPage {
  items: SiteReportSummaryResponse[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface SiteReportCreateRequest {
  jobSiteId: string;
  date: string;
}

export interface SiteReportUpdateRequest {
  weather?: SiteReportWeather;
  workPerformed?: string;
  quantities: SiteReportQuantity[];
  obstructions?: string;
  incidents?: string;
  notes?: string;
  version: number;
}
