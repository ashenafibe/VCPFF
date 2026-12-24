import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import {
  BulkImportRowOutcome,
  downloadExcelTemplate,
  downloadImportReportXlsx,
  ExcelTemplateColumn,
  ParsedSpreadsheetRow,
  parseSpreadsheetFile,
} from '../utils/excelImport';

export interface ExcelPreviewColumn {
  key: string;
  label: string;
  mono?: boolean;
}

export interface BulkImportSubmitResult {
  createdCount: number;
  failedCount: number;
  results: BulkImportRowOutcome[];
}

interface ExcelBulkImportModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  entityLabelPlural: string;
  templateFileName: string;
  templateSheetName: string;
  reportFileName: string;
  columns: ExcelTemplateColumn[];
  previewColumns: ExcelPreviewColumn[];
  sampleRows: Array<Record<string, string>>;
  supportsDefaultPassword?: boolean;
  defaultPasswordHint?: string;
  extraNotes?: string[];
  validateRow: (
    raw: Record<string, string>,
    defaultPassword: string
  ) => string | null;
  getRowLabel: (raw: Record<string, string>, rowNumber: number) => string;
  onImport: (
    validRows: Array<ParsedSpreadsheetRow>,
    defaultPassword: string
  ) => Promise<BulkImportSubmitResult>;
}

