import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type AssistantSettingsInput } from '@/lib/api';

export function useAssistantSettings() {
  return useQuery({ queryKey: ['assistant-settings'], queryFn: api.assistantSettings });
}

export function useSaveAssistantSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: AssistantSettingsInput) => api.saveAssistantSettings(s),
    onSuccess: (data) => qc.setQueryData(['assistant-settings'], data),
  });
}

/** The Gemini models the saved key can use (and the one in use). Only asked for once a key is set. */
export function useGeminiModels(enabled: boolean) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['gemini-models'],
    queryFn: async () => {
      const r = await api.geminiModels();
      // The server may have just picked a default model; keep Settings in step.
      qc.invalidateQueries({ queryKey: ['assistant-settings'] });
      return r;
    },
    enabled,
    retry: false,
    staleTime: 10 * 60_000,
  });
}

/** The last AI brief written for the dashboard (null until one is asked for). */
/** The Strength Score; worked out again whenever it is fetched. */
export function useStrength() {
  return useQuery({ queryKey: ['strength'], queryFn: api.strength, staleTime: 5 * 60_000 });
}

export function useBrief() {
  return useQuery({ queryKey: ['assistant-brief'], queryFn: api.brief, staleTime: 5 * 60_000 });
}

/** Writes a new brief: one request to the AI provider chosen in Settings. */
export function useWriteBrief() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.writeBrief, onSuccess: (data) => qc.setQueryData(['assistant-brief'], data) });
}
