/** Phase 3 data: schedule, vaccines, care team, vitals, growth, puberty, symptoms, family history, timeline. */
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { api, call, type Schemas } from "./client";
import { keys, useRefreshPerson } from "./queries";

export type Vital = Schemas["VitalOut"];
export type VitalKind = Schemas["VitalKind"];
export type Growth = Schemas["GrowthOut"];
export type Puberty = Schemas["PubertyOut"];
export type Symptom = Schemas["SymptomOut"];
export type Provider = Schemas["ProviderOut"];
export type FamilyEntry = Schemas["FamilyHistoryOut"];
export type Vaccination = Schemas["VaccinationOut"];
export type TimelineItem = Schemas["TimelineItem"];

const pid = (id: string) => ({ path: { profile_id: id } });

/** A list belonging to one person, cached under ["p", id, name]. */
function usePersonList<T>(id: string, name: string, fetcher: () => Promise<T>, enabled = true) {
  return useQuery({ queryKey: [...keys.person(id), name], queryFn: fetcher, enabled });
}

/** A change to one person's data that refreshes everything shown about them. */
function usePersonMutation<V, R>(id: string, fn: (v: V) => Promise<R>) {
  const refresh = useRefreshPerson();
  return useMutation({ mutationFn: fn, onSuccess: () => refresh(id) });
}

// ---------------------------------------------------------------- appointments & care team

export const useAllAppointments = (id: string) =>
  usePersonList(id, "appointments-all", () => call(api.GET("/profiles/{profile_id}/appointments", { params: pid(id) })));

export const useSaveAppointment = (id: string) =>
  usePersonMutation(id, ({ appointmentId, body }: { appointmentId?: string; body: Schemas["AppointmentIn"] }) =>
    appointmentId
      ? call(api.PATCH("/profiles/{profile_id}/appointments/{appointment_id}", { params: { path: { profile_id: id, appointment_id: appointmentId } }, body }))
      : call(api.POST("/profiles/{profile_id}/appointments", { params: pid(id), body })),
  );

export const useUpdateAppointment = (id: string) =>
  usePersonMutation(id, ({ appointmentId, body }: { appointmentId: string; body: Schemas["AppointmentUpdate"] }) =>
    call(api.PATCH("/profiles/{profile_id}/appointments/{appointment_id}", { params: { path: { profile_id: id, appointment_id: appointmentId } }, body })),
  );

export const useDeleteAppointment = (id: string) =>
  usePersonMutation(id, (appointmentId: string) =>
    call(api.DELETE("/profiles/{profile_id}/appointments/{appointment_id}", { params: { path: { profile_id: id, appointment_id: appointmentId } } })),
  );

export const useSyncAppointments = (id: string) =>
  usePersonMutation(id, () => call(api.POST("/profiles/{profile_id}/appointments/sync", { params: pid(id) })));

export const useProviders = (id: string) =>
  usePersonList(id, "providers", () => call(api.GET("/profiles/{profile_id}/providers", { params: pid(id) })));

export const useSaveProvider = (id: string) =>
  usePersonMutation(id, ({ providerId, body }: { providerId?: string; body: Schemas["ProviderIn"] }) =>
    providerId
      ? call(api.PUT("/profiles/{profile_id}/providers/{provider_id}", { params: { path: { profile_id: id, provider_id: providerId } }, body }))
      : call(api.POST("/profiles/{profile_id}/providers", { params: pid(id), body })),
  );

export const useDeleteProvider = (id: string) =>
  usePersonMutation(id, (providerId: string) =>
    call(api.DELETE("/profiles/{profile_id}/providers/{provider_id}", { params: { path: { profile_id: id, provider_id: providerId } } })),
  );

export const useSeedVaccines = (id: string) =>
  usePersonMutation(id, () => call(api.POST("/profiles/{profile_id}/vaccinations/seed", { params: pid(id) })));

/** Move a dose's planned date. */
export const usePlanVaccine = (id: string) =>
  usePersonMutation(id, ({ vaccinationId, due_on }: { vaccinationId: string; due_on: string }) =>
    call(api.PATCH("/profiles/{profile_id}/vaccinations/{vaccination_id}", { params: { path: { profile_id: id, vaccination_id: vaccinationId } }, body: { due_on } })),
  );

/** "These were all given": mark every overdue dose as done before joining. */
export const useCatchUpVaccines = (id: string) =>
  usePersonMutation(id, () => call(api.POST("/profiles/{profile_id}/vaccinations/catch-up", { params: pid(id) })));

