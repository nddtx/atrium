import type {
  AlertRuleView,
  BackupView,
  BookmarkGroupView,
  Bootstrap,
  ChangeArea,
  ChannelView,
  ConfigFileStatus,
  DockerContainer,
  HistoryRange,
  MaintenanceView,
  NotificationView,
  PageDetail,
  Permission,
  ServiceHistory,
  ServiceView,
  SettingsView,
  UserView,
} from '@atrium/shared';
import { QueryClient, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { api, RequestError, setCsrfToken } from './api.ts';
import { setClock } from './format.ts';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // The event stream reports changes, so data does not go stale on its own.
      staleTime: Number.POSITIVE_INFINITY,
      retry: (count, error) =>
        count < 2 && !(error instanceof RequestError && error.status >= 400 && error.status < 500),
    },
  },
});

/** Query keys start with the area from the event stream that invalidates them. */
const keys = {
  bootstrap: ['bootstrap'],
  page: (id: string) => ['pages', id],
  services: ['services'],
  history: (id: string, range: HistoryRange) => ['history', id, range],
  bookmarks: ['bookmarks'],
  alertRules: ['alerts', 'rules'],
  maintenance: ['alerts', 'maintenance'],
  channels: ['channels'],
  notifications: ['notifications'],
  users: ['users'],
  settings: ['settings'],
  configStatus: ['settings', 'file'],
  backups: ['backups'],
  docker: ['docker'],
} as const;

export function invalidate(areas: readonly ChangeArea[]): Promise<unknown> {
  return Promise.all(areas.map((area) => queryClient.invalidateQueries({ queryKey: [area] })));
}

/** Loads the first data, and hands the parts that are needed outside of React to their modules. */
export async function loadBootstrap(): Promise<Bootstrap> {
  const data = await api.get<Bootstrap>('/bootstrap');
  setCsrfToken(data.csrfToken);
  setClock(data.general.hourCycle);
  return data;
}

export function useBootstrap(): Bootstrap {
  return useSuspenseQuery({ queryKey: keys.bootstrap, queryFn: loadBootstrap }).data;
}

/** Only decides what the UI offers. The server checks every request itself. */
export function useCan(permission: Permission): boolean {
  return useBootstrap().user?.permissions.includes(permission) ?? false;
}

export const usePage = (id: string) =>
  useQuery({
    queryKey: keys.page(id),
    queryFn: () => api.get<PageDetail>(`/pages/${encodeURIComponent(id)}`),
    enabled: id !== '',
  });

export const useServices = () =>
  useQuery({ queryKey: keys.services, queryFn: () => api.get<ServiceView[]>('/services') });

export const useServiceHistory = (id: string, range: HistoryRange) =>
  useQuery({
    queryKey: keys.history(id, range),
    queryFn: () => api.get<ServiceHistory>(`/services/${id}/history?range=${range}`),
    staleTime: 30_000,
  });

export const useBookmarkGroups = () =>
  useQuery({
    queryKey: keys.bookmarks,
    queryFn: () => api.get<BookmarkGroupView[]>('/bookmark-groups'),
  });

export const useAlertRules = () =>
  useQuery({ queryKey: keys.alertRules, queryFn: () => api.get<AlertRuleView[]>('/alert-rules') });

export const useMaintenance = () =>
  useQuery({
    queryKey: keys.maintenance,
    queryFn: () => api.get<MaintenanceView[]>('/maintenance'),
    refetchInterval: 60_000,
  });

export const useChannels = () =>
  useQuery({ queryKey: keys.channels, queryFn: () => api.get<ChannelView[]>('/channels') });

export const useNotifications = () =>
  useQuery({
    queryKey: keys.notifications,
    queryFn: () => api.get<NotificationView[]>('/notifications'),
  });

export const useUsers = () =>
  useQuery({ queryKey: keys.users, queryFn: () => api.get<UserView[]>('/users') });

export const useSettings = () =>
  useQuery({ queryKey: keys.settings, queryFn: () => api.get<SettingsView>('/settings') });

export const useConfigStatus = () =>
  useQuery({
    queryKey: keys.configStatus,
    queryFn: () => api.get<ConfigFileStatus>('/config/status'),
    refetchInterval: 10_000,
  });

export const useBackups = () =>
  useQuery({ queryKey: keys.backups, queryFn: () => api.get<BackupView[]>('/backups') });

export const useDockerContainers = () =>
  useQuery({
    queryKey: keys.docker,
    queryFn: () =>
      api.get<{ enabled: boolean; containers: DockerContainer[] }>('/docker/containers'),
    staleTime: 0,
    retry: false,
  });
