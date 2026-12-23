import { ALL_CSV_DATASETS } from '../../lib/downloaderApi';
import type { CsvDatasetKey, DownloaderSettings, SourceAdapterInfo } from '../../types/downloader';

interface DownloaderSettingsSectionProps {
  settings: DownloaderSettings;
  sources: SourceAdapterInfo[];
  onChange: (next: DownloaderSettings) => void;
}

export function DownloaderSettingsSection({
  settings,
  sources,
  onChange,
}: DownloaderSettingsSectionProps) {
  const toggleDataset = (key: CsvDatasetKey) => {
    const exists = settings.csvDatasets.includes(key);
    const next = exists
      ? settings.csvDatasets.filter((d) => d !== key)
      : [...settings.csvDatasets, key];
    if (next.length === 0) return; // keep at least one CSV dataset selected
    onChange({ ...settings, csvDatasets: next });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Settings</h1>
        <p className="text-sm text-zinc-400">
          Configure export structure, CSV datasets, batch concurrency, and inspect active extraction adapters.
        </p>
      </div>

      {/* Export Preferences */}
      <div className="border border-white/[0.08] rounded-xl bg-[#131413] p-5 space-y-5">
        <h2 className="text-sm font-semibold text-zinc-100">Export defaults</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
          <div className="space-y-1.5">
            <label className="block text-zinc-400">Default export format</label>
            <select
              value={settings.defaultExportFormat}
              onChange={(e) =>
                onChange({
                  ...settings,
                  defaultExportFormat: e.target.value as 'xlsx' | 'csv_zip',
                })
              }
              className="w-full rounded-lg border border-white/[0.08] bg-[#131413] px-3 py-2 text-zinc-100 focus:outline-none focus:border-[#007AFF] focus:ring-1 focus:ring-[#007AFF]/30"
            >
              <option value="xlsx">Excel Workbook (.xlsx)</option>
              <option value="csv_zip">CSV Archive (.zip)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-zinc-400">Bulk Excel workbook structure</label>
            <select
              value={settings.excelBulkMode}
              onChange={(e) =>
                onChange({
                  ...settings,
                  excelBulkMode: e.target.value as DownloaderSettings['excelBulkMode'],
                })
              }
              className="w-full rounded-lg border border-white/[0.08] bg-[#131413] px-3 py-2 text-zinc-100 focus:outline-none focus:border-[#007AFF] focus:ring-1 focus:ring-[#007AFF]/30"
            >
              <option value="combined">Combined workbook (Master tables)</option>
              <option value="separate_sheets">One sheet per match + Match Index</option>
              <option value="per_match_zip">ZIP of individual match workbooks</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-zinc-400">
              Batch concurrency ({settings.concurrency} parallel requests)
            </label>
            <input
              type="range"
              min={1}
              max={5}
              value={settings.concurrency}
              onChange={(e) =>
                onChange({ ...settings, concurrency: Number(e.target.value) })
              }
              className="w-full accent-[#007AFF] mt-2 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* CSV Datasets */}
      <div className="border border-white/[0.08] rounded-xl bg-[#131413] p-5 space-y-4">
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold text-zinc-100">CSV archive tables</h2>
          <p className="text-xs text-zinc-400">
            Choose which datasets are bundled when exporting CSV ZIP archives.
          </p>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {ALL_CSV_DATASETS.map((ds) => {
            const checked = settings.csvDatasets.includes(ds.key);
            return (
              <label
                key={ds.key}
                className="flex items-start justify-between gap-4 py-2.5 cursor-pointer"
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-medium text-zinc-100">{ds.label}</div>
                  <div className="text-[11px] text-zinc-500">{ds.description}</div>
                </div>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleDataset(ds.key)}
                  className="w-4 h-4 accent-[#007AFF] mt-0.5 cursor-pointer shrink-0"
                />
              </label>
            );
          })}
        </div>
      </div>

      {/* Active Source Adapters */}
      <div className="border border-white/[0.08] rounded-xl bg-[#131413] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-zinc-100">Configured source adapters</h2>
        <div className="divide-y divide-white/[0.06]">
          {sources.map((src) => (
            <div key={src.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-zinc-100">{src.label}</span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="text-zinc-500">{src.domains.join(', ')}</span>
              </div>
              <p className="text-xs text-zinc-400">{src.description}</p>
              <p className="text-[11px] text-zinc-500">{src.notes}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
