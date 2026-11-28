import { create } from 'zustand'
import { toast } from 'react-toastify'
import notificationService from '../services/notificationService'
import { getItemsFromResponse, getMetaFromResponse, normalizeNotification } from '@/utils/notificationAdapters'
import { socketDebugLog } from '@/services/socketClient'

const DEFAULT_LIMIT = 20

const extractPaginationMeta = (response, fallbackPage, fallbackLimit, itemCount) => {
  const rawMeta = response?.data?.meta || response?.meta || {}
  const parsed = getMetaFromResponse(response, fallbackPage, fallbackLimit, itemCount)
  const hasMore =
    typeof rawMeta?.hasMore === 'boolean'
      ? rawMeta.hasMore
      : parsed.page * parsed.limit < parsed.totalItems

  return {
    page: parsed.page,
    limit: parsed.limit,
    total: parsed.totalItems,
    hasMore,
  }
}

export const useNotificationStore = create((set, get) => ({
  notifications: [],
  unreadCount: 0,
  isLoading: false,
  isLoadingMore: false,
  page: 1,
  limit: DEFAULT_LIMIT,
  total: 0,
  hasMore: false,
  activeUnreadOnly: false,

  fetchNotifications: async (unreadOnly = false, { page = 1, limit = DEFAULT_LIMIT } = {}) => {
    set({ isLoading: true, activeUnreadOnly: unreadOnly })
    try {
      const response = await notificationService.getNotifications({
        page,
        limit,
        unread: unreadOnly ? true : undefined,
      })
      const list = getItemsFromResponse(response)
      const normalizedList = list.map(normalizeNotification).filter(Boolean)
      const meta = extractPaginationMeta(response, page, limit, normalizedList.length)
      set({
        notifications: normalizedList,
        page: meta.page,
        limit: meta.limit,
        total: meta.total,
        hasMore: meta.hasMore,
      })
    } catch (err) {
      console.error('Failed to fetch notifications:', err)
    } finally {
      set({ isLoading: false })
    }
  },

  loadMoreNotifications: async () => {
    const { isLoading, isLoadingMore, hasMore, page, limit, activeUnreadOnly } = get()
    if (isLoading || isLoadingMore || !hasMore) return

    const nextPage = page + 1
    set({ isLoadingMore: true })
    try {
      const response = await notificationService.getNotifications({
        page: nextPage,
        limit,
        unread: activeUnreadOnly ? true : undefined,
      })
      const list = getItemsFromResponse(response)
      const normalizedList = list.map(normalizeNotification).filter(Boolean)
      const meta = extractPaginationMeta(response, nextPage, limit, normalizedList.length)

      set((state) => {
        const existingIds = new Set(state.notifications.map((n) => n.id))
        const appended = normalizedList.filter((n) => !existingIds.has(n.id))
        return {
          notifications: [...state.notifications, ...appended],
          page: meta.page,
          limit: meta.limit,
          total: meta.total,
          hasMore: meta.hasMore,
        }
      })
    } catch (err) {
      console.error('Failed to load more notifications:', err)
    } finally {
      set({ isLoadingMore: false })
    }
  },

  fetchUnreadCount: async () => {
    try {
      const response = await notificationService.getUnreadCount()
      const count = Number(response?.unreadCount ?? response?.data?.unreadCount ?? 0)
      set({ unreadCount: Math.max(0, count) })
    } catch (err) {
      console.error('Failed to fetch unread notification count:', err)
    }
  },

  markAsRead: async (notificationId) => {
    try {
      await notificationService.markAsRead(notificationId)
      set((state) => ({
        notifications: state.notifications.map((n) =>
          n.id === notificationId ? { ...n, isUnread: false } : n
        ),
        unreadCount: Math.max(0, state.unreadCount - 1),
      }))
      window.dispatchEvent(new Event('notifications:unread-updated'))
    } catch (err) {
      console.error('Failed to mark notification as read:', err)
    }
  },

  markAllAsRead: async () => {
    try {
      await notificationService.markAllAsRead()
      set((state) => ({
        notifications: state.notifications.map((n) => ({ ...n, isUnread: false })),
        unreadCount: 0,
      }))
      window.dispatchEvent(new Event('notifications:unread-updated'))
    } catch (err) {
      console.error('Failed to mark all notifications as read:', err)
    }
  },

  deleteNotification: async (notificationId) => {
    try {
      await notificationService.deleteNotification(notificationId)
      const target = get().notifications.find((n) => n.id === notificationId)
      const isUnread = target ? target.isUnread : false
      set((state) => ({
        notifications: state.notifications.filter((n) => n.id !== notificationId),
        unreadCount: isUnread ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
        total: Math.max(0, state.total - 1),
      }))
      window.dispatchEvent(new Event('notifications:unread-updated'))
    } catch (err) {
      console.error('Failed to delete notification:', err)
    }
  },

  deleteAllNotifications: async () => {
    try {
      await notificationService.deleteAllNotifications()
      set({ notifications: [], unreadCount: 0, page: 1, total: 0, hasMore: false })
      window.dispatchEvent(new Event('notifications:unread-updated'))
    } catch (err) {
      console.error('Failed to delete all notifications:', err)
    }
  },

  setupSocketListeners: (socket) => {
    if (!socket) return null

    const handleNewNotification = (payload) => {
      socketDebugLog('event:notification:new', payload)
      const normalized = normalizeNotification(payload?.notification || payload?.data || payload)
      if (!normalized?.id) return

      set((state) => {
        const exists = state.notifications.some((n) => n.id === normalized.id)
        if (exists) return {}
        return {
          notifications: [normalized, ...state.notifications],
          unreadCount: normalized.isUnread ? state.unreadCount + 1 : state.unreadCount,
          total: state.total + 1,
        }
      })

      if (normalized.type === 'post_deleted' || normalized.type === 'comment_deleted') {
        toast.warning(normalized.description, { autoClose: 5000 })
      }
    }

    const handleUnreadCount = (payload) => {
      socketDebugLog('event:notification:unread-count', payload)
      const count = Number(payload?.unreadCount ?? payload?.data?.unreadCount)
      if (Number.isFinite(count)) {
        set({ unreadCount: Math.max(0, count) })
        window.dispatchEvent(new Event('notifications:unread-updated'))
      }
    }

    socket.on('notification:new', handleNewNotification)
    socket.on('notification:unread-count', handleUnreadCount)

    return () => {
      socket.off('notification:new', handleNewNotification)
      socket.off('notification:unread-count', handleUnreadCount)
    }
  },
}))
