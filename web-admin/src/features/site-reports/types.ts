import type { components } from '@/api/schema';
import type { Page } from '@/lib/api/pagination';

/*
 * Site report shapes from the orchestrator's phase-4 contract (section 3), written by hand until the regenerated
 * `src/api/schema.d.ts` reaches main. Then these become `components['schemas'][...]` and this file goes away.
 */

type EmployeeRef = components['schemas']['EmployeeRef'];
type JobSiteRef = components['schemas']['JobSiteRef'];
type IdName = components['schemas']['IdName'];

export type SiteReportStatus = 'DRAFT' | 'SUBMITTED';
export type WeatherCondition =
  'SUNNY' | 'CLOUDY' | 'RAIN' | 'HEAVY_RAIN' | 'SNOW' | 'FROST' | 'STORM' | 'FOG';
export type QuantityUnit = 'METER' | 'PIECE' | 'SQUARE_METER' | 'CUBIC_METER' | 'HOUR';

export interface SiteReportWeather {
  condition: WeatherCondition;
  temperatureC?: number;
}

export interface SiteReportCrewMember {
  employee: EmployeeRef;
  firstStartAt: string;
  lastEndAt?: string;
  workedMinutes: number;
  /** The attendance session is still open. */
  working: boolean;
}

export interface SiteReportQuantity {
  activity: string;
  quantity: number;
  unit: QuantityUnit;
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
  project?: IdName;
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
  project?: IdName;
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

export interface SiteReportCoverageDay {
  date: string;
  crewCount: number;
  reportId?: string;
  status?: SiteReportStatus;
}

export interface SiteReportCoverageResponse {
  from: string;
  to: string;
  items: { jobSite: JobSiteRef; project?: IdName; days: SiteReportCoverageDay[] }[];
}

/* The dashboard's site report endpoints in openapi-typescript's shape, so the typed client checks the calls. */

type Json<T> = { headers: { [name: string]: unknown }; content: { 'application/json': T } };
type Problem = components['schemas']['Problem'];
type NoParameters = { query?: never; header?: never; path?: never; cookie?: never };
interface Operation<Query, Path, Body, Response> {
  parameters: { query?: Query; header?: never; cookie?: never } & ([Path] extends [never]
    ? { path?: never }
    : { path: Path });
  requestBody: Body extends never ? never : { content: { 'application/json': Body } };
  responses: { 200: Json<Response>; 400: Json<Problem>; 403: Json<Problem>; 404: Json<Problem> };
}
type Unused = { put?: never; post?: never; delete?: never; options?: never; head?: never; patch?: never };

export interface SiteReportListQuery {
  projectId?: string;
  jobSiteId?: string;
  from?: string;
  to?: string;
  status?: SiteReportStatus;
  hasObstructions?: boolean;
  hasIncidents?: boolean;
  q?: string;
  page?: number;
  size?: number;
  sort?: string[];
}

export interface SiteReportPaths {
  '/api/v1/site-reports': {
    parameters: NoParameters;
    get: Omit<Operation<SiteReportListQuery, never, never, Page<SiteReportSummaryResponse>>, 'requestBody'>;
  } & Unused;
  '/api/v1/site-reports/coverage': {
    parameters: NoParameters;
    get: Omit<
      Operation<{ from: string; to: string; projectId?: string }, never, never, SiteReportCoverageResponse>,
      'requestBody'
    >;
  } & Unused;
  '/api/v1/site-reports/{reportId}': {
    parameters: NoParameters;
    get: Omit<Operation<never, { reportId: string }, never, SiteReportResponse>, 'requestBody'>;
  } & Unused;
  '/api/v1/site-reports/{reportId}/reopen': {
    parameters: NoParameters;
    post: Operation<never, { reportId: string }, { version: number }, SiteReportResponse>;
  } & Omit<Unused, 'post'> & { get?: never };
}
