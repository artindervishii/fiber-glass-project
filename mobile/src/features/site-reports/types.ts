import type { components } from '@/api';

type Schemas = components['schemas'];

export type SiteReportResponse = Schemas['SiteReportResponse'];
export type SiteReportSummaryResponse = Schemas['SiteReportSummaryResponse'];
export type SiteReportStatus = SiteReportResponse['status'];
export type SiteReportWeather = Schemas['SiteReportWeather'];
export type WeatherCondition = SiteReportWeather['condition'];
export type SiteReportQuantity = Schemas['SiteReportQuantity'];
export type QuantityUnit = SiteReportQuantity['unit'];
export type SiteReportCrewMember = Schemas['SiteReportCrewMember'];
export type SiteReportPhotoResponse = Schemas['SiteReportPhotoResponse'];
export type SiteReportCreateRequest = Schemas['SiteReportCreateRequest'];
export type SiteReportUpdateRequest = Schemas['SiteReportUpdateRequest'];

/** The weather chips, in the order they are shown. */
export const WEATHER_CONDITIONS = [
  'SUNNY',
  'CLOUDY',
  'RAIN',
  'HEAVY_RAIN',
  'SNOW',
  'FROST',
  'STORM',
  'FOG',
] as const satisfies readonly WeatherCondition[];

/** The unit picker, in the order it is shown. */
export const QUANTITY_UNITS = [
  'METER',
  'PIECE',
  'SQUARE_METER',
  'CUBIC_METER',
  'HOUR',
] as const satisfies readonly QuantityUnit[];
