import { useState, useEffect, useCallback } from 'react'
import { useSelector } from 'react-redux'
import { toast } from 'react-toastify'
import adminModerationService from '../services/adminModerationService'
import { getSocket } from '@/services/socketClient'

/**
 * Custom hook quản lý logic Kiểm duyệt Bài viết & Bình luận (Posts & Comments Moderation).
 */
export const useAdminModeration = ({ activeSection, isAdmin }) => {
  const { token } = useSelector((state) => state.auth)
  // Posts State
  const [posts, setPosts] = useState([])
  const [isPostsLoading, setIsPostsLoading] = useState(false)
  const [postsError, setPostsError] = useState('')
  const [busyPostId, setBusyPostId] = useState(null)
  const [postsFilters, setPostsFilters] = useState({
    sortBy: 'createdAt',
    search: '',
    filterDeleted: false,
    filterFlagged: false,
  })
  const [postsPagination, setPostsPagination] = useState({
    page: 1,
    limit: 10,
    totalItems: 0,
    totalPages: 1,
  })

  // Comments State
  const [comments, setComments] = useState([])
  const [isCommentsLoading, setIsCommentsLoading] = useState(false)
  const [commentsError, setCommentsError] = useState('')
  const [busyCommentId, setBusyCommentId] = useState(null)
  const [commentsFilters, setCommentsFilters] = useState({
    search: '',
    filterFlagged: false,
  })
  const [commentsPagination, setCommentsPagination] = useState({
    page: 1,
    limit: 20,
    totalItems: 0,
    totalPages: 1,
  })

  // Load Posts List
  useEffect(() => {
    if (activeSection !== 'posts') return

    let isMounted = true

    const loadPosts = async () => {
      setIsPostsLoading(true)
      setPostsError('')

      try {
        const response = await adminModerationService.listManagedPosts({
          page: postsPagination.page,
          limit: postsPagination.limit,
          sortBy: postsFilters.sortBy,
          search: postsFilters.search,
          filterDeleted: postsFilters.filterDeleted,
          filterFlagged: postsFilters.filterFlagged,
        })

        if (!isMounted) return
        setPosts(response.posts)
        setPostsPagination((prev) => ({
          ...prev,
          ...response.pagination,
        }))
      } catch (error) {
        if (!isMounted) return
        setPosts([])
        setPostsError(error?.message || 'Không thể tải danh sách bài viết để quản lý.')
      } finally {
        if (isMounted) {
          setIsPostsLoading(false)
        }
      }
    }

    loadPosts()

    return () => {
      isMounted = false
    }
  }, [
    activeSection,
    postsPagination.page,
    postsPagination.limit,
    postsFilters.sortBy,
    postsFilters.search,
    postsFilters.filterDeleted,
    postsFilters.filterFlagged,
  ])

  // Load Comments List
  useEffect(() => {
    if (activeSection !== 'comments') return

    let isMounted = true

    const loadComments = async () => {
      setIsCommentsLoading(true)
      setCommentsError('')

      try {
        const response = await adminModerationService.listManagedComments({
          page: commentsPagination.page,
          limit: commentsPagination.limit,
          search: commentsFilters.search,
          filterFlagged: commentsFilters.filterFlagged,
        })

        if (!isMounted) return
        setComments(response.comments)
        setCommentsPagination((prev) => ({
          ...prev,
          ...response.pagination,
        }))
      } catch (error) {
        if (!isMounted) return
        setComments([])
        setCommentsError(error?.message || 'Không thể tải danh sách bình luận.')
      } finally {
        if (isMounted) {
          setIsCommentsLoading(false)
        }
      }
    }

    loadComments()

    return () => {
      isMounted = false
    }
  }, [activeSection, commentsPagination.limit, commentsPagination.page, commentsFilters.search, commentsFilters.filterFlagged])

  // Real-time synchronization for Posts and Comments moderation
  useEffect(() => {
    if (!token) return

    const socket = getSocket(token)
    if (!socket) return

    const handlePostCreated = (payload) => {
      const newPost = payload?.post
      if (!newPost?.id) return
      if (postsFilters.filterFlagged && newPost?.aiModeration?.decision !== 'FLAGGED_FOR_REVIEW') {
        return
      }

      setPosts((prev) => {
        const exists = prev.some((p) => p.id === newPost.id)
        if (exists) return prev
        return [newPost, ...prev]
      })
      setPostsPagination((prev) => ({
        ...prev,
        totalItems: prev.totalItems + 1,
      }))
    }

    const handlePostApproved = (payload) => {
      const { postId, aiModeration } = payload || {}
      if (!postId) return

      setPosts((prev) =>
        prev
          .map((p) => (p.id === postId ? { ...p, aiModeration: aiModeration || { ...p.aiModeration, decision: 'APPROVED', reviewedByModerator: true } } : p))
          .filter((p) => (postsFilters.filterFlagged ? p.aiModeration?.decision === 'FLAGGED_FOR_REVIEW' : true))
      )
    }

    const handlePostDeleted = (payload) => {
      const { postId } = payload || {}
      if (!postId) return

      setPosts((prev) =>
        prev
          .map((p) => (p.id === postId ? { ...p, isDeleted: true } : p))
          .filter((p) => (postsFilters.filterDeleted ? true : !p.isDeleted))
      )
      setPostsPagination((prev) => ({
        ...prev,
        totalItems: Math.max(0, prev.totalItems - 1),
      }))
    }

    const handleCommentCreated = (payload) => {
      const newComment = payload?.comment
      if (!newComment?.id) return
      if (commentsFilters.filterFlagged && newComment?.aiModeration?.decision !== 'FLAGGED_FOR_REVIEW') {
        return
      }

      setComments((prev) => {
        const exists = prev.some((c) => c.id === newComment.id)
        if (exists) return prev
        return [newComment, ...prev]
      })
      setCommentsPagination((prev) => ({
        ...prev,
        totalItems: prev.totalItems + 1,
      }))
    }

    const handleCommentApproved = (payload) => {
      const { commentId, aiModeration } = payload || {}
      if (!commentId) return

      setComments((prev) =>
        prev
          .map((c) =>
            c.id === commentId
              ? {
                  ...c,
                  aiModeration: aiModeration || { ...c.aiModeration, decision: 'APPROVED', reviewedByModerator: true },
                }
              : c
          )
          .filter((c) => (commentsFilters.filterFlagged ? c.aiModeration?.decision === 'FLAGGED_FOR_REVIEW' : true))
      )
    }

    const handleCommentDeleted = (payload) => {
      const { commentId } = payload || {}
      if (!commentId) return

      setComments((prev) => prev.filter((c) => c.id !== commentId))
      setCommentsPagination((prev) => ({
        ...prev,
        totalItems: Math.max(0, prev.totalItems - 1),
      }))
    }

    socket.on('admin:post_created', handlePostCreated)
    socket.on('admin:post_approved', handlePostApproved)
    socket.on('admin:post_deleted', handlePostDeleted)
    socket.on('admin:comment_created', handleCommentCreated)
    socket.on('admin:comment_approved', handleCommentApproved)
    socket.on('admin:comment_deleted', handleCommentDeleted)

    return () => {
      socket.off('admin:post_created', handlePostCreated)
      socket.off('admin:post_approved', handlePostApproved)
      socket.off('admin:post_deleted', handlePostDeleted)
      socket.off('admin:comment_created', handleCommentCreated)
      socket.off('admin:comment_approved', handleCommentApproved)
      socket.off('admin:comment_deleted', handleCommentDeleted)
    }
  }, [token, postsFilters.filterDeleted, postsFilters.filterFlagged, commentsFilters.filterFlagged])

  const handleRefreshPosts = useCallback(async () => {
    setIsPostsLoading(true)
    setPostsError('')

    try {
      const response = await adminModerationService.listManagedPosts({
        page: postsPagination.page,
        limit: postsPagination.limit,
        sortBy: postsFilters.sortBy,
        search: postsFilters.search,
        filterDeleted: isAdmin ? postsFilters.filterDeleted : false,
        filterFlagged: postsFilters.filterFlagged,
      })

      setPosts(response.posts)
      setPostsPagination((prev) => ({
        ...prev,
        ...response.pagination,
      }))
    } catch (error) {
      setPostsError(error?.message || 'Không thể tải danh sách bài viết để quản lý.')
    } finally {
      setIsPostsLoading(false)
    }
  }, [
    isAdmin,
    postsPagination.page,
    postsPagination.limit,
    postsFilters.sortBy,
    postsFilters.search,
    postsFilters.filterDeleted,
    postsFilters.filterFlagged,
  ])

  const handleDeletePost = useCallback(
    async (postId, reason) => {
      if (!postId || !reason?.trim()) return

      setBusyPostId(postId)
      setPostsError('')

      try {
        await adminModerationService.deletePostByModerator(postId, reason)
        setPosts((prevPosts) => prevPosts.filter((post) => post.id !== postId))
        setComments((prevComments) => prevComments.filter((comment) => comment.postId !== postId))
        toast.success('Đã xóa bài vi phạm và gửi thông báo cho người dùng.', { autoClose: 2200 })
      } catch (error) {
        setPostsError(error?.message || 'Không thể xóa bài viết vi phạm.')
        toast.error(error?.message || 'Không thể xóa bài viết vi phạm.', { autoClose: 2800 })
      } finally {
        setBusyPostId(null)
      }
    },
    []
  )

  const handleApprovePost = useCallback(
    async (postId) => {
      if (!postId) return

      setBusyPostId(postId)
      setPostsError('')

      try {
        const res = await adminModerationService.approveFlaggedPostByModerator(postId)
        const updatedModeration = res?.data?.aiModeration
        setPosts((prevPosts) =>
          prevPosts
            .map((post) =>
              post.id === postId
                ? {
                    ...post,
                    aiModeration: updatedModeration || {
                      ...post.aiModeration,
                      decision: 'APPROVED',
                      reviewedByModerator: true,
                    },
                  }
                : post
            )
            .filter((post) => (postsFilters.filterFlagged ? post.aiModeration?.decision === 'FLAGGED_FOR_REVIEW' : true))
        )
        toast.success('Đã xác nhận bài viết an toàn và gỡ cờ cảnh báo AI.', { autoClose: 2200 })
      } catch (error) {
        setPostsError(error?.message || 'Không thể xác nhận bài viết an toàn.')
        toast.error(error?.message || 'Không thể xác nhận bài viết an toàn.', { autoClose: 2800 })
      } finally {
        setBusyPostId(null)
      }
    },
    [postsFilters.filterFlagged]
  )

  const handlePostsPageChange = useCallback((nextPage) => {
    setPostsPagination((prev) => {
      const totalPages = Number(prev.totalPages || 1)
      const safePage = Math.min(Math.max(1, Number(nextPage || 1)), totalPages)
      if (safePage === prev.page) return prev
      return { ...prev, page: safePage }
    })
  }, [])

  const handlePostsFiltersChange = useCallback((changes) => {
    const { page, ...filterChanges } = changes
    setPostsFilters((prev) => ({
      ...prev,
      ...filterChanges,
    }))
    if (typeof page === 'number') {
      setPostsPagination((prev) => ({ ...prev, page }))
    }
  }, [])

  const handleRefreshComments = useCallback(async () => {
    setIsCommentsLoading(true)
    setCommentsError('')
    try {
      const response = await adminModerationService.listManagedComments({
        page: commentsPagination.page,
        limit: commentsPagination.limit,
        search: commentsFilters.search,
        filterFlagged: commentsFilters.filterFlagged,
      })
      setComments(response.comments)
      setCommentsPagination((prev) => ({ ...prev, ...response.pagination }))
    } catch (error) {
      setCommentsError(error?.message || 'Không thể tải danh sách bình luận.')
    } finally {
      setIsCommentsLoading(false)
    }
  }, [commentsPagination.page, commentsPagination.limit, commentsFilters.search, commentsFilters.filterFlagged])

  const handleDeleteComment = useCallback(async (comment, reason) => {
    if (!comment?.postId || !comment?.id || !reason?.trim()) return

    setBusyCommentId(comment.id)
    setCommentsError('')

    try {
      await adminModerationService.deleteCommentByModerator({
        postId: comment.postId,
        commentId: comment.id,
        reason,
      })

      setComments((prevComments) => prevComments.filter((item) => item.id !== comment.id))
      setCommentsPagination((prev) => ({
        ...prev,
        totalItems: Math.max(0, Number(prev.totalItems || 0) - 1),
      }))
      toast.success('Đã xóa bình luận vi phạm và gửi thông báo cho người dùng.', { autoClose: 2200 })
    } catch (error) {
      setCommentsError(error?.message || 'Không thể xóa bình luận vi phạm.')
      toast.error(error?.message || 'Không thể xóa bình luận vi phạm.', { autoClose: 2800 })
    } finally {
      setBusyCommentId(null)
    }
  }, [])

  const handleApproveComment = useCallback(async (comment) => {
    if (!comment?.postId || !comment?.id) return

    setBusyCommentId(comment.id)
    setCommentsError('')

    try {
      const res = await adminModerationService.approveFlaggedCommentByModerator({
        postId: comment.postId,
        commentId: comment.id,
      })
      const updatedModeration = res?.data?.aiModeration
      setComments((prevComments) =>
        prevComments
          .map((item) =>
            item.id === comment.id
              ? {
                  ...item,
                  aiModeration: updatedModeration || {
                    ...item.aiModeration,
                    decision: 'APPROVED',
                    reviewedByModerator: true,
                  },
                }
              : item
          )
          .filter((item) => (commentsFilters.filterFlagged ? item.aiModeration?.decision === 'FLAGGED_FOR_REVIEW' : true))
      )
      toast.success('Đã xác nhận bình luận an toàn và gỡ cờ cảnh báo AI.', { autoClose: 2200 })
    } catch (error) {
      setCommentsError(error?.message || 'Không thể xác nhận bình luận an toàn.')
      toast.error(error?.message || 'Không thể xác nhận bình luận an toàn.', { autoClose: 2800 })
    } finally {
      setBusyCommentId(null)
    }
  }, [commentsFilters.filterFlagged])

  const handleCommentsPageChange = useCallback((nextPage) => {
    setCommentsPagination((prev) => {
      const totalPages = Number(prev.totalPages || 1)
      const safePage = Math.min(Math.max(1, Number(nextPage || 1)), totalPages)
      if (safePage === prev.page) return prev
      return { ...prev, page: safePage }
    })
  }, [])

  const handleCommentsFiltersChange = useCallback((changes) => {
    const { page, ...filterChanges } = changes
    setCommentsFilters((prev) => ({ ...prev, ...filterChanges }))
    if (typeof page === 'number') {
      setCommentsPagination((prev) => ({ ...prev, page }))
    }
  }, [])

  return {
    posts,
    isPostsLoading,
    postsError,
    busyPostId,
    postsFilters,
    postsPagination,
    handleRefreshPosts,
    handleDeletePost,
    handleApprovePost,
    handlePostsPageChange,
    handlePostsFiltersChange,
    comments,
    isCommentsLoading,
    commentsError,
    busyCommentId,
    commentsFilters,
    commentsPagination,
    handleRefreshComments,
    handleDeleteComment,
    handleApproveComment,
    handleCommentsPageChange,
    handleCommentsFiltersChange,
  }
}

export default useAdminModeration
