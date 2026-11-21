import { createCustomIcon } from '@/app/shared/components/icons/custom-icon';

// Dashboard
const dashOutline = (
  <>
    <rect x="34" y="38" width="188" height="180" rx="18" />
    <path d="M128 38 V218 M34 128 H222" />

    <path d="M54 76 H94 M54 96 H80" />
    <path d="M150 104 L166 82 L182 94 L202 64" />

    <path d="M54 190 V166 M74 190 V150 M94 190 V174" />

    <circle cx="176" cy="172" r="20" />
    <path d="M166 172 L173 179 L186 165" />
  </>
);

const dashTint = (
  <>
    <rect x="34" y="38" width="94" height="90" rx="18" />
    <rect x="128" y="128" width="94" height="90" rx="18" />
  </>
);

export const CustomDashboardIcon = createCustomIcon('CustomDashboardIcon', dashOutline, dashTint);

// Reports
const reportOutline = (
  <>
    <path d="M64 36 H154 L196 78 V220 H64 Z" />
    <path d="M154 36 V78 H196" />

    <path d="M88 104 H168 M88 126 H148" />

    <path d="M88 190 H172" />
    <path d="M96 178 V154 M124 178 V140 M152 178 V118" />

    <path d="M92 150 L120 136 L148 114 L168 96" />
  </>
);

const reportTint = (
  <>
    <path d="M64 36 H154 L196 78 V220 H64 Z" />
    <path d="M154 36 V78 H196" />
  </>
);

export const CustomReportsIcon = createCustomIcon('CustomReportsIcon', reportOutline, reportTint);

// Alerts
const alertOutline = (
  <>
    <path
      d="
      M128 42
      C94 42 70 68 70 106
      V148
      C70 164 62 178 48 190
      H208
      C194 178 186 164 186 148
      V106
      C186 68 162 42 128 42 Z
    "
    />

    <path d="M108 204 C112 222 144 222 148 204" />
    <path d="M128 42 V30" />

    <circle cx="196" cy="58" r="22" />
    <path d="M196 46 V60 M196 68 V69" />
  </>
);

const alertTint = <circle cx="196" cy="58" r="22" />;

export const CustomAlertsIcon = createCustomIcon('CustomAlertsIcon', alertOutline, alertTint);

// Devices
const deviceOutline = (
  <>
    <rect x="34" y="62" width="188" height="154" rx="18" />

    <path d="M88 62 V42 H168 V62" />

    <rect x="56" y="86" width="110" height="76" rx="8" />

    <path d="M68 136 H88 L100 112 L116 146 L132 124 H152" />

    <circle cx="190" cy="100" r="7" />
    <circle cx="190" cy="128" r="7" />

    <path d="M58 184 H88 M104 184 H134 M150 184 H180" />
  </>
);

const deviceTint = <rect x="56" y="86" width="110" height="76" rx="8" />;

export const CustomDeviceIcon = createCustomIcon('CustomDeviceIcon', deviceOutline, deviceTint);

// Templates
const templateOutline = (
  <>
    <path d="M76 38 H190 L218 66 V190" />
    <path d="M190 38 V66 H218" />

    <rect x="38" y="72" width="150" height="148" rx="14" />

    <rect x="58" y="92" width="46" height="46" rx="6" />
    <path d="M120 102 H168 M120 120 H154" />

    <path d="M58 160 H168 M58 178 H168 M58 196 H128" />
  </>
);

const templateTint = (
  <>
    <rect x="38" y="72" width="150" height="148" rx="14" />
    <rect x="58" y="92" width="46" height="46" rx="6" />
  </>
);

export const CustomTemplateIcon = createCustomIcon('CustomTemplateIcon', templateOutline, templateTint);

// Locations
const locationOutline = (
  <>
    <path
      d="
      M128 222
      C128 222 54 150 54 96
      A74 74 0 1 1 202 96
      C202 150 128 222 128 222 Z
    "
    />

    <circle cx="128" cy="96" r="30" />
    <circle cx="128" cy="96" r="7" />
  </>
);

const locationTint = <circle cx="128" cy="96" r="30" />;

export const CustomLocationIcon = createCustomIcon('CustomLocationIcon', locationOutline, locationTint);

// Members
const membersOutline = (
  <>
    <circle cx="96" cy="82" r="30" />

    <path
      d="
      M34 204
      V190
      C34 158 60 140 96 140
      C132 140 158 158 158 190
      V204
    "
    />

    <path d="M156 56 C174 62 186 78 186 96 C186 110 178 122 166 130" />

    <path
      d="
      M166 150
      C198 156 218 178 218 204
    "
    />
  </>
);

const membersTint = (
  <>
    <circle cx="96" cy="82" r="30" />
    <path
      d="
      M34 204
      V190
      C34 158 60 140 96 140
      C132 140 158 158 158 190
      V204 Z
    "
    />
  </>
);

export const CustomMembersIcon = createCustomIcon('CustomMembersIcon', membersOutline, membersTint);

// Integrations
const integrationsOutline = (
  <>
    <rect x="30" y="82" width="64" height="92" rx="12" />
    <rect x="162" y="82" width="64" height="92" rx="12" />

    <circle cx="62" cy="110" r="10" />
    <path d="M48 144 H76" />

    <circle cx="194" cy="110" r="10" />
    <path d="M180 144 H208" />

    <path d="M94 110 H108 L128 128 L148 110 H162" />
    <path d="M94 146 H108 L128 128 L148 146 H162" />

    <circle cx="128" cy="128" r="18" />
  </>
);

const integrationsTint = <circle cx="128" cy="128" r="18" />;

export const CustomIntegrationsIcon = createCustomIcon(
  'CustomIntegrationsIcon',
  integrationsOutline,
  integrationsTint,
);

// Settings
const settingsOutline = (
  <>
    <path
      d="
      M108 30 H148
      L154 52
      C164 56 172 60 180 68
      L202 62 L222 98
      L204 116
      C208 126 208 134 204 144
      L222 162 L202 198
      L180 190
      C172 198 164 202 154 206
      L148 228 H108
      L102 206
      C92 202 84 198 76 190
      L54 198 L34 162
      L52 144
      C48 134 48 126 52 116
      L34 98 L54 62
      L76 68
      C84 60 92 56 102 52 Z
    "
    />

    <circle cx="128" cy="128" r="34" />
  </>
);

const settingsTint = <circle cx="128" cy="128" r="34" />;

export const CustomSettingsIcon = createCustomIcon('CustomSettingsIcon', settingsOutline, settingsTint);
