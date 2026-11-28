import { useEffect, useMemo } from 'react'
import { useNotificationStore } from '../store/useNotificationStore'

const useNotifications = ({
  fetchList = true,
  fetchUnreadCount = true,
  unreadOnly = false,
} = {}) => {
  const {
    notifications,
    unreadCount,
    isLoading,
    isLoadingMore,
    hasMore,
    total,
    page,
    fetchNotifications,
    loadMoreNotifications,
    fetchUnreadCount: loadUnreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    deleteAllNotifications,
  } = useNotificationStore()

  useEffect(() => {
    if (fetchList) {
      fetchNotifications(unreadOnly)
    }
  }, [fetchList, fetchNotifications, unreadOnly])

  useEffect(() => {
    if (fetchUnreadCount) {
      loadUnreadCount()
    }
  }, [fetchUnreadCount, loadUnreadCount])

  const visibleNotifications = useMemo(
    () => notifications.filter((item) => !item.isDeleted),
    [notifications]
  )

  const hasUnread = useMemo(
    () => visibleNotifications.some((item) => item.isUnread),
    [visibleNotifications]
  )

  return {
    notifications: visibleNotifications,
    unreadCount,
    isLoading,
    isLoadingMore,
    hasMore,
    total,
    page,
    isUpdating: false,
    error: null,
    hasUnread,
    loadMoreNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    deleteAllNotifications,
    refreshUnreadCount: loadUnreadCount,
    reloadNotifications: () => fetchNotifications(unreadOnly),
  }
}

export default useNotifications
