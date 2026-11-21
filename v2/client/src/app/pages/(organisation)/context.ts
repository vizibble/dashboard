import type { OrganisationContextValue, OrganisationSummary } from '@/app/pages/(organisation)/types';
import { createContext, useContext } from 'react';

export type { OrganisationContextValue, OrganisationSummary };

export const organisationContext = createContext<OrganisationContextValue | null>(null);

/** The active organisation and the member's role. Throws outside RequireOrganisation. */
export function useOrganisationContext(): OrganisationContextValue {
  const context = useContext(organisationContext);

  if (!context) {
    throw new Error('useOrganisationContext must be used within RequireOrganisation.');
  }

  return context;
}
