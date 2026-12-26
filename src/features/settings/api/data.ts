import { createExtensionBridge } from '../../../shared/bridge/extension';
import {
  normalizeDataClearCounts,
  normalizeDataExport,
  normalizeDataStats,
  normalizeImportCounts,
  type DataClearResult,
  type DataExportBundle,
  type DataExportResult,
  type DataImportResult,
  type DataStatsResult,
} from '../dataModel';

const bridge = createExtensionBridge();

function mapStatsError(result: {
  ok: false;
  error: { code: string; message: string };
}): DataStatsResult {
  if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
    return { ok: false, kind: 'not-connected', message: result.error.message };
  }
  return { ok: false, kind: 'error', message: result.error.message };
}

function mapExportError(result: {
  ok: false;
  error: { code: string; message: string };
}): DataExportResult {
  if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
    return { ok: false, kind: 'not-connected', message: result.error.message };
  }
  return { ok: false, kind: 'error', message: result.error.message };
}

function mapImportError(result: {
  ok: false;
  error: { code: string; message: string };
}): DataImportResult {
  if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
    return { ok: false, kind: 'not-connected', message: result.error.message };
  }
  return { ok: false, kind: 'error', message: result.error.message };
}

export async function loadDataStats(): Promise<DataStatsResult> {
  const result = await bridge.request<unknown>('get-stats');

  if (!result.ok) return mapStatsError(result);

  const stats = normalizeDataStats(result.data);
  if (!stats) {
    return {
      ok: false,
      kind: 'error',
      message: 'The statistics were in an unexpected shape.',
    };
  }

  return { ok: true, stats };
}

export async function exportData(): Promise<DataExportResult> {
  const result = await bridge.request<unknown>('export-data');

  if (!result.ok) return mapExportError(result);

  const bundle = normalizeDataExport(result.data);
  if (!bundle) {
    return {
      ok: false,
      kind: 'error',
      message: 'The exported data was in an unexpected shape.',
    };
  }

  return { ok: true, bundle };
}

export async function importData(bundle: DataExportBundle): Promise<DataImportResult> {
  const result = await bridge.request<unknown>('import-data', { data: bundle });

  if (!result.ok) return mapImportError(result);

  const imported = normalizeImportCounts(result.data);
  if (!imported) {
    return {
      ok: false,
      kind: 'error',
      message: 'The import result was in an unexpected shape.',
    };
  }

  return { ok: true, imported };
}

export async function clearData(everything: boolean): Promise<DataClearResult> {
  const result = await bridge.request<unknown>('clear-data', { everything });

  if (!result.ok) {
    if (result.error.code === 'BRIDGE_NOT_CONNECTED') {
      return { ok: false, kind: 'not-connected', message: result.error.message };
    }
    return { ok: false, kind: 'error', message: result.error.message };
  }

  const counts = normalizeDataClearCounts(result.data);
  if (!counts) {
    return {
      ok: false,
      kind: 'error',
      message: 'The clear result was in an unexpected shape.',
    };
  }

  return { ok: true, counts };
}
