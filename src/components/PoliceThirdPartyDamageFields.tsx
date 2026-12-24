import React from 'react';
import { Car, Building2, HeartPulse, Plus, Trash2, AlertTriangle } from 'lucide-react';
import type {
  PoliceReportThirdPartyDamageDetails,
  ThirdPartyInjuryType,
} from '../types/portal';

export function createEmptyThirdPartyDamageDetails(): PoliceReportThirdPartyDamageDetails {
  return {
    hasThirdPartyDamage: false,
    properties: [],
    vehicles: [],
    injuries: [],
  };
}

interface PoliceThirdPartyDamageFieldsProps {
  visible: boolean;
  value: PoliceReportThirdPartyDamageDetails;
  onChange: (next: PoliceReportThirdPartyDamageDetails) => void;
  compact?: boolean;
}

export const PoliceThirdPartyDamageFields: React.FC<
  PoliceThirdPartyDamageFieldsProps
> = ({ visible, value, onChange, compact = false }) => {
  if (!visible) return null;

  const toggleHasDamage = (checked: boolean) => {
    if (!checked) {
      onChange({
        hasThirdPartyDamage: false,
        properties: [],
        vehicles: [],
        injuries: [],
      });
      return;
    }
    onChange({
      hasThirdPartyDamage: true,
      properties: value.properties,
      vehicles:
        value.vehicles.length > 0
          ? value.vehicles
          : [{ id: `tp-veh-${Date.now()}`, plateNumber: '' }],
      injuries: value.injuries,
    });
  };

  const addPropertyRow = () => {
    onChange({
      ...value,
      hasThirdPartyDamage: true,
      properties: [
        ...value.properties,
        {
          id: `tp-prop-${Date.now()}-${value.properties.length}`,
          propertyName: '',
          ownerName: '',
          details: '',
        },
      ],
    });
  };

  const addVehicleRow = () => {
    onChange({
      ...value,
      hasThirdPartyDamage: true,
      vehicles: [
        ...value.vehicles,
        {
          id: `tp-veh-${Date.now()}-${value.vehicles.length}`,
          plateNumber: '',
          vehicleType: '',
          ownerName: '',
          damageNote: '',
        },
      ],
    });
  };

  const addInjuryRow = () => {
    onChange({
      ...value,
      hasThirdPartyDamage: true,
      injuries: [
        ...value.injuries,
        {
          id: `tp-inj-${Date.now()}-${value.injuries.length}`,
          personName: '',
          injuryType: 'Body Injury',
          notes: '',
        },
      ],
    });
  };

  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
          <input
            type="checkbox"
            checked={value.hasThirdPartyDamage}
            onChange={(e) => toggleHasDamage(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-amber-700 focus:ring-amber-500"
          />
          <span>Third Party Damage Available? (Accountable: Insured)</span>
        </label>
        {value.hasThirdPartyDamage && (
          <span className="text-[11px] font-medium text-amber-800 tabular-nums">
            {value.properties.length} Property · {value.vehicles.length} Vehicle(s) ·{' '}
            {value.injuries.length} Injury/Death
          </span>
        )}
      </div>

      {value.hasThirdPartyDamage && (
        <div className="space-y-3 border-t border-amber-200 pt-2.5">
          {/* i. Property */}
          <div className="rounded-md border border-slate-200 bg-white p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Building2 className="h-3.5 w-3.5 text-amber-700" />
                <span>i. Third-Party Property Damage</span>
              </div>
              <button
                type="button"
                onClick={addPropertyRow}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3 w-3" />
                Add Property
              </button>
            </div>
            {value.properties.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No third-party property added. Click &ldquo;Add Property&rdquo; if any fixed or movable property was damaged.
              </p>
            ) : (
              <div className="space-y-1.5">
                {value.properties.map((prop, idx) => (
                  <div
                    key={prop.id}
                    className={`grid gap-1.5 items-center ${
                      compact ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 md:grid-cols-4'
                    }`}
                  >
                    <input
                      type="text"
                      value={prop.propertyName}
                      onChange={(e) => {
                        const next = [...value.properties];
                        next[idx] = { ...prop, propertyName: e.target.value };
                        onChange({ ...value, properties: next });
                      }}
                      placeholder="Name of property * (e.g. Electric Pole / Fence)"
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      value={prop.ownerName || ''}
                      onChange={(e) => {
                        const next = [...value.properties];
                        next[idx] = { ...prop, ownerName: e.target.value };
                        onChange({ ...value, properties: next });
                      }}
                      placeholder="Property owner (optional)"
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <div className="flex items-center gap-1.5 md:col-span-2">
                      <input
                        type="text"
                        value={prop.details || ''}
                        onChange={(e) => {
                          const next = [...value.properties];
                          next[idx] = { ...prop, details: e.target.value };
                          onChange({ ...value, properties: next });
                        }}
                        placeholder="Damage details (optional)"
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...value,
                            properties: value.properties.filter((_, i) => i !== idx),
                          })
                        }
                        title="Remove property row"
                        className="rounded border border-red-200 p-1.5 text-red-600 hover:bg-red-50 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ii. Vehicles */}
          <div className="rounded-md border border-slate-200 bg-white p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Car className="h-3.5 w-3.5 text-amber-700" />
                <span>ii. Third-Party Vehicles (Plate No. — add multiple if needed)</span>
              </div>
              <button
                type="button"
                onClick={addVehicleRow}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3 w-3" />
                Add Vehicle
              </button>
            </div>
            {value.vehicles.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No third-party vehicle added. Click &ldquo;Add Vehicle&rdquo; to enter plate numbers.
              </p>
            ) : (
              <div className="space-y-1.5">
                {value.vehicles.map((veh, idx) => (
                  <div
                    key={veh.id}
                    className={`grid gap-1.5 items-center ${
                      compact ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 md:grid-cols-4'
                    }`}
                  >
                    <input
                      type="text"
                      value={veh.plateNumber}
                      onChange={(e) => {
                        const next = [...value.vehicles];
                        next[idx] = { ...veh, plateNumber: e.target.value };
                        onChange({ ...value, vehicles: next });
                      }}
                      placeholder={`Plate No. #${idx + 1} *`}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                    />
                    <input
                      type="text"
                      value={veh.vehicleType || ''}
                      onChange={(e) => {
                        const next = [...value.vehicles];
                        next[idx] = { ...veh, vehicleType: e.target.value };
                        onChange({ ...value, vehicles: next });
                      }}
                      placeholder="Vehicle type / make (optional)"
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      value={veh.ownerName || ''}
                      onChange={(e) => {
                        const next = [...value.vehicles];
                        next[idx] = { ...veh, ownerName: e.target.value };
                        onChange({ ...value, vehicles: next });
                      }}
                      placeholder="Owner / driver name (optional)"
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={veh.damageNote || ''}
                        onChange={(e) => {
                          const next = [...value.vehicles];
                          next[idx] = { ...veh, damageNote: e.target.value };
                          onChange({ ...value, vehicles: next });
                        }}
                        placeholder="Damage note (optional)"
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...value,
                            vehicles: value.vehicles.filter((_, i) => i !== idx),
                          })
                        }
                        title="Remove vehicle row"
                        className="rounded border border-red-200 p-1.5 text-red-600 hover:bg-red-50 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* iii. Death / Body Injuries */}
          <div className="rounded-md border border-slate-200 bg-white p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <HeartPulse className="h-3.5 w-3.5 text-red-600" />
                <span>iii. Death / Body Injuries (Person Name — add multiple if needed)</span>
              </div>
              <button
                type="button"
                onClick={addInjuryRow}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3 w-3" />
                Add Person
              </button>
            </div>
            {value.injuries.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No third-party death or bodily injury recorded. Click &ldquo;Add Person&rdquo; if applicable.
              </p>
            ) : (
              <div className="space-y-1.5">
                {value.injuries.map((inj, idx) => (
                  <div
                    key={inj.id}
                    className={`grid gap-1.5 items-center ${
                      compact ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 md:grid-cols-4'
                    }`}
                  >
                    <input
                      type="text"
                      value={inj.personName}
                      onChange={(e) => {
                        const next = [...value.injuries];
                        next[idx] = { ...inj, personName: e.target.value };
                        onChange({ ...value, injuries: next });
                      }}
                      placeholder={`Person full name #${idx + 1} *`}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <select
                      value={inj.injuryType}
                      onChange={(e) => {
                        const next = [...value.injuries];
                        next[idx] = {
                          ...inj,
                          injuryType: e.target.value as ThirdPartyInjuryType,
                        };
                        onChange({ ...value, injuries: next });
                      }}
                      className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      <option value="Body Injury">Body Injury</option>
                      <option value="Death">Death</option>
                    </select>
                    <div className="flex items-center gap-1.5 md:col-span-2">
                      <input
                        type="text"
                        value={inj.notes || ''}
                        onChange={(e) => {
                          const next = [...value.injuries];
                          next[idx] = { ...inj, notes: e.target.value };
                          onChange({ ...value, injuries: next });
                        }}
                        placeholder="Hospital / injury note (optional)"
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...value,
                            injuries: value.injuries.filter((_, i) => i !== idx),
                          })
                        }
                        title="Remove person row"
                        className="rounded border border-red-200 p-1.5 text-red-600 hover:bg-red-50 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {value.properties.length === 0 &&
            value.vehicles.length === 0 &&
            value.injuries.length === 0 && (
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-800">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Add at least one Property, Vehicle plate number, or Death / Body Injury person before saving.
                </span>
              </div>
            )}
        </div>
      )}
    </div>
  );
};

export const PoliceThirdPartyDamageSummary: React.FC<{
  details?: PoliceReportThirdPartyDamageDetails;
}> = ({ details }) => {
  if (!details || !details.hasThirdPartyDamage) return null;
  const hasAny =
    details.properties.length > 0 ||
    details.vehicles.length > 0 ||
    details.injuries.length > 0;
  if (!hasAny) return null;

  return (
    <div className="mt-2 rounded-md border border-amber-200 bg-amber-50/70 p-2.5 text-xs space-y-1.5">
      <p className="font-semibold text-amber-950">
        Registered Third-Party Damages (Insured Accountable):
      </p>
      {details.vehicles.length > 0 && (
        <div className="text-slate-800">
          <span className="font-semibold text-slate-900">Vehicles: </span>
          {details.vehicles
            .map(
              (v) =>
                `${v.plateNumber}${v.vehicleType ? ` (${v.vehicleType})` : ''}${
                  v.ownerName ? ` — ${v.ownerName}` : ''
                }`
            )
            .join(' | ')}
        </div>
      )}
      {details.properties.length > 0 && (
        <div className="text-slate-800">
          <span className="font-semibold text-slate-900">Properties: </span>
          {details.properties
            .map(
              (p) =>
                `${p.propertyName}${p.ownerName ? ` (${p.ownerName})` : ''}${
                  p.details ? ` — ${p.details}` : ''
                }`
            )
            .join(' | ')}
        </div>
      )}
      {details.injuries.length > 0 && (
        <div className="text-slate-800">
          <span className="font-semibold text-slate-900">Death / Body Injuries: </span>
          {details.injuries
            .map(
              (inj) =>
                `${inj.personName} [${inj.injuryType}]${
                  inj.notes ? ` — ${inj.notes}` : ''
                }`
            )
            .join(' | ')}
        </div>
      )}
    </div>
  );
};
