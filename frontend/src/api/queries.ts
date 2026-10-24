import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, call, type Schemas } from "./client";

/** Query keys: everything about one person lives under ["p", id] so a save can refresh just that person. */
export const keys = {
  me: ["me"] as const,
  profiles: ["profiles"] as const,
  dashboard: ["dashboard"] as const,
  notifications: ["notifications"] as const,
  person: (id: string) => ["p", id] as const,
  doses: (id: string, on: string) => ["p", id, "doses", on] as const,
  appointments: (id: string) => ["p", id, "appointments"] as const,
  vaccinations: (id: string) => ["p", id, "vaccinations"] as const,
  labs: (id: string) => ["p", id, "labs"] as const,
  allergies: (id: string) => ["p", id, "allergies"] as const,
};

export const useMe = () => useQuery({ queryKey: keys.me, queryFn: () => call(api.GET("/auth/me")) });
export const useProfiles = () => useQuery({ queryKey: keys.profiles, queryFn: () => call(api.GET("/profiles")) });
export const useDashboard = () => useQuery({ queryKey: keys.dashboard, queryFn: () => call(api.GET("/dashboard")) });

export const useProfile = (id: string) =>
  useQuery({ queryKey: [...keys.person(id), "profile"], queryFn: () => call(api.GET("/profiles/{profile_id}", { params: { path: { profile_id: id } } })) });

export const useNotifications = () =>
  useQuery({ queryKey: keys.notifications, queryFn: () => call(api.GET("/notifications", { params: { query: { unread_only: true } } })) });

export const useDoses = (id: string, on: string) =>
  useQuery({ queryKey: keys.doses(id, on), queryFn: () => call(api.GET("/profiles/{profile_id}/doses", { params: { path: { profile_id: id }, query: { on } } })) });

export const useAppointments = (id: string) =>
  useQuery({
    queryKey: keys.appointments(id),
    queryFn: () => call(api.GET("/profiles/{profile_id}/appointments", { params: { path: { profile_id: id }, query: { state: "upcoming" } } })),
  });

export const useVaccinations = (id: string) =>
  useQuery({ queryKey: keys.vaccinations(id), queryFn: () => call(api.GET("/profiles/{profile_id}/vaccinations", { params: { path: { profile_id: id } } })) });

export const useLabs = (id: string) =>
  useQuery({ queryKey: keys.labs(id), queryFn: () => call(api.GET("/profiles/{profile_id}/labs", { params: { path: { profile_id: id } } })) });

export const useAllergies = (id: string) =>
  useQuery({
    queryKey: keys.allergies(id),
    queryFn: () => call(api.GET("/profiles/{profile_id}/records", { params: { path: { profile_id: id }, query: { kind: "allergy" } } })),
  });

/** After changing anything about a person, refresh their data and the family dashboard. */
function useRefreshPerson() {
  const qc = useQueryClient();
  return (id: string) => {
    qc.invalidateQueries({ queryKey: keys.person(id) });
    qc.invalidateQueries({ queryKey: keys.dashboard });
  };
}

export function useAddChild() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["ProfileIn"]) => call(api.POST("/profiles", { body })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.profiles });
      qc.invalidateQueries({ queryKey: keys.dashboard });
    },
  });
}

export function useLogDose(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (v: { medicationId: string; body: Schemas["DoseIn"] }) =>
      call(api.POST("/profiles/{profile_id}/medications/{medication_id}/doses", { params: { path: { profile_id: id, medication_id: v.medicationId } }, body: v.body })),
    onSuccess: () => refresh(id),
  });
}

export function useCompleteAppointment(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (appointmentId: string) =>
      call(api.PATCH("/profiles/{profile_id}/appointments/{appointment_id}", { params: { path: { profile_id: id, appointment_id: appointmentId } }, body: { status: "done" } })),
    onSuccess: () => refresh(id),
  });
}

export function useMarkVaccineGiven(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (v: { vaccinationId: string; given_on: string }) =>
      call(api.POST("/profiles/{profile_id}/vaccinations/{vaccination_id}/given", { params: { path: { profile_id: id, vaccination_id: v.vaccinationId } }, body: { given_on: v.given_on } })),
    onSuccess: () => refresh(id),
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (nid: string) => call(api.POST("/notifications/{notification_id}/read", { params: { path: { notification_id: nid } } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.notifications });
      qc.invalidateQueries({ queryKey: keys.dashboard });
    },
  });
}