// ---------------------------------------------------------------- vitals, growth, puberty, symptoms

/** All readings (every kind); the page groups them so each kind's tile can show its latest value. */
export const useVitals = (id: string) => usePersonList(id, "vitals", () => call(api.GET("/profiles/{profile_id}/vitals", { params: pid(id) })));

export const useAddVital = (id: string) =>
  usePersonMutation(id, (body: Schemas["VitalIn"]) => call(api.POST("/profiles/{profile_id}/vitals", { params: pid(id), body })));

export const useDeleteVital = (id: string) =>
  usePersonMutation(id, (readingId: string) =>
    call(api.DELETE("/profiles/{profile_id}/vitals/{reading_id}", { params: { path: { profile_id: id, reading_id: readingId } } })),
  );

export const useGrowth = (id: string) => usePersonList(id, "growth", () => call(api.GET("/profiles/{profile_id}/growth", { params: pid(id) })));

export const useAddGrowth = (id: string) =>
  usePersonMutation(id, (body: Schemas["GrowthIn"]) => call(api.POST("/profiles/{profile_id}/growth", { params: pid(id), body })));

export const useDeleteGrowth = (id: string) =>
  usePersonMutation(id, (entryId: string) =>
    call(api.DELETE("/profiles/{profile_id}/growth/{entry_id}", { params: { path: { profile_id: id, entry_id: entryId } } })),
  );

export const usePuberty = (id: string, enabled = true) =>
  usePersonList(id, "puberty", () => call(api.GET("/profiles/{profile_id}/puberty", { params: pid(id) })), enabled);

export const useAddPuberty = (id: string) =>
  usePersonMutation(id, (body: Schemas["PubertyIn"]) => call(api.POST("/profiles/{profile_id}/puberty", { params: pid(id), body })));

export const useDeletePuberty = (id: string) =>
  usePersonMutation(id, (eventId: string) =>
    call(api.DELETE("/profiles/{profile_id}/puberty/{event_id}", { params: { path: { profile_id: id, event_id: eventId } } })),
  );

export const useSymptoms = (id: string) =>
  usePersonList(id, "symptoms", () => call(api.GET("/profiles/{profile_id}/symptoms", { params: pid(id) })));

export const useSaveSymptom = (id: string) =>
  usePersonMutation(id, ({ symptomId, body }: { symptomId?: string; body: Schemas["SymptomIn"] }) =>
    symptomId
      ? call(api.PUT("/profiles/{profile_id}/symptoms/{symptom_id}", { params: { path: { profile_id: id, symptom_id: symptomId } }, body }))
      : call(api.POST("/profiles/{profile_id}/symptoms", { params: pid(id), body })),
  );

export const useDeleteSymptom = (id: string) =>
  usePersonMutation(id, (symptomId: string) =>
    call(api.DELETE("/profiles/{profile_id}/symptoms/{symptom_id}", { params: { path: { profile_id: id, symptom_id: symptomId } } })),
  );

// ---------------------------------------------------------------- family history

export const useFamilyHistory = (id: string) =>
  usePersonList(id, "family", () => call(api.GET("/profiles/{profile_id}/family-history", { params: pid(id) })));

export const useFamilyConditions = (id: string) =>
  useQuery({
    queryKey: ["family-conditions"],
    staleTime: Infinity,
    queryFn: () => call(api.GET("/profiles/{profile_id}/family-history/conditions", { params: pid(id) })),
  });

export const useAddFamilyHistory = (id: string) =>
  usePersonMutation(id, (body: Schemas["FamilyHistoryIn"]) => call(api.POST("/profiles/{profile_id}/family-history", { params: pid(id), body })));

export const useDeleteFamilyHistory = (id: string) =>
  usePersonMutation(id, (entryId: string) =>
    call(api.DELETE("/profiles/{profile_id}/family-history/{entry_id}", { params: { path: { profile_id: id, entry_id: entryId } } })),
  );

// ---------------------------------------------------------------- timeline (paged)

const PAGE = 40;
export const useTimeline = (id: string) =>
  useInfiniteQuery({
    queryKey: [...keys.person(id), "timeline"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      call(api.GET("/profiles/{profile_id}/timeline", { params: { ...pid(id), query: { limit: PAGE, offset: pageParam } } })),
    getNextPageParam: (last, all) => (last.length === PAGE ? all.length * PAGE : undefined),
  });
