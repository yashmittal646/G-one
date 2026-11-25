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

export const useMe = (enabled = true) => useQuery({ queryKey: keys.me, queryFn: () => call(api.GET("/auth/me")), enabled });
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
export function useRefreshPerson() {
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
  const qc = useQueryClient();
  const refresh = useRefreshPerson();
  type V = { medicationId: string; body: Schemas["DoseIn"] };
  type Doses = Schemas["DoseOut"][];
  return useMutation({
    mutationFn: (v: V) =>
      call(api.POST("/profiles/{profile_id}/medications/{medication_id}/doses", { params: { path: { profile_id: id, medication_id: v.medicationId } }, body: v.body })),
    scope: { id: `doses-${id}` },
    // The tick shows straight away; the save (and the person's other data) catches up behind it.
    onMutate: async (v: V) => {
      const key = keys.doses(id, v.body.scheduled_on);
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<Doses>(key);
      if (before) qc.setQueryData<Doses>(key, before.map((d) => (d.medication_id === v.medicationId && d.slot === v.body.slot ? { ...d, status: v.body.status } : d)));
      return { before, key };
    },
    onError: (_e, _v, ctx) => { if (ctx?.before) qc.setQueryData(ctx.key, ctx.before); },
    onSettled: () => refresh(id),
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

// ---------------------------------------------------------------- Phase 2: records, reports, labs, medicines

export type RecordKind = Schemas["RecordKind"];
export type LabResult = Schemas["LabOut"];
export type Medication = Schemas["MedicationOut"];
export type Prescription = Schemas["PrescriptionOut"];
export type DocumentOut = Schemas["DocumentOut"];
export type PrescriptionDraft = {
  doctor_name: string | null;
  prescribed_on: string | null;
  diagnosis: string | null;
  document_id: string;
  medications: { name: string; dose: string | null; frequency: string | null; days: number | null }[];
};
export type ExtractResult = ({ kind: "report"; results: LabResult[] } | { kind: "prescription"; draft: PrescriptionDraft }) & { warnings?: string[] };

const pid = (id: string) => ({ path: { profile_id: id } });

export const useRecords = (id: string) =>
  useQuery({ queryKey: [...keys.person(id), "records"], queryFn: () => call(api.GET("/profiles/{profile_id}/records", { params: pid(id) })) });

export function useSaveRecord(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: ({ recordId, body }: { recordId?: string; body: Schemas["RecordIn"] }) =>
      recordId
        ? call(api.PUT("/profiles/{profile_id}/records/{record_id}", { params: { path: { profile_id: id, record_id: recordId } }, body }))
        : call(api.POST("/profiles/{profile_id}/records", { params: pid(id), body })),
    onSuccess: () => refresh(id),
  });
}

export function useDeleteRecord(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (recordId: string) => call(api.DELETE("/profiles/{profile_id}/records/{record_id}", { params: { path: { profile_id: id, record_id: recordId } } })),
    onSuccess: () => refresh(id),
  });
}

export const useDocuments = (id: string) =>
  useQuery({ queryKey: [...keys.person(id), "documents"], queryFn: () => call(api.GET("/profiles/{profile_id}/documents", { params: pid(id) })) });

export function useUploadDocument(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (v: { file: File; kind: Schemas["DocumentKind"]; title: string; document_date?: string }) =>
      call(
        api.POST("/profiles/{profile_id}/documents", {
          params: pid(id),
          // Multipart: the generated type says string for the file, so build FormData ourselves.
          body: v as unknown as Schemas["Body_upload_document_profiles__profile_id__documents_post"],
          bodySerializer: () => {
            const fd = new FormData();
            fd.append("file", v.file);
            fd.append("kind", v.kind);
            fd.append("title", v.title);
            if (v.document_date) fd.append("document_date", v.document_date);
            return fd;
          },
        }),
      ),
    onSuccess: () => refresh(id),
  });
}

export function useDeleteDocument(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (documentId: string) => call(api.DELETE("/profiles/{profile_id}/documents/{document_id}", { params: { path: { profile_id: id, document_id: documentId } } })),
    onSuccess: () => refresh(id),
  });
}

export function useExtractDocument(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (documentId: string) =>
      call(api.POST("/profiles/{profile_id}/documents/{document_id}/extract", { params: { path: { profile_id: id, document_id: documentId } } })) as Promise<ExtractResult>,
    onSuccess: () => refresh(id),
  });
}

/** Uploaded files need the auth header, so fetch them as a blob for previews/downloads. */
export function useDocumentBlob(id: string, documentId: string, enabled = true) {
  return useQuery({
    queryKey: [...keys.person(id), "doc-blob", documentId],
    enabled,
    staleTime: Infinity,
    queryFn: async () => {
      const r = await api.GET("/profiles/{profile_id}/documents/{document_id}/file", {
        params: { path: { profile_id: id, document_id: documentId } },
        parseAs: "blob",
      });
      if (!r.response.ok || !r.data) throw new Error("Couldn't load the file");
      return URL.createObjectURL(r.data as Blob);
    },
  });
}

export const useUnconfirmedLabs = (id: string) =>
  useQuery({
    queryKey: [...keys.labs(id), "unconfirmed"],
    queryFn: () => call(api.GET("/profiles/{profile_id}/labs", { params: { ...pid(id), query: { unconfirmed: true } } })),
  });

