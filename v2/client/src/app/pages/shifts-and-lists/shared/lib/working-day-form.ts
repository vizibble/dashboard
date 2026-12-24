import type {
  OrganisationSettings,
  OrganisationSettingsFields,
  Shift,
  UpdateOrganisationSettingsInput,
} from '@vizibble/shared/organisation';

/** The editable settings, without response-only fields such as `can_edit`. Add new settings here. */
export function toFormValues(settings: OrganisationSettings): OrganisationSettingsFields {
  return {
    timezone: settings.timezone,
    day_start: settings.day_start,
    shifts: settings.shifts.map(({ name, start, end }) => ({ name, start, end })),
  };
}

function sameShifts(a: Shift[], b: Shift[]) {
  return (
    a.length === b.length &&
    a.every((shift, index) => {
      const other = b[index];

      return (
        other !== undefined &&
        shift.name === other.name &&
        shift.start === other.start &&
        shift.end === other.end
      );
    })
  );
}

/** Only the settings that differ from what's saved, so one section never overwrites another. */
export function changedSettings(
  values: OrganisationSettingsFields,
  saved: OrganisationSettingsFields,
): UpdateOrganisationSettingsInput {
  const changes: UpdateOrganisationSettingsInput = {};

  if (values.timezone !== saved.timezone) {
    changes.timezone = values.timezone;
  }
  if (values.day_start !== saved.day_start) {
    changes.day_start = values.day_start;
  }
  if (!sameShifts(values.shifts, saved.shifts)) {
    changes.shifts = values.shifts;
  }

  return changes;
}