export function ExcelBulkImportModal({
  open,
  onClose,
  title,
  subtitle,
  entityLabelPlural,
  templateFileName,
  templateSheetName,
  reportFileName,
  columns,
  previewColumns,
  sampleRows,
  supportsDefaultPassword = false,
  defaultPasswordHint = 'Optional batch password (min 8 chars) applied to any Excel row whose Password column is blank.',
  extraNotes = [],
  validateRow,
  getRowLabel,
  onImport,
}: ExcelBulkImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedSpreadsheetRow[]>([]);
  const [parseError, setParseError] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);

  const [defaultPassword, setDefaultPassword] = useState('');
  const [showDefaultPassword, setShowDefaultPassword] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [importReport, setImportReport] = useState<BulkImportSubmitResult | null>(null);

  const resetUploadState = () => {
    setSelectedFileName('');
    setParsedRows([]);
    setParseError('');
    setImportError('');
    setImportReport(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (!open) {
      resetUploadState();
      setDefaultPassword('');
      setShowDefaultPassword(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, importing, onClose]);

  const rowEvaluations = useMemo(() => {
    return parsedRows.map((row) => {
      const errorMessage = validateRow(row.raw, defaultPassword);
      return {
        ...row,
        label: getRowLabel(row.raw, row.rowNumber),
        clientError: errorMessage,
        isValid: !errorMessage,
      };
    });
  }, [parsedRows, defaultPassword, validateRow, getRowLabel]);

  const validRows = useMemo(
    () => rowEvaluations.filter((r) => r.isValid),
    [rowEvaluations]
  );
  const invalidRows = useMemo(
    () => rowEvaluations.filter((r) => !r.isValid),
    [rowEvaluations]
  );

  if (!open) return null;

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    setParseError('');
    try {
      await downloadExcelTemplate(
        templateFileName,
        templateSheetName,
        columns,
        sampleRows
      );
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Unable to generate Excel template.'
      );
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const processSelectedFile = async (file: File) => {
    setParseError('');
    setImportError('');
    setImportReport(null);
    setSelectedFileName(file.name);
    try {
      const parsed = await parseSpreadsheetFile(file, columns);
      setParsedRows(parsed.rows);
    } catch (err) {
      setParsedRows([]);
      setParseError(
        err instanceof Error ? err.message : 'Unable to read uploaded spreadsheet.'
      );
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleExecuteImport = async () => {
    setImportError('');
    if (
      supportsDefaultPassword &&
      defaultPassword.trim().length > 0 &&
      defaultPassword.trim().length < 8
    ) {
      setImportError('Batch temporary password must be at least 8 characters.');
      return;
    }
    if (validRows.length === 0) {
      setImportError(
        `No valid rows are ready to import. Fix the highlighted ${entityLabelPlural} rows and upload again.`
      );
      return;
    }

    setImporting(true);
    try {
      const serverResult = await onImport(
        validRows.map(({ rowNumber, raw }) => ({ rowNumber, raw })),
        defaultPassword.trim()
      );

      const skippedOutcomes: BulkImportRowOutcome[] = invalidRows.map((r) => ({
        rowNumber: r.rowNumber,
        status: 'failed',
        label: r.label,
        error: r.clientError || 'Validation failed before upload.',
      }));

      const combinedResults = [...serverResult.results, ...skippedOutcomes].sort(
        (a, b) => a.rowNumber - b.rowNumber
      );

      setImportReport({
        createdCount: serverResult.createdCount,
        failedCount: serverResult.failedCount + skippedOutcomes.length,
        results: combinedResults,
      });
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : `Unable to import ${entityLabelPlural}.`
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-bulk-import-title"
      onClick={() => {
        if (!importing) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0d1b2a]/10 text-[#0d1b2a]">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="excel-bulk-import-title"
                className="font-display text-base font-semibold text-slate-900"
              >
                {title}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            aria-label="Close Excel bulk import dialog"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
          >
            <X className="h-4 w-4 text-[#0d1b2a]" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Step 1: Download Template & Columns Guide */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  1. Download Excel Template (.xlsx)
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Use the pre-formatted Excel workbook with required headers (* marks required columns) and sample rows, then upload your completed `.xlsx` or `.csv` file.
                </p>
              </div>
              <button
                type="button"
                disabled={downloadingTemplate}
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5 text-[#0d1b2a]" />
                <span>
                  {downloadingTemplate ? 'Generating...' : 'Download Excel Template (.xlsx)'}
                </span>
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {columns.map((col) => (
                <span
                  key={col.key}
                  title={col.description || col.header}
                  className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] ${
                    col.required
                      ? 'border-slate-300 bg-white font-semibold text-slate-900'
                      : 'border-slate-200 bg-slate-100/70 text-slate-600'
                  }`}
                >
                  {col.header}
                  {col.required ? ' *' : ''}
                </span>
              ))}
            </div>

            {extraNotes.length > 0 && (
              <ul className="mt-2.5 space-y-1 text-[11px] text-slate-600">
                {extraNotes.map((note) => (
                  <li key={note}>• {note}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Step 2: File Dropzone & Optional Default Password */}
          {!importReport && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                  isDragging
                    ? 'border-[#0d1b2a] bg-slate-100'
                    : 'border-slate-300 bg-white hover:border-slate-400'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Upload className="mx-auto h-7 w-7 text-[#0d1b2a]" />
                <p className="mt-2 text-sm font-medium text-slate-900">
                  {selectedFileName
                    ? `Selected file: ${selectedFileName}`
                    : `Drop your Excel (.xlsx) or CSV (.csv) file here`}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Up to 500 {entityLabelPlural} per batch. Column headers are matched automatically.
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[#0d1b2a]" />
                    <span>{selectedFileName ? 'Choose Different File' : 'Select Excel / CSV File'}</span>
                  </button>
                  {selectedFileName && (
                    <button
                      type="button"
                      onClick={resetUploadState}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {supportsDefaultPassword && (
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-7">
                      <label
                        htmlFor="bulk-default-password"
                        className="block text-xs font-semibold text-slate-900"
                      >
                        Batch Temporary Password (Optional Fallback)
                      </label>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {defaultPasswordHint}
                      </p>
                    </div>
                    <div className="relative sm:col-span-5">
                      <input
                        id="bulk-default-password"
                        type={showDefaultPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Min 8 chars (used if Password cell is empty)"
                        value={defaultPassword}
                        onChange={(e) => setDefaultPassword(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-9 text-xs text-slate-900 focus:border-emerald-800 focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label={showDefaultPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowDefaultPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                      >
                        {showDefaultPassword ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {parseError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              <span>{parseError}</span>
            </div>
          )}

          {importError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              <span>{importError}</span>
            </div>
          )}

          {/* Pre-Import Live Validation Preview */}
          {!importReport && parsedRows.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-semibold text-slate-900">
                    Preview ({parsedRows.length} rows detected)
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {validRows.length} Ready
                  </span>
                  {invalidRows.length > 0 && (
                    <span className="inline-flex items-center gap-1 font-medium text-rose-700">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {invalidRows.length} Needs Attention (will be skipped)
                    </span>
                  )}
                </div>
              </div>

              <div className="max-h-72 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-100 text-[11px] font-semibold text-slate-700">
                    <tr>
                      <th className="px-3 py-2.5">Row</th>
                      <th className="px-3 py-2.5">Validation</th>
                      {previewColumns.map((col) => (
                        <th key={col.key} className="px-3 py-2.5">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rowEvaluations.map((row) => (
                      <tr
                        key={row.rowNumber}
                        className={row.isValid ? 'bg-white' : 'bg-rose-50/50'}
                      >
                        <td className="px-3 py-2 font-mono text-slate-500">
                          {row.rowNumber}
                        </td>
                        <td className="px-3 py-2">
                          {row.isValid ? (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              Ready
                            </span>
                          ) : (
                            <span className="inline-flex items-start gap-1 text-rose-800">
                              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>{row.clientError}</span>
                            </span>
                          )}
                        </td>
                        {previewColumns.map((col) => (
                          <td
                            key={col.key}
                            className={`px-3 py-2 text-slate-800 ${
                              col.mono ? 'font-mono' : ''
                            }`}
                          >
                            {row.raw[col.key] || (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Post-Import Results Report */}
          {importReport && (
            <div className="space-y-4">
              <div
                className={`rounded-xl border px-4 py-3.5 ${
                  importReport.createdCount > 0 && importReport.failedCount === 0
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    : importReport.createdCount > 0
                    ? 'border-amber-200 bg-amber-50 text-amber-950'
                    : 'border-rose-200 bg-rose-50 text-rose-950'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">
                      Import Completed: {importReport.createdCount} Imported ·{' '}
                      {importReport.failedCount} Failed
                    </p>
                    <p className="mt-0.5 text-xs opacity-90">
                      {importReport.failedCount > 0
                        ? 'Download the Excel report below to review failed rows, correct them, and re-upload.'
                        : `All uploaded ${entityLabelPlural} were registered and logged in the audit trail.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadImportReportXlsx(reportFileName, importReport.results)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5 text-[#0d1b2a]" />
                    <span>Download Report (.xlsx)</span>
                  </button>
                </div>
              </div>

              <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-slate-200 bg-slate-100 text-[11px] font-semibold text-slate-700">
                    <tr>
                      <th className="px-3 py-2.5">Excel Row</th>
                      <th className="px-3 py-2.5">Outcome</th>
                      <th className="px-3 py-2.5">Record</th>
                      <th className="px-3 py-2.5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {importReport.results.map((item) => (
                      <tr
                        key={`${item.rowNumber}-${item.label}`}
                        className={
                          item.status === 'created' ? 'bg-white' : 'bg-rose-50/40'
                        }
                      >
                        <td className="px-3 py-2 font-mono text-slate-500">
                          {item.rowNumber}
                        </td>
                        <td className="px-3 py-2">
                          {item.status === 'created' ? (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Imported
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium text-rose-700">
                              <AlertCircle className="h-3.5 w-3.5" />
                              Failed
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {item.label}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {item.status === 'created'
                            ? 'Successfully registered'
                            : item.error || 'Failed'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <p className="text-xs text-slate-500">
            Supports Microsoft Excel (<span className="font-mono">.xlsx</span>) and{' '}
            <span className="font-mono">.csv</span> files.
          </p>
          <div className="flex items-center gap-2.5">
            {importReport ? (
              <>
                <button
                  type="button"
                  onClick={resetUploadState}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Import Another File
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90"
                >
                  Done
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={importing}
                  onClick={onClose}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={importing || validRows.length === 0}
                  onClick={handleExecuteImport}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--mcms-btn-bg)] px-4 py-2 text-xs font-semibold text-[var(--mcms-btn-text)] hover:brightness-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    {importing
                      ? 'Importing...'
                      : `Import ${validRows.length} Valid Row${validRows.length === 1 ? '' : 's'}`}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
