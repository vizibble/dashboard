import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { authClient } from '@/features/auth/client';
import { useToast } from '@/shared/hooks/use-toast';

type Organisation = {
  id: string;
  name: string;
};

type OrganisationContextValue = {
  organisations: Organisation[];
  organisation: Organisation | undefined;
  isLoading: boolean;
  isError: boolean;
  selectOrganisation: (organisationId: string) => void;
  refetch: () => Promise<void>;
};

const OrganisationContext = createContext<OrganisationContextValue | null>(null);

const ACTIVE_ORGANISATION_KEY = 'vizibble.active-organisation';

export function OrganisationProvider({ children }: { children: ReactNode }) {
  const [organisations, setOrganisations] = useState<Organisation[]>([]);

  const [organisationId, setOrganisationId] = useState<string>();

  const [isLoading, setIsLoading] = useState(true);

  const [isError, setIsError] = useState(false);

  const toast = useToast();

  const load = useCallback(async () => {
    setIsLoading(true);
    setIsError(false);
    try {
      const result = await authClient.organization.list();

      if (result.error) {
        throw new Error("Couldn't load organisations.");
      }
      const data = (result.data ?? []) as Organisation[];

      setOrganisations(data);

      const savedId = await SecureStore.getItemAsync(ACTIVE_ORGANISATION_KEY);

      const nextId =
        data.find((item) => item.id === savedId)?.id ??
        data.find((item) => item.id === organisationId)?.id ??
        data[0]?.id;

      setOrganisationId(nextId);
      if (nextId) {
        await SecureStore.setItemAsync(ACTIVE_ORGANISATION_KEY, nextId);
      }
    } catch (error) {
      setIsError(true);
      toast.error('Could not load organisations', error instanceof Error ? error.message : 'Try again.');
    } finally {
      setIsLoading(false);
    }
  }, [organisationId, toast]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);

    return () => clearTimeout(timer);
  }, [load]);

  const selectOrganisation = useCallback(
    (selectedId: string) => {
      if (!organisations.some((item) => item.id === selectedId)) {
        return;
      }
      setOrganisationId(selectedId);
      void SecureStore.setItemAsync(ACTIVE_ORGANISATION_KEY, selectedId);
    },
    [organisations],
  );

  const value = useMemo<OrganisationContextValue>(
    () => ({
      organisations,
      organisation: organisations.find((item) => item.id === organisationId),
      isLoading,
      isError,
      selectOrganisation,
      refetch: load,
    }),
    [organisations, organisationId, isLoading, isError, load, selectOrganisation],
  );

  return <OrganisationContext.Provider value={value}>{children}</OrganisationContext.Provider>;
}

export function useOrganisation() {
  const context = useContext(OrganisationContext);

  if (!context) {
    throw new Error('useOrganisation must be used within OrganisationProvider.');
  }

  return context;
}