export const useLabTests = (id: string) =>
  useQuery({ queryKey: [...keys.labs(id), "tests"], queryFn: () => call(api.GET("/profiles/{profile_id}/labs/tests", { params: pid(id) })) });

export const useLabSeries = (id: string, test: string | null) =>
  useQuery({
    queryKey: [...keys.labs(id), "series", test],
    enabled: !!test,
    queryFn: () => call(api.GET("/profiles/{profile_id}/labs/series", { params: { ...pid(id), query: { test: test! } } })),
  });

export function useSaveLab(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: ({ labId, body }: { labId?: string; body: Schemas["LabIn"] }) =>
      labId
        ? call(api.PUT("/profiles/{profile_id}/labs/{lab_id}", { params: { path: { profile_id: id, lab_id: labId } }, body }))
        : call(api.POST("/profiles/{profile_id}/labs", { params: pid(id), body })),
    onSuccess: () => refresh(id),
  });
}

export function useDeleteLab(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (labId: string) => call(api.DELETE("/profiles/{profile_id}/labs/{lab_id}", { params: { path: { profile_id: id, lab_id: labId } } })),
    onSuccess: () => refresh(id),
  });
}

export function useConfirmLabs(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (ids: string[]) => call(api.POST("/profiles/{profile_id}/labs/confirm", { params: pid(id), body: { ids } })),
    onSuccess: () => refresh(id),
  });
}

export const usePrescriptions = (id: string) =>
  useQuery({ queryKey: [...keys.person(id), "prescriptions"], queryFn: () => call(api.GET("/profiles/{profile_id}/prescriptions", { params: pid(id) })) });

export function useAddPrescription(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: async ({ body, schedule }: { body: Schemas["PrescriptionIn"]; schedule: boolean }) => {
      const rx = await call(api.POST("/profiles/{profile_id}/prescriptions", { params: pid(id), body }));
      if (schedule && body.medications?.length)
        await call(api.POST("/profiles/{profile_id}/prescriptions/{prescription_id}/medications", { params: { path: { profile_id: id, prescription_id: rx.id } }, body: {} }));
      return rx;
    },
    onSuccess: () => refresh(id),
  });
}

export function useScheduleFromPrescription(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (prescriptionId: string) =>
      call(api.POST("/profiles/{profile_id}/prescriptions/{prescription_id}/medications", { params: { path: { profile_id: id, prescription_id: prescriptionId } }, body: {} })),
    onSuccess: () => refresh(id),
  });
}

export function useDeletePrescription(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (prescriptionId: string) =>
      call(api.DELETE("/profiles/{profile_id}/prescriptions/{prescription_id}", { params: { path: { profile_id: id, prescription_id: prescriptionId } } })),
    onSuccess: () => refresh(id),
  });
}

export const useMedications = (id: string) =>
  useQuery({ queryKey: [...keys.person(id), "medications"], queryFn: () => call(api.GET("/profiles/{profile_id}/medications", { params: pid(id) })) });

export const useAdherence = (id: string) =>
  useQuery({ queryKey: [...keys.person(id), "adherence"], queryFn: () => call(api.GET("/profiles/{profile_id}/medications/adherence", { params: { ...pid(id), query: { days: 30 } } })) });

export function useSaveMedication(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: ({ medicationId, body }: { medicationId?: string; body: Schemas["MedicationIn"] }) =>
      medicationId
        ? call(api.PUT("/profiles/{profile_id}/medications/{medication_id}", { params: { path: { profile_id: id, medication_id: medicationId } }, body }))
        : call(api.POST("/profiles/{profile_id}/medications", { params: pid(id), body })),
    onSuccess: () => refresh(id),
  });
}

export function useStopMedication(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (medicationId: string) =>
      call(api.POST("/profiles/{profile_id}/medications/{medication_id}/stop", { params: { path: { profile_id: id, medication_id: medicationId } } })),
    onSuccess: () => refresh(id),
  });
}

export function useDeleteMedication(id: string) {
  const refresh = useRefreshPerson();
  return useMutation({
    mutationFn: (medicationId: string) =>
      call(api.DELETE("/profiles/{profile_id}/medications/{medication_id}", { params: { path: { profile_id: id, medication_id: medicationId } } })),
    onSuccess: () => refresh(id),
  });
}

/** Live allergy check while typing a medicine name. */
export const useAllergyCheck = (id: string, name: string) =>
  useQuery({
    queryKey: [...keys.person(id), "allergy-check", name.trim().toLowerCase()],
    enabled: name.trim().length >= 3,
    queryFn: () => call(api.GET("/profiles/{profile_id}/medications/check", { params: { ...pid(id), query: { name } } })) as Promise<{ warnings: string[] }>,
  });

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

/** Rename, change avatar or blood group. */
export function useUpdateProfile(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["ProfileUpdate"]) => call(api.PATCH("/profiles/{profile_id}", { params: { path: { profile_id: id } }, body })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.person(id) });
      qc.invalidateQueries({ queryKey: keys.profiles });
      qc.invalidateQueries({ queryKey: keys.dashboard });
    },
  });
}
