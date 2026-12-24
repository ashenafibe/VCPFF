import { ClaimRecord } from '../types/claim';
import { ExtendedClaimRecord, SiteBrandingSettings } from '../types/portal';
import { extractNotificationDate } from './branchHelpers';
import { formatDualDate, formatTimestampWithEc } from './ethiopianCalendar';
import { resolveInsuredNames } from './insuredNameHelpers';
import { downloadMarkupAsPdf, escapePdfHtml } from './pdfExport';

function val(v?: string): string {
  return v && v.trim() ? escapePdfHtml(v.trim()) : '—';
}

function fieldCell(label: string, valueHtml: string, mono = false): string {
  return `
    <div style="margin-bottom:8px;">
      <div style="font-size:10px;color:#475569;margin-bottom:2px;">${escapePdfHtml(label)}</div>
      <div style="font-size:11px;font-weight:600;color:#0f172a;${
        mono ? "font-family:'IBM Plex Mono',monospace;" : ''
      }word-break:break-word;">${valueHtml}</div>
    </div>
  `;
}

export function buildNotificationPdfHtml(
  record: ClaimRecord | ExtendedClaimRecord,
  options?: {
    branding?: SiteBrandingSettings;
    issuedAccessKey?: string;
  }
): string {
  const f = record.form;
  const insuredNames = resolveInsuredNames(f);
  const orgName =
    options?.branding?.organizationName || 'MCS';
  const orgNameAmharic = options?.branding?.organizationNameAmharic?.trim() || '';
  const logoHtml =
    options?.branding?.logoDataUrl &&
    (options.branding.logoDataUrl.startsWith('data:image/') ||
      options.branding.logoDataUrl.startsWith('/'))
      ? `<img src="${escapePdfHtml(
          options.branding.logoDataUrl
        )}" alt="${escapePdfHtml(
          options.branding.logoAlt || orgName
        )}" style="height:40px;width:auto;max-width:130px;object-fit:contain;margin-right:12px;" />`
      : '';

  const accessKeyHtml = options?.issuedAccessKey
    ? `
      <div style="margin-top:14px;border:1px solid #f59e0b;background:#fffbeb;border-radius:6px;padding:10px 14px;">
        <div style="font-size:10px;font-weight:700;color:#78350f;text-transform:uppercase;">Client Portal Access Details (Keep Safe for Claim Tracking)</div>
        <div style="margin-top:6px;display:grid;grid-template-columns:repeat(2,1fr);gap:12px;">
          <div>
            <div style="font-size:9px;font-weight:600;color:#92400e;text-transform:uppercase;">Reference Number</div>
            <div style="margin-top:2px;font-family:'IBM Plex Mono',monospace;font-size:13px;font-weight:700;color:#0f172a;">${escapePdfHtml(
              record.referenceNumber
            )}</div>
          </div>
          <div>
            <div style="font-size:9px;font-weight:600;color:#92400e;text-transform:uppercase;">Client Access Key</div>
            <div style="margin-top:2px;font-family:'IBM Plex Mono',monospace;font-size:15px;font-weight:700;color:#0f172a;letter-spacing:0.06em;">${escapePdfHtml(
              options.issuedAccessKey
            )}</div>
          </div>
        </div>
        <div style="margin-top:5px;font-size:10px;color:#92400e;">Use your Reference Number and Client Access Key on My Claim Portal to track progress, review assessments, and print updates.</div>
      </div>
    `
    : '';

  const drivabilityText =
    f.drivableStatus === 'non_drivable'
      ? `Non-Drivable (Requires Towing) — Destination: ${val(f.towingDestination)}`
      : 'Drivable — Routed for Technical Survey Inspection';

  const independentWitnessText = f.independentWitnesses?.trim()
    ? escapePdfHtml(f.independentWitnesses.trim())
    : f.noWitnessReason?.trim()
    ? `None (${escapePdfHtml(f.noWitnessReason.trim())})`
    : '—';

  const sketchHtml =
    f.sketchDataUrl && f.sketchDataUrl.startsWith('data:image/')
      ? `
        <div style="margin-top:10px;border:1px solid #cbd5e1;border-radius:6px;padding:10px;background:#ffffff;">
          <div style="font-size:10px;font-weight:600;color:#475569;margin-bottom:6px;">Recorded Sketch of Accident Scene</div>
          <img src="${escapePdfHtml(
            f.sketchDataUrl
          )}" alt="Accident Scene Sketch" style="max-height:190px;width:100%;object-fit:contain;border:1px solid #e2e8f0;background:#ffffff;" />
        </div>
      `
      : '';

  const evidenceFiles = f.evidenceFiles || [];
  const embeddableImages = evidenceFiles.filter(
    (
      file
    ): file is typeof file & { previewUrl: string } =>
      typeof file.previewUrl === 'string' &&
      file.type.startsWith('image/') &&
      (file.previewUrl.startsWith('data:image/') ||
        file.previewUrl.startsWith('blob:') ||
        file.previewUrl.startsWith('/'))
  );

  const evidenceHtml =
    evidenceFiles.length > 0
      ? `
        <div style="margin-top:10px;border:1px solid #cbd5e1;border-radius:6px;padding:10px;background:#ffffff;">
          <div style="font-size:10px;font-weight:600;color:#475569;margin-bottom:4px;">Attached Evidence Documents & Photos (${
            evidenceFiles.length
          })</div>
          <ul style="margin:0;padding-left:14px;font-size:10px;color:#1e293b;font-family:'IBM Plex Mono',monospace;">
            ${evidenceFiles
              .map(
                (file) =>
                  `<li style="margin-bottom:2px;">${escapePdfHtml(
                    file.name
                  )} (${escapePdfHtml(file.category)}, ${Math.max(
                    1,
                    Math.round(file.size / 1024)
                  )} KB)</li>`
              )
              .join('')}
          </ul>
          ${
            embeddableImages.length > 0
              ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px;">
                  ${embeddableImages
                    .map(
                      (img) => `
                        <div style="border:1px solid #e2e8f0;border-radius:4px;padding:4px;background:#f8fafc;">
                          <img src="${escapePdfHtml(
                            img.previewUrl
                          )}" alt="${escapePdfHtml(
                        img.name
                      )}" style="height:82px;width:100%;object-fit:cover;border-radius:2px;" />
                          <div style="margin-top:3px;font-size:9px;font-family:'IBM Plex Mono',monospace;color:#475569;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapePdfHtml(
                            img.name
                          )}</div>
                        </div>
                      `
                    )
                    .join('')}
                </div>`
              : ''
          }
        </div>
      `
      : '';

  return `
    <div style="color:#0f172a;background:#ffffff;font-size:11px;line-height:1.45;">
      <!-- Official Letterhead -->
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:12px;gap:14px;">
        <div style="display:flex;align-items:flex-start;">
          ${logoHtml}
          <div>
            ${
              orgNameAmharic
                ? `<div style="font-size:13px;font-weight:700;color:#1e293b;">${escapePdfHtml(
                    orgNameAmharic
                  )}</div>`
                : ''
            }
            <div style="font-size:15px;font-weight:700;color:#0f172a;">${escapePdfHtml(
              orgName
            )}</div>
            <div style="font-size:16px;font-weight:800;color:#0f172a;margin-top:2px;">Notification of Motor Accident · የመኪና አደጋ ማስታወቂያ ቅጽ</div>
            <div style="font-size:10px;color:#475569;margin-top:4px;">
              Notification Date: <span style="font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(
                formatDualDate(
                  f.notificationDate || extractNotificationDate(record.submittedAt),
                  { compact: true }
                )
              )}</span> · Submitted: <span style="font-family:'IBM Plex Mono',monospace;">${escapePdfHtml(
                formatTimestampWithEc(record.submittedAt)
              )}</span> · Assigned Branch: <strong style="color:#0f172a;">${escapePdfHtml(
    record.branchName
  )} (${escapePdfHtml(record.branchCode)})</strong>
            </div>
          </div>
        </div>
        <div style="border:1px solid #94a3b8;background:#f8fafc;border-radius:6px;padding:8px 12px;text-align:right;min-width:190px;">
          <div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#475569;">Notification Reference No.</div>
          <div style="font-family:'IBM Plex Mono',monospace;font-size:14px;font-weight:700;color:#064e3b;margin-top:2px;">${escapePdfHtml(
            record.referenceNumber
          )}</div>
          <div style="font-size:10px;color:#475569;margin-top:3px;">
            Claim No.: <strong style="font-family:'IBM Plex Mono',monospace;color:#0f172a;">${escapePdfHtml(
              record.claimNumber || 'Assigned by Claim Adjuster'
            )}</strong>
          </div>
        </div>
      </div>

      ${accessKeyHtml}

      <!-- Section 1 -->
      <div style="margin-top:14px;border-top:1px solid #cbd5e1;padding-top:10px;">
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:#0f172a;margin-bottom:8px;">
          1. Policy &amp; Insured Particulars · የመድን ውልና የባለንብረት መረጃ
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px 16px;">
          ${fieldCell(
            'Assigned Branch',
            `${escapePdfHtml(record.branchName)} (${escapePdfHtml(record.branchCode)})`
          )}
          ${fieldCell('Policy Number', val(f.policyNo), true)}
          ${fieldCell('Policy Renewal Date', val(f.renewalDate), true)}
          <div style="grid-column:span 3;">
            ${fieldCell(
              'Notification Date (GC / Ethiopian Calendar)',
              escapePdfHtml(
                formatDualDate(
                  f.notificationDate || extractNotificationDate(record.submittedAt)
                )
              ),
              true
            )}
          </div>
          ${fieldCell('Insured Full Name (English)', val(insuredNames.english))}
          ${fieldCell('Insured Full Name (አማርኛ)', val(insuredNames.amharic))}
          ${fieldCell('Insured Telephone', val(f.insuredPhone), true)}
          ${fieldCell('Insured Email', val(f.insuredEmail))}
          <div style="grid-column:span 2;">
            ${fieldCell('Insured Address', val(f.insuredAddress))}
          </div>
          ${fieldCell('Occupation', val(f.insuredOccupation))}
          <div style="grid-column:span 3;">
            ${fieldCell(
              'Other Policy Held by Insured',
              f.hasOtherInsuredPolicy === 'yes'
                ? `Yes — ${val(f.otherInsuredPolicyDetails)}`
                : 'No'
            )}
          </div>
        </div>
      </div>

      <!-- Section 2 -->
      <div style="margin-top:12px;border-top:1px solid #cbd5e1;padding-top:10px;">
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:#0f172a;margin-bottom:8px;">
          2. Vehicle &amp; Driver Particulars · የተሽከርካሪና የአሽከርካሪ መረጃ
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px 16px;">
          ${fieldCell('Make & Model', val(f.vehicleMake))}
          ${fieldCell('Year of Manufacture', val(f.vehicleYear), true)}
          ${fieldCell('Registration Plate No.', val(f.plateNumber), true)}
          ${fieldCell('Engine CC', val(f.engineCC), true)}
          ${fieldCell('Purpose of Use', val(f.purposeOfUse))}
          ${fieldCell('Carrying Capacity & Load', val(f.carryingCapacityAndType))}
          <div style="grid-column:span 3;border:1px solid #cbd5e1;background:#f8fafc;border-radius:4px;padding:6px 10px;margin-bottom:6px;">
            <div style="font-size:10px;color:#475569;">Vehicle Drivability &amp; Workflow Routing</div>
            <div style="font-size:11px;font-weight:700;color:#064e3b;margin-top:2px;">${drivabilityText}</div>
          </div>
          ${fieldCell('Driver Full Name', val(f.driverName))}
          ${fieldCell('Driver Telephone', val(f.driverPhone), true)}
          ${fieldCell(
            'Driver Age & Occupation',
            `${val(f.driverAge)} · ${val(f.driverOccupation)}`
          )}
          ${fieldCell('Driver Address', val(f.driverAddress))}
          ${fieldCell(
            'Driving License No. & Grade',
            `${val(f.licenseNo)} (${val(f.licenseGrade)})`,
            true
          )}
          ${fieldCell(
            'License Expiry Date (GC / EC)',
            escapePdfHtml(f.licenseExpiryDate ? formatDualDate(f.licenseExpiryDate) : '—'),
            true
          )}
          <div style="grid-column:span 3;">
            ${fieldCell(
              'Other Policy Held by Driver',
              f.hasOtherDriverPolicy === 'yes'
                ? `Yes — ${val(f.otherDriverPolicyDetails)}`
                : 'No'
            )}
          </div>
        </div>
      </div>

      <!-- Section 3 -->
      <div style="margin-top:12px;border-top:1px solid #cbd5e1;padding-top:10px;">
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:#0f172a;margin-bottom:8px;">
          3. Accident Circumstances &amp; Police Report · የአደጋው ሁኔታና የፖሊስ ሪፖርት
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px 16px;">
          <div style="grid-column:span 2;">
            ${fieldCell(
              'Date & Time of Accident (GC / EC)',
              f.accidentDate
                ? `${escapePdfHtml(formatDualDate(f.accidentDate))} at ${val(f.accidentTime)}`
                : '—',
              true
            )}
          </div>
          <div>
            ${fieldCell('Exact Place of Accident', val(f.accidentPlace))}
          </div>
          ${fieldCell(
            'Speed & Distance from Near Side',
            `${f.vehicleSpeedKmh ? `${escapePdfHtml(f.vehicleSpeedKmh)} km/h` : '—'} · ${val(
              f.distanceFromNearSide
            )}`
          )}
          ${fieldCell(
            'Horn Sounded / Insured in Vehicle',
            `Horn: ${f.hornSounded === 'yes' ? 'Yes' : 'No'} · Insured Present: ${
              f.insuredInVehicle === 'yes' ? 'Yes' : 'No'
            }`
          )}
          ${fieldCell(
            'Police Particulars Taken',
            f.policeParticularsTaken === 'yes' ? 'Yes' : 'No'
          )}
          ${fieldCell('Police Station', val(f.policeStation))}
          ${fieldCell(
            'Investigating Officer & ID',
            `${val(f.policeOfficerName)} (${val(f.policeOfficerId)})`
          )}
          ${fieldCell('Other Party Owner / Driver', val(f.otherPartyOwnerDriver))}
          <div style="grid-column:span 3;margin-bottom:6px;">
            <div style="font-size:10px;color:#475569;margin-bottom:3px;">Detailed Description of Accident</div>
            <div style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:4px;padding:8px;white-space:pre-wrap;font-size:11px;color:#0f172a;">${val(
              f.accidentDescription
            )}</div>
          </div>
          <div style="grid-column:span 3;">
            ${fieldCell('Opinion on Responsible Party', val(f.responsibleOpinion))}
          </div>
        </div>
      </div>

      <!-- Section 4 -->
      <div style="margin-top:12px;border-top:1px solid #cbd5e1;padding-top:10px;">
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:#0f172a;margin-bottom:8px;">
          4. Damages, Injuries, Witnesses &amp; Evidence · ጉዳቶችና ምስክሮች
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:4px 16px;">
          ${fieldCell('Damage to Insured Vehicle', val(f.damageToOwnVehicle))}
          ${fieldCell('Third-Party Property Damage', val(f.damageToThirdParty))}
          <div style="grid-column:span 2;">
            ${fieldCell('Personal Injuries Details', val(f.injuriesDetails))}
          </div>
          ${fieldCell('Witnesses in Vehicle', val(f.inVehicleWitnesses))}
          ${fieldCell('Independent Witnesses', independentWitnessText)}
        </div>
        ${sketchHtml}
        ${evidenceHtml}
      </div>

      <!-- Section 5 -->
      <div style="margin-top:12px;border-top:1px solid #cbd5e1;padding-top:10px;">
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:#0f172a;margin-bottom:6px;">
          5. Declaration &amp; Signatures · ማረጋገጫና ፊርማ
        </div>
        <p style="margin:0 0 10px 0;font-size:10.5px;color:#334155;">
          I/We hereby declare that the foregoing particulars and statements regarding the motor accident are true and accurate to the best of my/our knowledge and belief.
        </p>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;">
          <div style="border:1px solid #cbd5e1;border-radius:6px;padding:10px;">
            <div style="font-size:10px;color:#475569;">Driver Name &amp; Signature</div>
            <div style="margin-top:3px;font-weight:600;color:#0f172a;">${val(
              f.driverSignatureName
            )}</div>
            <div style="margin-top:20px;border-top:1px dashed #94a3b8;padding-top:3px;font-size:9.5px;color:#64748b;">Signature</div>
          </div>
          <div style="border:1px solid #cbd5e1;border-radius:6px;padding:10px;">
            <div style="font-size:10px;color:#475569;">Insured Name &amp; Signature</div>
            <div style="margin-top:3px;font-weight:600;color:#0f172a;">${val(
              f.insuredSignatureName
            )}</div>
            <div style="margin-top:20px;border-top:1px dashed #94a3b8;padding-top:3px;font-size:9.5px;color:#64748b;">Signature</div>
          </div>
          <div style="border:1px solid #cbd5e1;border-radius:6px;padding:10px;">
            <div style="font-size:10px;color:#475569;">Declaration Date &amp; Assigned Desk</div>
            <div style="margin-top:3px;font-family:'IBM Plex Mono',monospace;font-weight:600;color:#0f172a;">${val(
              f.declarationDate
            )}</div>
            <div style="margin-top:10px;font-size:10px;color:#475569;">${escapePdfHtml(
              record.assignedAdjuster || 'Assigned Claim Desk'
            )}</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export async function downloadNotificationPdf(
  record: ClaimRecord | ExtendedClaimRecord,
  options?: {
    branding?: SiteBrandingSettings;
    issuedAccessKey?: string;
  }
): Promise<void> {
  const html = buildNotificationPdfHtml(record, options);
  const slug = (record.claimNumber || record.referenceNumber || 'Notification').replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );
  const orgSlug = (options?.branding?.organizationShortName || options?.branding?.organizationName || 'MCS')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '') || 'MCS';
  await downloadMarkupAsPdf(html, `${orgSlug}_Motor_Notification_${slug}.pdf`);
}
